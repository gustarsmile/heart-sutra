// @vitest-environment happy-dom
// 真的從 js/main.js 打開整本書，把每一種會記錄的事都做一次，看有沒有存進瀏覽器。
// 少接一種（main.js 忘了傳），畫面看起來一切正常，讀者寫的東西卻一關掉就不見了。
import { it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fakeCanvas, writeStroke } from './helpers/canvas.js';
import { SAVE_KEY, DAILY_KEY, READS_KEY, PREFS_KEY, COPY_KEY } from '../js/config.js';

let canvas;
afterEach(() => { canvas?.restore(); vi.unstubAllGlobals(); });

it('蓮花、標音、讀誦、每日照見、抄寫，做過的都存進瀏覽器', async () => {
  vi.stubGlobal('fetch', async (path) => ({ ok: true, json: async () => JSON.parse(readFileSync(path, 'utf8')) }));
  canvas = fakeCanvas(window);
  document.body.innerHTML = '<main id="app"></main>';
  window.location.hash = '#/ch/1';
  await import('../js/main.js');
  const $ = (sel) => document.querySelector(sel);
  await vi.waitFor(() => expect($('.chapter')).toBeTruthy());

  $('.lamp').click();
  $('[data-action="marks-zhuyin"]').click();
  const visit = (route) => { window.location.hash = `#/${route}`; window.dispatchEvent(new window.Event('hashchange')); };
  visit('read');
  $('[data-action="read-done"]').click();
  visit('copy');
  writeStroke($('.copy-ink'), [[0.2, 0.5], [0.8, 0.5]]);

  const saved = Object.fromEntries([SAVE_KEY, PREFS_KEY, READS_KEY, DAILY_KEY, COPY_KEY].map((k) => [k, JSON.parse(localStorage.getItem(k))]));
  expect(saved).toEqual({
    [SAVE_KEY]: expect.objectContaining({ lamps: { ch01: [0] }, last: 'copy' }),
    [PREFS_KEY]: expect.objectContaining({ marks: 'zhuyin' }),
    [READS_KEY]: expect.objectContaining({ total: 1 }),
    [DAILY_KEY]: expect.anything(),
    [COPY_KEY]: expect.objectContaining({ ink: { 0: expect.any(String) } }),
  });
});
