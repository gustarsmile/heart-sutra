import { describe, it, expect } from 'vitest';
import { loadBookFromDisk, memoryStorage, brokenStorage } from './helpers/loadBook.js';
import { createStore } from '../js/state.js';
import { stopCount } from '../js/book.js';
import { SAVE_KEY, TOTAL_LAMPS } from '../js/config.js';

// 蓮花在程式裡沿用《太上感應篇》那本的名字（lamps、lightLamp、isLit），畫面上一律稱「蓮花」
const { chapters } = loadBookFromDisk();
const ch5 = chapters[4]; // 〈空中無色〉4 朵
const lightAll = (s, ch) => ch.items.forEach((_, i) => s.lightLamp(ch.id, i));

describe('蓮花', () => {
  it('點開一朵：第一次回 true，重複點回 false，只算一朵', () => {
    const s = createStore(memoryStorage());
    expect(s.lightLamp('ch05', 0)).toBe(true);
    expect(s.lightLamp('ch05', 0)).toBe(false);
    expect(s.isLit('ch05', 0)).toBe(true);
    expect(s.isLit('ch05', 1)).toBe(false);
    expect(s.litCount('ch05')).toBe(1);
    expect(s.totalLit()).toBe(1);
  });
  it('各頁分開計數，總數加總', () => {
    const s = createStore(memoryStorage());
    s.lightLamp('ch05', 0); s.lightLamp('ch05', 3); s.lightLamp('ch06', 1);
    expect(s.litCount('ch05')).toBe(2);
    expect(s.litCount('ch06')).toBe(1);
    expect(s.litCount('ch07')).toBe(0);
    expect(s.totalLit()).toBe(3);
  });
  it('一頁的蓮花全部點開，這一頁才算讀完', () => {
    const s = createStore(memoryStorage());
    for (let i = 0; i < 3; i += 1) s.lightLamp('ch05', i);
    expect(s.isChapterComplete(ch5)).toBe(false);
    s.lightLamp('ch05', 3);
    expect(s.isChapterComplete(ch5)).toBe(true);
  });
  it('全書點開時，總數是 34', () => {
    const s = createStore(memoryStorage());
    for (const ch of chapters) lightAll(s, ch);
    expect(s.totalLit()).toBe(TOTAL_LAMPS);
    expect(chapters.every((c) => s.isChapterComplete(c))).toBe(true);
  });
});

describe('小船走了幾步 stopsDone()', () => {
  it('讀完一頁走一步；「比喻配對」完成也走一步；全部做完是 12 步', () => {
    const s = createStore(memoryStorage());
    expect(s.stopsDone(chapters)).toBe(0);
    s.lightLamp('ch05', 0); // 只點開一朵，還沒讀完
    expect(s.stopsDone(chapters)).toBe(0);
    lightAll(s, ch5);
    expect(s.stopsDone(chapters)).toBe(1);
    s.setMatchDone();
    expect(s.stopsDone(chapters)).toBe(2);
    for (const ch of chapters) lightAll(s, ch);
    expect(s.stopsDone(chapters)).toBe(12);
    expect(s.stopsDone(chapters)).toBe(stopCount(chapters));
  });
  it('清除進度之後歸零', () => {
    const s = createStore(memoryStorage());
    lightAll(s, ch5); s.setMatchDone();
    s.reset();
    expect(s.stopsDone(chapters)).toBe(0);
  });
});

describe('其他進度', () => {
  it('配對、上次位置', () => {
    const s = createStore(memoryStorage());
    expect(s.isMatchDone()).toBe(false);
    s.setMatchDone();
    expect(s.isMatchDone()).toBe(true);
    expect(s.getLast()).toBe('');
    s.setLast('ch/5');
    expect(s.getLast()).toBe('ch/5');
  });
});

describe('保存', () => {
  it('重建 store 之後資料還在', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    a.lightLamp('ch05', 3); a.setMatchDone(); a.setLast('ch/5');
    const b = createStore(storage);
    expect(b.isLit('ch05', 3)).toBe(true);
    expect(b.isMatchDone()).toBe(true);
    expect(b.getLast()).toBe('ch/5');
  });
  it('存在 xinjingBook.v1 這個鍵，蓮花記在 lamps 欄位（書上線之後不能再改，改了讀者的進度就讀不回來）', () => {
    const storage = memoryStorage();
    const s = createStore(storage);
    s.lightLamp('ch05', 3); s.setLast('ch/5');
    expect(SAVE_KEY).toBe('xinjingBook.v1');
    expect(JSON.parse(storage.getItem('xinjingBook.v1'))).toEqual({ v: 1, lamps: { ch05: [3] }, match: false, last: 'ch/5' });
  });
  it('以前試讀時存下的情境題選擇不再留著，蓮花和讀到哪都還在', () => {
    const storage = memoryStorage({ [SAVE_KEY]: JSON.stringify({ v: 1, lamps: { ch05: [3] }, scenario: { ch05: 1 }, match: true, last: 'ch/5' }) });
    const s = createStore(storage);
    expect(s.isLit('ch05', 3)).toBe(true);
    expect(s.isMatchDone()).toBe(true);
    expect(s.getLast()).toBe('ch/5');
    s.lightLamp('ch05', 0);
    expect(JSON.parse(storage.getItem(SAVE_KEY))).toEqual({ v: 1, lamps: { ch05: [3, 0] }, match: true, last: 'ch/5' });
  });
  it('不會去讀別本書的存檔（同一個網域底下，各存各的）', () => {
    const other = JSON.stringify({ v: 1, lamps: { ch05: [0, 1, 2] }, match: true, last: 'ch/9' });
    const s = createStore(memoryStorage({ 'yinzhiBook.v1': other }));
    expect(s.totalLit()).toBe(0);
    expect(s.isMatchDone()).toBe(false);
  });
  it('reset 清空並移除存檔', () => {
    const storage = memoryStorage();
    const s = createStore(storage);
    s.lightLamp('ch05', 0);
    s.reset();
    expect(s.totalLit()).toBe(0);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
  });
});

describe('存檔出問題時不當機', () => {
  it('storage 一碰就丟例外：功能照常，只是不保存', () => {
    const s = createStore(brokenStorage());
    expect(s.lightLamp('ch05', 0)).toBe(true);
    expect(s.litCount('ch05')).toBe(1);
    expect(() => s.reset()).not.toThrow();
  });
  it('沒有 storage（傳 null）也能用', () => {
    const s = createStore(null);
    s.setLast('ch/2');
    expect(s.getLast()).toBe('ch/2');
  });
  it.each([
    ['亂碼', '{not json'],
    ['舊版號', JSON.stringify({ v: 0, lamps: { ch05: [0, 1] } })],
    ['不是物件', '"hello"'],
    ['null', 'null'],
    ['欄位型別不對', JSON.stringify({ v: 1, lamps: 'x', match: 'yes', last: 42 })],
  ])('存檔內容是%s → 當成沒有存檔', (_, raw) => {
    const s = createStore(memoryStorage({ [SAVE_KEY]: raw }));
    expect(s.totalLit()).toBe(0);
    expect(s.getLast()).toBe('');
    expect(s.isMatchDone()).toBe(false);
    expect(s.stopsDone(chapters)).toBe(0);
    expect(s.lightLamp('ch05', 0)).toBe(true);
  });
  it('存檔裡的蓮花索引不合理（負數、小數、字串、重複）會被丟掉', () => {
    const raw = JSON.stringify({ v: 1, lamps: { ch05: [0, 0, -1, 1.5, '2', 3] }, match: false, last: '' });
    const s = createStore(memoryStorage({ [SAVE_KEY]: raw }));
    expect(s.litCount('ch05')).toBe(2); // 只留 0 和 3
  });
});

describe('同時開兩個分頁（共用同一份存檔）', () => {
  it('兩邊各自點蓮花，不會互相蓋掉', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    const b = createStore(storage);
    for (let i = 0; i < 5; i += 1) b.lightLamp('ch08', i);
    a.lightLamp('ch05', 0); // a 的記憶體裡還沒有 b 的進度
    expect(createStore(storage).totalLit()).toBe(6);
    expect(a.totalLit()).toBe(6);
  });
  it('配對、上次位置也一樣不互蓋', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    const b = createStore(storage);
    b.setMatchDone();
    a.setLast('ch/3');
    const fresh = createStore(storage);
    expect(fresh.isMatchDone()).toBe(true);
    expect(fresh.getLast()).toBe('ch/3');
  });
  it('refresh() 之後看得到另一個分頁的進度；那邊清除，這邊也跟著清空', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    const b = createStore(storage);
    b.lightLamp('ch06', 1);
    expect(a.totalLit()).toBe(0);
    a.refresh();
    expect(a.isLit('ch06', 1)).toBe(true);
    b.reset();
    a.refresh();
    expect(a.totalLit()).toBe(0);
  });
  it('這一朵在另一個分頁已經點開：這邊再點回 false（不重複計數）', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    createStore(storage).lightLamp('ch05', 0);
    expect(a.lightLamp('ch05', 0)).toBe(false);
    expect(a.litCount('ch05')).toBe(1);
  });
});

describe('存不進去的時候', () => {
  it('寫入失敗（容量滿了）：之後的操作不會被 storage 裡的舊資料蓋掉', () => {
    const old = JSON.stringify({ v: 1, lamps: { ch05: [0] }, match: false, last: '' });
    const storage = { getItem: () => old, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
    const s = createStore(storage);
    s.lightLamp('ch05', 1);
    s.lightLamp('ch05', 2);
    expect(s.litCount('ch05')).toBe(3); // 沒有因為重讀舊存檔而掉回 1 或 2
    s.refresh();
    expect(s.litCount('ch05')).toBe(3);
  });
  it('讀得到但一直丟例外的 storage：refresh 不會清掉記憶體裡的進度', () => {
    const s = createStore(brokenStorage());
    s.lightLamp('ch05', 0);
    s.refresh();
    expect(s.totalLit()).toBe(1);
  });
});
