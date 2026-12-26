// 出處覆查：把「看出處」裡的每一條古書引文，拿去和 CBETA 官網現在的文字、行號、書名、作者再對一次。
//
//   node scripts/cbeta-check.mjs                      檢查並印出摘要；有不符的地方時結束碼為 1
//   node scripts/cbeta-check.mjs lines <起行> <迄行>   印出這幾行，格式和 tests/fixtures/cbeta-lines.txt 一樣（新增引文時用）
//       例：node scripts/cbeta-check.mjs lines T33n1712_p0552c23 T33n1712_p0552c25
//
// 平常的 npx vitest run 不上網，它拿 tests/fixtures/cbeta-lines.txt 比對；這一支才會真的去問官網。
// 問過的頁存在 content-src/cbeta-live/（不進 repo），中斷了再跑會接續。想全部重新問一次，先把那個資料夾移走。
// 請求很少也很慢：同一頁合併成一次，一次問一個，中間停一下；連續失敗兩次就停手。
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';

const API = 'https://cbdata.dila.edu.tw/stable/';
const CACHE = 'content-src/cbeta-live';
const FIXTURE = 'tests/fixtures/cbeta-lines.txt';
const CATALOG = 'tests/fixtures/cbeta-works.json';
const DELAY_MS = 600;
const COL = { 上: 'a', 中: 'b', 下: 'c' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

let failures = 0;
async function ask(name, query) {
  const path = `${CACHE}/${name}.json`;
  if (!existsSync(path)) {
    if (failures >= 2) return null;
    try {
      const res = await fetch(API + query, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.text();
      JSON.parse(body); // 不是 JSON 就當作失敗，不存檔
      mkdirSync(CACHE, { recursive: true });
      writeFileSync(path, body);
    } catch (err) {
      failures += 1;
      console.error(`問不到 ${name}：${err.message}`);
      return null;
    } finally {
      await sleep(DELAY_MS);
    }
  }
  return readJson(path);
}

// 官網回傳的一行是 HTML：拿掉標籤、空白和校勘記號 [＊]，留下的就是經文檔的字
const bare = (html) => html.replace(/<[^>]+>/g, '').replace(/\s|\[＊\]/g, '');
const askLines = async (vol, a, z) => {
  const data = await ask(`${vol}_${a}_${z}`, `lines?linehead_start=${vol}_p${a}&linehead_end=${vol}_p${z}`);
  return data && data.results.map((x) => [x.linehead, bare(x.html)]);
};

// 「第33冊 552頁中欄23–25行、553頁上欄3行–中欄2行」→ [['0552b23', '0552b25'], ['0553a03', '0553b02']]
function ranges(where) {
  let page = '';
  let col = '';
  return where.replace(/^第\d+冊\s*/, '').split('、').map((part) => {
    const ends = part.replaceAll('行', '').split('–').map((side) => {
      const m = /^(?:(\d+)頁)?(?:([上中下])欄)?(\d+)$/.exec(side);
      if (!m) throw new Error(`看不懂的頁碼：${where}`);
      page = m[1] ?? page;
      col = m[2] ? COL[m[2]] : col;
      return page.padStart(4, '0') + col + m[3].padStart(2, '0');
    });
    return [ends[0], ends.at(-1)];
  });
}

if (process.argv[2] === 'lines') {
  const [from, to = from] = process.argv.slice(3);
  const [vol, a] = String(from).split('_p');
  const got = a ? await askLines(vol, a, to.split('_p')[1]) : null;
  if (!got) { console.error('用法：node scripts/cbeta-check.mjs lines T33n1712_p0552c23 T33n1712_p0552c25'); process.exit(1); }
  for (const [id, text] of got) console.log(`${id}\t${text}`);
  process.exit(0);
}

const { quotes } = readJson('js/data/sources.json');
const classics = Object.entries(quotes).filter(([, q]) => q.line);

// 1. 每一條引文落在哪幾頁，同一頁合併成一次問
const need = new Map();
const want = (vol, id) => need.set(`${vol}|${id.slice(0, 4)}`, [...(need.get(`${vol}|${id.slice(0, 4)}`) ?? []), id]);
for (const [, q] of classics) {
  const vol = q.line.split('_p')[0];
  for (const [a, z] of ranges(q.where)) {
    want(vol, a);
    want(vol, z);
    if (a.slice(0, 4) !== z.slice(0, 4)) { want(vol, `${a.slice(0, 4)}c29`); want(vol, `${z.slice(0, 4)}a01`); } // 跨頁
  }
}
const live = new Map();
let pages = 0;
for (const [key, ids] of [...need].sort(([a], [b]) => (a < b ? -1 : 1))) {
  ids.sort();
  const got = await askLines(key.split('|')[0], ids[0], ids.at(-1));
  if (!got) continue;
  pages += 1;
  for (const [id, text] of got) live.set(id, text);
}

// 2. 引文：每一段（用 … 隔開）都在標的那幾行裡；標的第一行、最後一行都真的有引到字（不是多寫了幾行）
const heads = [...live.keys()].sort();
const wrong = [];
for (const [id, q] of pages === need.size ? classics : []) {
  const [vol, first] = q.line.split('_p');
  const spans = ranges(q.where).map(([a, z]) => heads.filter((h) => h >= `${vol}_p${a}` && h <= `${vol}_p${z}`).map((h) => live.get(h)));
  const texts = spans.map((s) => s.join(''));
  const parts = q.quote.replace(/\s/g, '').split(/…+/).filter(Boolean);
  if (ranges(q.where)[0][0] !== first) wrong.push(`${id}：連結是 ${first}，頁碼寫的是 ${q.where}`);
  for (const p of parts) if (!texts.some((t) => t.includes(p))) wrong.push(`${id}：${q.where} 裡找不到「${p}」`);
  spans.forEach((s, i) => {
    const hit = parts.filter((p) => texts[i].includes(p));
    if (!hit.length) { wrong.push(`${id}：${q.where} 有一段沒有引到字`); return; }
    const begin = Math.min(...hit.map((p) => texts[i].indexOf(p)));
    const end = Math.max(...hit.map((p) => texts[i].indexOf(p) + p.length));
    if (begin >= s[0].length || end <= texts[i].length - s.at(-1).length) wrong.push(`${id}：${q.where} 多寫了行`);
  });
}

// 3. 測試用的那一份原文（fixture）和官網一樣
const stale = readFileSync(FIXTURE, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'))
  .filter(([id, text]) => live.has(id) && live.get(id) !== text.replace(/\s|\[＊\]/g, ''));
for (const [id, text] of stale) wrong.push(`${FIXTURE} 的 ${id}：我們存的是「${text}」，官網是「${live.get(id)}」`);

// 4. 書名、作者：測試用的目錄（fixture）和官網一樣；書裡寫的有沒有照目錄，由 tests/sources.test.js 檢查
const catalog = readJson(CATALOG);
const ids = [...new Set(classics.map(([, q]) => q.line.replace(/^([TX])\d+n(\d+)_.*$/, '$1$2')))].sort();
let books = 0;
for (const w of ids) {
  const data = await ask(w, `works?work=${w}`);
  if (!data) continue;
  books += 1;
  const { title, byline } = data.results[0];
  if (catalog[w]?.title !== title || catalog[w]?.byline !== byline) wrong.push(`${CATALOG} 的 ${w}：官網是「${byline}《${title}》」`);
}

console.log(`古書引文 ${classics.length} 條（${ids.length} 部書），問了 ${pages}／${need.size} 頁、${books}／${ids.length} 筆書目`);
for (const w of wrong) console.log(`  ✗ ${w}`);
const complete = pages === need.size && books === ids.length;
if (!complete) console.log('沒有問完，等一下再跑一次會從這裡接續。');
else if (!wrong.length) console.log('全部相符。');
process.exitCode = complete && !wrong.length ? 0 : 1;
