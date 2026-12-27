import { describe, it, expect } from 'vitest';
import { memoryStorage, brokenStorage } from './helpers/loadBook.js';
import { createPrefs, MARKS, GUIDES } from '../js/prefs.js';
import { PREFS_KEY } from '../js/config.js';

describe('閱讀偏好：標音（關、注音、拼音）', () => {
  it('沒動過之前，由各頁自己決定預設：一般頁關、「全文讀誦」注音；沒動過就不寫進儲存空間', () => {
    const storage = memoryStorage();
    const p = createPrefs(storage);
    expect(p.getMarks()).toBe('off');
    expect(p.getMarks('off')).toBe('off');
    expect(p.getMarks('zhuyin')).toBe('zhuyin');
    expect(storage.getItem(PREFS_KEY)).toBeNull();
  });
  it('動過之後就照讀者選的，每一頁都一樣；下次再開還記得', () => {
    expect(MARKS).toEqual(['off', 'zhuyin', 'pinyin']);
    for (const marks of MARKS) {
      const storage = memoryStorage();
      const p = createPrefs(storage);
      p.setMarks(marks);
      for (const q of [p, createPrefs(storage)]) {
        expect(q.getMarks('off')).toBe(marks);
        expect(q.getMarks('zhuyin')).toBe(marks);
      }
    }
  });
  it('只認那三種：傳別的東西進來一律當成關', () => {
    const p = createPrefs(memoryStorage());
    for (const junk of ['yes', 1, true, null, undefined, {}]) {
      p.setMarks(junk);
      expect(p.getMarks('zhuyin'), String(junk)).toBe('off');
    }
  });
});

describe('閱讀偏好：全文讀誦時對照白話', () => {
  it('預設是關的；打開之後記得', () => {
    const storage = memoryStorage();
    expect(createPrefs(storage).getReadPlain()).toBe(false);
    createPrefs(storage).setReadPlain(true);
    expect(createPrefs(storage).getReadPlain()).toBe(true);
  });
  it('兩種偏好互不影響', () => {
    const storage = memoryStorage();
    createPrefs(storage).setReadPlain(true);
    expect(createPrefs(storage).getMarks('zhuyin')).toBe('zhuyin'); // 標音還是沒動過
    createPrefs(storage).setMarks('off');
    expect(createPrefs(storage).getReadPlain()).toBe(true);
  });
});

describe('閱讀偏好：抄寫時底下的字', () => {
  it('預設看得見；選了淡一點、不顯示之後記得', () => {
    expect(GUIDES).toEqual(['show', 'faint', 'none']);
    expect(createPrefs(memoryStorage()).getGuide()).toBe('show');
    for (const guide of GUIDES) {
      const storage = memoryStorage();
      createPrefs(storage).setGuide(guide);
      expect(createPrefs(storage).getGuide()).toBe(guide);
    }
  });
  it('只認那三種：傳別的東西進來，或存檔裡是別的東西，一律當成看得見', () => {
    for (const junk of ['yes', 1, true, null, undefined, {}]) {
      const p = createPrefs(memoryStorage());
      p.setGuide('none');
      p.setGuide(junk);
      expect(p.getGuide(), String(junk)).toBe('show');
      expect(createPrefs(memoryStorage({ [PREFS_KEY]: JSON.stringify({ v: 1, guide: junk }) })).getGuide()).toBe('show');
    }
  });
  it('不影響標音和白話的偏好', () => {
    const storage = memoryStorage();
    createPrefs(storage).setMarks('pinyin');
    createPrefs(storage).setGuide('faint');
    expect(createPrefs(storage).getMarks()).toBe('pinyin');
    expect(createPrefs(storage).getReadPlain()).toBe(false);
  });
});

describe('閱讀偏好：連續朗讀幾分鐘', () => {
  it('預設只唸一遍；選了會記住', () => {
    const storage = memoryStorage();
    expect(createPrefs(storage).getReadMinutes()).toBe(0);
    createPrefs(storage).setReadMinutes(5);
    expect(createPrefs(storage).getReadMinutes()).toBe(5);
  });
  it('只認一遍、3、5、10 分鐘：別的數字（例如存檔被改成 600）一律當成一遍', () => {
    for (const junk of [600, 11, -3, '5', null, undefined, NaN, true]) {
      const p = createPrefs(memoryStorage());
      p.setReadMinutes(10);
      p.setReadMinutes(junk);
      expect(p.getReadMinutes(), String(junk)).toBe(0);
      expect(createPrefs(memoryStorage({ [PREFS_KEY]: JSON.stringify({ v: 1, readMinutes: junk }) })).getReadMinutes()).toBe(0);
    }
  });
});

describe('閱讀偏好：存檔', () => {
  it('存在 xinjingPrefs.v1 這個鍵（同一個網域底下還有別本書，各存各的；書上線之後不能再改）', () => {
    const storage = memoryStorage();
    createPrefs(storage).setMarks('pinyin');
    expect(PREFS_KEY).toBe('xinjingPrefs.v1');
    expect(JSON.parse(storage.getItem('xinjingPrefs.v1'))).toEqual({ v: 1, marks: 'pinyin', readPlain: false, guide: 'show', readMinutes: 0 });
  });
  // 2026-12-26 以前只有注音，存的是 { zhuyin: true／false／null }
  it('試讀時存下的舊寫法讀得懂：開著注音的還是注音，關掉的還是關，沒動過的還是照各頁的預設', () => {
    const from = (saved) => createPrefs(memoryStorage({ [PREFS_KEY]: JSON.stringify({ v: 1, ...saved }) }));
    expect(from({ zhuyin: true, readPlain: true }).getMarks('off')).toBe('zhuyin');
    expect(from({ zhuyin: true, readPlain: true }).getReadPlain()).toBe(true);
    expect(from({ zhuyin: false, readPlain: false }).getMarks('zhuyin')).toBe('off');
    expect(from({ zhuyin: null, readPlain: true }).getMarks('zhuyin')).toBe('zhuyin');
    expect(from({ zhuyin: null, readPlain: true }).getMarks('off')).toBe('off');
  });
  it('存檔壞掉、版本不對、欄位型別不對：都當成沒動過', () => {
    const cases = ['{oops', '"x"', '[]', 'null', JSON.stringify({ v: 2, marks: 'pinyin' }), JSON.stringify({ v: 1, marks: 'yes', zhuyin: 'yes', readPlain: 1 }), JSON.stringify({ v: 1 })];
    for (const raw of cases) {
      const p = createPrefs(memoryStorage({ [PREFS_KEY]: raw }));
      expect(p.getMarks('zhuyin'), raw).toBe('zhuyin');
      expect(p.getMarks('off'), raw).toBe('off');
      expect(p.getReadPlain(), raw).toBe(false);
    }
  });
  it('儲存空間不能用（無痕模式、被擋掉的 iframe）：不丟例外，這一次開著的期間照樣記得', () => {
    for (const storage of [brokenStorage(), null]) {
      const p = createPrefs(storage);
      expect(() => p.setMarks('pinyin')).not.toThrow();
      expect(p.getMarks()).toBe('pinyin');
    }
  });
  it('另一個分頁改了之後，refresh 會讀到新的', () => {
    const storage = memoryStorage();
    const a = createPrefs(storage);
    const b = createPrefs(storage);
    a.setMarks('pinyin');
    expect(b.getMarks()).toBe('off');
    b.refresh();
    expect(b.getMarks()).toBe('pinyin');
  });
});
