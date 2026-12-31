"""GMC Motorhome reimagined de Lionsharp Studios (CC-BY 4.0): blender -b -Y -P motorhome.py -- <archivo.blend> <carpeta de trabajo> <salida.glb>"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix
from ext import *
src, work, out = sys.argv[-3:]
bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
K = 0.85  # largo final: unos 7,9 m, como el real
V = lambda n: [v.co for v in n.data.vertices]
objs = [o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.polygons)]
ext = mat('Coach', 0xFFFFFF, 0, 0.5, barniz=0.5); nt = ext.node_tree; p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
def tex(f, color):
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{work}/{f}')
    if not color: t.image.colorspace_settings.name = 'Non-Color'
    return t
nt.links.new(tex('base.png', 1).outputs[0], p.inputs['Base Color'])
sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tex('orm.png', 0).outputs[0], sep.inputs[0]); nt.links.new(sep.outputs[1], p.inputs['Roughness']); nt.links.new(sep.outputs[2], p.inputs['Metallic'])
nt.links.new(tex('luces.png', 1).outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 1.4
rue = ext.copy(); rue.name = 'CoachWheel'
D = {'clay': ext, 'clay.001': ext, 'windows': mat('Glass', 0x0B1114, 0, 0.05, alfa=0.5), 'interior': mat('Seat', 0x5A4030, 0, 0.8)}
partes = []
for o in objs:
    n = mundo(o); q = V(n); print('PIEZA', o.name, [round(min(v[i] for v in q), 2) for i in range(3)], [round(max(v[i] for v in q), 2) for i in range(3)], tris(n)); partes.append((o.name, n))
ejes = [n for k, n in partes if k in ('Plane.001', 'Plane.003', 'Plane.004')]
cy = lambda n: (min(v.y for v in V(n)) + max(v.y for v in V(n))) / 2
suelo = min(v.z for n in ejes for v in V(n)); ys = sorted(cy(n) for n in ejes)
M = Matrix.Scale(K, 4) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation((0, -(ys[0] + (ys[1] + ys[2]) / 2) / 2, -suelo))
fin, cuerpo = [], []
for k, n in partes:
    n.data.transform(M); mats = [m.name if m else '' for m in n.data.materials]; rueda = n in ejes
    for i, m in enumerate(mats): n.data.materials[i] = rue if rueda and D.get(m, ext) is ext else D.get(m, ext)  # sin vaciar la lista: así cada cara conserva su material
    suavizar(n, 40)
    if not rueda: cuerpo.append(n); continue
    y = cy(n); fila = 'F' if y > 0 else 'M' if y > -(ys[2] - ys[0]) / 2 * K * 0.98 else 'R'
    for lado, s in (('L', -1), ('R', 1)):
        h = n.copy(); h.data = n.data.copy(); bpy.context.scene.collection.objects.link(h)
        bm = bmesh.new(); bm.from_mesh(h.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x * s < 0], context='FACES'); bm.to_mesh(h.data); bm.free()
        q = V(h); c = [(min(v[i] for v in q) + max(v[i] for v in q)) / 2 for i in range(3)]; print('RUEDA', fila + lado, [round(x, 3) for x in c]); fin.append(unir([h], 'Wheel_' + fila + lado, c))
fin.append(unir(cuerpo, 'Body'))
for o in fin: solo(o); bpy.ops.object.material_slot_remove_unused()
exportar(fin, out, export_image_format='JPEG', export_image_quality=86)
