// 閱讀進度：點開的蓮花、配對是否完成、上次讀到哪。
// 蓮花在程式裡沿用《太上感應篇》那本的名字（lamps、lightLamp、isLit）。
import { SAVE_KEY } from './config.js';
import { resolveStorage, tryRead, writeJson, removeKey, isPlainObject } from './storage.js';

const VERSION = 1;
const isIndex = (n) => Number.isInteger(n) && n >= 0;

function empty() {
  return { lamps: {}, match: false, last: '' };
}

// 存檔可能是舊版、被改過或壞掉：每個欄位都驗過才收，不合的丟掉
function sanitize(saved) {
  const s = empty();
  if (!isPlainObject(saved) || saved.v !== VERSION) return s;
  if (isPlainObject(saved.lamps)) {
    for (const [id, list] of Object.entries(saved.lamps)) {
      if (Array.isArray(list)) s.lamps[id] = [...new Set(list.filter(isIndex))];
    }
  }
  s.match = saved.match === true;
  if (typeof saved.last === 'string') s.last = saved.last;
  return s;
}

export function createStore(storage) {
  const store = resolveStorage(storage);
  let s = sanitize(tryRead(store, SAVE_KEY).value);
  // 上一次寫入有沒有成功。寫不進去之後，storage 裡的就是舊資料，不能再拿來蓋掉手上的
  let synced = true;

  // 重新讀 storage：同一本書可能開在另一個分頁，那邊也在寫。
  // 每次要改之前都先讀一次再改，兩邊才不會拿著各自的舊資料互相蓋掉。
  function refresh() {
    if (!synced) return;
    const r = tryRead(store, SAVE_KEY);
    if (r.ok) s = sanitize(r.value);
  }
  function change(mutate) {
    refresh();
    mutate();
    synced = writeJson(store, SAVE_KEY, { v: VERSION, ...s }) || !store;
  }

  const isLit = (chId, idx) => (s.lamps[chId] || []).includes(idx);
  // 一頁的蓮花全部點開，這一頁就算讀完
  const isChapterComplete = (chapter) => chapter.items.every((_, i) => isLit(chapter.id, i));

  return {
    refresh,

    // 新點開才回 true（畫面據此決定要不要播動畫）
    lightLamp(chId, idx) {
      if (!isIndex(idx)) return false;
      let fresh = false;
      change(() => {
        if (isLit(chId, idx)) return;
        (s.lamps[chId] ||= []).push(idx);
        fresh = true;
      });
      return fresh;
    },
    isLit,
    litCount: (chId) => (s.lamps[chId] || []).length,
    totalLit: () => Object.values(s.lamps).reduce((sum, list) => sum + list.length, 0),
    isChapterComplete,

    setMatchDone() { change(() => { s.match = true; }); },
    isMatchDone: () => s.match,

    setLast(route) {
      if (s.last === String(route)) return;
      change(() => { s.last = String(route); });
    },
    getLast: () => s.last,

    // 「到彼岸」的大船走了幾步：讀完的頁，加上配對完成
    stopsDone: (chapters) => chapters.filter(isChapterComplete).length + (s.match ? 1 : 0),

    reset() {
      s = empty();
      removeKey(store, SAVE_KEY);
      synced = true;
    },
  };
}
