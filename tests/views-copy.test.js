// @vitest-environment happy-dom
// 全文抄寫：一次一個大字，照著格子裡淡淡的楷書描；抄過的字填進「抄好的經卷」。
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk, loadZhuyinFromDisk, memoryStorage, brokenStorage } from './helpers/loadBook.js';
import { fakeCanvas, writeStroke } from './helpers/canvas.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { createPrefs } from '../js/prefs.js';
import { createCopying } from '../js/copying.js';
import { copybook } from '../js/copybook.js';
import { COPY_TOTAL, COPY_KEY } from '../js/config.js';

const book = loadBookFromDisk();
const zhuyin = loadZhuyinFromDisk();
const { chars } = copybook(book.chapters);
const LINE = [[0.2, 0.5], [0.8, 0.5]]; // 一橫
const TALL = [[0.5, 0.2], [0.5, 0.8]]; // 一豎

let root; let app; let store; let copying; let prefs; let canvas;
function boot({ hash = '#/copy', copyStorage = memoryStorage(), done = 0, zy = zhuyin, prefsStorage = memoryStorage() } = {}) {
  app?.destroy();
  window.location.hash = hash;
  root = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(root);
  store = createStore(memoryStorage());
  prefs = createPrefs(prefsStorage);
  copying = createCopying(copyStorage);
  for (let i = 0; i < done; i += 1) { copying.write(i, [LINE]); copying.finish(i); }
  app = createApp({
    root, book, store, copying, prefs, zhuyin: zy, daily: createDaily(memoryStorage()), speech: createSpeech({ synth: undefined, Utterance: undefined }), win: window,
  });
  app.render();
}
const $ = (sel) => root.querySelector(sel);
const $$ = (sel) => [...root.querySelectorAll(sel)];
const press = (action) => $(`[data-action="${action}"]`).click();
const pad = () => $('.copy-ink');
const write = (points = LINE, opts) => writeStroke(pad(), points, opts);
const inkOn = (node) => canvas.shown(node).filter(([name]) => name === 'stroke' || name === 'fill').length;
// 畫面上看得到的那一行；標音拿掉，只看經文
const shownLine = () => $$('.copy-line').filter((p) => !p.hidden);
const lineText = (p) => { const c = p.cloneNode(true); c.querySelectorAll('rt').forEach((rt) => rt.remove()); return c.textContent; };
const now = () => $$('.copy-ch[aria-current]').map((n) => { const c = n.cloneNode(true); c.querySelectorAll('rt').forEach((rt) => rt.remove()); return c.textContent; });

beforeEach(() => { canvas = fakeCanvas(window); });
afterEach(() => { canvas.restore(); vi.restoreAllMocks(); });

describe('全文抄寫', () => {
  it('一次一個大字：上面是現在寫到的那一小段，格子裡是淡淡的字', () => {
    boot();
    expect($('.copy h1').textContent).toBe('全文抄寫');
    expect($('.copy-sub').textContent).toBe('一個字一個字慢慢寫，隨時可以停');
    expect(shownLine().map(lineText)).toEqual(['般若波羅蜜多心經']);
    expect(now()).toEqual(['般']);
    expect($('.copy-count').textContent).toBe('第 1 字，共 268 字');
    expect($('.copy-guide').textContent).toBe('般');
    expect(pad().getAttribute('aria-label')).toBe('在格子裡寫「般」');
    expect($('[data-action="copy-next"]').textContent).toBe('寫好了，下一個字 ›');
    expect($('.copy').textContent).toContain('不評分，也不檢查對錯。');
  });
  it('從還沒抄的那個字接著寫', () => {
    boot({ done: 12 });
    expect(shownLine().map(lineText)).toEqual(['觀自在菩薩']);
    expect(now()).toEqual(['薩']);
    expect($('.copy-guide').textContent).toBe('薩');
    expect($('.copy-count').textContent).toBe('第 13 字，共 268 字');
  });
  it('一路寫下去：每個字的格子、那一小段、標出來的字都對得上，268 個字一個不漏', () => {
    boot();
    const seen = [];
    for (let i = 0; i < COPY_TOTAL; i += 1) {
      expect(shownLine()).toHaveLength(1);
      expect(now()).toEqual([$('.copy-guide').textContent]);
      expect(lineText(shownLine()[0])).toContain(now()[0]);
      seen.push($('.copy-guide').textContent);
      write();
      press('copy-next');
    }
    expect(seen.join('')).toBe(chars.map((c) => c.ch).join(''));
    expect(window.location.hash).toBe('#/scroll'); // 最後一個字寫好，就去看抄好的經卷
    expect(copying.next()).toBeNull();
  });
  it('寫一筆：畫在格子裡，也馬上存起來；位置記的是佔格子的比例', () => {
    boot();
    write([[0.2, 0.5], [0.5, 0.5], [0.8, 0.5]]);
    expect(inkOn(pad())).toBeGreaterThan(0);
    const [stroke] = copying.strokes(0);
    expect(stroke[0].map((v) => Math.round(v * 100))).toEqual([20, 50]);
    expect(stroke.at(-1).map((v) => Math.round(v * 100))).toEqual([80, 50]);
    write(TALL);
    expect(copying.strokes(0)).toHaveLength(2);
  });
  it('寫到一半離開，回來還在同一個字，寫好的幾筆也在', () => {
    boot({ done: 3 });
    write(LINE); write(TALL);
    app.go('toc'); app.go('copy');
    expect($('.copy-count').textContent).toBe('第 4 字，共 268 字');
    expect(inkOn(pad())).toBe(2);
    write([[0.1, 0.1]]); // 接著寫第三筆，前兩筆不會不見
    expect(copying.strokes(3)).toHaveLength(3);
  });
  it('寫好了再往下：換下一個字，格子清空；畫面不會跳回最上面，按鈕也不會換掉', () => {
    boot();
    const scrolled = vi.spyOn(window, 'scrollTo');
    const next = $('[data-action="copy-next"]');
    write();
    next.click();
    expect($('.copy-count').textContent).toBe('第 2 字，共 268 字');
    expect(inkOn(pad())).toBe(0);
    expect(scrolled).not.toHaveBeenCalled();
    expect($('[data-action="copy-next"]')).toBe(next);
    expect(copying.count()).toBe(1);
  });
  it('還沒寫就按「下一個字」：提醒一聲，留在原來的字；寫了之後提醒就收掉', () => {
    boot();
    expect($('.copy-msg').hidden).toBe(true);
    press('copy-next');
    expect($('.copy-count').textContent).toBe('第 1 字，共 268 字');
    expect($('.copy-msg').hidden).toBe(false);
    expect($('.copy-msg').textContent).toContain('先在格子裡寫');
    write();
    expect($('.copy-msg').hidden).toBe(true);
  });
  it('重寫：把這個字清掉，可以再寫一次', () => {
    boot();
    write(); write(TALL);
    press('copy-redo');
    expect(inkOn(pad())).toBe(0);
    expect(copying.strokes(0)).toEqual([]);
    write(TALL);
    expect(copying.strokes(0)).toHaveLength(1);
  });
  it('上一個字：回去看得到自己寫的，也可以重寫；第一個字沒有「上一個字」', () => {
    boot({ done: 2 });
    press('copy-prev');
    expect($('.copy-count').textContent).toBe('第 2 字，共 268 字');
    expect(inkOn(pad())).toBe(1);
    press('copy-prev');
    expect($('[data-action="copy-prev"]').hidden).toBe(true);
    press('copy-next'); press('copy-next');
    expect($('.copy-count').textContent).toBe('第 3 字，共 268 字');
    expect($('[data-action="copy-prev"]').hidden).toBe(false);
  });
  it('最後一個字的按鈕寫明接下來是看經卷；都抄完了再打開，說一聲抄完了', () => {
    boot({ done: COPY_TOTAL - 1 });
    expect($('.copy-guide').textContent).toBe('訶');
    expect($('[data-action="copy-next"]').textContent).toBe('寫好了，看抄好的經卷 ›');
    write(); press('copy-next');
    expect($('h1').textContent).toBe('抄好的經卷');
    app.go('copy');
    expect($('.copy-sub').textContent).toContain('這一卷抄完了');
    expect($('.copy-count').textContent).toBe('第 268 字，共 268 字');
  });
  it('「看抄好的經卷」隨時可以去看', () => {
    boot({ done: 5 });
    press('copy-scroll');
    expect(window.location.hash).toBe('#/scroll');
  });
});

describe('全文抄寫：手指、滑鼠、觸控筆', () => {
  it('一次只認一根手指：寫字時另一根手指碰到，不會多畫、也不會打斷', () => {
    boot();
    write([[0.2, 0.5], [0.4, 0.5]], { id: 1, end: null });
    write(TALL, { id: 2 });
    expect(copying.strokes(0)).toEqual([]); // 第一根手指還沒放開
    pad().dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true, pointerId: 1, pointerType: 'touch', clientX: 40 + 240, clientY: 350 }));
    expect(copying.strokes(0)).toHaveLength(1);
    expect(copying.strokes(0)[0].at(-1).map((v) => Math.round(v * 10))).toEqual([8, 5]);
  });
  it('觸控筆：手掌先靠到螢幕，筆一碰到就改記筆的，手掌那一筆不算', () => {
    boot();
    write([[0.9, 0.9], [0.95, 0.95]], { id: 1, type: 'touch', end: null });
    write(LINE, { id: 7, type: 'pen' });
    pad().dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true, pointerId: 1, pointerType: 'touch', clientX: 325, clientY: 485 }));
    expect(copying.strokes(0)).toHaveLength(1);
    expect(copying.strokes(0)[0].map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)])).toEqual([[2, 5], [8, 5]]);
    expect(inkOn(pad())).toBeGreaterThan(0);
  });
  it('滑鼠：左鍵才寫；沒按著只是移過去，不會畫', () => {
    boot();
    write(LINE, { type: 'mouse', button: 2 });
    pad().dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: 100, clientY: 300 }));
    expect(copying.strokes(0)).toEqual([]);
    write(LINE, { type: 'mouse' });
    expect(copying.strokes(0)).toHaveLength(1);
  });
  it('系統中途收走的一筆（來電、被判定是手掌）不算，畫面上也擦掉', () => {
    boot();
    write(LINE);
    write(TALL, { end: 'pointercancel' });
    expect(copying.strokes(0)).toHaveLength(1);
    expect(inkOn(pad())).toBe(1);
  });
  it('只點一下，是一個點', () => {
    boot();
    write([[0.5, 0.5]]);
    expect(copying.strokes(0)).toHaveLength(1);
    expect(copying.strokes(0)[0]).toHaveLength(1);
    expect(inkOn(pad())).toBeGreaterThan(0);
  });
  it('寫到格子外面：線貼著邊，不會跑出去', () => {
    boot();
    write([[0.5, 0.5], [1.6, -0.4], [0.5, 0.6]]);
    expect(copying.strokes(0)[0].flat().every((v) => v >= 0 && v <= 1)).toBe(true);
    const drawn = canvas.shown(pad()).filter(([name]) => name === 'lineTo' || name === 'moveTo').flatMap(([, x, y]) => [x, y]);
    expect(drawn.every((v) => v >= 0 && v <= pad().width)).toBe(true);
  });
  it('在格子裡左右滑是在寫字，不會翻頁；寫橫畫時手指落在格子旁邊一點點，也不會；別的地方滑照樣翻頁', () => {
    const swipe = (node, dx) => {
      const at = (x) => [{ identifier: 1, clientX: x, clientY: 300 }];
      const fire = (name, touches, changed) => {
        const e = new window.Event(name, { bubbles: true, cancelable: true });
        Object.assign(e, { touches, changedTouches: changed });
        node.dispatchEvent(e);
        return e;
      };
      const start = fire('touchstart', at(200), at(200));
      fire('touchend', [], at(200 + dx));
      return start;
    };
    boot();
    expect(swipe(pad(), -150).defaultPrevented).toBe(true); // iPhone：長按不要選字、不要跟著捲動
    expect(window.location.hash).toBe('#/copy');
    expect($('.copy-cell').parentNode).toBe($('.copy-band')); // 格子那一整排，左右到底
    expect(swipe($('.copy-band'), -150).defaultPrevented).toBe(false); // 旁邊的空白還是可以上下捲動
    swipe($('.copy-band'), 150);
    expect(window.location.hash).toBe('#/copy');
    swipe($('.copy-count'), -150);
    expect(window.location.hash).toBe('#/land');
  });
  it('瀏覽器沒有 canvas：頁面還是打得開，不會整頁壞掉', () => {
    canvas.restore();
    expect(() => boot()).not.toThrow();
    expect($('.copy-guide').textContent).toBe('般');
    expect(() => write()).not.toThrow();
  });
});

describe('全文抄寫：底下的字、標音', () => {
  const guides = () => $$('.copy-guides .marks-btn').map((b) => [b.textContent, b.getAttribute('aria-pressed')]);
  it('底下的字：看得見、淡一點、不顯示，預設看得見；選了記得住', () => {
    const prefsStorage = memoryStorage();
    boot({ prefsStorage });
    expect($('.copy-guides').textContent).toContain('底下的字');
    expect(guides()).toEqual([['看得見', 'true'], ['淡一點', 'false'], ['不顯示', 'false']]);
    expect($('.copy-cell').dataset.guide).toBe('show');
    press('guide-none');
    expect(guides()).toEqual([['看得見', 'false'], ['淡一點', 'false'], ['不顯示', 'true']]);
    expect($('.copy-cell').dataset.guide).toBe('none');
    write(); press('copy-next');
    expect($('.copy-cell').dataset.guide).toBe('none');
    boot({ prefsStorage });
    expect($('.copy-cell').dataset.guide).toBe('none');
    press('guide-faint');
    expect($('.copy-cell').dataset.guide).toBe('faint');
  });
  it('標音預設關；開了之後，那一小段的每個字都有注音（或拼音），標出來的還是同一個字', () => {
    boot({ done: 12 });
    expect($$('.copy-line rt')).toEqual([]);
    press('marks-zhuyin');
    expect(shownLine()[0].querySelectorAll('.zy')).toHaveLength(5);
    expect(now()).toEqual(['薩']);
    expect(shownLine().map(lineText)).toEqual(['觀自在菩薩']);
    write(); press('copy-next');
    expect(shownLine().map(lineText)).toEqual(['行深般若波羅蜜多時']); // 換到下一小段，標音還開著
    expect([...shownLine()[0].querySelectorAll('rt')].slice(2, 4).map((rt) => rt.textContent)).toEqual(['ㄅㄛ', 'ㄖㄜˇ']);
    press('marks-pinyin');
    expect([...shownLine()[0].querySelectorAll('rt')].map((rt) => rt.textContent)).toEqual(['xíng', 'shēn', 'bō', 'rě', 'bō', 'luó', 'mì', 'duō', 'shí']);
    press('marks-off');
    expect($$('.copy-line rt')).toEqual([]);
  });
  it('標音的選擇和別頁共用；沒有注音資料時，沒有標音開關，照樣可以抄', () => {
    boot();
    press('marks-pinyin');
    expect(prefs.getMarks()).toBe('pinyin');
    boot({ zy: null });
    expect($('[data-action="marks-zhuyin"]')).toBeNull();
    write(); press('copy-next');
    expect($('.copy-guide').textContent).toBe('若');
  });
});

describe('全文抄寫：現在寫到的那一小段', () => {
  const halves = (p) => [...p.querySelectorAll('.copy-half')].map(lineText);
  const halvesOf = (text) => halves($$('.copy-line').find((p) => lineText(p) === text));
  const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = css.match(/(?:^|\})\s*\.copy-line \{([^}]*)\}/)[1];

  it('放不下一行時從哪裡斷，書自己先分好：兩半差不多長，「波羅蜜多時」這些詞不拆開', () => {
    boot();
    expect(halvesOf('行深般若波羅蜜多時')).toEqual(['行深般若', '波羅蜜多時']);
    expect(halvesOf('得阿耨多羅三藐三菩提')).toEqual(['得阿耨多羅', '三藐三菩提']);
    expect(halvesOf('故說般若波羅蜜多咒')).toEqual(['故說般若', '波羅蜜多咒']);
    expect(halvesOf('無眼、耳、鼻、舌、身、意')).toEqual(['無眼、耳、鼻、', '舌、身、意']);
    expect(halvesOf('無色、聲、香、味、觸、法')).toEqual(['無色、聲、香、', '味、觸、法']);
  });
  it('每一小段都一樣：分成兩半，字一個不少，頓號不會跑到行首；開了標音也照這樣分', () => {
    boot();
    const { lines } = copybook(book.chapters);
    const plain = $$('.copy-line').map(halves);
    expect(plain.map((h) => h.join(''))).toEqual(lines);
    for (const h of plain) {
      expect(h).toHaveLength(2);
      expect(h[1]).not.toMatch(/^、/);
      expect([...h.join('')].length).toBeLessThanOrEqual(12); // 最窄的手機，開著注音一行排得下七個字
      expect(Math.max(...h.map((s) => [...s].length))).toBeLessThanOrEqual(7);
    }
    press('marks-zhuyin');
    expect($$('.copy-line').map(halves)).toEqual(plain);
  });
  // Safari 把剛顯示出來的一段排成「觀／自在菩薩」（WebKit 18.2，按「下一個字」換到下一小段時看得到）
  it('分行不交給瀏覽器的 text-wrap: balance', () => {
    expect(rule).toMatch(/text-wrap: wrap;/);
  });
  it('字的大小照這一行有幾個字、幾個頓號來算：頓號和字一樣寬', () => {
    boot();
    const vars = (text) => $$('.copy-line').find((p) => lineText(p) === text).getAttribute('style');
    expect(vars('無眼、耳、鼻、舌、身、意')).toBe('--chars: 7; --stops: 5');
    expect(vars('觀自在菩薩')).toBe('--chars: 5; --stops: 0');
    expect(css.match(/--em: calc\([^;]*/g)).toHaveLength(3);
    for (const em of css.match(/--em: calc\([^;]*/g)) expect(em).toMatch(/ \+ var\(--stops\)\)$/);
  });
  // 同一顆「下一個字」要按 268 次。每一小段的字級、行數不一樣，上面那一塊的高度要固定，格子和按鈕才不會上下跳
  it('那一塊的高度固定，放得下最高的一段：平常一行；開著標音，窄的手機兩行', () => {
    const rem = (text, re) => Number(re.exec(text)[1]);
    const heights = (scope) => [...css.matchAll(new RegExp(`\\.copy-text${scope} \\{[^}]*min-height: ([\\d.]+)rem`, 'g'))].map((m) => Number(m[1]));
    const lineHeight = (text) => rem(text, /line-height: ([\d.]+)/);
    const [plain] = heights('');
    expect(plain).toBeGreaterThanOrEqual(rem(rule, /font-size: min\(([\d.]+)rem/) * lineHeight(rule) - 0.001);
    for (const scope of ['.zhuyin-on', '.pinyin-on']) {
      const line = new RegExp(`\\.copy-text\\${scope} \\.copy-line \\{([^}]*)\\}`).exec(css)[1];
      const [, small, big] = /clamp\(([\d.]+)rem, var\(--fit\), ([\d.]+)rem\)/.exec(line).map(Number);
      const [one, two] = heights(`\\${scope}`);
      expect(one, scope).toBeGreaterThanOrEqual(big * lineHeight(line) - 0.001);
      expect(two, scope).toBeGreaterThanOrEqual(small * lineHeight(line) * 2 - 0.001);
    }
  });
});

describe('全文抄寫和書的其他部分', () => {
  it('接在全文讀誦後面、到彼岸前面；「繼續閱讀」記得住', () => {
    boot({ hash: '#/read' });
    press('next');
    expect($('h1').textContent).toBe('全文抄寫');
    expect($('.pager-prev').textContent).toBe('‹ 全文讀誦');
    expect($('.pager-next').textContent).toBe('到彼岸 ›');
    app.go('');
    expect($('[data-action="continue"]').textContent).toBe('繼續閱讀：全文抄寫');
  });
  it('目錄：接在全文讀誦後面，開始抄之後寫抄了幾個字', () => {
    const row = () => $$('.toc-row').find((r) => r.querySelector('.toc-title').textContent === '全文抄寫');
    boot({ hash: '#/toc' });
    expect(row().querySelector('.toc-mark')).toBeNull();
    expect(row().previousElementSibling.querySelector('.toc-title').textContent).toBe('全文讀誦');
    boot({ hash: '#/toc', done: 12 });
    expect(row().querySelector('.toc-mark').textContent).toBe('12／268');
    expect(row().querySelector('.toc-mark').classList.contains('done')).toBe(false);
    boot({ hash: '#/toc', done: COPY_TOTAL });
    expect(row().querySelector('.toc-mark').classList.contains('done')).toBe(true);
  });
  it('抄寫不算進大船和蓮花，抄了幾個字也不影響', () => {
    boot({ done: 30 });
    expect(store.stopsDone(book.chapters)).toBe(0);
    expect($('.tb-lamps').textContent).toBe('蓮花 0／34');
  });
  it('「清除閱讀進度」不會清掉抄好的字', () => {
    boot({ hash: '#/about', done: 3 });
    press('reset'); press('reset');
    expect(copying.count()).toBe(3);
    expect($('.about').textContent).toMatch(/只清除閱讀進度和點開的蓮花，[^。]*抄好的經卷[^。]*會留著/);
    expect($('.about').textContent).toMatch(/瀏覽器會自己清[^]*抄好的經卷[^。]*存成圖片/); // 會被清掉的，要教人先存起來
    expect($('.about').textContent).toMatch(/抄寫的筆跡[^。]*只存在這台裝置的瀏覽器裡，不會上傳/);
  });
  it('存不進去的時候要講：可以繼續寫，但是離開前要存成圖片', () => {
    boot({ copyStorage: brokenStorage() });
    expect($('.copy-msg').hidden).toBe(true); // 還沒寫，不用先嚇人
    write();
    expect($('.copy-msg').hidden).toBe(false);
    expect($('.copy-msg').textContent).toContain('存成圖片');
    press('copy-next');
    expect($('.copy-count').textContent).toBe('第 2 字，共 268 字');
    expect($('.copy-msg').hidden).toBe(false);
  });
  it('另一個分頁重寫了這個字：切回來看到的是新的', () => {
    const copyStorage = memoryStorage();
    boot({ copyStorage });
    write();
    const other = createCopying(copyStorage);
    other.write(0, [LINE, TALL, LINE, TALL, [[0.1, 0.1], [0.3, 0.3]]]);
    expect(inkOn(pad())).not.toBe(5);
    window.dispatchEvent(new window.StorageEvent('storage', { key: COPY_KEY }));
    expect(inkOn(pad())).toBe(5);
  });
});
