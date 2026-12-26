import { describe, it, expect } from 'vitest';
import { simplify, pack, unpack, isPacked, drawInk } from '../js/ink.js';

// 一筆是一串點 [x, y]，座標是佔格子的比例（0–1）
const near = (a, b, tolerance) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tolerance;
// 點到折線的最短距離
function distance(p, line) {
  if (line.length === 1) return Math.hypot(p[0] - line[0][0], p[1] - line[0][1]);
  return Math.min(...line.slice(1).map((b, i) => {
    const a = line[i];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }));
}
const curve = Array.from({ length: 200 }, (_, i) => [0.1 + 0.8 * (i / 199), 0.5 + 0.3 * Math.sin(i / 20)]);

describe('把一筆的點減少', () => {
  it('直線只留頭尾', () => {
    const line = Array.from({ length: 50 }, (_, i) => [0.1 + i * 0.01, 0.2]);
    expect(simplify(line, 0.003)).toEqual([line[0], line[49]]);
  });
  it('轉彎的地方留著，和原來的線差不到指定的距離；點少很多', () => {
    const less = simplify(curve, 0.003);
    expect(less.length).toBeLessThan(60);
    expect(less.length).toBeGreaterThan(5);
    for (const p of curve) expect(distance(p, less)).toBeLessThanOrEqual(0.003 + 1e-9);
    expect(less[0]).toEqual(curve[0]);
    expect(less.at(-1)).toEqual(curve.at(-1));
  });
  it('直角（橫折）的角不會被削掉', () => {
    const corner = [...Array.from({ length: 30 }, (_, i) => [0.2 + i * 0.02, 0.2]), ...Array.from({ length: 30 }, (_, i) => [0.78, 0.2 + i * 0.02])];
    expect(simplify(corner, 0.003)).toContainEqual([0.78, 0.2]);
  });
  it('一個點、兩個點、一直停在原地，都不出錯', () => {
    expect(simplify([[0.5, 0.5]], 0.003)).toEqual([[0.5, 0.5]]);
    expect(simplify([[0.1, 0.1], [0.9, 0.9]], 0.003)).toEqual([[0.1, 0.1], [0.9, 0.9]]);
    expect(simplify(Array.from({ length: 9 }, () => [0.4, 0.4]), 0.003)).toHaveLength(1);
  });
  it('很長的一筆（按著一直塗）不會爆掉', () => {
    const long = Array.from({ length: 30000 }, (_, i) => [0.5 + 0.4 * Math.sin(i), 0.5 + 0.4 * Math.cos(i * 1.7)]);
    expect(() => simplify(long, 0.003)).not.toThrow();
  });
});

describe('筆跡存成文字', () => {
  it('存進去、讀出來是同樣的幾筆，位置差不到格子的千分之二', () => {
    const strokes = [[[0, 0], [1, 1]], [[0.5, 0.25]], [[0.333, 0.777], [0.2, 0.9], [0.61, 0.05]]];
    const back = unpack(pack(strokes));
    expect(back.map((s) => s.length)).toEqual([2, 1, 3]);
    strokes.forEach((s, i) => s.forEach((p, j) => expect(near(p, back[i][j], 0.002)).toBe(true)));
  });
  it('存起來很小：全部是一般的英數字，不需要跳脫，寫滿一卷也才一百多 KB', () => {
    const text = pack([curve, curve, curve]);
    expect(text).toMatch(/^[A-Za-z0-9_.-]+$/);
    expect(JSON.stringify(text)).toHaveLength(text.length + 2);
    // 一個字 12 筆、每筆都是彎的，268 個字
    const heavy = pack(Array.from({ length: 12 }, () => curve.slice(0, 40)));
    expect(heavy.length * 268).toBeLessThan(400 * 1024);
  });
  it('寫到格子外面的點拉回邊上', () => {
    expect(unpack(pack([[[-0.3, 0.5], [1.4, 2]]]))).toEqual([[[0, expect.closeTo(0.5, 2)], [1, 1]]]);
  });
  // 小朋友在一格裡塗了一分鐘：20 筆，每筆 3 秒（手機一秒大約記 60 個點），一秒來回四次
  const scribble = (count, samples = 180) => Array.from({ length: count }, (_, k) => Array.from({ length: samples }, (_, i) => (
    [0.5 + 0.42 * Math.sin(i * 0.42 + k), 0.1 + 0.8 * (i / samples) + 0.03 * Math.cos(i * 0.3)])));
  it('一個字塗滿一分鐘，每一筆都還在，位置差不多', () => {
    const strokes = scribble(20);
    const back = unpack(pack(strokes));
    expect(back).toHaveLength(20);
    strokes.forEach((s, k) => { for (const p of s) expect(distance(p, back[k])).toBeLessThan(0.025); });
  });
  it('塗得再久，一個字也有長度上限，不會把儲存空間塞滿；留下的是前面的筆畫', () => {
    const strokes = scribble(300);
    const text = pack(strokes);
    expect(text.length).toBeLessThanOrEqual(6000);
    const back = unpack(text);
    expect(back.length).toBeGreaterThan(20);
    expect(near(back[0][0], strokes[0][0], 0.002)).toBe(true);
    const dots = Array.from({ length: 5000 }, (_, i) => [[(i % 70) / 70, Math.floor(i / 70) / 72]]);
    expect(pack(dots).length).toBeLessThanOrEqual(6000);
    const oneLongStroke = pack([scribble(1, 20000)[0].map(([x], i) => [x, (i % 37) / 37])]);
    expect(oneLongStroke.length).toBeLessThanOrEqual(6000);
    expect(isPacked(oneLongStroke)).toBe(true); // 從一個點的中間切斷的話，讀出來會變成沒有寫
  });
  it('沒有筆畫就是空字串；空字串讀出來是沒有筆畫', () => {
    expect(pack([])).toBe('');
    expect(pack([[]])).toBe('');
    expect(unpack('')).toEqual([]);
  });
  it('存檔被改壞的認得出來，讀出來當成沒有筆畫', () => {
    expect(isPacked(pack([curve]))).toBe(true);
    for (const junk of ['', 'AB', 'ABCD', 'ABC.', '.ABC', 'ABC..DEF', 'AB!', '<b>', 3, null, undefined, {}, ['ABC'], 'A'.repeat(6003)]) {
      expect(isPacked(junk), String(junk).slice(0, 20)).toBe(false);
      expect(unpack(junk)).toEqual([]);
    }
  });
});

// 假的畫布：記下畫了什麼
function recorder() {
  const calls = [];
  const g = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : (...args) => { calls.push([k, ...args]); }),
    set: (t, k, v) => { t[k] = v; calls.push([`${String(k)}=`, v]); return true; },
  });
  return { g, calls };
}

describe('把筆跡畫出來', () => {
  it('照位置和大小縮放：同一份筆跡，格子裡、經卷上、存成圖片都用它', () => {
    const { g, calls } = recorder();
    drawInk(g, [[[0, 0], [0.5, 1]]], { x: 10, y: 20, size: 200, width: 9, color: '#123456' });
    expect(calls).toContainEqual(['moveTo', 10, 20]);
    expect(calls).toContainEqual(['lineTo', 110, 220]);
    expect(calls).toContainEqual(['stroke']);
    expect(g.lineWidth).toBe(9);
    expect(g.strokeStyle).toBe('#123456');
    expect([g.lineCap, g.lineJoin]).toEqual(['round', 'round']);
  });
  it('只點一下的也看得到：畫成和筆畫一樣粗的圓點', () => {
    const { g, calls } = recorder();
    drawInk(g, [[[0.5, 0.5]]], { x: 0, y: 0, size: 100, width: 8, color: '#000' });
    expect(calls).toContainEqual(['arc', 50, 50, 4, 0, Math.PI * 2]);
    expect(calls).toContainEqual(['fill']);
    expect(calls.filter(([k]) => k === 'stroke')).toEqual([]);
  });
});
