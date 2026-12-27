import { describe, it, expect } from 'vitest';
import { createRounds, MINUTES } from '../js/rounds.js';

const SEC = 1000;
// 每一遍唸 secs 秒，設定 minutes 分鐘，總共會唸幾遍、幾秒
function play(minutes, secs) {
  let t = 1000000;
  const r = createRounds(() => t);
  r.start();
  for (let n = 1; ; n += 1) {
    t += secs * SEC;
    const { again } = r.finish(minutes);
    if (!again) return { n, total: n * secs };
    if (n > 500) throw new Error('停不下來');
  }
}

describe('連續朗讀：唸完一遍，要不要再唸一遍', () => {
  it('可以選一遍、3、5、10 分鐘，最長就是 10 分鐘', () => {
    expect(MINUTES).toEqual([0, 3, 5, 10]);
  });
  it('選「一遍」就只唸一遍', () => {
    expect(play(0, 80).n).toBe(1);
  });
  // 錄音一遍 2 分 13 秒。照「最接近」算，選 3 分鐘只會唸一遍，和選「一遍」一樣
  it('滿了選的時間，把那一遍唸完才停', () => {
    expect(play(3, 133).n).toBe(2);
    expect(play(5, 133).n).toBe(3);
    expect(play(10, 133).n).toBe(5);
    expect(play(3, 90)).toEqual({ n: 2, total: 180 }); // 剛好滿，不多唸一遍
    for (const m of [3, 5, 10]) {
      for (const secs of [45, 70, 80, 95, 110, 133]) {
        const { total } = play(m, secs);
        expect(total, `${m} 分鐘、每遍 ${secs} 秒`).toBeGreaterThanOrEqual(m * 60);
        expect(total, `${m} 分鐘、每遍 ${secs} 秒`).toBeLessThan(m * 60 + secs);
      }
    }
  });
  it('一遍就比選的時間長：唸完那一遍就停', () => {
    expect(play(3, 200).n).toBe(1);
  });
  it('唸到一半改了時間，照新的算', () => {
    let t = 0;
    const r = createRounds(() => t);
    r.start();
    t += 80 * SEC;
    expect(r.finish(10).again).toBe(true);
    t += 80 * SEC;
    expect(r.finish(0).again).toBe(false);
  });
  it('重新開始就重新計時', () => {
    let t = 0;
    const r = createRounds(() => t);
    r.start();
    t += 3600 * SEC;
    r.start();
    t += 80 * SEC;
    expect(r.finish(3).again).toBe(true);
  });
  // 有的裝置語音壞掉，每一句一送出去就說「唸完了」。整部經不可能十幾秒唸完：不算一遍，也不要一直重來
  it('快得不像真的唸過：不算數，也不再唸', () => {
    let t = 0;
    const r = createRounds(() => t);
    r.start();
    t += 2 * SEC;
    expect(r.finish(10)).toEqual({ real: false, again: false });
    r.start();
    t += 40 * SEC; // 有人把手機的語音調得很快，還是算
    expect(r.finish(0)).toEqual({ real: true, again: false });
  });
});
