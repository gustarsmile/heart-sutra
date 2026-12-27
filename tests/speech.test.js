import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { pickVoice, createSpeech, toSpoken } from '../js/speech.js';

// 假的 speechSynthesis：speak 只記錄，不自動播完；用 finish(i)／fail(i) 手動觸發事件
function fakeSynth(voices = [{ lang: 'zh-TW', name: 'Mei-Jia' }]) {
  const spoken = [];
  return {
    spoken,
    cancelled: 0,
    getVoices: () => voices,
    speak(u) { spoken.push(u); },
    cancel() { this.cancelled += 1; },
    start(i) { spoken[i].onstart?.(); },
    finish(i) { spoken[i].onend?.(); },
    fail(i) { spoken[i].onerror?.(); },
  };
}
class FakeUtterance { constructor(text) { this.text = text; } }

describe('pickVoice', () => {
  it('優先台灣中文', () => {
    const v = pickVoice([{ lang: 'en-US' }, { lang: 'zh-CN', name: 'a' }, { lang: 'zh-TW', name: 'b' }]);
    expect(v.name).toBe('b');
  });
  it('lang 寫成 zh_TW、大小寫不同、或 cmn-Hant-TW 也認得', () => {
    expect(pickVoice([{ lang: 'zh_TW', name: 'x' }]).name).toBe('x');
    expect(pickVoice([{ lang: 'ZH-tw', name: 'y' }]).name).toBe('y');
    expect(pickVoice([{ lang: 'zh-CN', name: 'n' }, { lang: 'cmn-Hant-TW', name: 'z' }]).name).toBe('z');
  });
  it('沒有台灣中文就用其他國語語音', () => {
    expect(pickVoice([{ lang: 'en-US' }, { lang: 'zh-CN', name: 'a' }]).name).toBe('a');
  });
  it('粵語不拿來唸（讀音差太多）', () => {
    expect(pickVoice([{ lang: 'zh-HK', name: 'c' }, { lang: 'yue-HK', name: 'd' }])).toBeNull();
  });
  it('沒有中文語音 → null', () => {
    expect(pickVoice([{ lang: 'en-US' }])).toBeNull();
    expect(pickVoice([])).toBeNull();
    expect(pickVoice(undefined)).toBeNull();
  });
});

// 瀏覽器內建的語音會把「般若」唸成「班弱」（2026-12-25 用 Windows 的台灣語音實測），所以送出去之前換成同音字
describe('toSpoken：送給語音引擎唸的寫法', () => {
  it('「般若」換成同音的「波惹」，其他字都不動', () => {
    expect(toSpoken('行深般若波羅蜜多時，')).toBe('行深波惹波羅蜜多時，');
    expect(toSpoken('依般若波羅蜜多故，般若')).toBe('依波惹波羅蜜多故，波惹');
    expect(toSpoken('心無罣礙；')).toBe('心無罣礙；');
  });
  // 2026-12-27 書的主人：受想行識、眼耳鼻舌身意這些，唸的時候中間不要停頓
  it('頓號拿掉，並列的詞一口氣唸過去；逗號、分號照樣停', () => {
    expect(toSpoken('受、想、行、識，亦復如是。')).toBe('受想行識，亦復如是。');
    expect(toSpoken('無眼、耳、鼻、舌、身、意；')).toBe('無眼耳鼻舌身意；');
  });
  // 2026-12-27 書的主人用手機聽：「無智亦無得」的「得」又短又小聲，被當成「跑得快」的輕聲「得」
  it('「得」換成同音的「德」，才不會被唸成輕聲；經文裡的「得」全部都唸ㄉㄜˊ，所以整個換沒有問題', () => {
    expect(toSpoken('無智亦無得。')).toBe('無智亦無德。');
    expect(toSpoken('以無所得故，')).toBe('以無所德故，');
    expect(toSpoken('得阿耨多羅三藐三菩提。')).toBe('德阿耨多羅三藐三菩提。');
    const chapters = JSON.parse(readFileSync('js/data/chapters.json', 'utf8'));
    const de = chapters.flatMap((c) => c.items).filter((it) => it.raw.includes('得'));
    expect(de.map((it) => it.raw)).toHaveLength(3); // 只有上面這三處；經文多了別的「得」，要先確認讀音
  });
  it('只換送去唸的，書上的字不換：資料裡沒有「波惹」', () => {
    for (const f of ['chapters', 'glossary', 'match', 'daily', 'land']) expect(readFileSync(`js/data/${f}.json`, 'utf8'), f).not.toContain('波惹');
  });
});

describe('createSpeech', () => {
  it('瀏覽器不支援 → supported 為 false，speak／stop 不做事也不丟例外', () => {
    const s = createSpeech({ synth: undefined, Utterance: undefined });
    expect(s.supported).toBe(false);
    expect(() => { s.speak(['一句']); s.stop(); }).not.toThrow();
    expect(s.isSpeaking()).toBe(false);
    expect(s.hasVoice()).toBe(false);
    expect(s.voicesLoaded()).toBe(false);
  });
  it('一句一句依序排進佇列，用台灣中文語音、放慢一點', () => {
    const synth = fakeSynth();
    const s = createSpeech({ synth, Utterance: FakeUtterance });
    expect(s.supported).toBe(true);
    s.speak(['第一句。', '第二句。', '第三句。']);
    expect(synth.spoken.map((u) => u.text)).toEqual(['第一句。', '第二句。', '第三句。']);
    for (const u of synth.spoken) {
      expect(u.lang).toBe('zh-TW');
      expect(u.voice.name).toBe('Mei-Jia');
      expect(u.rate).toBeLessThan(1);
    }
    expect(s.isSpeaking()).toBe(true);
  });
  it('中間的句子唸完不算結束；最後一句唸完才呼叫 onEnd', () => {
    const synth = fakeSynth();
    const s = createSpeech({ synth, Utterance: FakeUtterance });
    let ended = 0;
    s.speak(['一。', '二。'], { onEnd: () => { ended += 1; } });
    synth.finish(0);
    expect(ended).toBe(0);
    expect(s.isSpeaking()).toBe(true);
    synth.finish(1);
    expect(ended).toBe(1);
    expect(s.isSpeaking()).toBe(false);
  });
  it('唸到第幾句就通知第幾句（全文讀誦用來把那一句亮起來）', () => {
    const synth = fakeSynth();
    const s = createSpeech({ synth, Utterance: FakeUtterance });
    const at = [];
    s.speak(['一。', '二。', '三。'], { onStart: (i) => at.push(i) });
    synth.start(0);
    synth.start(1);
    expect(at).toEqual([0, 1]);
    s.stop();
    synth.start(2); // 停止之後才晚到的事件不算
    expect(at).toEqual([0, 1]);
  });
  it('stop 會中斷並通知一次；被取消的句子晚到的事件不會再通知', () => {
    const synth = fakeSynth();
    const s = createSpeech({ synth, Utterance: FakeUtterance });
    let ended = 0;
    s.speak(['一。', '二。', '三。'], { onEnd: () => { ended += 1; } });
    s.stop();
    expect(synth.cancelled).toBeGreaterThan(0);
    expect(s.isSpeaking()).toBe(false);
    expect(ended).toBe(1);
    synth.finish(2); // 晚到的 onend
    synth.fail(0); // 晚到的 onerror（瀏覽器取消時會發 interrupted）
    expect(ended).toBe(1);
  });
  it('唸到一半再按一次 speak：先停掉舊的，從新的開始；舊句子的事件不影響新的', () => {
    const synth = fakeSynth();
    const s = createSpeech({ synth, Utterance: FakeUtterance });
    let oldEnded = 0; let newEnded = 0;
    s.speak(['舊一。', '舊二。'], { onEnd: () => { oldEnded += 1; } });
    s.speak(['新一。'], { onEnd: () => { newEnded += 1; } });
    expect(oldEnded).toBe(1);
    expect(synth.spoken.at(-1).text).toBe('新一。');
    synth.finish(1); // 舊的最後一句晚到的 onend
    expect(newEnded).toBe(0);
    expect(s.isSpeaking()).toBe(true);
    synth.finish(2);
    expect(newEnded).toBe(1);
  });
  it('沒有中文語音時 hasVoice 為 false；語音清單還沒載入時 voicesLoaded 為 false', () => {
    const en = createSpeech({ synth: fakeSynth([{ lang: 'en-US', name: 'Sam' }]), Utterance: FakeUtterance });
    expect(en.voicesLoaded()).toBe(true);
    expect(en.hasVoice()).toBe(false);
    const empty = createSpeech({ synth: fakeSynth([]), Utterance: FakeUtterance });
    expect(empty.voicesLoaded()).toBe(false);
  });
  it('語音清單是空的（Android Chrome 常見）照樣能唸，只是不指定 voice', () => {
    const synth = fakeSynth([]);
    const s = createSpeech({ synth, Utterance: FakeUtterance });
    s.speak(['一。']);
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0].voice).toBeUndefined();
    expect(synth.spoken[0].lang).toBe('zh-TW');
  });
  it('空的句子清單不做事', () => {
    const synth = fakeSynth();
    const s = createSpeech({ synth, Utterance: FakeUtterance });
    s.speak([]);
    s.speak(['', null]);
    expect(synth.spoken).toHaveLength(0);
    expect(s.isSpeaking()).toBe(false);
  });
  it('出錯（onerror）時收尾並取消剩下的，不會卡在「唸誦中」', () => {
    const synth = fakeSynth();
    const s = createSpeech({ synth, Utterance: FakeUtterance });
    let ended = 0;
    s.speak(['一。', '二。'], { onEnd: () => { ended += 1; } });
    synth.fail(0);
    expect(s.isSpeaking()).toBe(false);
    expect(ended).toBe(1);
    expect(synth.cancelled).toBeGreaterThan(0);
  });
  it('synth.speak 丟例外也不會往外丟', () => {
    const synth = fakeSynth();
    synth.speak = () => { throw new Error('not allowed'); };
    const s = createSpeech({ synth, Utterance: FakeUtterance });
    expect(() => s.speak(['一。'])).not.toThrow();
    expect(s.isSpeaking()).toBe(false);
  });
});

describe('createSpeech：唸完再唸一遍（onRound）', () => {
  function setup(answers) {
    const synth = fakeSynth();
    const s = createSpeech({ synth, Utterance: FakeUtterance });
    const log = [];
    s.speak(['一。', '二。'], {
      onRound: () => { log.push('round'); return answers.shift(); },
      onEnd: () => log.push('end'),
      onStart: (i) => log.push(i),
    });
    return { synth, s, log };
  }
  it('最後一句唸完問一次：說要就從頭再唸，說不要才結束', () => {
    const { synth, s, log } = setup([true, false]);
    synth.finish(0);
    expect(log).toEqual([]);
    synth.finish(1);
    expect(log).toEqual(['round']);
    expect(s.isSpeaking()).toBe(true);
    expect(synth.spoken.map((u) => u.text)).toEqual(['一。', '二。', '一。', '二。']);
    synth.start(2);
    synth.finish(3);
    expect(log).toEqual(['round', 0, 'round', 'end']);
    expect(s.isSpeaking()).toBe(false);
    expect(synth.spoken).toHaveLength(4);
  });
  it('中途停止、出錯，都不算唸完一遍', () => {
    const a = setup([true]);
    a.s.stop();
    a.synth.finish(1);
    expect(a.log).toEqual(['end']);
    const b = setup([true]);
    b.synth.fail(1);
    b.synth.finish(1);
    expect(b.log).toEqual(['end']);
  });
  it('第二遍唸到一半按停止，就停下來', () => {
    const { synth, s, log } = setup([true, true]);
    synth.finish(1);
    s.stop();
    synth.finish(3);
    expect(log).toEqual(['round', 'end']);
    expect(synth.spoken).toHaveLength(4);
  });
  it('問的時候就被停掉（例如剛好翻頁）：不會又唸起來', () => {
    const synth = fakeSynth();
    const s = createSpeech({ synth, Utterance: FakeUtterance });
    s.speak(['一。'], { onRound: () => { s.stop(); return true; } });
    synth.finish(0);
    expect(synth.spoken).toHaveLength(1);
    expect(s.isSpeaking()).toBe(false);
  });
});

describe('pickVoice：Android 的語言標記', () => {
  it('zh_TW_#Hant 認得出是台灣中文，而且優先於排在前面的 zh_CN_#Hans', () => {
    const v = pickVoice([{ lang: 'zh_CN_#Hans', name: 'cn' }, { lang: 'zh_TW_#Hant', name: 'tw' }]);
    expect(v.name).toBe('tw');
  });
  it('zh-TW-x-variant 這類帶尾巴的寫法也算台灣中文', () => {
    expect(pickVoice([{ lang: 'zh-CN', name: 'cn' }, { lang: 'zh-TW-x-twn', name: 'tw' }]).name).toBe('tw');
  });
  it('不會把別的地區誤認成台灣（zh-TWX 不是 zh-TW）', () => {
    expect(pickVoice([{ lang: 'zh-CN', name: 'cn' }, { lang: 'zh-twx', name: 'odd' }]).name).toBe('cn');
  });
});
