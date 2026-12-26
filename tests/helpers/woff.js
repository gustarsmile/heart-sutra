// 讀 .woff 字型檔：裡面有哪些字、字框的上下緣。只看得懂這本書自己產生的那種檔（scripts/kai-font.py）。
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

export function readWoff(path) {
  const file = readFileSync(path);
  if (file.toString('latin1', 0, 4) !== 'wOFF') throw new Error(`${path} 不是 woff`);
  const table = (name) => {
    for (let i = 0; i < file.readUInt16BE(12); i += 1) {
      const at = 44 + i * 20;
      if (file.toString('latin1', at, at + 4) !== name) continue;
      const [offset, packed, size] = [4, 8, 12].map((d) => file.readUInt32BE(at + d));
      const data = file.subarray(offset, offset + packed);
      return packed < size ? inflateSync(data) : data;
    }
    throw new Error(`字型裡沒有 ${name} 這張表`);
  };

  // cmap 的格式 4：一段一段的字碼
  const cmap = table('cmap');
  const chars = new Set();
  for (let i = 0; i < cmap.readUInt16BE(2); i += 1) {
    const sub = cmap.readUInt32BE(4 + i * 8 + 4);
    if (cmap.readUInt16BE(sub) !== 4) continue;
    const segments = cmap.readUInt16BE(sub + 6) / 2;
    const ends = sub + 14;
    const starts = ends + segments * 2 + 2;
    for (let s = 0; s < segments; s += 1) {
      for (let c = cmap.readUInt16BE(starts + s * 2); c <= cmap.readUInt16BE(ends + s * 2) && c < 0xffff; c += 1) chars.add(String.fromCharCode(c));
    }
  }
  const hhea = table('hhea');
  return { chars, em: table('head').readUInt16BE(18), ascent: hhea.readInt16BE(4), descent: hhea.readInt16BE(6), names: table('name').toString('latin1').replaceAll('\0', '') };
}
