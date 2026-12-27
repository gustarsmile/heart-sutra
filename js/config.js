export const BOOK_TITLE = '般若波羅蜜多心經';
// 頂列空間小，放大家熟悉的簡稱
export const BOOK_SHORT_TITLE = '心經';
// 封面的網頁標題。和 index.html 的 <title> 要一樣（tests/html.test.js 會檢查）：
// Google 會執行程式，看到的是這一句，所以把大家會搜尋的「心經、注音、白話」放在最前面
export const PAGE_TITLE = '心經注音白話｜般若波羅蜜多心經 互動電子書';

// 部署定址：GitHub Pages（帳號 gustarsmile），自訂網域 edu.omilkyway.org 設定在 gustarsmile.github.io 那個 repo。
// 改這個值之後，index.html 的 og:url／og:image 也要一起改（tests/html.test.js 會守門）。
export const BOOK_URL = 'https://edu.omilkyway.org/heart-sutra/';

// Google Analytics 4 的評估 ID。留空字串就代表沒裝，這時 index.html 不能放 Google 代碼，
// 「關於本書」也不會提到 GA。裝的時候這裡和 index.html 的 <head> 要一起改（tests/html.test.js 會檢查）。
export const GA_MEASUREMENT_ID = 'G-EJQSQNG1ZP';

// 讀者回饋表單（SuiteDash 的 Support Form，全系列和作品首頁共用同一張）
export const FEEDBACK_URL = 'https://support.omilkyway.org/frm/zL9XvRKy4Zbcynvq';

export const SAVE_KEY = 'xinjingBook.v1';
export const DAILY_KEY = 'xinjingDaily.v1';
export const READS_KEY = 'xinjingReads.v1'; // 全文讀誦唸了幾遍
export const PREFS_KEY = 'xinjingPrefs.v1'; // 閱讀偏好（標音…），和進度分開存
export const COPY_KEY = 'xinjingCopy.v1';   // 全文抄寫的筆跡

// 全書 11 頁，一頁一段：經題一頁，正文依內容分成十頁（分段是本書定的，經文本身沒有分段）
export const PARTS = ['經題', '照見五蘊皆空', '色即是空', '諸法空相', '空中無色', '無無明', '無智亦無得', '心無罣礙', '三世諸佛', '能除一切苦', '揭諦揭諦'];

// 各頁有幾朵蓮花：一小句一朵。合計 34 朵。
// 程式裡沿用《太上感應篇》那本的名字：進度叫 lamps／lightLamp／isLit，畫面上一律稱「蓮花」。
export const LAMP_COUNTS = [1, 3, 3, 4, 4, 2, 2, 5, 2, 6, 2];
export const TOTAL_LAMPS = 34;

export const COVER_ALT = '月夜的蓮花池：觀自在菩薩端坐在粉紅色的大蓮花上，一手拿著楊柳枝，背後是又大又圓的金色月亮；小女孩捧著蓮花燈、小男孩張開雙手，坐在荷葉上抬頭望著菩薩，池裡開滿蓮花，水面映著月光';

// 全文抄寫：經題 8 字＋正文 260 字，標點不抄
export const COPY_TOTAL = 268;

// 「到彼岸」頁：河的地圖、去背的大船、全部讀完後的合照
export const RIVER_ART = 'land-river.webp';
export const RIVER_ALT = '一條寬闊平靜的大河：下面是夜色裡亮著燈的小村子和木頭碼頭，上面是陽光下金頂的樓閣和開滿花的樹';
export const BOAT_ART = 'boat.webp';
export const ARRIVE_ART = 'arrive.webp';
export const ARRIVE_ALT = '大家都到了對岸：觀自在菩薩合掌微笑，兩個孩子高興得跳起來，老爺爺和老奶奶牽著手，玄奘大師牽著馬揮手，小狗、小貓和三隻彩色的小妖怪也一起笑著，旁邊停著金色屋頂的大木船，天上有彩虹';

// 正文底本資訊（顯示在封面與「關於本書」）
export const SOURCE = {
  byline: '唐・玄奘譯',
  chars: 260, // 不含經題八個字
  base: '《大正新脩大藏經》第 8 冊 No. 251《般若波羅蜜多心經》',
  baseUrl: 'https://cbetaonline.dila.edu.tw/zh/T0251',
};
