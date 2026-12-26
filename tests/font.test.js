// 抄寫頁的楷書字型（assets/fonts/，由 scripts/kai-font.py 產生）
import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { loadBookFromDisk } from './helpers/loadBook.js';
import { readWoff } from './helpers/woff.js';
import { copybook } from '../js/copybook.js';

const css = readFileSync('css/style.css', 'utf8');
const FILE = 'assets/fonts/tw-kai-sutra.woff';

describe('抄寫頁的楷書字型', () => {
  it('要抄的每個字都在裡面（少一個字，那個字會變成別的字體）', () => {
    const { chars } = readWoff(FILE);
    const needed = [...new Set(copybook(loadBookFromDisk().chapters).chars.map((c) => c.ch))];
    expect(needed).toHaveLength(117);
    expect(needed.filter((c) => !chars.has(c))).toEqual([]);
  });
  it('檔案不大：只有經文用到的字', () => {
    expect(statSync(FILE).size).toBeLessThan(100 * 1024);
  });
  it('上緣加下緣剛好是一個字框，格子裡和經卷上的字才會在正中間；經卷的畫法用的是同一個數字', () => {
    const { em, ascent, descent } = readWoff(FILE);
    expect(ascent - descent).toBe(em);
    expect(readFileSync('js/ui/scrollPaper.js', 'utf8')).toContain(`const BASELINE = ${ascent} / ${em};`);
  });
  it('字型檔裡留著原來的授權說明', () => {
    expect(readWoff(FILE).names).toContain('Open Government Data License');
  });
  it('CSS 載入的就是這個檔；淡色的字和經卷都用它', () => {
    const face = /@font-face\s*{([^}]*)}/.exec(css)?.[1] ?? '';
    expect(face).toContain(`url("../${FILE}")`);
    const family = /font-family:\s*("[^"]+")/.exec(face)[1];
    expect(/--kai:\s*([^;]+);/.exec(css)[1].startsWith(family)).toBe(true);
    for (const sel of ['.copy-guide', '.scroll-paper']) {
      const rule = new RegExp(`\\${sel} {([^}]*)}`).exec(css)?.[1] ?? '';
      expect(rule, sel).toMatch(/font-family: var\(--kai\)|font: [^;]*var\(--kai\)/);
    }
  });
});
