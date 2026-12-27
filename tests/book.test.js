import { describe, it, expect } from 'vitest';
import { fetchJsonFromDisk } from './helpers/loadBook.js';
import { loadBook, stopCount, pages, nextRoute, prevRoute, chapterRaw, chapterPlain } from '../js/book.js';

const book = await loadBook(fetchJsonFromDisk);
const { chapters } = book;
const FILES = ['chapters', 'daily', 'glossary', 'land', 'match', 'sources'];

describe('loadBook', () => {
  it('讀進六份資料', () => {
    expect(book.chapters).toHaveLength(11);
    expect(Object.keys(book.glossary).length).toBeGreaterThan(0);
    expect(Object.keys(book.sources.quotes).length).toBeGreaterThan(0);
    expect(book.daily.items).toHaveLength(3);
    expect(book.match.pairs).toHaveLength(8);
    expect(book.land.lead).toBeTruthy();
  });
  it('讀的是 js/data/ 底下的六個檔', async () => {
    const asked = [];
    await loadBook(async (p) => { asked.push(p); return fetchJsonFromDisk(p); });
    expect(asked.sort()).toEqual(FILES.map((f) => `js/data/${f}.json`));
  });
  it('任何一份讀不到就整個失敗（不要半套資料）', async () => {
    for (const name of FILES) {
      const flaky = async (p) => { if (p.includes(name)) throw new Error('404'); return fetchJsonFromDisk(p); };
      await expect(loadBook(flaky), name).rejects.toThrow();
    }
  });
});

describe('頁序', () => {
  it('第 1–11 頁 → 比喻配對 → 全文讀誦 → 全文抄寫 → 到彼岸，共 15 頁', () => {
    expect(pages(chapters)).toEqual([
      'ch/1', 'ch/2', 'ch/3', 'ch/4', 'ch/5', 'ch/6', 'ch/7', 'ch/8', 'ch/9', 'ch/10', 'ch/11', 'match', 'read', 'copy', 'land',
    ]);
  });
  it('nextRoute', () => {
    expect(nextRoute(chapters, '')).toBe('ch/1'); // 封面的下一頁
    expect(nextRoute(chapters, 'ch/11')).toBe('match');
    expect(nextRoute(chapters, 'match')).toBe('read');
    expect(nextRoute(chapters, 'read')).toBe('copy');
    expect(nextRoute(chapters, 'copy')).toBe('land');
    expect(nextRoute(chapters, 'land')).toBeNull();
    expect(nextRoute(chapters, 'daily')).toBeNull(); // 不在頁序裡
    expect(nextRoute(chapters, 'scroll')).toBeNull(); // 抄好的經卷也不在：從抄寫頁過去、再從那裡回來
    expect(nextRoute(chapters, 'ch/12')).toBeNull(); // 沒有這一頁
  });
  it('prevRoute', () => {
    expect(prevRoute(chapters, 'ch/1')).toBe(''); // 回封面
    expect(prevRoute(chapters, 'match')).toBe('ch/11');
    expect(prevRoute(chapters, 'land')).toBe('copy');
    expect(prevRoute(chapters, 'copy')).toBe('read');
    expect(prevRoute(chapters, '')).toBeNull();
    expect(prevRoute(chapters, 'about')).toBeNull();
  });
  it('大船要走 12 步到對岸：一頁一步，加上「比喻配對」', () => {
    expect(stopCount(chapters)).toBe(12);
  });
});

describe('原文處理', () => {
  it('chapterRaw、chapterPlain 是整頁的原文和白話', () => {
    expect(chapterRaw(chapters[2])).toBe('舍利子！色不異空，空不異色；色即是空，空即是色。受、想、行、識，亦復如是。');
    expect(chapterPlain(chapters[8])).toBe('過去、現在、未來的每一位佛，也都是依靠這樣的大智慧，得到最高、真正、完全的覺悟。');
  });
});
