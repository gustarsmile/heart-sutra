// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk, loadSampleBook, SAMPLE, memoryStorage } from './helpers/loadBook.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createReads } from '../js/reads.js';
import { createSpeech } from '../js/speech.js';
import { createRecording } from '../js/recording.js';
import { fakeAudio } from './helpers/fakeAudio.js';
import { chapterRaw, pages } from '../js/book.js';
import { landStops } from '../js/ui/landView.js';
import {
  PARTS, LAMP_COUNTS, SOURCE, SAVE_KEY, DAILY_KEY, GA_MEASUREMENT_ID, PAGE_TITLE, RIVER_ART, RIVER_ALT, BOAT_ART, ARRIVE_ART, ARRIVE_ALT,
} from '../js/config.js';

const book = loadBookFromDisk();
// 「點難詞出現哪一條註解」「看出處看到哪一本書」用樣本書測（第 3 頁是測試自己準備的固定內容，見 helpers/loadBook.js）
const sample = loadSampleBook();
const noSpeech = () => createSpeech({ synth: undefined, Utterance: undefined });

function fakeSpeech() {
  const spoken = [];
  class U { constructor(t) { this.text = t; } }
  const synth = { getVoices: () => [{ lang: 'zh-TW', name: 'v' }], speak: (u) => spoken.push(u), cancel() {} };
  return { speech: createSpeech({ synth, Utterance: U }), spoken };
}

let root; let store; let daily; let reads; let app;
function boot({ speech = noSpeech(), recording, storage = memoryStorage(), dailyStorage = memoryStorage(), hash = '', book: which = book } = {}) {
  app?.destroy(); // 上一個測試的 app 不要留在頁面上繼續聽鍵盤
  window.location.hash = hash;
  root = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(root);
  const now = () => new Date(2026, 11, 25, 12);
  store = createStore(storage);
  daily = createDaily(dailyStorage, now);
  reads = createReads(memoryStorage(), now);
  app = createApp({ root, book: which, store, daily, reads, speech, recording, win: window });
  app.render();
  return app;
}
const $ = (sel) => root.querySelector(sel);
const $$ = (sel) => [...root.querySelectorAll(sel)];
const text = () => root.textContent;
const texts = (sel) => $$(sel).map((n) => n.textContent);

// 蓮花在程式裡沿用《太上感應篇》那本的名字（lamp、lit、lightLamp），畫面上一律稱「蓮花」
const lightPage = (no) => book.chapters[no - 1].items.forEach((_, i) => store.lightLamp(book.chapters[no - 1].id, i));
const lightAll = (skip = null) => { for (const ch of book.chapters) if (ch.no !== skip) lightPage(ch.no); };
const FIXED = ['比喻配對', '全文讀誦', '全文抄寫', '到彼岸'];

beforeEach(() => { boot(); });

describe('封面', () => {
  it('有書名、署名、一句介紹和「開始閱讀」', () => {
    expect($('.cover h1').textContent).toBe('般若波羅蜜多心經');
    expect($('.cover-by').textContent).toBe('唐・玄奘譯');
    expect($('.cover-intro').textContent).toContain('「心無罣礙，無罣礙故，無有恐怖。」');
    expect($('.cover-intro').textContent).toContain('260 個字');
    expect($('.cover-intro').textContent).toContain('每一條註解都找得到出處');
    expect($('.cover-intro').textContent).toContain('34 朵等你點開的蓮花');
    expect($('[data-action="start"]').textContent).toBe('開始閱讀');
    expect($('[data-action="continue"]')).toBeNull();
  });
  it('按「開始閱讀」到第一頁；「全文讀誦」可以從封面直接過去（只想唸經的人不必翻十幾頁）', () => {
    $('[data-action="start"]').click();
    expect(window.location.hash).toBe('#/ch/1');
    expect($('.chapter h1').textContent).toBe('經題');
    app.go('');
    $('[data-action="read"]').click();
    expect(window.location.hash).toBe('#/read');
  });
  it('「全文讀誦」下面就是「全文抄寫」：兩顆按鈕一樣，按了直接過去', () => {
    const read = $('[data-action="read"]');
    const copy = read.nextElementSibling;
    expect(copy?.textContent).toBe('全文抄寫');
    expect(copy.className).toBe(read.className);
    copy.click();
    expect(window.location.hash).toBe('#/copy');
    expect($('.copy h1').textContent).toBe('全文抄寫');
  });
  it('讀過之後回封面，「繼續閱讀」寫的是第幾段和頁名；這時另有「從頭開始」', () => {
    app.go('ch/3');
    app.go('');
    expect($('[data-action="continue"]').textContent).toBe('繼續閱讀：第三段 色即是空');
    $('[data-action="continue"]').click();
    expect(window.location.hash).toBe('#/ch/3');
    app.go('ch/11'); app.go('');
    expect($('[data-action="continue"]').textContent).toBe('繼續閱讀：第十一段 揭諦揭諦');
    expect($('[data-action="start"]').textContent).toBe('從頭開始');
    $('[data-action="start"]').click();
    expect(window.location.hash).toBe('#/ch/1');
  });
  it('上次停在配對或讀誦，也能繼續', () => {
    for (const [route, name] of [['match', '比喻配對'], ['read', '全文讀誦']]) {
      app.go(route); app.go('');
      expect($('[data-action="continue"]').textContent).toBe(`繼續閱讀：${name}`);
    }
  });
  it('中途去「到彼岸」看過進度，「繼續閱讀」還是原來讀的那一頁', () => {
    app.go('ch/3'); app.go('land'); app.go('');
    expect($('[data-action="continue"]').textContent).toBe('繼續閱讀：第三段 色即是空');
  });
  it('舊的紀錄停在「到彼岸」：接第一個蓮花還沒全開的頁；都讀完的接全文讀誦', () => {
    const opened = (n) => Object.fromEntries(book.chapters.slice(0, n).map((ch) => [ch.id, ch.items.map((_, i) => i)]));
    const cont = (lamps) => {
      boot({ storage: memoryStorage({ [SAVE_KEY]: JSON.stringify({ v: 1, lamps, match: false, last: 'land' }) }) });
      return $('[data-action="continue"]').textContent;
    };
    expect(cont(opened(2))).toBe('繼續閱讀：第三段 色即是空');
    expect(cont(opened(11))).toBe('繼續閱讀：全文讀誦');
  });
  it('存檔裡的「上次位置」不是真的書頁（被改過、別本書的頁次）→ 不顯示「繼續閱讀」', () => {
    for (const last of ['ch/99', 'ch/12', 'ch/0', 'toc', 'xyz']) {
      boot({ storage: memoryStorage({ [SAVE_KEY]: JSON.stringify({ v: 1, lamps: {}, match: false, last }) }) });
      expect($('[data-action="continue"]'), last).toBeNull();
      expect($('[data-action="start"]'), last).toBeTruthy();
    }
  });
  it('封面不顯示頂列，其他頁有', () => {
    expect($('.topbar').hidden).toBe(true);
    app.go('toc');
    expect($('.topbar').hidden).toBe(false);
  });
  it('還沒開始不顯示進度；點開過蓮花才顯示', () => {
    expect($('.cover-progress')).toBeNull();
    store.lightLamp('ch03', 0);
    app.go('');
    expect($('.cover-progress').textContent).toBe('蓮花 1／34');
    lightPage(3);
    app.go('');
    expect($('.cover-progress').textContent).toBe('蓮花 3／34');
  });
  // 2026-12-27 書的主人：我們不是專門解經的法師，要聲明內容僅供參考
  it('封面有一行「僅供參考」，不必點進「關於本書」才看得到', () => {
    expect($('.cover-note').textContent).toBe('白話和註解僅供參考，經義請以經文和古註為準。');
  });
  it('下面有目錄、每日照見、關於本書三個連結', () => {
    expect(texts('.cover-links button')).toEqual(['目錄', '每日照見', '關於本書']);
    $$('.cover-links button')[1].click();
    expect(window.location.hash).toBe('#/daily');
  });
});

describe('頂列', () => {
  it('書名用短的「心經」，完整的書名寫在 aria-label；按了回封面', () => {
    app.go('ch/3');
    expect($('.tb-title').textContent).toBe('心經');
    expect($('.tb-title').getAttribute('aria-label')).toBe('般若波羅蜜多心經：回封面');
    $('.tb-title').click();
    expect(window.location.hash).toBe('#/');
    expect($('.cover')).toBeTruthy();
  });
  it('右邊是蓮花數「蓮花 n／34」，按了到「到彼岸」', () => {
    app.go('ch/5');
    expect($('.tb-lamps').textContent).toBe('蓮花 0／34');
    $$('.lamp')[0].click();
    expect($('.tb-lamps').textContent).toBe('蓮花 1／34');
    expect($('.tb-lamps').getAttribute('aria-label')).toBe('已經點開 1 朵蓮花，共 34 朵。前往「到彼岸」');
    $('.tb-lamps').click();
    expect(window.location.hash).toBe('#/land');
  });
  it('左邊是目錄', () => {
    app.go('ch/3');
    expect($('.tb-btn').textContent).toBe('目錄');
    $('.tb-btn').click();
    expect(window.location.hash).toBe('#/toc');
  });
});

describe('經文頁', () => {
  it('十一頁都畫得出來：段次、頁名、副題、插圖、導讀、經文、帶走的一句話', () => {
    const kickers = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'].map((n) => `第${n}段`);
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($('.ch-kicker').textContent, ch.id).toBe(kickers[ch.no - 1]);
      expect($('.chapter h1').textContent, ch.id).toBe(PARTS[ch.no - 1]);
      expect($('.ch-sub').textContent, ch.id).toBe(ch.subtitle);
      expect($('.ch-side .lead').textContent, ch.id).toBe(ch.lead);
      expect($('.ch-side img').getAttribute('src'), ch.id).toBe(`assets/art/${ch.art}`);
      expect($('.ch-side img').getAttribute('alt'), ch.id).toBe(ch.alt);
      expect($('.takeaway').textContent, ch.id).toBe(ch.takeaway);
      // 一行放不下時在逗號後面換行，不會把「看得見」「月亮」拆成兩行
      expect([...$('.takeaway').children].map((n) => [n.className, n.textContent]), ch.id).toEqual(ch.takeaway.match(/[^，。]+[，。]/g).map((s) => ['clause', s]));
    }
  });
  it('經文一字不漏、照順序出現在畫面上（每一頁）', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect(texts('.sutra .raw').join(''), ch.id).toBe(chapterRaw(ch));
    }
  });
  it('讀到哪一頁，會記下來', () => {
    app.go('ch/4');
    expect(store.getLast()).toBe('ch/4');
  });
  it('上一頁、下一頁照頁序走；第 11 頁之後是比喻配對、全文讀誦、全文抄寫、到彼岸', () => {
    app.go('ch/1');
    expect($('[data-action="prev"]').textContent).toBe('‹ 封面');
    expect($('[data-action="next"]').textContent).toBe('照見五蘊皆空 ›');
    app.go('ch/11');
    const seen = [];
    for (let i = 0; i < 4; i += 1) {
      seen.push($('[data-action="next"]').textContent);
      $('[data-action="next"]').click();
    }
    expect(seen).toEqual(FIXED.map((n) => `${n} ›`));
    expect(window.location.hash).toBe('#/land');
    expect($('[data-action="next"]')).toBeNull();
    expect($('[data-action="prev"]').textContent).toBe('‹ 全文抄寫');
    $('[data-action="prev"]').click();
    $('[data-action="prev"]').click();
    $('[data-action="prev"]').click();
    $('[data-action="prev"]').click();
    expect(window.location.hash).toBe('#/ch/11');
  });
});

describe('蓮花', () => {
  it('每一頁的蓮花數和資料一致，一開始都是花苞，白話藏著', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($$('.lamp'), ch.id).toHaveLength(LAMP_COUNTS[ch.no - 1]);
      expect($$('.lamp.lit'), ch.id).toHaveLength(0);
      expect($$('.lamp').every((b) => b.getAttribute('aria-pressed') === 'false'), ch.id).toBe(true);
      expect($$('.lamp').map((b) => b.getAttribute('aria-label')), ch.id).toEqual(ch.items.map((_, i) => `第 ${i + 1} 朵蓮花`));
      expect($$('.lamp-row .plain').every((p) => p.hidden), ch.id).toBe(true);
      expect($('.lamp-count').textContent, ch.id).toBe(`點開 0／${ch.items.length}`);
    }
  });
  it('點一朵：開花、顯示那一句的白話、計數加一、存進進度；別句的白話還藏著', () => {
    app.go('ch/5');
    $$('.lamp')[0].click();
    expect($$('.lamp')[0].classList.contains('lit')).toBe(true);
    expect($$('.lamp')[0].getAttribute('aria-pressed')).toBe('true');
    expect($$('.lamp-row')[0].classList.contains('lit')).toBe(true);
    expect($$('.lamp-row .plain')[0].hidden).toBe(false);
    expect($$('.lamp-row .plain')[0].textContent).toBe(book.chapters[4].items[0].plain);
    expect($$('.lamp-row .plain')[1].hidden).toBe(true);
    expect($('.lamp-count').textContent).toBe('點開 1／4');
    expect($('.tb-lamps').textContent).toBe('蓮花 1／34');
    expect(store.isLit('ch05', 0)).toBe(true);
  });
  it('重複點同一朵不會重複計數；離開再回來，開過的還開著', () => {
    app.go('ch/5');
    $$('.lamp')[2].click(); $$('.lamp')[2].click();
    expect(store.totalLit()).toBe(1);
    app.go('ch/6'); app.go('ch/5');
    expect($$('.lamp')[2].classList.contains('lit')).toBe(true);
    expect($$('.lamp-row .plain')[2].hidden).toBe(false);
    expect($$('.lamp.lit')).toHaveLength(1);
  });
  it('一頁全部點開：說一聲，請讀者往下讀，不把人帶到別的頁；大船照樣前進', () => {
    app.go('ch/3');
    expect($('.lamps-done').hidden).toBe(true);
    $$('.lamp')[0].click(); $$('.lamp')[1].click();
    expect($('.lamps-done').hidden).toBe(true); // 還差一朵
    $$('.lamp')[2].click();
    expect($('.lamps-done').hidden).toBe(false);
    expect($$('.lamps-done button, .lamps-done a')).toHaveLength(0);
    expect(window.location.hash).toBe('#/ch/3');
    app.go('land');
    expect($('.land-count').textContent).toContain('大船走了 1／12 步');
  });
  it('訊息說的「往下還有什麼」，和那一頁接下來真正的標題一樣（第 8 頁是故事）', () => {
    lightAll();
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($('.lamps-done').textContent, ch.id).toBe(`〈${ch.title}〉的蓮花全部開了。往下還有「${ch.image.label}」和註解。`);
      const first = $('.sutra').nextElementSibling;
      expect(first.querySelector('h2').textContent, ch.id).toBe(ch.image.label);
      expect(first.nextElementSibling.querySelector('h2').textContent, ch.id).toBe('註解');
    }
  });
  it('已經全部點開的頁，回來時訊息還在', () => {
    lightPage(9);
    app.go('ch/9');
    expect($('.lamps-done').hidden).toBe(false);
    expect($('.lamps-done').textContent).toContain('〈三世諸佛〉');
  });
});

describe('圖裡的比喻、註解', () => {
  it('每一頁都有「圖裡的比喻」（第 8 頁是「圖裡的故事」），文字照資料，附「看出處」', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($('.metaphor h2').textContent, ch.id).toBe(ch.no === 8 ? '圖裡的故事' : '圖裡的比喻');
      expect($('.metaphor .ann-text').textContent, ch.id).toBe(ch.image.text);
      expect($$('.metaphor .src-btn'), ch.id).toHaveLength(1);
    }
  });
  it('註解一條一條照資料列出來，每一條都有自己的「看出處」', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($('.notes h2').textContent, ch.id).toBe('註解');
      expect(texts('.notes .note .ann-text'), ch.id).toEqual(ch.notes.map((n) => n.text));
      expect($$('.notes .note').every((n) => n.querySelectorAll('.src-btn').length === 1), ch.id).toBe(true);
      expect(texts('.notes .note .src-btn').every((t) => t === '看出處'), ch.id).toBe(true);
    }
  });
  it('句子後面的〔1〕〔2〕畫成小字', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    const note = $$('.note')[0];
    expect([...note.querySelectorAll('sup.ref')].map((n) => n.textContent)).toEqual(['〔1〕', '〔2〕']);
    expect(note.querySelector('.ann-text').textContent).toBe(SAMPLE.notes[0].text);
  });
  // 手機上一行剛好排滿時，〔1〕會自己掉到下一行、看不出是在註哪一句
  it('〔1〕和前一個字綁在一起，不會單獨掉到下一行', () => {
    let n = 0;
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      for (const ref of $$('sup.ref')) {
        const keep = ref.closest('.keep');
        expect(keep, `${ch.id} ${ref.parentNode.textContent}`).toBeTruthy();
        expect(keep.textContent, ch.id).toMatch(/^[^〔〕](〔\d+〕)+$/);
        n += 1;
      }
    }
    expect(n).toBeGreaterThan(40);
    const css = readFileSync('css/style.css', 'utf8');
    expect(css).toMatch(/\.keep\s*\{[^}]*white-space:\s*nowrap/);
  });
});

describe('看出處', () => {
  beforeEach(() => { boot({ book: sample }); app.go(`ch/${SAMPLE.no}`); });

  it('一開始收著；點了才出現：編號、作者和書名、冊頁欄行、原句', () => {
    const note = $$('.note')[0];
    const btn = note.querySelector('.src-btn');
    const panel = note.querySelector('.src-panel');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBe(true);
    btn.click();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(btn.textContent).toBe('收起出處');
    expect(panel.hidden).toBe(false);
    const items = [...panel.querySelectorAll('.src-item')];
    expect(items).toHaveLength(2);
    const part = (i, sel) => items[i].querySelector(sel).textContent;
    expect(part(0, '.src-no')).toBe('〔1〕');
    expect(part(0, '.src-work')).toBe('樣本朝・樣本人《樣本疏》');
    expect(part(0, '.src-link')).toBe('《大正藏》第99冊 100頁上欄1行');
    expect(part(0, '.src-quote')).toBe('樣本原句甲。');
    expect(part(1, '.src-no')).toBe('〔2〕');
    expect(part(1, '.src-quote')).toBe('樣本原句乙。');
  });
  it('再點一次收起來；別條註解的出處不受影響', () => {
    const [a, b] = $$('.note').map((n) => ({ btn: n.querySelector('.src-btn'), panel: n.querySelector('.src-panel') }));
    a.btn.click(); b.btn.click();
    a.btn.click();
    expect(a.panel.hidden).toBe(true);
    expect(a.btn.textContent).toBe('看出處');
    expect(b.panel.hidden).toBe(false);
  });
  it('頁碼是連結，直接連到 CBETA 的那一行，另開分頁', () => {
    const note = $$('.note')[0];
    note.querySelector('.src-btn').click();
    const links = [...note.querySelectorAll('.src-link')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://cbetaonline.dila.edu.tw/zh/T99n9999_p0100a01',
      'https://cbetaonline.dila.edu.tw/zh/T99n9999_p0100b02',
    ]);
    for (const a of links) { expect(a.target).toBe('_blank'); expect(a.rel).toContain('noopener'); }
  });
  it('全書每一個「看出處」都打得開：看到的書名、原句和資料一致，辭典的連到萌典', () => {
    boot();
    let opened = 0;
    let dictionary = 0;
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      const wants = [ch.image.src, ...ch.notes.map((n) => n.src), ...(ch.table ? [ch.table.src, ...ch.table.artNotes.items.map((n) => n.src)] : []), ...(ch.views || []).map((v) => v.rows.flatMap((r) => r.src))];
      const btns = $$('.metaphor .src-btn, .note .src-btn, .chain .src-btn, .views .src-btn');
      expect(btns, ch.id).toHaveLength(wants.length);
      btns.forEach((btn, i) => {
        btn.click();
        const items = [...btn.closest('.src').querySelectorAll('.src-item')];
        expect(items.map((n) => n.querySelector('.src-quote').textContent), ch.id).toEqual(wants[i].map((id) => book.sources.quotes[id].quote));
        items.forEach((n, k) => {
          const q = book.sources.quotes[wants[i][k]];
          const w = book.sources.works[q.work];
          expect(n.querySelector('.src-work').textContent).toBe(`${w.who}${w.title}`);
          expect(n.querySelector('.src-link').textContent).toContain(q.where);
          if (q.entry) {
            dictionary += 1;
            expect(n.querySelector('.src-link').getAttribute('href')).toBe(`https://www.moedict.tw/${encodeURIComponent(q.entry)}`);
          }
        });
        opened += 1;
      });
    }
    expect(opened).toBeGreaterThan(60);
    expect(dictionary).toBeGreaterThan(0);
  });
});

describe('十二因緣的表（第 6 頁）', () => {
  it('只有第 6 頁有；分成四組，每一列有名稱、白話和古註的原文，附出處', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($$('.chain'), ch.id).toHaveLength(ch.no === 6 ? 1 : 0);
    }
    app.go('ch/6');
    const { table } = book.chapters[5];
    expect($('.chain h2').textContent).toBe(table.title);
    expect($('.chain .chain-intro').textContent).toBe(table.intro);
    expect(texts('.chain-group')).toEqual(['過去種的因', '現在受的果', '現在種的因', '未來受的果']);
    expect(texts('.chain-name')).toEqual(table.rows.map((r) => r.name));
    expect(texts('.chain-plain')).toEqual(table.rows.map((r) => r.plain));
    expect(texts('.chain-raw')).toEqual(table.rows.map((r) => r.raw));
    $('.chain > .src .src-btn').click();
    expect($$('.chain > .src .src-item')).toHaveLength(table.src.length);
  });
  it('每一列都有自己的圖和「畫的是什麼」；圖等捲到附近才載入，打開這一頁不必一次下載十二張', () => {
    app.go('ch/6');
    const { table } = book.chapters[5];
    const rows = $$('.chain-row');
    expect(rows).toHaveLength(12);
    rows.forEach((row, i) => {
      const imgs = [...row.querySelectorAll('.chain-art img')];
      expect(imgs, table.rows[i].name).toHaveLength(1);
      expect(imgs[0].getAttribute('src')).toBe(`assets/art/${table.rows[i].art}`);
      expect(imgs[0].alt).toBe(table.rows[i].alt);
      expect(imgs[0].getAttribute('loading')).toBe('lazy');
      expect(row.querySelector('.chain-motif').textContent).toBe(`圖：${table.rows[i].motif}`);
    });
    expect($('.ch-side img').getAttribute('loading')).toBeNull(); // 頁首的大圖照常馬上載入
  });
  it('表的最後說明圖是照什麼畫的，每一條都附出處', () => {
    app.go('ch/6');
    const { artNotes } = book.chapters[5].table;
    expect($('.chain .art-notes h3').textContent).toBe(artNotes.title);
    expect(texts('.chain .art-notes .ann-text')).toEqual(artNotes.items.map((n) => n.text));
    expect($$('.chain .art-notes .src-btn')).toHaveLength(artNotes.items.length);
  });
});

describe('古人的說法不只一種', () => {
  it('有不同說法的頁才有；平常收著，打開看得到每一家的說法和本書怎麼取捨', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      const views = ch.views || [];
      expect($$('.views'), ch.id).toHaveLength(views.length ? 1 : 0);
      if (!views.length) continue;
      const box = $('.views');
      expect(box.tagName).toBe('DETAILS');
      expect(box.open).toBe(false);
      expect(box.querySelector('summary').textContent).toBe('古人的說法不只一種');
      expect(texts('.view-topic'), ch.id).toEqual(views.map((v) => v.topic));
      expect(texts('.view-ours'), ch.id).toEqual(views.map((v) => `本書的取捨：${v.ours}`));
      // 每一家的說法後面標〔1〕〔2〕，和下面「看出處」的編號對得上；一列有兩個出處就標兩個
      expect(texts('.view-row'), ch.id).toEqual(views.flatMap((v) => {
        let no = 0;
        return v.rows.map((r) => r.text + r.src.map(() => `〔${no += 1}〕`).join(''));
      }));
    }
  });
  it('兩家說法相同的那一列，兩家的原句都看得到，編號接著往下數', () => {
    app.go('ch/8');
    const item = $$('.view-item').find((n) => n.querySelector('.view-topic').textContent.startsWith('怕什麼'));
    const rows = [...item.querySelectorAll('.view-row')].map((n) => n.textContent);
    expect(rows).toEqual(['法藏：怕魔怨。〔1〕', '窺基、圓測：五種害怕。〔2〕〔3〕', '宗泐、如玘和憨山：怕生死。〔4〕〔5〕']);
    item.querySelector('.src-btn').click();
    expect([...item.querySelectorAll('.src-no')].map((n) => n.textContent)).toEqual(['〔1〕', '〔2〕', '〔3〕', '〔4〕', '〔5〕']);
    expect([...item.querySelectorAll('.src-work')].map((n) => n.textContent.slice(0, 4))).toEqual(['唐・法藏', '唐・窺基', '唐・圓測', '明・宗泐', '明・憨山']);
  });
});

describe('一頁的最後', () => {
  // 2026-12-26 書的主人決定拿掉「生活裡的這一段」：《心經》偏自悟自得，用生活裡的例子來講，容易讓人誤會
  it('讀完註解就是帶走的那一句，沒有生活情境題，也沒有要選的選項', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($$('.scenario, .option, .prompt, .reply'), ch.id).toHaveLength(0);
      expect(root.textContent, ch.id).not.toContain('生活裡的');
      const blocks = [...$('.ch-main').children].map((n) => n.classList[0]);
      expect(blocks.slice(0, 3), ch.id).toEqual(['sutra', 'metaphor', 'notes']);
      expect(blocks.slice(-2), ch.id).toEqual(['takeaway', 'pager']);
    }
  });
});

describe('難詞註解', () => {
  beforeEach(() => { boot({ book: sample }); app.go(`ch/${SAMPLE.no}`); });
  const terms = () => $$('.lamp-row')[0].querySelectorAll('.term');

  it('點難詞出現註解，也看得到出處；再點一次收起來', () => {
    expect([...terms()].map((t) => t.textContent)).toEqual(SAMPLE.rowTerms);
    terms()[0].click();
    const box = $('.gloss-note:not([hidden])');
    expect(box.querySelector('strong').textContent).toBe('舍利子');
    expect(box.querySelector('.gloss-text').textContent).toBe('樣本註解：人的名字。');
    box.querySelector('.src-btn').click();
    expect(box.querySelector('.src-quote').textContent).toBe('樣本原句甲。');
    expect(box.querySelector('.src-no')).toBeNull(); // 註解裡沒有寫〔1〕，出處就不編號
    terms()[0].click();
    expect($('.gloss-note:not([hidden])')).toBeNull();
  });
  it('同一句點另一個詞，註解和出處都換成新的', () => {
    terms()[0].click();
    $('.gloss-note .src-btn').click();
    terms()[1].click();
    const open = $$('.gloss-note:not([hidden])');
    expect(open).toHaveLength(1);
    expect(open[0].textContent).toContain('樣本註解：沒有不同。');
    expect(open[0].textContent).not.toContain('人的名字');
    expect(open[0].querySelector('.src-panel').hidden).toBe(true);
    expect(terms()[0].getAttribute('aria-expanded')).toBe('false');
    expect(terms()[1].getAttribute('aria-expanded')).toBe('true');
  });
  it('註解按鈕不會改動經文', () => {
    expect(texts('.lamp-row .raw')).toEqual(book.chapters[SAMPLE.no - 1].items.map((it) => it.raw));
  });
});

describe('朗讀', () => {
  it('瀏覽器不支援時，沒有朗讀鈕（經文頁和全文讀誦都是）', () => {
    app.go('ch/3');
    expect($('.btn-speak')).toBeNull();
    app.go('read');
    expect($('.btn-speak')).toBeNull();
  });
  it('支援時，按下去一句一句唸這一頁的經文；再按一次停止', () => {
    const { speech, spoken } = fakeSpeech();
    boot({ speech });
    app.go('ch/3');
    const btn = $('.btn-speak');
    btn.click();
    expect(spoken.map((u) => u.text)).toEqual(book.chapters[2].items.map((it) => it.raw.replaceAll('、', '')));
    expect(texts('.lamp-row .raw').join('')).toContain('受、想、行、識'); // 經文頁的字照舊有頓號，看得出是哪幾樣
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    btn.click();
    expect(speech.isSpeaking()).toBe(false);
    expect(btn.getAttribute('aria-pressed')).toBe('false');
  });
  it('唸到哪一句，那一句就亮起來；唸完、停止都會熄掉', () => {
    const { speech, spoken } = fakeSpeech();
    boot({ speech });
    app.go('ch/4');
    const speaking = () => $$('.lamp-row').map((r) => r.classList.contains('speaking'));
    $('.btn-speak').click();
    spoken[0].onstart();
    expect(speaking()).toEqual([true, false, false, false]);
    spoken[1].onstart();
    expect(speaking()).toEqual([false, true, false, false]);
    spoken[3].onstart(); spoken[3].onend();
    expect(speaking()).toEqual([false, false, false, false]);
    $('.btn-speak').click();
    spoken[4].onstart();
    $('.btn-speak').click();
    expect(speaking()).toEqual([false, false, false, false]);
  });
  it('「般若」換成語音唸得對的寫法，畫面上的字不變', () => {
    const { speech, spoken } = fakeSpeech();
    boot({ speech });
    app.go('ch/1');
    $('.btn-speak').click();
    expect(spoken[0].text).toBe('波惹波羅蜜多心經');
    expect($('.sutra .raw').textContent).toBe('般若波羅蜜多心經');
  });
  it('翻到別頁就停止朗讀', () => {
    const { speech } = fakeSpeech();
    boot({ speech });
    app.go('ch/3');
    $('.btn-speak').click();
    expect(speech.isSpeaking()).toBe(true);
    app.go('ch/4');
    expect(speech.isSpeaking()).toBe(false);
  });
});

describe('比喻配對', () => {
  const { pairs } = book.match;
  const rightOf = (left) => $$('.match-right button').find((r) => r.dataset.key === left.dataset.key);
  const pairAll = () => { for (const left of $$('.match-left button')) { left.click(); rightOf(left).click(); } };

  it('左右各八個：左邊是經文，右邊是圖和比喻（順序打亂）', () => {
    app.go('match');
    expect($('.match h1').textContent).toBe('比喻配對');
    expect($('.match .lead').textContent).toBe(book.match.lead);
    expect(texts('.match-left .match-name')).toEqual(pairs.map((p) => p.raw));
    expect($$('.match-right button')).toHaveLength(8);
    for (const b of $$('.match-right button')) {
      const pair = pairs.find((p) => p.id === b.dataset.key);
      expect(b.querySelector('img').getAttribute('src')).toBe(`assets/art/${pair.thumb}`);
      expect(b.querySelector('img').getAttribute('alt')).toBe(pair.alt);
      expect(b.querySelector('.match-simile').textContent).toBe(pair.simile);
      expect(b.textContent).not.toContain(pair.raw); // 答案不能寫在上面
    }
  });
  it('一打開就說從哪裡開始（不是空白一塊）', () => {
    app.go('match');
    expect($('.match-msg').textContent).toBe('從左邊選一句經文開始。');
  });
  it('點左邊的一句：問它配哪一張圖；改選另一句，只會有一個被選著', () => {
    app.go('match');
    $$('.match-left button')[2].click();
    expect($('.match-msg').textContent).toBe(`「${pairs[2].raw}」，是哪一張圖？`);
    $$('.match-left button')[3].click();
    expect($$('.match-left .selected')).toHaveLength(1);
    expect($('.match-msg').textContent).toBe(`「${pairs[3].raw}」，是哪一張圖？`);
  });
  it('配對正確：兩邊都鎖住，寫出這一組和它出自哪裡', () => {
    app.go('match');
    const left = $$('.match-left button')[1];
    left.click();
    rightOf(left).click();
    expect(left.disabled).toBe(true);
    expect(rightOf(left).disabled).toBe(true);
    expect(left.classList.contains('matched')).toBe(true);
    const w = book.sources.works[book.sources.quotes[pairs[1].src[0]].work];
    expect($('.match-msg').textContent).toBe(`${pairs[1].raw} ↔ ${pairs[1].simile}（出自${w.who}${w.title}）`);
    expect(store.isMatchDone()).toBe(false); // 才配了一組
  });
  it('比喻是兩家合起來的，兩家都寫出來', () => {
    app.go('match');
    const left = $$('.match-left button').find((b) => b.dataset.key === 'boat');
    left.click();
    rightOf(left).click();
    expect($('.match-msg').textContent).toBe('波羅僧揭諦 ↔ 一船人，一起到對岸（出自明・憨山德清《般若心經直說》、唐・法藏《般若波羅蜜多心經略疏》）');
  });
  it('配對錯誤：不鎖，可以再試', () => {
    app.go('match');
    const left = $$('.match-left button')[0];
    left.click();
    const wrong = $$('.match-right button').find((r) => r.dataset.key !== left.dataset.key);
    wrong.click();
    expect(left.disabled).toBe(false);
    expect(wrong.disabled).toBe(false);
    expect($('.match-msg').textContent).toBe('不是這一張，再想想。翻回前面看一眼也可以。');
    expect(wrong.classList.contains('shake')).toBe(true);
    expect($$('.matched')).toHaveLength(0);
    rightOf(left).click(); // 左邊那一句還選著，直接再點對的就行
    expect(left.disabled).toBe(true);
  });
  it('八組全對：顯示完成並記錄，列出八個比喻的出處；留在這一頁，大船照樣前進一步', () => {
    app.go('match');
    expect($('.match-done').hidden).toBe(true);
    pairAll();
    expect($('.match-done').hidden).toBe(false);
    expect($('.match-done').textContent).toContain(book.match.done);
    expect(store.isMatchDone()).toBe(true);
    $('.match-done .src-btn').click();
    expect(texts('.match-done .src-quote')).toEqual(pairs.flatMap((p) => p.src).map((id) => book.sources.quotes[id].quote));
    expect($('.match-done .link')).toBeNull(); // 沒有把人帶去別頁的連結
    expect(window.location.hash).toBe('#/match');
    app.go('land');
    expect($('.land-count').textContent).toContain('大船走了 1／12 步');
  });
  it('完成過之後再進來：說明已經完成過，盤面重新開始，可以再玩一次', () => {
    app.go('match');
    expect(text()).not.toContain('你已經完成過這個配對');
    pairAll();
    app.go('ch/11'); app.go('match');
    expect(text()).toContain('你已經完成過這個配對，想再玩一次也可以。');
    expect($$('.matched')).toHaveLength(0);
    expect($('.match-done').hidden).toBe(true);
    expect(store.isMatchDone()).toBe(true);
  });
  it('沒先選左邊就點右邊，不會出錯', () => {
    app.go('match');
    expect(() => $$('.match-right button')[0].click()).not.toThrow();
    expect($('.match-msg').textContent).toBe('先點左邊的一句經文，再點右邊的圖。');
  });
});

describe('全文讀誦', () => {
  // 2026-12-27 書的主人：全文讀誦的這幾句中間不要有頓號
  it('受想行識、眼耳鼻舌身意…中間沒有頓號', () => {
    app.go('read');
    const all = texts('.read-line .raw').join('');
    expect(all).not.toContain('、');
    for (const s of ['受想行識，亦復如是。', '無受想行識；', '無眼耳鼻舌身意；', '無色聲香味觸法；', '無苦集滅道；']) expect(all, s).toContain(s);
  });
  it('整部經從經題到咒語，一字不漏、照順序；每一小句一行', () => {
    app.go('read');
    expect($('.read h1').textContent).toBe('全文讀誦');
    expect(texts('.read-line .raw').join('')).toBe(book.chapters.map(chapterRaw).join('').replaceAll('、', ''));
    expect($$('.read-line')).toHaveLength(LAMP_COUNTS.reduce((a, b) => a + b, 0));
    expect($('.read-by').textContent).toBe(SOURCE.byline);
  });
  it('白話平常收著，按一下整篇對照，記得住', () => {
    app.go('read');
    const btn = () => $('[data-action="toggle-plain"]');
    expect(btn().textContent).toBe('白話：關');
    expect($$('.read-plain').every((p) => p.hidden)).toBe(true);
    btn().click();
    expect(btn().textContent).toBe('白話：開');
    expect(btn().getAttribute('aria-pressed')).toBe('true');
    expect($$('.read-plain').every((p) => !p.hidden)).toBe(true);
    expect(texts('.read-plain')).toEqual(book.chapters.flatMap((c) => c.items.map((it) => it.plain)));
    app.go('ch/2'); app.go('read');
    expect($$('.read-plain').every((p) => !p.hidden)).toBe(true);
  });
  it('朗讀整部經，一小句一小句唸；唸到哪一句就亮哪一句', () => {
    const { speech, spoken } = fakeSpeech();
    boot({ speech });
    app.go('read');
    $('.btn-speak').click();
    expect(spoken.map((u) => u.text).join('')).toBe(book.chapters.map(chapterRaw).join('').replaceAll('般若', '波惹').replaceAll('得', '德').replaceAll('、', ''));
    expect(spoken).toHaveLength(34);
    spoken[5].onstart();
    expect($$('.read-line').findIndex((n) => n.classList.contains('speaking'))).toBe(5);
    expect($$('.read-line.speaking')).toHaveLength(1);
    $('.btn-speak').click();
    expect($$('.read-line.speaking')).toHaveLength(0);
  });
  it('「唸完一遍」：今天和一共各加一遍，「每日照見」的讀誦也勾起來', () => {
    app.go('read');
    expect($('.read-count').textContent).toBe('今天 0 遍　一共 0 遍');
    $('[data-action="read-done"]').click();
    $('[data-action="read-done"]').click();
    expect($('.read-count').textContent).toBe('今天 2 遍　一共 2 遍');
    expect(reads.total()).toBe(2);
    expect(daily.today()[0]).toBe(true);
    expect($('.read-msg').textContent).toContain('「每日照見」的讀誦也勾起來了');
    $('.read-msg button').click();
    expect(window.location.hash).toBe('#/daily');
    expect($$('.daily-item input')[0].checked).toBe(true);
  });
});

describe('全文讀誦：朗讀唸完自動記一遍、連續唸幾分鐘', () => {
  const min = (m) => $(`[data-action="read-min-${m}"]`);
  let spoken; let speech;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 25, 12) });
    ({ speech, spoken } = fakeSpeech());
    boot({ speech });
    app.go('read');
  });
  afterEach(() => { vi.useRealTimers(); });
  // 把目前排著的這一遍唸完，花 secs 秒
  const playRound = (secs = 80) => {
    const last = spoken.at(-1);
    vi.setSystemTime(Date.now() + secs * 1000);
    last.onend();
  };

  it('平常唸一遍就停；整份唸完，遍數自動加一，「每日照見」的讀誦也勾起來', () => {
    expect(min(0).getAttribute('aria-pressed')).toBe('true');
    $('.btn-speak').click();
    expect(reads.total()).toBe(0);
    playRound();
    expect($('.read-count').textContent).toBe('今天 1 遍　一共 1 遍');
    expect(daily.today()[0]).toBe(true);
    expect($('.read-msg').hidden).toBe(false);
    expect($('.read-msg').textContent).toContain('自動記下來了');
    expect($('.btn-speak').textContent).toBe('朗讀');
    expect(spoken).toHaveLength(34);
  });
  it('唸到一半停止或翻頁，不加', () => {
    $('.btn-speak').click();
    spoken[10].onstart();
    $('.btn-speak').click();
    $('.btn-speak').click();
    app.go('copy');
    playRound();
    expect(reads.total()).toBe(0);
    expect(daily.today()[0]).toBe(false);
  });
  it('選 3 分鐘：唸完接著再唸，按鈕寫第幾遍；滿 3 分鐘，唸完那一遍才停，每一遍都記', () => {
    min(3).click();
    expect(min(3).getAttribute('aria-pressed')).toBe('true');
    expect(min(0).getAttribute('aria-pressed')).toBe('false');
    $('.btn-speak').click();
    expect($('.btn-speak').textContent).toBe('停止朗讀');
    playRound(95);
    expect($('.btn-speak').textContent).toBe('停止朗讀（第 2 遍）');
    expect(spoken).toHaveLength(68);
    expect($('.read-count').textContent).toBe('今天 1 遍　一共 1 遍');
    playRound(95);
    expect(speech.isSpeaking()).toBe(false);
    expect($('.btn-speak').textContent).toBe('朗讀');
    expect($('.read-count').textContent).toBe('今天 2 遍　一共 2 遍');
    expect($$('.read-line.speaking')).toHaveLength(0);
  });
  it('唸到一半改成「一遍」：唸完這一遍就停', () => {
    min(10).click();
    $('.btn-speak').click();
    playRound();
    expect(speech.isSpeaking()).toBe(true);
    min(0).click();
    playRound();
    expect(speech.isSpeaking()).toBe(false);
    expect(reads.total()).toBe(2);
  });
  it('選了幾分鐘，換頁回來還記得；選了才出現一行說明', () => {
    expect($('.read-time-note').hidden).toBe(true);
    min(5).click();
    expect($('.read-time-note').hidden).toBe(false);
    expect($('.read-time-note').textContent).toContain('滿 5 分鐘');
    app.go('ch/2'); app.go('read');
    expect(min(5).getAttribute('aria-pressed')).toBe('true');
    expect($('.read-time-note').hidden).toBe(false);
  });
  it('語音壞掉、一送出去就說唸完：不加遍數，也不會一直重來', () => {
    min(10).click();
    $('.btn-speak').click();
    playRound(1);
    expect(reads.total()).toBe(0);
    expect(speech.isSpeaking()).toBe(false);
  });
  it('不支援朗讀的瀏覽器：沒有分鐘數可以選，也不說會自動加', () => {
    expect($('.read').textContent).toContain('會自動加一遍');
    boot();
    app.go('read');
    expect(min(3)).toBeNull();
    expect($('.read-time-note')).toBeNull();
    expect($('.read').textContent).not.toContain('會自動加一遍');
  });
});

// 2026-12-27 書的主人選了「男聲1」：全文讀誦放事先錄好的聲音，不用裝置內建的語音
describe('全文讀誦：放錄音', () => {
  const reading = JSON.parse(readFileSync('js/data/reading.json', 'utf8'));
  const btn = () => $('.btn-speak');
  let fake; let recording;
  const start = (more = {}) => {
    fake = fakeAudio();
    recording = createRecording({ reading, makeAudio: fake.makeAudio, awake: { on() {}, off() {} } });
    boot({ recording, ...more });
    app.go('read');
  };

  it('按「朗讀」放錄音，不用裝置的語音；載入時說一聲，唸到哪一句就亮哪一句', () => {
    const { speech, spoken } = fakeSpeech();
    start({ speech });
    btn().click();
    expect(btn().textContent).toBe('載入中…');
    fake.audio.ready();
    expect(btn().textContent).toBe('停止朗讀');
    expect(spoken).toHaveLength(0);
    fake.audio.at(reading.lines[12].at + 0.1);
    expect(texts('.read-line.speaking .raw')).toEqual(['無眼耳鼻舌身意；']);
    btn().click();
    expect(fake.audio.paused).toBe(true);
    expect(btn().textContent).toBe('朗讀');
    expect(btn().getAttribute('aria-pressed')).toBe('false');
    expect($$('.read-line.speaking')).toHaveLength(0);
    expect(reads.total()).toBe(0);
  });
  it('唸完整份自動加一遍；選了幾分鐘就從頭再放', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 25, 12) });
    try {
      start();
      $('[data-action="read-min-3"]').click();
      btn().click();
      vi.setSystemTime(Date.now() + 133000);
      fake.audio.end();
      fake.audio.ready();
      expect(btn().textContent).toBe('停止朗讀（第 2 遍）');
      expect(reads.total()).toBe(1);
      vi.setSystemTime(Date.now() + 133000);
      fake.audio.end();
      expect(btn().textContent).toBe('朗讀');
      expect(reads.total()).toBe(2);
    } finally { vi.useRealTimers(); }
  });
  it('翻頁就停', () => {
    start();
    btn().click();
    app.go('copy');
    expect(recording.isPlaying()).toBe(false);
    expect(fake.audio.paused).toBe(true);
  });
  it('瀏覽器沒有內建語音（有些 App 裡開的網頁），照樣可以聽', () => {
    start();
    expect(btn()).toBeTruthy();
    expect($('[data-action="read-min-3"]')).toBeTruthy();
    app.go('ch/3');
    expect(btn()).toBeTruthy();
  });
  // 2026-12-27 書的主人：「經文頁也換成男聲1」
  it('經文頁也放同一個聲音，只放那一頁的那一段；唸到哪一句亮哪一句，唸完就停，不算一遍', () => {
    const { speech, spoken } = fakeSpeech();
    start({ speech });
    app.go('ch/5');
    btn().click();
    fake.audio.ready();
    expect(fake.audio.src).toBe(reading.chapters[4].file);
    expect(btn().textContent).toBe('停止朗讀');
    fake.audio.at(reading.chapters[4].lines[1].at + 0.1);
    expect(texts('.lamp-row.speaking .raw')).toEqual(['無眼、耳、鼻、舌、身、意；']);
    fake.audio.end();
    expect(btn().textContent).toBe('朗讀');
    expect($$('.lamp-row.speaking')).toHaveLength(0);
    expect(spoken).toHaveLength(0);
    expect(reads.total()).toBe(0);
    btn().click();
    app.go('ch/6');
    expect(recording.isPlaying()).toBe(false);
    btn().click();
    expect(fake.audio.src).toBe(reading.chapters[5].file);
  });
  it('經文頁的錄音放不出來，一樣再按一次改用裝置的語音', () => {
    const { speech, spoken } = fakeSpeech();
    start({ speech });
    app.go('ch/4');
    btn().click();
    fake.audio.fail();
    btn().click();
    expect(spoken.map((u) => u.text)).toEqual(book.chapters[3].items.map((it) => it.raw));
  });
  it('錄音放不出來：按鈕寫清楚，再按一次改用裝置的語音', () => {
    const { speech, spoken } = fakeSpeech();
    start({ speech });
    btn().click();
    fake.audio.fail();
    expect(btn().textContent).toBe('錄音放不出來，改用裝置的聲音');
    expect(btn().getAttribute('aria-pressed')).toBe('false');
    btn().click();
    expect(spoken).toHaveLength(34);
    expect(btn().textContent).toBe('停止朗讀');
    btn().click();
    expect(btn().textContent).toBe('朗讀');
  });
  it('錄音放不出來、裝置也沒有語音：可以再試一次', () => {
    start();
    btn().click();
    fake.audio.fail();
    expect(btn().textContent).toBe('錄音放不出來，再試一次');
    btn().click();
    expect(fake.made).toHaveLength(2);
    expect(recording.isPlaying()).toBe(true);
  });
  it('關於本書寫明：錄音是 AI 合成的，不是真人，也不是法師', () => {
    app.go('about');
    expect($('.about').textContent).toMatch(/朗讀是先錄好的，聲音由 AI 合成，不是真人，也不是法師/);
    expect($('.about').textContent).not.toContain('經文頁的朗讀使用');
  });
});

describe('到彼岸', () => {
  const NAMES = [...PARTS, '比喻配對'];
  const stops = () => { app.go('land'); return $$('.stop'); };
  const boatAt = () => Number(/--to:\s*([\d.]+)%/.exec($('.river-boat').getAttribute('style'))[1]);

  it('河上有十二朵蓮花：十一段加上比喻配對，順序和翻頁一樣；還沒開始，大船在這一岸', () => {
    app.go('land');
    expect($('.land h1').textContent).toBe('到彼岸');
    expect($('.river-art img').getAttribute('src')).toBe(`assets/art/${RIVER_ART}`);
    expect($('.river-art img').getAttribute('alt')).toBe(RIVER_ALT);
    expect($('.river-boat').getAttribute('src')).toBe(`assets/art/${BOAT_ART}`);
    expect($$('.stop')).toHaveLength(12);
    expect($$('.stop.open')).toHaveLength(0);
    expect($$('.stop').map((s) => s.getAttribute('aria-label'))).toEqual(NAMES.map((n) => `${n}：還沒走到，前往這一頁`));
    expect($('.land-count').textContent).toBe('大船走了 0／12 步　蓮花 0／34');
    expect($('.land-complete')).toBeNull();
  });
  it('landStops：開了幾朵，和 state.js 的 stopsDone 算的一致', () => {
    const ctx = { book, store };
    expect(landStops(ctx).map((s) => s.route)).toEqual(pages(book.chapters).slice(0, 12));
    expect(landStops(ctx).map((s) => s.name)).toEqual(NAMES);
    const open = () => landStops(ctx).filter((s) => s.done).map((s) => s.name);
    expect(open()).toEqual([]);
    lightPage(4); store.setMatchDone(); store.lightLamp('ch05', 0); // 第 5 頁只點了一朵，不算
    expect(open()).toEqual(['諸法空相', '比喻配對']);
    expect(open()).toHaveLength(store.stopsDone(book.chapters));
  });
  it('走一步，大船就往上（往對岸）一點；十二步走完，在最上面', () => {
    const at = [];
    app.go('land'); at.push(boatAt());
    for (let no = 1; no <= 11; no += 1) { lightPage(no); app.go('land'); at.push(boatAt()); }
    store.setMatchDone(); app.go('land'); at.push(boatAt());
    expect(at).toHaveLength(13);
    for (let i = 1; i < at.length; i += 1) expect(at[i], `第 ${i} 步`).toBeLessThan(at[i - 1]);
    expect(at[12]).toBeLessThan(25);
    expect(at[0]).toBeGreaterThan(75);
  });
  it('讀完的那一頁，河上的蓮花就開了；點蓮花到那一頁（開了沒開都可以）', () => {
    lightPage(5);
    expect(stops()[4].classList.contains('open')).toBe(true);
    expect(stops()[4].getAttribute('aria-label')).toBe('空中無色：已經走過，回到這一頁');
    stops()[4].click();
    expect(window.location.hash).toBe('#/ch/5');
    stops()[9].click();
    expect(window.location.hash).toBe('#/ch/10');
    stops()[11].click();
    expect(window.location.hash).toBe('#/match');
  });
  it('怎麼前進的說明、渡河的比喻都在；比喻附出處', () => {
    app.go('land');
    expect($('.land .lead').textContent).toBe(book.land.lead);
    expect($('.land-story .ann-text').textContent).toBe(book.land.story.text);
    $('.land-story .src-btn').click();
    expect(texts('.land-story .src-quote')).toEqual(book.land.story.src.map((id) => book.sources.quotes[id].quote));
  });
  it('十二步都走完：出現大家上岸的圖、結語（附出處）和編者的話', () => {
    lightAll();
    app.go('land');
    expect($('.land-complete')).toBeNull(); // 還差比喻配對
    store.setMatchDone();
    app.go('land');
    expect($('.land-complete img').getAttribute('src')).toBe(`assets/art/${ARRIVE_ART}`);
    expect($('.land-complete img').getAttribute('alt')).toBe(ARRIVE_ALT);
    expect($('.land-complete .ann-text').textContent).toBe(book.land.done.text);
    expect($$('.land-complete .src-btn')).toHaveLength(1);
    expect($('.land-ours').textContent).toBe(book.land.ours);
    expect($('.land-count').textContent).toBe('大船走了 12／12 步　蓮花 34／34');
    expect($$('.stop.open')).toHaveLength(12);
  });
  it('讀到一半過來看進度：最上面就有「回到」那一頁的按鈕，頁尾的上一頁也是那一頁', () => {
    app.go('ch/3');
    $('.tb-lamps').click();
    expect(window.location.hash).toBe('#/land');
    expect($('[data-action="back"]').textContent).toBe('‹ 回到「色即是空」');
    expect($('.land').firstElementChild).toBe($('[data-action="back"]')); // 不用往下找
    expect($('[data-action="prev"]').textContent).toBe('‹ 色即是空');
    $('[data-action="back"]').click();
    expect(window.location.hash).toBe('#/ch/3');
    $('.tb-lamps').click();
    $('[data-action="prev"]').click();
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('中間繞去目錄或每日照見，還是回得到原來讀的那一頁', () => {
    app.go('ch/5'); app.go('toc'); app.go('land');
    expect($('[data-action="back"]').textContent).toBe('‹ 回到「空中無色」');
    app.go('daily'); app.go('land');
    $('[data-action="back"]').click();
    expect(window.location.hash).toBe('#/ch/5');
  });
  it('照順序讀到最後的人不會看到「回到」；還沒讀過、直接從目錄過來的也沒有', () => {
    app.go('toc'); app.go('land');
    expect($('[data-action="back"]')).toBeNull();
    expect($('[data-action="prev"]').textContent).toBe('‹ 全文抄寫');
    app.go('copy');
    $('[data-action="next"]').click();
    expect(window.location.hash).toBe('#/land');
    expect($('[data-action="back"]')).toBeNull();
    expect($('[data-action="prev"]').textContent).toBe('‹ 全文抄寫');
  });
  it('從全文讀誦直接過來看進度的（沒有經過抄寫那一頁），也回得到全文讀誦', () => {
    app.go('read');
    $('.tb-lamps').click();
    expect($('[data-action="back"]').textContent).toBe('‹ 回到「全文讀誦」');
    expect($('[data-action="prev"]').textContent).toBe('‹ 全文讀誦');
  });
  it('下面有前往「每日照見」和目錄的按鈕', () => {
    app.go('land');
    expect(texts('.land-actions button')).toEqual(['每日照見', '目錄']);
    $('.land-actions button').click();
    expect(window.location.hash).toBe('#/daily');
  });
});

describe('每日照見', () => {
  it('三項，勾一項計數變 1／3', () => {
    app.go('daily');
    expect($('.daily h1').textContent).toBe('每日照見');
    const boxes = $$('.daily-item input[type="checkbox"]');
    expect(boxes).toHaveLength(3);
    expect(texts('.daily-name')).toEqual(['讀誦', '照見', '同行']);
    expect(texts('.daily-ask')).toEqual(book.daily.items.map((it) => it.ask));
    expect($('.daily-quote').textContent).toBe(book.daily.quote);
    expect($('.daily .lead').textContent).toBe(book.daily.intro);
    expect($('.daily-count').textContent).toContain('0／3');
    boxes[0].click();
    expect($('.daily-count').textContent).toContain('1／3');
    expect(daily.today()[0]).toBe(true);
  });
  it('引了古註的那兩項，寫出為什麼，附出處；點「看出處」不會順便打勾', () => {
    app.go('daily');
    const withWhy = book.daily.items.filter((it) => it.why);
    expect(withWhy).toHaveLength(2);
    expect(texts('.daily-why-text')).toEqual(withWhy.map((it) => it.why));
    $$('.daily-why .src-btn').forEach((b) => b.click());
    expect(texts('.daily-why .src-quote')).toEqual(withWhy.flatMap((it) => it.src.map((id) => book.sources.quotes[id].quote)));
    expect(daily.countToday()).toBe(0);
    expect($$('.daily-item .src-btn')).toHaveLength(0); // 「看出處」不放在 <label> 裡，按了才不會變成打勾
  });
  it('顯示今天的日期與最近七天；每一天做到幾件寫在 aria-label', () => {
    app.go('daily');
    expect(text()).toContain('2026 年 12 月 25 日');
    expect($$('.daily-day')).toHaveLength(7);
    expect($('.daily-day.today').getAttribute('aria-label')).toBe('12 月 25 日：沒有紀錄');
    $$('.daily-item input')[0].click();
    $$('.daily-item input')[1].click();
    expect($('.daily-day.today').getAttribute('aria-label')).toBe('12 月 25 日：2 件');
  });
  it('離開再回來，勾過的還在', () => {
    app.go('daily');
    $$('.daily-item input')[2].click();
    app.go('toc'); app.go('daily');
    expect($$('.daily-item input')[2].checked).toBe(true);
  });
  it('結語跟著今天勾了幾項換：還沒勾、勾了一些、三項全勾', () => {
    app.go('daily');
    const boxes = $$('.daily-item input');
    expect($('.daily-closing').textContent).toBe(book.daily.closing.none);
    boxes[0].click();
    expect($('.daily-closing').textContent).toBe(book.daily.closing.some);
    boxes[1].click(); boxes[2].click();
    expect($('.daily-closing').textContent).toBe(book.daily.closing.all);
  });
  it('累積幾件：勾了就加、取消就減，包含以前的日子', () => {
    const dailyStorage = memoryStorage({
      [DAILY_KEY]: JSON.stringify({ v: 1, days: { '2026-12-23': [true, true, false], '2026-12-24': [true, false, false] }, archived: 40 }),
    });
    boot({ dailyStorage });
    app.go('daily');
    expect($('.daily-total').textContent).toBe('累積 43 件');
    expect($('.daily-sum-note').textContent).toBe(book.daily.totalNote);
    $$('.daily-item input')[2].click();
    expect($('.daily-total').textContent).toBe('累積 44 件');
    $$('.daily-item input')[2].click();
    expect($('.daily-total').textContent).toBe('累積 43 件');
  });
  it('下面有全文讀誦、目錄的按鈕', () => {
    app.go('daily');
    expect(texts('.daily .land-actions button')).toEqual(['全文讀誦', '目錄']);
    $('.daily .land-actions button').click();
    expect(window.location.hash).toBe('#/read');
  });
});

describe('目錄', () => {
  it('十一段加上其他頁，點了會過去', () => {
    app.go('toc');
    expect(texts('.toc-row .toc-title')).toEqual([...PARTS, '比喻配對', '全文讀誦', '全文抄寫', '到彼岸', '每日照見', '關於本書']);
    $$('.toc-chapter')[6].click();
    expect(window.location.hash).toBe('#/ch/7');
    for (const [title, route] of [['比喻配對', 'match'], ['全文讀誦', 'read'], ['全文抄寫', 'copy'], ['到彼岸', 'land'], ['每日照見', 'daily'], ['關於本書', 'about']]) {
      app.go('toc');
      $$('.toc-row').find((row) => row.querySelector('.toc-title').textContent === title).click();
      expect(window.location.hash, title).toBe(`#/${route}`);
    }
  });
  it('段次是一到十一，副題照資料', () => {
    app.go('toc');
    expect(texts('.toc-chapter .toc-no')).toEqual(['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一']);
    expect(texts('.toc-chapter .toc-sub')).toEqual(book.chapters.map((c) => c.subtitle));
  });
  it('各頁的進度：點開幾朵；配對完成標「完成」；到彼岸寫大船走了幾步', () => {
    const row = (title) => $$('.toc-row').find((r) => r.querySelector('.toc-title').textContent === title);
    store.lightLamp('ch05', 0);
    app.go('toc');
    expect(row('空中無色').querySelector('.toc-mark').textContent).toBe('1／4');
    expect(row('空中無色').querySelector('.toc-mark').classList.contains('done')).toBe(false);
    expect(row('比喻配對').querySelector('.toc-mark')).toBeNull();
    expect(row('到彼岸').querySelector('.toc-sub').textContent).toBe('大船走了 0／12 步');
    lightPage(5); store.setMatchDone();
    app.go('toc');
    expect(row('空中無色').querySelector('.toc-mark').textContent).toBe('4／4');
    expect(row('空中無色').querySelector('.toc-mark').classList.contains('done')).toBe(true);
    expect(row('比喻配對').querySelector('.toc-mark').textContent).toBe('完成');
    expect(row('到彼岸').querySelector('.toc-sub').textContent).toBe('大船走了 2／12 步');
  });
});

describe('關於本書', () => {
  beforeEach(() => { app.go('about'); });

  it('底本：《大正藏》T0251，附連結；說明咒語的寫法和藏經哪裡不同', () => {
    for (const s of ['大正新脩大藏經', '260 個字', '標點和分段是本書加的']) expect(text(), s).toContain(s);
    expect(text()).toContain('寫法和底本只有一處不同：咒語用大家常唸的「揭諦、波羅、薩婆訶」，底本寫作「揭帝、般羅、莎婆訶」');
    expect(text()).toContain('「咒」字和底本相同'); // 底本六處都寫「咒」（tests/fidelity.test.js 數過）
    expect(text()).not.toMatch(/兩處(寫法)?不同/);
    const base = $$('.about a').find((a) => a.getAttribute('href') === SOURCE.baseUrl);
    expect(base.getAttribute('target')).toBe('_blank');
    expect(base.getAttribute('rel')).toContain('noopener');
  });
  // 《大正藏》那一行的校勘註（CBETA T08n0251_p0848c21–22 的 0848005、0848006、0848007，2026-12-25 查）：
  // 帝【大】，諦【宋】【元】【明】；般【大】，波【宋】【元】【明】；莎婆【CB】【房山-CB】，僧莎【大】，薩婆【宋】【元】【明】
  it('為什麼咒語和底本寫法不同：宋、元、明三種藏經本來就這樣寫；「莎婆」是 CBETA 改正過的', () => {
    for (const s of ['校勘註', '宋、元、明', '房山石經', '僧莎']) expect(text(), s).toContain(s);
  });
  it('註解的依據：引用的每一本書都列出來（從資料自動產生，不會漏）', () => {
    const { works } = book.sources;
    expect(texts('.about-works li')).toEqual(Object.values(works).map((w) => `${w.who}${w.title}`));
    expect(Object.keys(works).length).toBeGreaterThanOrEqual(25);
  });
  // 咒語的寫法和 CBETA 的底本不同，不能說「文字沒有改動」；說的只能是引用的原句
  it('說原句沒有改動的時候，不會把經文也算進去', () => {
    expect(text()).toContain('引用的原句沒有改動文字');
    expect(text()).toContain('經文只有咒語的寫法不同');
    expect(text()).not.toMatch(/經文和古書的原句[^。]*沒有改動/);
  });
  it('講清楚哪些是編者自己寫的、哪些沒有做', () => {
    for (const s of ['編者', '沒有引用現代人的註解', '梵文本', 'AI', 'CBETA']) expect(text(), s).toContain(s);
  });
  it('一進來先看到「內容僅供參考」：不是法師，義理以經文和古註為準，可以請教師長', () => {
    const first = $('.about-sec');
    expect(first.querySelector('h2').textContent).toBe('內容僅供參考');
    for (const s of ['不是專門講解佛經的法師', '白話', '註解', '僅供參考', '請以經文和古註為準', '請教']) expect(first.textContent, s).toContain(s);
  });
  it('不再提已經拿掉的情境題', () => {
    expect(text()).not.toMatch(/情境|生活裡/);
  });
  // 這兩句以前說得太滿：註解裡編者的話沒有每一句都標「編者」，古人不同的說法也沒有全部列出來（2026-12-26 審稿）
  it('不把話說滿：編者補的話沒有每一句都標，各家說法只挑重要的列', () => {
    expect(text()).not.toContain('編者自己加的說明，都寫明');
    expect(text()).toContain('古書原來怎麼說，以「看出處」裡的原句為準');
    expect(text()).toContain('沒有全部列出來');
  });
  it('有說明注音和拼音的依據、朗讀的限制、紀錄存在哪裡', () => {
    for (const s of ['國語辭典', '漢語拼音', '讀音一律以注音為準', '瀏覽器內建的語音', '不會上傳', 'Safari', '非營利']) expect(text(), s).toContain(s);
  });
  // 有沒有裝 Google Analytics 看 config.js 的 GA_MEASUREMENT_ID：沒裝就不能提，裝了就要照實說
  if (GA_MEASUREMENT_ID === '') {
    it('還沒裝 Google Analytics，就不提它', () => {
      expect(text()).not.toMatch(/Google|GA4/);
    });
  } else {
    it('照實說明有用 Google Analytics 統計瀏覽，而且不包含閱讀紀錄', () => {
      expect(text()).toMatch(/Google Analytics[^。]*不包含/);
    });
  }
  // 全字庫的字型檔寫明：可以選「政府資料開放授權條款」使用，條件是註明出處
  it('抄寫用的楷書字型：寫明是誰做的、照什麼授權使用', () => {
    for (const s of ['數位發展部', '全字庫正楷體', '政府資料開放授權條款']) expect(text(), s).toContain(s);
    expect($$('.about a').some((a) => a.getAttribute('href') === 'https://data.gov.tw/license')).toBe(true);
  });
  it('有回饋表單的按鈕，另開分頁', () => {
    const a = $('.about-feedback');
    expect(a.textContent).toBe('我要回饋');
    expect(a.getAttribute('href')).toBe('https://support.omilkyway.org/frm/zL9XvRKy4Zbcynvq');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toContain('noopener');
  });
  it('清除進度要按兩次才生效；每日照見和唸了幾遍的紀錄會留著', () => {
    lightPage(3); store.setMatchDone(); daily.set(0, true); reads.add();
    const btn = $('[data-action="reset"]');
    btn.click();
    expect(store.totalLit()).toBe(3);
    expect(btn.textContent).toBe('再按一次，確定清除');
    btn.click();
    expect(store.totalLit()).toBe(0);
    expect(store.isMatchDone()).toBe(false);
    expect($('.tb-lamps').textContent).toBe('蓮花 0／34');
    expect(daily.countToday()).toBe(1);
    expect(reads.total()).toBe(1);
    expect(text()).toContain('「每日照見」和唸了幾遍的紀錄會留著');
  });
});

describe('整本書的用語', () => {
  // 這本書是從《文昌帝君陰騭文》那本改過來的。畫面上（含 aria-label、分頁標題）不該再出現那幾本的說法
  const LEFTOVER = [/種子/, /福田/, /種下/, /每日種福/, /古今對照/, /陰騭/, /帝君/, /開了一塊/, /塊田/, /第 \d+ 盞燈/, /轉禍為福/, /全篇十一段/];
  const shown = () => [document.title, root.textContent, ...$$('[aria-label]').map((n) => n.getAttribute('aria-label'))].join('\n');
  const ROUTES = ['', 'toc', ...book.chapters.map((c) => `ch/${c.no}`), 'match', 'read', 'copy', 'scroll', 'land', 'daily', 'about'];
  const scan = (label) => {
    for (const route of ROUTES) {
      app.go(route);
      $$('.src-btn').forEach((b) => b.click()); // 出處也打開來看
      const all = shown();
      for (const re of LEFTOVER) expect(re.test(all), `${label}｜${route || '封面'}｜${re}`).toBe(false);
      expect(all, `${label}｜${route}`).not.toMatch(/undefined|null|NaN|\[object/);
    }
  };
  it('剛開始讀、和全部讀完之後，每一頁都沒有別本書的用語，也沒有畫壞的字', () => {
    scan('剛開始');
    lightAll(); store.setMatchDone(); daily.set(0, true); reads.add();
    scan('全部讀完');
  });
});

describe('路由', () => {
  it('不存在的頁回封面', () => {
    for (const hash of ['#/ch/99', '#/ch/12', '#/ch/0', '#/xyz', '#/ch/abc']) {
      boot({ hash });
      expect($('.cover'), hash).toBeTruthy();
    }
  });
  it('直接用網址進到某一頁', () => {
    boot({ hash: '#/ch/9' });
    expect($('.chapter h1').textContent).toBe('三世諸佛');
    boot({ hash: '#/read' });
    expect($('.read h1').textContent).toBe('全文讀誦');
  });
  it('瀏覽器的上一頁（hashchange）會重畫', () => {
    app.go('ch/3');
    window.location.hash = '#/ch/4';
    window.dispatchEvent(new Event('hashchange'));
    expect($('.chapter h1').textContent).toBe('諸法空相');
  });
  it('分頁標題跟著換；封面的標題和 index.html 的 <title> 是同一句', () => {
    app.go('ch/3');
    expect(document.title).toBe('色即是空｜般若波羅蜜多心經');
    app.go('read');
    expect(document.title).toBe('全文讀誦｜般若波羅蜜多心經');
    app.go('land');
    expect(document.title).toBe('到彼岸｜般若波羅蜜多心經');
    app.go('');
    expect(document.title).toBe(PAGE_TITLE);
  });
});
