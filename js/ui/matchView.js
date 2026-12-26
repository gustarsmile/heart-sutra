// 比喻配對：左邊是一句經文，右邊是書裡畫過的一個比喻。
// 題目在 js/data/match.json：raw 一定是經文裡的句子，simile 是書裡註明過出處的比喻（tests/data.test.js、sources.test.js 會檢查）。
import { el, button, append } from './dom.js';
import { sourceToggle } from './sources.js';
import { pager } from './pager.js';

// 洗牌（Fisher–Yates）
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function thumb({ thumb: file, alt }) {
  const img = el('img', 'match-thumb');
  img.src = `assets/art/${file}`;
  img.alt = alt;
  img.decoding = 'async';
  img.addEventListener('error', () => { img.hidden = true; }); // 圖載不到還有文字，照樣配得起來
  return img;
}

export function renderMatch(root, ctx) {
  const { book, store } = ctx;
  const { pairs, lead, done } = book.match;
  const page = append(
    el('section', 'page match'),
    el('p', 'ch-kicker', '小複習'),
    el('h1', null, '比喻配對'),
    el('p', 'lead', lead),
  );
  if (store.isMatchDone()) page.appendChild(el('p', 'hint', '你已經完成過這個配對，想再玩一次也可以。'));

  const msg = el('p', 'match-msg', '從左邊選一句經文開始。');
  msg.setAttribute('aria-live', 'polite');
  const doneBox = append(
    el('div', 'match-done'),
    el('p', null, done),
    sourceToggle(pairs.flatMap((p) => p.src), book, { numbered: false }),
  );
  doneBox.hidden = true;

  let selected = null;
  let matched = 0;
  const select = (b) => {
    selected?.classList.remove('selected');
    selected = b;
    b.classList.add('selected');
  };

  const leftCol = el('div', 'match-col match-left');
  for (const pair of pairs) {
    const b = button(null, 'match-item', () => { select(b); msg.textContent = `「${pair.raw}」，是哪一張圖？`; });
    b.dataset.key = pair.id;
    leftCol.appendChild(append(b, el('span', 'match-name', pair.raw)));
  }

  const rightCol = el('div', 'match-col match-right');
  for (const pair of shuffle(pairs)) {
    const b = button(null, 'match-item', () => {
      if (!selected) { msg.textContent = '先點左邊的一句經文，再點右邊的圖。'; return; }
      if (selected.dataset.key !== b.dataset.key) {
        msg.textContent = '不是這一張，再想想。翻回前面看一眼也可以。';
        b.classList.remove('shake');
        void b.offsetWidth; // 讓動畫可以連續重播
        b.classList.add('shake');
        return;
      }
      for (const x of [selected, b]) { x.classList.add('matched'); x.classList.remove('selected'); x.disabled = true; }
      selected = null;
      const { works, quotes } = book.sources;
      const from = pair.src.map((id) => works[quotes[id].work]).map((w) => `${w.who}${w.title}`).join('、');
      msg.textContent = `${pair.raw} ↔ ${pair.simile}（出自${from}）`;
      matched += 1;
      if (matched === pairs.length) {
        store.setMatchDone();
        doneBox.hidden = false;
      }
    });
    b.dataset.key = pair.id;
    rightCol.appendChild(append(b, thumb(pair), el('span', 'match-simile', pair.simile)));
  }

  append(page, msg, append(el('div', 'match-board'), leftCol, rightCol), doneBox, pager(ctx, 'match'));
  root.appendChild(page);
}
