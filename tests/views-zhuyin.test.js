// @vitest-environment happy-dom
// 「標音」選「注音」：經文頁預設關、「全文讀誦」預設注音；打開後原文的每個漢字右邊出現直式注音（課本那種）。
// 「拼音」那一顆見 tests/pinyin.test.js。
// 其他互動（難詞、蓮花、朗讀、點圖放大）照常。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { loadBookFromDisk, loadSampleBook, loadZhuyinFromDisk, SAMPLE, memoryStorage, brokenStorage } from './helpers/loadBook.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { createPrefs } from '../js/prefs.js';
import { chapterRaw } from '../js/book.js';
import { annotate, annotateForDisplay, isHan } from '../js/zhuyin.js';
import { rawWithTerms } from '../js/ui/gloss.js';
import { readFileSync } from 'node:fs';
import { resetLayers } from '../js/ui/layer.js';
import { PREFS_KEY, SAVE_KEY, SOURCE, BOOK_TITLE, TOTAL_LAMPS } from '../js/config.js';

const book = loadBookFromDisk();
// 難詞、出處的互動用樣本書測（第 3 頁是測試自己準備的固定內容，見 helpers/loadBook.js）
const sample = loadSampleBook();
const zhuyin = loadZhuyinFromDisk();
const flush = () => new Promise((r) => setTimeout(r, 0));
const BOPOMOFO = /[ㄅ-ㄩ˙ˊˇˋ]/;
// 全書的漢字：經題 8 個字＋經文 260 個字
const ALL_HAN = SOURCE.chars + [...BOOK_TITLE].length;

function fakeSpeech() {
  const spoken = [];
  class U { constructor(t) { this.text = t; } }
  const synth = { getVoices: () => [{ lang: 'zh-TW', name: 'v' }], speak: (u) => spoken.push(u), cancel() {} };
  return { speech: createSpeech({ synth, Utterance: U }), spoken };
}

let root; let store; let app; let prefsStorage;
function boot({
  book: which = book, data = zhuyin, storage = memoryStorage(), bookStorage = memoryStorage(),
  speech = createSpeech({ synth: undefined, Utterance: undefined }), hash = '',
} = {}) {
  app?.destroy();
  window.location.hash = hash;
  document.body.textContent = '';
  root = document.createElement('div');
  document.body.appendChild(root);
  prefsStorage = storage;
  store = createStore(bookStorage);
  app = createApp({
    root, book: which, store, speech,
    daily: createDaily(memoryStorage(), () => new Date(2026, 11, 25, 12)),
    zhuyin: data,
    prefs: createPrefs(storage),
    win: window,
  });
  app.render();
}
const $ = (sel) => root.querySelector(sel);
const $$ = (sel) => [...root.querySelectorAll(sel)];
const toggle = () => $('[data-action="marks-zhuyin"]'); // 按一下開注音，再按一下關掉
const marks = () => $('.marks-btn[aria-pressed="true"]').textContent; // 現在選的是哪一個
const hanCount = (s) => [...s].filter(isHan).length;
// 把注音（<rt>）拿掉之後剩下的字
function baseText(node) {
  const copy = node.cloneNode(true);
  copy.querySelectorAll('rt').forEach((rt) => rt.remove());
  return copy.textContent;
}
// 一段原文畫出來的每個字和它的注音：[['般', 'ㄅㄛ'], ['若', 'ㄖㄜˇ'], …]
const shownReadings = (node) => [...node.querySelectorAll('ruby')].map((r) => [baseText(r), r.querySelector('rt').textContent]);
const lb = () => document.querySelector('#lightbox');
const isOpen = () => !!lb()?.classList.contains('open');
const allItems = book.chapters.flatMap((c) => c.items);

beforeEach(() => {
  resetLayers();
  vi.spyOn(window.history, 'back').mockImplementation(() => {
    setTimeout(() => window.dispatchEvent(new window.PopStateEvent('popstate', { state: null })), 0);
  });
  boot();
});
afterEach(async () => {
  if (isOpen()) lb().click();
  app.destroy();
  resetLayers();
  await flush();
  vi.restoreAllMocks();
});

describe('標音：注音', () => {
  it('每一頁的「經文」標題列都有一顆，和「朗讀」放在一起；預設是關的', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($$('.marks-btn').map((b) => b.textContent), ch.id).toEqual(['關', '注音', '拼音']);
      expect(toggle().closest('.sec-tools'), ch.id).toBeTruthy();
      expect(toggle().tagName, ch.id).toBe('BUTTON');
      expect(marks(), ch.id).toBe('關');
      expect(toggle().getAttribute('aria-pressed'), ch.id).toBe('false');
    }
  });

  it('關著的時候畫面上沒有任何 ruby，原文和沒有這個功能時一模一樣', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($$('ruby, rt'), ch.id).toHaveLength(0);
      expect($$('.sutra .raw').map((n) => n.textContent).join(''), ch.id).toBe(chapterRaw(ch));
      expect($('.sutra').classList.contains('zhuyin-on'), ch.id).toBe(false);
    }
  });

  it('打開：這一頁原文的每個漢字都變成 <ruby>字<rt>注音</rt></ruby>（注音拆成直排的一欄＋調號），標點不加', () => {
    app.go('ch/2');
    toggle().click();
    expect(marks()).toBe('注音');
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    expect($('.sutra').classList.contains('zhuyin-on')).toBe(true);

    const first = $('.sutra .raw');
    expect(baseText(first)).toBe('觀自在菩薩，行深般若波羅蜜多時，');
    const rubies = [...first.querySelectorAll('ruby')];
    expect(rubies.slice(7, 9).map((r) => r.outerHTML)).toEqual([
      '<ruby>般<rt><span class="zy"><span class="zy-col"><span>ㄅ</span><span>ㄛ</span></span></span></rt></ruby>', // 一聲不標調，就沒有調號那一格
      '<ruby>若<rt><span class="zy"><span class="zy-col"><span>ㄖ</span><span>ㄜ</span></span><span class="zy-tone" data-tone="3">ˇ</span></span></rt></ruby>',
    ]);
    // 標點是 ruby 外面的純文字（「薩」在難詞裡，逗號在難詞後面）
    expect(first.querySelector('.term').nextSibling.nodeType).toBe(3);
    expect(first.querySelector('.term').nextSibling.textContent).toBe('，');
    for (const r of rubies) {
      expect(isHan(baseText(r)), r.outerHTML).toBe(true);
      expect(r.querySelectorAll('rt')).toHaveLength(1);
    }
  });

  it('十一頁都一樣：ruby 的數目等於那一頁的漢字數，字和注音都和資料對得上；拿掉注音，原文一字不差', () => {
    app.go('ch/1');
    toggle().click();
    expect(book.chapters).toHaveLength(11);
    let total = 0;
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      const nodes = $$('.sutra .raw');
      expect(nodes, ch.id).toHaveLength(ch.items.length);
      nodes.forEach((node, i) => {
        const { raw } = ch.items[i];
        expect(baseText(node), raw).toBe(raw);
        const want = annotateForDisplay(raw, zhuyin);
        const han = [...raw].map((c, k) => [c, want[k]]).filter(([c]) => isHan(c));
        expect(han.every(([, reading]) => typeof reading === 'string' && reading.length > 0), raw).toBe(true); // 每個字都有讀音
        expect(shownReadings(node), raw).toEqual(han);
      });
      expect($$('.sutra ruby'), ch.id).toHaveLength(hanCount(chapterRaw(ch)));
      total += $$('.sutra ruby').length;
    }
    expect(total).toBe(ALL_HAN);
    expect(total).toBe(268);
  });

  it('畫面上顯示的是「一」「不」變調之後的讀音（資料裡存的是本調）', () => {
    const shownOf = (no, raw) => {
      app.go(`ch/${no}`);
      if (toggle().getAttribute('aria-pressed') !== 'true') toggle().click();
      return shownReadings($$('.sutra .raw').find((n) => baseText(n) === raw));
    };
    // 「不」在四聲前面讀二聲：不異 ㄅㄨˊ ㄧˋ；不在四聲前面就讀本調：不增不減
    const buyi = shownOf(3, '舍利子！色不異空，空不異色；');
    expect(buyi.slice(4, 6)).toEqual([['不', 'ㄅㄨˊ'], ['異', 'ㄧˋ']]);
    const raw = '不增不減。';
    expect(annotate(raw, zhuyin)[0]).toBe('ㄅㄨˋ');
    expect(shownOf(4, raw).map(([, r]) => r)).toEqual(['ㄅㄨˋ', 'ㄗㄥ', 'ㄅㄨˋ', 'ㄐㄧㄢˇ']);
    // 「一」在四聲前面讀二聲：一切 ㄧˊ ㄑㄧㄝˋ
    expect(shownOf(2, '度一切苦厄。').slice(0, 3)).toEqual([['度', 'ㄉㄨˋ'], ['一', 'ㄧˊ'], ['切', 'ㄑㄧㄝˋ']]);
  });

  it('再按一次關掉：ruby 全部拿掉，原文恢復原狀', () => {
    for (const no of [4, 8]) {
      app.go(`ch/${no}`);
      if (toggle().getAttribute('aria-pressed') === 'true') toggle().click();
      const before = $('.sutra').innerHTML;
      toggle().click();
      expect($$('ruby').length, `第 ${no} 頁`).toBeGreaterThan(0);
      toggle().click();
      expect(marks(), `第 ${no} 頁`).toBe('關');
      expect(toggle().getAttribute('aria-pressed'), `第 ${no} 頁`).toBe('false');
      expect($$('ruby, rt'), `第 ${no} 頁`).toHaveLength(0);
      expect($$('.sutra .raw').map((n) => n.textContent).join(''), `第 ${no} 頁`).toBe(chapterRaw(book.chapters[no - 1]));
      expect($('.sutra').innerHTML, `第 ${no} 頁`).toBe(before);
    }
  });

  it('只有原文加注音：標題、導讀、白話、難詞註解、圖裡的比喻、註解、出處都不加', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    toggle().click();
    $$('.lamp')[0].click();                    // 展開白話
    $('.sutra .term').click();                 // 打開一條難詞註解
    $('.views').open = true;
    $$('.src-btn').forEach((b) => b.click());  // 出處全部打開
    expect($$('ruby').length).toBeGreaterThan(0);
    expect($$('ruby').every((r) => r.closest('.raw'))).toBe(true);
    for (const sel of ['.ch-head', '.lead', '.plain', '.gloss-note', '.metaphor', '.notes', '.views', '.src-panel', '.takeaway', '.lamps-head', '.pager']) {
      expect($(sel), sel).toBeTruthy();
      expect($$(sel).some((n) => BOPOMOFO.test(n.textContent)), sel).toBe(false);
    }
  });

  it('沒有原文可以對照的頁面（封面、目錄、比喻配對、抄好的經卷、到彼岸、每日照見、關於）沒有開關，也沒有注音', () => {
    app.go('ch/1');
    toggle().click();
    for (const route of ['', 'toc', 'match', 'scroll', 'land', 'daily', 'about']) {
      app.go(route);
      expect(toggle(), route).toBeNull();
      expect($$('ruby'), route).toHaveLength(0);
    }
  });
});

describe('全文讀誦的注音', () => {
  it('讀者還沒動過開關：這一頁預設開著（跟著唸的人需要），經文頁仍然是關的', () => {
    app.go('read');
    expect(marks()).toBe('注音');
    expect(toggle().closest('.sec-tools')).toBeTruthy();
    expect($('.read-text').classList.contains('zhuyin-on')).toBe(true);
    expect($$('.read-line ruby')).toHaveLength(ALL_HAN);
    app.go('ch/1');
    expect(marks()).toBe('關');
    expect(prefsStorage.getItem(PREFS_KEY)).toBeNull(); // 只是預設，不替讀者寫進偏好
  });
  it('每個字的注音和經文頁一樣（這一頁沒有頓號，讀音也不能跟著變）；拿掉注音，全文一字不差', () => {
    app.go('read');
    const nodes = $$('.read-line .raw');
    expect(nodes).toHaveLength(allItems.length);
    nodes.forEach((node, i) => {
      const want = annotateForDisplay(allItems[i].raw, zhuyin).filter((r) => r !== null);
      expect(baseText(node)).toBe(allItems[i].raw.replaceAll('、', ''));
      expect(shownReadings(node).map(([, r]) => r), allItems[i].raw).toEqual(want);
    });
  });
  it('在這裡關掉就是關掉：重開還是關的，經文頁也是；再打開，兩邊都開', () => {
    app.go('read');
    toggle().click();
    expect($$('ruby')).toHaveLength(0);
    expect($('.read-text').classList.contains('zhuyin-on')).toBe(false);
    app.go('ch/4');
    expect(marks()).toBe('關');
    app.go('read');
    expect(marks()).toBe('關');
    toggle().click();
    app.go('ch/4');
    expect(marks()).toBe('注音');
  });
  it('在經文頁關掉過的人，到這一頁也是關的（照讀者自己選的）', () => {
    app.go('ch/1');
    toggle().click(); toggle().click();
    app.go('read');
    expect(marks()).toBe('關');
  });
  it('白話不加注音；標題和署名也不加', () => {
    app.go('read');
    $('[data-action="toggle-plain"]').click();
    expect($$('ruby').every((r) => r.closest('.raw'))).toBe(true);
    expect($$('.read-plain, .read-by').some((n) => BOPOMOFO.test(n.textContent))).toBe(false);
  });
});

describe('注音開關的狀態會被記住', () => {
  it('換頁之後還是開著', () => {
    app.go('ch/1');
    toggle().click();
    app.go('ch/7');
    expect(marks()).toBe('注音');
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    expect($$('.sutra ruby')).toHaveLength(hanCount(chapterRaw(book.chapters[6])));
    app.go('toc');
    app.go('ch/2');
    expect($$('.sutra ruby').length).toBeGreaterThan(0);
  });

  it('關掉之後換頁，也還是關著', () => {
    app.go('ch/1');
    toggle().click();
    toggle().click();
    app.go('ch/2');
    expect(marks()).toBe('關');
    expect($$('ruby')).toHaveLength(0);
  });

  it('重新開啟這本書（同一個瀏覽器的儲存空間）：一進來就是開的', () => {
    app.go('ch/1');
    toggle().click();
    const storage = prefsStorage;
    boot({ storage, hash: '#/ch/3' });
    expect(marks()).toBe('注音');
    expect($$('.sutra ruby')).toHaveLength(hanCount(chapterRaw(book.chapters[2])));
    toggle().click();
    boot({ storage, hash: '#/ch/3' });
    expect(marks()).toBe('關');
    expect($$('ruby')).toHaveLength(0);
  });

  it('存在 localStorage 的 xinjingPrefs.v1，和閱讀進度分開', () => {
    expect(PREFS_KEY).toBe('xinjingPrefs.v1');
    expect(PREFS_KEY).not.toBe(SAVE_KEY);
    app.go('ch/1');
    expect(prefsStorage.getItem(PREFS_KEY)).toBeNull(); // 沒動過開關就不寫
    toggle().click();
    expect(JSON.parse(prefsStorage.getItem(PREFS_KEY)).marks).toBe('zhuyin');
    toggle().click();
    expect(JSON.parse(prefsStorage.getItem(PREFS_KEY)).marks).toBe('off');
  });

  it('同一個網域底下另外幾本書開了注音，這本不會跟著開（各存各的）', () => {
    const on = JSON.stringify({ v: 1, marks: 'zhuyin', zhuyin: true });
    boot({ storage: memoryStorage({ 'ganyingPrefs.v1': on, 'yinzhiPrefs.v1': on }), hash: '#/ch/1' });
    expect(marks()).toBe('關');
    expect($$('ruby')).toHaveLength(0);
  });

  it('「清除閱讀進度」不會把注音關掉（那是顯示的偏好，不是進度）', () => {
    app.go('ch/1');
    toggle().click();
    app.go('about');
    $('[data-action="reset"]').click();
    $('[data-action="reset"]').click();
    app.go('ch/1');
    expect(marks()).toBe('注音');
  });

  it('儲存空間不能用（無痕模式、被擋掉的 iframe）：照樣能開關，換頁也記得，只是重開不會留著', () => {
    boot({ storage: brokenStorage() });
    app.go('ch/1');
    expect(() => toggle().click()).not.toThrow();
    expect($$('.sutra ruby').length).toBeGreaterThan(0);
    app.go('ch/2');
    expect(marks()).toBe('注音');
  });

  it('沒有注音資料（zhuyin.json 讀不到）：沒有這顆開關，書照常能讀', () => {
    const storage = memoryStorage({ [PREFS_KEY]: JSON.stringify({ v: 1, marks: 'zhuyin' }) });
    boot({ data: null, storage });
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect(toggle(), ch.id).toBeNull();
      expect($$('ruby'), ch.id).toHaveLength(0);
      expect($$('.sutra .raw').map((n) => n.textContent).join(''), ch.id).toBe(chapterRaw(ch));
    }
    app.go('read');
    expect(toggle()).toBeNull();
    expect($$('.read-line .raw').map((n) => n.textContent).join('')).toBe(allItems.map((it) => it.raw).join('').replaceAll('、', ''));
  });
});

describe('開著注音時，難詞照常可以點', () => {
  beforeEach(() => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    toggle().click();
  });
  const termOf = (word) => $$('.term').find((t) => baseText(t) === word);

  it('難詞還是那幾個，位置不變，裡面的字也加了注音', () => {
    expect($$('.lamp-row .term').map(baseText)).toEqual(SAMPLE.rowTerms);
    const term = termOf('不異');
    expect(term.getAttribute('role')).toBe('button');
    expect([...term.querySelectorAll('ruby')].map((r) => r.outerHTML)).toEqual([
      '<ruby>不<rt><span class="zy"><span class="zy-col"><span>ㄅ</span><span>ㄨ</span></span><span class="zy-tone" data-tone="2">ˊ</span></span></rt></ruby>',
      '<ruby>異<rt><span class="zy"><span class="zy-col"><span>ㄧ</span></span><span class="zy-tone" data-tone="4">ˋ</span></span></rt></ruby>',
    ]);
  });
  it('點難詞出現註解，再點一次收起來', () => {
    const term = termOf('舍利子');
    term.click();
    expect(term.getAttribute('aria-expanded')).toBe('true');
    expect($('.gloss-note:not([hidden])').textContent).toContain('樣本註解：人的名字。');
    expect(BOPOMOFO.test($('.gloss-note:not([hidden])').textContent)).toBe(false); // 註解框裡的詞不帶注音
    term.click();
    expect($('.gloss-note:not([hidden])')).toBeNull();
  });
  it('點在難詞的字上、或它旁邊的注音上，都算點到這個難詞', () => {
    const term = termOf('舍利子');
    term.querySelector('ruby').click();
    expect(term.getAttribute('aria-expanded')).toBe('true');
    term.querySelector('rt').click();
    expect(term.getAttribute('aria-expanded')).toBe('false');
  });
  it('鍵盤一樣能開關', () => {
    const term = termOf('舍利子');
    term.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(term.getAttribute('aria-expanded')).toBe('true');
    term.dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(term.getAttribute('aria-expanded')).toBe('false');
  });
  it('點難詞（包括點在注音上）不會順便點開那朵蓮花', () => {
    const term = termOf('不異');
    term.click();
    term.querySelector('rt').click();
    term.querySelector('ruby').click();
    expect(store.totalLit()).toBe(0);
    expect($$('.lamp-row .plain').every((p) => p.hidden)).toBe(true);
  });
  it('註解開著的時候開關注音：註解不會被關掉，再點那個詞照樣收得起來', () => {
    const term = termOf('舍利子');
    const note = () => $$('.lamp-row')[0].querySelector('.gloss-note');
    term.click();
    toggle().click(); // 關注音
    expect(note().hidden).toBe(false);
    expect(termOf('舍利子')).toBe(term); // 還是同一個節點
    expect(term.getAttribute('aria-expanded')).toBe('true');
    expect(term.textContent).toBe('舍利子');
    toggle().click(); // 再開
    expect(note().hidden).toBe(false);
    term.click();
    expect(note().hidden).toBe(true);
  });
  it('真的資料：開著注音時，每一頁的難詞和資料裡引用的一樣，而且都點得開', () => {
    boot();
    app.go('ch/1');
    toggle().click();
    let total = 0;
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      const want = ch.items.flatMap((it) => (it.terms || []).map((k) => book.glossary[k].term));
      expect($$('.sutra .term').map(baseText).sort(), ch.id).toEqual([...want].sort());
      for (const term of $$('.sutra .term')) {
        term.click();
        expect(term.getAttribute('aria-expanded'), `${ch.id}｜${baseText(term)}`).toBe('true');
        term.click();
      }
      total += want.length;
    }
    expect(total).toBeGreaterThan(60);
    expect(store.totalLit()).toBe(0);
  });
});

describe('開著注音時，蓮花照常可以點', () => {
  beforeEach(() => {
    app.go('ch/5');
    toggle().click();
  });
  // 不是難詞的字：直接掛在 .raw 底下的 ruby（難詞裡的字點了是開註解，不是開蓮花）
  const plainRuby = (row) => row.querySelector('.clause > ruby');

  it('點蓮花：開花、顯示白話、計數加一', () => {
    $$('.lamp')[0].click();
    expect($$('.lamp')[0].classList.contains('lit')).toBe(true);
    expect($$('.lamp-row .plain')[0].hidden).toBe(false);
    expect($('.lamp-count').textContent).toBe('點開 1／4');
    expect(store.isLit('ch05', 0)).toBe(true);
  });
  it('點那一列的原文也會點開：點在字上、點在注音上都算', () => {
    let checked = 0;
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      for (const [i, row] of $$('.lamp-row').entries()) {
        const ruby = plainRuby(row);
        if (!ruby) continue; // 整句都是難詞
        (i % 2 ? ruby : ruby.querySelector('rt')).click();
        expect(row.querySelector('.lamp').classList.contains('lit'), ch.items[i].raw).toBe(true);
        expect(row.querySelector('.plain').hidden, ch.items[i].raw).toBe(false);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(15);
    expect(store.totalLit()).toBe(checked);
  });
  it('一頁全部點開，照樣出現全部開了的訊息', () => {
    $$('.lamp').forEach((l) => l.click());
    expect($('.lamps-done').hidden).toBe(false);
    expect($('.lamps-done').textContent).toContain('〈空中無色〉的蓮花全部開了');
    expect(store.isChapterComplete(book.chapters[4])).toBe(true);
  });
  it('開關注音不會動到已經點開的蓮花和展開的白話', () => {
    $$('.lamp')[0].click();
    toggle().click();
    expect($$('.lamp')[0].classList.contains('lit')).toBe(true);
    expect($$('.lamp-row .plain')[0].hidden).toBe(false);
    expect($$('.lamp.lit')).toHaveLength(1);
    toggle().click();
    expect($$('.lamp.lit')).toHaveLength(1);
    expect($$('.lamp-row .plain')[1].hidden).toBe(true);
  });
  it('整本書都點得完：開著注音，34 朵全開', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      $$('.lamp').forEach((l) => l.click());
      expect($$('.lamp.lit'), ch.id).toHaveLength(ch.items.length);
    }
    expect(store.totalLit()).toBe(TOTAL_LAMPS);
  });
});

describe('開著注音時，其他功能照常', () => {
  it('朗讀唸的是資料裡的原文，不會把注音也唸出來', () => {
    const { speech, spoken } = fakeSpeech();
    boot({ speech });
    for (const route of ['ch/3', 'ch/8', 'read']) {
      app.go(route);
      if (toggle().getAttribute('aria-pressed') !== 'true') toggle().click();
      spoken.length = 0;
      $('.btn-speak').click();
      expect(spoken.length, route).toBeGreaterThan(2);
      expect(spoken.some((u) => BOPOMOFO.test(u.text)), route).toBe(false);
    }
  });
  // 注音欄是絕對定位的區塊，瀏覽器把選取的字轉成文字時會在每個字後面多塞一個換行。
  // 複製的那一刻先把注音藏起來再取文字，貼出去的就和沒開注音時一樣
  for (const [route, box] of [['ch/4', '.sutra'], ['read', '.read-text']]) {
    it(`複製原文（${route}）：貼出去的是乾淨的原文，沒有注音，也沒有多出來的換行`, () => {
      app.go(route);
      if (toggle().getAttribute('aria-pressed') !== 'true') toggle().click();
      const area = $(box);
      const seen = [];
      vi.spyOn(window, 'getSelection').mockImplementation(() => ({
        toString: () => { seen.push(area.classList.contains('marks-copy')); return '不生不滅，不垢不淨，'; },
      }));
      const copied = {};
      const e = new window.Event('copy', { bubbles: true, cancelable: true });
      e.clipboardData = { setData: (type, text) => { copied[type] = text; } };
      area.querySelector('.raw ruby').dispatchEvent(e);
      expect(seen).toEqual([true]);                               // 取文字的那一刻注音是藏著的
      expect(area.classList.contains('marks-copy')).toBe(false); // 取完馬上恢復
      expect(copied).toEqual({ 'text/plain': '不生不滅，不垢不淨，' });
      expect(e.defaultPrevented).toBe(true);
      expect(store.totalLit()).toBe(0); // 複製不會順便點開蓮花
    });
  }
  it('沒開注音、或沒有選到字的時候，複製照瀏覽器原本的做法（不插手）', () => {
    app.go('ch/4');
    const fire = () => {
      const e = new window.Event('copy', { bubbles: true, cancelable: true });
      e.clipboardData = { setData: vi.fn() };
      $('.sutra .raw').dispatchEvent(e);
      return e;
    };
    const selection = vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => '不生不滅' });
    let e = fire(); // 注音是關的
    expect(e.defaultPrevented).toBe(false);
    expect(e.clipboardData.setData).not.toHaveBeenCalled();
    toggle().click();
    selection.mockReturnValue({ toString: () => '' });
    e = fire(); // 開著，但沒有選到字
    expect(e.defaultPrevented).toBe(false);
    expect(e.clipboardData.setData).not.toHaveBeenCalled();
  });
  it('點圖放大照常，關掉後回到同一頁，注音還在', () => {
    app.go('ch/3');
    toggle().click();
    $('.chapter .zoom-btn').click();
    expect(isOpen()).toBe(true);
    lb().click();
    expect(isOpen()).toBe(false);
    expect(window.location.hash).toBe('#/ch/3');
    expect($$('.sutra ruby').length).toBeGreaterThan(0);
  });
  it('上一頁、下一頁、鍵盤左右鍵照常翻頁', () => {
    app.go('ch/2');
    toggle().click();
    $('[data-action="next"]').click();
    expect(window.location.hash).toBe('#/ch/3');
    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(window.location.hash).toBe('#/ch/2');
  });
});

describe('rawWithTerms 的注音', () => {
  const block = book.chapters[1].items[0]; // 觀自在菩薩，行深般若波羅蜜多時，（有幾個難詞）
  it('沒有給讀音：只有文字和難詞，textContent 就是原文', () => {
    const { node } = rawWithTerms(block.raw, block.terms, book);
    expect(node.textContent).toBe(block.raw);
    expect(node.querySelectorAll('ruby')).toHaveLength(0);
    expect(node.querySelectorAll('.term')).toHaveLength(block.terms.length);
    expect(block.terms.length).toBeGreaterThan(0);
  });
  it('setReadings(讀音) 加上注音，setReadings(null) 拿掉；難詞的節點不換', () => {
    const { node, setReadings } = rawWithTerms(block.raw, block.terms, book);
    const plain = node.innerHTML;
    const terms = [...node.querySelectorAll('.term')];
    expect(terms.length).toBeGreaterThan(0);
    setReadings(annotate(block.raw, zhuyin));
    expect(node.querySelectorAll('ruby')).toHaveLength(hanCount(block.raw));
    expect(baseText(node)).toBe(block.raw);
    expect([...node.querySelectorAll('.term')]).toEqual(terms);
    setReadings(null);
    expect(node.innerHTML).toBe(plain);
    expect([...node.querySelectorAll('.term')]).toEqual(terms);
  });
  // 直式注音：聲母、介音、韻母一個符號一格由上往下疊；二三四聲的調號另外一格，排在這一欄的右邊；輕聲的點在最上面
  it('注音排成直的：符號一個一格疊成一欄，調號拆出來放在欄的右邊，輕聲的點放在欄的最上面', () => {
    const { node, setReadings } = rawWithTerms('你好的啊', [], book);
    setReadings(['ㄋㄧˇ', 'ㄏㄠˇ', '˙ㄉㄜ', 'ㄚ']);
    const [ni, hao, de, a] = [...node.querySelectorAll('ruby')];
    const cells = (r) => [...r.querySelector('.zy-col').children].map((c) => c.textContent);
    expect(cells(ni)).toEqual(['ㄋ', 'ㄧ']);
    expect(cells(hao)).toEqual(['ㄏ', 'ㄠ']);
    expect(ni.querySelector('.zy-tone').textContent).toBe('ˇ');
    expect(ni.querySelector('.zy-tone').dataset.tone).toBe('3'); // 畫哪一種調號（css/style.css）
    expect(ni.querySelector('.zy').lastElementChild.className).toBe('zy-tone'); // 調號在欄的後面（畫面上是右邊）
    expect(ni.querySelector('.zy-col .zy-tone')).toBeNull();                    // 不在欄裡面
    expect(cells(de)).toEqual(['˙', 'ㄉ', 'ㄜ']);
    expect(de.querySelector('.zy-col').firstElementChild.className).toBe('zy-dot');
    expect(de.querySelector('.zy-tone')).toBeNull();
    expect(cells(a)).toEqual(['ㄚ']);
    expect(a.querySelector('.zy-tone')).toBeNull();
    // 拆開來排，但 <rt> 的文字還是資料裡的寫法（輕聲在前、調號在後）
    expect([...node.querySelectorAll('rt')].map((rt) => rt.textContent)).toEqual(['ㄋㄧˇ', 'ㄏㄠˇ', '˙ㄉㄜ', 'ㄚ']);
  });
  it('整本書：每個字的注音欄最多三格（聲母、介音、韻母），調號最多一個', () => {
    let checked = 0;
    for (const it of allItems) {
      const { node, setReadings } = rawWithTerms(it.raw, it.terms, book);
      setReadings(annotate(it.raw, zhuyin));
      for (const rt of node.querySelectorAll('rt')) {
        const n = rt.querySelector('.zy-col').children.length;
        expect(n >= 1 && n <= 3, `${it.raw}｜${rt.textContent}`).toBe(true);
        expect(rt.querySelectorAll('.zy-tone').length).toBeLessThanOrEqual(1);
        expect(rt.children.length).toBeLessThanOrEqual(2);
        checked += 1;
      }
    }
    expect(checked).toBe(ALL_HAN); // 全書每一個漢字都檢查到了
  });
  it('某個字沒有讀音（資料缺漏）：那個字照原樣顯示，不加空的 ruby', () => {
    const { node, setReadings } = rawWithTerms('色即空：', [], book);
    setReadings(['ㄙㄜˋ', null, 'ㄎㄨㄥ', null]);
    expect(node.querySelector('.clause').innerHTML).toBe('<ruby>色<rt><span class="zy"><span class="zy-col"><span>ㄙ</span><span>ㄜ</span></span><span class="zy-tone" data-tone="4">ˋ</span></span></rt></ruby>即<ruby>空<rt><span class="zy"><span class="zy-col"><span>ㄎ</span><span>ㄨ</span><span>ㄥ</span></span></span></rt></ruby>：');
  });
});

// 唸經是一口氣一口氣唸的。手機上一行放不下時，先在「，；。！：」這些停頓的地方換行，不把「菩提薩埵」切成兩半
describe('經文在停頓的地方換行', () => {
  const clauses = (node) => [...node.querySelectorAll('.clause')].map(baseText);
  it('一個停頓一段；頓號不算停頓；開關注音都一樣', () => {
    for (const [raw, want] of [
      ['舍利子！色不異空，空不異色；', ['舍利子！', '色不異空，', '空不異色；']],
      ['受、想、行、識，亦復如是。', ['受、想、行、識，', '亦復如是。']],
      ['般若波羅蜜多心經', ['般若波羅蜜多心經']],
    ]) {
      const { node, setReadings } = rawWithTerms(raw, [], book);
      expect(clauses(node)).toEqual(want);
      setReadings(annotate(raw, zhuyin));
      expect(clauses(node)).toEqual(want);
      setReadings(null);
      expect(clauses(node)).toEqual(want);
    }
  });
  it('整本書：一段一段接起來就是原文，每個難詞都完整待在同一段裡', () => {
    for (const it of allItems) {
      const { node } = rawWithTerms(it.raw, it.terms, book);
      expect(clauses(node).join('')).toBe(it.raw);
      expect([...node.children].every((n) => n.className === 'clause'), it.raw).toBe(true);
      for (const c of clauses(node)) expect(c).toMatch(/^[^，；。！：]+[，；。！：]?$/);
      for (const t of node.querySelectorAll('.term')) expect(t.closest('.clause'), it.raw).toBeTruthy();
    }
  });
  // 一段比一行還長時，要在詞和詞之間斷：「行深般若｜波羅蜜多時」，不要斷成「行深般若波｜羅蜜多時」
  const words = (raw, terms, readings) => {
    const { node, setReadings } = rawWithTerms(raw, terms, book);
    if (readings) setReadings(annotate(raw, zhuyin));
    expect(baseText(node)).toBe(raw);
    return [...node.querySelectorAll('.word')].map(baseText);
  };
  it('不拆開的詞：般若、五蘊、波羅蜜多時、阿耨多羅、三藐、三菩提…；開關注音都一樣', () => {
    for (const on of [false, true]) {
      expect(words('觀自在菩薩，行深般若波羅蜜多時，', [], on)).toEqual(['菩薩', '般若', '波羅蜜多時']);
      expect(words('照見五蘊皆空，', [], on)).toEqual(['五蘊', '皆空']);
      expect(words('得阿耨多羅三藐三菩提。', [], on)).toEqual(['阿耨多羅', '三藐', '三菩提']);
      expect(words('無眼界，乃至無意識界；', [], on)).toEqual(['意識界']);
      expect(words('無眼、耳、鼻、舌、身、意；', [], on)).toEqual(['舌、身、意']);
      // 全文讀誦沒有頓號，斷行的地方要一樣
      expect(words('無眼耳鼻舌身意；', [], on)).toEqual(['舌身意']);
      expect(words('無色聲香味觸法；', [], on)).toEqual(['無色', '味觸法']);
      expect(words('無苦集滅道；', [], on)).toEqual(['滅道']);
      expect(words('受想行識，亦復如是。', [], on)).toEqual(['行識']);
      expect(words('心無罣礙；', [], on)).toEqual([]);
    }
  });
  it('不拆開的詞可以包住難詞（波羅蜜多｜時），難詞裡面也可以有不拆開的詞', () => {
    const at = (no, i) => book.chapters[no - 1].items[i];
    for (const on of [false, true]) {
      const shen = rawWithTerms(at(2, 0).raw, at(2, 0).terms, book);
      if (on) shen.setReadings(annotate(at(2, 0).raw, zhuyin));
      const word = [...shen.node.querySelectorAll('.word')].find((w) => baseText(w) === '波羅蜜多時');
      expect(baseText(word.querySelector('.term'))).toBe('波羅蜜多');
      const de = rawWithTerms(at(9, 1).raw, at(9, 1).terms, book);
      if (on) de.setReadings(annotate(at(9, 1).raw, zhuyin));
      const term = de.node.querySelector('.term');
      expect(baseText(term)).toBe('阿耨多羅三藐三菩提');
      expect([...term.querySelectorAll('.word')].map(baseText)).toEqual(['阿耨多羅', '三藐', '三菩提']);
    }
  });
  it('和難詞交錯的詞就不綁（難詞要完整、點得到）：「無色、聲、香…」的難詞從「色」開始', () => {
    const it5 = book.chapters[4].items[2];
    expect(words(it5.raw, [])).toEqual(['無色', '味、觸、法']);
    expect(words(it5.raw, it5.terms)).toEqual(['味、觸、法']);
  });
  it('樣式：一段是一塊，放不下才整塊移到下一行；最寬就是一行', () => {
    const css = readFileSync('css/style.css', 'utf8');
    expect(css).toMatch(/\.clause\s*\{[^}]*display:\s*inline-block/);
    // Safari 算不出這一塊可以在字和字之間斷，會整塊照全長排，長句就衝出畫面（2026-12-25 用 WebKit 看到）
    expect(css).toMatch(/\.clause\s*\{[^}]*max-width:\s*100%/);
    expect(css).toMatch(/\.word\s*[,{][^}]*white-space:\s*nowrap/);
  });
});
