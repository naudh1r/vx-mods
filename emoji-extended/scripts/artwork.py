"""Regenerate checked-in offline data. Python 3.11+, Pillow 12.3.0."""
import collections
import hashlib
import io
import json
import pathlib
import sys
import urllib.request
import zipfile

from PIL import Image, features

ROOT = pathlib.Path(__file__).resolve().parents[1]
CACHE = pathlib.Path(sys.argv[1]).resolve()
CACHE.mkdir(exist_ok=True, parents=True)
OUT = ROOT / 'assets/openmoji'
UPSTREAM = 'https://raw.githubusercontent.com/hfg-gmuend/openmoji/f9fc506a3f913be9897ab0181d611d4c910a4104/'
GROUPS = dict(zip(['smileys-emotion', 'people-body', 'animals-nature', 'food-drink',
                   'activities', 'travel-places', 'objects', 'symbols', 'flags'],
                  'smileys people nature food activities travel objects symbols flags'.split()))


def fetch(name, url, checksum):
    path = CACHE / name
    if path.exists():
        data = path.read_bytes()
    else:
        with urllib.request.urlopen(url, timeout=90) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError(f'Unexpected input {path}')
    if not path.exists():
        path.write_bytes(data)
    return data


def key(glyph):
    return glyph.replace('\ufe0f', '')


def write(name, obj):
    (ROOT / 'src' / name).write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')


metadata = json.loads(fetch('om17.json', UPSTREAM + 'data/openmoji.json',
    'ab181dd523021dfbe2b98a13d96ab384b7b3014d17815261bc267fb39d9a211b'))
art = zipfile.ZipFile(io.BytesIO(fetch('om.zip',
    'https://github.com/hfg-gmuend/openmoji/releases/download/17.0.0/openmoji-72x72-color.zip',
    'fee0c272d0105f5b37e63dcc60c3759bda5a90c5ba2b160f64eaa768149eb5e9')))
test = fetch('u17',
    'https://raw.githubusercontent.com/unicode-org/unicodetools/main/unicodetools/data/emoji/17.0/emoji-test.txt',
    '1d8a944f88d7952f7ef7c5167fef3c67995bcae24543949710231b03a201acda').decode()
records = [r for r in metadata if r['group'] in GROUPS]
by_key = {key(r['emoji']): r for r in records}
glyphs = {}
names = {}
for line in test.splitlines():
    if '; fully-qualified' in line:
        glyph = ''.join(chr(int(n, 16)) for n in line.split(';')[0].split())
        glyphs[key(glyph)] = glyph
        names[glyph] = line.split('# ', 1)[1].split(' ', 2)[2].lower()
if len(records) != len(by_key) or len(glyphs) != 3944 or glyphs.keys() != by_key.keys():
    raise ValueError('Unicode and artwork coverage differ')

sheets = collections.defaultdict(list)
tones = collections.defaultdict(dict)
catalogue = {name: [] for name in GROUPS.values()}
authors = set()
for k, glyph in glyphs.items():
    r = by_key[k]
    authors.add(r['openmoji_author'])
    tone = r['skintone']
    group = GROUPS[r['group']]
    sheets[group if not tone else f'tone{tone}' if isinstance(tone, int) else 'mixed'].append(glyph)
    if isinstance(tone, int):
        base = glyphs[key(r['skintone_base_emoji'])]
        tones[base][tone] = glyph
    if not tone:
        tags = dict.fromkeys(t.strip().lower() for field in ('tags', 'openmoji_tags')
                             for t in r[field].split(',') if t.strip())
        catalogue[group].append([glyph, names[glyph], ' '.join(tags)])

# One decode covers the default Recent list and the tone hand.
first = ['😂','😭','❤️','👍','🍆','😳','🔥','🥺','✋']
for group, items in sheets.items():
    sheets[group] = [g for g in items if g not in first]
sheets['smileys'] = first + sheets['smileys']

# Tile index is page * 9 + row * 3 + column. Two clear pixels surround every tile.
index = {}
page = 0
for entries in sheets.values():
    for offset in range(0, len(entries), 9):
        sheet = Image.new('RGBA', (3 * 76, 3 * 76))
        for tile, glyph in enumerate(entries[offset:offset+9]):
            png = art.read(by_key[key(glyph)]['hexcode'] + '.png')
            image = Image.open(io.BytesIO(png)).convert('RGBA')
            if image.size != (72, 72) or not image.getbbox():
                raise ValueError(glyph)
            sheet.paste(image, (tile % 3 * 76 + 2, tile // 3 * 76 + 2))
            index[key(glyph)] = page * 9 + tile
        path = OUT / f'page-{page}.webp'
        sheet.save(path, lossless=True, method=4)
        with Image.open(path) as decoded:
            if decoded.convert('RGBa').tobytes() != sheet.convert('RGBa').tobytes():
                raise ValueError(f'WebP round trip failed: {path}')
        page += 1
for old in OUT.glob('page-*.webp'):
    if old.stem.removeprefix('page-').isdigit() and int(old.stem[5:]) >= page:
        old.unlink()
if len(index) != 3944 or len(set(index.values())) != len(index):
    raise ValueError('Missing or duplicate tile')
write('emojiArt.json', index)
write('emojiData.json', catalogue)
write('emojiTones.json', {base: [variants[i] for i in range(1, 6)] for base, variants in tones.items()})
(OUT / 'CREDITS.txt').write_text('OpenMoji 17.0.0 contributors to these images\n' + '\n'.join(sorted(authors)) + '\n', encoding='utf-8', newline='\n')
print(len(index), 'pictures,', len(tones), 'tone sets,', page, 'pages. WebP', features.version('webp'))
