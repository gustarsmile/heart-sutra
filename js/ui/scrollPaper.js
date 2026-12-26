// 經卷的畫法。畫面上的和存成圖片的是同一套，只是大小不同。長度的單位是「一行的寬度」。
import { drawInk } from '../ink.js';
import { placeOf, COLUMNS, ROWS } from '../copybook.js';
import { INK, GUIDE } from './inkPad.js';

const ROW = 1.1;      // 一個字的高度
const SIDE = 0.3;     // 左右留的邊
const EDGE = 0.7;     // 上下留的邊
const ROD = 0.45;     // 上下兩根軸
export const PAPER = { width: COLUMNS + SIDE * 2, height: ROWS * ROW + (EDGE + ROD) * 2 };

const GLYPH = 0.9;               // 淡色的字多大
const CELL = GLYPH / GUIDE;      // 筆跡：寫字的格子縮到多大，照著描的字才會和淡色的字一樣大
const PEN = 0.066 * CELL;        // 縮小之後筆畫粗一點才看得清楚
const BASELINE = 801 / 1024;     // 字型的上緣（scripts/kai-font.py）
const COLORS = { top: '#f6e9c8', bottom: '#f0dfb6', rod: '#6a2a80', line: 'rgba(176, 120, 80, 0.35)', pale: '#d9c493' };

// chars 是要抄的字；copying 是抄寫的紀錄；family 是楷書字型。
// pale 為 false 時先不畫淡色的字（字型還沒下載好的時候）
export function paintScroll(g, width, { chars, copying, family, pale = true }) {
  const u = width / PAPER.width;
  const height = Math.round(PAPER.height * u);
  g.clearRect(0, 0, width, height);
  const paper = g.createLinearGradient(0, 0, 0, height);
  paper.addColorStop(0, COLORS.top);
  paper.addColorStop(1, COLORS.bottom);
  g.fillStyle = paper;
  g.fillRect(0, 0, width, height);
  g.fillStyle = COLORS.rod;
  g.fillRect(0, 0, width, ROD * u);
  g.fillRect(0, height - ROD * u, width, ROD * u);

  const top = (ROD + EDGE) * u;
  g.strokeStyle = COLORS.line;
  g.lineWidth = Math.max(1, 0.05 * u);
  for (let i = 0; i <= COLUMNS; i += 1) {
    const x = (SIDE + i) * u;
    g.beginPath();
    g.moveTo(x, top - 0.1 * u);
    g.lineTo(x, top + (ROWS * ROW + 0.1) * u);
    g.stroke();
  }

  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = `${GLYPH * u}px ${family}`;
  chars.forEach(({ ch }, i) => {
    const { col, row } = placeOf(i);
    const x = width - (SIDE + col + 0.5) * u; // 由右到左
    const y = top + (row + 0.5) * ROW * u;
    if (copying.isDone(i)) {
      drawInk(g, copying.strokes(i), { x: x - (CELL / 2) * u, y: y - (CELL / 2) * u, size: CELL * u, width: PEN * u, color: INK });
    } else if (pale) {
      g.fillStyle = COLORS.pale;
      g.fillText(ch, x, y + (BASELINE - 0.5) * GLYPH * u);
    }
  });
}
