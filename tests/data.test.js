import { describe, it, expect } from 'vitest';
import { loadBookFromDisk } from './helpers/loadBook.js';
import { LAMP_COUNTS, TOTAL_LAMPS, PARTS } from '../js/config.js';
import { ART_MANIFEST, THUMBS } from '../scripts/art-manifest.mjs';

const { chapters, glossary, sources, daily, match } = loadBookFromDisk();
const bare = (s) => s.replace(/[，。；：、！？「」『』…\s]/g, '');
const allRaw = chapters.map((c) => c.items.map((it) => it.raw).join('')).join('');
const text = (x) => typeof x === 'string' && x.trim().length > 0;

describe('章節結構', () => {
  it('11 頁，編號與 id 連續，頁名和 config 的 PARTS 一致', () => {
    expect(chapters).toHaveLength(11);
    chapters.forEach((ch, i) => {
      expect(ch.no).toBe(i + 1);
      expect(ch.id).toBe(`ch${String(i + 1).padStart(2, '0')}`);
      expect(ch.title).toBe(PARTS[i]);
    });
    expect(new Set(PARTS).size).toBe(11);
  });

  it('每一頁都有副題、導讀、插圖說明和一句帶走的話', () => {
    const missing = [];
    for (const c of chapters) for (const f of ['subtitle', 'art', 'alt', 'lead', 'takeaway']) if (!text(c[f])) missing.push(`${c.id}.${f}`);
    expect(missing).toEqual([]);
  });

  it('蓮花：一小句一朵，合計 34 朵；每一句都有原文和白話', () => {
    expect(chapters.map((c) => c.items.length)).toEqual([1, 3, 3, 4, 4, 2, 2, 5, 2, 6, 2]);
    expect(chapters.map((c) => c.items.length)).toEqual(LAMP_COUNTS);
    expect(LAMP_COUNTS.reduce((a, b) => a + b, 0)).toBe(TOTAL_LAMPS);
    expect(TOTAL_LAMPS).toBe(34);
    for (const c of chapters) for (const it of c.items) expect(text(it.raw) && text(it.plain), `${c.id}｜${it.raw}`).toBe(true);
  });

  it('插圖：每頁一張，都在清單裡，沒有共用', () => {
    expect(new Set(chapters.map((c) => c.art)).size).toBe(11);
    for (const c of chapters) expect(ART_MANIFEST, c.id).toContain(c.art);
  });
});

describe('難詞', () => {
  it('每個詞條都有 term 與 note', () => {
    expect(Object.keys(glossary).length).toBeGreaterThan(25);
    for (const [key, e] of Object.entries(glossary)) expect(text(e.term) && text(e.note), key).toBe(true);
  });

  it('引用的詞條都存在；同一句裡的難詞彼此不重疊，每一個都點得到', () => {
    const bad = [];
    for (const c of chapters) {
      for (const it of c.items) {
        const taken = [];
        for (const key of it.terms || []) {
          const e = glossary[key];
          if (!e) { bad.push(`${c.id}：沒有詞條「${key}」`); continue; }
          let at = -1;
          let from = 0;
          for (;;) {
            at = it.raw.indexOf(e.term, from);
            if (at < 0 || !taken.some(([s, t]) => at < t && at + e.term.length > s)) break;
            from = at + 1;
          }
          if (at < 0) bad.push(`${c.id}：「${it.raw}」裡放不下「${e.term}」`);
          else taken.push([at, at + e.term.length]);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('沒有孤兒詞條', () => {
    const used = new Set(chapters.flatMap((c) => c.items.flatMap((it) => it.terms || [])));
    expect(Object.keys(glossary).filter((k) => !used.has(k))).toEqual([]);
  });
});

describe('十二因緣的表（第 6 頁）', () => {
  const { table } = chapters[5];
  it('十二個，順序照經論；只有第 6 頁有表', () => {
    expect(table.rows.map((r) => r.name)).toEqual(['無明', '行', '識', '名色', '六入', '觸', '受', '愛', '取', '有', '生', '老死']);
    expect(chapters.filter((c) => c.table).map((c) => c.no)).toEqual([6]);
  });
  it('每一個的古註原文都在標的那段引文裡，也都有白話', () => {
    const quoted = table.src.map((id) => sources.quotes[id].quote).join('');
    for (const r of table.rows) {
      expect(quoted, r.name).toContain(r.raw);
      expect(text(r.plain), r.name).toBe(true);
    }
  });
  it('每一個都有一張圖：檔名、圖的說明、一句「畫的是什麼」', () => {
    for (const r of table.rows) {
      expect(r.art, r.name).toMatch(/^n\d\d-[a-z-]+\.webp$/);
      expect(text(r.alt) && r.alt.length > 10, r.name).toBe(true);
      expect(text(r.motif), r.name).toBe(true);
    }
    expect(table.rows.map((r) => r.art.slice(1, 3))).toEqual(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']);
    expect(new Set(table.rows.map((r) => r.alt)).size).toBe(12);
  });
});

describe('十二因緣的分組', () => {
  it('過去、現在、未來三世，照宗泐、如玘的分法：2、5、3、2 個', () => {
    const groups = [];
    for (const r of chapters[5].table.rows) {
      if (groups.at(-1)?.[0] !== r.group) groups.push([r.group, 0]);
      groups.at(-1)[1] += 1;
    }
    expect(groups).toEqual([['過去種的因', 2], ['現在受的果', 5], ['現在種的因', 3], ['未來受的果', 2]]);
  });
});

// 每頁原本有一題「生活裡的這一段」，2026-12-26 書的主人決定拿掉：
// 《心經》偏自悟自得，用生活裡的例子來講，容易讓人誤會
describe('沒有生活情境題', () => {
  it('資料裡沒有留下情境題的欄位', () => {
    for (const c of chapters) expect(Object.keys(c), c.id).not.toContain('scenario');
  });
});

describe('每日照見', () => {
  it('三項，各有名稱與一句話；引文是經文裡的句子', () => {
    expect(daily.items).toHaveLength(3);
    for (const it of daily.items) expect(text(it.name) && text(it.ask), it.name).toBe(true);
    expect(bare(daily.quote).length).toBeGreaterThan(10);
    expect(bare(allRaw)).toContain(bare(daily.quote));
    for (const s of [daily.intro, daily.closing.none, daily.closing.some, daily.closing.all, daily.totalNote]) expect(text(s)).toBe(true);
  });
  it('寫明這三件是編者想的，不是經文的註解', () => {
    expect(daily.intro).toContain('編者');
  });
});

describe('比喻配對', () => {
  it('八組，沒有重複；經文都在原文裡，每組有圖、有比喻', () => {
    expect(match.pairs).toHaveLength(8);
    for (const f of ['id', 'raw', 'thumb', 'simile']) expect(new Set(match.pairs.map((p) => p[f])).size, f).toBe(8);
    for (const p of match.pairs) {
      expect(bare(allRaw), p.id).toContain(bare(p.raw));
      expect(THUMBS.map((t) => t.file), p.id).toContain(p.thumb);
      expect(text(p.alt), p.id).toBe(true);
    }
    expect(text(match.lead) && text(match.done)).toBe(true);
  });
});
