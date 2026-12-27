// @vitest-environment happy-dom
// 點圖放大在整本書裡的行為。
// （大圖疊層本身的行為在 lightbox.test.js，歷程管理在 layer.test.js。）
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { loadBookFromDisk, memoryStorage } from './helpers/loadBook.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { resetLayers } from '../js/ui/layer.js';
import { ARRIVE_ART, ARRIVE_ALT } from '../js/config.js';

const book = loadBookFromDisk();
const flush = () => new Promise((r) => setTimeout(r, 0));

let root; let store; let app;
function boot() {
  app?.destroy();
  window.location.hash = '';
  document.body.textContent = '';
  root = document.createElement('div');
  document.body.appendChild(root);
  store = createStore(memoryStorage());
  app = createApp({
    root, book, store,
    daily: createDaily(memoryStorage(), () => new Date(2026, 11, 25, 12)),
    speech: createSpeech({ synth: undefined, Utterance: undefined }),
    win: window,
  });
  app.render();
}
const $ = (sel) => root.querySelector(sel);
const $$ = (sel) => [...root.querySelectorAll(sel)];
const lb = () => document.querySelector('#lightbox');
const isOpen = () => !!lb()?.classList.contains('open');
const key = (k) => document.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true }));
const finishChapters = () => {
  for (const ch of book.chapters) ch.items.forEach((_, i) => store.lightLamp(ch.id, i));
};

beforeEach(() => {
  resetLayers();
  vi.spyOn(window.history, 'back').mockImplementation(() => {
    setTimeout(() => window.dispatchEvent(new window.PopStateEvent('popstate', { state: null })), 0);
  });
  boot();
});
afterEach(async () => {
  if (isOpen()) lb().click(); // 走真正的關閉路徑，lightbox.js 才會把自己的狀態歸零
  app.destroy();
  resetLayers();
  await flush();
  vi.restoreAllMocks();
});

describe('點圖放大', () => {
  it('封面的圖可以放大', () => {
    $('.cover-art .zoom-btn').click();
    expect(isOpen()).toBe(true);
    expect(lb().querySelector('.lightbox-img').src).toMatch(/\/assets\/art\/cover\.webp$/);
  });

  it('十一頁的插圖都可以放大，大圖就是那一頁的圖', () => {
    expect(book.chapters).toHaveLength(11);
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      $('.chapter .ch-side .zoom-btn').click();
      expect(isOpen(), ch.id).toBe(true);
      expect(lb().querySelector('.lightbox-img').src.endsWith(`/assets/art/${ch.art}`), ch.id).toBe(true);
      expect(lb().querySelector('.lightbox-img').alt, ch.id).toBe(ch.alt);
      lb().click();
      expect(isOpen(), ch.id).toBe(false);
    }
    expect(store.totalLit()).toBe(0); // 點圖放大不會順便點開蓮花
  });

  it('十二因緣的十二張圖也都可以放大，大圖就是那一張', () => {
    app.go('ch/6');
    const { rows } = book.chapters[5].table;
    const btns = $$('.chain-row .zoom-btn');
    expect(btns).toHaveLength(12);
    btns.forEach((btn, i) => {
      btn.click();
      expect(isOpen(), rows[i].name).toBe(true);
      expect(lb().querySelector('.lightbox-img').src.endsWith(`/assets/art/${rows[i].art}`), rows[i].name).toBe(true);
      expect(lb().querySelector('.lightbox-img').alt, rows[i].name).toBe(rows[i].alt);
      lb().click();
      expect(isOpen(), rows[i].name).toBe(false);
    });
  });

  it('大圖開著的時候，左右鍵不翻頁；關掉之後才恢復', () => {
    app.go('ch/3');
    $('.chapter .zoom-btn').click();
    key('ArrowRight'); key('ArrowLeft');
    expect(window.location.hash).toBe('#/ch/3');
    expect($('.chapter h1').textContent).toBe('色即是空');
    key('Escape');
    expect(isOpen()).toBe(false);
    expect(window.location.hash).toBe('#/ch/3'); // Esc 只關大圖，不離開這一頁
    key('ArrowRight');
    expect(window.location.hash).toBe('#/ch/4');
  });

  it('開關大圖不會動到網址（翻頁用的 hash 不變）', async () => {
    app.go('ch/5');
    $('.chapter .zoom-btn').click();
    expect(window.location.hash).toBe('#/ch/5');
    lb().click();
    await flush(); await flush();
    expect(window.location.hash).toBe('#/ch/5');
    expect($('.chapter h1').textContent).toBe('空中無色');
  });

  it('到彼岸：河的地圖不能放大（上面有蓮花要點），大船也不能', () => {
    app.go('land');
    expect($$('.river .zoom-btn')).toHaveLength(0);
    expect($$('.stop')).toHaveLength(12);
  });

  it('到彼岸：全部走完之後，大家上岸的那張圖可以放大', () => {
    finishChapters();
    app.go('land');
    expect($$('.land .zoom-btn')).toHaveLength(0); // 還差比喻配對
    store.setMatchDone();
    app.go('land');
    $('.land-complete .zoom-btn').click();
    expect(isOpen()).toBe(true);
    expect(lb().querySelector('.lightbox-img').src.endsWith(`/assets/art/${ARRIVE_ART}`)).toBe(true);
    expect(lb().querySelector('.lightbox-img').alt).toBe(ARRIVE_ALT);
  });

  it('比喻配對的小圖不能放大（點它就是在配對）', () => {
    app.go('match');
    expect($$('.match .zoom-btn')).toHaveLength(0);
    $$('.match-right button')[0].querySelector('img').click();
    expect(isOpen()).toBe(false);
  });
});

describe('app.destroy()', () => {
  it('拆掉之後，鍵盤和 hashchange 都不再讓它翻頁', () => {
    app.go('ch/3');
    app.destroy();
    key('ArrowRight');
    expect(window.location.hash).toBe('#/ch/3');
    window.location.hash = '#/ch/9';
    window.dispatchEvent(new Event('hashchange'));
    expect($('.chapter h1').textContent).toBe('色即是空'); // 畫面沒有跟著換
  });
});
