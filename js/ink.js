// 筆跡：一個字是幾筆，一筆是一串點 [x, y]，座標是佔格子的比例（0–1）。
// 格子裡、經卷上、存成圖片，畫的都是同一份，只是大小不同。
const LEVELS = 511;         // 座標分成 512 格來存：格子 318px 寬時，差不到 1px
const TOLERANCES = [0.0025, 0.005, 0.01, 0.02]; // 減少點數時，線最多偏離這麼多；一般用第一個，塗得太滿才往後面試
export const MAX_PACKED = 6000; // 一個字最多存這麼長（一般寫一個字是幾百）

// 減少點數：留下頭尾和轉彎的地方，直的部分中間的點不用存（Douglas–Peucker，用堆疊不用遞迴，很長的一筆也不會爆掉）
export function simplify(points, tolerance) {
  const keep = new Set([0, points.length - 1]);
  const spans = [[0, points.length - 1]];
  while (spans.length) {
    const [a, b] = spans.pop();
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax;
    const dy = points[b][1] - ay;
    const len = dx * dx + dy * dy;
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i += 1) {
      const px = points[i][0] - ax;
      const py = points[i][1] - ay;
      const t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > far) { far = d; at = i; }
    }
    if (far > tolerance) { keep.add(at); spans.push([a, at], [at, b]); }
  }
  const less = [...keep].sort((x, y) => x - y).map((i) => points[i]);
  const still = less.length === 2 && less[0][0] === less[1][0] && less[0][1] === less[1][1];
  return still ? [less[0]] : less;
}

// 存成文字：一個點三個字母（x、y 各 9 個位元，合起來剛好 18 個位元），筆和筆之間用「.」隔開
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const PACKED = /^(?:[\w-]{3})+(?:\.(?:[\w-]{3})+)*$/;
const level = (v) => Math.round(Math.max(0, Math.min(1, v)) * LEVELS);

function packStroke(points) {
  let out = '';
  for (const [x, y] of points) {
    const n = level(x) * (LEVELS + 1) + level(y);
    const three = ALPHABET[n >> 12] + ALPHABET[(n >> 6) & 63] + ALPHABET[n & 63];
    if (out.slice(-3) !== three) out += three; // 存起來是同一格的，不用存兩次
  }
  return out;
}

// 塗得太滿就多簡化一點，還是太長，只存前面放得下的那幾筆（那時候整格早就塗黑了）
export function pack(strokes) {
  const drawn = strokes.filter((s) => s.length);
  let text = '';
  for (const tolerance of TOLERANCES) {
    text = drawn.map((s) => packStroke(simplify(s, tolerance))).join('.');
    if (text.length <= MAX_PACKED) return text;
  }
  const end = text.lastIndexOf('.', MAX_PACKED);
  return end < 0 ? text.slice(0, MAX_PACKED) : text.slice(0, end);
}

export const isPacked = (text) => typeof text === 'string' && text.length <= MAX_PACKED && PACKED.test(text);

export function unpack(text) {
  if (!isPacked(text)) return [];
  return text.split('.').map((stroke) => stroke.match(/.{3}/g).map((three) => {
    const n = [...three].reduce((sum, c) => sum * 64 + ALPHABET.indexOf(c), 0);
    return [Math.floor(n / (LEVELS + 1)) / LEVELS, (n % (LEVELS + 1)) / LEVELS];
  }));
}

// 畫在 canvas 上：x、y 是格子的左上角，size 是格子多大，width 是筆畫多粗
export function drawInk(g, strokes, { x, y, size, width, color }) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = width;
  g.strokeStyle = color;
  g.fillStyle = color;
  for (const points of strokes) {
    g.beginPath();
    if (points.length === 1) {
      g.arc(x + points[0][0] * size, y + points[0][1] * size, width / 2, 0, Math.PI * 2); // 只點一下
      g.fill();
      continue;
    }
    points.forEach(([px, py], i) => (i ? g.lineTo(x + px * size, y + py * size) : g.moveTo(x + px * size, y + py * size)));
    g.stroke();
  }
}
