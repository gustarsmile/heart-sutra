import { el, button, append, cnNumber } from './dom.js';
import { stopCount } from '../book.js';
import { COPY_TOTAL } from '../config.js';

function row(kind, no, title, sub, onClick, mark) {
  return append(
    button(null, `toc-row ${kind}`, onClick),
    el('span', 'toc-no', no),
    append(el('span', 'toc-text'), el('span', 'toc-title', title), el('span', 'toc-sub', sub)),
    mark ? el('span', `toc-mark${mark.done ? ' done' : ''}`, mark.text) : null,
  );
}

export function renderToc(root, ctx) {
  const { book, store, copying, go } = ctx;
  const { chapters } = book;
  const list = el('div', 'toc-list');
  const section = (title) => list.appendChild(el('h2', 'toc-section', title));
  const extra = (route, sub, mark) => list.appendChild(row('toc-extra', '◇', ctx.routeTitle(route), sub, () => go(route), mark));

  section('經文');
  for (const ch of chapters) {
    const mark = { text: `${store.litCount(ch.id)}／${ch.items.length}`, done: store.isChapterComplete(ch) };
    list.appendChild(row('toc-chapter', cnNumber(ch.no), ch.title, ch.subtitle, () => go(`ch/${ch.no}`), mark));
  }

  section('練習');
  extra('match', '哪一張圖，在比喻哪一句', store.isMatchDone() ? { text: '完成', done: true } : null);
  extra('read', '整部經從頭到尾跟著唸，有注音、拼音和朗讀');
  const copied = copying.count();
  extra('copy', '照著淡淡的楷書，一個字一個字寫', copied ? { text: `${copied}／${COPY_TOTAL}`, done: copied === COPY_TOTAL } : null);
  extra('land', `小船走了 ${store.stopsDone(chapters)}／${stopCount(chapters)} 步`);
  extra('daily', '讀誦、照見、同行，每天三件小事');

  section('其他');
  extra('about', '底本、註解的依據與授權');

  root.appendChild(append(el('section', 'page toc'), el('h1', null, '目錄'), list));
}
