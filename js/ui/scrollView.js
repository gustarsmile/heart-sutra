// 抄好的經卷：直排、由右到左。抄過的是讀者自己的筆跡，還沒抄的是淡淡的楷書。
// 不在翻頁順序裡：從「全文抄寫」過來，看完再回去接著抄。
import { el, button, append } from './dom.js';
import { paintScroll, PAPER } from './scrollPaper.js';
import { isApple, opensMenu, savePicture } from './savePicture.js';
import { copybook } from '../copybook.js';
import { dateKey } from '../daily.js';
import { COPY_TOTAL } from '../config.js';

const PICTURE_WIDTH = 1760; // 存成圖片時多寬（像素），一個字大約 100
const MAX_RATIO = 3;
const FONT_WAIT = 3000;     // 楷書字型最多等這麼久，還沒來就用裝置裡有的字

export function renderScroll(root, ctx) {
  const { book, copying, go } = ctx;
  const win = root.ownerDocument.defaultView;
  const { fonts } = root.ownerDocument;
  const { chars } = copybook(book.chapters);
  const page = append(el('section', 'page scroll'), el('h1', null, '抄好的經卷'));

  const sub = el('p', 'copy-sub');
  const paper = el('canvas', 'scroll-paper');
  paper.setAttribute('role', 'img');
  paper.style.aspectRatio = `${PAPER.width} / ${PAPER.height}`; // 高度不跟著像素四捨五入變，重畫才不會又引發重畫
  const actions = el('div', 'copy-actions');
  const note = el('p', 'hint');
  const foot = el('div', 'copy-links');

  // ── 經卷 ──
  let pale = !fonts?.load; // 楷書字型到了才畫淡色的字，不然會先閃一下別的字體
  const family = () => win.getComputedStyle(paper).fontFamily || 'serif';
  function draw(canvas, width) {
    const g = canvas.getContext('2d');
    if (!g || !width) return false;
    canvas.width = Math.round(width);
    canvas.height = Math.round((canvas.width * PAPER.height) / PAPER.width);
    paintScroll(g, canvas.width, { chars, copying, family: family(), pale });
    return true;
  }
  const paint = () => draw(paper, paper.getBoundingClientRect().width * Math.min(MAX_RATIO, win.devicePixelRatio || 1));
  const ready = pale ? Promise.resolve() : Promise.race([
    fonts.load(`20px ${family()}`, chars.map((c) => c.ch).join('')).catch(() => {}),
    new Promise((done) => { win.setTimeout(done, FONT_WAIT); }),
  ]).then(() => { pale = true; paint(); });

  // ── 存成圖片 ──
  const how = append(el('p', 'hint scroll-how'), el('span', null, '按「存成圖片」會跳出一個選單，'), el('br'), el('span', null, '選「儲存影像」，就存進「照片」了。'));
  const picture = el('img');
  picture.alt = '抄好的經卷';
  const saved = append(
    el('figure', isApple(win) ? 'scroll-saved blank-below' : 'scroll-saved'),
    picture,
    el('figcaption', 'hint', isApple(win)
      ? '選單沒有打開的話，自己存也可以：手指按住圖下面這一塊空白（按在字上，會變成選字），再選「儲存到照片」。都不行的話，直接截圖。'
      : '沒有自動存好的話，自己存也可以：手機長按上面這張圖，電腦在圖上按右鍵，選「儲存影像」或「另存圖片」。都不行的話，直接截圖。'),
  );
  saved.hidden = true;
  const trouble = el('p', 'copy-msg');
  trouble.setAttribute('aria-live', 'polite');
  trouble.hidden = true;

  let made = null; // 做好的圖。先做好放著：iPhone 要在手指點下去的當下就打開分享選單，等太久它不給開
  const make = () => {
    made ??= ready.then(() => new Promise((done) => {
      const big = root.ownerDocument.createElement('canvas');
      if (draw(big, PICTURE_WIDTH)) big.toBlob(done, 'image/png');
      else done(null);
    }));
    return made;
  };
  async function save() {
    const blob = await make();
    trouble.hidden = Boolean(blob);
    if (!blob) { trouble.textContent = '這個瀏覽器做不出圖片。可以直接截圖，把經卷留下來。'; return; }
    if (picture.src) win.URL.revokeObjectURL(picture.src);
    picture.src = win.URL.createObjectURL(blob);
    saved.hidden = await savePicture(win, blob, picture.src, `心經抄寫-${dateKey(new Date())}.png`);
  }

  // ── 抄新的一卷：會清掉現在這一卷，要按兩次 ──
  function newButton(className) {
    const b = button('抄新的一卷', className, () => {
      if (b.dataset.armed !== 'yes') {
        b.dataset.armed = 'yes';
        b.textContent = '現在這一卷會清掉，再按一次確定';
        return;
      }
      copying.clear();
      go('copy');
    }, 'scroll-new');
    return b;
  }

  function show() {
    const count = copying.count();
    const next = copying.next();
    if (count === 0) sub.textContent = '還沒開始抄。寫好一個字，淡色的字就換成你的筆跡。';
    else if (next === null) sub.textContent = `${COPY_TOTAL} 個字都抄好了`;
    else sub.textContent = `已經抄了 ${count} 字，下次從「${chars[next].ch}」接著抄`;
    paper.setAttribute('aria-label', `直排的經卷：抄好 ${count} 字，共 ${COPY_TOTAL} 字`);

    actions.textContent = '';
    note.textContent = '';
    foot.textContent = '';
    const says = (first, second) => append(note, el('span', null, first), el('br'), el('span', null, second));
    if (next === null) {
      append(actions, button('存成圖片', 'btn primary', save, 'scroll-save'), newButton('btn'));
      says('一筆一畫都是你自己的筆跡。', '存起來，就可以再抄新的一卷。');
      foot.appendChild(button('‹ 回到全文抄寫', 'link', () => go('copy'), 'scroll-back')); // 從那裡可以往下翻到「到彼岸」
    } else {
      if (count) actions.appendChild(button('存成圖片', 'btn', save, 'scroll-save'));
      actions.appendChild(button(count ? '接著抄 ›' : '開始抄 ›', 'btn primary', () => go('copy'), 'scroll-copy'));
      says('抄過的是你自己的筆跡，淡色的是還沒抄的。', '抄完一卷，存起來，再抄新的一卷。');
      if (count) foot.appendChild(newButton('btn small'));
    }

    how.hidden = !count || !opensMenu(win);
    made = null;
    paint();
  }

  root.appendChild(append(
    page,
    sub,
    paper,
    actions,
    how,
    trouble,
    saved,
    note,
    el('p', 'hint', '筆跡只存在這台裝置的瀏覽器裡，不會上傳。iPhone 的 Safari 大約一個星期沒有回來，就可能自己清掉，抄到一個段落，記得存成圖片。'),
    foot,
  ));
  show();
  if (typeof ResizeObserver === 'function') new ResizeObserver(paint).observe(paper);
  if (copying.count()) win.setTimeout(() => { if (paper.isConnected) make(); }, 400);
  ctx.onRefresh(show); // 另一個分頁也在抄
}
