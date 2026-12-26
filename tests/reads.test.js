import { describe, it, expect } from 'vitest';
import { memoryStorage, brokenStorage } from './helpers/loadBook.js';
import { createReads } from '../js/reads.js';
import { READS_KEY } from '../js/config.js';

const day = (d) => () => new Date(2026, 11, d, 9, 0, 0);

describe('全文讀誦：唸了幾遍', () => {
  it('從 0 開始；唸完一遍，今天和總共都加一', () => {
    const r = createReads(memoryStorage(), day(25));
    expect([r.today(), r.total()]).toEqual([0, 0]);
    r.add();
    r.add();
    expect([r.today(), r.total()]).toEqual([2, 2]);
  });
  it('換一天，今天重新算，總共接著加', () => {
    const storage = memoryStorage();
    createReads(storage, day(25)).add();
    const next = createReads(storage, day(26));
    expect([next.today(), next.total()]).toEqual([0, 1]);
    next.add();
    expect([next.today(), next.total()]).toEqual([1, 2]);
  });
  it('網頁開著跨過午夜，也算在新的一天', () => {
    let now = new Date(2026, 11, 25, 23, 59);
    const r = createReads(memoryStorage(), () => now);
    r.add();
    now = new Date(2026, 11, 26, 0, 1);
    expect(r.today()).toBe(0);
    r.add();
    expect([r.today(), r.total()]).toEqual([1, 2]);
  });
  it('存在 xinjingReads.v1 這個鍵，重開還在', () => {
    const storage = memoryStorage();
    createReads(storage, day(25)).add();
    expect(READS_KEY).toBe('xinjingReads.v1');
    expect(JSON.parse(storage.getItem('xinjingReads.v1'))).toEqual({ v: 1, total: 1, day: '2026-12-25', today: 1 });
    expect(createReads(storage, day(25)).total()).toBe(1);
  });
  it('兩個分頁各唸一遍，不會互相蓋掉', () => {
    const storage = memoryStorage();
    const a = createReads(storage, day(25));
    const b = createReads(storage, day(25));
    a.add();
    b.add();
    expect(b.total()).toBe(2);
    a.refresh();
    expect(a.total()).toBe(2);
  });
  it('存檔壞掉就從 0 開始；儲存空間不能用時不丟例外，這次開著的期間照算', () => {
    for (const raw of ['{oops', 'null', '[]', JSON.stringify({ v: 1, total: -3, day: 'x', today: 'y' }), JSON.stringify({ v: 9, total: 5 })]) {
      expect(createReads(memoryStorage({ [READS_KEY]: raw }), day(25)).total(), raw).toBe(0);
    }
    for (const storage of [brokenStorage(), null]) {
      const r = createReads(storage, day(25));
      expect(() => { r.add(); r.add(); }).not.toThrow();
      expect(r.total()).toBe(2);
    }
  });
});
