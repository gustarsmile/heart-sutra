// 「一」「不」的變調，以及書裡實際顯示的讀音（2026-12-25 定稿；書的主人還沒有逐條看過，
// 看過之後若有改動，這裡的期望值要跟著改，並在 README「注音」一節記下是誰、什麼時候定的）
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { annotate, applySandhi, annotateForDisplay } from '../js/zhuyin.js';

const zhuyin = JSON.parse(readFileSync(new URL('../js/data/zhuyin.json', import.meta.url), 'utf8'));
const chapters = JSON.parse(readFileSync(new URL('../js/data/chapters.json', import.meta.url), 'utf8'));
const allRaw = chapters.flatMap((c) => c.items.map((i) => i.raw));

// 找出全書裡含有這幾個字的那一段，回傳這幾個字顯示時的讀音
function shown(phrase) {
  const raw = allRaw.find((r) => r.includes(phrase));
  expect(raw, `原文裡找不到「${phrase}」`).toBeTruthy();
  const at = [...raw].join('').indexOf(phrase);
  const offset = [...raw.slice(0, at)].length;
  return annotateForDisplay(raw, zhuyin).slice(offset, offset + [...phrase].length).join(' ');
}

describe('applySandhi：只改「一」「不」，照課本的標法', () => {
  it('「不」在四聲前面讀二聲，其他時候不變', () => {
    expect(applySandhi('不當', ['ㄅㄨˋ', 'ㄉㄤˋ'])).toEqual(['ㄅㄨˊ', 'ㄉㄤˋ']);
    expect(applySandhi('不欺', ['ㄅㄨˋ', 'ㄑㄧ'])).toEqual(['ㄅㄨˋ', 'ㄑㄧ']);
    expect(applySandhi('不仁', ['ㄅㄨˋ', 'ㄖㄣˊ'])).toEqual(['ㄅㄨˋ', 'ㄖㄣˊ']);
    expect(applySandhi('不履', ['ㄅㄨˋ', 'ㄌㄩˇ'])).toEqual(['ㄅㄨˋ', 'ㄌㄩˇ']);
  });

  it('「一」在四聲前面讀二聲，在一二三聲前面讀四聲', () => {
    expect(applySandhi('一日', ['ㄧ', 'ㄖˋ'])).toEqual(['ㄧˊ', 'ㄖˋ']);
    expect(applySandhi('一千', ['ㄧ', 'ㄑㄧㄢ'])).toEqual(['ㄧˋ', 'ㄑㄧㄢ']);
    expect(applySandhi('一年', ['ㄧ', 'ㄋㄧㄢˊ'])).toEqual(['ㄧˋ', 'ㄋㄧㄢˊ']);
    expect(applySandhi('一起', ['ㄧ', 'ㄑㄧˇ'])).toEqual(['ㄧˋ', 'ㄑㄧˇ']);
    expect(applySandhi('一百', ['ㄧ', 'ㄅㄞˇ'])).toEqual(['ㄧˋ', 'ㄅㄞˇ']);
  });

  it('「一十」的「一」是數字裡十位上的一，讀本調（和「一百」「一千」不同）', () => {
    expect(applySandhi('一十七世', ['ㄧ', 'ㄕˊ', 'ㄑㄧ', 'ㄕˋ'])).toEqual(['ㄧ', 'ㄕˊ', 'ㄑㄧ', 'ㄕˋ']);
    expect(applySandhi('一十', ['ㄧ', 'ㄕˊ'])).toEqual(['ㄧ', 'ㄕˊ']);
    // 例外只認「十」這個字，不是認二聲：別的二聲字前面照樣變調
    expect(applySandhi('一時', ['ㄧ', 'ㄕˊ'])).toEqual(['ㄧˋ', 'ㄕˊ']);
  });

  it('後面不是字（標點、句尾）就讀本調；不會動到別的字，也不會改到傳進來的陣列', () => {
    expect(applySandhi('不，當', ['ㄅㄨˋ', null, 'ㄉㄤˋ'])).toEqual(['ㄅㄨˋ', null, 'ㄉㄤˋ']);
    expect(applySandhi('一', ['ㄧ'])).toEqual(['ㄧ']);
    expect(applySandhi('第一', ['ㄉㄧˋ', 'ㄧ'])).toEqual(['ㄉㄧˋ', 'ㄧ']);
    const base = ['ㄅㄨˋ', 'ㄉㄤˋ'];
    applySandhi('不當', base);
    expect(base).toEqual(['ㄅㄨˋ', 'ㄉㄤˋ']);
  });

  it('連續兩個字都要變的時候，看的是後一個字的本調', () => {
    expect(applySandhi('一不', ['ㄧ', 'ㄅㄨˋ'])).toEqual(['ㄧˊ', 'ㄅㄨˋ']);
  });
});

describe('書裡實際顯示的讀音', () => {
  it('annotate 仍然回傳本調（資料和辭典查證用），顯示用的才變調', () => {
    const raw = allRaw.find((r) => r.includes('不垢不淨'));
    expect(annotate(raw, zhuyin).filter((r) => r === 'ㄅㄨˋ')).toHaveLength(2);
    expect(annotateForDisplay(raw, zhuyin)).not.toContain('ㄅㄨˋ');
    expect(annotateForDisplay(raw, zhuyin)).toHaveLength([...raw].length);
  });

  it('「不」照變調顯示：四聲前面讀二聲，其餘讀本調', () => {
    expect(shown('色不異空')).toBe('ㄙㄜˋ ㄅㄨˊ ㄧˋ ㄎㄨㄥ');
    expect(shown('空不異色')).toBe('ㄎㄨㄥ ㄅㄨˊ ㄧˋ ㄙㄜˋ');
    expect(shown('不生不滅')).toBe('ㄅㄨˋ ㄕㄥ ㄅㄨˊ ㄇㄧㄝˋ');
    expect(shown('不垢不淨')).toBe('ㄅㄨˊ ㄍㄡˋ ㄅㄨˊ ㄐㄧㄥˋ');
    expect(shown('不增不減')).toBe('ㄅㄨˋ ㄗㄥ ㄅㄨˋ ㄐㄧㄢˇ');
    expect(shown('真實不虛')).toBe('ㄓㄣ ㄕˊ ㄅㄨˋ ㄒㄩ');
  });

  it('全書的兩個「一」都在「一切」裡，讀二聲', () => {
    expect(allRaw.join('').split('一').length - 1).toBe(2);
    expect(shown('度一切苦厄')).toBe('ㄉㄨˋ ㄧˊ ㄑㄧㄝˋ ㄎㄨˇ ㄜˋ');
    expect(shown('能除一切苦')).toBe('ㄋㄥˊ ㄔㄨˊ ㄧˊ ㄑㄧㄝˋ ㄎㄨˇ');
  });

  it('三處人工判斷（不讀辭典列的第一個讀音）：般若、空相、阿耨多羅', () => {
    expect(shown('般若')).toBe('ㄅㄛ ㄖㄜˇ');
    expect(shown('空相')).toBe('ㄎㄨㄥ ㄒㄧㄤˋ');
    expect(shown('阿耨多羅')).toBe('ㄚ ㄋㄡˋ ㄉㄨㄛ ㄌㄨㄛˊ');
    expect(Object.keys(zhuyin.phrases).sort()).toEqual(['空相', '般若', '阿耨多羅'].sort());
  });
});
