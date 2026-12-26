// 「看出處」：這本書的每一條註解、比喻、說法，都點得開是哪一本書的哪一頁、原句怎麼寫。
// 資料在 js/data/sources.json；每一條引文都和下載的藏經原文逐字比對過（tests/sources.test.js）。
import { el, button, append } from './dom.js';

// 古書連到 CBETA 的那一行；辭典連到萌典（收錄教育部《重編國語辭典修訂本》）的那一條
export function sourceUrl(quote) {
  return quote.entry
    ? `https://www.moedict.tw/${encodeURIComponent(quote.entry)}`
    : `https://cbetaonline.dila.edu.tw/zh/${quote.line}`;
}

// 另開分頁的連結（全書共用）
export function outLink(text, href, className) {
  const a = el('a', className, text);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

// 註解文字：〔1〕〔2〕畫成右上角的小字，對應「看出處」裡的編號。textContent 和資料一模一樣。
// 編號和前一個字包在 .keep 裡（不換行），一行剛好排滿時才不會自己掉到下一行
export function annotated(text, className = 'ann-text', tag = 'p') {
  const node = el(tag, className);
  for (const part of String(text).split(/([^〔〕]?(?:〔\d+〕)+)/u)) {
    const refs = part.match(/〔\d+〕/g);
    if (refs) node.appendChild(append(el('span', 'keep', part.slice(0, part.indexOf('〔'))), ...refs.map((r) => el('sup', 'ref', r))));
    else if (part) node.appendChild(document.createTextNode(part));
  }
  return node;
}

function sourceItem(id, no, { works, quotes }) {
  const q = quotes[id];
  const w = works[q.work];
  const where = `${w.canon ? `《${w.canon}》` : ''}${q.where}`;
  return append(
    el('li', 'src-item'),
    append(
      el('p', 'src-head'),
      no ? el('span', 'src-no', `〔${no}〕`) : null,
      el('span', 'src-work', `${w.who}${w.title}`),
    ),
    outLink(where, sourceUrl(q), 'src-link'),
    el('blockquote', 'src-quote', q.quote),
  );
}

// 一顆「看出處」和它底下的出處清單，平常收著。ids 是 sources.json 的鍵；
// numbered：文字裡有〔1〕〔2〕時，清單也要標同樣的編號
export function sourceToggle(ids, book, { numbered = true } = {}) {
  const panel = el('ol', 'src-panel');
  panel.hidden = true;
  ids.forEach((id, i) => panel.appendChild(sourceItem(id, numbered ? i + 1 : 0, book.sources)));
  const btn = button('看出處', 'src-btn', () => {
    const open = panel.hidden;
    panel.hidden = !open;
    btn.textContent = open ? '收起出處' : '看出處';
    btn.setAttribute('aria-expanded', String(open));
  });
  btn.setAttribute('aria-expanded', 'false');
  return append(el('div', 'src'), btn, panel);
}
