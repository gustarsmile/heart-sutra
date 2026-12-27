import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk } from './helpers/loadBook.js';

// 書的主人定的規矩（2026-12-25）：不可以憑空註解。每一條註解、每一張圖的比喻、每一個難詞，
// 都要有書名、作者、頁碼和原句；編者自己加的話要寫明是「編者」。
// 這裡守三件事：引文和經文一字不差、頁碼和行號對得上、書裡沒有漏掉出處的註解。
const { chapters, glossary, sources, daily, match, land } = loadBookFromDisk();
const everything = [chapters, glossary, daily, match, land];
const { works, quotes } = sources;

// 從 CBETA 下載的原文，只留引用到的那幾行：「行號<TAB>那一行的字」（工具見 README）
const lines = readFileSync('tests/fixtures/cbeta-lines.txt', 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
const lineIndex = new Map(lines.map(([id], i) => [id, i]));
// 教育部《重編國語辭典修訂本》的釋義
const moe = JSON.parse(readFileSync('tests/fixtures/moe.json', 'utf8'));

// CBETA 官網目錄上的書名、作者（2026-12-25 查）
const catalog = JSON.parse(readFileSync('tests/fixtures/cbeta-works.json', 'utf8'));

const partsOf = (quote) => quote.split(/…+/).filter(Boolean);
const NUM = { a: '上', b: '中', c: '下' };

// 引文的每一段（用 … 隔開）依序落在哪幾行：回傳 [[起行, 迄行], …]
function locate(q) {
  const start = lineIndex.get(q.line);
  if (start === undefined) throw new Error(`fixture 裡沒有 ${q.line}`);
  const vol = q.line.split('_p')[0];
  let text = '';
  const owner = [];
  for (let i = start; i < lines.length && lines[i][0].startsWith(`${vol}_p`); i += 1) {
    for (const ch of lines[i][1]) { text += ch; owner.push(lines[i][0]); }
  }
  const chars = [...text];
  let pos = 0;
  return partsOf(q.quote).map((part) => {
    const at = chars.join('').indexOf(part, pos);
    if (at < 0) throw new Error(`對不上原文：${part}`);
    pos = at + part.length;
    return [owner[at], owner[at + part.length - 1]];
  });
}

// 行號 → 「552頁上欄23行」；一段引文跨幾行寫成「23–25行」
const split = (id) => { const [, p, c, l] = /_p0*(\d+)([a-c])(\d+)$/.exec(id); return { p, c, l: String(Number(l)) }; };
function whereText(ranges) {
  const out = [];
  for (const [a, b] of ranges) {
    const A = split(a);
    const B = split(b);
    let s = `${A.p}頁${NUM[A.c]}欄${A.l}`;
    if (a !== b) s += A.p === B.p && A.c === B.c ? `–${B.l}` : A.p === B.p ? `行–${NUM[B.c]}欄${B.l}` : `行–${B.p}頁${NUM[B.c]}欄${B.l}`;
    s += '行';
    if (out.at(-1) !== s) out.push(s);
  }
  return out.join('、');
}

describe('出處：書名和作者', () => {
  // 「龍樹菩薩造 梵志青目釋 姚秦 鳩摩羅什譯」→ 龍樹、青目、鳩摩羅什
  const people = (byline) => byline.split(/[\s．]+/)
    .filter((t) => !/^(唐|宋|明|姚秦|後秦|劉宋|北涼)$/.test(t))
    .map((t) => t.replace(/^梵志/, '').replace(/(同註|譯|述|撰|造|釋|編|箋|本)$/, '').replace(/菩薩$/, ''));

  it('每一部書的書名和 CBETA 的目錄一樣，作者、譯者一個都沒有漏', () => {
    let checked = 0;
    for (const [key, w] of Object.entries(works)) {
      if (!w.canon) continue; // 辭典
      const q = Object.values(quotes).find((x) => x.work === key);
      const [, canon, no] = /^([TX])\d+n(\d+)/.exec(q.line);
      const official = catalog[`${canon}${no}`];
      expect(/《(.+?)》/.exec(w.title)[1], key).toBe(official.title);
      if (w.title.endsWith('序')) expect(w.who, key).toMatch(/^宋・周敦義$/); // 序是別人寫的（T54n2131_p1055a05）
      else for (const name of people(official.byline)) expect(w.who, `${w.title} 漏了 ${name}`).toContain(name);
      checked += 1;
    }
    expect(checked).toBe(30);
  });
});

describe('出處：引文', () => {
  it('每一條都有哪一本書、在哪裡、原句；書的資料也齊全', () => {
    expect(Object.keys(quotes).length).toBeGreaterThan(60);
    for (const [id, q] of Object.entries(quotes)) {
      expect(works[q.work], `${id} 的書不存在：${q.work}`).toBeTruthy();
      expect(q.where, id).toBeTruthy();
      expect(q.quote, id).toBeTruthy();
      expect(q.line ? 1 : 0, `${id} 要有行號或辭典詞條（擇一）`).not.toBe(q.entry ? 1 : 0);
    }
    for (const [key, w] of Object.entries(works)) {
      expect(w.title, key).toMatch(/《.+》/);
      expect(w.who, key).toBeTruthy();
    }
  });

  it('佛典的引文和 CBETA 的經文一字不差，而且就從標的那一行開始', () => {
    const wrong = [];
    for (const [id, q] of Object.entries(quotes)) {
      if (!q.line) continue;
      try {
        const [[first]] = locate(q);
        if (first !== q.line) wrong.push(`${id}：標的是 ${q.line}，其實從 ${first} 開始`);
      } catch (err) { wrong.push(`${id}：${err.message}`); }
    }
    expect(wrong).toEqual([]);
  });

  it('寫給人看的冊、頁、欄、行，和行號說的是同一個地方', () => {
    const wrong = [];
    for (const [id, q] of Object.entries(quotes)) {
      if (!q.line) continue;
      const vol = Number(/^[TX](\d+)n/.exec(q.line)[1]);
      const want = `第${vol}冊 ${whereText(locate(q))}`;
      if (q.where !== want) wrong.push(`${id}：寫 ${q.where}，應該是 ${want}`);
      const canon = q.line.startsWith('T') ? '大正藏' : '卍新纂續藏';
      if (works[q.work].canon !== canon) wrong.push(`${id}：${works[q.work].title} 應該是${canon}`);
    }
    expect(wrong).toEqual([]);
  });

  it('辭典的引文和教育部辭典的釋義一字不差', () => {
    const list = Object.entries(quotes).filter(([, q]) => q.entry);
    expect(list.length).toBeGreaterThan(0);
    for (const [id, q] of list) {
      expect(moe[q.entry], `${id}：fixture 裡沒有「${q.entry}」條`).toBeTruthy();
      let pos = 0;
      for (const part of partsOf(q.quote)) {
        const at = moe[q.entry].indexOf(part, pos);
        expect(at, `${id}：「${part}」對不上`).toBeGreaterThanOrEqual(0);
        pos = at + part.length;
      }
      expect(q.where, id).toBe(`「${q.entry}」條`);
    }
  });

  it('同一句引文只收一次；沒有收了卻沒用到的引文和書', () => {
    const seen = new Map();
    for (const [id, q] of Object.entries(quotes)) {
      const key = `${q.work}｜${q.quote}`;
      expect(seen.has(key), `${id} 和 ${seen.get(key)} 是同一句`).toBe(false);
      seen.set(key, id);
    }
    const used = new Set(collectSrc(everything));
    expect(Object.keys(quotes).filter((id) => !used.has(id))).toEqual([]);
    expect(Object.keys(works).filter((k) => !Object.values(quotes).some((q) => q.work === k))).toEqual([]);
  });
});

// 把資料裡所有的 src（字串或陣列）收集起來
function collectSrc(node, out = []) {
  if (Array.isArray(node)) { node.forEach((n) => collectSrc(n, out)); return out; }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'src') out.push(...(Array.isArray(v) ? v : [v]));
      else collectSrc(v, out);
    }
  }
  return out;
}

const marks = (text) => [...text.matchAll(/〔(\d+)〕/g)].map((m) => Number(m[1]));
const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);

describe('出處：書裡沒有漏掉', () => {
  it('引用的出處都存在', () => {
    const missing = collectSrc(everything).filter((id) => !quotes[id]);
    expect(missing).toEqual([]);
  });

  it('每一條註解都有出處，句子後面的〔1〕〔2〕和出處一個對一個', () => {
    const bad = [];
    for (const c of chapters) {
      expect(c.notes.length, c.id).toBeGreaterThan(0);
      for (const n of [...c.notes, ...(c.table?.artNotes.items ?? [])]) {
        const used = [...new Set(marks(n.text))].sort((a, b) => a - b);
        if (!n.src?.length || JSON.stringify(used) !== JSON.stringify(upTo(n.src.length))) bad.push(`${c.id}｜${n.text}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('每一張圖的比喻（故事）都有出處', () => {
    for (const c of chapters) {
      expect(['圖裡的比喻', '圖裡的故事'], c.id).toContain(c.image.label);
      expect(c.image.src.length, c.id).toBeGreaterThan(0);
      expect([...new Set(marks(c.image.text))].sort((a, b) => a - b), c.id).toEqual(upTo(c.image.src.length));
    }
  });

  it('每一個難詞都有出處', () => {
    expect(Object.entries(glossary).filter(([, g]) => !g.src?.length).map(([k]) => k)).toEqual([]);
  });

  it('說「叫某某」的地方，附的原句（或辭典詞條）裡真的有那個名稱', () => {
    // 圜、呪是「圓」「咒」在藏經裡的寫法
    const said = (ids) => [].concat(ids).map((id) => `${quotes[id].quote}${quotes[id].entry ?? ''}`).join('')
      .replaceAll('圜', '圓').replaceAll('呪', '咒').replace(/[，。、「」]/g, '');
    const units = [
      ...Object.values(glossary).map((g) => [g.note, g.src]),
      ...chapters.flatMap((c) => [[c.image.text, c.image.src], ...[...c.notes, ...(c.table?.artNotes.items ?? [])].map((n) => [n.text, n.src]), ...(c.views || []).flatMap((v) => v.rows.map((r) => [r.text, r.src]))]),
      [land.story.text, land.story.src], [land.done.text, land.done.src],
    ];
    const missing = [];
    let named = 0;
    for (const [text, src] of units) {
      for (const [, name] of text.matchAll(/叫「?([^「」，。；：、〔]{1,12})/g)) {
        named += 1;
        if (!said(src).includes(name)) missing.push(`${name}｜${text}`);
      }
    }
    expect(named).toBeGreaterThan(15);
    expect(missing).toEqual([]);
  });

  it('「古人的說法不只一種」：每一種說法都有出處，也寫明本書怎麼取捨', () => {
    const all = chapters.flatMap((c) => c.views || []);
    expect(all.length).toBe(9);
    for (const v of all) {
      expect(v.topic).toBeTruthy();
      expect(v.ours, v.topic).toBeTruthy();
      for (const r of v.rows) {
        expect(r.text, v.topic).toBeTruthy();
        expect(r.src.length, v.topic).toBeGreaterThan(0);
        for (const id of r.src) expect(quotes[id], `${v.topic}｜${id}`).toBeTruthy();
      }
    }
  });

  it('註解裡沒有講成「只有一種答案」：古註說法不同的地方，那一頁都列了出來', () => {
    // 2026-12-25 底稿第三節列的八處，加上 2026-12-26 審稿補的「咒語能不能翻譯」
    const where = chapters.filter((c) => c.views?.length).map((c) => [c.no, c.views.length]);
    expect(where).toEqual([[1, 1], [3, 2], [4, 1], [6, 1], [7, 1], [8, 2], [11, 1]]);
  });

  // 以前「一船人」只附了法藏那一段，那一段根本沒有船；配對完成還寫「都是古書裡本來就有的」（2026-12-26 審稿）
  it('配對的每一個比喻都有出處，而且附的原句裡真的有畫的那樣東西', () => {
    const THING = { moon: '月', ice: '氷', village: '空村', fire: '火輪', medicine: '藥', gate: '門', lamp: '燈', boat: '舟' };
    expect(match.pairs.map((p) => p.id).sort()).toEqual(Object.keys(THING).sort());
    for (const p of match.pairs) {
      expect(p.src.length, p.id).toBeGreaterThan(0);
      expect(p.src.map((id) => quotes[id].quote).join(''), p.id).toContain(THING[p.id]);
    }
  });

  it('配對：說清楚哪幾個是古人講這一句用的、哪幾個是編者借來的，不說成都是古書原有', () => {
    expect(match.done).toContain('編者借來');
    expect(match.done).not.toMatch(/都不是編者|本來就有的/);
    expect(match.lead).not.toContain('在比喻哪一句');
  });

  // 圖也一樣先有出處才畫：律典規定「生死輪」上十二因緣每一支畫什麼（《根本說一切有部毘奈耶》卷34）
  it('十二因緣的十二張圖，畫的就是律典規定的那一樣；和原文不一樣的地方寫明是編者改的', () => {
    // 名稱 → [律典的名稱, 規定畫什麼, 書裡的說法]
    const PAINT = {
      無明: ['無明支', '羅剎像', '羅剎'], 行: ['行支', '瓦輪像', '瓦輪'], 識: ['識支', '獼猴像', '獼猴'],
      名色: ['名色支', '乘船人像', '坐船的人'], 六入: ['六處支', '六根像', '六根'], 觸: ['觸支', '男女相摩觸像', '男女相觸'],
      受: ['受支', '男女受苦樂像', '男女受苦、受樂'], 愛: ['愛支', '女人抱男女像', '女人抱著男女'], 取: ['取支', '丈夫持瓶取水像', '男子拿瓶子取水'],
      有: ['有支', '大梵天像', '大梵天'], 生: ['生支', '女人誕孕像', '女人生產'], 老死: ['老支', '男女衰老像', '男女衰老'],
    };
    const { rows, artNotes } = chapters[5].table;
    const rule = quotes[artNotes.items[0].src[0]].quote;
    expect(rule).toContain('於寺門屋下畫生死輪');
    expect(rule).toContain('周圓復畫十二緣生');
    let at = 0;
    for (const r of rows) {
      const [branch, image, motif] = PAINT[r.name];
      const next = rule.indexOf(`${branch}應作${image}`, at);
      expect(next, r.name).toBeGreaterThan(at); // 順序也和表一樣
      at = next;
      expect(r.motif, r.name).toContain(motif);
    }
    const said = artNotes.items.map((n) => n.text).join('');
    expect(said).toContain('沒有說為什麼'); // 原文沒有解釋，就不要替它解釋
    for (const s of ['手心', '寶寶', '過世', '摸黑']) expect(said, s).toContain(s); // 改得溫和的、加上去的，都說出來
    expect(said).toContain('編者');
    // 說明裡講到的東西，附的原句裡真的有
    const named = artNotes.items[1].src.map((id) => quotes[id].quote).join('');
    for (const s of ['羅剎', '可畏', '瓦輪', '獼猴', '心、意、識']) expect(named, s).toContain(s);
  });

  it('「到彼岸」的故事和結語都有出處；編者自己的話有寫明', () => {
    for (const n of [land.story, land.done]) expect([...new Set(marks(n.text))].sort((a, b) => a - b)).toEqual(upTo(n.src.length));
    expect(land.ours).toMatch(/^編者的話/);
  });

  it('「每日照見」引了古註的那兩項，都有出處', () => {
    for (const it of daily.items) expect(Boolean(it.why), it.name).toBe(Boolean(it.src?.length));
  });

  // 直接註解《心經》的六部古註。別的經論講的是別的事，拿來用在這一句要說清楚
  const SUTRA_NOTES = { 法藏: 'fz', 圓測: 'yc', 窺基: 'kj', 宗泐: 'zl', 如玘: 'zl', 憨山: 'hs', 智旭: 'zx' };
  // 書裡每一段有附出處的文字：[在哪裡, 文字, 出處]
  const units = [
    ...Object.entries(glossary).map(([k, g]) => [`難詞「${k}」`, g.note, g.src]),
    ...chapters.flatMap((c) => [
      [`${c.id} 圖`, c.image.text, c.image.src],
      ...c.notes.map((n, i) => [`${c.id} 註解 ${i + 1}`, n.text, n.src]),
      ...(c.table?.artNotes.items ?? []).map((n, i) => [`${c.id} 圖的說明 ${i + 1}`, n.text, n.src]),
      ...(c.views || []).flatMap((v) => v.rows.map((r) => [`${c.id} 各家「${v.topic}」`, r.text, r.src])),
    ]),
    ['渡河', land.story.text, land.story.src],
    ['靠岸', land.done.text, land.done.src],
    ...daily.items.filter((it) => it.src).map((it) => [`每日「${it.name}」`, it.why, it.src]),
  ];

  it('提到哪一位註解家，就要附那一位的原句', () => {
    const missing = [];
    for (const [where, text, src] of units) {
      const cited = new Set(src.map((id) => quotes[id].work));
      for (const [name, work] of Object.entries(SUTRA_NOTES)) if (text.includes(name) && !cited.has(work)) missing.push(`${where}：${name}`);
    }
    expect(missing).toEqual([]);
  });

  it('圖裡的比喻不是古人用來講這一句的，就要寫明是編者借來的', () => {
    const direct = new Set(Object.values(SUTRA_NOTES));
    const borrowed = chapters.filter((c) => c.image.src.some((id) => !direct.has(quotes[id].work))).map((c) => c.no);
    borrowed.push(10); // 「千年暗室」是憨山講最後的咒語時說的，不是講「能除一切苦」
    expect(borrowed.sort((a, b) => a - b)).toEqual([2, 4, 5, 6, 8, 10, 11]);
    const silent = borrowed.filter((no) => !/編者借來|不是經文的註解/.test(chapters[no - 1].image.text));
    expect(silent).toEqual([]);
  });

  it('法藏先說咒語不必解釋，再說「若欲強釋」：引他的解釋，都要說是勉強解釋', () => {
    const using = units.filter(([, , src]) => src.includes('fz-555a08'));
    expect(using.length).toBeGreaterThan(8);
    expect(using.filter(([, text]) => !/勉強|強釋/.test(text)).map(([where]) => where)).toEqual([]);
    for (const k of ['揭諦', '波羅揭諦', '波羅僧揭諦', '菩提', '薩婆訶']) expect(glossary[k].note, k).toMatch(/^咒語照傳統不翻譯。/);
  });

  // 原句只引一半，意思就會跑掉的地方（2026-12-26 審稿）
  it('原句要引完整：後半句是在限定前半句的，不能省', () => {
    expect(quotes['zl-570b06'].quote).toContain('非瞢然無知'); // 無明不是「什麼都不知道」
    expect(quotes['moe-涅槃'].quote).toContain('一般也用來尊稱出家人去世'); // 平常說的圓寂，確實是指去世
    expect(quotes['hs-829c06'].quote).toContain('極言神效之速'); // 為什麼把般若稱為「咒」
    expect(quotes['za43-313c15'].quote).toContain('無常變壞'); // 空村在經裡講的是六根靠不住
  });

  it('沒有把底稿裡寫給主人看的話留在書裡', () => {
    const text = JSON.stringify(everything);
    for (const s of ['書裡要', '書裡會', '底稿', '我建議', '撰寫中', '待確認']) expect(text, s).not.toContain(s);
  });
});
