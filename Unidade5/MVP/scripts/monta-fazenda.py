# Monta os dados da fazenda de demonstração a partir do Sentinel-2 L2A (Planetary Computer) e do Open-Meteo.
# Uso: python -I monta.py <pasta do app>
import sys, os, json, math, shutil, urllib.request, numpy as np, rasterio, planetary_computer as pc
from pystac_client import Client
from rasterio.warp import transform_bounds, reproject, Resampling
from rasterio.transform import from_bounds
from PIL import Image, ImageDraw

APP = sys.argv[1]
W, S, E, N = -47.580, -16.325, -47.520, -16.275          # Cristalina (GO)
GW, GH = 325, 271                                         # grade de ~20 m
IW, IH = 1080, 900                                        # imagens do mapa
LAT, LON = (S + N) / 2, (W + E) / 2

# ---- talhões em pixels da imagem 1080x900 (traçados sobre o Esri) -> % da cena
def circ(cx, cy, r, n=48, fora=None):
    pts = []
    for k in range(n):
        a = 2 * math.pi * k / n
        x, y = cx + r * math.cos(a), cy + r * math.sin(a)
        if fora:  # empurra para fora do pivô vizinho (meia-lua)
            fx, fy, fr = fora
            d = math.hypot(x - fx, y - fy)
            if d < fr: x, y = fx + (x - fx) / d * fr, fy + (y - fy) / d * fr
        pts.append((x, min(899, max(0, y))))
    return pts
T1 = (468, 676, 105)
TAL = {
  'T1': ('Pivô 1', 'Soja', circ(*T1)),
  'T2': ('Pivô 2', 'Milho', circ(513, 572, 100, fora=T1)),
  'T3': ('Pivô 3', 'Milho', circ(607, 474, 44)),
  'T4': ('Pivô 4', 'Soja', circ(340, 572, 44)),
  'T5': ('Pivô 5', 'Milho', circ(385, 852, 104)),
  'T6': ('Talhão 6', 'Soja', [(192, 212), (400, 140), (625, 108), (585, 200), (325, 285), (205, 325)]),
  'T7': ('Talhão 7', 'Soja', [(305, 300), (325, 288), (585, 203), (700, 272), (645, 330), (640, 412), (498, 470), (440, 450), (390, 430), (305, 452), (300, 380)]),
  'T8': ('Talhão 8', 'Soja', [(590, 110), (835, 78), (860, 210), (725, 270), (585, 200)]),
  'T9': ('Talhão 9', 'Milho', [(730, 275), (865, 215), (890, 415), (735, 400)]),
  'T10': ('Talhão 10', 'Soja', [(868, 212), (980, 155), (1040, 280), (1058, 440), (895, 420)]),
  'T11': ('Talhão 11', 'Soja', [(735, 412), (890, 425), (870, 640), (665, 670), (700, 500)]),
  'T12': ('Talhão 12', 'Soja', [(895, 430), (1058, 450), (1065, 610), (870, 640)]),
  'T13': ('Talhão 13', 'Soja', [(665, 675), (870, 645), (825, 830), (635, 875)]),
  'T14': ('Talhão 14', 'Soja', [(872, 645), (1065, 615), (1070, 740), (930, 815), (830, 830)]),
}
pct = {k: [[round(x / IW * 100, 3), round(y / IH * 100, 3)] for x, y in v[2]] for k, v in TAL.items()}
SEDE = [720 / IW * 100, 272 / IH * 100]

def mascara(poly, w, h):
    im = Image.new('L', (w, h), 0)
    ImageDraw.Draw(im).polygon([(p[0] / 100 * w, p[1] / 100 * h) for p in poly], fill=1)
    return np.array(im, bool)
MASK = {k: mascara(v, GW, GH) for k, v in pct.items()}

cat = Client.open('https://planetarycomputer.microsoft.com/api/stac/v1', modifier=pc.sign_inplace)
def banda(item, nome, gw, gh, res=Resampling.bilinear):
    with rasterio.open(item.assets[nome].href) as src:
        b = transform_bounds('EPSG:4326', src.crs, W, S, E, N)
        win = src.window(*b).round_offsets().round_lengths()
        a = src.read(1, window=win, boundless=True).astype('float32')
        out = np.zeros((gh, gw), 'float32')
        reproject(a, out, src_transform=src.window_transform(win), src_crs=src.crs, dst_transform=from_bounds(W, S, E, N, gw, gh), dst_crs='EPSG:4326', resampling=res)
        return out

ind = os.path.join(APP, 'public/indices'); shutil.rmtree(ind, ignore_errors=True); os.makedirs(ind)
pas, itens, ndvis = [], {}, {}
for ini, fim, safra in [('2025-09-20', '2026-05-31', '2526'), ('2024-09-20', '2025-05-31', '2425')]:
    vistos = set()
    for it in sorted(cat.search(collections=['sentinel-2-l2a'], bbox=[W, S, E, N], datetime=f'{ini}/{fim}', query={'eo:cloud_cover': {'lt': 50}}).items(), key=lambda i: i.datetime):
        d = it.datetime.strftime('%Y%m%d')
        if d in vistos: continue
        try:
            scl = banda(it, 'SCL', GW, GH, Resampling.nearest)
            nuv = float(np.isin(scl, [3, 8, 9, 10]).mean())
            if nuv > 0.08: continue
            off = 1000
            r = {k: (banda(it, k, GW, GH) - off) / 10000 for k in ['B04', 'B05', 'B08', 'B8A', 'B11']}
            e = 1e-6
            idx = {'ndvi': (r['B08'] - r['B04']) / (r['B08'] + r['B04'] + e), 'ndwi': (r['B8A'] - r['B11']) / (r['B8A'] + r['B11'] + e),
                   'ndre': (r['B8A'] - r['B05']) / (r['B8A'] + r['B05'] + e),
                   'msavi': (2 * r['B08'] + 1 - np.sqrt(np.clip((2 * r['B08'] + 1) ** 2 - 8 * (r['B08'] - r['B04']), 0, None))) / 2}
            for k, v in idx.items():
                Image.fromarray(np.clip((np.nan_to_num(v) + 1) / 2 * 250, 0, 250).astype('uint8')).save(f'{ind}/{d}-{k}.png', optimize=True)
            vistos.add(d); itens[d] = it; ndvis[d] = np.nan_to_num(idx['ndvi'])
            pas.append({'d': d, 'safra': safra, 'nuvem': round(nuv * 100), 'ndvi': round(float(np.nanmean(idx['ndvi'])), 3)})
            print(d, safra, round(nuv * 100), flush=True)
        except Exception as ex:
            print('falhou', d, ex, flush=True)
json.dump(pas, open(f'{ind}/indice.json', 'w'))

# ---- 6 datas-chave da safra 25/26 (a mais próxima de cada fase)
d26 = [p['d'] for p in pas if p['safra'] == '2526']
alvo = [('20251006', 'Plantio'), ('20251115', 'Emergência'), ('20251225', 'Pleno vigor'), ('20260120', 'Enchimento'), ('20260220', 'Colheita'), ('20260420', 'Safrinha')]
dia = lambda s: (int(s[:4]) * 372 + int(s[4:6]) * 31 + int(s[6:]))
chave, fases = [], {}
for a, f in alvo:
    c = min((x for x in d26 if x not in chave), key=lambda x: abs(dia(x) - dia(a)))
    chave.append(c); fases[c] = f
chave.sort(); fases = {k: fases[k] for k in chave}
atual = [k for k, v in fases.items() if v == 'Pleno vigor'][0]
print('datas-chave', fases, flush=True)

cenas = os.path.join(APP, 'public/cenas'); grades = os.path.join(APP, 'public/grades')
for p in (cenas, grades):
    for f in os.listdir(p):
        if f[:2] == '20': os.remove(os.path.join(p, f))
def rampa(v):  # RdYlGn em 0..0,9
    st = [(0, (165, 0, 38)), (.25, (244, 109, 67)), (.5, (254, 224, 139)), (.7, (166, 217, 106)), (1, (0, 104, 55))]
    t = np.clip(v / 0.9, 0, 1); out = np.zeros(v.shape + (3,), 'float32')
    for (a, ca), (b, cb) in zip(st, st[1:]):
        m = (t >= a) & (t <= b); f = ((t - a) / (b - a))[m]
        for k in range(3): out[..., k][m] = ca[k] + (cb[k] - ca[k]) * f
    return out.astype('uint8')
for d in chave:
    it = itens[d]
    rgb = np.stack([(banda(it, b, IW, IH) - 1000) / 10000 for b in ['B04', 'B03', 'B02']], -1)
    rgb = np.clip((np.clip(rgb, 0, None) / 0.18) ** (1 / 1.6), 0, 1)
    Image.fromarray((rgb * 255).astype('uint8')).save(f'{cenas}/{d}-rgb.jpg', quality=84)
    b4, b8 = [(banda(it, b, IW, IH) - 1000) / 10000 for b in ['B04', 'B08']]
    Image.fromarray(rampa((b8 - b4) / (b8 + b4 + 1e-6))).save(f'{cenas}/{d}-ndvi.jpg', quality=84)
    Image.fromarray(np.clip(ndvis[d] * 250, 0, 250).astype('uint8')).save(f'{grades}/{d}.png', optimize=True)

# ---- série dos talhões 1 e 2 (todas as datas da safra) e manchas de vigor baixo na data atual
serie = [{'d': f'{d[:4]}-{d[4:6]}-{d[6:]}', 'A': round(float(ndvis[d][MASK['T1']].mean()), 3), 'B': round(float(ndvis[d][MASK['T2']].mean()), 3)} for d in d26]
from collections import deque
nv = ndvis[atual]; ha_cel = (6404 / GW) * (5549 / GH) / 10000
zonas = []
for k, m in MASK.items():
    vals = nv[m]; med = float(np.median(vals))
    if med < 0.45: continue                     # talhão sem lavoura de pé nesta data
    baixo = m & (nv < med * 0.86)
    vis = np.zeros_like(baixo); melhor = None
    for y0, x0 in zip(*np.nonzero(baixo)):
        if vis[y0, x0]: continue
        q, cel = deque([(y0, x0)]), []; vis[y0, x0] = True
        while q:
            y, x = q.popleft(); cel.append((y, x))
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                yy, xx = y + dy, x + dx
                if 0 <= yy < GH and 0 <= xx < GW and baixo[yy, xx] and not vis[yy, xx]: vis[yy, xx] = True; q.append((yy, xx))
        if not melhor or len(cel) > len(melhor): melhor = cel
    if melhor and len(melhor) * ha_cel >= 0.4:
        ys, xs = zip(*melhor)
        zonas.append({'t': k, 'cx': round((np.mean(xs) + .5) / GW * 100, 2), 'cy': round((np.mean(ys) + .5) / GH * 100, 2), 'ha': round(len(melhor) * ha_cel, 2),
                      'ndvi': round(float(np.mean([nv[y, x] for y, x in melhor])), 3), 'ref': round(med, 3),
                      'w': round((max(xs) - min(xs) + 1) / GW * 100, 2), 'h': round((max(ys) - min(ys) + 1) / GH * 100, 2)})
zonas.sort(key=lambda z: z['ha'] * (1 - z['ndvi'] / z['ref']), reverse=True)
zonas = zonas[:6]
print('manchas', [(z['t'], z['ha']) for z in zonas], flush=True)

# ---- clima real (Open-Meteo histórico) dos 14 dias até a data atual
fim = f'{atual[:4]}-{atual[4:6]}-{atual[6:]}'
import datetime as dt
ini = (dt.date.fromisoformat(fim) - dt.timedelta(days=13)).isoformat()
u = f'https://archive-api.open-meteo.com/v1/archive?latitude={LAT:.3f}&longitude={LON:.3f}&start_date={ini}&end_date={fim}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,relative_humidity_2m_mean&hourly=temperature_2m,relative_humidity_2m&timezone=America%2FSao_Paulo'
j = json.load(urllib.request.urlopen(u, timeout=60)); dd = j['daily']
clima = [{'d': dd['time'][i], 'tmax': dd['temperature_2m_max'][i], 'tmin': dd['temperature_2m_min'][i], 'chuva': dd['precipitation_sum'][i], 'ur': round(dd['relative_humidity_2m_mean'][i])} for i in range(len(dd['time']))]
agora = {'t': j['hourly']['temperature_2m'][-18], 'ur': j['hourly']['relative_humidity_2m'][-18]}

dados = json.load(open(os.path.join(APP, 'src/data/dados.json')))
dados.update({'datas': chave, 'fases': fases, 'atual': atual, 'nuvem': {p['d']: p['nuvem'] for p in pas if p['d'] in chave},
              'imgs': {d: {'rgb': f'cenas/{d}-rgb.jpg', 'ndvi': f'cenas/{d}-ndvi.jpg'} for d in chave}, 'serie': serie, 'zonas': zonas,
              'clima': clima, 'agora': agora, 'bbox': [W, S, E, N], 'mpx': [6404 / IW, 5549 / IH], 'sede': SEDE,
              'meta': {k: {'nome': v[0], 'cult': v[1]} for k, v in TAL.items()}, 'local': {'mun': 'Cristalina (GO)', 'centro': [LON, LAT]}})
json.dump(dados, open(os.path.join(APP, 'src/data/dados.json'), 'w'), ensure_ascii=False)
json.dump(pct, open(os.path.join(APP, 'src/data/talhoes.json'), 'w'))
print('pronto', atual, len(pas), 'passagens', flush=True)
