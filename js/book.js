// 書的資料：載入、頁序、原文處理。這裡的函式都不碰 DOM。
const DATA = 'js/data';
const FILES = ['chapters', 'glossary', 'sources', 'daily', 'match', 'land'];

async function defaultFetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`讀不到 ${path}（${res.status}）`);
  return res.json();
}

export async function loadBook(fetchJson = defaultFetchJson) {
  const data = await Promise.all(FILES.map((name) => fetchJson(`${DATA}/${name}.json`)));
  return Object.fromEntries(FILES.map((name, i) => [name, data[i]]));
}

// 「到彼岸」的大船要走幾步：一頁一步，加上「比喻配對」
export const stopCount = (chapters) => chapters.length + 1;

// 翻頁順序：各頁依序，接著是比喻配對、全文讀誦、全文抄寫，最後到彼岸
// （「抄好的經卷」不在裡面：從抄寫頁過去，看完再回去接著抄）
export const pages = (chapters) => [...chapters.map((ch) => `ch/${ch.no}`), 'match', 'read', 'copy', 'land'];

// 封面（''）的下一頁是第一頁；不在頁序裡的頁（目錄、每日照見…）沒有上下頁
export function nextRoute(chapters, route) {
  const list = pages(chapters);
  if (route === '') return list[0];
  const i = list.indexOf(route);
  return i < 0 ? null : list[i + 1] ?? null;
}

export function prevRoute(chapters, route) {
  const list = pages(chapters);
  const i = list.indexOf(route);
  if (i < 0) return null;
  return i === 0 ? '' : list[i - 1];
}

// 上次讀到哪一頁：封面的「繼續閱讀」和「到彼岸」的返回都用這個。沒有紀錄、或紀錄的不是書頁，回 null。
// 「到彼岸」是看進度的地方，不算讀到哪；早先的紀錄停在那裡的，就接第一個蓮花還沒全開的頁
export function resumeRoute(chapters, store) {
  const last = store.getLast();
  if (last === 'land') {
    const ch = chapters.find((c) => !store.isChapterComplete(c));
    return ch ? `ch/${ch.no}` : 'read';
  }
  return pages(chapters).includes(last) ? last : null;
}

// 唸到停頓為止算一段：「舍利子！｜色不異空，｜空不異色；」。頓號不算停頓，「受、想、行、識」要連著唸。
// 手機上一行放不下時，先在段和段之間換行，不會把「菩提薩埵」切成兩半（css/style.css 的 .clause）；抄寫也是一段一段來
export const CLAUSES = /[^，；。！？：]+[，；。！？：]*|[，；。！？：]+/g;

export const chapterRaw = (chapter) => chapter.items.map((it) => it.raw).join('');
export const chapterPlain = (chapter) => chapter.items.map((it) => it.plain).join('');
