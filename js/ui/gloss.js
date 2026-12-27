// 原文裡的難詞：畫成可以點的字，點了在那一句下方顯示註解和它的出處。
// 只在原文上「加標記」，不增刪任何字——沒開注音時 node.textContent 永遠等於 raw；
// 開了標音，每個漢字包成 <ruby>字<rt>注音或拼音</rt></ruby>，把 <rt> 拿掉之後還是等於 raw。
import { el, append } from './dom.js';
import { CLAUSES } from '../book.js';
import { sourceToggle } from './sources.js';
import { splitSyllable } from '../zhuyin.js';
import { noteWithPinyin } from '../pinyin.js';

// 一個字＋它右邊的直式注音（課本那種排法，樣式在 css/style.css 的「注音」）：
//   <ruby>字<rt><span class="zy"><span class="zy-col"><span>ㄋ</span><span>ㄧ</span></span><span class="zy-tone" data-tone="3">ˇ</span></span></rt></ruby>
// 符號一個一格由上往下疊；輕聲的點是這一欄最上面的一格；二三四聲的調號另外一格，排在欄的右邊。
// 不用 ruby-position: inter-character（Chrome 不支援），整組是自己排的（.zy 絕對定位在字右邊空出來的那一欄）。
// 定位要放在 rt 裡面多包的這一層 .zy，不能放在 rt 上：Safari（iPhone 上的瀏覽器全都是 WebKit 核心）一律把 <rt>
// 當成 position: static，寫在 rt 上會被忽略，整行的注音全疊在第一個字那裡。
// <rt> 的文字接起來還是資料裡的寫法（˙ㄉㄜ、ㄋㄧˇ），語意上仍是 ruby
function zhuyinUnit(ch, reading) {
  const { dot, symbols, tone } = splitSyllable(reading);
  const col = el('span', 'zy-col');
  if (dot) col.appendChild(el('span', 'zy-dot', '˙'));
  for (const s of symbols) col.appendChild(el('span', null, s));
  const box = el('span', 'zy');
  box.appendChild(col);
  if (tone) {
    // 調號是用 CSS 畫的（不用字型裡的 ˊˇˋ，見 css/style.css）：data-tone 說要畫二、三、四聲哪一種
    const mark = el('span', 'zy-tone', tone);
    mark.dataset.tone = String('ˊˇˋ'.indexOf(tone) + 2);
    box.appendChild(mark);
  }
  const rt = el('rt');
  rt.appendChild(box);
  const ruby = el('ruby', null, ch);
  ruby.appendChild(rt);
  return ruby;
}

// 一個字＋它上面的漢語拼音：<ruby class="py">字<rt><span class="py-text">xīn</span></rt></ruby>
// 定位一樣放在 rt 裡面的那一層（理由同上）
function pinyinUnit(ch, reading) {
  const rt = el('rt');
  rt.appendChild(el('span', 'py-text', reading));
  const ruby = el('ruby', 'py', ch);
  ruby.appendChild(rt);
  return ruby;
}
const UNITS = { zhuyin: zhuyinUnit, pinyin: pinyinUnit };
// 單獨一個字，有讀音就加上標音（全文抄寫用：要標出現在寫到哪個字）
export const markedChar = (ch, reading, kind) => (reading ? UNITS[kind](ch, reading) : document.createTextNode(ch));

// 把一小段原文放進 host。readings 是這一小段每個字的讀音（標點是 null）；沒有 readings 就是純文字。
// 連續沒有讀音的字（標點）合成一個文字節點
function fill(host, text, readings, unit) {
  if (!readings) { host.appendChild(document.createTextNode(text)); return; }
  let plain = '';
  const flush = () => { if (plain) host.appendChild(document.createTextNode(plain)); plain = ''; };
  [...text].forEach((ch, i) => {
    if (!readings[i]) { plain += ch; return; }
    flush();
    host.appendChild(unit(ch, readings[i]));
  });
  flush();
}

// 一段比一行還長時，這些詞不拆開：斷成「行深般若｜波羅蜜多時」，不會是「行深般若波｜羅蜜多時」，
// 也不會只剩最後一個字掉到下一行。（Chrome 的 text-wrap: balance 會自己分得差不多長，Safari 對加了注音的字不管用。）
// 三藐三菩提是「三藐」「三菩提」兩個詞，中間可以斷：最窄的手機放不下整串
export const WORDS = /般若|五蘊|波羅蜜多[時故咒]?|阿耨多羅|三藐|三菩提|薩婆訶|揭諦|意識界|菩薩|一切苦厄?|皆空|空相|無色|無明盡|老死盡?|無得|無所得故|夢想|等咒|心經|行、?識|舌、?身、?意|味、?觸、?法|滅、?道/g;

// 找出每個詞條在 raw 裡第一個「不和別的詞條重疊」的位置
function locate(raw, termKeys, glossary) {
  const ranges = [];
  for (const key of termKeys) {
    const entry = glossary[key];
    if (!entry) continue;
    let from = 0;
    for (;;) {
      const start = raw.indexOf(entry.term, from);
      if (start === -1) break;
      const end = start + entry.term.length;
      if (!ranges.some((r) => start < r.end && end > r.start)) { ranges.push({ start, end, entry }); break; }
      from = start + 1;
    }
  }
  return ranges;
}

const spans = (raw, re, className) => [...raw.matchAll(re)]
  .map((m) => ({ start: m.index, end: m.index + m[0].length, box: el('span', className) }));
const holds = (a, b) => a.start <= b.start && a.end >= b.end;
const crosses = (a, b) => a.start < b.end && b.start < a.end && !holds(a, b) && !holds(b, a);

// 回傳 { node, note, setReadings }：
//   node 放原文，note 是這一句共用的註解框（一次只開一個詞），
//   setReadings(讀音陣列, 'zhuyin' 或 'pinyin') 加上標音、setReadings(null) 拿掉。讀音陣列和 raw 一樣長，一個字一格（js/zhuyin.js 的 annotate）
// termKeys 是 glossary.json 的鍵；book 要有 glossary 和 sources（沒有難詞的句子用不到）
export function rawWithTerms(raw, termKeys, book) {
  const node = el('span', 'raw');
  const note = el('div', 'gloss-note');
  note.hidden = true;
  note.setAttribute('role', 'note');
  let open = null;

  const close = () => {
    if (open) open.setAttribute('aria-expanded', 'false');
    open = null;
    note.hidden = true;
  };

  // 用 <span role="button"> 而不是 <button>：按鈕是不能斷行的一整塊，
  // 像「阿耨多羅三藐三菩提」這種長詞會把手機上的一行撐壞；span 可以照常斷行、選取、複製。
  function termBox(entry) {
    const term = el('span', 'term');
    term.setAttribute('role', 'button');
    term.setAttribute('tabindex', '0');
    term.setAttribute('aria-expanded', 'false');
    const toggle = (e) => {
      e.stopPropagation(); // 不要順便觸發整列的點擊（點開那一朵蓮花）
      if (open === term) { close(); return; }
      close();
      note.textContent = '';
      append(
        note,
        append(el('p'), el('strong', null, entry.term), document.createTextNode('　'), el('span', 'gloss-text', noteWithPinyin(entry.note))),
        sourceToggle(entry.src, book, { numbered: false }),
      );
      note.hidden = false;
      term.setAttribute('aria-expanded', 'true');
      open = term;
    };
    term.addEventListener('click', toggle);
    // span 沒有按鈕內建的鍵盤行為，自己補 Enter 和空白鍵
    term.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault(); // 空白鍵預設會捲動頁面
      toggle(e);
    });
    return term;
  }

  // 原文外面有三種框：一段（.clause）、不拆開的詞（.word）、可以點的難詞（.term），大的包小的。
  // 詞和難詞交錯時（只重疊一部分）包不起來，就不綁那個詞——難詞要完整、點得到
  const terms = locate(raw, termKeys || [], book.glossary).map((r) => ({ ...r, box: termBox(r.entry) }));
  const words = spans(raw, WORDS, 'word').filter((w) => !terms.some((t) => crosses(w, t)));
  const boxes = [...spans(raw, CLAUSES, 'clause'), ...words, ...terms]
    .sort((a, b) => (b.end - b.start) - (a.end - a.start)); // 由大到小；一樣大時照上面的順序（sort 不會打亂）
  // 在每個框的頭尾切開，切成一片一片；into 是這一片外面的框，由外到內
  const cuts = [...new Set(boxes.flatMap((b) => [b.start, b.end]))].sort((a, b) => a - b);
  const pieces = cuts.slice(0, -1).map((start, i) => {
    const piece = { start, end: cuts[i + 1] };
    return { ...piece, into: boxes.filter((b) => holds(b, piece)).map((b) => b.box) };
  });

  // 開關標音時清空重填；框一直是同一批，掛在難詞上的事件和展開狀態都不受影響
  function setReadings(readings, kind = 'zhuyin') {
    node.textContent = '';
    for (const { box } of boxes) box.textContent = '';
    for (const { start, end, into } of pieces) {
      let host = node;
      for (const box of into) {
        if (box.parentNode !== host) host.appendChild(box);
        host = box;
      }
      fill(host, raw.slice(start, end), readings && readings.slice(start, end), UNITS[kind]);
    }
  }
  setReadings(null);

  return { node, note, setReadings };
}
