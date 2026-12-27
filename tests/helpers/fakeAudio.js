// 假的 <audio>：play／pause 只記錄，用 at(秒)、end()、fail() 手動觸發事件。
// end() 照 Safari 的脾氣：在 ended 裡馬上呼叫 play()，它接著會自己按暫停；要等倒回開頭（seeked）再放才行
export function fakeAudio({ refuse = null } = {}) {
  const made = [];
  class A {
    constructor() { this.on = {}; this.paused = true; this.ended = false; this.currentTime = 0; this.plays = 0; made.push(this); }
    addEventListener(type, fn) { (this.on[type] ||= []).push(fn); }
    fire(type) { for (const fn of this.on[type] || []) fn({ type }); }
    play() {
      this.plays += 1; this.paused = false; this.ended = false;
      this.tooSoon = Boolean(this.ending);
      return refuse ? Promise.reject(refuse) : Promise.resolve();
    }
    pause() { if (!this.paused) { this.paused = true; this.fire('pause'); } }
    ready() { this.fire('playing'); }
    at(sec) { this.currentTime = sec; this.fire('timeupdate'); }
    end() {
      this.paused = true; this.ended = true; this.ending = true;
      this.fire('pause'); // 瀏覽器唸完時，先發 pause 再發 ended
      this.fire('ended');
      this.ending = false;
      if (this.tooSoon) { this.tooSoon = false; this.pause(); }
      if (this.currentTime === 0) { this.ended = false; this.fire('seeked'); }
    }
    fail() { this.fire('error'); }
  }
  return { made, makeAudio: () => new A(), get audio() { return made.at(-1); } };
}
