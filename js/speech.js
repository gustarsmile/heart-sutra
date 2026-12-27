// 朗讀：包一層瀏覽器內建的 speechSynthesis。不支援的環境全部靜默。
import { createWakeLock } from './wakeLock.js';

const norm = (v) => String(v?.lang || '').toLowerCase().replace(/_/g, '-');
// Android Chrome 回報的是 zh_TW_#Hant 這種帶尾巴的寫法，所以 -tw 後面允許再接東西
const isTaiwan = (l) => /^(zh|cmn)(-hant)?-tw(-|$)/.test(l);
// 國語才拿來唸；粵語（zh-HK、yue）讀音差太多，寧可不唸
const isMandarin = (l) => (l.startsWith('zh') && !l.startsWith('zh-hk') && !l.startsWith('zh-mo')) || l.startsWith('cmn');

export function pickVoice(voices) {
  const list = Array.from(voices || []);
  return list.find((v) => isTaiwan(norm(v))) || list.find((v) => isMandarin(norm(v))) || null;
}

// 送給語音引擎唸的寫法。瀏覽器內建的語音會把「般若」唸成「班弱」（用 Windows 的台灣語音實測），
// 換成同音字「波惹」就唸得對。只影響聲音，畫面上的字不變。
// 「得」在手機上會被當成「跑得快」的輕聲「得」，又短又小聲；經文裡的「得」都唸ㄉㄜˊ，換成沒有輕聲的「德」。
// 頓號拿掉：受想行識、眼耳鼻舌身意…一口氣唸過去，中間不停頓。
// 其他字（揭諦、罣礙、薩婆訶…）同一套語音都唸得對；別的裝置用別的語音，讀音可能不同（「關於本書」有說明）
const SPOKEN = [['般若', '波惹'], ['得', '德'], ['、', '']];
export const toSpoken = (text) => SPOKEN.reduce((t, [from, to]) => t.split(from).join(to), String(text || ''));

export function createSpeech({
  synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance, awake = createWakeLock(),
} = {}) {
  const supported = Boolean(synth && Utterance);
  // session：每次 speak／stop 就換一個號碼。被取消的句子晚到的事件拿著舊號碼，會被忽略
  let session = 0;
  let speaking = false;
  let done = null;
  // 留著這一輪的句子物件：Chrome 會把沒人參考的 utterance 回收掉，結果 onend 永遠不來
  let queue = [];

  const voices = () => { try { return synth.getVoices(); } catch { return []; } };

  function finish() {
    session += 1;
    speaking = false;
    queue = [];
    awake.off();
    const cb = done;
    done = null;
    cb?.();
  }

  function stop() {
    if (!supported) return;
    const was = speaking;
    try { synth.cancel(); } catch { /* 忽略 */ }
    if (was) finish();
  }

  // 斷成一句一句再全部交給瀏覽器排隊：
  // 整段當一句送，Chrome 唸十幾秒會自己斷掉；
  // 等上一句的 onend 才送下一句，有些手機的 onend 不可靠，會唸一句就停。
  // onRound：全部唸完時問一次，回傳 true 就從頭再唸一遍。中途停止、出錯都不會問，所以也用來算「唸完一遍」。
  function speak(sentences, { onEnd, onStart, onRound } = {}) {
    if (!supported) return;
    stop();
    const list = (sentences || []).filter(Boolean);
    if (!list.length) return;
    session += 1;
    const id = session;
    speaking = true;
    done = onEnd || null;
    const voice = pickVoice(voices());
    const roundDone = () => {
      if (id !== session) return;
      const again = onRound?.();
      if (id !== session) return; // 問的時候被停掉了
      if (again) sayAll(); else finish();
    };
    const utterances = () => list.map((text, i) => {
      const u = new Utterance(text);
      u.lang = 'zh-TW';
      if (voice) u.voice = voice;
      u.rate = 0.9;
      if (onStart) u.onstart = () => { if (id === session) onStart(i); };
      if (i === list.length - 1) u.onend = roundDone;
      u.onerror = () => { if (id === session) stop(); };
      return u;
    });
    const sayAll = () => {
      queue = utterances();
      try {
        for (const u of queue) synth.speak(u);
      } catch {
        stop();
      }
    };
    awake.on(() => synth.speaking || synth.pending); // 唸的時候螢幕不要自己關掉
    sayAll();
  }

  return {
    supported,
    speak,
    stop,
    isSpeaking: () => speaking,
    // Chrome 的語音清單是非同步載入的，一開始可能是空的：
    // voicesLoaded 為 false 時還不能斷定「沒有中文語音」
    voicesLoaded: () => supported && voices().length > 0,
    hasVoice: () => supported && pickVoice(voices()) !== null,
  };
}
