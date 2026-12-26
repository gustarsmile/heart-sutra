import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk, loadZhuyinFromDisk, fetchJsonFromDisk } from './helpers/loadBook.js';
import { annotate, defaultReading, isHan, isSyllable, splitReadings, splitSyllable, loadZhuyin } from '../js/zhuyin.js';

const { chapters, glossary } = loadBookFromDisk();
const zhuyin = loadZhuyinFromDisk();

// 全書的原文：每一小句（一朵蓮花）是一筆（注音是一筆一筆標的，詞句不會跨筆）
const blocks = chapters.flatMap((ch) => ch.items.map((t) => ({ id: ch.id, raw: t.raw, terms: t.terms || [] })));
const fullText = blocks.map((b) => b.raw).join('');
const hanOf = (s) => [...s].filter(isHan);

describe('isSyllable：合法的注音音節寫法', () => {
  it('一聲不標調；二三四聲的調號寫在後面；輕聲的「˙」寫在前面', () => {
    for (const ok of ['ㄊㄞˋ', 'ㄕㄤˋ', 'ㄩㄝ', 'ㄓ', 'ㄦˊ', 'ㄧ', 'ㄨˋ', 'ㄩˇ', 'ㄓㄨㄤ', 'ㄒㄩㄥ', 'ㄋㄩˇ', 'ㄜˋ', 'ㄧㄡˋ', '˙ㄉㄜ', '˙ㄗ']) {
      expect(isSyllable(ok), ok).toBe(true);
    }
  });
  it('不合規定的寫法都不收', () => {
    const bad = [
      '', ' ', 'ㄊㄞ4', 'tai', '太',
      'ˋㄊㄞ',       // 調號寫在前面
      'ㄉㄜ˙',       // 輕聲的點寫在後面
      '˙ㄉㄜˋ',      // 輕聲又標調
      'ㄊㄞˉ',       // 一聲不標
      'ㄊㄞˋˋ', 'ˊ', '˙',
      'ㄊㄞˋ ㄕㄤˋ', // 兩個音節
      'ㄅㄆ', 'ㄚㄧ', 'ㄧㄨ', 'ㄅ', // 聲母、介音、韻母的順序或組合不對
      'ㄊㄞ`', 'ㄊㄞˋ ',
    ];
    for (const s of bad) expect(isSyllable(s), JSON.stringify(s)).toBe(false);
  });
});

describe('splitSyllable：把一個音拆成直式注音要排的三部分', () => {
  it('符號（聲母、介音、韻母）、調號、輕聲的點各自分開', () => {
    expect(splitSyllable('ㄋㄧˇ')).toEqual({ dot: false, symbols: ['ㄋ', 'ㄧ'], tone: 'ˇ' });
    expect(splitSyllable('ㄓㄨㄤˋ')).toEqual({ dot: false, symbols: ['ㄓ', 'ㄨ', 'ㄤ'], tone: 'ˋ' });
    expect(splitSyllable('ㄖㄣˊ')).toEqual({ dot: false, symbols: ['ㄖ', 'ㄣ'], tone: 'ˊ' });
    expect(splitSyllable('ㄓ')).toEqual({ dot: false, symbols: ['ㄓ'], tone: '' });   // 一聲不標
    expect(splitSyllable('˙ㄉㄜ')).toEqual({ dot: true, symbols: ['ㄉ', 'ㄜ'], tone: '' }); // 輕聲
  });
});

describe('annotate：把一段原文的每個字標上讀音', () => {
  const sample = {
    chars: { 好: 'ㄏㄠˇ', 侵: 'ㄑㄧㄣ', 奪: 'ㄉㄨㄛˊ', 易: 'ㄧˋ', 以: 'ㄧˇ', 惡: 'ㄜˋ' },
    phrases: { 好侵好奪: 'ㄏㄠˋ ㄑㄧㄣ ㄏㄠˋ ㄉㄨㄛˊ', 惡之: 'ㄨˋ ㄓ', 皆惡之: 'ㄐㄧㄝ ㄨˋ ㄓ' },
  };
  it('回傳和原文一樣長的陣列：漢字是讀音，標點是 null', () => {
    expect(annotate('以惡易好，', sample)).toEqual(['ㄧˇ', 'ㄜˋ', 'ㄧˋ', 'ㄏㄠˇ', null]);
  });
  it('詞句裡的讀法優先於單字的預設讀音', () => {
    expect(annotate('好侵好奪；', sample)).toEqual(['ㄏㄠˋ', 'ㄑㄧㄣ', 'ㄏㄠˋ', 'ㄉㄨㄛˊ', null]);
  });
  it('兩個詞句都對得上時，長的優先', () => {
    expect(annotate('皆惡之，', sample)).toEqual(['ㄐㄧㄝ', 'ㄨˋ', 'ㄓ', null]);
    expect(annotate('惡之', sample)).toEqual(['ㄨˋ', 'ㄓ']);
  });
  it('查不到讀音的漢字是 null（不會亂標）', () => {
    expect(annotate('好人', sample)).toEqual(['ㄏㄠˇ', null]);
  });
  it('讀音數目和字數對不上的詞句不採用', () => {
    expect(annotate('好侵', { chars: sample.chars, phrases: { 好侵: 'ㄏㄠˋ' } })).toEqual(['ㄏㄠˇ', 'ㄑㄧㄣ']);
  });
  it('沒有 phrases 也能用；空字串回空陣列', () => {
    expect(annotate('好', { chars: sample.chars })).toEqual(['ㄏㄠˇ']);
    expect(annotate('', sample)).toEqual([]);
  });
  it('單音字放在 chars、破音字的預設讀音放在 poly，兩邊都查得到', () => {
    const split = { chars: { 以: 'ㄧˇ', 易: 'ㄧˋ' }, poly: { 惡: 'ㄜˋ', 好: 'ㄏㄠˇ' }, phrases: { 好侵: 'ㄏㄠˋ ㄑㄧㄣ' } };
    expect(annotate('以惡易好，', split)).toEqual(['ㄧˇ', 'ㄜˋ', 'ㄧˋ', 'ㄏㄠˇ', null]);
    expect(defaultReading(split, '惡')).toBe('ㄜˋ');
    expect(defaultReading(split, '以')).toBe('ㄧˇ');
    expect(defaultReading(split, '人')).toBeNull();
  });
});

describe('loadZhuyin', () => {
  it('讀 js/data/zhuyin.json', async () => {
    const asked = [];
    const data = await loadZhuyin(async (p) => { asked.push(p); return fetchJsonFromDisk(p); });
    expect(asked).toEqual(['js/data/zhuyin.json']);
    expect(data).toEqual(zhuyin);
  });
  it('讀不到、或內容不是預期的形狀：回 null（書照樣能讀，只是沒有注音開關）', async () => {
    expect(await loadZhuyin(async () => { throw new Error('404'); })).toBeNull();
    for (const junk of [null, 'x', [], {}, { chars: 'x' }, { chars: [] }]) {
      expect(await loadZhuyin(async () => junk), JSON.stringify(junk)).toBeNull();
    }
  });
});

describe('zhuyin.json 的形狀', () => {
  it('三個部分：chars（單音字）、poly（破音字的預設讀音）、phrases（破音字在特定詞句裡的讀法）', () => {
    expect(Object.keys(zhuyin).sort()).toEqual(['chars', 'phrases', 'poly']);
  });
  it('chars、poly：鍵是一個漢字，值是一個合法的注音音節', () => {
    for (const [ch, reading] of [...Object.entries(zhuyin.chars), ...Object.entries(zhuyin.poly)]) {
      expect([...ch], ch).toHaveLength(1);
      expect(isHan(ch), ch).toBe(true);
      expect(isSyllable(reading), `${ch} ${reading}`).toBe(true);
    }
  });
  it('一個字只放一邊：不會同時出現在 chars 和 poly', () => {
    expect(Object.keys(zhuyin.poly).filter((ch) => ch in zhuyin.chars)).toEqual([]);
  });
  it('chars 加 poly 正好是全文用到的字：不缺、也不多', () => {
    const used = [...new Set(hanOf(fullText))];
    const listed = [...Object.keys(zhuyin.chars), ...Object.keys(zhuyin.poly)];
    expect(used).toHaveLength(117);
    expect(used.filter((ch) => !listed.includes(ch)), '沒有讀音的字').toEqual([]);
    expect(listed.filter((ch) => !used.includes(ch)), '全文沒有用到的字').toEqual([]);
  });
  it('phrases 改的都是破音字：詞句裡和預設讀音不同的字，一定列在 poly', () => {
    for (const [phrase, value] of Object.entries(zhuyin.phrases)) {
      const readings = splitReadings(value);
      [...phrase].forEach((ch, i) => {
        if (defaultReading(zhuyin, ch) !== readings[i]) expect(ch in zhuyin.poly, `「${phrase}」的「${ch}」`).toBe(true);
      });
    }
  });
  it('phrases：鍵全是漢字（至少兩個字），讀音用空白分開、一字一音，每個都是合法的音節', () => {
    for (const [phrase, value] of Object.entries(zhuyin.phrases)) {
      const chars = [...phrase];
      expect(chars.length, phrase).toBeGreaterThanOrEqual(2);
      expect(chars.every(isHan), phrase).toBe(true);
      const readings = splitReadings(value);
      expect(readings, phrase).toHaveLength(chars.length);
      for (const r of readings) expect(isSyllable(r), `${phrase} ${r}`).toBe(true);
    }
  });
  it('phrases 的每個鍵都真的出現在原文裡（在同一段或同一列之內）', () => {
    for (const phrase of Object.keys(zhuyin.phrases)) {
      expect(blocks.some((b) => b.raw.includes(phrase)), `原文裡找不到「${phrase}」`).toBe(true);
    }
  });
  it('phrases 的每一條都是真的在改讀音：至少有一個字和預設讀音不同', () => {
    for (const [phrase, value] of Object.entries(zhuyin.phrases)) {
      const readings = splitReadings(value);
      const changed = [...phrase].filter((ch, i) => defaultReading(zhuyin, ch) !== readings[i]);
      expect(changed.length, `「${phrase}」和預設讀音完全一樣，不必列`).toBeGreaterThan(0);
    }
  });
  it('phrases 的每一條都有用到（沒有被更長的詞句整個蓋掉）', () => {
    const hit = new Set();
    for (const b of blocks) {
      const marks = annotate(b.raw, zhuyin);
      for (const [phrase, value] of Object.entries(zhuyin.phrases)) {
        const readings = splitReadings(value);
        for (let at = b.raw.indexOf(phrase); at !== -1; at = b.raw.indexOf(phrase, at + 1)) {
          if (readings.every((r, k) => marks[at + k] === r)) hit.add(phrase);
        }
      }
    }
    expect(Object.keys(zhuyin.phrases).filter((p) => !hit.has(p)), '沒有用到的詞句').toEqual([]);
  });
});

describe('全書標音', () => {
  it('每一段、每一列的每個漢字都標得到音，標點不標；一字一音，數量相符', () => {
    let total = 0;
    for (const b of blocks) {
      const chars = [...b.raw];
      const marks = annotate(b.raw, zhuyin);
      expect(marks, b.raw).toHaveLength(chars.length);
      chars.forEach((ch, i) => {
        if (isHan(ch)) expect(isSyllable(marks[i] ?? ''), `${b.id}｜${b.raw}｜${ch}`).toBe(true);
        else expect(marks[i], `${b.id}｜${b.raw}｜${ch}`).toBeNull();
      });
      total += marks.filter(Boolean).length;
    }
    expect(total).toBe(268); // 經題 8 個字＋正文 260 個字
  });

  it('原文都在基本的漢字區（一個字就是一個 UTF-16 單位，畫面上才能照位置對上）', () => {
    expect([...fullText]).toHaveLength(fullText.length);
  });

  // 註解裡已經寫了注音的字，同一處的注音必須一樣。註解的三種寫法：
  //   「騭」讀作ㄓˋ          指名詞條裡的某一個字
  //   憐憫。讀作ㄐㄧㄣ。      詞條是單字，說的就是那個字
  //   …臻，到。讀作ㄆㄧㄢˊ ㄓㄣ。  詞條是幾個字，讀音用空白分開、一字一音
  it('和 glossary.json 註解裡寫的注音一致', () => {
    const ZY = '[ㄅ-ㄩ˙ˊˇˋ]+';
    const checked = [];
    for (const b of blocks) {
      for (const key of b.terms) {
        const { term, note } = glossary[key];
        const at = b.raw.indexOf(term);
        const marks = annotate(b.raw, zhuyin);
        const named = [...note.matchAll(new RegExp(`「([㐀-鿿])」讀作(${ZY})`, 'g'))].map((m) => [m[1], m[2]]);
        const whole = note.match(new RegExp(`(?:^|[。，；])讀作(${ZY}(?: ${ZY})*)`));
        const readings = whole ? whole[1].split(' ') : [];
        const perChar = readings.length === [...term].length ? [...term].map((ch, i) => [ch, readings[i]]) : [];
        if (whole) expect(perChar.length, `${key}：「讀作」後面的讀音數目和詞條的字數不符`).toBeGreaterThan(0);
        for (const [ch, reading] of [...named, ...perChar]) {
          const offset = term.indexOf(ch);
          expect(offset, `${key}：註解寫了「${ch}」的注音，但詞條裡沒有這個字`).toBeGreaterThanOrEqual(0);
          expect(marks[at + offset], `${b.id}｜${b.raw}｜${key}：${ch}`).toBe(reading);
          checked.push(ch);
        }
      }
    }
    // 確定真的比到了：這本書只有「般若」的註解寫了注音
    for (const ch of ['般', '若']) expect(checked, ch).toContain(ch);
    // 沒有漏掉的：註解裡每一個「讀作」都被上面三種寫法認到了
    const written = Object.values(glossary).reduce((n, g) => n + (g.note.match(/讀作/g) || []).length, 0);
    const recognised = Object.values(glossary).reduce((n, g) => n
      + [...g.note.matchAll(new RegExp(`「[㐀-鿿]」讀作${ZY}`, 'g'))].length
      + (new RegExp(`(?:^|[。，；])讀作${ZY}`).test(g.note) ? 1 : 0), 0);
    expect(recognised).toBe(written);
  });
});

// 破音字的人工判斷：把最要緊的幾處釘住，之後改資料時不會不小心改掉。
// 每一處都有教育部辭典的詞條可查（般若、空相、阿耨多羅、遠離、顛倒、罣礙、涅槃、菩提、舍利子、揭諦）。
// 顯示時（含變調）的讀音另外釘在 tests/zhuyin-sandhi.test.js。
describe('破音字和梵語音譯在句子裡的讀法', () => {
  const readingsOf = (phrase) => {
    const b = blocks.find((x) => x.raw.includes(phrase));
    expect(b, `原文裡找不到「${phrase}」`).toBeTruthy();
    const at = b.raw.indexOf(phrase);
    return annotate(b.raw, zhuyin).slice(at, at + phrase.length).join(' ');
  };
  const cases = [
    ['般若波羅蜜多', 'ㄅㄛ ㄖㄜˇ ㄅㄛ ㄌㄨㄛˊ ㄇㄧˋ ㄉㄨㄛ'], // 不是ㄅㄢ ㄖㄨㄛˋ
    ['觀自在菩薩', 'ㄍㄨㄢ ㄗˋ ㄗㄞˋ ㄆㄨˊ ㄙㄚˋ'],
    ['行深', 'ㄒㄧㄥˊ ㄕㄣ'],
    ['照見', 'ㄓㄠˋ ㄐㄧㄢˋ'],
    ['度', 'ㄉㄨˋ'],
    ['苦厄', 'ㄎㄨˇ ㄜˋ'],
    ['舍利子', 'ㄕㄜˋ ㄌㄧˋ ㄗˇ'],
    ['亦復如是', 'ㄧˋ ㄈㄨˋ ㄖㄨˊ ㄕˋ'],
    ['諸法空相', 'ㄓㄨ ㄈㄚˇ ㄎㄨㄥ ㄒㄧㄤˋ'], // 「相」是樣子，不是「互相」
    ['空中', 'ㄎㄨㄥ ㄓㄨㄥ'],
    ['無意識界', 'ㄨˊ ㄧˋ ㄕˋ ㄐㄧㄝˋ'],
    ['亦無得', 'ㄧˋ ㄨˊ ㄉㄜˊ'],
    ['菩提薩埵', 'ㄆㄨˊ ㄊㄧˊ ㄙㄚˋ ㄉㄨㄛˇ'],
    ['罣礙', 'ㄍㄨㄚˋ ㄞˋ'],
    ['遠離顛倒', 'ㄩㄢˇ ㄌㄧˊ ㄉㄧㄢ ㄉㄠˇ'],
    ['究竟涅槃', 'ㄐㄧㄡˋ ㄐㄧㄥˋ ㄋㄧㄝˋ ㄆㄢˊ'],
    ['得阿耨多羅三藐三菩提', 'ㄉㄜˊ ㄚ ㄋㄡˋ ㄉㄨㄛ ㄌㄨㄛˊ ㄙㄢ ㄇㄧㄠˇ ㄙㄢ ㄆㄨˊ ㄊㄧˊ'], // 「阿」讀ㄚ：《重編》有「阿耨多羅」條
    ['故說', 'ㄍㄨˋ ㄕㄨㄛ'],
    ['咒曰', 'ㄓㄡˋ ㄩㄝ'],
    ['揭諦揭諦', 'ㄐㄧㄝ ㄉㄧˋ ㄐㄧㄝ ㄉㄧˋ'],
    ['波羅僧揭諦', 'ㄅㄛ ㄌㄨㄛˊ ㄙㄥ ㄐㄧㄝ ㄉㄧˋ'],
    ['菩提薩婆訶', 'ㄆㄨˊ ㄊㄧˊ ㄙㄚˋ ㄆㄛˊ ㄏㄜ'],
  ];
  for (const [phrase, readings] of cases) {
    it(`${phrase}：${readings}`, () => {
      expect(readingsOf(phrase)).toBe(readings);
    });
  }
  it('「般若」出現的每一處都讀ㄅㄛ ㄖㄜˇ', () => {
    let n = 0;
    for (const b of blocks) {
      const marks = annotate(b.raw, zhuyin);
      for (let at = b.raw.indexOf('般若'); at !== -1; at = b.raw.indexOf('般若', at + 1)) {
        expect(marks.slice(at, at + 2), b.raw).toEqual(['ㄅㄛ', 'ㄖㄜˇ']);
        n += 1;
      }
    }
    expect(n).toBe(6);
  });
});

describe('不載入外部資源', () => {
  it('style.css 沒有 @import，也沒有任何完整網址（字型、圖片都不從外面載）', () => {
    const css = readFileSync('css/style.css', 'utf8');
    expect(css).not.toMatch(/@import/);
    expect(css).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//);
  });
});

// Safari（iPhone 上的瀏覽器全都是 WebKit 核心）一律把 <rt> 當成 position: static：絕對定位寫在 rt 上會被忽略，
// 每個字的注音全疊到同一個地方（2026-11-29 手機上發現，桌機的 Chrome 看不出來）。所以定位放在 rt 裡面的 .zy
describe('注音的定位不寫在 <rt> 上', () => {
  const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sels: sel.split(',').map((x) => x.trim()), body }));
  it('選到 rt 本身的規則，都不設 position、top、right、bottom、left、transform', () => {
    const onRt = rules.filter((r) => r.sels.some((x) => /(^|[\s>+~])rt$/.test(x)));
    expect(onRt.length).toBeGreaterThan(0);
    for (const r of onRt) expect(r.body, r.sels.join(', ')).not.toMatch(/(^|[;\s])(position|top|right|bottom|left|transform)\s*:/);
  });
  it('絕對定位的是 rt 裡面的 .zy', () => {
    const zy = rules.filter((r) => r.sels.includes('.raw .zy'));
    expect(zy).toHaveLength(1);
    expect(zy[0].body).toMatch(/position:\s*absolute/);
  });
});

// Safari 只認 text-decoration 簡寫裡的「線」，連樣式一起寫（underline dotted）整條會被丟掉，底線就不見了；
// 要分開寫 text-decoration-line、text-decoration-style（2026-12-25 用 WebKit 看「看出處」時發現）
describe('底線的寫法', () => {
  it('text-decoration 簡寫只寫一個值', () => {
    const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const values = [...css.matchAll(/[;{\s]text-decoration:\s*([^;}]+)/g)].map((m) => m[1].trim());
    expect(values.length).toBeGreaterThan(0);
    for (const v of values) expect(v).toMatch(/^\S+$/);
  });
});

// 字型裡的 ˊˇˋ，墨水在字框裡的位置每套字型都不一樣（微軟正黑體在正中間；Noto Sans TC、蘋方偏左、偏上），
// 用字型排，iPhone 和 Android 上調號會壓在注音符號上（2026-11-29 手機上發現）。所以調號用 CSS 畫，每支手機都一樣
describe('調號用 CSS 畫，不靠字型', () => {
  const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sels: sel.split(',').map((x) => x.trim()), body }));
  it('.zy-tone 的字不畫出來，改用遮罩畫', () => {
    const tone = rules.filter((r) => r.sels.includes('.zy-tone'));
    expect(tone).toHaveLength(1);
    expect(tone[0].body).toMatch(/color:\s*transparent/);
    expect(tone[0].body).toMatch(/-webkit-mask:/);
    expect(tone[0].body).toMatch(/(^|[;\s])mask:/);
  });
  it('二、三、四聲各有自己的圖', () => {
    for (const no of [2, 3, 4]) {
      const r = rules.filter((x) => x.sels.includes(`.zy-tone[data-tone="${no}"]`));
      expect(r, `第 ${no} 聲`).toHaveLength(1);
      expect(r[0].body).toMatch(/--zy-mark:\s*url\("data:image\/svg\+xml,/);
    }
  });
});
