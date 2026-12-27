"""朗讀的錄音：把補錄的一句接進全文，算出每一句從第幾秒開始，再依經文的頁切成一段一段。

    python scripts/read-audio.py <全文.mp3> <補錄.mp3>

寫出 assets/audio/reading.mp3（全文讀誦）、ch01.mp3…（經文每一頁）和 js/data/reading.json。需要 ffmpeg（含 rubberband）和 numpy。
原檔放在「WP 搬遷計畫/心經/工作檔/朗讀_男聲1_原檔」。聲音是 Gemini TTS 的 Charon（AI 合成，不是真人）。

為什麼要補錄：原本把「阿耨」唸成 ㄋㄧㄡˋ（2026-12-27 書的主人聽出來的），耨沒有常用的同音字可以換，
只好把稿子寫成「阿 nou4 多羅」重錄那一句。補錄唸得比較慢，加快一點再接。
"""
import json
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT, DATA = ROOT / 'assets/audio', ROOT / 'js/data/reading.json'
SR = 24000
OLD = (99.75, 103.70)    # 全文裡要換掉的「得阿耨多羅三藐三菩提」，頭尾切在沒有聲音的地方
NEW = (35.40, 40.12)     # 補錄的第三句，同樣十個字
TEMPO = 1.25
HEAD, TAIL = 0.15, 1.2   # 開頭留一點、結尾留一口氣（連續唸的時候，兩遍中間才不會黏在一起）
PART_TAIL = 0.35         # 單獨一頁的結尾留一點原來的餘音就好，唸完按鈕才會很快回到「朗讀」（頁和頁中間至少停一秒）
GAP = 0.2                # 停這麼久才算一個段落
# 每一小句（標點斷開）佔幾個段落：有四句中間自己多停了一下
SPLIT = {'不生不滅，': 2, '不垢不淨，': 2, '無智亦無得。': 2}


def load(path, extra=()):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), *extra, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(float)


def cut(x, a, b):
    return x[int(a * SR):int(b * SR)]


def loud(x):  # 只算有聲音的地方
    h = SR // 50
    p = (x[:len(x) // h * h].reshape(-1, h) ** 2).mean(1)
    return 10 * np.log10(p[p > np.percentile(p, 98) / 1000].mean())


def segments(x):
    h = SR // 100
    db = 10 * np.log10((x[:len(x) // h * h].reshape(-1, h) ** 2).mean(1) + 1)
    on = np.where(db > np.percentile(db, 98) - 32)[0]
    runs = np.split(on, np.where(np.diff(on) > GAP * 100)[0] + 1)
    return [(r[0] / 100, (r[-1] + 1) / 100) for r in runs if len(r) >= 3]


full, take = load(sys.argv[1]), load(sys.argv[2], ['-af', f'atrim={NEW[0]}:{NEW[1]},asetpts=N/SR/TB,rubberband=tempo={TEMPO}'])
old = cut(full, *OLD)
gain = min(loud(old) - loud(take), 20 * np.log10(30000 / abs(take).max()))  # 不要大到破音
take = take * 10 ** (gain / 20)
x = np.concatenate([full[:int(OLD[0] * SR)], take, full[int(OLD[1] * SR):]])
first, last = segments(x)[0][0], segments(x)[-1][1]
x = np.concatenate([cut(x, max(0, first - HEAD), last + 0.05), np.zeros(int(TAIL * SR))])
print(f'補錄 {len(take) / SR:.2f} 秒（原本 {len(old) / SR:.2f} 秒），音量調 {gain:+.1f} dB，最大 {abs(x).max():.0f}')

chapters = json.loads((ROOT / 'js/data/chapters.json').read_text(encoding='utf-8'))
raws = [it['raw'].replace('、', '') for c in chapters for it in c['items']]
segs, k, lines, ends = segments(x), 0, [], []
for raw in raws:
    lines.append({'raw': raw, 'at': round(segs[k][0], 2)})
    for clause in re.findall(r'[^，；。！：]+[，；。！：]*', raw):
        k += SPLIT.get(clause, 1)
    ends.append(segs[min(k, len(segs)) - 1][1])
if k != len(segs):
    sys.exit(f'段落數對不上：經文 {k}，錄音 {len(segs)}。SPLIT 要重看')


def save(name, y, rows):
    tmp, mp3 = OUT / 'tmp.wav', OUT / name
    with wave.open(str(tmp), 'wb') as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(SR)
        w.writeframes(np.clip(y, -32768, 32767).astype(np.int16).tobytes())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(tmp), '-map_metadata', '-1', '-b:a', '64k', str(mp3)], check=True)
    tmp.unlink()
    seconds = round(len(y) / SR, 1)
    print(f'{name} {mp3.stat().st_size / 1024:.0f} KB，{seconds} 秒，{len(rows)} 句')
    return {'file': f'assets/audio/{name}', 'seconds': seconds, 'lines': rows}


OUT.mkdir(exist_ok=True)
whole, parts, k = save('reading.mp3', x, lines), [], 0
for c in chapters:
    n = len(c['items'])
    start = lines[k]['at'] - HEAD
    y = cut(x, start, ends[k + n - 1] + PART_TAIL)
    parts.append(save(f"ch{c['no']:02d}.mp3", y, [{'raw': l['raw'], 'at': round(l['at'] - start, 2)} for l in lines[k:k + n]]))
    k += n


def dump(t, pad):
    rows = ',\n'.join(f'{pad}    ' + json.dumps(l, ensure_ascii=False) for l in t['lines'])
    return f'{pad}  "file": "{t["file"]}",\n{pad}  "seconds": {t["seconds"]},\n{pad}  "lines": [\n{rows}\n{pad}  ]'


chs = ',\n'.join('    {\n' + dump(t, '    ') + '\n    }' for t in parts)
DATA.write_text('{\n' + dump(whole, '') + ',\n  "chapters": [\n' + chs + '\n  ]\n}\n', encoding='utf-8', newline='\n')
