// 「經文」標題列右邊的工具：朗讀、標音。經文頁和「全文讀誦」共用。
import { el, button } from './dom.js';
import { annotateForDisplay } from '../zhuyin.js';
import { annotatePinyin } from '../pinyin.js';
import { toSpoken } from '../speech.js';

// 唸到的那一行快要捲出畫面時，把它捲回中間；還看得到就不動，免得畫面一直跳
function keepInView(node) {
  const win = node.ownerDocument.defaultView;
  const box = node.getBoundingClientRect();
  if (box.top >= 64 && box.bottom <= win.innerHeight * 0.85) return;
  const calm = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  node.scrollIntoView?.({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
}

// 朗讀：lines 是 [{ raw, node }]，一句一句唸，唸到哪一句就把那一句的 node 標成 .speaking。
// follow：跟著捲動（全文讀誦用；經文頁很短，不必）
// onBegin：按下去開始唸。onRound：整份唸完一遍，回傳 true 就接著再唸一遍
// part：這一頁的錄音（全文或某一段）。有就放錄音，放不出來再改用裝置內建的語音
export function speakButton(ctx, lines, { follow = false, onBegin, onRound, part = null } = {}) {
  const { speech, recording } = ctx;
  let tape = part && recording?.supported ? recording : null;
  if (!tape && !speech.supported) return null;
  const b = button('朗讀', 'btn small btn-speak');
  b.setAttribute('aria-pressed', 'false');
  let now = null;
  const mark = (node) => {
    now?.classList.remove('speaking');
    now = node;
    now?.classList.add('speaking');
  };
  const idle = () => { mark(null); b.textContent = '朗讀'; b.setAttribute('aria-pressed', 'false'); };
  b.addEventListener('click', () => {
    if (tape?.isPlaying()) { tape.stop(); return; } // stop 會觸發 onEnd → idle
    if (speech.isSpeaking()) { speech.stop(); return; }
    // Chrome 的語音清單載入後才知道有沒有中文語音；確定沒有就直說，不要讓人按了沒反應
    if (!tape && speech.voicesLoaded() && !speech.hasVoice()) {
      b.textContent = '這個裝置沒有中文語音';
      b.disabled = true;
      return;
    }
    let round = 1;
    const label = () => { b.textContent = round === 1 ? '停止朗讀' : `停止朗讀（第 ${round} 遍）`; };
    label();
    b.setAttribute('aria-pressed', 'true');
    onBegin?.();
    const handlers = {
      onEnd: idle,
      onRound: () => {
        const again = Boolean(onRound?.());
        if (again) { round += 1; label(); }
        return again;
      },
      onStart: (i) => { mark(lines[i].node); if (follow) keepInView(lines[i].node); },
    };
    if (!tape) { speech.speak(lines.map((l) => toSpoken(l.raw)), handlers); return; }
    b.textContent = '載入中…';
    tape.play({
      ...handlers,
      onReady: label,
      // 不能自己接著改用語音：iPhone 只准在按下按鈕的當下開始唸，所以請人再按一次
      onFail: () => {
        if (speech.supported) tape = null;
        b.textContent = `錄音放不出來，${tape ? '再試一次' : '改用裝置的聲音'}`;
      },
    }, part);
  });
  return b;
}

// 「標音」：關／注音／拼音，三選一。只有原文加標音，白話、註解都不加。狀態記在偏好裡，換頁、重開都記得；
// 讀者還沒選過時用 fallback（經文頁預設關，全文讀誦預設注音）。
// area 是包著原文的區塊，raws 是 [{ raw, setReadings }]。
// 回傳 { group, note }：group 放進標題列，note 是開著標音才出現的一行小字，放在標題底下。
// 沒有注音資料（zhuyin.json 讀不到）就兩個都沒有；拼音是由注音轉寫的
const MARK_LABELS = { off: '關', zhuyin: '注音', pinyin: '拼音' };
export function marksToggle(ctx, area, raws, { fallback = 'off' } = {}) {
  const { zhuyin, prefs } = ctx;
  if (!zhuyin) return { group: null, note: null };
  const readers = {
    zhuyin: (raw) => annotateForDisplay(raw, zhuyin),
    pinyin: (raw) => annotatePinyin(raw, zhuyin),
  };
  let shown = 'off';
  const note = el('p', 'marks-note', '注音、拼音僅供參考。'); // 完整的說明在「關於本書」
  const group = el('div', 'marks');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', '標音');
  group.appendChild(el('span', 'marks-label', '標音'));
  const buttons = ['off', ...Object.keys(readers)].map((marks) => {
    // 再按一次正在用的那一種，也是關掉
    const b = button(MARK_LABELS[marks], 'marks-btn', () => {
      prefs.setMarks(marks === shown ? 'off' : marks);
      show(prefs.getMarks(fallback));
    }, `marks-${marks}`);
    group.appendChild(b);
    return [marks, b];
  });
  function show(marks) {
    for (const [m, b] of buttons) b.setAttribute('aria-pressed', String(m === marks));
    note.hidden = marks === 'off';
    // 開標音時字放大、行距拉開（css/style.css）
    area.classList.toggle('zhuyin-on', marks === 'zhuyin');
    area.classList.toggle('pinyin-on', marks === 'pinyin');
    if (marks !== shown) for (const r of raws) r.setReadings(readers[marks] ? readers[marks](r.raw) : null, marks);
    shown = marks;
  }
  // 開著標音時複製原文：標音是絕對定位的區塊，瀏覽器把選取的字轉成文字時，會在每個字後面多塞一個換行。
  // 複製的那一刻先把標音藏起來（.marks-copy）再取文字，貼出去的就和沒開標音時一樣。同步做完，畫面不會閃
  area.addEventListener('copy', (e) => {
    if (shown === 'off' || !e.clipboardData) return;
    area.classList.add('marks-copy');
    const text = String(globalThis.getSelection?.() ?? '');
    area.classList.remove('marks-copy');
    if (!text) return;
    e.clipboardData.setData('text/plain', text);
    e.preventDefault();
  });
  show(prefs.getMarks(fallback));
  return { group, note };
}
