"""Petron Gas Station de imin96 (CC-BY 4.0): blender -b -P estacion.py -- <scene.gltf> <textura de estacion_textura.py> <salida.glb>
Sin el muro perimetral ni la isla de salida (el terreno alrededor es del juego) y con el tótem a un costado. El frente queda hacia +Y."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import bmesh
from mathutils import Matrix
from ext import *
src, tex, out = sys.argv[-3:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
img = bpy.data.images.load(tex)


def conTextura(nombre, rug, emit=0):
    m = mat(nombre, 0xFFFFFF, 0, rug); p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
    n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.links.new(n.outputs[0], p['Base Color'])
    if emit: m.node_tree.links.new(n.outputs[0], p['Emission Color']); p['Emission Strength'].default_value = emit
    return m


MATS = [conTextura('Estacion', 0.75), conTextura('CartelLuz', 0.5, 0.45), mat('Glass', 0x0C1519, 0.3, 0.06), mat('HeadLight', 0xFFF4DC, 0, 0.4, emit=(0xFFF0CC, 2.5))]
LUZ = [(521, 52, 677, 100), (765, 18, 969, 233), (715, 473, 871, 912), (6, 288, 651, 479)]  # carteles que se iluminan
o = unir([mundo(o) for o in bpy.data.objects if o.type == 'MESH'], 'Station')
solo(o)
if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); uv = bm.loops.layers.uv.active; visto, fuera, letras = set(), [], 0
for f0 in list(bm.faces):
    if f0 in visto: continue
    isla, pila = [], [f0]; visto.add(f0)
    while pila:
        f = pila.pop(); isla.append(f)
        for v in f.verts:
            for g in v.link_faces:
                if g not in visto: visto.add(g); pila.append(g)
    vs = {v for f in isla for v in f.verts}; x0, x1, y1 = min(v.co.x for v in vs), max(v.co.x for v in vs), max(v.co.y for v in vs)
    if x1 - x0 > 40 or x0 > 20: fuera += isla; continue
    if y1 < -19:  # tótem: afuera las letras en relieve de la marca original; la placa de atrás pasa a mostrar la nueva
        z0, z1 = min(v.co.z for v in vs), max(v.co.z for v in vs); T = [l[uv].uv for f in isla for l in f.loops]
        if z0 > 7.05 and z1 < 7.6 and min(t.x for t in T) * 1024 > 770: fuera += isla; letras += 1; continue
        if 7 < z0 < 7.1 and z1 < 7.7:
            for t in T: t.y = (644 + (t.y * 1024 - 790) * 34 / 46) / 1024
    if y1 < -13:
        for v in vs: v.co.x += 13; v.co.y += 4.5
for f in bm.faces:
    u = sum(l[uv].uv.x for l in f.loops) / len(f.loops) % 1 * 1024; w = sum(l[uv].uv.y for l in f.loops) / len(f.loops) % 1 * 1024
    f.material_index = 2 if u > 912 and 410 < w < 522 and f.calc_area() > 0.25 else 1 if any(a <= u <= c and b <= w <= d for a, b, c, d in LUZ) else 0
bmesh.ops.delete(bm, geom=fuera, context='FACES')
for x in (-12, -4.3, 3.4, 11):  # luces bajo el techo
    for y in (-10, -4.2, 1.6):
        r = bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((x, y, 6.4)) @ Matrix.Diagonal((1.5, 0.7, 0.08, 1)))
        for f in {f for v in r['verts'] for f in v.link_faces}: f.material_index = 3
bm.transform(Matrix.Rotation(math.pi, 4, 'Z')); bm.to_mesh(o.data); bm.free()
idx = [f.material_index for f in o.data.polygons]; o.data.materials.clear()  # al vaciar la lista se pierden los índices
for m in MATS: o.data.materials.append(m)
o.data.polygons.foreach_set('material_index', idx)
suavizar(o, 30)
print('LETRAS QUITADAS', letras); print('MEDIDAS', [round(min(v.co[i] for v in o.data.vertices), 1) for i in range(3)], [round(max(v.co[i] for v in o.data.vertices), 1) for i in range(3)], [idx.count(i) for i in range(4)])
exportar([o], out, export_image_format='JPEG', export_image_quality=88)
