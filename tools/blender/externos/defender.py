"""Land Rover Defender 110 de meeww (CC-BY 4.0): blender -b -P defender.py -- <scene.gltf> <salida.glb>"""
import os
import re
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix
from ext import *
src, out = sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
K = 2.794 / 22.95  # distancia entre ejes real / la del archivo
# frente a +Y, centro entre ejes en el origen, ruedas apoyadas
M = Matrix.Scale(K, 4) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation((0.35, -4.18, 4.03))
D = {n: mat(n, *a, **k) for n, a, k in [
    ('Paint', (0xB89F74, 0.1, 0.42), {'barniz': 1.0}), ('Accent', (0xF3EFE4, 0.05, 0.45), {'barniz': 0.6}), ('RimPaint', (0xF3EFE4, 0.1, 0.45), {}),
    ('Glass', (0x0B1114, 0.0, 0.05), {'alfa': 0.5}), ('Dark', (0x141517, 0.1, 0.62), {}), ('Metal', (0x55585C, 0.8, 0.42), {}), ('Chrome', (0xC8CBCF, 0.95, 0.2), {}),
    ('Bar', (0x101113, 0.3, 0.45), {}), ('Seat', (0x3A3128, 0.0, 0.85), {}), ('Tire', (0x151617, 0.0, 0.95), {}), ('Plate', (0xE9E6D8, 0.0, 0.6), {}),
    ('HeadLight', (0xFFF4D6, 0.0, 0.2), {'emit': (0xFFE7B0, 1.6)}), ('TailLight', (0x7A0C0A, 0.0, 0.25), {'emit': (0xFF1A0A, 0.7)}), ('Indicator', (0xE8871E, 0.0, 0.25), {})]}
DE = {'Material.005': 'Paint', 'Material': 'Accent', 'glass': 'Glass', 'matteblack': 'Dark', 'chrome': 'Metal', 'black_chrome': 'Bar', 'Material.001': 'Metal', 'Material.002': 'Tire', 'Material.003': 'Metal',
      'Material.007': 'Indicator', 'Material.009': 'Indicator', 'material_0': 'Dark', 'rubber': 'Dark', 'seat': 'Seat', 'blackplastic': 'Dark', 'redplastic': 'TailLight', 'mirror': 'Chrome', 'Material.008': 'Dark', 'Material.012': 'Plate', 'Material.014': 'Dark', 'plastic_mesh': 'Dark'}
RUEDA = re.compile(r'^(front|back)(left|right)(tire|rim|wheelbolts)', re.I)
grupos = {}
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    p = re.sub(r'_\d+$', '', o.parent.name); mt = o.data.materials[0].name if o.data.materials else ''
    if mt == 'Material.024' or p.startswith(('engine', 'radiator')) or not len(o.data.polygons): continue
    n = mundo(o, M); q = [v.co for v in n.data.vertices]; c = sum(q, Vector()) / len(q); t = tris(n)
    rueda = None
    if c.z < 0.75 and abs(abs(c.y) - 1.397) < 0.45 and abs(c.x) > 0.5 and (RUEDA.match(p) or mt == 'Material.002' or p.startswith('Circle')): rueda = ('F' if c.y > 0 else 'R') + ('L' if c.x < 0 else 'R')
    nuevo = DE.get(mt, 'Dark')
    if mt == 'Material': nuevo = 'RimPaint' if rueda or 'rim' in p or 'tire' in p else 'Accent'
    if mt == 'Material.006':  # tapas de luces: blancas adelante, rojas atrás
        nuevo = 'HeadLight' if c.y > 0 else 'Chrome' if c.z > 1.6 else 'TailLight'
    n.data.materials.clear(); n.data.materials.append(D[nuevo])
    for f in n.data.polygons: f.material_index = 0
    if p.startswith('roofbar'): meta = 3600
    elif nuevo == 'Paint' or p.startswith('backframe_2'): meta = max(900, int(t * 0.3))
    elif rueda: meta = max(300, int(t * 0.8))
    elif mt == 'Material.006' or nuevo == 'Indicator': meta = 160
    elif t > 1500: meta = max(260, int(t * 0.09))
    else: meta = max(60, int(t * 0.5))
    aligerar(n, meta); suavizar(n, 60 if rueda else 32)
    grupos.setdefault('Wheel_' + rueda if rueda else 'Body', []).append(n)
fin = []
for k, l in grupos.items():
    o0 = (0, 0, 0)
    if k != 'Body':
        q = [v.co for n in l if n.data.materials[0].name == 'Tire' for v in n.data.vertices]
        o0 = [(min(v[i] for v in q) + max(v[i] for v in q)) / 2 for i in range(3)]; print('RUEDA', k, [round(x, 3) for x in o0])
    fin.append(unir(l, k, o0))
exportar(fin, out, export_texcoords=False, export_image_format='NONE')
