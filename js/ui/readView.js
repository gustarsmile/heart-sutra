// 全文讀誦：整部經從經題到咒語，一小句一行，跟著唸。標音預設是注音，白話可以對照。
import { el, button, append } from './dom.js';
import { rawWithTerms } from './gloss.js';
import { speakButton, marksToggle } from './sutraTools.js';
import { pager } from './pager.js';
import { SOURCE } from '../config.js';

const READ_DAILY = 0; // 「每日照見」的第一項就是讀誦（js/data/daily.json）

export function renderRead(root, ctx) {
  const { book, reads, daily, prefs, go } = ctx;
  const text = el('div', 'read-text');
  const lines = [];  // { raw, node, setReadings }，給朗讀和標音用
  const plains = [];

  for (const ch of book.chapters) {
    const part = el('div', 'read-part');
    for (const item of ch.items) {
      const { node, setReadings } = rawWithTerms(item.raw, [], book); // 這一頁專心唸，難詞不做成可以點的
      const plain = el('p', 'plain read-plain', item.plain);
      const line = append(el('div', 'read-line'), append(el('p', 'raw-line'), node), plain);
      lines.push({ raw: item.raw, node: line, setReadings });
      plains.push(plain);
      part.appendChild(line);
    }
    if (ch.no === 1) {
      part.classList.add('read-title');
      part.appendChild(el('p', 'read-by', SOURCE.byline));
    }
    text.appendChild(part);
  }

  const plainBtn = button(null, 'btn small', () => {
    prefs.setReadPlain(!prefs.getReadPlain());
    showPlain();
  }, 'toggle-plain');
  function showPlain() {
    const on = prefs.getReadPlain();
    plainBtn.textContent = on ? '白話：開' : '白話：關';
    plainBtn.setAttribute('aria-pressed', String(on));
    for (const p of plains) p.hidden = !on;
  }
  showPlain();

  const marks = marksToggle(ctx, text, lines, { fallback: 'zhuyin' });
  const tools = append(
    el('div', 'sec-tools'),
    speakButton(ctx, lines, { follow: true }),
    marks.group,
    plainBtn,
  );

  const count = el('p', 'read-count');
  const refresh = () => { count.textContent = `今天 ${reads.today()} 遍　一共 ${reads.total()} 遍`; };
  refresh();
  ctx.onRefresh(refresh); // 隔天切回來、另一個分頁也唸了一遍：只更新數字，不重畫

  const msg = el('p', 'read-msg');
  msg.hidden = true;
  msg.setAttribute('aria-live', 'polite');
  const finish = button('唸完一遍', 'btn primary', () => {
    reads.add();
    daily.set(READ_DAILY, true);
    refresh();
    msg.textContent = '';
    append(msg, el('span', null, '記下來了。「每日照見」的讀誦也勾起來了。'), button('去看看', 'link', () => go('daily')));
    msg.hidden = false;
  }, 'read-done');

  root.appendChild(append(
    el('section', 'page read'),
    el('p', 'ch-kicker', '跟著唸'),
    el('h1', null, '全文讀誦'),
    el('p', 'lead', '從經題開始，一句一句慢慢唸。可以自己唸，也可以按「朗讀」跟著唸。'),
    append(el('section', 'read-sutra'), append(el('div', 'sec-head'), el('h2', null, '經文'), tools), marks.note, text),
    append(el('div', 'read-done'), finish, count, msg, el('p', 'hint', '遍數只記在這台裝置的瀏覽器裡。唸幾遍都好，不是成績。')),
    pager(ctx, 'read'),
  ));
}
