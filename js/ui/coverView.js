import { el, button, append, artFigure, cnNumber } from './dom.js';
import { outLink } from './sources.js';
import { BOOK_TITLE, BOOK_URL, TOTAL_LAMPS, SOURCE, COVER_ALT } from '../config.js';
import { parseRoute, toHash } from '../router.js';

// 「繼續閱讀」按鈕上的文字：第四段 諸法空相／比喻配對／全文讀誦
function lastLabel(ctx, route) {
  const r = parseRoute(toHash(route), ctx.book.chapters.length);
  if (r.name === 'ch') return `第${cnNumber(r.no)}段 ${ctx.routeTitle(route)}`;
  return ctx.routeTitle(route);
}

export function renderCover(root, ctx) {
  const { store, go } = ctx;
  const page = el('section', 'page cover');
  page.appendChild(artFigure('cover.webp', COVER_ALT, 'cover-art'));

  const body = el('div', 'cover-body');
  append(
    body,
    el('p', 'cover-kicker', '互動電子書'),
    el('h1', null, BOOK_TITLE),
    el('p', 'cover-by', SOURCE.byline),
    el('p', 'cover-intro', `「心無罣礙，無罣礙故，無有恐怖。」全文只有 ${SOURCE.chars} 個字，這裡有注音、拼音、白話、註解和朗讀，每一條註解都找得到出處，還有 ${TOTAL_LAMPS} 朵等你點開的蓮花。`),
  );

  const actions = el('div', 'cover-actions');
  const last = ctx.resume();
  if (last != null) {
    actions.appendChild(button(`繼續閱讀：${lastLabel(ctx, last)}`, 'btn primary', () => go(last), 'continue'));
    actions.appendChild(button('從頭開始', 'btn', () => go('ch/1'), 'start'));
  } else {
    actions.appendChild(button('開始閱讀', 'btn primary', () => go('ch/1'), 'start'));
  }
  // 只想唸經、抄經的人，從這裡直接過去，不必翻十幾頁
  actions.appendChild(button('全文讀誦', 'btn', () => go('read'), 'read'));
  actions.appendChild(button('全文抄寫', 'btn', () => go('copy'), 'copy'));
  body.appendChild(actions);

  const lit = store.totalLit();
  if (lit > 0) body.appendChild(el('p', 'cover-progress', `蓮花 ${lit}／${TOTAL_LAMPS}`));

  // 嵌在文章裡讀：畫面小，而且 iPhone 的 Safari 關掉之後，嵌入頁面裡存的進度就沒了
  if (ctx.embedded) {
    const note = el('p', 'embed-note', '你正在文章裡閱讀。');
    append(note, outLink('在新分頁開啟整本書', BOOK_URL), document.createTextNode('，畫面比較大，進度也保存得比較久。'));
    body.appendChild(note);
  }

  const links = el('nav', 'cover-links');
  links.setAttribute('aria-label', '其他頁面');
  append(
    links,
    button('目錄', 'link', () => go('toc')),
    button('每日照見', 'link', () => go('daily')),
    button('關於本書', 'link', () => go('about')),
  );
  body.appendChild(links);
  body.appendChild(el('p', 'cover-note', '白話和註解僅供參考，經義請以經文和古註為準。')); // 完整的說明在「關於本書」最前面

  page.appendChild(body);
  root.appendChild(page);
}
