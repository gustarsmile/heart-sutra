// @vitest-environment happy-dom
// 抄好的經卷：直排、由右到左。抄過的是讀者自己的筆跡，還沒抄的是淡淡的楷書；可以存成圖片。
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk, memoryStorage } from './helpers/loadBook.js';
import { fakeCanvas } from './helpers/canvas.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { createCopying } from '../js/copying.js';
import { copybook } from '../js/copybook.js';
import { PAPER } from '../js/ui/scrollPaper.js';
import { COPY_TOTAL, COPY_KEY } from '../js/config.js';

const book = loadBookFromDisk();
const { chars } = copybook(book.chapters);
const LINE = [[0.2, 0.5], [0.8, 0.5]];

let root; let app; let copying; let canvas;
function boot({ done = 0, copyStorage = memoryStorage() } = {}) {
  app?.destroy();
  window.location.hash = '#/scroll';
  root = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(root);
  copying = createCopying(copyStorage);
  for (let i = 0; i < done; i += 1) { copying.write(i, [LINE]); copying.finish(i); }
  app = createApp({
    root, book, copying, store: createStore(memoryStorage()), daily: createDaily(memoryStorage()), speech: createSpeech({ synth: undefined, Utterance: undefined }), win: window,
  });
  app.render();
}
const $ = (sel) => root.querySelector(sel);
const button = (action) => $(`[data-action="${action}"]`);
const paper = () => $('.scroll-paper');
const paleOn = (node) => canvas.shown(node).filter(([name]) => name === 'fillText');
// 筆跡：畫了幾次深色的筆畫（格線也是用 stroke 畫的，所以用 lineCap 之外的辦法：數 moveTo＋lineTo 成對、橫的那一筆）
const inkOn = (node) => {
  const calls = canvas.shown(node);
  return calls.filter(([name, , y], i) => name === 'moveTo' && calls[i + 1]?.[0] === 'lineTo' && calls[i + 1][2] === y).length;
};
const settle = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); };

// 假裝是某一種裝置
const nav = {};
function device({ ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', platform = 'Win32', touch = 0, share, canShare } = {}) {
  for (const [k, value] of Object.entries({ userAgent: ua, platform, maxTouchPoints: touch, share, canShare })) {
    nav[k] ??= Object.getOwnPropertyDescriptor(window.navigator, k) ?? null;
    Object.defineProperty(window.navigator, k, { value, configurable: true });
  }
}
const IPHONE = { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone', touch: 5 };

let downloads;
beforeEach(() => {
  canvas = fakeCanvas(window);
  downloads = [];
  vi.spyOn(window.HTMLAnchorElement.prototype, 'click').mockImplementation(function click() { downloads.push({ name: this.download, href: this.href }); });
});
afterEach(() => {
  canvas.restore();
  vi.restoreAllMocks();
  for (const [k, old] of Object.entries(nav)) {
    if (old) Object.defineProperty(window.navigator, k, old); else delete window.navigator[k];
    delete nav[k];
  }
});

describe('抄好的經卷', () => {
  it('抄到一半：說抄了幾個字、下次從哪個字接著', () => {
    boot({ done: 96 });
    expect($('h1').textContent).toBe('抄好的經卷');
    expect($('.copy-sub').textContent).toBe('已經抄了 96 字，下次從「身」接著抄');
    expect(button('scroll-copy').textContent).toBe('接著抄 ›');
    button('scroll-copy').click();
    expect(window.location.hash).toBe('#/copy');
    expect($('.copy-guide').textContent).toBe('身');
  });
  it('抄過的字畫的是筆跡，還沒抄的是淡淡的字，一個不漏、都在自己的位置', () => {
    boot({ done: 96 });
    const pale = paleOn(paper());
    expect(pale.map(([, ch]) => ch).join('')).toBe(chars.slice(96).map((c) => c.ch).join(''));
    expect(inkOn(paper())).toBe(96);
    // 由右到左、由上到下：最後一個字在最左邊那一行的第五個
    const xs = pale.map(([, , x]) => x);
    const [, , lastX, lastY] = pale.at(-1);
    expect(lastX).toBe(Math.min(...xs));
    expect(pale.filter(([, , x]) => x === lastX)).toHaveLength(5);
    expect(lastY).toBe(Math.max(...pale.filter(([, , x]) => x === lastX).map(([, , , y]) => y)));
    for (const [, , x, y] of pale) { expect(x > 0 && x < paper().width).toBe(true); expect(y > 0 && y < paper().height).toBe(true); }
  });
  it('寫到一半、還沒按「寫好了」的字，還算沒抄', () => {
    const copyStorage = memoryStorage();
    createCopying(copyStorage).write(0, [LINE]);
    boot({ copyStorage });
    expect(inkOn(paper())).toBe(0);
    expect(paleOn(paper())).toHaveLength(COPY_TOTAL);
  });
  it('還沒開始抄：請人開始，沒有東西可以存，也沒有東西可以清', () => {
    boot();
    expect($('.copy-sub').textContent).toContain('還沒開始抄');
    expect(button('scroll-copy').textContent).toBe('開始抄 ›');
    expect(button('scroll-save')).toBeNull();
    expect(button('scroll-new')).toBeNull();
  });
  it('整卷抄完：說抄完了，不再叫人接著抄', () => {
    boot({ done: COPY_TOTAL });
    expect($('.copy-sub').textContent).toBe('268 個字都抄好了');
    expect(paleOn(paper())).toHaveLength(0);
    expect(inkOn(paper())).toBe(COPY_TOTAL);
    expect(button('scroll-copy')).toBeNull();
    expect(button('scroll-save')).toBeTruthy();
    expect(button('scroll-new').textContent).toBe('抄新的一卷');
  });
  it('整卷抄完：不再說「淡色的是還沒抄的」；有路可以回全文抄寫，從那裡往下就是到彼岸', () => {
    boot({ done: COPY_TOTAL });
    expect($('.scroll').textContent).not.toContain('淡色');
    expect($('.scroll').textContent).toContain('一筆一畫都是你自己的筆跡。');
    expect(button('scroll-back').textContent).toBe('‹ 回到全文抄寫');
    button('scroll-back').click();
    expect($('h1').textContent).toBe('全文抄寫');
    expect($('.pager-next').textContent).toBe('到彼岸 ›');
  });
  it('抄到一半：主要的按鈕是「接著抄」，「抄新的一卷」是小小的一顆，放在最下面', () => {
    boot({ done: 96 });
    expect(button('scroll-back')).toBeNull(); // 「接著抄」就會回去
    expect(button('scroll-copy').classList.contains('primary')).toBe(true);
    expect(button('scroll-new').classList.contains('small')).toBe(true);
    expect(button('scroll-new').parentNode).toBe($('.scroll').lastElementChild);
    boot({ done: COPY_TOTAL });
    expect(button('scroll-new').classList.contains('small')).toBe(false);
  });
  it('抄新的一卷：會清掉現在這一卷，所以要按兩次；清好了從第一個字開始', () => {
    for (const done of [5, COPY_TOTAL]) {
      boot({ done });
      button('scroll-new').click();
      expect(copying.count()).toBe(done);
      expect(button('scroll-new').textContent).toContain('再按一次');
      button('scroll-new').click();
      expect(copying.count()).toBe(0);
      expect(window.location.hash).toBe('#/copy');
      expect($('.copy-count').textContent).toBe('第 1 字，共 268 字');
    }
  });
  it('寫明：淡色的還沒抄、筆跡只存在這台裝置、可能會被清掉，要存成圖片', () => {
    boot({ done: 3 });
    const text = $('.scroll').textContent;
    expect(text).toContain('抄過的是你自己的筆跡，淡色的是還沒抄的。');
    expect(text).toContain('抄完一卷，存起來，再抄新的一卷。');
    expect(text).toMatch(/只存在這台裝置.*不會上傳/);
    expect(text).toMatch(/Safari.*存成圖片/);
  });
  it('不在翻頁順序裡：沒有上一頁下一頁，也不會蓋掉「繼續閱讀」', () => {
    boot({ done: 3 });
    expect($('.pager')).toBeNull();
    app.go('ch/3'); app.go('scroll'); app.go('');
    expect($('[data-action="continue"]').textContent).toBe('繼續閱讀：第三段 色即是空');
  });
  it('另一個分頁又抄了一個字：數字和經卷跟著更新', () => {
    const copyStorage = memoryStorage();
    boot({ done: 2, copyStorage });
    const other = createCopying(copyStorage);
    other.write(2, [LINE]); other.finish(2);
    window.dispatchEvent(new window.StorageEvent('storage', { key: COPY_KEY }));
    expect($('.copy-sub').textContent).toContain('已經抄了 3 字');
    expect(inkOn(paper())).toBe(3);
  });
  it('經卷在畫面上的比例是寫死的：不然重畫時高度差一點點，又會引發一次重畫（Safari 會記成錯誤）', () => {
    boot({ done: 3 });
    const [w, h] = paper().style.aspectRatio.split('/').map(Number);
    expect(w / h).toBeCloseTo(PAPER.width / PAPER.height, 5);
  });
  it('瀏覽器沒有 canvas：頁面還是打得開，數字照樣看得到', () => {
    canvas.restore();
    expect(() => boot({ done: 4 })).not.toThrow();
    expect($('.copy-sub').textContent).toContain('已經抄了 4 字');
  });
});

describe('存成圖片', () => {
  const saved = () => $('.scroll-saved');
  const refuse = (name) => async () => { throw Object.assign(new Error('x'), { name }); };
  const press = async () => { button('scroll-save').click(); await settle(); };
  it('電腦、Android：下載一張圖，檔名有日期；圖也放在畫面上，沒下載到的可以自己存', async () => {
    device({ canShare: () => true, share: vi.fn() });
    boot({ done: 10 });
    expect(saved().hidden).toBe(true);
    button('scroll-save').click();
    await settle();
    expect(downloads).toHaveLength(1);
    expect(downloads[0].name).toMatch(/^心經抄寫-\d{4}-\d{2}-\d{2}\.png$/);
    expect(window.navigator.share).not.toHaveBeenCalled();
    expect(saved().hidden).toBe(false);
    expect(saved().querySelector('img').src).toMatch(/^blob:/);
    expect(saved().textContent).toMatch(/長按.*右鍵.*截圖/);
  });
  it('iPhone：按了就打開分享選單（裡面有「儲存影像」），不是下載；選單都開了，畫面上就不必再放一張圖', async () => {
    const share = vi.fn(async () => {});
    device({ ...IPHONE, share, canShare: ({ files }) => files.length === 1 });
    boot({ done: 10 });
    await press();
    expect(share).toHaveBeenCalledTimes(1);
    const [file] = share.mock.calls[0][0].files;
    expect([file.type, file.name]).toEqual(['image/png', expect.stringMatching(/^心經抄寫-.*\.png$/)]);
    expect(downloads).toEqual([]);
    expect(saved().hidden).toBe(true);
  });
  it('iPhone：還沒按就先講，選單跳出來要選哪一個，才會存進「照片」', () => {
    device({ ...IPHONE, share: vi.fn(), canShare: () => true });
    for (const done of [10, COPY_TOTAL]) {
      boot({ done });
      expect($('.scroll-how').hidden, done).toBe(false);
      expect($('.scroll-how').textContent, done).toMatch(/「存成圖片」.*選單.*「儲存影像」.*「照片」/);
      expect([...$('.scroll-how').querySelectorAll('span')].map((n) => n.textContent), done).toEqual(['按「存成圖片」會跳出一個選單，', '選「儲存影像」，就存進「照片」了。']); // 兩行，不會斷在字中間
      expect($('.scroll-how').previousElementSibling.contains(button('scroll-save')), done).toBe(true); // 就在按鈕下面
    }
  });
  it('不會跳出那個選單的，就不要講：電腦、Android、iPhone 上不能分享的瀏覽器；還沒有字可以存的時候也不講', () => {
    const cases = [
      [{ canShare: () => true, share: vi.fn() }, 10],
      [IPHONE, 10],
      [{ ...IPHONE, canShare: () => false, share: vi.fn() }, 10],
      [{ ...IPHONE, canShare: () => true, share: vi.fn() }, 0],
    ];
    cases.forEach(([what, done], i) => {
      device(what);
      boot({ done });
      expect($('.scroll-how').hidden, i).toBe(true);
    });
  });
  it('iPad 自稱是 Mac，也認得出來', async () => {
    const share = vi.fn(async () => {});
    device({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', touch: 5, share, canShare: () => true });
    boot({ done: 10 });
    button('scroll-save').click();
    await settle();
    expect(share).toHaveBeenCalledTimes(1);
  });
  it('在分享選單按了取消：不出錯，也不必多放一張圖（再按一次，選單就會再打開）', async () => {
    device({ ...IPHONE, canShare: () => true, share: refuse('AbortError') });
    boot({ done: 10 });
    await press();
    expect(saved().hidden).toBe(true);
    expect(downloads).toEqual([]);
  });
  it('iPhone 的選單打不開（不能分享的瀏覽器，或是不給開）：不要硬下載，那會整頁變成一張圖；把圖放在畫面上，教人按住沒有字的地方', async () => {
    for (const what of [{}, { canShare: () => false, share: vi.fn() }, { canShare: () => true, share: refuse('NotAllowedError') }]) {
      device({ ...IPHONE, ...what });
      boot({ done: 10 });
      await press();
      expect(downloads).toEqual([]);
      expect(saved().hidden).toBe(false);
      expect(saved().querySelector('img').src).toMatch(/^blob:/);
      // 長按在字上，iPhone 會變成選字，沒有儲存可以選
      expect(saved().textContent).toMatch(/按住.*空白.*選字.*儲存.*截圖/);
      expect(saved().textContent).not.toContain('右鍵');
    }
  });
  it('iPhone：圖的下面留一塊沒有字的空白，寬到手指按得到；空白是圖的一部分，按在那裡才有儲存可以選。電腦、Android 用不到，不留', () => {
    device(IPHONE);
    boot({ done: 10 });
    expect(saved().classList.contains('blank-below')).toBe(true);
    device();
    boot({ done: 10 });
    expect(saved().classList.contains('blank-below')).toBe(false);
    const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const [, padding] = /\.scroll-saved\.blank-below img \{[^}]*?padding: ([^;]+);/.exec(css) ?? [];
    expect(padding).toBeTruthy();
    expect(parseInt(padding.split(' ')[2], 10)).toBeGreaterThanOrEqual(44);
  });
  it('第一次打不開、再按一次打開了：剛剛放的那張圖收起來', async () => {
    const share = vi.fn(async () => {}).mockImplementationOnce(refuse('NotAllowedError'));
    device({ ...IPHONE, canShare: () => true, share });
    boot({ done: 10 });
    await press();
    expect(saved().hidden).toBe(false);
    await press();
    expect(share).toHaveBeenCalledTimes(2);
    expect(saved().hidden).toBe(true);
  });
  it('存的圖和畫面上的一樣，只是大很多：抄過的、還沒抄的都在', async () => {
    const big = [];
    const make = window.HTMLCanvasElement.prototype.toBlob;
    window.HTMLCanvasElement.prototype.toBlob = function toBlob(...args) { big.push(this); make.apply(this, args); };
    boot({ done: 96 });
    button('scroll-save').click();
    await settle();
    const [picture] = big;
    expect(picture.width).toBeGreaterThanOrEqual(1600);
    expect(picture.width / picture.height).toBeCloseTo(paper().width / paper().height, 2);
    expect(inkOn(picture)).toBe(96);
    expect(paleOn(picture)).toHaveLength(COPY_TOTAL - 96);
  });
  it('做不出圖的時候要講，不是按了沒反應', async () => {
    window.HTMLCanvasElement.prototype.toBlob = function toBlob(done) { done(null); };
    boot({ done: 10 });
    button('scroll-save').click();
    await settle();
    expect(downloads).toEqual([]);
    const said = [...root.querySelectorAll('.scroll .copy-msg')].filter((n) => !n.hidden).map((n) => n.textContent);
    expect(said).toEqual([expect.stringContaining('這個瀏覽器做不出圖片')]);
    expect(saved().hidden).toBe(true); // 沒有圖，就不要叫人長按
  });
});
