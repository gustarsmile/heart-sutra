// art-src/ 的原圖（不進 repo）→ assets/art/ 的 webp：
//   1. ART_MANIFEST：橫圖縮成 1024 寬，直的河和十二因緣的方圖縮成 800 寬
//   2. 大船：原圖是純綠色背景，把綠色去掉變成透明
//   3. THUMBS：從各頁的插圖裁出「比喻配對」用的小圖
//   4. 社群分享預覽圖 assets/og.png（1200×630，從封面裁）
// 用法：node scripts/optimize-art.mjs          全部重做
//       node scripts/optimize-art.mjs thumbs   只做指定的部分（art、boat、thumbs、og）
import sharp from 'sharp';
import { existsSync, mkdirSync } from 'node:fs';
import { ART_MANIFEST, BOAT, THUMBS } from './art-manifest.mjs';

const SRC = 'art-src';
const OUT = 'assets/art';
const only = process.argv.slice(2);
const wants = (step) => only.length === 0 || only.includes(step);
mkdirSync(OUT, { recursive: true });

if (wants('art')) {
  for (const file of ART_MANIFEST) {
    const src = `${SRC}/${file.replace(/\.webp$/, '.png')}`;
    if (!existsSync(src)) { console.warn(`缺原圖：${src}`); continue; }
    const { width, height } = await sharp(src).metadata();
    await sharp(src).resize({ width: width > height ? 1024 : 800 }).webp({ quality: 66 }).toFile(`${OUT}/${file}`);
    console.log(file);
  }
}

if (wants('boat')) {
  // 綠色比紅、藍多出多少，就有多「綠」：超過 HI 當背景（全透明），LO 以下是船（不透明），中間是邊緣。
  // 邊緣混到的綠光（描邊外圈的綠暈）一併壓掉：綠色最多和紅、藍裡比較亮的那個一樣亮
  const LO = 24;
  const HI = 90;
  const { data, info } = await sharp(`${SRC}/boat.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const top = Math.max(data[i], data[i + 2]);
    const over = data[i + 1] - top;
    if (over <= 0) continue;
    data[i + 1] = top;
    data[i + 3] = Math.round(255 * (1 - Math.min(1, Math.max(0, (over - LO) / (HI - LO)))));
  }
  const cut = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  // 裁掉四周的空白，再留一圈透明的邊（畫面上旋轉、搖晃時邊緣才不會被切到）
  const trimmed = await sharp(cut).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 8 }).png().toBuffer();
  await sharp(trimmed)
    .resize({ width: 460 })
    .extend({ top: 10, bottom: 10, left: 10, right: 10, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 82, alphaQuality: 90 })
    .toFile(`${OUT}/${BOAT}`);
  console.log(BOAT);
}

if (wants('thumbs')) {
  for (const t of THUMBS) {
    await sharp(`${SRC}/${t.from}.png`)
      .extract({ left: t.x, top: t.y, width: t.size, height: t.size })
      .resize({ width: 192, height: 192 })
      .webp({ quality: 74 })
      .toFile(`${OUT}/${t.file}`);
    console.log(t.file);
  }
}

if (wants('og')) {
  // palette PNG：LINE／FB 爬蟲對過重的預覽圖會直接跳過，限制調色盤把體積壓下來
  const wide = await sharp(`${SRC}/cover.png`).resize({ width: 1200 }).toBuffer();
  await sharp(wide)
    .extract({ left: 0, top: 60, width: 1200, height: 630 })
    .png({ palette: true, colours: 128, compressionLevel: 9, effort: 10 })
    .toFile('assets/og.png');
  console.log('assets/og.png');
}
