// @vitest-environment happy-dom
// 實際使用時才會遇到的狀況：手機觸控、放著過夜、開兩個分頁、嵌在別的網頁裡、鍵盤操作。
// （同系列前幾本書的獨立審查找到的問題，一條一組測試，這本照樣守著。）
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk, loadSampleBook, SAMPLE, memoryStorage } from './helpers/loadBook.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createReads } from '../js/reads.js';
import { createSpeech } from '../js/speech.js';
import { rawWithTerms } from '../js/ui/gloss.js';
import { resetLayers } from '../js/ui/layer.js';
import { BOOK_URL, READS_KEY, SAVE_KEY } from '../js/config.js';

const book = loadBookFromDisk();
// 難詞、出處的互動用樣本書測（第 3 頁是測試自己準備的固定內容，見 helpers/loadBook.js）
const sample = loadSampleBook();
const flush = () => new Promise((r) => setTimeout(r, 0));

let root; let store; let daily; let reads; let app; let now; let bookStorage; let dailyStorage; let readsStorage;
function boot({ embedded = false, hash = '', book: which = book } = {}) {
  app?.destroy();
  window.location.hash = hash;
  document.body.textContent = '';
  root = document.createElement('div');
  root.id = 'app';
  document.body.appendChild(root);
  bookStorage = memoryStorage();
  dailyStorage = memoryStorage();
  readsStorage = memoryStorage();
  now = new Date(2026, 11, 25, 22, 0);
  const clock = () => new Date(now);
  store = createStore(bookStorage);
  daily = createDaily(dailyStorage, clock);
  reads = createReads(readsStorage, clock);
  app = createApp({
    root, book: which, store, daily, reads, embedded, win: window,
    speech: createSpeech({ synth: undefined, Utterance: undefined }),
  });
  app.render();
}
const $ = (sel) => root.querySelector(sel);
const $$ = (sel) => [...root.querySelectorAll(sel)];
const lb = () => document.querySelector('#lightbox');
const isOpen = () => !!lb()?.classList.contains('open');

// 觸控事件：happy-dom 沒有 TouchEvent，用一般事件掛上 touches／changedTouches
function touch(type, target, points, changed = points) {
  const e = new window.Event(type, { bubbles: true });
  Object.defineProperty(e, 'touches', { value: points });
  Object.defineProperty(e, 'changedTouches', { value: changed });
  target.dispatchEvent(e);
}
const pt = (x, y, id = 1) => ({ identifier: id, clientX: x, clientY: y });
function swipe(fromX, toX, { y = 300, toY = y, target = $('.view') } = {}) {
  touch('touchstart', target, [pt(fromX, y)]);
  touch('touchend', target, [], [pt(toX, toY)]);
}
function key(k, init = {}) {
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true, ...init }));
}

beforeEach(() => {
  resetLayers();
  vi.spyOn(window.history, 'back').mockImplementation(() => {
    setTimeout(() => window.dispatchEvent(new window.PopStateEvent('popstate', { state: null })), 0);
  });
  Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
  boot();
});
afterEach(async () => {
  if (isOpen()) lb().click();
  resetLayers();
  await flush();
  vi.restoreAllMocks();
});

describe('左右滑翻頁', () => {
  it('有觸控螢幕的電腦：關掉瀏覽器自己的「滑回上一頁」，不然會多退一頁，寫字寫到一半也會被帶走。沒有觸控螢幕的不動它', () => {
    const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/@media \(any-pointer: coarse\) \{\s*html \{ overscroll-behavior-x: none; \}\s*\}/);
    expect(css.match(/overscroll-behavior/g)).toHaveLength(1);
  });
  it('單指快速左滑到下一頁、右滑回上一頁', () => {
    app.go('ch/3');
    swipe(300, 120);
    expect(window.location.hash).toBe('#/ch/4');
    swipe(120, 300);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('兩指（捏合縮放、兩指點一下）不翻頁', () => {
    app.go('ch/3');
    const view = $('.view');
    touch('touchstart', view, [pt(300, 300, 1)]);
    touch('touchstart', view, [pt(300, 300, 1), pt(320, 300, 2)], [pt(320, 300, 2)]);
    touch('touchend', view, [pt(120, 300, 1)], [pt(140, 300, 2)]); // 一指先放開
    touch('touchend', view, [], [pt(120, 300, 1)]);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('放開的不是當初按下的那根手指，不翻頁', () => {
    app.go('ch/3');
    touch('touchstart', $('.view'), [pt(300, 300, 1)]);
    touch('touchend', $('.view'), [], [pt(100, 300, 7)]);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('慢慢拖（長按選字、慢慢移）不翻頁', () => {
    app.go('ch/3');
    const t0 = 1_800_000_000_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(t0);
    touch('touchstart', $('.view'), [pt(300, 300)]);
    clock.mockReturnValue(t0 + 900);
    touch('touchend', $('.view'), [], [pt(100, 300)]);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('主要是上下捲動時不翻頁；位移太短也不翻', () => {
    app.go('ch/3');
    swipe(300, 180, { toY: 420 }); // 斜著滑
    swipe(300, 240);               // 只滑了 60px
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('從螢幕邊緣開始的滑動留給系統（iPhone 的返回手勢）', () => {
    app.go('ch/3');
    swipe(8, 250);
    swipe(385, 150);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('頁面被兩指放大時，左右滑是在平移畫面，不翻頁', () => {
    app.go('ch/3');
    Object.defineProperty(window, 'visualViewport', { value: { scale: 2 }, configurable: true });
    swipe(300, 100);
    expect(window.location.hash).toBe('#/ch/3');
    Object.defineProperty(window, 'visualViewport', { value: undefined, configurable: true });
  });
  it('正在選字時不翻頁', () => {
    app.go('ch/3');
    vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => '色不異空' });
    swipe(300, 100);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('在配對盤面上拖曳不翻頁；盤面以外的地方照常', () => {
    app.go('match');
    swipe(300, 100, { target: $('.match-board button') });
    expect(window.location.hash).toBe('#/match');
    swipe(300, 100, { target: $('.match h1') });
    expect(window.location.hash).toBe('#/read');
  });
  it('一路左滑：第 11 頁 → 比喻配對 → 全文讀誦 → 全文抄寫 → 到彼岸，到底就不動；右滑回得來', () => {
    app.go('ch/11');
    const seen = [];
    for (let i = 0; i < 5; i += 1) { swipe(300, 120, { target: $('.view h1') }); seen.push(window.location.hash); }
    expect(seen).toEqual(['#/match', '#/read', '#/copy', '#/land', '#/land']);
    swipe(120, 300, { target: $('.view h1') });
    expect(window.location.hash).toBe('#/copy');
  });
  it('讀到一半去「到彼岸」看進度，右滑回到原來那一頁，不是全文抄寫', () => {
    app.go('ch/3'); app.go('land');
    swipe(120, 300, { target: $('.view h1') });
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('touchcancel 之後的 touchend 不算數', () => {
    app.go('ch/3');
    touch('touchstart', $('.view'), [pt(300, 300)]);
    touch('touchcancel', $('.view'), [], [pt(300, 300)]);
    touch('touchend', $('.view'), [], [pt(100, 300)]);
    expect(window.location.hash).toBe('#/ch/3');
  });
});

describe('鍵盤翻頁', () => {
  it('Shift＋方向鍵是在延伸選取，不翻頁', () => {
    app.go('ch/3');
    key('ArrowRight', { shiftKey: true });
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('按住不放的連發不會一路翻到最後一頁', () => {
    app.go('ch/3');
    key('ArrowRight');
    for (let i = 0; i < 20; i += 1) key('ArrowRight', { repeat: true });
    expect(window.location.hash).toBe('#/ch/4');
  });
  it('左右鍵照頁序走：第 11 頁 → 比喻配對 → 全文讀誦 → 全文抄寫 → 到彼岸，到底就不動', () => {
    app.go('ch/11');
    const seen = [];
    for (let i = 0; i < 5; i += 1) { key('ArrowRight'); seen.push(window.location.hash); }
    expect(seen).toEqual(['#/match', '#/read', '#/copy', '#/land', '#/land']);
    key('ArrowLeft');
    expect(window.location.hash).toBe('#/copy');
    app.go('ch/3'); app.go('land'); // 讀到一半過來看進度的，左鍵回到原來那一頁
    key('ArrowLeft');
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('翻頁後焦點移到新頁的標題（螢幕閱讀器會唸出新的一頁，鍵盤也不會迷路）', () => {
    app.go('ch/3');
    expect(document.activeElement).toBe($('.chapter h1'));
    expect($('.chapter h1').getAttribute('tabindex')).toBe('-1');
    app.go('toc');
    expect(document.activeElement).toBe($('.toc h1'));
    app.go('read');
    expect(document.activeElement).toBe($('.read h1'));
  });
  it('一開始載入時不搶焦點', () => {
    boot({ hash: '#/ch/5' });
    expect(document.activeElement).not.toBe($('.chapter h1'));
  });
});

describe('每日照見放著過夜', () => {
  it('跨過午夜後打勾：畫面換成新的一天，只有剛勾的那一項，昨天的紀錄還在', () => {
    app.go('daily');
    $$('.daily-item input')[0].click();
    $$('.daily-item input')[1].click();
    expect($('.daily-count').textContent).toContain('2／3');

    now = new Date(2026, 11, 26, 7, 30); // 隔天早上，分頁沒關
    $$('.daily-item input')[2].click(); // 畫面上還沒勾的那一項

    expect(root.textContent).toContain('2026 年 12 月 26 日');
    expect($('.daily-count').textContent).toContain('1／3');
    expect($$('.daily-item input').map((b) => b.checked)).toEqual([false, false, true]);
    expect(daily.history(2)).toEqual([{ key: '2026-12-25', count: 2 }, { key: '2026-12-26', count: 1 }]);
    expect($('.daily-total').textContent).toBe('累積 3 件'); // 昨天的兩件還算在累積裡
  });
  it('跨過午夜後想取消昨天勾的那一項：不會變成在今天打勾', () => {
    app.go('daily');
    $$('.daily-item input')[0].click();
    now = new Date(2026, 11, 26, 7, 30);
    $$('.daily-item input')[0].click(); // 畫面上還是昨天的勾，使用者點它想取消
    expect($$('.daily-item input')[0].checked).toBe(false);
    expect(daily.countToday()).toBe(0);
    expect(daily.history(2)[0]).toEqual({ key: '2026-12-25', count: 1 });
  });
  it('分頁切回來時（visibilitychange），每日照見會換成今天', () => {
    app.go('daily');
    $$('.daily-item input')[0].click();
    now = new Date(2026, 11, 26, 7, 30);
    document.dispatchEvent(new window.Event('visibilitychange'));
    expect(root.textContent).toContain('2026 年 12 月 26 日');
    expect($$('.daily-item input').some((b) => b.checked)).toBe(false);
  });
  it('切回來時如果在別的頁面，不會把人捲回最上面（不重畫）', () => {
    app.go('ch/3');
    const before = $('.chapter');
    document.dispatchEvent(new window.Event('visibilitychange'));
    expect($('.chapter')).toBe(before);
  });
});

describe('全文讀誦放著過夜', () => {
  it('隔天切回來：「今天幾遍」歸零、「一共」留著，畫面不重畫（人家可能正唸到一半）', () => {
    app.go('read');
    $('[data-action="read-done"]').click();
    expect($('.read-count').textContent).toBe('今天 1 遍　一共 1 遍');
    const before = $('.read');
    now = new Date(2026, 11, 26, 7, 30);
    document.dispatchEvent(new window.Event('visibilitychange'));
    expect($('.read')).toBe(before);
    expect($('.read-count').textContent).toBe('今天 0 遍　一共 1 遍');
    $('[data-action="read-done"]').click();
    expect($('.read-count').textContent).toBe('今天 1 遍　一共 2 遍');
    expect(daily.history(2).map((d) => d.count)).toEqual([1, 1]);
  });
});

describe('同時開兩個分頁', () => {
  it('另一個分頁點開蓮花之後，這邊收到 storage 事件會更新頂列的數字', () => {
    app.go('ch/5');
    const other = createStore(bookStorage);
    for (let i = 0; i < 5; i += 1) other.lightLamp('ch08', i);
    window.dispatchEvent(new window.StorageEvent('storage', { key: SAVE_KEY }));
    expect($('.tb-lamps').textContent).toBe('蓮花 5／34');
  });
  it('這邊再點一朵，不會把另一個分頁的進度蓋掉', () => {
    app.go('ch/5');
    const other = createStore(bookStorage);
    for (let i = 0; i < 5; i += 1) other.lightLamp('ch08', i);
    $$('.lamp')[0].click();
    expect($('.tb-lamps').textContent).toBe('蓮花 6／34');
    expect(createStore(bookStorage).totalLit()).toBe(6);
  });
  it('這一朵已經在另一個分頁點開了：這邊點它，畫面也會開花', () => {
    app.go('ch/5');
    createStore(bookStorage).lightLamp('ch05', 0);
    $$('.lamp')[0].click();
    expect($$('.lamp')[0].classList.contains('lit')).toBe(true);
    expect($$('.lamp-row .plain')[0].hidden).toBe(false);
    expect($('.lamp-count').textContent).toBe('點開 1／4');
  });
  it('另一個分頁唸完一遍：這邊的「全文讀誦」數字跟著更新', () => {
    app.go('read');
    createReads(readsStorage, () => new Date(now)).add();
    window.dispatchEvent(new window.StorageEvent('storage', { key: READS_KEY }));
    expect($('.read-count').textContent).toBe('今天 1 遍　一共 1 遍');
    $('[data-action="read-done"]').click();
    expect($('.read-count').textContent).toBe('今天 2 遍　一共 2 遍');
  });
  it('和這本書無關的 storage 事件不理會（包括同一個網域底下另外幾本書的存檔）', () => {
    app.go('ch/5');
    const spy = vi.spyOn(store, 'refresh');
    for (const k of ['someone-else', 'ganyingBook.v1', 'yinzhiBook.v1']) window.dispatchEvent(new window.StorageEvent('storage', { key: k }));
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('嵌在別的網頁裡（iframe）', () => {
  it('有觸控螢幕的電腦：在文章裡的書上往右滑是翻書，不能把整篇文章帶走', () => {
    boot({ embedded: true });
    expect(document.documentElement.classList.contains('embedded')).toBe(true);
    boot();
    expect(document.documentElement.classList.contains('embedded')).toBe(false); // 直接開書的人不受影響
    // 只給有滑鼠或觸控板的電腦：手機加了這條，兩指放大之後就不能一指左右移動畫面
    const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/@media \(any-pointer: coarse\) and \(any-pointer: fine\) \{\s*html\.embedded \{ touch-action: pan-y pinch-zoom; \}\s*\}/);
    expect(css.match(/touch-action/g)).toHaveLength(3); // 另外兩處在抄寫頁：寫字的格子、按鈕
  });
  it('翻頁用 replace，不替外面的網頁多塞「上一頁」', () => {
    boot({ embedded: true });
    const replace = vi.spyOn(window.location, 'replace').mockImplementation((h) => { window.location.hash = h; });
    app.go('ch/1'); app.go('ch/2'); app.go('ch/3');
    expect(replace.mock.calls.map((c) => c[0])).toEqual(['#/ch/1', '#/ch/2', '#/ch/3']);
    expect($('.chapter h1').textContent).toBe('色即是空');
  });
  it('不是嵌入時照常留下瀏覽歷程（返回鍵可以回上一頁）', () => {
    const replace = vi.spyOn(window.location, 'replace');
    app.go('ch/1'); app.go('ch/2');
    expect(replace).not.toHaveBeenCalled();
  });
  it('封面提醒：在新分頁開啟，進度保存得比較久', () => {
    boot({ embedded: true });
    const link = $('.embed-note a');
    expect(link.getAttribute('href')).toBe(BOOK_URL);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });
  it('不是嵌入時沒有這段提醒', () => {
    expect($('.embed-note')).toBeNull();
  });
});

describe('點一列時，不要誤觸', () => {
  const selecting = () => vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => '是故空中無色' });

  it('點原文那一行就能點開（手機上那朵花很小，不必點得那麼準）', () => {
    app.go('ch/5');
    const row = $$('.lamp-row')[1];
    row.querySelector('.raw-line').click();
    expect(store.isLit('ch05', 1)).toBe(true);
    expect(row.querySelector('.lamp').classList.contains('lit')).toBe(true);
    expect(row.querySelector('.plain').hidden).toBe(false);
  });
  it('點已經展開的白話（人家在讀），不算點這一列', () => {
    app.go('ch/5');
    const row = $$('.lamp-row')[0];
    row.querySelector('.lamp').click();
    const light = vi.spyOn(store, 'lightLamp');
    row.querySelector('.plain').click();
    expect(light).not.toHaveBeenCalled();
    expect(row.querySelector('.plain').hidden).toBe(false);
  });
  it('點難詞、點打開的註解、點註解裡的「看出處」和出處本身，都不會順便點開那朵蓮花', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    const row = $$('.lamp-row')[0];
    row.querySelector('.term').click();
    const note = row.querySelector('.gloss-note');
    expect(note.hidden).toBe(false);
    note.click();
    note.querySelector('.src-btn').click();
    note.querySelector('.src-quote').click();
    expect(note.querySelector('.src-panel').hidden).toBe(false);
    expect(store.totalLit()).toBe(0);
    expect(row.querySelector('.plain').hidden).toBe(true);
    row.querySelector('.raw-line').click(); // 點原文其他地方才是點這一列
    expect(store.isLit(SAMPLE.id, 0)).toBe(true);
  });
  it('拖曳選取原文時不會點開', () => {
    selecting();
    app.go('ch/5');
    $$('.lamp-row .raw-line')[0].click();
    expect(store.totalLit()).toBe(0);
    expect($$('.lamp-row .plain')[0].hidden).toBe(true);
  });
  it('直接點那朵蓮花（按鈕），就算有選取也照樣開（那是明確的操作）', () => {
    selecting();
    app.go('ch/5');
    $$('.lamp')[0].click();
    expect(store.totalLit()).toBe(1);
  });
});

describe('大圖開著的時候，後面的頁面不能操作', () => {
  it('頁面設成 inert，關掉後恢復', () => {
    app.go('ch/3');
    $('.chapter .zoom-btn').click();
    expect(root.inert).toBe(true);
    lb().click();
    expect(root.inert).toBe(false);
  });
  it('就算有人按到後面的「下一頁」，也不會翻頁', () => {
    app.go('ch/3');
    $('.chapter .zoom-btn').click();
    $('[data-action="next"]').click();
    app.go('toc');
    expect(window.location.hash).toBe('#/ch/3');
    expect(isOpen()).toBe(true);
  });
});

describe('難詞', () => {
  it('不是用 <button>（按鈕裡的字不能斷行，長詞會把一行撐壞），但鍵盤一樣能操作', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    const term = $$('.term').find((t) => t.textContent === SAMPLE.rowTerms[0]);
    expect(term.tagName).toBe('SPAN');
    expect(term.getAttribute('role')).toBe('button');
    expect(term.getAttribute('tabindex')).toBe('0');
    term.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(term.getAttribute('aria-expanded')).toBe('true');
    expect($('.gloss-note:not([hidden])').textContent).toContain('人的名字');
    term.dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(term.getAttribute('aria-expanded')).toBe('false');
    expect(store.totalLit()).toBe(0); // 用鍵盤開關註解，也不會順便點開那朵蓮花
  });
  it('在難詞上按別的鍵不會被當成開關', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    const term = $$('.term')[0];
    term.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(term.getAttribute('aria-expanded')).toBe('false');
  });
  it('資料裡引用的每一個詞條，都真的畫成了可以點的字（沒有因為位置重疊被吃掉）', () => {
    let total = 0;
    for (const ch of book.chapters) {
      for (const it of ch.items) {
        const want = (it.terms || []).length;
        const { node } = rawWithTerms(it.raw, it.terms, book);
        expect(node.querySelectorAll('.term').length, `${ch.id}｜${it.raw}`).toBe(want);
        expect(node.textContent, ch.id).toBe(it.raw);
        total += want;
      }
    }
    expect(total).toBeGreaterThan(60);
  });
  it('每一頁畫出來的難詞數，和資料裡引用的一樣多；每一個都點得開，都看得到出處', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      const want = ch.items.flatMap((it) => it.terms || []);
      expect($$('.sutra .term'), ch.id).toHaveLength(want.length);
      for (const term of $$('.sutra .term')) {
        term.click();
        const note = $('.gloss-note:not([hidden])');
        expect(note.querySelector('.gloss-text').textContent.length, term.textContent).toBeGreaterThan(1);
        note.querySelector('.src-btn').click();
        expect(note.querySelectorAll('.src-quote').length, term.textContent).toBeGreaterThan(0);
        term.click();
      }
    }
  });
});

describe('到彼岸：圖載不到', () => {
  it('河的圖載不到，十二朵蓮花還在、還能點去各頁（只是底下沒有圖）', () => {
    app.go('land');
    $('.river-art img').dispatchEvent(new window.Event('error'));
    expect($('.river').classList.contains('art-missing')).toBe(false);
    expect($$('.stop')).toHaveLength(12);
    $$('.stop')[2].click();
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('大船的圖載不到，就不顯示（不留破圖）', () => {
    app.go('land');
    $('.river-boat').dispatchEvent(new window.Event('error'));
    expect($('.river-boat').hidden).toBe(true);
    expect($$('.stop')).toHaveLength(12);
  });
});

describe('比喻配對：小圖載不到', () => {
  it('右邊還有文字，照樣配得起來', () => {
    app.go('match');
    const right = $$('.match-right button')[0];
    right.querySelector('img').dispatchEvent(new window.Event('error'));
    expect(right.querySelector('img').hidden).toBe(true);
    const left = $$('.match-left button').find((b) => b.dataset.key === right.dataset.key);
    left.click(); right.click();
    expect(left.classList.contains('matched')).toBe(true);
  });
});
