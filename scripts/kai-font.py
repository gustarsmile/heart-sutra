# 抄寫頁的楷書字型：從全字庫正楷體取出經文用到的字，存成 assets/fonts/tw-kai-sutra.woff。
# 經文不會變，這支程式平常不用跑；留著是為了說明那個檔怎麼來的。
#
# 來源：數位發展部「全字庫」正楷體，https://data.gov.tw/dataset/5961 的 Fonts_Kai.zip（裡面的 TW-Kai.ttf）
# 授權：字型檔寫明可以從兩種條款選一種，本書用「政府資料開放授權條款-第1版」（https://data.gov.tw/license），
#       要註明出處，寫在「關於本書」
# 用法：pip install fonttools
#       python scripts/kai-font.py <TW-Kai.ttf 的位置>
import pathlib
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

root = pathlib.Path(__file__).resolve().parent.parent
sutra = (root / 'tests/fixtures/heart-sutra.txt').read_text(encoding='utf-8')
chars = sorted(set(re.findall(r'[\u4e00-\u9fff]', sutra)))

options = subset.Options()
options.flavor = 'woff'
options.hinting = False          # 只在大尺寸用，不需要小字的微調資料
options.layout_features = []
options.name_IDs = ['*']         # 字型裡的版權和授權說明留著
options.name_languages = ['*']
options.drop_tables += ['FFTM', 'GlyphOrder', 'vhea', 'vmtx']

font = TTFont(sys.argv[1])
subsetter = subset.Subsetter(options)
subsetter.populate(unicodes=[ord(c) for c in chars])
subsetter.subset(font)

# 原本字的重心比字框的正中央低一點（1024 分之 19）。把上下緣一起移一下，字就剛好在格子正中間；
# 上緣加下緣還是等於字級，所以 line-height: 1 時，字框就是整行的高度（js/ui/scrollPaper.js 的 BASELINE 要跟著改）
shift = 19
for table, up, down in (('hhea', 'ascent', 'descent'), ('OS/2', 'sTypoAscender', 'sTypoDescender')):
    setattr(font[table], up, getattr(font[table], up) - shift)
    setattr(font[table], down, getattr(font[table], down) - shift)
font['OS/2'].usWinAscent -= shift
font['OS/2'].usWinDescent += shift
font['OS/2'].sTypoLineGap = 0

out = root / 'assets/fonts/tw-kai-sutra.woff'
out.parent.mkdir(exist_ok=True)
subset.save_font(font, str(out), options)
print(f'{len(chars)} 個字，{out.stat().st_size / 1024:.0f} KB，上緣 {font["hhea"].ascent}、下緣 {font["hhea"].descent}、字框 {font["head"].unitsPerEm}')
