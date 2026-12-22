"""Картинки карточек языков: пейзаж (178x104) и маленькая карта (56x56).

Запуск из корня репозитория:  python3 tools/build_cards.py <папка с геоданными> [языки через пробел]
В папке: ne_10m_admin_0_countries.json, ne_10m_admin_1_states_provinces.json,
ne_10m_lakes.json (Natural Earth), tza2.json (geoBoundaries TZA ADM2).
Ареалы ПРЕДВАРИТЕЛЬНЫЕ: их должны проверить носители.
"""
import json, random, sys
import numpy as np
from PIL import Image, ImageDraw

GEO = sys.argv[1].rstrip('/') + '/'
def load(f): return json.load(open(GEO + f, encoding='utf-8'))['features']
def hexa(s): return tuple(int(s[i:i+2], 16) for i in (1, 3, 5))

# ---------------- карты ----------------
C = load('ne_10m_admin_0_countries.json')
A1 = load('ne_10m_admin_1_states_provinces.json')
LAKES = [f for f in load('ne_10m_lakes.json')
         if f['properties'].get('name') in ('Lake Victoria', 'Lake Tanganyika', 'Lake Malawi', 'Lake Nyasa', 'Lake Turkana', 'Lake Rukwa')]
import os
D2 = load('tza2.json') if os.path.exists(GEO + 'tza2.json') and os.path.getsize(GEO + 'tza2.json') > 5000 else []  # районы нужны только для Кингурими

def country(code): return [f for f in C if f['properties'].get('ADM0_A3') == code]
def region(code, name):
    r = [f for f in A1 if f['properties'].get('adm0_a3') == code and f['properties'].get('name') == name]
    assert r, (code, name); return r
def district(name):
    r = [f for f in D2 if f['properties']['shapeName'] == name]
    assert r, name; return r

N, SS = 56, 6
def mask(feats, ext, thr=0.4):
    x0, x1, y0, y1 = ext
    im = Image.new('L', (N*SS, N*SS), 0); d = ImageDraw.Draw(im)
    P = lambda c: ((c[0]-x0)/(x1-x0)*N*SS, (y0-c[1])/(y0-y1)*N*SS)
    for f in feats:
        g = f['geometry']
        for poly in (g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]):
            d.polygon([P(c) for c in poly[0]], fill=255)
            for hole in poly[1:]: d.polygon([P(c) for c in hole], fill=0)
    a = np.array(im).reshape(N, SS, N, SS).mean(axis=(1, 3)) / 255
    return a > thr

def grow(m):
    g = m.copy()
    g[1:] |= m[:-1]; g[:-1] |= m[1:]; g[:, 1:] |= m[:, :-1]; g[:, :-1] |= m[:, 1:]
    return g

def square(lon, lat, side): return (lon-side/2, lon+side/2, lat+side/2, lat-side/2)

def kurya_from_region_map(ext):
    """Ареал курья берём из уже проверенной карты страницы языка."""
    a = np.array(Image.open('assets/maps/kikurya_region.png').convert('RGB')).astype(int)
    lon0, lon1, lat0, lat1 = 26.9, 43.9, 5.0, -12.0
    out = []
    for col in ('#A8442F', '#C98266'):
        m = (np.abs(a - hexa(col)).sum(2) < 6)
        big = np.zeros((N, N), bool)
        for r in range(N):
            for c in range(N):
                lon = ext[0] + (c+.5)/N*(ext[1]-ext[0]); lat = ext[2] - (r+.5)/N*(ext[2]-ext[3])
                j = int((lon-lon0)/(lon1-lon0)*m.shape[1]); i = int((lat0-lat)/(lat0-lat1)*m.shape[0])
                if 0 <= i < m.shape[0] and 0 <= j < m.shape[1]: big[r, c] = m[i, j]
        out.append(big)
    return out

def make_map(codes, ext, core, second=None, tint2=None):
    img = np.zeros((N, N, 3), np.uint8); img[:] = hexa('#B4CBC2')
    allc = mask(C, ext)
    img[allc] = hexa('#E4D8C0')
    home = np.zeros((N, N), bool)
    for i, c in enumerate(codes):
        m = mask(country(c), ext)
        img[m] = hexa('#E6BFA6' if (i == 0 or not tint2) else tint2); home |= m
    lakes = mask(LAKES, ext)
    # границы
    for i, c in enumerate(codes):
        m = mask(country(c), ext)
        img[grow(m) & ~m & allc] = hexa('#9C8F76' if not tint2 else '#6F6049')
    img[lakes] = hexa('#B4CBC2')
    area = core | (second if second is not None else False)
    edge = grow(area) & ~area
    img[edge] = hexa('#3A1D12')
    if second is not None: img[second & ~lakes] = hexa('#C98266')
    img[core & ~lakes] = hexa('#A8442F')
    return Image.fromarray(img)

def maps(only=None):
    want = lambda n: only is None or n in only
    ke = square(35.4, -3.2, 12.4)
    tz = square(34.9, -6.4, 12.4)
    if want('kikurya'):
        core, sec = kurya_from_region_map(ke)
        make_map(['TZA', 'KEN'], ke, core, sec).save('assets/cards/map_kikurya.png')
    if want('kinyamwezi'):
        make_map(['TZA'], tz, mask(region('TZA', 'Tabora'), tz)).save('assets/cards/map_kinyamwezi.png')
    if want('kigogo'):
        make_map(['TZA'], tz, mask(region('TZA', 'Dodoma'), tz)).save('assets/cards/map_kigogo.png')
    if want('kisukuma'):   # Мванза, Геита, Шиньянга, Симиюу: ПРЕДВАРИТЕЛЬНО, проверяют носители
        sk = np.zeros((N, N), bool)
        for r in ('Mwanza', 'Geita', 'Shinyanga', 'Simiyu'): sk |= mask(region('TZA', r), tz)
        make_map(['TZA'], tz, sk).save('assets/cards/map_kisukuma.png')
    if want('kingurimi'):
        make_map(['TZA'], tz, mask(district('Serengeti'), tz, .3)).save('assets/cards/map_kingurimi.png')
    if want('kimakonde'):  # вся Танзания в кадре, граница с Мозамбиком хорошо видна
        mz = square(36.0, -8.2, 15.0)
        make_map(['TZA', 'MOZ'], mz, mask(region('TZA', 'Mtwara'), mz),
                 mask(region('MOZ', 'Cabo Delgado'), mz), tint2='#EDCDB6').save('assets/cards/map_kimakonde.png')

# ---------------- пейзажи ----------------
W, H, G = 178, 104, 77          # G: верх полосы земли
SKY = hexa('#64ABD9')
FAR = Image.open('learn/assets/scene/far.png').convert('RGB')
GROUND = Image.open('learn/assets/scene/ground.png').convert('RGBA')

def sky():
    im = Image.new('RGB', (W, H), SKY); d = ImageDraw.Draw(im)
    for x, y, w in ((14, 16, 30), (70, 30, 22)):
        for dx, dy, r in ((0, 0, w//5), (w//3, -3, w//4), (w*2//3, 0, w//5)):
            d.ellipse((x+dx-r, y+dy-r, x+dx+r, y+dy+r), fill=hexa('#A6CFE6'))
        d.rectangle((x-w//5, y, x+w*2//3+w//5, y+w//5), fill=hexa('#A6CFE6'))
    return im, d

def hill(d, y, amp, col, seed):
    rnd = random.Random(seed); pts = [(0, H)]
    x, v = 0, y
    while x <= W+16:
        pts.append((x, v)); x += 16; v = y + rnd.randint(-amp, amp)
    d.polygon(pts + [(x, H)], fill=hexa(col))

def speckle(d, box, cols, n, seed):
    rnd = random.Random(seed)
    for _ in range(n):
        x, y = rnd.randint(box[0], box[2]), rnd.randint(box[1], box[3])
        d.line((x, y, x+rnd.randint(0, 2), y), fill=hexa(rnd.choice(cols)))

def ground(im, tint=None):
    g = GROUND.crop((200, 0, 200+W, GROUND.height))
    if tint:
        a = np.array(g).astype(float)
        lum = a[..., :3].mean(2, keepdims=True) / 90.0
        a[..., :3] = np.clip(np.array(hexa(tint)) * (0.35 + 0.65*lum), 0, 255)
        g = Image.fromarray(a.astype(np.uint8))
    im.paste(g, (0, H-g.height), g)
    return im

def outline_paste(im, layer):
    a = np.array(layer)[..., 3] > 0
    ring = grow(a) & ~a
    px = np.array(im); px[ring] = hexa('#2A1A14')
    im.paste(Image.fromarray(px)); im.paste(layer, (0, 0), layer)

def thing(im, draw):
    lay = Image.new('RGBA', (W, H), (0, 0, 0, 0)); draw(ImageDraw.Draw(lay)); outline_paste(im, lay)

def baobab(x, base, s):
    def f(d):
        bark, lit = hexa('#8C6A52'), hexa('#A88468')
        d.polygon([(x-5*s, base), (x-4*s, base-14*s), (x-5*s, base-22*s), (x+5*s, base-22*s), (x+4*s, base-14*s), (x+6*s, base)], fill=bark)
        d.polygon([(x-4*s, base-1), (x-3*s, base-20*s), (x-1*s, base-20*s), (x-2*s, base-1)], fill=lit)
        for dx, dy in ((-13, -30), (-7, -34), (1, -36), (8, -33), (13, -28)):
            d.line((x+dx*s//4, base-21*s, x+dx*s, base+dy*s), fill=bark, width=max(2, int(2*s)))
            d.ellipse((x+dx*s-4*s, base+dy*s-3*s, x+dx*s+4*s, base+dy*s+2*s), fill=hexa('#6E8B3D'))
    return f

def acacia(x, base, s, leaf='#4E7A3A'):
    def f(d):
        t = hexa('#6B4A33')
        d.line((x, base, x, base-14*s), fill=t, width=max(2, int(2*s)))
        d.line((x, base-10*s, x-8*s, base-18*s), fill=t, width=2); d.line((x, base-11*s, x+9*s, base-19*s), fill=t, width=2)
        d.ellipse((x-17*s, base-24*s, x+1*s, base-17*s), fill=hexa(leaf)); d.ellipse((x-3*s, base-26*s, x+18*s, base-18*s), fill=hexa(leaf))
        d.line((x-13*s, base-23*s, x-5*s, base-23*s), fill=hexa('#7FA050')); d.line((x+2*s, base-25*s, x+12*s, base-25*s), fill=hexa('#7FA050'))
    return f

def bushy(x, base, r, dark='#2F5E3A', lit='#4F8250'):
    def f(d):
        d.line((x, base, x, base-r*2), fill=hexa('#5B3F2C'), width=2)
        for dx, dy, k in ((-r*.7, -r*2, .8), (r*.7, -r*2.1, .8), (0, -r*2.7, 1)):
            rr = r*k; d.ellipse((x+dx-rr, base+dy-rr, x+dx+rr, base+dy+rr), fill=hexa(dark))
            d.ellipse((x+dx-rr*.7, base+dy-rr*.8, x+dx+rr*.1, base+dy), fill=hexa(lit))
    return f

def rock(x, base, w, h):
    def f(d):
        d.ellipse((x-w//2, base-h, x+w//2, base+h//2), fill=hexa('#9C8572'))
        d.ellipse((x-w//3, base-h+1, x+w//8, base-h//3), fill=hexa('#B9A48F'))
    return f

def palm(x, base, h, lean):
    def f(d):
        t = hexa('#8A6A45'); tx, ty = x+lean, base-h
        d.line([(x, base), (x+lean//3, base-h//2), (tx, ty)], fill=t, width=3)
        for y in range(base-4, base-h+4, -5): d.point((x+lean*(base-y)//h//1, y), fill=hexa('#5E452C'))
        for ex, ey in ((-18, 6), (-14, -6), (-2, -11), (12, -8), (18, 3), (7, 11)):
            d.polygon([(tx, ty), (tx+ex*.55, ty+ey*.55-3), (tx+ex, ty+ey), (tx+ex*.5, ty+ey*.5+2)], fill=hexa('#2F7A45'))
            d.line((tx, ty, tx+ex*.8, ty+ey*.8-1), fill=hexa('#6DAA55'))
        d.ellipse((tx-3, ty, tx+1, ty+4), fill=hexa('#7A5230')); d.ellipse((tx, ty+1, tx+4, ty+5), fill=hexa('#7A5230'))
    return f

PASTEL = (0.7, 0.18)     # (насыщенность x, доля кремового); герои и карты остаются яркими
def pastel(im, sat=PASTEL[0], mix=PASTEL[1]):
    h, s_, v = im.convert('RGB').convert('HSV').split()
    s_ = s_.point(lambda p: int(p * sat))
    im = Image.merge('HSV', (h, s_, v)).convert('RGB')
    return Image.blend(im, Image.new('RGB', im.size, (247, 243, 236)), mix)

def scene_kikurya():
    im = Image.new('RGB', (W, H), SKY)
    im.paste(FAR.crop((200, FAR.height-H, 200+W, FAR.height)), (0, 0))
    return ground(im)

def scene_kigogo():          # сухая саванна, баобабы, камни (Додома)
    im, d = sky()
    hill(d, 56, 5, '#B79A7A', 3); hill(d, 63, 3, '#C9A86A', 4)
    d.rectangle((0, 68, W, H), fill=hexa('#D3B36C'))
    speckle(d, (0, 66, W, G), ['#B8924E', '#E6CB88', '#A88444'], 220, 5)
    thing(im, rock(108, 66, 22, 12)); thing(im, rock(122, 67, 14, 8))
    thing(im, baobab(82, 74, 1.4)); thing(im, baobab(24, 70, .8))
    return ground(im, '#C98A52')

def scene_kinyamwezi():      # редколесье миомбо (Табора)
    im, d = sky()
    hill(d, 54, 4, '#8FB36B', 7); hill(d, 62, 3, '#769E52', 8)
    d.rectangle((0, 68, W, H), fill=hexa('#9DAE57'))
    for i, x in enumerate(range(6, W, 17)): thing(im, bushy(x, 67, 4+i % 2, '#4C7A45', '#6C9A58'))
    d = ImageDraw.Draw(im)
    speckle(d, (0, 68, W, G), ['#C2BC6A', '#7E9444'], 180, 9)
    thing(im, bushy(62, 74, 8)); thing(im, bushy(104, 73, 6)); thing(im, bushy(160, 76, 9))
    return ground(im, '#A85C3C')

def scene_kimakonde():       # океан и пальмы (Мтвара)
    im, d = sky()
    d.rectangle((0, 50, W, 70), fill=hexa('#2E86A8')); d.line((0, 50, W, 50), fill=hexa('#8FD0D8'))
    speckle(d, (0, 52, W, 66), ['#5FB6C4', '#8FD0D8', '#2A7494'], 110, 11)
    d.rectangle((0, 68, W, 69), fill=hexa('#F4F1E4'))
    d.rectangle((0, 70, W, H), fill=hexa('#E6CC92'))
    speckle(d, (0, 71, W, G), ['#D2B276', '#F3E0B0'], 120, 12)
    d.polygon([(24, 61), (44, 61), (40, 65), (28, 65)], fill=hexa('#6B4428'))   # лодка дау
    d.polygon([(34, 42), (34, 60), (21, 58)], fill=hexa('#F4ECD8'))
    thing(im, palm(70, 78, 48, 8)); thing(im, palm(90, 74, 34, -7)); thing(im, palm(146, 80, 26, -6))
    return ground(im, '#D6AE72')

def scene_kingurimi():       # равнины Серенгети, зонтичные акации
    im, d = sky()
    hill(d, 58, 3, '#9BA873', 13); d.rectangle((0, 63, W, H), fill=hexa('#D9B857'))
    speckle(d, (0, 63, W, G), ['#C29A3E', '#EDD37A', '#B08A36'], 300, 14)
    thing(im, acacia(72, 72, 1.6)); thing(im, acacia(128, 65, .7, '#6A8A48')); thing(im, acacia(24, 75, 1.0))
    for x in (12, 30, 96, 112, 146):
        d = ImageDraw.Draw(im)
        for k in (-2, 0, 2): d.line((x, 78, x+k, 72), fill=hexa('#8F7A2C'))
    return ground(im, '#B47440')

def papyrus(x, base, h):
    def f(d):
        g, l = hexa('#4F7D3A'), hexa('#7FAE55')
        for dx in (-3, -1, 0, 2, 3):
            d.line((x+dx, base, x+dx*2, base-h), fill=g if dx % 2 else l, width=1)
        for dx in (-6, -3, 0, 4, 6):
            d.line((x+dx*2//1, base-h, x+dx*2+dx, base-h-3), fill=l)
    return f

def canoe(x, y):
    def f(d):
        d.polygon([(x, y-1), (x+30, y-1), (x+26, y+4), (x+5, y+4)], fill=hexa('#7A5233'))
        d.line((x+3, y+1, x+27, y+1), fill=hexa('#A87C4F'))
        d.line((x+9, y-1, x+22, y-6), fill=hexa('#5B3F2C'))              # шест
        d.ellipse((x+21, y-8, x+24, y-5), fill=hexa('#5B3F2C'))
    return f

def cow(x, base, col='#8A5A3C', spot='#EADFC4'):
    """Зебу сбоку, мордой вправо: горб, изогнутые рога, четыре ноги, хвост с кисточкой (около 22x15 пикселей)."""
    def f(d):
        C, S, D, H = hexa(col), hexa(spot), hexa('#4A3020'), hexa('#EFE6CF')
        R = lambda x0, y0, x1, y1, c: d.rectangle((x+x0, base+y0, x+x1, base+y1), fill=c)
        R(0, -11, 0, -5, D); R(-1, -5, 0, -4, D)                         # хвост с кисточкой
        R(3, -4, 4, 0, D); R(12, -4, 13, 0, D)                           # дальние ноги
        R(1, -10, 15, -4, C); R(0, -9, 0, -6, C)                         # туловище
        R(10, -13, 14, -10, C); R(11, -14, 13, -14, C)                   # горб
        R(3, -8, 6, -6, S); R(9, -7, 12, -5, S)                          # пятна
        R(2, -4, 3, 0, C); R(6, -4, 7, 0, C); R(11, -4, 12, 0, C); R(14, -4, 15, 0, C)    # ноги
        R(15, -9, 18, -5, C); R(18, -7, 20, -5, S)                       # шея, голова, морда
        R(15, -10, 15, -10, C)                                           # ухо
        R(17, -12, 17, -10, H); R(18, -13, 19, -13, H); R(19, -14, 19, -14, H)   # рог
        R(15, -12, 15, -11, H); R(14, -13, 14, -13, H)                   # второй рог
    return f

def cotton(x, base):
    def f(d):
        d.ellipse((x-4, base-8, x+4, base), fill=hexa('#4F8250'))
        d.arc((x-4, base-8, x+4, base), 200, 340, fill=hexa('#7FAE55'))
        for dx, dy in ((-3, -7), (1, -6), (-1, -4), (3, -3), (-3, -2), (1, -1)): d.rectangle((x+dx, base+dy, x+dx+1, base+dy+1), fill=hexa('#FAF6EA'))
    return f

def scene_kisukuma():        # берег озера Виктория, коровы, хлопковое поле (Мванза)
    im, d = sky()
    hill(d, 44, 2, '#9DBBB2', 21)                                   # дальний берег в дымке
    d.rectangle((0, 46, W, 59), fill=hexa('#4E9AA0')); d.line((0, 46, W, 46), fill=hexa('#A9D6D4'))
    speckle(d, (0, 48, W, 58), ['#78BDBD', '#A9D6D4', '#3F878F'], 110, 22)
    d.rectangle((0, 59, W, 60), fill=hexa('#DCD2B4'))                # узкая полоска песка
    d.rectangle((0, 61, W, H), fill=hexa('#86A957'))
    speckle(d, (0, 62, W, G), ['#6F9446', '#A5C16A', '#C7C97A'], 260, 23)
    thing(im, canoe(88, 52))
    for x in (6, 84, 122, 160): thing(im, papyrus(x, 62, 7 + x % 4))
    thing(im, cow(82, 75)); thing(im, cow(105, 77, '#E6D8BC', '#8A5A3C'))
    for x in range(137, 176, 13): thing(im, cotton(x, 69))
    for x in range(130, 176, 13): thing(im, cotton(x, 76))
    return ground(im, '#B07A4E')

if __name__ == '__main__':
    args = sys.argv[2:]                   # например: python3 tools/build_cards.py <геоданные> kisukuma kimakonde
    scenes_only = '--scenes' in args      # --scenes: пересобрать только пейзажи, карты не трогать
    only = [a for a in args if a != '--scenes'] or None
    if not scenes_only: maps(only)
    for name in ('kikurya', 'kisukuma', 'kigogo', 'kinyamwezi', 'kimakonde', 'kingurimi'):
        if only is None or name in only:
            pastel(globals()['scene_'+name]()).save(f'assets/cards/scene_{name}.png', optimize=False)
