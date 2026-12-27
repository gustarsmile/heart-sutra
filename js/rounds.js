// 連續朗讀：每唸完一遍，決定要不要從頭再唸一遍。
// 滿了讀者選的時間，把那一遍唸完才停，不會停在半句。
// （不能用「最接近」：錄音一遍 2 分 13 秒，選 3 分鐘會只唸一遍，和選「一遍」一樣。）

export const MINUTES = [0, 3, 5, 10]; // 0 是唸一遍就好

// 268 個字不可能十幾秒唸完。比這還快，是那個裝置的語音沒有真的發聲：不算一遍，也不要一直重來
const TOO_FAST_MS = 15000;

export function createRounds(now = () => Date.now()) {
  let begun = 0; // 第一遍開始的時間
  let from = 0; // 這一遍開始的時間

  return {
    start() { begun = now(); from = begun; },
    // 唸完一遍時呼叫。minutes 每次重新傳進來：唸到一半改了，照新的算
    finish(minutes) {
      const t = now();
      const took = t - from;
      from = t;
      const real = took >= TOO_FAST_MS;
      return { real, again: real && t - begun < minutes * 60000 };
    },
  };
}
