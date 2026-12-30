"""Funciones compartidas para generar los modelos del juego (Blender sin interfaz).

Convención: metros, frente hacia +Y, arriba +Z, izquierda del vehículo en -X.
Al exportar con "+Y Up" el frente queda mirando a -Z, que es lo que espera game.js.
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'assets', 'models'))
BLEND = os.path.join(HERE, 'blend')
PREV = os.path.join(HERE, 'previews')
MAX_BYTES = 1_000_000
COST = {}

# nombre: (color sRGB, metal, rugosidad, extras)
MATS = {
    'Paint': (0xC21F1A, 0.15, 0.42, {'coat': 1.0}),
    'Glass': (0x16232B, 0.35, 0.12, {}),
    'Tire': (0x17181B, 0.0, 0.95, {}),
    'Rim': (0xC3C7CC, 0.7, 0.35, {}),
    'Dark': (0x24272C, 0.1, 0.65, {}),
    'HeadLight': (0xFFF4D6, 0.0, 0.4, {'emit': (0xFFE7B0, 2.5)}),
    'TailLight': (0x7A0C0A, 0.0, 0.4, {'emit': (0xFF1A0A, 1.2)}),
    'White': (0xF3EFE4, 0.0, 0.45, {'coat': 0.6}),
    'Canvas': (0x7A5636, 0.0, 0.9, {}),
    'Strap': (0x3A2A1E, 0.0, 0.9, {}),
    'Plate': (0xE9E6D8, 0.0, 0.6, {}),
    'Indicator': (0xE8871E, 0.0, 0.5, {}),
}


def lin(h):
    def f(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(h >> 16 & 255), f(h >> 8 & 255), f(h & 255), 1.0)


def mat(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    color, metal, rough, ex = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True
    m.diffuse_color = lin(color)
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
    p['Base Color'].default_value = lin(color)
    p['Metallic'].default_value = metal
    p['Roughness'].default_value = rough
    if 'coat' in ex:
        p['Coat Weight'].default_value = ex['coat']
        p['Coat Roughness'].default_value = 0.1
    if 'alpha' in ex:
        p['Alpha'].default_value = ex['alpha']
        m.surface_render_method = 'BLENDED'
    if 'emit' in ex:
        p['Emission Color'].default_value = lin(ex['emit'][0])
        p['Emission Strength'].default_value = ex['emit'][1]
    return m


def start(**extra_mats):
    """Escena vacía y materiales propios del modelo."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0  # sin copias .blend1
    MATS.update(extra_mats)


# ---------- piezas ----------
def obj(bm, material, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Pasa un bmesh a objeto, con la transformación ya aplicada en la malla."""
    bm.transform(Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4())
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if os.environ.get('TRIS'):  # costo por línea del script: TRIS=1 blender ...
        f = sys._getframe(1)
        while f.f_code.co_filename == __file__:
            f = f.f_back
        COST[f.f_lineno] = COST.get(f.f_lineno, 0) + sum(len(q.verts) - 2 for q in bm.faces)
    me = bpy.data.meshes.new('part')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat(material))
    o = bpy.data.objects.new('part', me)
    bpy.context.collection.objects.link(o)
    return o


def bevel(bm, r, seg, min_angle=25):
    if r <= 0:
        return
    ed = [e for e in bm.edges if e.is_manifold and math.degrees(e.calc_face_angle(0)) > min_angle]
    bmesh.ops.bevel(bm, geom=ed, offset=r, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)


def box(size, loc, material, r=0.02, seg=None, rot=(0, 0, 0)):
    seg = seg or (2 if r >= 0.035 else 1)  # los cantos chicos no necesitan más
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bevel(bm, r, seg)
    return obj(bm, material, loc, rot)


def hexa(bottom, top, material, r=0.03, seg=None):
    """Sólido de 8 vértices: 4 abajo y 4 arriba, en el mismo orden."""
    seg = seg or (2 if r >= 0.03 else 1)
    bm = bmesh.new()
    b, t = [[bm.verts.new(p) for p in q] for q in (bottom, top)]
    bm.faces.new(b)
    bm.faces.new(t)
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((b[i], b[j], t[j], t[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bevel(bm, r, seg)
    return obj(bm, material)


def prism(profile, x0, x1, material, r=0.03, seg=2, min_angle=40, lean=None):
    """Perfil lateral (y, z) extruido de x0 a x1. lean(z) angosta el ancho según la altura."""
    bm = bmesh.new()
    a, b = [[bm.verts.new((x, y, z)) for y, z in profile] for x in (x0, x1)]
    bm.faces.new(a)
    bm.faces.new(b)
    n = len(profile)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    if lean:
        for v in bm.verts:
            v.co.x *= lean(v.co.z)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bevel(bm, r, seg, min_angle)
    return obj(bm, material)


def loft(rings, material, cap=True):
    """Une anillos cerrados con la misma cantidad de puntos."""
    bm = bmesh.new()
    vr = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(vr[0])
    for a, b in zip(vr, vr[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap:
        bm.faces.new(vr[0])
        bm.faces.new(vr[-1])
    return obj(bm, material)


def rrect(y, hw, zb, zt, r, n=3, hw_top=None):
    """Anillo rectangular redondeado en el plano XZ, a la altura y del largo."""
    hw_top = hw if hw_top is None else hw_top
    r = min(r, hw * 0.98, (zt - zb) * 0.49)
    out = []
    for cx, cz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            z = (zt - r if cz > 0 else zb + r) + r * math.sin(a)
            w = hw + (hw_top - hw) * (z - zb) / (zt - zb)
            out.append((cx * (w - r) + r * math.cos(a), y, z))
    return out


def smooth_path(pts, sub):
    """Catmull-Rom por los puntos dados. Cada punto puede llevar valores extra (radio)."""
    if sub <= 1 or len(pts) < 3:
        return [Vector(p) for p in pts]
    P = [Vector(p) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for k in range(sub):
            t = k / sub
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]


def tube(pts, radius, material, seg=6, sub=2, flat=1.0, round_caps=False, closed=False):
    """Tubo por un recorrido. radius: número o lista por punto. flat < 1 lo aplasta en su eje menor."""
    rs = radius if isinstance(radius, (list, tuple)) else [radius] * len(pts)
    path = smooth_path([(*p, r) for p, r in zip(pts, rs)], sub)
    pos, rad = [Vector(p[:3]) for p in path], [p[3] for p in path]
    if round_caps:  # extremos redondeados
        d0, d1 = (pos[0] - pos[1]).normalized(), (pos[-1] - pos[-2]).normalized()
        r0, r1 = rad[0], rad[-1]
        pos = [pos[0] + d0 * r0 * 0.7] + pos + [pos[-1] + d1 * r1 * 0.7]
        rad = [r0 * 0.62] + rad + [r1 * 0.62]
    n = len(pos)
    rings, up = [], None
    for i in range(n):
        if closed:
            t = pos[(i + 1) % n] - pos[i - 1]
        else:
            t = pos[min(i + 1, n - 1)] - pos[max(i - 1, 0)]
        t.normalize()
        if up is None:
            up = Vector((1, 0, 0)) if abs(t.x) < 0.8 else Vector((0, 0, 1))
        up = (up - t * up.dot(t)).normalized()
        side = t.cross(up)
        rings.append([pos[i] + (up * math.cos(a) + side * math.sin(a) * flat) * rad[i]
                      for a in (2 * math.pi * k / seg for k in range(seg))])
    if closed:
        rings.append(rings[0])
        o = loft(rings, material, cap=False)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data)
        bm.free()
        return o
    return loft(rings, material)


def ball(size, loc, material, rot=(0, 0, 0), seg=12, rings=8, power=1.0):
    """Elipsoide de semiejes size. power < 1 lo vuelve más cuadrado."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1)
    for v in bm.verts:
        c = [math.copysign(abs(q) ** power, q) if abs(q) > 1e-6 else 0 for q in v.co]
        v.co = [q * s for q, s in zip(c, size)]
    return obj(bm, material, loc, rot)


def lathe(profile, material, loc=(0, 0, 0), seg=24, closed=False):
    """Revolución alrededor del eje X. profile: lista de (x, radio)."""
    bm = bmesh.new()
    rows = [[bm.verts.new((x, r * math.cos(a), r * math.sin(a)))
             for a in (2 * math.pi * k / seg for k in range(seg))] if r > 1e-5 else [bm.verts.new((x, 0, 0))]
            for x, r in profile]
    pairs = list(zip(rows, rows[1:])) + ([(rows[-1], rows[0])] if closed else [])
    for a, b in pairs:
        for i in range(seg):
            j = (i + 1) % seg
            q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            q = list(dict.fromkeys(q))
            if len(q) > 2:
                bm.faces.new(q)
    if not closed:
        for row in (rows[0], rows[-1]):
            if len(row) > 2:
                bm.faces.new(row)
    return obj(bm, material, loc)


def cyl(radius, length, loc, material, axis='X', seg=16, r=0.0):
    """Cilindro centrado en loc, con canto biselado opcional."""
    h = length / 2
    prof = [(-h, radius), (h, radius)] if r <= 0 else [(-h, radius - r), (-h + r, radius), (h - r, radius), (h, radius - r)]
    o = lathe(prof, material, seg=seg)
    rot = {'X': (0, 0, 0), 'Y': (0, 0, math.pi / 2), 'Z': (0, math.pi / 2, 0)}[axis]
    o.data.transform(Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4())
    return o


def panel(pts, out, material, r=0.05, off=0.01, depth=0.03, n=3):
    """Placa plana de esquinas redondeadas apoyada sobre una cara. out: dirección hacia afuera."""
    P = [Vector(p) for p in pts]
    nrm = (P[1] - P[0]).cross(P[2] - P[0]).normalized()
    if nrm.dot(Vector(out)) < 0:
        nrm.negate()
    ring = []
    for i, p in enumerate(P):
        a, b = P[i - 1] - p, P[(i + 1) % len(P)] - p
        ra, rb = min(r, a.length * 0.45), min(r, b.length * 0.45)
        s, e = p + a.normalized() * ra, p + b.normalized() * rb
        for k in range(n + 1):
            t = k / n
            ring.append((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e)
    return loft([[q - nrm * depth for q in ring], [q + nrm * off for q in ring]], material)


def on_quad(q, u0, u1, v0, v1):
    """Recorta un cuadrilátero (abajo-0, abajo-1, arriba-1, arriba-0) en coordenadas 0..1."""
    a, b, c, d = [Vector(p) for p in q]
    f = lambda u, v: a.lerp(b, u).lerp(d.lerp(c, u), v)
    return [f(u0, v0), f(u1, v0), f(u1, v1), f(u0, v1)]


def decal(target, quad, out, material, off=0.012, nu=5, nv=3):
    """Placa que copia la curva de target: proyecta el cuadrilátero contra la superficie desde la dirección out."""
    me, out = target.data, Vector(out).normalized()
    tree = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices for p in me.polygons])
    bm = bmesh.new()
    top, low = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            p = on_quad(quad, i / nu, i / nu, j / nv, j / nv)[0]
            hit = tree.ray_cast(p + out * 2, -out)[0]
            assert hit, f'decal: el punto {p} no cae sobre la pieza'
            top.append(bm.verts.new(hit + out * off))
            low.append(bm.verts.new(hit - out * 0.03))
    n = nu + 1
    for j in range(nv):
        for i in range(nu):
            a = j * n + i
            bm.faces.new([top[k] for k in (a, a + 1, a + n + 1, a + n)])
    edge = [i for i in range(n)] + [j * n + nu for j in range(1, nv + 1)] + [nv * n + i for i in range(nu - 1, -1, -1)] + [j * n for j in range(nv - 1, 0, -1)]
    for a, b in zip(edge, edge[1:] + edge[:1]):
        bm.faces.new((top[a], top[b], low[b], low[a]))
    return obj(bm, material)


def cut(target, cutters):
    """Resta sólidos; las caras nuevas quedan con el material del cortador."""
    bpy.context.view_layer.objects.active = target
    for c in cutters:
        m = target.modifiers.new('cut', 'BOOLEAN')
        m.object, m.operation, m.solver, m.material_mode = c, 'DIFFERENCE', 'EXACT', 'TRANSFER'
        bpy.ops.object.modifier_apply(modifier=m.name)
        bpy.data.objects.remove(c)
    return target


def move(parts, d):
    """Desplaza piezas ya creadas."""
    for o in parts:
        o.data.transform(Matrix.Translation(d))
    return parts


def both(fn):
    """Ejecuta fn(-1) y fn(1): piezas simétricas."""
    return [fn(s) for s in (-1, 1)]


# ---------- ruedas y armado ----------
def join(parts, name, origin=(0, 0, 0)):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    o = parts[0]
    bpy.context.view_layer.objects.active = o
    if len(parts) > 1:
        bpy.ops.object.join()
    o.name = o.data.name = name
    # normales: suave, con corte en cantos vivos y peso por área para que las caras grandes queden planas
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(50))
    w = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
    w.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=w.name)
    if any(origin):
        o.location = origin
    return o


def car_wheel(name, x, y, r, width, spokes=5, seg=20, ring=True, ring_mat='Rim', spoke_mat='Rim', knobs=0):
    """Rueda de auto, con el origen en el eje. La cara exterior mira hacia afuera del vehículo."""
    s = 1 if x > 0 else -1
    h, ri = width / 2, r * 0.66
    c = r * 0.11
    P = [lathe([(-h, ri), (-h, r - c), (-h + c, r), (h - c, r), (h, r - c), (h, ri)], 'Tire', seg=seg, closed=True)]
    P.append(lathe([(s * h * 0.55, 0), (s * h * 0.55, ri), (-s * h * 0.8, ri * 1.02), (-s * h * 0.8, 0)], 'Dark', seg=seg))
    if ring:
        P.append(lathe([(s * h * 0.55, ri * 0.90), (s * h * 1.04, ri * 0.90), (s * h * 1.04, ri * 1.04)], ring_mat, seg=seg, closed=True))
    for k in range(knobs):  # tacos de cubierta todo terreno
        a = 2 * math.pi * k / knobs
        P.append(box((width * 0.96, r * 0.2, r * 0.08), (0, -math.sin(a) * r * 0.985, math.cos(a) * r * 0.985), 'Tire', r=0, rot=(a, 0, 0)))
    P.append(lathe([(s * h * 0.5, ri * 0.27), (s * h * 0.95, ri * 0.25), (s * h * 0.95, 0)], spoke_mat, seg=10))
    for k in range(spokes):
        a = 2 * math.pi * k / spokes
        P.append(box((h * 0.28, ri * 0.24, ri * 0.8), (s * h * 0.78, -math.sin(a) * ri * 0.52, math.cos(a) * ri * 0.52), spoke_mat, r=0, rot=(a, 0, 0)))
    return join(P, name, (x, y, r))


def four_wheels(x, yf, yr, r, width, **kw):
    return [car_wheel('Wheel_' + n, sx * x, y, r, width, **kw)
            for n, sx, y in (('FL', -1, yf), ('FR', 1, yf), ('RL', -1, yr), ('RR', 1, yr))]


# ---------- exportación y vista previa ----------
def bounds(objs):
    pts = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    return [Vector([f(p[i] for p in pts) for i in range(3)]) for f in (min, max)]


def tris(objs):
    return sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)


def finish(name, max_tris, size, center_x=False, scale=1.0):
    """Centra, apoya en el suelo, valida, exporta .glb, guarda .blend y hace las vistas previas.

    scale: ajuste fino para llegar al largo real. size: (largo mínimo, largo máximo) en metros; si no se cumple, falla.
    """
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in objs:
        o.data.transform(Matrix.Scale(scale, 4))
        o.location *= scale
    bpy.context.view_layer.update()
    lo, hi = bounds(objs)
    shift = Vector((-(lo.x + hi.x) / 2 if center_x else 0, -(lo.y + hi.y) / 2, -lo.z))
    for o in objs:
        if o.name.startswith('Wheel_'):
            o.location += shift
        else:
            o.data.transform(Matrix.Translation(shift))
    bpy.context.view_layer.update()
    lo, hi = bounds(objs)
    n, dim = tris(objs), hi - lo
    print(f'MODELO {name}: {n} triángulos, {dim.x:.2f} x {dim.y:.2f} x {dim.z:.2f} m')
    if COST:
        print('COSTO', sorted(COST.items(), key=lambda t: -t[1])[:40])
    preview(name, objs, lo, hi)
    # se valida antes de exportar: un modelo que no cumple nunca pisa el .glb bueno
    assert n <= max_tris, f'{name}: {n} triángulos supera {max_tris}'
    assert abs(lo.z) < 1e-4, f'{name}: no apoya en el suelo ({lo.z})'
    assert size[0] <= dim.y <= size[1], f'{name}: largo {dim.y:.2f} fuera de {size}'
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True, use_selection=True,
                              export_texcoords=False, export_animations=False, export_cameras=False, export_lights=False)
    size_b = os.path.getsize(path)
    print(f'EXPORTADO {name}.glb: {size_b / 1024:.0f} KB, {sum(len(o.data.materials) for o in objs)} mallas por material')
    assert size_b < MAX_BYTES, f'{name}: {size_b} bytes'


def preview(name, objs, lo, hi):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1100, 800
    sc.view_settings.view_transform = 'Standard'
    world = sc.world or bpy.data.worlds.new('World')
    sc.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs
    bg[0].default_value, bg[1].default_value = (0.55, 0.68, 0.8, 1), 0.7
    col = bpy.data.collections.new('Preview')
    sc.collection.children.link(col)

    def add(n, data):
        o = bpy.data.objects.new(n, data)
        col.objects.link(o)
        return o
    sun = bpy.data.lights.new('Sun', 'SUN')
    sun.energy, sun.angle, sun.color = 3.2, 0.1, (1, 0.94, 0.85)
    add('Sun', sun).rotation_euler = (math.radians(48), 0, math.radians(35 + 90))
    me = bpy.data.meshes.new('Ground')
    s = 60
    me.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    g = bpy.data.materials.new('Ground')
    g.use_nodes = True
    next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = lin(0x9AA58A)
    next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Specular IOR Level'].default_value = 0
    me.materials.append(g)
    add('Ground', me)
    cam = add('Camera', bpy.data.cameras.new('Camera'))
    cam.data.lens, cam.data.clip_end = 60, 500
    sc.camera = cam
    mid, diag = (lo + hi) / 2, (hi - lo).length
    views = {'frente': (0.75, 1, 0.42), 'costado': (1, 0, 0.12), 'atras': (-0.7, -1, 0.5)}
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND, name + '.blend'), compress=True)
    for v, d in views.items():
        d = Vector(d).normalized()
        cam.location = mid + d * diag * 1.9
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(PREV, f'{name}_{v}.png')
        bpy.ops.render.render(write_still=True)
