"""Funciones para adaptar modelos descargados al formato del juego (metros, frente a +Y en Blender, apoyados en z = 0)."""
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector


def lin(h):
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(f((h >> s & 255) / 255) for s in (16, 8, 0)) + (1.0,)


def mat(nombre, color, metal=0.0, rug=0.5, alfa=1.0, emit=None, barniz=0.0):
    m = bpy.data.materials.new('tmp'); m.name = nombre; m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
    p['Base Color'].default_value = lin(color); p['Metallic'].default_value = metal; p['Roughness'].default_value = rug
    if barniz: p['Coat Weight'].default_value = barniz; p['Coat Roughness'].default_value = 0.08
    if alfa < 1: p['Alpha'].default_value = alfa; m.surface_render_method = 'BLENDED'
    if emit: p['Emission Color'].default_value = lin(emit[0]); p['Emission Strength'].default_value = emit[1]
    return m


def mundo(o, M=Matrix()):
    """Aplica modificadores y pasa la malla a coordenadas de mundo."""
    dg = bpy.context.evaluated_depsgraph_get(); mw = M @ o.matrix_world
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(mw)
    if mw.determinant() < 0: me.flip_normals()
    n = bpy.data.objects.new(o.name + '_w', me); bpy.context.scene.collection.objects.link(n)
    return n


def tris(o): o.data.calc_loop_triangles(); return len(o.data.loop_triangles)


def solo(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o


def aligerar(o, meta, soldar=1e-4):
    """Suelda vértices repetidos y reduce hasta la cantidad de triángulos pedida."""
    solo(o)
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=soldar)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=soldar / 2); bm.to_mesh(o.data); bm.free()
    t = tris(o)
    if t > meta:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = meta / t; bpy.ops.object.modifier_apply(modifier='d')


def suavizar(o, grados=35): solo(o); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(grados))


def unir(objs, nombre, origen=(0, 0, 0)):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = objs[0]; o.name = nombre; v = Vector(origen); o.data.transform(Matrix.Translation(-v)); o.location = v
    return o


def exportar(objs, ruta, **kw):
    for o in list(bpy.data.objects):
        if o not in objs: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_animations=False, export_cameras=False, export_lights=False, **kw)
    print('EXPORTADO', os.path.basename(ruta), round(os.path.getsize(ruta) / 1e6, 2), 'MB', {o.name: tris(o) for o in objs})
