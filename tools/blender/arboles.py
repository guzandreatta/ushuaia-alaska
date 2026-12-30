"""Árboles realistas livianos a partir de escaneos de Poly Haven (CC0): lenga (hoja ancha) y abeto.

Uso: blender --background --factory-startup --python tools/blender/arboles.py -- <Lenga|Abeto> <carpeta_cache>/arboles
Antes hay que correr tools/geo/texturas.py, que los baja. Genera assets/real/<especie>.glb (malla cercana con
racimos de hojas) y las imágenes sueltas en <carpeta>/horneado, que tools/geo/atlas_arboles.py une en un atlas.
"""
import math, os, sys
import bpy
import numpy as np
from mathutils import Vector

SRC, CUAL = sys.argv[-1], sys.argv[-2]; HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'assets', 'real')); BAKE = os.path.join(SRC, 'horneado'); os.makedirs(BAKE, exist_ok=True)
rng = np.random.default_rng(3)
# nombre: (archivo, objeto, altura final, hojas, racimos, tamaño del racimo, triángulos de madera, celdas del atlas)
ESP = {'Lenga': ('tree_small_02', 'tree_small_02_LOD0', 9.0, 'leaves', 210, 1.9, 700, 0), 'Abeto': ('fir_sapling_medium', 'fir_sapling_medium_a_LOD0', 12.0, 'twigs', 520, 1.7, 400, 1)}
ESP = {CUAL: ESP[CUAL]}; hechos = []


def subset(o, mask, name):
    me = o.data; nl = len(me.loops)
    ls, lt = np.empty(len(me.polygons), np.int64), np.empty(len(me.polygons), np.int64)
    me.polygons.foreach_get('loop_start', ls); me.polygons.foreach_get('loop_total', lt)
    mi = np.empty(len(me.polygons), np.int64); me.polygons.foreach_get('material_index', mi)
    lv = np.empty(nl, np.int64); me.loops.foreach_get('vertex_index', lv)
    uv = np.empty(nl * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    f = np.where(mask)[0]; loops = np.concatenate([np.arange(ls[i], ls[i] + lt[i]) for i in f])
    vs, inv = np.unique(lv[loops], return_inverse=True)
    m = bpy.data.meshes.new(name); m.vertices.add(len(vs)); m.vertices.foreach_set('co', co[vs].ravel())
    m.loops.add(len(loops)); m.loops.foreach_set('vertex_index', inv.astype(np.int32)); m.polygons.add(len(f))
    m.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(lt[f])[:-1]]).astype(np.int32))
    for x in me.materials: m.materials.append(x)
    m.polygons.foreach_set('material_index', mi[f].astype(np.int32)); u = m.uv_layers.new(); u.data.foreach_set('uv', uv[loops].ravel()); m.update(calc_edges=True)
    r = bpy.data.objects.new(name, m); r.matrix_world = o.matrix_world.copy(); bpy.context.collection.objects.link(r); return r


def foto(objs, centro, ancho, alto, d, path, px=512):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 16
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(x, 'use', True) for x in p.devices]; sc.cycles.device = 'GPU'
    except Exception as e: print('sin GPU', e)
    sc.render.film_transparent = True; sc.render.resolution_x = px; sc.render.resolution_y = px; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.get('W') or bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (1.35, 1.35, 1.35, 1)  # luz pareja: solo color y oclusión
    for o in bpy.context.scene.objects: o.hide_render = o.type == 'MESH' and o not in objs
    cam = bpy.data.objects.get('Cam') or bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    if cam.name not in sc.collection.all_objects: sc.collection.objects.link(cam)
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(ancho, alto); d = Vector(d); cam.location = Vector(centro) + d * 30; cam.rotation_euler = (-d).to_track_quat('-Z', 'Z' if abs(d.z) > .9 else 'Y').to_euler(); sc.camera = cam
    sc.render.pixel_aspect_x, sc.render.pixel_aspect_y = 1, 1; sc.render.filepath = path; bpy.ops.render.render(write_still=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
for nombre, (arch, obj, H, hoja, nrac, trac, tmad, cel) in ESP.items():
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, arch, arch + '.gltf')); o = bpy.data.objects[obj]
    for q in [q for q in bpy.context.scene.objects if q.type == 'MESH' and q is not o and q not in hechos]: bpy.data.objects.remove(q)
    bpy.context.view_layer.update(); M = np.array(o.matrix_world); me = o.data
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    lo, hi = co.min(0), co.max(0); base = co[co[:, 2] < lo[2] + 0.1].mean(0); k = H / (hi[2] - lo[2])
    co = (co - [base[0], base[1], lo[2]]) * k; me.vertices.foreach_set('co', co.ravel()); o.parent = None; o.matrix_world.identity(); me.update()
    lo, hi = co.min(0), co.max(0); R = max(abs(lo[:2]).max(), abs(hi[:2]).max()); print('ARBOL', nombre, 'alto', round(hi[2], 2), 'radio', round(R, 2))
    for i, d in enumerate(((0, -1, 0), (1, 0, 0))): foto([o], (0, 0, H / 2), H, H, d, f'{BAKE}/{nombre}_{i}.png')
    cen = np.empty(len(me.polygons) * 3); me.polygons.foreach_get('center', cen); cen = cen.reshape(-1, 3); mi = np.empty(len(me.polygons), np.int64); me.polygons.foreach_get('material_index', mi)
    esh = np.isin(mi, [i for i, m in enumerate(me.materials) if hoja in m.name])
    # racimo: hojas y ramitas dentro de una esfera cerca del borde de la copa
    c = cen[esh]; ext = c[np.argsort(np.hypot(c[:, 0], c[:, 1]) + (0 if cel else c[:, 2] * 0.3))[int(len(c) * 0.8)]]
    if cel == 0: cand = c[rng.choice(len(c), 60)]; ext = cand[np.argmax([(np.linalg.norm(c[::50] - q, axis=1) < trac * 0.36).sum() for q in cand])]
    rac = subset(o, np.linalg.norm(cen - ext, axis=1) < trac * 0.47, 'rac'); foto([rac], ext, trac, trac, (0, -1, 0) if cel == 0 else (0, 0, 1), f'{BAKE}/{nombre}_rac.png'); bpy.data.objects.remove(rac)
    # madera simplificada
    mad = subset(o, ~esh & (np.hypot(cen[:, 0], cen[:, 1]) < R * 0.75), 'mad'); bpy.context.view_layer.objects.active = mad; mad.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.004); bpy.ops.object.mode_set(mode='OBJECT')
    ed = np.empty(len(mad.data.edges) * 2, np.int64); mad.data.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2); lab = np.arange(len(mad.data.vertices))  # partes conexas
    while True:
        ant = lab.copy(); m_ = np.minimum(lab[ed[:, 0]], lab[ed[:, 1]]); np.minimum.at(lab, ed[:, 0], m_); np.minimum.at(lab, ed[:, 1], m_); lab = lab[lab]
        if (lab == ant).all(): break
    ids, cu = np.unique(lab, return_counts=True); grandes = ids[np.argsort(-cu)[:7]]; pv = np.empty(len(mad.data.polygons), np.int64)
    ls = np.empty(len(mad.data.polygons), np.int64); mad.data.polygons.foreach_get('loop_start', ls); lv = np.empty(len(mad.data.loops), np.int64); mad.data.loops.foreach_get('vertex_index', lv)
    viejo = mad; mad = subset(viejo, np.isin(lab[lv[ls]], grandes), 'mad2'); bpy.data.objects.remove(viejo); print('MADERA', nombre, len(ids), 'partes', sorted(cu)[-5:])
    bpy.context.view_layer.objects.active = mad; mad.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.05); bpy.ops.object.mode_set(mode='OBJECT')
    q = mad.modifiers.new('d', 'DECIMATE'); mad.data.calc_loop_triangles(); q.ratio = min(1, tmad / len(mad.data.loop_triangles)); q.use_collapse_triangulate = True
    m2 = bpy.data.meshes.new_from_object(mad.evaluated_get(bpy.context.evaluated_depsgraph_get())); V = [tuple(v.co) for v in m2.vertices]; F = [tuple(p.vertices) for p in m2.polygons]; bpy.data.objects.remove(mad)
    uvs, nrm = [], []
    for p in m2.polygons:
        for vi in p.vertices: v = m2.vertices[vi].co; uvs.append((0.5 + 0.25 * cel + 0.03 + 0.19 * (0.5 + 0.5 * math.sin(math.atan2(v.y, v.x) * 2)), 0.02 + 0.46 * ((v.z * 0.35) % 1 if False else v.z / H))); nrm.append(tuple(m2.vertices[vi].normal))
    # racimos: repartidos por la copa real, los más separados entre sí
    P = c[rng.choice(len(c), 5000)]; sel = [P[0]]; dist = np.linalg.norm(P - P[0], axis=1)
    for _ in range(nrac - 1): j = int(dist.argmax()); sel.append(P[j]); dist = np.minimum(dist, np.linalg.norm(P - P[j], axis=1))
    zc = c[:, 2].mean(); u0, u1, v0, v1 = 0.25 * cel + 0.004, 0.25 * cel + 0.246, 0.008, 0.492
    for s in sel:
        s = np.array(s); out = s - [0, 0, zc if cel == 0 else s[2] - 0.8]; out /= np.linalg.norm(out) + 1e-6
        if cel == 0: a = rng.normal(size=3) + out * 0.6; a /= np.linalg.norm(a); up = np.cross(a, rng.normal(size=3)); up /= np.linalg.norm(up); rt = np.cross(up, a); t = trac * rng.uniform(0.75, 1.15)
        else: rad = np.array([out[0], out[1], 0]); rad /= np.linalg.norm(rad) + 1e-6; up = rad * 0.93 + np.array([0, 0, -0.3]); rt = np.cross(up, [0, 0, 1.0]) + np.array([0, 0, rng.uniform(-.5, .5)]); rt /= np.linalg.norm(rt); t = trac * rng.uniform(0.7, 1.05) * (0.45 + 0.65 * (1 - s[2] / H)) * 0.8
        b = len(V)
        for x, y in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)): V.append(tuple(s + rt * x * t + up * y * t))
        F.append((b, b + 1, b + 2, b + 3)); uvs += [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        for x, y in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)): n = out + (rt * x + up * y) * 0.5 + np.array([0, 0, 0.25]); nrm.append(tuple(n / np.linalg.norm(n)))
    m = bpy.data.meshes.new(nombre); m.from_pydata(V, [], F); m.uv_layers.new().data.foreach_set('uv', np.array(uvs).ravel()); m.normals_split_custom_set(nrm); m.materials.append(bpy.data.materials.new('Arbol'))
    n = bpy.data.objects.new(nombre, m); bpy.context.collection.objects.link(n); hechos.append(n); m.calc_loop_triangles(); print('MALLA', nombre, len(m.loop_triangles), 'triángulos'); bpy.data.objects.remove(o)
    assert len(m.loop_triangles) < 2700
bpy.ops.object.select_all(action='DESELECT')
for n in hechos: n.select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/{CUAL.lower()}.glb', export_format='GLB', export_yup=True, use_selection=True, export_animations=False)
