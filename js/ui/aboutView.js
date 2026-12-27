// 關於本書：底本、註解的依據、哪些是編者寫的、授權，還有讀者的紀錄。
// 這一頁講到的事實也一樣要有依據：引用的書從 js/data/sources.json 自動列出來，不會漏、也不會多。
import { el, button, append } from './dom.js';
import { outLink, sourceToggle } from './sources.js';
import { SOURCE, GA_MEASUREMENT_ID, TOTAL_LAMPS, FEEDBACK_URL } from '../config.js';

const p = (text) => el('p', null, text);
const section = (title, ...children) => append(el('section', 'about-sec'), el('h2', null, title), ...children);

function linkList(items) {
  const ul = el('ul', 'about-links');
  for (const [text, href] of items) ul.appendChild(append(el('li'), outLink(text, href)));
  return ul;
}

// 書裡引用過的每一本書（作者＋書名）
function workList({ works }) {
  const ul = el('ul', 'about-works');
  for (const w of Object.values(works)) ul.appendChild(el('li', null, `${w.who}${w.title}`));
  return ul;
}

// 「清除閱讀進度」要按兩次，免得誤觸
function resetButton({ store, refreshTopbar }) {
  const b = button('清除閱讀進度', 'btn danger', () => {
    if (b.dataset.armed !== 'yes') {
      b.dataset.armed = 'yes';
      b.textContent = '再按一次，確定清除';
      return;
    }
    store.reset();
    b.dataset.armed = '';
    b.textContent = '已清除';
    b.disabled = true;
    refreshTopbar();
  }, 'reset');
  return b;
}

export function renderAbout(root, ctx) {
  const { book, go } = ctx;

  root.appendChild(append(
    el('section', 'page about'),
    el('p', 'ch-kicker', '版權頁'),
    el('h1', null, '關於本書'),

    section(
      '內容僅供參考',
      p('我們不是專門講解佛經的法師。書裡的白話、導讀和註解，是參考古人的註解和經論整理出來的，給初學的人入門用，難免有疏漏或不夠精確的地方，僅供參考。'),
      p('經文的義理，請以經文和古註為準，也可以請教法師或你信任的師長。'),
    ),

    section(
      '發現錯誤，或有建議？',
      p('哪裡講錯、哪裡不好操作、哪裡可以改善，都歡迎告訴我們。想匿名也可以。'),
      outLink('我要回饋', FEEDBACK_URL, 'btn primary about-feedback'),
    ),

    section(
      '這是一部什麼經',
      p('《般若波羅蜜多心經》簡稱《心經》。唐代的《開元釋教錄》記載，玄奘在貞觀二十三年（西元 649 年）於終南山翠微宮譯出這部經。'),
      sourceToggle(['ky8-555c03'], book, { numbered: false }),
      p('藏經裡還有別的譯本。書裡引了兩種來對照：題為姚秦鳩摩羅什譯的《摩訶般若波羅蜜大明呪經》，和宋代施護譯的《佛說聖佛母般若波羅蜜多經》。'),
    ),

    section(
      '經文',
      p(`底本是${SOURCE.base}，共 ${SOURCE.chars} 個字，不算經題的 8 個字。製作時用程式把全書的經文接起來，和底本逐字比對過。`),
      p('寫法和底本只有一處不同：咒語用大家常唸的「揭諦、波羅、薩婆訶」，底本寫作「揭帝、般羅、莎婆訶」。「咒」字和底本相同；書裡引用的古註寫作「呪」，引文照原書，沒有改。《大正藏》的校勘註記載，宋、元、明三種藏經寫的就是「諦」「波」「薩婆」；明代憨山和智旭註解的本子，也寫「揭諦…薩婆訶」。'),
      p('底本的「莎婆」二字，《大正藏》原來印作「僧莎」，是 CBETA 依房山石經改正的。校勘註在 CBETA 那一行，點小小的註號就看得到。'),
      sourceToggle(['xj-848c21', 'hs-829c16', 'zx-880a10'], book, { numbered: false }),
      p('標點和分段是本書加的。經文本身沒有分段，書裡的十一段是本書依內容分的。'),
      linkList([['CBETA 線上閱讀：《般若波羅蜜多心經》', SOURCE.baseUrl]]),
    ),

    section(
      '註解的依據',
      p('註解整理自古代的註解和經論。每一條都有「看出處」，寫明書名、冊頁和原句；點冊頁可以連到 CBETA 的那一頁，自己核對。古書的引文都和 CBETA 的經文檔逐字比對過。'),
      p('幾家的說法明顯不同時，挑重要的並列在「古人的說法不只一種」裡，並寫明本書怎麼取捨；沒有全部列出來。'),
      p('引用的書：'),
      workList(book.sources),
      p('沒有引用現代人的註解，也沒有比對梵文本和敦煌寫本。'),
    ),

    section(
      '哪些是編者寫的',
      p('白話是編者照上面這些古註的意思寫的。導讀、各頁的副題、每一頁最後的一句話，和「每日照見」的三件事，也是編者寫的，不是經文，也不是古註。註解和難詞的小框裡，編者有時也會加一兩句說明，比較重要的會寫明「編者」；古書原來怎麼說，以「看出處」裡的原句為準。'),
      p('編者是蔬米 OMILKYWAY，寫作時有 AI 協助。'),
    ),

    section(
      '注音、拼音、插圖與朗讀',
      p('注音依教育部《重編國語辭典修訂本》和《國語辭典簡編本》，「一」「不」照課本標變調，破音字依文意判斷。'),
      p('漢語拼音給習慣拼音的讀者用，讀音一律以注音為準，兩岸讀法不同的字也照注音，例如「識」標 shì（大陸讀 shí）、「究」標 jiù（大陸讀 jiū）。拼音標的是本調，「一」「不」不標變調。'),
      p('注音和拼音僅供參考。我們逐字查過辭典，已盡基本查核的義務，但破音字和佛經的傳統讀法各家不一，難免有疏漏；若和你的師長或道場的讀誦不同，請以他們的讀法為準。'),
      p('插圖是 AI 生成的，畫的是古書裡的比喻和故事。人物的樣子是想像的，不是歷史考據，也不是供奉用的聖像。'),
      p('「全文讀誦」的朗讀是先錄好的，聲音由 AI 合成，不是真人，也不是法師的讀誦。經文頁的朗讀使用你的瀏覽器內建的語音，聲音和讀音依裝置而不同。兩種的讀音都僅供參考，可能和傳統讀誦不一樣。'),
    ),

    section(
      '流通與授權',
      p('本書免費、非營利，沒有廣告，歡迎分享網址。白話、註解的文字、插圖和程式由蔬米 OMILKYWAY 製作，歡迎非營利流通，請註明出處。'),
      p('經文和古書的原句取自 CBETA（財團法人佛教電子佛典基金會）的電子佛典資料庫，2026 年 12 月發行的版本。引用的原句沒有改動文字，中間省略的地方標「…」；經文只有咒語的寫法不同，見上面「經文」那一節。這個資料庫限非營利使用，以「創用 CC 姓名標示-非商業性-相同方式分享 4.0 國際」授權釋出；要轉載這些原句，請照它的規定。'),
      p('辭典的釋義取自教育部《重編國語辭典修訂本》，經由萌典查詢，以「創用 CC 姓名標示-禁止改作 3.0 臺灣」授權釋出。'),
      // 這一句是授權條款要求的寫法（提供機關、年份、資料名稱與版本，加上條款的說明）
      p('「全文抄寫」的楷書字型取自數位發展部 2026 年「全字庫正楷體」第 11510.1 版，只取出經文用到的 117 個字。此開放資料依政府資料開放授權條款（Open Government Data License）進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。'),
      linkList([
        ['CBETA 版權宣告', 'https://www.cbeta.org/copyright'],
        ['教育部《重編國語辭典修訂本》', 'https://dict.revised.moe.edu.tw/'],
        ['政府資料開放授權條款', 'https://data.gov.tw/license'],
        ['製作：蔬米 OMILKYWAY', 'https://omilkyway.org/'],
      ]),
    ),

    section(
      '你的紀錄',
      p(`閱讀進度、點開的蓮花（全書 ${TOTAL_LAMPS} 朵）、唸了幾遍、抄寫的筆跡和「每日照見」的紀錄，只存在這台裝置的瀏覽器裡，不會上傳到任何地方。換裝置或清除瀏覽資料，紀錄就會不見。`),
      p('有些瀏覽器會自己清：例如 iPhone 的 Safari，大約一個星期沒有回來讀，就會把網站存的資料清掉；如果是嵌在別的網頁裡閱讀，關掉 Safari 之後進度就不在了。想保存得久一點，請直接開啟本書的網址來讀；抄好的經卷，記得存成圖片。'),
      // 有裝 Google Analytics 才說（config.js 的 GA_MEASUREMENT_ID 留空就是沒裝）
      GA_MEASUREMENT_ID ? p('另外，本書使用 Google Analytics 統計有多少人來讀、看了哪些頁面、從哪裡連過來，不包含上面這些閱讀紀錄。') : null,
      el('p', 'hint', '下面的按鈕只清除閱讀進度和點開的蓮花，抄好的經卷、「每日照見」和唸了幾遍的紀錄會留著。'),
      resetButton(ctx),
    ),

    append(el('div', 'land-actions'), button('目錄', 'btn', () => go('toc')), button('回封面', 'btn', () => go(''))),
  ));
}
