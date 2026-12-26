// 把圖存到讀者的手機或電腦。每一種裝置能用的辦法不一樣（為什麼這樣做，寫在 README 的「存成圖片」）。

// iPhone、iPad（iPad 會自稱是 Mac，只有觸控點數看得出來）
export const isApple = ({ navigator: { userAgent, platform, maxTouchPoints } }) => /iP(hone|ad|od)/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);

const png = (win, data, name) => new win.File([data], name, { type: 'image/png' });

// 按了「存成圖片」會跳出分享選單（裡面有「儲存影像」）的裝置。有些 App 裡面開的網頁不能分享
export const opensMenu = (win) => isApple(win) && Boolean(win.navigator.canShare?.({ files: [png(win, '', '心經抄寫.png')] }));

// 傳回 true：選單打開了，要存到哪裡讀者自己選。false：不知道有沒有存成，畫面上要放一張圖，讓人自己存
export async function savePicture(win, blob, url, name) {
  if (opensMenu(win)) {
    try {
      await win.navigator.share({ files: [png(win, blob, name)] });
      return true;
    } catch (e) {
      return e.name === 'AbortError'; // 選單打開了，但是按了取消
    }
  }
  if (!isApple(win)) { // iPhone 硬下載的話，圖會跑到「檔案」裡；在 App 裡面開的，整頁會變成一張圖、回不來
    const a = win.document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
  }
  return false;
}
