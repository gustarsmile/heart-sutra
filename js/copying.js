// 全文抄寫的紀錄：每個字的筆跡、抄到第幾個字。只存在這台裝置的瀏覽器裡。
// 和閱讀進度分開存：「清除閱讀進度」不會把抄好的字清掉，抄寫也不算進「到彼岸」的大船。
import { COPY_KEY, COPY_TOTAL } from './config.js';
import { pack, unpack, isPacked } from './ink.js';
import { resolveStorage, tryRead, writeJson, removeKey, isPlainObject } from './storage.js';

const VERSION = 1;
const empty = () => ({ upTo: 0, ink: {} });

// ink：第幾個字 → 筆跡（js/ink.js 的寫法）。upTo：前面幾個字按過「寫好了」。
// 存檔可能被改過或壞掉：一個字一個字驗，壞的丟掉、好的留著
function sanitize(saved) {
  const s = empty();
  if (!isPlainObject(saved) || saved.v !== VERSION || !isPlainObject(saved.ink)) return s;
  for (let i = 0; i < COPY_TOTAL; i += 1) if (isPacked(saved.ink[i])) s.ink[i] = saved.ink[i];
  if (Number.isInteger(saved.upTo) && saved.upTo >= 0 && saved.upTo <= COPY_TOTAL) s.upTo = saved.upTo;
  return s;
}

export function createCopying(storage) {
  const store = resolveStorage(storage);
  let s = sanitize(tryRead(store, COPY_KEY).value);
  // 上一次有沒有存成功。沒有的話，storage 裡的是舊資料，不能再拿來蓋掉手上的（同 state.js），畫面也要告訴讀者
  let kept = true;

  function refresh() {
    if (!kept) return;
    const r = tryRead(store, COPY_KEY);
    if (r.ok) s = sanitize(r.value);
  }
  function change(mutate) {
    refresh(); // 另一個分頁可能也在抄
    mutate();
    kept = writeJson(store, COPY_KEY, { v: VERSION, ...s });
  }

  // 寫了，而且按過「寫好了」，才算抄好。寫到一半離開的，下次還是從那個字開始
  const isDone = (i) => i < s.upTo && i in s.ink;

  return {
    refresh,
    strokes: (i) => unpack(s.ink[i]),
    // 一筆寫完就存一次，隨時離開都不會不見。空的就是擦掉重寫
    write(i, strokes) {
      const text = pack(strokes);
      change(() => { if (text) s.ink[i] = text; else delete s.ink[i]; });
    },
    finish(i) {
      if (i in s.ink) change(() => { s.upTo = Math.max(s.upTo, i + 1); });
    },
    isDone,
    count: () => Object.keys(s.ink).filter((i) => isDone(Number(i))).length,
    // 下次從哪個字接著抄：第一個還沒抄好的。整卷都抄完了是 null
    next() {
      for (let i = 0; i < COPY_TOTAL; i += 1) if (!isDone(i)) return i;
      return null;
    },
    hasInk: () => Object.keys(s.ink).length > 0,
    isKept: () => kept,
    // 抄新的一卷
    clear() {
      s = empty();
      removeKey(store, COPY_KEY);
      kept = true;
    },
  };
}
