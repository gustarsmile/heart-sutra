// 經文頁：左欄是頁名、插圖、導讀；右欄是經文（一句一朵蓮花），接著圖裡的比喻、註解、帶走的一句話。
import { el, button, append, artFigure, cnNumber } from './dom.js';
import { rawWithTerms } from './gloss.js';
import { CLAUSES } from '../book.js';
import { annotated, sourceToggle } from './sources.js';
import { speakButton, marksToggle } from './sutraTools.js';
import { pager } from './pager.js';

// 整列都可以點，但這兩種情況不算「點這一列」：
// 點在已經展開的白話或註解上（人家在讀）、或是正在拖曳選取文字（想複製原文）
function isReading(e) {
  if (e.target?.closest?.('.plain, .gloss-note')) return true;
  return String(globalThis.getSelection?.() ?? '') !== '';
}

// 一小句一朵蓮花，點了才開、才顯示那一句的白話。
// 程式裡的名字沿用《太上感應篇》那本的「燈」（lamps、lit）。
// lines 收集每一句的 { raw, node, setReadings }，給朗讀和標音用
function lampsBlock(ch, ctx, lines) {
  const { store, book } = ctx;
  const total = ch.items.length;
  const box = el('div', 'lamps');
  const count = el('span', 'lamp-count');
  box.appendChild(append(el('div', 'lamps-head'), el('p', 'hint', '點一朵蓮花，看那一句的白話。'), count));

  // 全部點開之後只說一聲，請讀者往下讀。不放去「到彼岸」的連結：中途被帶走會打斷閱讀，大船的進度讀完再看
  const done = el('p', 'lamps-done', `〈${ch.title}〉的蓮花全部開了。往下還有「${ch.image.label}」和註解。`);
  const refresh = () => {
    count.textContent = `點開 ${store.litCount(ch.id)}／${total}`;
    done.hidden = !store.isChapterComplete(ch);
  };

  const list = el('ol', 'lamp-list');
  ch.items.forEach((item, i) => {
    const row = el('li', 'lamp-row');
    const lamp = el('button', 'lamp');
    lamp.type = 'button';
    lamp.setAttribute('aria-label', `第 ${i + 1} 朵蓮花`);
    const { node, note, setReadings } = rawWithTerms(item.raw, item.terms, book);
    lines.push({ raw: item.raw, node: row, setReadings });
    const plain = el('p', 'plain', item.plain);

    const show = (lit) => {
      lamp.classList.toggle('lit', lit);
      lamp.setAttribute('aria-pressed', String(lit));
      row.classList.toggle('lit', lit);
      plain.hidden = !lit;
    };
    show(store.isLit(ch.id, i));

    const light = () => {
      const fresh = store.lightLamp(ch.id, i);
      // 不管是不是「新」點開的都讓畫面開花：這一朵可能已經在另一個分頁點過了
      show(true);
      if (fresh) lamp.classList.add('pop');
      refresh();
      ctx.refreshTopbar();
    };
    // 直接按蓮花是明確的操作；點整列（手機上蓮花比較小）則要排除正在讀字、選字的情況。
    // 點難詞時 gloss 會擋下來，不會誤開
    lamp.addEventListener('click', (e) => { e.stopPropagation(); light(); });
    row.addEventListener('click', (e) => { if (!isReading(e)) light(); });

    append(row, lamp, append(el('div', 'lamp-body'), append(el('p', 'raw-line'), node), note, plain));
    list.appendChild(row);
  });

  refresh();
  return append(box, list, done);
}

// 「圖裡的比喻」：插圖畫的是哪一本書裡的哪一個比喻（第 8 頁是故事）
function metaphorSection({ image }, book) {
  return append(
    el('section', 'metaphor'),
    el('h2', null, image.label),
    annotated(image.text),
    sourceToggle(image.src, book),
  );
}

function noteList(notes, book) {
  const list = el('ul', 'note-list');
  for (const n of notes) list.appendChild(append(el('li', 'note'), annotated(n.text), sourceToggle(n.src, book)));
  return list;
}

const notesSection = ({ notes }, book) => append(el('section', 'notes'), el('h2', null, '註解'), noteList(notes, book));

// 十二因緣的對照表（只有第 6 頁）：分成四組，每一列是一張圖（點了放大）、名稱、白話、古註的原文。
// 圖畫什麼照的是律典，和古註不是同一部書，所以在表的最後另外說明、另外附出處
function chainSection({ table }, book) {
  if (!table) return null;
  const sec = append(el('section', 'chain'), el('h2', null, table.title), annotated(table.intro, 'chain-intro'));
  let group = null;
  let list = null;
  for (const r of table.rows) {
    if (r.group !== group) {
      group = r.group;
      list = el('ol', 'chain-list');
      append(sec, el('h3', 'chain-group', group), list);
    }
    list.appendChild(append(
      el('li', 'chain-row'),
      artFigure(r.art, r.alt, 'chain-art', { lazy: true }),
      append(
        el('div', 'chain-body'),
        append(el('p', 'chain-head'), el('span', 'chain-name', r.name), el('span', 'chain-plain', r.plain)),
        el('p', 'chain-raw', r.raw),
        el('p', 'chain-motif', `圖：${r.motif}`),
      ),
    ));
  }
  return append(
    sec,
    sourceToggle(table.src, book, { numbered: false }),
    append(el('div', 'art-notes'), el('h3', null, table.artNotes.title), noteList(table.artNotes.items, book)),
  );
}

// 古註的說法不同時並列出來，再寫明本書的白話照哪一家。平常收著，有興趣的人自己打開
function viewsSection({ views }, book) {
  if (!views?.length) return null;
  const box = append(el('details', 'views'), el('summary', null, '古人的說法不只一種'));
  for (const v of views) {
    const list = el('ul', 'view-rows');
    const src = []; // 一列可以有兩個以上的出處（兩家說法相同時），編號一路往下數
    for (const r of v.rows) {
      const refs = r.src.map((id) => `〔${src.push(id)}〕`).join('');
      list.appendChild(annotated(`${r.text}${refs}`, 'view-row', 'li'));
    }
    append(
      box,
      append(
        el('section', 'view-item'),
        el('h3', 'view-topic', v.topic),
        list,
        el('p', 'view-ours', `本書的取捨：${v.ours}`),
        sourceToggle(src, book),
      ),
    );
  }
  return box;
}

export function renderChapter(root, ctx, no) {
  const { book } = ctx;
  const ch = book.chapters[no - 1];

  // 左欄（寬螢幕）：頁名、插圖、導讀。經文本身沒有分段，「第幾段」是本書分的
  const side = append(
    el('div', 'ch-side'),
    append(el('header', 'ch-head'), el('p', 'ch-kicker', `第${cnNumber(ch.no)}段`), el('h1', null, ch.title), el('p', 'ch-sub', ch.subtitle)),
    artFigure(ch.art, ch.alt),
    el('p', 'lead', ch.lead),
  );

  const text = el('section', 'sutra');
  const lines = [];
  const lamps = lampsBlock(ch, ctx, lines);
  const marks = marksToggle(ctx, text, lines);
  const tools = append(el('div', 'sec-tools'), speakButton(ctx, lines, { part: ctx.recording?.chapter(ch.no) }), marks.group);
  append(text, append(el('div', 'sec-head'), el('h2', null, '經文'), tools), marks.note, lamps);

  const main = append(
    el('div', 'ch-main'),
    text,
    metaphorSection(ch, book),
    notesSection(ch, book),
    chainSection(ch, book),
    viewsSection(ch, book),
    // 和經文一樣一段一段排：手機上一行放不下時在逗號後面換行，不會拆成「看得／見」
    append(el('blockquote', 'takeaway'), ...ch.takeaway.match(CLAUSES).map((s) => el('span', 'clause', s))),
    pager(ctx, `ch/${no}`),
  );

  root.appendChild(append(el('article', 'page chapter'), side, main));
}
