import { describe, it, expect } from 'vitest';
import { existsSync, statSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
import { ART_MANIFEST, BOAT, THUMBS } from '../scripts/art-manifest.mjs';
import * as artPrompts from '../scripts/art-prompts.mjs';
import { RIVER_ART, ARRIVE_ART, BOAT_ART } from '../js/config.js';
import { loadBookFromDisk } from './helpers/loadBook.js';

const { PROMPTS, PREFIX, promptFor } = artPrompts;
const { chapters, match } = loadBookFromDisk();
const chainArts = chapters[5].table.rows.map((r) => r.art); // 十二因緣的表，一個一張
const path = (f) => `assets/art/${f}`;
const pixels = async (f) => {
  const { data, info } = await sharp(path(f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, ...info };
};

describe('插圖', () => {
  it('清單 26 張都在 assets/art/', () => {
    expect(ART_MANIFEST).toHaveLength(26);
    expect(new Set(ART_MANIFEST).size).toBe(26);
    for (const f of ART_MANIFEST) expect(existsSync(path(f)), f).toBe(true);
  });
  it('每一頁用的插圖都在清單裡，而且沒有兩頁共用同一張', () => {
    const used = chapters.map((c) => c.art);
    expect(used).toHaveLength(11);
    for (const f of used) expect(ART_MANIFEST, f).toContain(f);
    expect(new Set(used).size).toBe(used.length);
  });
  it('十二因緣的十二張各不相同', () => {
    expect(chainArts).toHaveLength(12);
    expect(new Set(chainArts).size).toBe(12);
  });
  it('清單＝封面＋每頁一張＋「到彼岸」的河與合照＋十二因緣的十二張，沒有多的', () => {
    expect([...ART_MANIFEST].sort()).toEqual(['cover.webp', RIVER_ART, ARRIVE_ART, ...chapters.map((c) => c.art), ...chainArts].sort());
  });
  it('清單裡每一張（和小船）都有提示詞（之後才重畫得出來）', () => {
    for (const f of [...ART_MANIFEST, BOAT]) expect(PROMPTS[f.replace(/\.webp$/, '')], f).toBeTruthy();
    expect(Object.keys(PROMPTS)).toHaveLength(ART_MANIFEST.length + 1);
  });
  it('完整提示詞＝畫風前綴＋場景；全書用同一段前綴（小船是去背素材，不加前綴）', () => {
    for (const [name, p] of Object.entries(PROMPTS)) {
      expect(promptFor(name), name).toBe((name === 'boat' ? '' : PREFIX) + p.scene);
    }
    // 《十善業道經》那本的教訓：指定單一主色，整張畫會偏向那個顏色
    expect(PREFIX).not.toContain('主色');
    expect(PREFIX).toContain('畫中不得出現任何文字');
    expect(promptFor('沒有這張')).toBeNull();
  });
  it('河的地圖是直的，十二因緣的圖是方的，其他插圖是 3:2 的橫圖', async () => {
    for (const f of ART_MANIFEST) {
      const { width, height } = await sharp(path(f)).metadata();
      const ratio = f === RIVER_ART ? 2 / 3 : chainArts.includes(f) ? 1 : 3 / 2;
      expect(width / height, f).toBeCloseTo(ratio, 1);
      expect(Math.min(width, height), f).toBeGreaterThanOrEqual(680);
    }
  });
});

describe('「到彼岸」的小船', () => {
  it('config.js 和清單寫的是同一張；背景是透明的，船在中間', async () => {
    expect(BOAT).toBe(BOAT_ART);
    const { data, width, height } = await pixels(BOAT);
    const alpha = (x, y) => data[(y * width + x) * 4 + 3];
    for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]) expect(alpha(x, y), `${x},${y}`).toBe(0);
    expect(alpha(Math.floor(width / 2), Math.floor(height * 0.8))).toBe(255);
  });
  it('綠色的背景去乾淨了：看得見的地方沒有鮮綠色', async () => {
    const { data } = await pixels(BOAT);
    let green = 0;
    let shown = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 40) continue;
      shown += 1;
      if (data[i + 1] - Math.max(data[i], data[i + 2]) > 60) green += 1;
    }
    expect(shown).toBeGreaterThan(10000);
    expect(green / shown).toBeLessThan(0.002);
  });
});

describe('「比喻配對」的小圖', () => {
  it('八張小圖就是 match.json 用的那八張，都是正方形，從各頁的插圖裁出來', async () => {
    expect(THUMBS.map((t) => t.file).sort()).toEqual(match.pairs.map((p) => p.thumb).sort());
    const pageArts = chapters.map((c) => c.art.replace(/\.webp$/, ''));
    for (const t of THUMBS) {
      expect(pageArts, t.file).toContain(t.from);
      const { width, height } = await sharp(path(t.file)).metadata();
      expect([width, height], t.file).toEqual([192, 192]);
    }
  });
  it('從哪一頁裁的，就是配那一頁的經文', () => {
    for (const p of match.pairs) {
      const page = chapters.find((c) => c.items.some((it) => it.raw.includes(p.raw)));
      expect(page, p.raw).toBeTruthy();
      const thumb = THUMBS.find((t) => t.file === p.thumb);
      expect(`${thumb.from}.webp`, p.raw).toBe(page.art);
    }
  });
});

describe('檔案', () => {
  it('assets/art/ 沒有清單以外的檔案，總體積在 4MB 內', () => {
    const files = readdirSync('assets/art');
    const known = [...ART_MANIFEST, BOAT, ...THUMBS.map((t) => t.file)];
    for (const f of files) expect(known, f).toContain(f);
    const total = files.reduce((s, f) => s + statSync(path(f)).size, 0);
    expect(total).toBeLessThan(4 * 1024 * 1024);
  });
  it('社群預覽圖 og.png 是 1200×630，在 500KB 內', async () => {
    expect(existsSync('assets/og.png')).toBe(true);
    expect(statSync('assets/og.png').size).toBeLessThan(500 * 1024);
    const { width, height } = await sharp('assets/og.png').metadata();
    expect([width, height]).toEqual([1200, 630]);
  });
});
