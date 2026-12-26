import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk } from './helpers/loadBook.js';
import { chapterRaw, chapterPlain } from '../js/book.js';
import { SOURCE, BOOK_TITLE } from '../js/config.js';

// 定稿的原文（含本書加的標點）：一行一頁。白話定稿：一行一頁，2026-12-25 給書的主人看過，2026-12-26 審稿後經他同意改了五句
const read = (name) => readFileSync(`tests/fixtures/${name}`, 'utf8').split(/\r?\n/).filter(Boolean);
const rawPages = read('heart-sutra.txt');
const plainPages = read('plain.txt');
const han = (s) => s.replace(/[^㐀-鿿]/g, '');

const { chapters } = loadBookFromDisk();
const body = han(chapters.slice(1).map(chapterRaw).join(''));

// 《大正藏》的 260 個字：從下載的那幾行接起來，去掉前後的經題
const canonText = han(readFileSync('tests/fixtures/cbeta-lines.txt', 'utf8').split('\n')
  .filter((l) => l.startsWith('T08n0251_')).map((l) => l.split('\t')[1]).join(''));
const base = canonText.slice(canonText.indexOf('觀自在菩薩行深'), canonText.lastIndexOf('般若波羅蜜多心經'));

describe('經文逐字比對', () => {
  it('每一頁的原文就是定稿的那一行（連標點）', () => {
    expect(rawPages).toHaveLength(11);
    expect(chapters.map(chapterRaw)).toEqual(rawPages);
  });

  it('經題八個字；正文正好 260 個字（封面和「關於本書」寫的字數）', () => {
    expect(han(chapterRaw(chapters[0]))).toBe('般若波羅蜜多心經');
    expect(BOOK_TITLE).toBe('般若波羅蜜多心經');
    expect([...body]).toHaveLength(260);
    expect(SOURCE.chars).toBe(260);
  });

  // 這裡不可以先把某個字換掉再比：以前寫了「呪換成咒」，結果把「底本寫作呪」這個錯誤的說法也一起放過了（2026-12-26 審稿）
  it('和《大正藏》玄奘譯本（T0251）一個字一個字比：只差咒語裡的七個字', () => {
    const differs = [...base].flatMap((ch, i) => (ch === [...body][i] ? [] : [[i, `${ch}→${[...body][i]}`]]));
    expect([...base]).toHaveLength(260);
    expect(differs.map(([, d]) => d)).toEqual(['帝→諦', '帝→諦', '般→波', '帝→諦', '般→波', '帝→諦', '莎→薩']);
    expect(differs.every(([i]) => i >= body.indexOf('揭諦揭諦'))).toBe(true);
  });

  // 「關於本書」照這兩件事寫（tests/views.test.js 檢查畫面上的字）
  it('「咒」字：底本六處都寫「咒」，和書裡一樣；寫「呪」的是書裡引的古註', () => {
    expect(base.split('咒').length - 1).toBe(6);
    expect(base).not.toContain('呪');
    const { quotes } = loadBookFromDisk().sources;
    expect(Object.entries(quotes).filter(([, q]) => q.line && q.quote.includes('咒')).map(([id]) => id)).toEqual([]);
    expect(Object.values(quotes).filter((q) => q.quote.includes('呪')).length).toBeGreaterThan(3);
  });
});

describe('白話就是主人看過的那一份', () => {
  it('每一頁的白話接起來，和定稿一字不差', () => {
    expect(plainPages).toHaveLength(11);
    expect(chapters.map(chapterPlain)).toEqual(plainPages);
  });
});
