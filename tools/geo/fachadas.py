"""Materiales de fachada (Poly Haven, CC0): tira de 4 capas (tablas, chapa, revoque, ladrillo) en assets/real/muro_*.jpg.

Uso: python3 tools/geo/fachadas.py [carpeta_cache]   (necesita numpy y pillow)
"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'real'))
C = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ushuaia_geo'; os.makedirs(C, exist_ok=True)
CAPAS = ['weathered_plank_siding', 'box_profile_metal_sheet', 'white_rough_plaster', 'red_brick_03']
def get(url, p):
    p = f'{C}/{p}'
    if not os.path.exists(p): subprocess.run(['curl', '-sSf', '-m', '60', '-A', 'asset-script/1.0', '-o', p, url], check=True)
    return p
def capa(a):
    i = json.load(open(get('https://api.polyhaven.com/files/' + a, a + '.json')))
    r = [np.asarray(Image.open(get(i[m]['1k']['jpg']['url'], f'{a}_{m}.jpg')).convert('RGB').resize((512, 512), Image.LANCZOS)).astype(float) for m in ('Diffuse', 'nor_gl')]
    x = (r[0] / 255) ** 2.2; x = x if 'brick' in a else x @ np.array([[.3], [.59], [.11]]) * np.ones(3); m = x.mean((0, 1)); print(a, m.round(3))
    return np.clip(x / m * 0.25, 0, 1) ** (1 / 2.2) * 255, r[1]  # color normalizado a gris medio: lo tiñe cada casa
with ThreadPoolExecutor(4) as ex: r = list(ex.map(capa, CAPAS))
Image.fromarray(np.vstack([q[0] for q in r]).astype('uint8')).save(OUT + '/muro_color.jpg', quality=84)
Image.fromarray(np.vstack([q[1] for q in r]).astype('uint8')).save(OUT + '/muro_normal.jpg', quality=86)
