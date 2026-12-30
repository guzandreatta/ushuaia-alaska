"""Zona piloto Ushuaia: genera assets/zonas/ushuaia.{png,json} y corrige la RN3 en roads.json.

Uso:  python3 -m venv /tmp/geo && /tmp/geo/bin/pip install numpy scipy pillow rasterio
      /tmp/geo/bin/python tools/geo/ushuaia.py [carpeta_cache]

PNG: R*256+G = (altura + 64) * 4 en metros, B = clase de suelo de ESA WorldCover (el mar va bajo cero).
Datos: Copernicus DEM GLO-30, ESA WorldCover 2021 (CC BY 4.0), © OpenStreetMap contributors (ODbL).
"""
import heapq, json, math, os, subprocess, sys
import numpy as np, rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.warp import reproject
from scipy import ndimage
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ushuaia_geo'; os.makedirs(CACHE, exist_ok=True)
W, S, E, N = -68.85, -54.99, -67.95, -54.65
NX, NY = 1280, 840                                   # ~45 m por píxel
MY, MX = 111320.0, 111320.0 * math.cos(math.radians(-54.8))
EDGE = 7488                                          # tramo de roads.json que cruza la zona
INICIO = (-54.8069, -68.3137)                        # ENDS.S de game.js

def bajar(url, nombre, data=None):
    p = os.path.join(CACHE, nombre)
    if not os.path.exists(p):
        subprocess.run(['curl', '-sf', '-m', '170', '-A', 'terrain-script/1.0', '-o', p + '.tmp', url] + (['--data-urlencode', 'data=' + data] if data else []), check=True)
        os.replace(p + '.tmp', p)
    return p

# ---------- relieve y suelo ----------
dst = from_bounds(W, S, E, N, NX, NY)
alt = np.full((NY, NX), np.nan, np.float32)
for w in (69, 68):
    n = f'Copernicus_DSM_COG_10_S55_00_W{w:03d}_00_DEM'
    with rasterio.open(bajar(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif', n + '.tif')) as r:
        t = np.full((NY, NX), np.nan, np.float32)
        reproject(rasterio.band(r, 1), t, dst_transform=dst, dst_crs='EPSG:4326', dst_nodata=np.nan, resampling=Resampling.average)
        alt = np.where(np.isnan(alt), t, alt)
alt = np.nan_to_num(alt)
wc = os.path.join(CACHE, 'worldcover.npy')
if not os.path.exists(wc):
    with rasterio.open('/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_S57W069_Map.tif') as r:
        c = np.zeros((NY, NX), np.uint8)
        reproject(rasterio.band(r, 1), c, dst_transform=dst, dst_crs='EPSG:4326', resampling=Resampling.mode)
        np.save(wc, c)
suelo = np.load(wc)
mar, k = ndimage.label((alt < 1.0) & ((suelo == 80) | (suelo == 0)))
tam = np.bincount(mar.ravel()); tam[0] = 0
mar = np.isin(mar, np.where(tam > 60)[0])            # el canal y las bahías; las lagunas chicas quedan como suelo azul
prof = ndimage.distance_transform_edt(mar) * 45
alt = np.where(mar, -np.minimum(1.5 + prof * 0.04, 40), np.maximum(ndimage.gaussian_filter(np.where(mar, 1, alt), 0.6), 1.2))
suelo = np.where(mar, 80, np.where((suelo == 80) & (ndimage.distance_transform_edt(~mar) < 5), 60, suelo))  # la orilla no es agua: evita manchas azules
v = np.round((alt + 64) * 4).astype(np.uint16)
Image.fromarray(np.dstack([v >> 8, v & 255, suelo]).astype(np.uint8)).save(f'{ROOT}/assets/zonas/ushuaia.png', optimize=True)

# ---------- OpenStreetMap ----------
q = '''[out:json][timeout:90];(way[highway~"^(trunk|primary|secondary|tertiary|unclassified|residential|motorway|trunk_link|primary_link)$"](-54.90,-68.65,-54.68,-67.88);
way[building](-54.90,-68.65,-54.68,-68.05););out tags geom;'''
osm = json.load(open(bajar('https://overpass-api.de/api/interpreter', 'osm.json', q)))['elements']
vias = [e for e in osm if 'highway' in e['tags']]
xy = lambda la, lo: ((lo - INICIO[1]) * MX, (la - INICIO[0]) * MY)

# camino por la costa: el más corto entre puntos de paso, sobre la red real
G = {}
for e in vias:
    f = {'trunk': 1, 'primary': 1, 'secondary': 1.3, 'tertiary': 1.5}.get(e['tags']['highway'], 2.5)
    P = [(p['lat'], p['lon']) for p in e['geometry']]
    for a, b in zip(P, P[1:]):
        d = math.dist(xy(*a), xy(*b)) * f; G.setdefault(a, []).append((b, d)); G.setdefault(b, []).append((a, d))
def cerca(p): return min(G, key=lambda n: math.dist(xy(*n), xy(*p)))
def camino(a, b):
    D, prev, H = {a: 0}, {}, [(0, a)]
    while H:
        d, u = heapq.heappop(H)
        if u == b: break
        if d > D[u]: continue
        for w_, l in G[u]:
            if d + l < D.get(w_, 1e18): D[w_] = d + l; prev[w_] = u; heapq.heappush(H, (d + l, w_))
    assert b in D, f'sin conexión {a} {b}'
    r = [b]
    while r[-1] != a: r.append(prev[r[-1]])
    return r[::-1]
def ruta(*ps):
    ps = [cerca(p) for p in ps]; r = [ps[0]]
    for a, b in zip(ps, ps[1:]): r += camino(a, b)[1:]
    return r
def simplificar(P, tol, paso):                       # Douglas-Peucker y separación mínima
    Q = [xy(*p) for p in P]; keep = {0, len(P) - 1}; st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop(); (x1, y1), (x2, y2) = Q[a], Q[b]; L = math.hypot(x2 - x1, y2 - y1) or 1; m, mi = 0, 0
        for i in range(a + 1, b):
            d = abs((Q[i][0] - x1) * (y2 - y1) - (Q[i][1] - y1) * (x2 - x1)) / L if L > 1 else math.dist(Q[i], Q[a])
            if d > m: m, mi = d, i
        if m > tol: keep.add(mi); st += [(a, mi), (mi, b)]
    out = []
    for i in sorted(keep):
        if not out or i == len(P) - 1 or math.dist(Q[i], Q[out[-1]]) >= paso: out.append(i)
    return [P[i] for i in out]
COSTA = (-54.8083, -68.3075)                         # Av. Maipú, frente al muelle
FIN_ASFALTO = (-54.82691, -68.36377)                 # según la etiqueta surface de OSM
roads = json.load(open(f'{ROOT}/roads.json')); Q = roads['q']; ed = roads['edges'][EDGE]
este_n = (roads['nodes'][2 * ed[0] + 1] / Q, roads['nodes'][2 * ed[0]] / Q)
este = ruta(este_n, (-54.8040, -68.2935), COSTA)
oeste = ruta(COSTA, FIN_ASFALTO)
parque = ruta(FIN_ASFALTO, (-54.8563, -68.5757))
print('empalme este a', round(math.dist(xy(*este[0]), xy(*este_n))), 'm del nodo; el oeste termina en', parque[-1])
este, oeste, parque = (simplificar(r, 3, 22) for r in (este, oeste, parque))
assert max(map(len, (este, oeste, parque))) < 500, 'el juego admite 511 segmentos por tramo'
def poner(i, a, b, cls, nombre, P):
    pa = (roads['nodes'][2 * a], roads['nodes'][2 * a + 1]); dl = []; x, y = pa
    for la, lo in P:
        dx, dy = round(lo * Q - x, 2), round(la * Q - y, 2); dl += [dx, dy]; x += dx; y += dy
    roads['edges'][i:i + 1] = [[a, b, cls, nombre, dl]]
if '3' not in roads['names']: roads['names'].append('3')
rn3 = roads['names'].index('3'); fin = 6608
if len(roads['edges']) == 13060:                     # primera corrida: nodos nuevos en la costa y al fin del asfalto, y sus dos tramos
    roads['nodes'] += [0] * 4; roads['edges'] += [None, None]
asf_n = len(roads['nodes']) // 2 - 1; costa_n = asf_n - 1; nuevo = len(roads['edges']) - 2
for x in roads['edges']:                             # los tramos que salen del empalme conservan su trazado
    if x and x[0] == ed[0] and x is not ed and x[4]: x[4][0] = round(x[4][0] + (este_n[1] - este[0][1]) * Q, 2); x[4][1] = round(x[4][1] + (este_n[0] - este[0][0]) * Q, 2)
for n, p in ((ed[0], este[0]), (costa_n, oeste[0]), (asf_n, parque[0]), (fin, parque[-1])): roads['nodes'][2 * n:2 * n + 2] = [round(p[1] * Q, 2), round(p[0] * Q, 2)]
poner(EDGE, ed[0], costa_n, 1, rn3, este[1:-1])
poner(nuevo, costa_n, asf_n, 1, rn3, oeste[1:-1])
poner(nuevo + 1, asf_n, fin, 2, rn3, parque[1:-1])  # camino de ripio al parque nacional
json.dump(roads, open(f'{ROOT}/roads.json', 'w'), ensure_ascii=False, separators=(',', ':'))

# calles y edificios
eje = np.array([p for r in (este, oeste, parque) for a, b in zip([xy(*p) for p in r], [xy(*p) for p in r][1:]) for p in np.linspace(a, b, max(2, int(math.dist(a, b) / 4)))])
calles = []
for e in vias:
    if e['tags']['highway'] in ('unclassified',) or not all(-68.45 < p['lon'] < -68.18 for p in e['geometry']): continue
    P = simplificar([(p['lat'], p['lon']) for p in e['geometry']], 1.5, 3)
    calles.append([c for la, lo in P for c in (round((lo - W) * 1e5), round((la - S) * 1e5))])
edif = []
for e in osm:
    if 'building' not in e['tags']: continue
    P = np.array([xy(p['lat'], p['lon']) for p in e['geometry'][:-1]]); x, y = P[:, 0], P[:, 1]
    area = abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))) / 2
    if area < 18: continue
    mej = None
    for a, b in zip(P, np.roll(P, -1, 0)):            # rectángulo mínimo apoyado en alguna pared
        t = math.atan2(b[1] - a[1], b[0] - a[0]); R = P @ np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]])
        lo_, hi = R.min(0), R.max(0); s = np.prod(hi - lo_)
        if mej is None or s < mej[0]: mej = (s, t, hi - lo_, (hi + lo_) / 2)
    s, t, (w, d), c = mej; f = math.sqrt(min(1, area / s)); w *= f; d *= f
    cx, cy = c[0] * math.cos(t) - c[1] * math.sin(t), c[0] * math.sin(t) + c[1] * math.cos(t)
    r = eje - (cx, cy); u, n = np.abs(r[:, 0] * math.cos(t) + r[:, 1] * math.sin(t)) - w / 2, np.abs(-r[:, 0] * math.sin(t) + r[:, 1] * math.cos(t)) - d / 2
    if (np.maximum(u, n) < 6.5).any(): continue       # pisaría la ruta
    if e['tags'].get('name') == 'Museo Marítimo de Ushuaia': continue  # va modelado aparte
    try: h = float(e['tags'].get('height', '').split()[0])
    except (ValueError, IndexError):
        try: h = float(e['tags']['building:levels']) * 3 + 0.6
        except (KeyError, ValueError): h = 3.6 + (e['id'] % 5) * 0.7 + (2.5 if area > 400 else 0)
    edif.append([round((cx / MX + INICIO[1] - W) * 1e6), round((cy / MY + INICIO[0] - S) * 1e6), round(w * 10), round(d * 10), round(math.degrees(t)), round(h * 10)])
json.dump({'bbox': [W, S, E, N], 'calles': calles, 'edif': edif}, open(f'{ROOT}/assets/zonas/ushuaia.json', 'w'), separators=(',', ':'))
print('ruta', len(este), len(oeste), len(parque), 'puntos,', len(calles), 'calles,', len(edif), 'edificios; altura', alt.min(), alt.max(), '; mar', round(mar.mean() * 100), '%')
