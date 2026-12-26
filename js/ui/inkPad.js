// 寫字的格子：手指、滑鼠、觸控筆都用 Pointer Events。只管「一筆一筆寫」，字是哪一個、存在哪裡都不管。
import { el } from './dom.js';
import { drawInk } from '../ink.js';

export const INK = '#2a1a3c';
export const GUIDE = 0.82; // 底下淡淡的字多大：佔格子的比例
const PEN = 0.044;   // 筆畫的粗細：佔格子的比例
const MAX_RATIO = 3; // 畫布的像素倍數，再高看不出差別

// onStroke(strokes)：寫完一筆就呼叫一次，給的是格子裡目前所有的筆畫
export function inkPad({ onStroke }) {
  const canvas = el('canvas', 'copy-ink');
  canvas.setAttribute('role', 'img');
  const g = canvas.getContext('2d');
  let strokes = [];
  let live = null; // 正在寫的這一筆：{ id, type, points }

  const pen = (points) => drawInk(g, [points], { x: 0, y: 0, size: canvas.width, width: canvas.width * PEN, color: INK });

  // 整格重畫。畫布的大小跟著格子走（手機轉向、視窗改大小）
  function paint() {
    const box = canvas.getBoundingClientRect();
    if (!g || !box.width) return;
    const size = Math.round(box.width * Math.min(MAX_RATIO, globalThis.devicePixelRatio || 1));
    if (canvas.width !== size) canvas.width = size;
    if (canvas.height !== size) canvas.height = size;
    g.clearRect(0, 0, size, size);
    for (const s of strokes) pen(s);
    if (live) pen(live.points);
  }

  // 位置換成佔格子的比例；寫到外面去的貼著邊
  function pointOf(e) {
    const box = canvas.getBoundingClientRect();
    const part = (v) => Math.max(0, Math.min(1, v || 0));
    return [part((e.clientX - box.left) / box.width), part((e.clientY - box.top) / box.height)];
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return; // 滑鼠的右鍵、中鍵
    // 一次一筆：另一根手指不算。但是觸控筆來了，剛才先碰到的就是靠在螢幕上的手掌，那一筆丟掉
    if (live && !(e.pointerType === 'pen' && live.type !== 'pen')) return;
    e.preventDefault();
    live = { id: e.pointerId, type: e.pointerType, points: [pointOf(e)] };
    try { canvas.setPointerCapture?.(e.pointerId); } catch { /* 抓不住也沒關係，只是滑出格子就收筆 */ }
    paint();
  });
  function extend(more) {
    const last = live.points.at(-1);
    live.points.push(...more);
    if (g) pen([last, ...more]);
  }
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== live?.id) return;
    // 螢幕兩次更新之間，手指可能已經走過好幾個點，一起拿來線才圓順
    const events = e.getCoalescedEvents?.() ?? [];
    extend((events.length ? events : [e]).map(pointOf));
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== live?.id) return;
    extend([pointOf(e)]);
    strokes = [...strokes, live.points];
    live = null;
    onStroke(strokes);
  });
  // 系統中途收走（來電、被判定是手掌）：那一筆沒寫完，不算
  canvas.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== live?.id) return;
    live = null;
    paint();
  });
  // iPhone：手指按在格子裡時，不要捲動頁面、不要選到旁邊的字、不要點兩下放大
  canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });

  if (typeof ResizeObserver === 'function') new ResizeObserver(paint).observe(canvas);

  return {
    node: canvas,
    isDrawing: () => live !== null,
    hasInk: () => strokes.length > 0,
    // 換一個字：next 是那個字已經寫過的筆畫
    show(next) {
      strokes = next;
      live = null;
      paint();
    },
  };
}
