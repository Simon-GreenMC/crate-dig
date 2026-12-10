"""Packs public/ into dist-artifact/ for hosts that cap the number of files (such as a
claude.ai artifact, 512 files). Album covers go into sprite sheets and cards.json gets an
`atlas` map that game.js reads. GitHub Pages keeps using public/ with one file per cover.
Run after the data build: python3 scripts/build-artifact.py
"""
import json, os, re, shutil
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'public'), os.path.join(ROOT, 'dist-artifact')
# 64 covers a sheet, 200px WebP: the artifact holds at most 256 MiB, and 250px JPEG sheets
# for 15,000+ albums came to 237 MB.
GRID, TILE = 8, 200

shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(os.path.join(OUT, 'covers'))
os.makedirs(os.path.join(OUT, 'data'))
for f in ('index.html', 'style.css', 'game.js'):
    shutil.copy(os.path.join(SRC, f), OUT)
# The artifact can't be installed, so it leaves out the home screen manifest and icons.
html = open(os.path.join(OUT, 'index.html'), encoding='utf-8').read()
html = re.sub(r'<link rel="(?:manifest|icon|apple-touch-icon)"[^>]*>\n', '', html)
# Pages that use storage get no automatic preview picture, so the artifact brings its own.
html = html.replace('</title>', '</title>\n<link rel="artifact-thumbnail" href="thumb.png">', 1)
shutil.copy(os.path.join(ROOT, 'scripts', 'thumb.png'), os.path.join(OUT, 'thumb.png'))
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(html)

data = json.load(open(os.path.join(SRC, 'data', 'cards.json')))
# The songs are in parts that cards.json lists; they are copied as they are.
data['cards'] = []
for part in data.get('parts', []):
    shutil.copy(os.path.join(SRC, part), os.path.join(OUT, part))
    data['cards'] += json.load(open(os.path.join(SRC, part)))
md5s = sorted(({c['cover'] for c in data['albums']} | {c['cover'] for c in data['cards'] if 'cover' in c}) - {None})
amap = {}
for s in range(0, len(md5s), GRID * GRID):
    sheet = Image.new('RGB', (GRID * TILE, GRID * TILE), (13, 7, 16))
    for i, m in enumerate(md5s[s:s + GRID * GRID]):
        img = Image.open(os.path.join(SRC, 'covers', m + '.jpg')).convert('RGB')
        img = ImageOps.fit(img, (TILE, TILE), Image.LANCZOS)
        sheet.paste(img, ((i % GRID) * TILE, (i // GRID) * TILE))
        amap[m] = [s // (GRID * GRID), i]
    sheet.save(os.path.join(OUT, 'covers', f'sheet-{s // (GRID * GRID)}.webp'), 'WEBP', quality=75, method=6)
Image.new('RGBA', (1, 1), (0, 0, 0, 0)).save(os.path.join(OUT, 'covers', 'blank.png'))

data['atlas'] = {'grid': GRID, 'ext': 'webp', 'map': amap}
if data.get('parts'): del data['cards']
json.dump(data, open(os.path.join(OUT, 'data', 'cards.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
files = sum(len(fs) for _, _, fs in os.walk(OUT))
print(f'{len(md5s)} covers in {len(amap) and max(v[0] for v in amap.values()) + 1} sheets, {files} files in dist-artifact/')
