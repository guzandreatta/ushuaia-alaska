"""Generic passenger car pack de Comrade1280 (CC-BY 4.0): blender -b -P trafico.py -- <scene.gltf> <carpeta de trabajo> <salida.glb>
Un nodo por auto (sedan, wagon, ...) con Body y Wheel_FL/FR/RL/RR."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix
from ext import *
src, work, out = sys.argv[-3:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
def principled(m): return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
def entrada(s):
    n = s.links[0].from_node
    while n.type != 'TEX_IMAGE': n = next(i for i in n.inputs if i.links).links[0].from_node
    return n
for m in bpy.data.materials:
    if not m.node_tree: continue
    p = principled(m); k = m.name
    if k.startswith('Body'):
        for s, f, cs in (('Base Color', 'base', 'sRGB'), ('Roughness', 'orm', 'Non-Color')):
            n = entrada(p[s]); n.image = bpy.data.images.load(f'{work}/{k}_{f}.png'); n.image.colorspace_settings.name = cs
        m.name = 'NpcPaint' + k[4:]
    elif k.startswith('Whee'):
        for s in ('Base Color', 'Roughness'):
            i = entrada(p[s]).image
            if i.size[0] > 256: i.scale(256, 256)
        m.name = 'Rim_' + k
    elif k.startswith('Optics'):
        n = entrada(p['Base Color'])
        if n.image.size[0] > 512: n.image.scale(512, 512)
        m.node_tree.links.new(n.outputs[0], p['Emission Color']); p['Emission Strength'].default_value = 0.45; m.name = 'TailLight' + k
G = mat('Glass', 0x0C1519, 0.3, 0.06)
ms = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('Cylinder')]
C = lambda n: [(min(v.co[i] for v in n.data.vertices) + max(v.co[i] for v in n.data.vertices)) / 2 for i in range(3)]
AL_REVES = ('sport', 'compact')  # autos que quedan mirando para atrás
autos, ruedas = {}, []
for o in ms:
    b = o.parent.name
    if 'body' in b.lower(): autos.setdefault(b.split()[0].lower(), []).append(o)
    elif '_Body_' not in o.name: ruedas.append((o, C(mundo(o)), [x for x in ms if x.parent == o.parent and x is not o]))
fin = []
for i, (k, l) in enumerate(sorted(autos.items())):
    b = mundo(l[0]); c = C(b)
    rs = sorted(ruedas, key=lambda r: (r[1][0] - c[0]) ** 2 + (r[1][1] - c[1]) ** 2)[:4]
    mx, my = (sum(r[1][j] for r in rs) / 4 for j in (0, 1))
    o0 = rs[0][1]; eje = sorted(rs[1:], key=lambda r: (r[1][0] - o0[0]) ** 2 + (r[1][1] - o0[1]) ** 2)[1][1]  # la segunda rueda más cercana está sobre el mismo costado
    ang = math.atan2(eje[1] - o0[1], eje[0] - o0[0]) + (math.pi if k in AL_REVES else 0)
    P = Matrix.Rotation(math.pi / 2 - ang, 4, 'Z') @ Matrix.Translation((-mx, -my, 0))
    box = mundo(l[0], P); d = [max(v.co[j] for v in box.data.vertices) - min(v.co[j] for v in box.data.vertices) for j in (0, 1)]
    raiz = bpy.data.objects.new(k, None); bpy.context.scene.collection.objects.link(raiz)
    pz = [mundo(o, P) for o in l]
    for n in pz:
        for j, m in enumerate(n.data.materials):
            if m.name.startswith('Glass'): n.data.materials[j] = G
    hijos = [unir(pz, 'Body_' + k)]
    for o, _, extra in rs:
        w = [mundo(x, P) for x in [o] + extra]; q = C(w[0]); hijos.append(unir(w, 'Wheel_%s%s_%s' % ('F' if q[1] > 0 else 'R', 'L' if q[0] < 0 else 'R', k), q))
    for h in hijos: h.parent = raiz
    print('AUTO', k, [round(x, 2) for x in d], [h.name for h in hijos]); fin += [raiz] + hijos
    raiz['i'] = i
for o in list(bpy.data.objects):
    if o not in fin: bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_image_format='JPEG', export_image_quality=85)
print('EXPORTADO', round(os.path.getsize(out) / 1e6, 2), 'MB')
# vista previa: todos con el frente hacia la cámara
for o in fin:
    if o.parent is None: o.location = ((o['i'] % 5) * 3.2, -(o['i'] // 5) * 7, 0)
s = bpy.context.scene; s.render.engine = 'BLENDER_WORKBENCH'; s.display.shading.color_type = 'TEXTURE'; s.render.resolution_x = 1500; s.render.resolution_y = 800
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 19
cam.location = (12, 30, 22); cam.rotation_euler = (Vector((6.4, -3.5, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = f'{work}/trafico.png'; bpy.ops.render.render(write_still=True)
