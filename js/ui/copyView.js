// 全文抄寫：一次一個大字，照著格子裡淡淡的楷書描。不評分、不檢查對錯，隨時可以停，下次從那個字接著寫。
// 和「全文讀誦」分成兩頁：手指在格子裡是寫字，不能和捲動、滑動翻頁混在一起。
import { el, button, append } from './dom.js';
import { markedChar, WORDS } from './gloss.js';
import { marksToggle } from './sutraTools.js';
import { inkPad, GUIDE } from './inkPad.js';
import { pager } from './pager.js';
import { copybook } from '../copybook.js';
import { GUIDES } from '../prefs.js';
import { COPY_TOTAL } from '../config.js';

const GUIDE_LABELS = { show: '看得見', faint: '淡一點', none: '不顯示' };

// 開著標音，長的一小段在手機上要排成兩行。從哪裡斷，書自己先分好：兩半差不多長，
// 「波羅蜜多時」這些詞不拆開（同經文頁），頓號不會跑到行首。
// 不交給瀏覽器的 text-wrap: balance：Safari 把剛顯示出來的一段排成「觀／自在菩薩」
function halfway(text) {
  const inWord = new Set([...text.matchAll(WORDS)].flatMap((m) => [...m[0]].slice(1).map((_, k) => m.index + 1 + k)));
  const off = (i) => Math.abs(2 * i - text.length);
  return [...text].map((_, i) => i).slice(1)
    .filter((i) => text[i] !== '、' && !inWord.has(i))
    .sort((a, b) => off(a) - off(b) || b - a)[0]; // 一樣近的，前半長一點
}

// 現在寫到的那一小段。每個字包一層，才標得出是哪一個字
function lineOf(text) {
  const cut = halfway(text);
  const halves = [el('span', 'copy-half'), el('span', 'copy-half')];
  const node = append(el('p', 'copy-line'), append(el('span', 'raw'), ...halves));
  const boxes = [...text].map((ch) => [ch, el('span', ch === '、' ? 'copy-stop' : 'copy-ch')]);
  boxes.forEach(([, box], i) => halves[i < cut ? 0 : 1].appendChild(box));
  // 一行要排得下：字的大小照這一行有幾個字、幾個頓號來算（css/style.css 的 .copy-line）
  const stops = boxes.filter(([ch]) => ch === '、').length;
  node.setAttribute('style', `--chars: ${boxes.length - stops}; --stops: ${stops}`);
  function setReadings(readings, kind) {
    boxes.forEach(([ch, box], i) => {
      box.textContent = '';
      box.appendChild(markedChar(ch, readings?.[i], kind));
    });
  }
  setReadings(null);
  node.hidden = true;
  return { raw: text, node, setReadings, boxAt: (at) => boxes[at][1] };
}

// 「底下的字」：看得見／淡一點／不顯示
function guideToggle(prefs, cell) {
  const group = el('div', 'marks copy-guides');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', '底下的字');
  group.appendChild(el('span', 'marks-label', '底下的字'));
  const buttons = GUIDES.map((guide) => [guide, button(GUIDE_LABELS[guide], 'marks-btn', () => { prefs.setGuide(guide); show(); }, `guide-${guide}`)]);
  append(group, ...buttons.map(([, b]) => b));
  function show() {
    cell.dataset.guide = prefs.getGuide();
    for (const [guide, b] of buttons) b.setAttribute('aria-pressed', String(guide === prefs.getGuide()));
  }
  show();
  return group;
}

export function renderCopy(root, ctx) {
  const { book, copying, prefs, go } = ctx;
  const { lines: texts, chars } = copybook(book.chapters);
  const lines = texts.map(lineOf);
  const resume = copying.next();
  let at = resume ?? COPY_TOTAL - 1; // 整卷抄完了，停在最後一個字

  const text = append(el('div', 'copy-text'), ...lines.map((l) => l.node));
  const count = el('p', 'copy-count');
  count.setAttribute('aria-live', 'polite');
  const guide = el('span', 'copy-guide');
  guide.setAttribute('aria-hidden', 'true'); // 上面那一行已經有這個字了
  const pad = inkPad({
    onStroke(strokes) {
      copying.write(at, strokes);
      say();
    },
  });
  const cell = append(el('div', 'copy-cell'), guide, pad.node);
  cell.setAttribute('style', `--guide: ${GUIDE}`);

  // 平常沒有話要說；存不進去的時候要一直提醒
  const msg = el('p', 'copy-msg');
  msg.setAttribute('aria-live', 'polite');
  function say(hint = '') {
    const lost = copying.isKept() ? '' : '這個瀏覽器現在存不了你寫的字（可能是無痕模式，或是空間滿了）。可以繼續寫，離開之前，記得到「抄好的經卷」存成圖片。';
    msg.textContent = hint || lost;
    msg.hidden = msg.textContent === '';
  }

  const redo = button('重寫', 'btn', () => {
    copying.write(at, []);
    pad.show([]);
    say();
  }, 'copy-redo');
  const next = button(null, 'btn primary', () => {
    if (!pad.hasInk()) { say('先在格子裡寫這個字，再往下一個。想停的話，隨時可以停。'); return; }
    copying.finish(at);
    if (at === COPY_TOTAL - 1) go('scroll');
    else show(at + 1);
  }, 'copy-next');
  const prev = button('‹ 上一個字', 'link', () => show(at - 1), 'copy-prev');

  // 換到第 i 個字。只換這幾樣，不重畫整頁：畫面不會跳，手指也還在同一顆按鈕上
  function show(i) {
    lines[chars[at].line].node.hidden = true;
    lines[chars[at].line].boxAt(chars[at].at).removeAttribute('aria-current');
    at = i;
    const { ch, line, at: place } = chars[at];
    lines[line].node.hidden = false;
    lines[line].boxAt(place).setAttribute('aria-current', 'true');
    count.textContent = `第 ${at + 1} 字，共 ${COPY_TOTAL} 字`;
    guide.textContent = ch;
    pad.node.setAttribute('aria-label', `在格子裡寫「${ch}」`);
    pad.show(copying.strokes(at));
    next.textContent = at === COPY_TOTAL - 1 ? '寫好了，看抄好的經卷 ›' : '寫好了，下一個字 ›';
    prev.hidden = at === 0;
    say();
  }

  const marks = marksToggle(ctx, text, lines);
  root.appendChild(append(
    el('section', 'page copy'),
    el('h1', null, '全文抄寫'),
    el('p', 'copy-sub', resume === null ? '這一卷抄完了。到「抄好的經卷」存成圖片，就可以抄新的一卷。' : '一個字一個字慢慢寫，隨時可以停'),
    text,
    count,
    append(el('div', 'copy-band'), cell), // 格子那一整排：在這裡左右滑不翻頁（js/app.js）
    msg,
    append(el('div', 'copy-actions'), redo, next),
    append(el('div', 'copy-options'), guideToggle(prefs, cell), marks.group),
    marks.note,
    el('p', 'hint', '不評分，也不檢查對錯。'),
    append(el('div', 'copy-links'), prev, button('看抄好的經卷', 'link', () => go('scroll'), 'copy-scroll')),
    pager(ctx, 'copy'),
  ));
  show(at);
  ctx.onRefresh(() => { if (!pad.isDrawing()) pad.show(copying.strokes(at)); }); // 另一個分頁也在抄
}
