"""LCT 3000 '95 de Daniel Zhabotinsky (CC-BY 4.0): blender -b -P reparto.py -- <scene.gltf> <salida.glb>
Camión de reparto del tráfico. "Paint" es la cabina y "Caja" el furgón: el juego les cambia el color."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import bmesh
from mathutils import Matrix
from ext import *
src, out = sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for m in bpy.data.materials:
    if not m.node_tree: continue
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
    for s in ('Specular Tint', 'Specular IOR Level', 'Alpha'):
        for l in list(p[s].links): m.node_tree.links.remove(l)
    p['Alpha'].default_value = 1; m.surface_render_method = 'DITHERED'
    if m.name.startswith('UCB_Lights'):
        m.node_tree.links.new(p['Base Color'].links[0].from_socket, p['Emission Color']); p['Emission Strength'].default_value = 0.45; m.name = 'TailLightReparto'
    elif m.name.startswith('RB1c'): m.name = 'Rim_Reparto'
    elif m.name.startswith('UCB_BOTTOM'): m.name = 'Chasis'
for i in bpy.data.images:
    t = 512 if 'BOTTOM' not in i.name or 'base' not in i.name else 1024
    if i.size[0] > t: i.scale(t, t)
PINT, CAJA, VID = mat('Paint', 0xE6E6E2, 0.05, 0.42, barniz=0.8), mat('Caja', 0xE4E2DB, 0.0, 0.55), mat('Glass', 0x0C1519, 0.3, 0.06)
EJE = (1.79 - 1.555) / 2  # centro entre ejes
M = Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Translation((-EJE, 0, 0))
cuerpo, ruedas = [], []
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    k = o.name.replace('LCT300095_', '')
    if k.startswith(('Interior', 'Steering', 'Body_Badges', 'Numberplate')): continue
    n = mundo(o, M)
    if k.startswith(('Glass_', 'Windshield')): n.data.materials[0] = VID
    elif 'Bodymat' in k:
        n.data.materials[0] = CAJA; n.data.materials.append(PINT); bm = bmesh.new(); bm.from_mesh(n.data); visto = set()
        for f0 in bm.faces:  # cada isla de caras es de la cabina o del furgón
            if f0 in visto: continue
            isla, pila = [], [f0]; visto.add(f0)
            while pila:
                f = pila.pop(); isla.append(f)
                for v in f.verts:
                    for g in v.link_faces:
                        if g not in visto: visto.add(g); pila.append(g)
            y = [v.co.y for f in isla for v in f.verts]
            for f in isla: f.material_index = int(min(y) > 1)  # el furgón llega hasta y = 0,96 y la cabina empieza en 1,02
        bm.to_mesh(n.data); bm.free()
    (ruedas if k.startswith('WheelStock') else cuerpo).append((k, n))
fin = [unir([n for _, n in cuerpo], 'Body')]
for k, n in ruedas:
    q = [v.co for v in n.data.vertices]; c = [(min(v[i] for v in q) + max(v[i] for v in q)) / 2 for i in range(3)]
    fin.append(unir([n], 'Wheel_' + ('F' if c[1] > 0 else 'R') + ('L' if c[0] < 0 else 'R'), c)); print('RUEDA', fin[-1].name, [round(x, 2) for x in c])
print('CAJA', [round(x, 2) for x in fin[0].dimensions])
exportar(fin, out, export_image_format='JPEG', export_image_quality=82)
