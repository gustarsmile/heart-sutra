import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk, loadZhuyinFromDisk } from './helpers/loadBook.js';
import { copybook, placeOf, COLUMNS, ROWS } from '../js/copybook.js';
import { COPY_TOTAL, SOURCE } from '../js/config.js';
import { annotateForDisplay } from '../js/zhuyin.js';

const { chapters } = loadBookFromDisk();
const { lines, chars } = copybook(chapters);
// 底本（一行一頁），去掉標點就是要抄的字
const fixture = readFileSync('tests/fixtures/heart-sutra.txt', 'utf8').replace(/[^\p{Script=Han}]/gu, '');

describe('抄寫的字帖', () => {
  it('從經題開始，一字不漏、照順序，和底本一樣；標點不抄', () => {
    expect(chars.map((c) => c.ch).join('')).toBe(fixture);
  });
  it('一共 268 字：經題 8 字＋正文 260 字', () => {
    expect(chars).toHaveLength(268);
    expect(COPY_TOTAL).toBe(268);
    expect(COPY_TOTAL).toBe(8 + SOURCE.chars);
  });
  it('一小段一行，後面的標點拿掉，中間的頓號留著', () => {
    expect(lines.slice(0, 5)).toEqual(['般若波羅蜜多心經', '觀自在菩薩', '行深般若波羅蜜多時', '照見五蘊皆空', '度一切苦厄']);
    expect(lines).toContain('受、想、行、識');
    expect(lines).toContain('無色、聲、香、味、觸、法');
    expect(lines.at(-1)).toBe('菩提薩婆訶');
    for (const line of lines) expect(line, line).not.toMatch(/[，；。！？：]|^、|、$/);
  });
  it('每個字都知道自己在哪一行、那一行的第幾個', () => {
    expect(chars[12]).toEqual({ ch: '薩', line: 1, at: 4 });
    for (const { ch, line, at } of chars) expect([...lines[line]][at]).toBe(ch);
    // 頓號也佔位置：「受、想、行、識」的識是第 7 個（從 0 算是 6）
    expect(chars.find((c) => c.ch === '識')).toMatchObject({ ch: '識', at: 6 });
  });
  it('一行一行單獨標音，和整句一起標的讀音一樣（變調、般若、阿耨多羅都沒有被切壞）', () => {
    const zhuyin = loadZhuyinFromDisk();
    const han = (text) => [...text].map((c, i) => [c, annotateForDisplay(text, zhuyin)[i]]).filter(([c]) => /\p{Script=Han}/u.test(c));
    const byLine = lines.flatMap(han);
    const whole = chapters.flatMap((ch) => ch.items).flatMap((it) => han(it.raw));
    expect(byLine).toEqual(whole);
    expect(byLine.every(([, r]) => r)).toBe(true);
  });
});

describe('經卷上的位置', () => {
  it('直排、由右到左：經題自己一行，正文一行 17 個字，一共 17 行', () => {
    expect(COLUMNS).toBe(17);
    expect(ROWS).toBe(17);
    expect(placeOf(0)).toEqual({ col: 0, row: 0 });
    expect(placeOf(7)).toEqual({ col: 0, row: 7 });
    expect(placeOf(8)).toEqual({ col: 1, row: 0 }); // 觀
    expect(placeOf(24)).toEqual({ col: 1, row: 16 });
    expect(placeOf(25)).toEqual({ col: 2, row: 0 });
    expect(placeOf(267)).toEqual({ col: 16, row: 4 });
  });
  it('每個字一個位置，不重疊、不超出', () => {
    const at = chars.map((_, i) => placeOf(i));
    expect(new Set(at.map(({ col, row }) => `${col},${row}`)).size).toBe(COPY_TOTAL);
    expect(at.every(({ col, row }) => col < COLUMNS && row < ROWS)).toBe(true);
  });
});
