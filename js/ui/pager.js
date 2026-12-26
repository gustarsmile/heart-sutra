// 頁尾的「上一頁／下一頁」（經文頁、比喻配對、全文讀誦、到彼岸共用）
import { el, button, append } from './dom.js';

export function pager(ctx, route) {
  const nav = el('nav', 'pager');
  nav.setAttribute('aria-label', '翻頁');
  const prev = ctx.prev(route);
  const next = ctx.next(route);
  return append(
    nav,
    prev == null ? null : button(`‹ ${ctx.routeTitle(prev)}`, 'btn pager-prev', () => ctx.go(prev), 'prev'),
    next == null ? null : button(`${ctx.routeTitle(next)} ›`, 'btn primary pager-next', () => ctx.go(next), 'next'),
  );
}
