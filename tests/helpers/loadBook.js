import { readFileSync } from 'node:fs';

const read = (name) => JSON.parse(readFileSync(`js/data/${name}`, 'utf8'));

// 測試用：直接從磁碟讀六份資料檔
export function loadBookFromDisk() {
  return {
    chapters: read('chapters.json'),
    glossary: read('glossary.json'),
    sources: read('sources.json'),
    daily: read('daily.json'),
    match: read('match.json'),
    land: read('land.json'),
  };
}

// 注音資料（選配，不在 loadBook 的六份資料裡）
export const loadZhuyinFromDisk = () => read('zhuyin.json');

// 給 loadBook(fetchJson) 用的假 fetch
export const fetchJsonFromDisk = async (path) => JSON.parse(readFileSync(path, 'utf8'));

// 畫面測試用的「樣本書」：真的資料當底，只把第 3 頁〈色即是空〉換成測試自己準備的內容（原文一個字都不動）。
// 「點難詞要出現哪一條註解」「看出處要出現哪一本書」這類測試需要固定的內容；
// 書裡的白話、註解之後還會再修，畫面測試不該跟著稿子變紅。
// 稿子本身合不合規定，由 data.test.js、sources.test.js 去守；真的資料畫不畫得出來，畫面測試裡另有逐頁的檢查。
export const SAMPLE = {
  no: 3,
  id: 'ch03',
  rowPlain: (i) => `樣本白話：第 ${i + 1} 列。`,
  // 鍵 → 詞條。兩個都在第 1 列「舍利子！色不異空，空不異色；」裡
  glossary: {
    '樣本-舍利子': { term: '舍利子', note: '樣本註解：人的名字。', src: ['樣本-甲'] },
    '樣本-不異': { term: '不異', note: '樣本註解：沒有不同。', src: ['樣本-乙'] },
  },
  rowTerms: ['舍利子', '不異'],
  sources: {
    works: { 樣本書: { who: '樣本朝・樣本人', title: '《樣本疏》', canon: '大正藏' } },
    quotes: {
      '樣本-甲': { work: '樣本書', where: '第99冊 100頁上欄1行', line: 'T99n9999_p0100a01', quote: '樣本原句甲。' },
      '樣本-乙': { work: '樣本書', where: '第99冊 100頁中欄2–3行', line: 'T99n9999_p0100b02', quote: '樣本原句乙。' },
    },
  },
  image: { label: '圖裡的比喻', text: '樣本比喻：冰和水。〔1〕', src: ['樣本-甲'] },
  notes: [
    { text: '樣本註解一。〔1〕樣本註解一的後半。〔2〕', src: ['樣本-甲', '樣本-乙'] },
    { text: '樣本註解二。〔1〕', src: ['樣本-乙'] },
  ],
  views: [{ topic: '樣本：同一句兩種說法', rows: [{ text: '甲家這樣說', src: ['樣本-甲'] }, { text: '乙家那樣說', src: ['樣本-乙'] }], ours: '樣本：本書照甲家。' }],
  takeaway: '樣本：一句帶走的話。',
};

export function loadSampleBook() {
  const book = loadBookFromDisk();
  const ch = book.chapters[SAMPLE.no - 1];
  ch.items = ch.items.map((it, i) => ({
    raw: it.raw,
    plain: SAMPLE.rowPlain(i),
    ...(i === 0 ? { terms: ['樣本-舍利子', '樣本-不異'] } : {}),
  }));
  Object.assign(ch, { image: SAMPLE.image, notes: SAMPLE.notes, views: SAMPLE.views, takeaway: SAMPLE.takeaway });
  delete ch.table;
  book.glossary = { ...book.glossary, ...SAMPLE.glossary };
  book.sources = {
    works: { ...book.sources.works, ...SAMPLE.sources.works },
    quotes: { ...book.sources.quotes, ...SAMPLE.sources.quotes },
  };
  return book;
}

// 記憶體版 localStorage
export function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _map: map,
  };
}

// 一碰就丟例外的 storage（模擬無痕模式或被瀏覽器擋掉的 iframe）
export function brokenStorage() {
  const boom = () => { throw new Error('storage blocked'); };
  return { getItem: boom, setItem: boom, removeItem: boom };
}
