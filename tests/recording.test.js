import { describe, it, expect, vi } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { createRecording, loadReading } from '../js/recording.js';
import { loadBookFromDisk, fetchJsonFromDisk } from './helpers/loadBook.js';
import { fakeAudio } from './helpers/fakeAudio.js';

const reading = { file: 'a.mp3', seconds: 30, lines: [{ raw: '甲', at: 0.2 }, { raw: '乙', at: 5 }, { raw: '丙', at: 9.5 }] };
function setup(opts) {
  const fake = fakeAudio(opts);
  const awake = { on: vi.fn(), off: vi.fn() };
  const rec = createRecording({ reading, makeAudio: fake.makeAudio, awake });
  const log = [];
  const handlers = {
    onReady: () => log.push('ready'), onStart: (i) => log.push(i), onEnd: () => log.push('end'), onFail: () => log.push('fail'),
  };
  return { fake, awake, rec, log, handlers };
}

describe('錄音的資料（js/data/reading.json）', () => {
  const data = JSON.parse(readFileSync('js/data/reading.json', 'utf8'));
  it('每一句的字和經文一樣（不放頓號）、照順序；時間一句比一句晚', () => {
    const raws = loadBookFromDisk().chapters.flatMap((c) => c.items).map((it) => it.raw.replaceAll('、', ''));
    expect(data.lines.map((l) => l.raw)).toEqual(raws);
    data.lines.forEach((l, i) => { if (i) expect(l.at, l.raw).toBeGreaterThan(data.lines[i - 1].at + 1); });
    expect(data.lines.at(-1).at).toBeLessThan(data.seconds);
  });
  it('聲音檔在，長度和資料寫的一樣（64 kbps），不要太大', () => {
    const { size } = statSync(data.file);
    expect(Math.abs((size * 8) / 64000 - data.seconds)).toBeLessThan(1);
    expect(size).toBeLessThan(1.3 * 1024 * 1024);
  });
  it('每一頁經文各有一小段錄音：字和那一頁一樣，檔案在，長度對，不到 250 KB', () => {
    const { chapters } = loadBookFromDisk();
    expect(data.chapters).toHaveLength(chapters.length);
    data.chapters.forEach((part, k) => {
      expect(part.lines.map((l) => l.raw)).toEqual(chapters[k].items.map((it) => it.raw.replaceAll('、', '')));
      expect(part.lines[0].at, part.file).toBeLessThan(0.5); // 一按就出聲
      part.lines.forEach((l, i) => { if (i) expect(l.at, l.raw).toBeGreaterThan(part.lines[i - 1].at + 1); });
      expect(part.lines.at(-1).at).toBeLessThan(part.seconds);
      const { size } = statSync(part.file);
      expect(Math.abs((size * 8) / 64000 - part.seconds), part.file).toBeLessThan(0.5);
      expect(size).toBeLessThan(250 * 1024);
    });
    expect(new Set(data.chapters.map((c) => c.file)).size).toBe(chapters.length);
  });
  it('loadReading：讀得到就給資料，讀不到或格式不對就是 null', async () => {
    expect((await loadReading(fetchJsonFromDisk)).lines).toHaveLength(34);
    expect(await loadReading(async () => { throw new Error('404'); })).toBeNull();
    expect(await loadReading(async () => ({ file: 'a.mp3' }))).toBeNull();
  });
});

describe('createRecording：放錄音', () => {
  it('沒有資料、或瀏覽器沒有 Audio：supported 是 false，按了也不出錯', () => {
    for (const rec of [createRecording(), createRecording({ reading, makeAudio: null })]) {
      expect(rec.supported).toBe(false);
      expect(() => { rec.play({}); rec.stop(); }).not.toThrow();
      expect(rec.isPlaying()).toBe(false);
    }
  });
  it('還沒按之前不下載；按下去從頭放，唸到哪一句就說哪一句，同一句不重複說', () => {
    const { fake, rec, log, handlers } = setup();
    expect(fake.made).toHaveLength(0);
    rec.play(handlers);
    expect(fake.audio.src).toBe('a.mp3');
    expect(fake.audio.plays).toBe(1);
    expect(rec.isPlaying()).toBe(true);
    fake.audio.ready();
    for (const t of [0, 0.3, 2, 4.7, 4.9, 6, 9.6, 12]) fake.audio.at(t);
    expect(log).toEqual(['ready', 0, 1, 2]);
  });
  it('也可以只放某一頁的那一段；換了檔案，上一個檔晚到的事件不理它', () => {
    const part = { file: 'p2.mp3', seconds: 9, lines: [{ raw: '丁', at: 0.1 }, { raw: '戊', at: 4 }] };
    const fake = fakeAudio();
    const rec = createRecording({ reading: { ...reading, chapters: [null, part] }, makeAudio: fake.makeAudio, awake: { on() {}, off() {} } });
    expect(rec.chapter(2)).toBe(part);
    expect(rec.chapter(1)).toBeNull();
    expect(rec.chapter(9)).toBeNull();
    const log = [];
    rec.play({ onStart: (i) => log.push(i) });
    rec.play({ onStart: (i) => log.push(i), onEnd: () => log.push('end') }, part);
    expect(fake.made.map((a) => a.src)).toEqual(['a.mp3', 'p2.mp3']);
    expect(fake.made[0].paused).toBe(true);
    fake.made[0].at(9.6);
    fake.made[0].fail();
    fake.made[1].at(4.2);
    fake.made[1].end();
    expect(log).toEqual([1, 'end']);
    rec.play({}, part);
    expect(fake.made).toHaveLength(2); // 同一段再聽一次，不重新下載
  });
  it('放完就停；onRound 說再一遍，就從頭再放', () => {
    const { fake, rec, log, handlers } = setup();
    const onRound = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false);
    rec.play({ ...handlers, onRound });
    fake.audio.at(12);
    fake.audio.end();
    expect(fake.audio.plays).toBe(2);
    expect(fake.audio.currentTime).toBe(0);
    expect(rec.isPlaying()).toBe(true);
    fake.audio.at(0.3);
    fake.audio.end();
    expect(rec.isPlaying()).toBe(false);
    expect(log).toEqual([2, 0, 'end']);
    expect(onRound).toHaveBeenCalledTimes(2);
    expect(fake.made).toHaveLength(1); // 同一個檔，不重新下載
  });
  it('倒回開頭的時候按停止：不會又自己放起來', () => {
    const { fake, rec, log, handlers } = setup();
    rec.play({ ...handlers, onRound: () => true });
    fake.audio.at(12);
    fake.audio.on.seeked.unshift(() => rec.stop());
    fake.audio.end();
    expect(fake.audio.plays).toBe(1);
    expect(rec.isPlaying()).toBe(false);
    expect(log).toEqual([2, 'end']);
  });
  it('中途停止：不算唸完；再按一次從頭開始', () => {
    const { fake, rec, log, handlers } = setup();
    const onRound = vi.fn();
    rec.play({ ...handlers, onRound });
    fake.audio.at(6);
    rec.stop();
    expect(fake.audio.paused).toBe(true);
    expect(log).toEqual([1, 'end']);
    fake.audio.at(9.6); // 停了以後晚到的事件，不理它
    expect(log).toEqual([1, 'end']);
    expect(onRound).not.toHaveBeenCalled();
    rec.play(handlers);
    expect(fake.audio.currentTime).toBe(0);
  });
  it('來電、拔掉耳機，被系統暫停：當成停止，按鈕才會回到「朗讀」', () => {
    const { fake, rec, log, handlers } = setup();
    rec.play(handlers);
    fake.audio.pause();
    expect(rec.isPlaying()).toBe(false);
    expect(log).toEqual(['end']);
  });
  it('停止以後馬上再按：上一次晚到的 pause 不會把新的這次停掉', () => {
    const { fake, rec, handlers } = setup();
    rec.play(handlers);
    rec.stop();
    rec.play(handlers);
    fake.audio.fire('pause');
    expect(rec.isPlaying()).toBe(true);
  });
  it('放不出來（斷網、格式不支援）：先說停了，再說放不出來；下一次重新載入', () => {
    const { fake, rec, log, handlers } = setup();
    rec.play(handlers);
    fake.audio.fail();
    expect(log).toEqual(['end', 'fail']);
    expect(rec.isPlaying()).toBe(false);
    rec.play(handlers);
    expect(fake.made).toHaveLength(2);
  });
  it('瀏覽器不讓放：一樣說放不出來；已經自己停止的，不算', async () => {
    const a = setup({ refuse: new Error('NotAllowedError') });
    a.rec.play(a.handlers);
    await Promise.resolve(); await Promise.resolve();
    expect(a.log).toEqual(['end', 'fail']);
    const b = setup({ refuse: new Error('AbortError') });
    b.rec.play(b.handlers);
    b.rec.stop();
    await Promise.resolve(); await Promise.resolve();
    expect(b.log).toEqual(['end']);
  });
  it('停止以後馬上再按：上一次晚到的「不讓放」不會把新的這次停掉', async () => {
    const { fake, rec, log, handlers } = setup();
    rec.play(handlers);
    rec.stop();
    let refuse;
    fake.audio.play = function play() { this.paused = false; return new Promise((_, no) => { refuse = no; }); };
    rec.play(handlers);
    const late = refuse;
    rec.stop();
    rec.play(handlers);
    late(new Error('AbortError'));
    await Promise.resolve(); await Promise.resolve();
    expect(rec.isPlaying()).toBe(true);
    expect(log).not.toContain('fail');
  });
  it('網路卡住，12 秒還沒出聲：當成放不出來；已經出聲的、已經停止的，不受影響', () => {
    vi.useFakeTimers();
    try {
      const a = setup();
      a.rec.play(a.handlers);
      vi.advanceTimersByTime(11000);
      expect(a.log).toEqual([]);
      vi.advanceTimersByTime(2000);
      expect(a.log).toEqual(['end', 'fail']);
      expect(a.fake.audio.paused).toBe(true); // 之後網路通了，也不要突然自己出聲
      const b = setup();
      b.rec.play(b.handlers);
      b.fake.audio.ready();
      vi.advanceTimersByTime(60000);
      expect(b.log).toEqual(['ready']);
      const c = setup();
      c.rec.play(c.handlers);
      c.rec.stop();
      vi.advanceTimersByTime(60000);
      expect(c.log).toEqual(['end']);
    } finally { vi.useRealTimers(); }
  });
  it('放的時候請螢幕不要關，停了就放掉', () => {
    const { fake, awake, rec, handlers } = setup();
    rec.play(handlers);
    expect(awake.on).toHaveBeenCalledTimes(1);
    expect(awake.on.mock.calls[0][0]()).toBe(true);
    expect(awake.off).not.toHaveBeenCalled();
    fake.audio.end();
    expect(awake.off).toHaveBeenCalled();
  });
});
