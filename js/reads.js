// 全文讀誦唸了幾遍：今天幾遍、一共幾遍。只存在這台裝置的瀏覽器裡。
import { READS_KEY } from './config.js';
import { dateKey } from './daily.js';
import { resolveStorage, tryRead, writeJson, isPlainObject } from './storage.js';

const VERSION = 1;
const isCount = (n) => Number.isInteger(n) && n >= 0;

function sanitize(saved) {
  if (!isPlainObject(saved) || saved.v !== VERSION || !isCount(saved.total)) return { total: 0, day: '', today: 0 };
  const dayOk = typeof saved.day === 'string' && isCount(saved.today);
  return { total: saved.total, day: dayOk ? saved.day : '', today: dayOk ? saved.today : 0 };
}

export function createReads(storage, now = () => new Date()) {
  const store = resolveStorage(storage);
  let s = sanitize(tryRead(store, READS_KEY).value);
  let synced = true; // 上一次寫入有沒有成功（同 state.js：寫不進去之後不再拿 storage 的舊資料蓋掉手上的）

  function refresh() {
    if (!synced) return;
    const r = tryRead(store, READS_KEY);
    if (r.ok) s = sanitize(r.value);
  }
  // 每次都重新算「今天」：網頁開著跨過午夜，就是新的一天
  const today = () => (s.day === dateKey(now()) ? s.today : 0);

  return {
    refresh,
    today,
    total: () => s.total,
    add() {
      refresh(); // 另一個分頁可能也唸了一遍
      s = { total: s.total + 1, day: dateKey(now()), today: today() + 1 };
      synced = writeJson(store, READS_KEY, { v: VERSION, ...s }) || !store;
    },
  };
}
