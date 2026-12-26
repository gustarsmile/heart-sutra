// 抄寫用的字帖：整部經 268 個字（經題 8＋正文 260）照順序排好，還有每個字在經卷上的位置。這裡的函式都不碰 DOM。
import { CLAUSES } from './book.js';

const HAN = /\p{Script=Han}/u;
const STOPS = /[，；。！？：]+$/;

// lines：一小段一行，後面的標點拿掉、中間的頓號留著（「受、想、行、識」）
// chars：要抄的每一個字 { ch, line, at }——在第幾行、那一行的第幾個。標點不抄
export function copybook(chapters) {
  const lines = [];
  const chars = [];
  for (const { raw } of chapters.flatMap((ch) => ch.items)) {
    for (const piece of raw.match(CLAUSES)) {
      const text = piece.replace(STOPS, '');
      [...text].forEach((ch, at) => { if (HAN.test(ch)) chars.push({ ch, line: lines.length, at }); });
      lines.push(text);
    }
  }
  return { lines, chars };
}

// 經卷：直排、由右到左。經題自己一行，正文一行 17 個字，一共 17 行。
// （一行 17 字是排起來剛好方方正正，不是在說古代的寫經都這樣寫）
const TITLE = 8;
export const ROWS = 17;
export const COLUMNS = 17;
// 第 i 個字在第幾行（col，從右邊數，0 起）、第幾個（row）
export const placeOf = (i) => (i < TITLE
  ? { col: 0, row: i }
  : { col: 1 + Math.floor((i - TITLE) / ROWS), row: (i - TITLE) % ROWS });
