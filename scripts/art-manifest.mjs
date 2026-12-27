// 全書插圖清單：封面、11 頁各一張、十二因緣的表 12 張、「到彼岸」的河與靠岸後的合照（共 26 張），另有一艘去背的大船。
// 新增插圖時，這裡、art-prompts.mjs、chapters.json 的 art 三處要一致。
export const ART_MANIFEST = [
  'cover.webp',
  'c01-torch.webp',
  'c02-water-moon.webp',
  'c03-ice-water.webp',
  'c04-moon.webp',
  'c05-empty-village.webp',
  'c06-fire-wheel.webp',
  'c07-medicine.webp',
  'c08-xuanzang.webp',
  'c09-gate.webp',
  'c10-dark-room.webp',
  'c11-ferry.webp',
  'n01-rakshasa.webp',
  'n02-potters-wheel.webp',
  'n03-monkey.webp',
  'n04-boat-riders.webp',
  'n05-six-roots.webp',
  'n06-touch.webp',
  'n07-joy-sorrow.webp',
  'n08-embrace.webp',
  'n09-draw-water.webp',
  'n10-brahma.webp',
  'n11-birth.webp',
  'n12-old-age.webp',
  'land-river.webp',
  'arrive.webp',
];

// 去背的大船（原圖是純綠色背景，optimize-art.mjs 把綠色去掉）
export const BOAT = 'boat.webp';

// 「比喻配對」用的小圖：從哪一張裁、裁哪一塊（原圖 1536×1024 的像素座標，正方形）
export const THUMBS = [
  { file: 't-moon.webp', from: 'c02-water-moon', x: 450, y: 634, size: 390 },
  { file: 't-ice.webp', from: 'c03-ice-water', x: 330, y: 230, size: 620 },
  { file: 't-village.webp', from: 'c05-empty-village', x: 30, y: 240, size: 560 },
  { file: 't-fire.webp', from: 'c06-fire-wheel', x: 420, y: 20, size: 860 },
  { file: 't-medicine.webp', from: 'c07-medicine', x: 20, y: 470, size: 540 },
  { file: 't-gate.webp', from: 'c09-gate', x: 440, y: 300, size: 560 },
  { file: 't-lamp.webp', from: 'c10-dark-room', x: 500, y: 200, size: 480 },
  { file: 't-boat.webp', from: 'c11-ferry', x: 395, y: 430, size: 580 },
];
