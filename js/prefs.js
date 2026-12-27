// 閱讀偏好：「標音」（關、注音、拼音）、全文讀誦時對照白話、連續朗讀幾分鐘、抄寫時底下的字。和閱讀進度分開存：清除進度不會把偏好一起清掉。
import { PREFS_KEY } from './config.js';
import { resolveStorage, tryRead, writeJson, isPlainObject } from './storage.js';
import { MINUTES } from './rounds.js';

const VERSION = 1;
export const MARKS = ['off', 'zhuyin', 'pinyin'];
export const GUIDES = ['show', 'faint', 'none']; // 抄寫時底下的字：看得見、淡一點、不顯示
const guideOf = (guide) => (GUIDES.includes(guide) ? guide : 'show');
const minutesOf = (m) => (MINUTES.includes(m) ? m : 0);

// marks 是上面三種之一，或 null（讀者還沒動過，由各頁自己決定預設）
function marksOf(saved) {
  if (MARKS.includes(saved.marks)) return saved.marks;
  // 2026-12-26 以前只有注音，存的是 { zhuyin: true／false／null }：原本開著的人還是開著
  if (typeof saved.zhuyin === 'boolean') return saved.zhuyin ? 'zhuyin' : 'off';
  return null;
}

// 存檔可能是舊版、被改過或壞掉：欄位驗過才收，不合的用預設值
function sanitize(saved) {
  const ok = isPlainObject(saved) && saved.v === VERSION;
  if (!ok) return { marks: null, readPlain: false, guide: 'show', readMinutes: 0 };
  return {
    marks: marksOf(saved), readPlain: saved.readPlain === true, guide: guideOf(saved.guide), readMinutes: minutesOf(saved.readMinutes),
  };
}

export function createPrefs(storage) {
  const store = resolveStorage(storage);
  let p = sanitize(tryRead(store, PREFS_KEY).value);

  // 存不進去（無痕模式、被擋掉的 iframe）也沒關係：這一次開著的期間還是記得
  const save = () => writeJson(store, PREFS_KEY, { v: VERSION, ...p });

  return {
    // 同一本書可能開在另一個分頁，那邊改了偏好
    refresh() {
      const r = tryRead(store, PREFS_KEY);
      if (r.ok && r.value !== null) p = sanitize(r.value);
    },
    // 讀者還沒選過時用 fallback：一般頁預設關，「全文讀誦」預設注音
    getMarks: (fallback = 'off') => p.marks ?? fallback,
    setMarks(marks) { p.marks = MARKS.includes(marks) ? marks : 'off'; save(); },
    getReadPlain: () => p.readPlain,
    setReadPlain(on) { p.readPlain = on === true; save(); },
    getReadMinutes: () => p.readMinutes, // 0 是唸一遍就好
    setReadMinutes(m) { p.readMinutes = minutesOf(m); save(); },
    getGuide: () => p.guide,
    setGuide(guide) { p.guide = guideOf(guide); save(); },
  };
}
