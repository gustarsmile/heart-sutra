// 朗讀的錄音：全文讀誦一個 mp3，經文每一頁各一小個。資料裡寫著每一句從第幾秒開始，所以能唸到哪、亮到哪。
// 放不出來就回報 onFail，由畫面改用瀏覽器內建的語音（speech.js）。錄音怎麼做的見 scripts/read-audio.py。
import { createWakeLock } from './wakeLock.js';

const PATH = 'js/data/reading.json';
const LEAD = 0.15; // 瀏覽器一秒只回報四次左右唸到幾秒，早一點點亮，才不會慢半拍
const WAIT_MS = 12000; // 按了這麼久還沒出聲，就當作放不出來（網路卡住時，瀏覽器不會說它放棄了）

async function defaultFetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

// 讀不到也不礙事：回 null，朗讀就用瀏覽器內建的語音
export async function loadReading(fetchJson = defaultFetchJson) {
  try {
    const data = await fetchJson(PATH);
    return data?.file && Array.isArray(data.lines) ? data : null;
  } catch {
    return null;
  }
}

export function createRecording({
  reading = null, makeAudio = globalThis.Audio ? () => new globalThis.Audio() : null, awake = createWakeLock(),
} = {}) {
  const supported = Boolean(reading && makeAudio);
  let audio = null; // 按了朗讀才建立，不按就不下載
  let track = null; // 正在放哪一段：{ file, lines }
  let playing = false;
  let session = 0; // 每次開始、停止就換一個號碼，晚到的「瀏覽器不讓放」才不會算到下一次頭上
  let line = -1;
  let timer = 0;
  let rewinding = false; // 唸完一遍，正在倒回開頭
  let cb = {};

  function finish() {
    session += 1;
    playing = false;
    rewinding = false;
    clearTimeout(timer);
    awake.off();
    const { onEnd } = cb;
    cb = {};
    onEnd?.();
  }

  function stop() {
    if (!playing) return;
    finish();
    audio?.pause();
  }

  function fail() {
    if (!playing) return;
    const { onFail } = cb;
    const old = audio;
    audio = null; // 出過錯的不能再用，下一次重新載入
    finish();
    old?.pause(); // 網路忽然通了，也不要自己出聲
    onFail?.();
  }

  function tick() {
    if (!playing) return;
    const now = track.lines.filter((l) => l.at <= audio.currentTime + LEAD).length - 1;
    if (now < 0 || now === line) return;
    line = now;
    cb.onStart?.(now);
  }

  function setup() {
    const a = makeAudio();
    const on = (type, fn) => a.addEventListener(type, () => { if (a === audio) fn(); });
    on('playing', () => { clearTimeout(timer); if (playing) cb.onReady?.(); });
    on('timeupdate', tick);
    on('error', fail);
    // 來電、拔掉耳機、在鎖定畫面按暫停。唸完的時候瀏覽器也會先發一次 pause，那個不算
    on('pause', () => { if (a.paused && !a.ended && !rewinding) stop(); });
    on('ended', () => {
      if (!playing) return;
      const again = cb.onRound?.();
      if (!playing) return; // 問的時候被停掉了
      if (!again) { finish(); return; }
      // 這時候馬上 play()，Safari 接著會自己按暫停，就只唸一遍。先倒回開頭，倒好了再放
      line = -1;
      rewinding = true;
      timer = setTimeout(fail, WAIT_MS);
      a.currentTime = 0;
    });
    on('seeked', () => {
      if (!rewinding) return;
      rewinding = false;
      start();
    });
    a.preload = 'auto';
    a.src = track.file;
    return a;
  }

  function start() {
    const id = session;
    audio.play()?.catch?.(() => { if (id === session) fail(); });
  }

  // onReady：開始出聲。onStart(i)：唸到第 i 句。onRound：整份唸完一遍，回傳 true 就從頭再唸。
  // onEnd：停了（唸完、中途停止、放不出來都會說）。onFail：放不出來，在 onEnd 之後
  // part：只放某一頁（chapter(no) 給的），不給就是全文
  function play(handlers = {}, part = reading) {
    if (!supported) return;
    stop();
    if (track !== part) audio = null;
    track = part;
    session += 1;
    playing = true;
    cb = handlers;
    if (!audio) audio = setup();
    awake.on(() => Boolean(audio) && (rewinding || !audio.paused)); // 唸的時候螢幕不要自己關掉
    line = -1;
    if (audio.currentTime) audio.currentTime = 0;
    timer = setTimeout(fail, WAIT_MS);
    start();
  }

  return { supported, play, stop, isPlaying: () => playing, whole: reading, chapter: (no) => reading?.chapters?.[no - 1] ?? null };
}
