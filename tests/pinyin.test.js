// @vitest-environment happy-dom
// 漢語拼音：由注音轉寫，讀音一律以注音為準；「標音」三選一的「拼音」
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk, loadZhuyinFromDisk, memoryStorage } from './helpers/loadBook.js';
import { toPinyin, annotatePinyin, noteWithPinyin } from '../js/pinyin.js';
import { isHan } from '../js/zhuyin.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { createPrefs } from '../js/prefs.js';
import { PREFS_KEY, SOURCE, BOOK_TITLE } from '../js/config.js';

const book = loadBookFromDisk();
const zhuyin = loadZhuyinFromDisk();
const raws = book.chapters.flatMap((c) => c.items.map((it) => it.raw));
const ALL_HAN = SOURCE.chars + [...BOOK_TITLE].length;
const PINYIN = /^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]{1,6}$/;

describe('toPinyin：注音音節轉成拼音', () => {
  const cases = {
    ㄓ: 'zhī', ㄖˋ: 'rì', ㄙ: 'sī', ㄦˇ: 'ěr', ㄧ: 'yī', ㄧㄡˇ: 'yǒu', ㄧㄝˋ: 'yè', ㄧㄥˊ: 'yíng', ㄨˊ: 'wú', ㄨㄟˋ: 'wèi', ㄨㄣˊ: 'wén', ㄨㄥ: 'wēng',
    ㄩˊ: 'yú', ㄩㄢˇ: 'yuǎn', ㄩㄣˋ: 'yùn', ㄩㄝˋ: 'yuè', ㄐㄩ: 'jū', ㄑㄩㄝ: 'quē', ㄒㄩㄝˊ: 'xué', ㄋㄩˇ: 'nǚ', ㄌㄩˇ: 'lǚ', ㄌㄩㄝˋ: 'lüè',
    ㄌㄧㄡˊ: 'liú', ㄍㄨㄟ: 'guī', ㄉㄨㄛˇ: 'duǒ', ㄓㄨㄥˋ: 'zhòng', ㄓㄨㄤˋ: 'zhuàng', ㄉㄧㄢ: 'diān', ㄉㄠˇ: 'dǎo', ㄓㄡˋ: 'zhòu', ㄖㄜˇ: 'rě', ㄅㄛ: 'bō', '˙ㄉㄜ': 'de',
  };
  for (const [z, p] of Object.entries(cases)) it(`${z} → ${p}`, () => expect(toPinyin(z)).toBe(p));
  it('不是合法的音節回 null', () => {
    for (const bad of ['', 'ㄅㄆ', 'ˋ', 'tai', null]) expect(toPinyin(bad), String(bad)).toBeNull();
  });
});

describe('讀音以注音為準', () => {
  const read = (words) => {
    const raw = raws.find((r) => r.includes(words));
    const at = raw.indexOf(words);
    return annotatePinyin(raw, zhuyin).slice(at, at + words.length).join(' ');
  };
  const cases = [
    // 梵語音譯和要人判斷的幾處，和注音同一個讀音（注音見 tests/zhuyin.test.js）
    ['般若波羅蜜多', 'bō rě bō luó mì duō'],
    ['阿耨多羅三藐三菩提', 'ā nòu duō luó sān miǎo sān pú tí'],
    ['菩提薩埵', 'pú tí sà duǒ'],
    ['諸法空相', 'zhū fǎ kōng xiàng'],
    ['遠離顛倒夢想', 'yuǎn lí diān dǎo mèng xiǎng'],
    ['揭諦', 'jiē dì'],
    ['薩婆訶', 'sà pó hē'],
    ['心無罣礙', 'xīn wú guà ài'],
    // 大陸的讀音不同，照注音
    ['受、想、行、識'.slice(-1), 'shì'],
    ['究竟涅槃', 'jiù jìng niè pán'],
  ];
  for (const [words, want] of cases) it(`${words}：${want}`, () => expect(read(words)).toBe(want));
});

describe('全書標拼音', () => {
  it('每個字都標得到，標點不標；「一」「不」標本調', () => {
    let total = 0;
    for (const raw of raws) {
      const marks = annotatePinyin(raw, zhuyin);
      expect(marks).toHaveLength(raw.length);
      [...raw].forEach((ch, i) => {
        if (isHan(ch)) { expect(marks[i], raw).toMatch(PINYIN); total += 1; } else expect(marks[i]).toBeNull();
        if (ch === '不') expect(marks[i]).toBe('bù');
        if (ch === '一') expect(marks[i]).toBe('yī');
      });
    }
    expect(total).toBe(ALL_HAN);
  });
});

describe('註解裡的讀音補上拼音', () => {
  it('幾種寫法', () => {
    expect(noteWithPinyin('梵語的音譯，讀作ㄅㄛ ㄖㄜˇ，意思是智慧。')).toBe('梵語的音譯，讀作ㄅㄛ ㄖㄜˇ（bō rě），意思是智慧。');
    expect(noteWithPinyin('惡，音ㄨˋ，討厭的意思')).toBe('惡，音ㄨˋ（wù），討厭的意思');
    expect(noteWithPinyin('沒有寫注音的不動。')).toBe('沒有寫注音的不動。');
  });
  it('書裡寫了注音的每一處都補得到，沒有漏掉的寫法', () => {
    const texts = JSON.stringify([book.chapters, book.glossary, book.daily, book.match, book.land]);
    const runs = (s) => (s.match(/[ㄅ-ㄩ˙ˊˇˋ]+(?: [ㄅ-ㄩ˙ˊˇˋ]+)*/g) || []).length;
    expect(runs(texts)).toBeGreaterThan(0);
    expect((noteWithPinyin(texts).match(/[ㄅ-ㄩˊˇˋ]（[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü ]+）/g) || []).length).toBe(runs(texts));
  });
});

describe('「標音」三選一', () => {
  let root; let app; let storage;
  function boot({ saved } = {}) {
    app?.destroy();
    window.location.hash = '';
    document.body.textContent = '';
    root = document.body.appendChild(document.createElement('div'));
    storage = memoryStorage(saved ? { [PREFS_KEY]: JSON.stringify(saved) } : {});
    app = createApp({
      root, book, zhuyin, store: createStore(memoryStorage()), daily: createDaily(memoryStorage()),
      speech: createSpeech({ synth: undefined, Utterance: undefined }), prefs: createPrefs(storage), win: window,
    });
    app.render();
    app.go('ch/2');
  }
  const $ = (sel) => root.querySelector(sel);
  const btn = (m) => $(`[data-action="marks-${m}"]`);
  const pressed = () => ['off', 'zhuyin', 'pinyin'].filter((m) => btn(m)?.getAttribute('aria-pressed') === 'true');
  const marksOf = (node) => [...node.querySelectorAll('.raw rt')].map((n) => n.textContent);
  const bare = (node) => { const c = node.cloneNode(true); c.querySelectorAll('rt').forEach((rt) => rt.remove()); return c.textContent; };
  beforeEach(() => boot());
  afterEach(() => { app.destroy(); app = null; });

  it('關、注音、拼音，永遠只有一個是選著的；經文頁預設是關', () => {
    expect($('.marks').getAttribute('aria-label')).toBe('標音');
    expect($('.marks-label').textContent).toBe('標音');
    expect(pressed()).toEqual(['off']);
    btn('pinyin').click();
    expect(pressed()).toEqual(['pinyin']);
    expect(marksOf($('.sutra')).slice(0, 5)).toEqual(['guān', 'zì', 'zài', 'pú', 'sà']);
    expect($('.sutra').classList.contains('pinyin-on')).toBe(true);
    expect($('.sutra').classList.contains('zhuyin-on')).toBe(false);
    btn('zhuyin').click();
    expect(pressed()).toEqual(['zhuyin']);
    expect(marksOf($('.sutra'))[0]).toBe('ㄍㄨㄢ');
    expect($('.sutra').classList.contains('pinyin-on')).toBe(false);
    btn('off').click();
    expect(pressed()).toEqual(['off']);
    expect(root.querySelectorAll('ruby')).toHaveLength(0);
  });
  it('正在用的那一種再按一次，也是關掉', () => {
    btn('pinyin').click();
    btn('pinyin').click();
    expect(pressed()).toEqual(['off']);
    expect(root.querySelectorAll('ruby')).toHaveLength(0);
  });
  it('每一頁都標得到，拿掉拼音原文一字不差；換頁記得', () => {
    btn('pinyin').click();
    let total = 0;
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect(pressed()).toEqual(['pinyin']);
      root.querySelectorAll('.sutra .raw').forEach((n, i) => {
        const { raw } = ch.items[i];
        expect(marksOf({ querySelectorAll: () => n.querySelectorAll('ruby.py > rt > .py-text') })).toEqual(annotatePinyin(raw, zhuyin).filter(Boolean));
        expect(bare(n)).toBe(raw);
        total += n.querySelectorAll('ruby.py').length;
      });
    }
    expect(total).toBe(ALL_HAN);
    expect(JSON.parse(storage.getItem(PREFS_KEY))).toMatchObject({ v: 1, marks: 'pinyin' });
  });
  it('「全文讀誦」預設是注音；選過拼音的人，到這裡也是拼音', () => {
    app.go('read');
    expect(pressed()).toEqual(['zhuyin']);
    btn('pinyin').click();
    expect($('.read-text').classList.contains('pinyin-on')).toBe(true);
    expect(root.querySelectorAll('.read-line ruby.py')).toHaveLength(ALL_HAN);
    app.go('ch/3');
    expect(pressed()).toEqual(['pinyin']);
    app.go('read');
    expect(pressed()).toEqual(['pinyin']);
  });
  it('以前試讀時開著注音的人，進來還是注音', () => {
    boot({ saved: { v: 1, zhuyin: true, readPlain: false } });
    expect(pressed()).toEqual(['zhuyin']);
  });
  it('「僅供參考」的說明：開著標音才有一行小字；「關於本書」有完整的說明', () => {
    for (const route of ['ch/2', 'read']) {
      app.go(route);
      btn('off').click();
      expect($('.marks-note').hidden, route).toBe(true);
      for (const m of ['zhuyin', 'pinyin']) {
        btn(m).click();
        expect($('.marks-note').hidden, route).toBe(false);
        expect($('.marks-note').textContent).toBe('注音、拼音僅供參考。');
      }
    }
    app.go('ch/5');
    expect($('.marks-note').hidden).toBe(false);
    app.go('about');
    expect(root.textContent).toContain('注音和拼音僅供參考');
    expect(root.textContent).toContain('請以他們的讀法為準');
  });
  it('點「般若」，註解裡的讀音有注音也有拼音', () => {
    [...root.querySelectorAll('.term')].find((t) => t.textContent === '般若').click();
    expect($('.gloss-note:not([hidden])').textContent).toContain('讀作ㄅㄛ ㄖㄜˇ（bō rě）');
  });
  it('開著拼音，蓮花、難詞照常可以點；註解和白話不加拼音', () => {
    btn('pinyin').click();
    root.querySelector('.lamp').click();
    root.querySelector('.term').click();
    expect($('.plain').hidden).toBe(false);
    expect($('.gloss-note').hidden).toBe(false);
    expect([...root.querySelectorAll('ruby')].every((r) => r.closest('.raw'))).toBe(true);
  });
});

describe('拼音的樣式', () => {
  const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  it('定位寫在 rt 裡面的 .py-text，不寫在 rt（Safari 會忽略寫在 rt 上的定位）', () => {
    expect(css).toMatch(/\.raw \.py-text \{[^}]*position: absolute/);
    expect(css).not.toMatch(/\.py rt \{[^}]*position/);
  });
  it('開拼音時行距拉得比注音開，拼音才不會疊到上一行', () => {
    const height = (mode) => Number(css.match(new RegExp(`\\.${mode}-on \\.raw-line[^{]*\\{[^}]*line-height: ([\\d.]+)`))[1]);
    expect(height('pinyin')).toBeGreaterThan(height('zhuyin'));
  });
});
