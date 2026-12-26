// 畫面測試用的假畫布：happy-dom 沒有 canvas，這裡記下每一張畫布被畫了什麼、大小是多少。
export function fakeCanvas(win, { width = 300, left = 40, top = 200 } = {}) {
  const proto = win.HTMLCanvasElement.prototype;
  const saved = { getContext: proto.getContext, getBoundingClientRect: proto.getBoundingClientRect, toBlob: proto.toBlob };
  const contexts = new WeakMap();
  proto.getContext = function getContext() {
    if (!contexts.has(this)) contexts.set(this, recorder());
    return contexts.get(this).g;
  };
  proto.getBoundingClientRect = function getBoundingClientRect() {
    const height = this.classList.contains('scroll-paper') ? width * 1.2 : width;
    return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top };
  };
  proto.toBlob = function toBlob(done, type) { done(new win.Blob(['圖'], { type })); };
  return {
    // 從上一次整張清掉（clearRect）之後畫的東西，也就是現在看得到的
    shown(canvas) {
      const { calls } = contexts.get(canvas) ?? { calls: [] };
      const from = calls.map(([name]) => name).lastIndexOf('clearRect');
      return calls.slice(from + 1);
    },
    restore() { Object.assign(proto, saved); },
  };
}

// 記下呼叫過的方法和設過的屬性。fillText 連同當時的顏色、字型一起記
function recorder() {
  const calls = [];
  const state = {};
  const g = new Proxy(state, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
      return (...args) => { calls.push(k === 'fillText' ? [k, ...args, t.fillStyle, t.font] : [k, ...args]); };
    },
    set: (t, k, v) => { t[k] = v; return true; },
  });
  return { g, calls };
}

// 用手指（或滑鼠、觸控筆）在畫布上寫一筆。points 是佔格子的比例（0–1）
export function writeStroke(canvas, points, { id = 1, type = 'touch', button = 0, end = 'pointerup' } = {}) {
  const win = canvas.ownerDocument.defaultView;
  const box = canvas.getBoundingClientRect();
  const fire = (name, [x, y]) => canvas.dispatchEvent(new win.PointerEvent(name, {
    bubbles: true, cancelable: true, pointerId: id, pointerType: type, button, clientX: box.left + x * box.width, clientY: box.top + y * box.height,
  }));
  fire('pointerdown', points[0]);
  for (const p of points.slice(1)) fire('pointermove', p);
  if (end) fire(end, points.at(-1));
}
