import { describe, it, expect } from 'vitest';
import { memoryStorage, brokenStorage } from './helpers/loadBook.js';
import { createCopying } from '../js/copying.js';
import { COPY_KEY, COPY_TOTAL } from '../js/config.js';

const line = [[0.1, 0.5], [0.9, 0.5]]; // 一橫
const tall = [[0.5, 0.1], [0.5, 0.9]]; // 一豎
// 抄好前面 n 個字
const copyFirst = (c, n) => { for (let i = 0; i < n; i += 1) { c.write(i, [line]); c.finish(i); } };
const shape = (strokes) => strokes.map((s) => s.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]));

describe('全文抄寫的紀錄：抄到哪', () => {
  it('還沒開始：沒有筆畫，從第一個字開始', () => {
    const storage = memoryStorage();
    const c = createCopying(storage);
    expect([c.count(), c.next(), c.strokes(0), c.hasInk()]).toEqual([0, 0, [], false]);
    expect(storage.getItem(COPY_KEY)).toBeNull();
  });
  it('寫好一個字，下一次就從下一個字開始', () => {
    const storage = memoryStorage();
    copyFirst(createCopying(storage), 1);
    const again = createCopying(storage);
    expect([again.count(), again.next()]).toEqual([1, 1]);
    expect(again.isDone(0)).toBe(true);
    expect(again.isDone(1)).toBe(false);
    expect(shape(again.strokes(0))).toEqual([line]);
  });
  it('寫到一半就離開：回來還是那個字，寫好的幾筆都在', () => {
    const storage = memoryStorage();
    const c = createCopying(storage);
    copyFirst(c, 12);
    c.write(12, [line]);
    c.write(12, [line, tall]);
    const again = createCopying(storage);
    expect([again.count(), again.next()]).toEqual([12, 12]); // 還沒按「寫好了」，不算抄好
    expect(shape(again.strokes(12))).toEqual([line, tall]);
    expect(again.hasInk()).toBe(true);
  });
  it('格子裡什麼都沒寫，按「寫好了」不算', () => {
    const c = createCopying(memoryStorage());
    c.finish(0);
    expect([c.count(), c.next()]).toEqual([0, 0]);
    copyFirst(c, 3);
    c.write(3, []);
    c.finish(3);
    expect([c.count(), c.next()]).toEqual([3, 3]);
  });
  it('回頭重寫前面的字：擦掉之後，下次先補那個字；補好了再回到原來抄到的地方', () => {
    const c = createCopying(memoryStorage());
    copyFirst(c, 12);
    c.write(5, []);
    expect([c.count(), c.next(), c.strokes(5)]).toEqual([11, 5, []]);
    c.write(5, [tall]);
    c.finish(5);
    expect([c.count(), c.next()]).toEqual([12, 12]);
    expect(shape(c.strokes(5))).toEqual([tall]);
  });
  it('268 個字都寫好，就抄完了', () => {
    const c = createCopying(memoryStorage());
    copyFirst(c, COPY_TOTAL - 1);
    expect(c.next()).toBe(COPY_TOTAL - 1);
    c.write(COPY_TOTAL - 1, [line]);
    c.finish(COPY_TOTAL - 1);
    expect([c.count(), c.next()]).toEqual([COPY_TOTAL, null]);
  });
  it('抄新的一卷：全部清掉，從頭開始', () => {
    const storage = memoryStorage();
    const c = createCopying(storage);
    copyFirst(c, 20);
    c.clear();
    expect([c.count(), c.next(), c.hasInk(), c.strokes(3)]).toEqual([0, 0, false, []]);
    expect(storage.getItem(COPY_KEY)).toBeNull();
    expect(createCopying(storage).next()).toBe(0);
  });
});

describe('全文抄寫的紀錄：存檔', () => {
  it('存在 xinjingCopy.v1 這個鍵（書上線之後不能再改）', () => {
    const storage = memoryStorage();
    copyFirst(createCopying(storage), 1);
    expect(COPY_KEY).toBe('xinjingCopy.v1');
    expect(JSON.parse(storage.getItem('xinjingCopy.v1'))).toEqual({ v: 1, upTo: 1, ink: { 0: expect.any(String) } });
  });
  it('存檔壞掉、版本不對：當成還沒開始', () => {
    for (const raw of ['{oops', '"x"', '[]', 'null', JSON.stringify({ v: 2, upTo: 3, ink: { 0: 'AAA' } }), JSON.stringify({ v: 1 }), JSON.stringify({ v: 1, upTo: 3, ink: ['AAA'] })]) {
      const c = createCopying(memoryStorage({ [COPY_KEY]: raw }));
      expect([c.count(), c.next(), c.hasInk()], raw).toEqual([0, 0, false]);
    }
  });
  it('只有幾個字壞掉：壞的丟掉，好的留著', () => {
    const ink = { 0: 'AAABBB', 1: 'AB', 2: 7, 3: 'AAABBB', 268: 'AAA', '-1': 'AAA', x: 'AAA' };
    const c = createCopying(memoryStorage({ [COPY_KEY]: JSON.stringify({ v: 1, upTo: 4, ink }) }));
    expect([0, 1, 2, 3].map((i) => c.isDone(i))).toEqual([true, false, false, true]);
    expect([c.count(), c.next(), c.strokes(268)]).toEqual([2, 1, []]);
  });
  it('「抄到第幾個字」的數字不對：筆畫還在，從頭一個一個確認', () => {
    for (const upTo of [-1, 2.5, 'x', null, 999]) {
      const c = createCopying(memoryStorage({ [COPY_KEY]: JSON.stringify({ v: 1, upTo, ink: { 0: 'AAABBB' } }) }));
      expect([c.count(), c.next()], String(upTo)).toEqual([0, 0]);
      expect(c.strokes(0)).toHaveLength(1);
    }
  });
  it('存得進去的時候 isKept 是 true', () => {
    const c = createCopying(memoryStorage());
    expect(c.isKept()).toBe(true); // 還沒寫，沒有東西會不見
    c.write(0, [line]);
    expect(c.isKept()).toBe(true);
  });
  it('儲存空間不能用（無痕模式、被擋掉的 iframe）：不丟例外，這次開著的期間照樣記得，並且知道沒存到', () => {
    for (const storage of [brokenStorage(), null]) {
      const c = createCopying(storage);
      expect(() => copyFirst(c, 3)).not.toThrow();
      expect([c.count(), c.next(), c.isKept()]).toEqual([3, 3, false]);
      c.refresh();
      expect(c.count()).toBe(3);
    }
  });
  it('空間滿了：手上的不會被舊的存檔蓋掉；空出位置之後，下一筆會全部補存', () => {
    const storage = memoryStorage();
    const c = createCopying(storage);
    copyFirst(c, 2);
    const { setItem } = storage;
    storage.setItem = () => { throw new Error('QuotaExceededError'); };
    c.write(2, [line]);
    c.finish(2);
    c.refresh();
    expect([c.count(), c.isKept()]).toEqual([3, false]);
    expect(createCopying(storage).count()).toBe(2);
    storage.setItem = setItem;
    c.write(3, [tall]);
    expect(c.isKept()).toBe(true);
    expect(createCopying(storage).count()).toBe(3);
  });
  it('另一個分頁也在抄：兩邊寫的都留著', () => {
    const storage = memoryStorage();
    const a = createCopying(storage);
    const b = createCopying(storage);
    copyFirst(a, 2);
    b.refresh();
    expect(b.count()).toBe(2);
    a.write(2, [line]);
    a.finish(2);
    b.write(3, [tall]);
    expect(createCopying(storage).strokes(2)).toHaveLength(1);
    expect(createCopying(storage).strokes(3)).toHaveLength(1);
  });
});
