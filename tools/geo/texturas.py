"""Texturas realistas (Poly Haven, CC0): suelo, casas, agua y cielos, empaquetadas livianas en assets/real/.

Uso: /tmp/geo/bin/python tools/geo/texturas.py [carpeta_cache]   (necesita numpy y pillow)
También baja los árboles escaneados que después procesa tools/blender/arboles.py.
"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); OUT = ROOT + '/assets/real'; os.makedirs(OUT, exist_ok=True)
C = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ushuaia_geo'; os.makedirs(C, exist_ok=True)
def get(url, p):
    p = os.path.join(C, p); os.makedirs(os.path.dirname(p), exist_ok=True)
    if not os.path.exists(p):
        subprocess.run(['curl', '-sf', '-m', '400', '-A', 'asset-script/1.0', '-o', p + '.tmp', url], check=True); os.replace(p + '.tmp', p)
    return p
def info(a): return json.load(open(get('https://api.polyhaven.com/files/' + a, f'info/{a}.json')))
def tex(a, m): return get(info(a)[m]['1k']['jpg']['url'], f'tex/{a}_{m}.jpg')
SUELO = ['leafy_grass', 'forest_floor', 'rock_face_03', 'rocks_ground_05', 'snow_02']  # el orden es el de las capas en game.js
CASA = ['weathered_plank_siding', 'corrugated_iron_02']
ARBOLES = ['tree_small_02', 'fir_sapling_medium']
CIELOS = {'dia': 'kloofendal_48d_partly_cloudy_puresky', 'tarde': 'belfast_sunset_puresky'}
with ThreadPoolExecutor(6) as ex: list(ex.map(info, SUELO + CASA + ARBOLES + list(CIELOS.values())))  # primero los índices: varios archivos comparten el mismo
jobs = [(tex, (a, m)) for a in SUELO + CASA for m in ('Diffuse', 'nor_gl')]
for a in ARBOLES:
    g = info(a)['gltf']['1k']['gltf']; jobs.append((get, (g['url'], f'arboles/{a}/{a}.gltf')))
    jobs += [(get, (v['url'], f'arboles/{a}/{k}')) for k, v in g['include'].items()]
for k, a in CIELOS.items(): jobs += [(get, (info(a)['hdri']['1k']['hdr']['url'], f'cielo/{k}.hdr')), (get, (info(a)['tonemapped']['url'], f'cielo/{k}.jpg'))]
with ThreadPoolExecutor(6) as ex: list(ex.map(lambda j: j[0](*j[1]), jobs))

S = 1024
im = lambda p, s=S: np.asarray(Image.open(p).convert('RGB').resize((s, s), Image.LANCZOS)).astype(float)
def media_lineal(a): return ((a / 255) ** 2.2).mean((0, 1))
# suelo: tira vertical de capas; cada una normalizada a gris medio para teñirla con el color del mapa
alb, nor = [], []
for a in SUELO:
    x = (im(tex(a, 'Diffuse')) / 255) ** 2.2; m = x.mean((0, 1)); alb.append(np.clip((x / m * 0.25), 0, 1) ** (1 / 2.2) * 255); nor.append(im(tex(a, 'nor_gl')))
    print(a, 'color medio #' + ''.join(f'{int(v):02x}' for v in m ** (1 / 2.2) * 255))
Image.fromarray(np.vstack(alb).astype(np.uint8)).save(OUT + '/suelo_color.jpg', quality=80)
Image.fromarray(np.vstack(nor).astype(np.uint8)).save(OUT + '/suelo_normal.jpg', quality=82)
# pared: baldosa de 4 x 3 m con una ventana de la fachada del juego sobre tablas; techo: chapa
g = lambda a: im(tex(a, 'Diffuse')).mean(2, keepdims=True)
p = g('weathered_plank_siding'); p = np.clip(p / p.mean() * 205, 0, 255).repeat(3, 2)
v = Image.open(ROOT + '/assets/facade_albedo.jpg').convert('RGB').crop((326, 890, 372, 980)).resize((290, 480), Image.LANCZOS)
pared = Image.fromarray(p.astype(np.uint8)); marco = Image.new('RGB', (326, 508), (236, 234, 228)); pared.paste(marco, (349, 250)); pared.paste(v, (367, 262))
pared.save(OUT + '/pared_color.jpg', quality=85)
n = Image.fromarray(im(tex('weathered_plank_siding', 'nor_gl')).astype(np.uint8)); n.paste((128, 128, 255), (349, 250, 675, 758)); n.save(OUT + '/pared_normal.jpg', quality=85)
t = g('corrugated_iron_02'); Image.fromarray(np.clip(t / t.mean() * 190, 0, 255).repeat(3, 2).astype(np.uint8)).resize((512, 512)).save(OUT + '/techo_color.jpg', quality=85)
Image.open(tex('corrugated_iron_02', 'nor_gl')).resize((512, 512)).save(OUT + '/techo_normal.jpg', quality=88)
Image.open(tex('rock_face_03', 'Diffuse')).resize((512, 512)).save(OUT + '/roca_color.jpg', quality=85)
# agua: normales de un oleaje con espectro direccional, repetible
N = 512; f = np.fft.fftfreq(N) * N; kx, ky = np.meshgrid(f, f); k = np.hypot(kx, ky); k[0, 0] = 1
esp = np.exp(-(3.0 / k) ** 4) / k ** 1.9 * (0.25 + np.abs(kx * 0.8 + ky * 0.6) / k) * (k < 170); esp[0, 0] = 0
h = np.fft.ifft2(np.fft.fft2(np.random.default_rng(7).normal(size=(N, N))) * esp).real; h /= h.std()
dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 1.1, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 1.1; L = np.sqrt(dx ** 2 + dy ** 2 + 1)
Image.fromarray(((np.dstack([-dx / L, dy / L, 1 / L]) * 0.5 + 0.5) * 255).astype(np.uint8)).save(OUT + '/agua_normal.jpg', quality=88)
# cielos: fondo 4K en JPG y luz en HDR de 1K
Image.MAX_IMAGE_PIXELS = None
for k in CIELOS:
    c = Image.open(f'{C}/cielo/{k}.jpg').convert('RGB'); c.resize((4096, 2048), Image.LANCZOS).save(f'{OUT}/cielo_{k}.jpg', quality=84); subprocess.run(['cp', f'{C}/cielo/{k}.hdr', f'{OUT}/cielo_{k}.hdr'], check=True)
    a = np.asarray(c.resize((1024, 512))).astype(float).sum(2); y, x = np.unravel_index(a.argmax(), a.shape); hz = np.asarray(c.resize((1024, 512)))[250:256].mean((0, 1))
    b = np.argwhere(a > a.max() - 3).mean(0); print(k, 'sol u,v', round(b[1] / 1024, 3), round(b[0] / 512, 3), 'horizonte #' + ''.join(f'{int(q):02x}' for q in hz))
