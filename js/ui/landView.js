// 到彼岸：一條大河，讀完一頁小船就往對岸前進一步。
// 十二步＝十一頁各一步，加上「比喻配對」；河上的十二朵蓮花就是那十二頁，點了可以過去。
import { el, button, append, artFigure } from './dom.js';
import { annotated, sourceToggle } from './sources.js';
import { pager } from './pager.js';
import { prevRoute } from '../book.js';
import { PARTS, TOTAL_LAMPS, RIVER_ART, RIVER_ALT, BOAT_ART, ARRIVE_ART, ARRIVE_ALT } from '../config.js';

export function landStops({ book, store }) {
  return [
    ...book.chapters.map((ch) => ({ name: PARTS[ch.no - 1], route: `ch/${ch.no}`, done: store.isChapterComplete(ch) })),
    { name: '比喻配對', route: 'match', done: store.isMatchDone() },
  ];
}

// 位置都是佔河的地圖高度的百分比（0 是最上面）：對岸在上，出發的碼頭在下
const PIER = 85;
const SHORE = 17;
const boatTop = (step, steps) => PIER - ((PIER - SHORE) * step) / steps;
const STOP_LOW = 79;
const STOP_HIGH = 15;
const stopTop = (i, steps) => STOP_LOW - ((STOP_LOW - STOP_HIGH) * i) / (steps - 1);

// 小船從上次看到的地方划到現在的位置（這次打開書之後第一次看，就從碼頭划過去）
function boat(ctx, step, steps) {
  const img = el('img', 'river-boat');
  img.src = `assets/art/${BOAT_ART}`;
  img.alt = '';
  const from = boatTop(ctx.boatStep ?? 0, steps);
  ctx.boatStep = step;
  img.setAttribute('style', `--from: ${from.toFixed(1)}%; --to: ${boatTop(step, steps).toFixed(1)}%`);
  img.addEventListener('error', () => { img.hidden = true; });
  return img;
}

function river(ctx, stops, step) {
  const box = append(el('div', 'river'), artFigure(RIVER_ART, RIVER_ALT, 'river-art', { zoom: false }));
  const list = el('ol', 'river-stops');
  stops.forEach((stop, i) => {
    // 蓮花左右兩岸輪流開，中間留給小船
    const b = button(null, `stop ${i % 2 ? 'right' : 'left'}${stop.done ? ' open' : ''}`, () => ctx.go(stop.route));
    b.setAttribute('aria-label', `${stop.name}：${stop.done ? '已經走過，回到這一頁' : '還沒走到，前往這一頁'}`);
    b.setAttribute('style', `top: ${stopTop(i, stops.length).toFixed(1)}%`);
    append(b, el('span', 'stop-flower'), el('span', 'stop-name', stop.name));
    list.appendChild(append(el('li'), b));
  });
  return append(box, boat(ctx, step, stops.length), list);
}

export function renderLand(root, ctx) {
  const { book, store, go } = ctx;
  const { land } = book;
  const stops = landStops(ctx);
  const step = stops.filter((s) => s.done).length;
  // 讀到一半過來看進度的人（按頂列的蓮花數、從目錄），最上面就有回去的按鈕。照順序、從前一頁翻過來的不用
  const back = ctx.resume();
  const midway = back != null && back !== prevRoute(book.chapters, 'land');
  const page = append(
    el('section', 'page land'),
    midway ? button(`‹ 回到「${ctx.routeTitle(back)}」`, 'btn primary land-back', () => go(back), 'back') : null,
    el('p', 'ch-kicker', '你的進度'),
    el('h1', null, '到彼岸'),
  );

  if (step === stops.length) {
    page.appendChild(append(
      el('div', 'land-complete'),
      artFigure(ARRIVE_ART, ARRIVE_ALT),
      annotated(land.done.text),
      sourceToggle(land.done.src, book),
      el('p', 'land-ours', land.ours),
    ));
  }

  append(
    page,
    el('p', 'lead', land.lead),
    river(ctx, stops, step),
    el('p', 'land-count', `小船走了 ${step}／${stops.length} 步　蓮花 ${store.totalLit()}／${TOTAL_LAMPS}`),
    append(el('section', 'land-story'), el('h2', null, '渡河的比喻'), annotated(land.story.text), sourceToggle(land.story.src, book)),
    append(el('div', 'land-actions'), button('每日照見', 'btn primary', () => go('daily')), button('目錄', 'btn', () => go('toc'))),
    pager(ctx, 'land'),
  );
  root.appendChild(page);
}
