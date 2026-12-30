"""Furgoneta compacta camperizada (referencia: assets/vehicles_ref/van), sin marcas.

Blanca con franja de color ("Paint", la tiñe el juego) y techo elevable cerrado.
"""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

start(TentFabric=(0xD9B98A, 0, 0.95, {}), Curtain=(0xE8D9B5, 0, 0.9, {}))
R, WX, YF, YR = 0.325, 0.765, 1.49, -1.42
X = lambda z: 0.885 - 0.062 * (z - 0.25)  # costado: se cierra apenas hacia arriba

# (y, factor de ancho, piso, techo, radio): trompa corta, parabrisas muy tendido, cola casi vertical
SEC = ((2.40, 0.74, 0.36, 0.60, 0.10), (2.36, 0.85, 0.30, 0.72, 0.13), (2.22, 0.94, 0.26, 0.87, 0.14), (1.95, 0.985, 0.25, 1.02, 0.13), (1.52, 1, 0.25, 1.17, 0.11),
       (0.72, 1, 0.25, 1.75, 0.13), (0.45, 1, 0.25, 1.83, 0.15), (0.05, 1, 0.25, 1.86, 0.15), (-1.95, 1, 0.25, 1.85, 0.15), (-2.20, 0.985, 0.27, 1.82, 0.15), (-2.33, 0.95, 0.31, 1.75, 0.15), (-2.37, 0.90, 0.38, 1.66, 0.13))
body = loft([rrect(y, X(a) * k, a, b, r, 4, X(b) * k) for y, k, a, b, r in SEC], 'White')
cut(body, [cyl(0.385, 0.5, (s * 0.90, y, R + 0.015), 'Dark', seg=28) for s in (-1, 1) for y in (YF, YR)])
B = [body]
add, ext = B.append, B.extend


def on_side(s, pts, material, r=0.05, off=0.01, **k):
    add(panel([(s * X(z), y, z) for y, z in pts], (s, 0, 0), material, r=r, off=off, **k))


def line(s, y0, z0, y1, z1, w=0.006):
    """Junta fina sobre el costado."""
    d = Vector((y1 - y0, z1 - z0)).normalized() * w
    on_side(s, [(y0 - d.y, z0 + d.x), (y0 + d.y, z0 - d.x), (y1 + d.y, z1 - d.x), (y1 - d.y, z1 + d.x)], 'Dark', r=0.001, off=0.007, n=1)


def side(s):
    # vidrio de la puerta con su triángulo delantero, y ventana camper con cortinas
    on_side(s, [(1.24, 1.13), (0.98, 1.13), (0.98, 1.39)], 'Dark', r=0.03, off=0.008)
    on_side(s, [(0.96, 1.13), (0.22, 1.16), (0.24, 1.63), (0.74, 1.63), (0.96, 1.45)], 'Glass', r=0.07)
    on_side(s, [(-1.88, 1.18), (-0.18, 1.18), (-0.18, 1.62), (-1.84, 1.62)], 'Glass', r=0.07)
    for y0, y1 in ((-1.80, -1.62), (-1.10, -0.92), (-0.42, -0.25)):
        on_side(s, [(y0, 1.22), (y1, 1.22), (y1, 1.58), (y0, 1.58)], 'Curtain', r=0.02, off=0.014, n=1)
    # juntas de puertas, riel de la corrediza, manijas
    line(s, 1.00, 0.36, 1.02, 1.10)
    line(s, 0.12, 0.36, 0.12, 1.70)
    line(s, 0.02, 0.36, 0.02, 1.70)
    line(s, -0.90, 0.72, -0.90, 1.16)
    line(s, 0.02, 0.36, -0.90, 0.36)
    on_side(s, [(-2.12, 1.075), (-0.95, 1.075), (-0.95, 1.115), (-2.12, 1.115)], 'Dark', r=0.01, off=0.012, n=1)
    for y in (0.27, -0.13):
        add(box((0.03, 0.15, 0.045), (s * (X(1.03) + 0.006), y, 1.03), 'Rim', r=0.012))
    # franja
    on_side(s, [(-2.12, 0.86), (1.78, 0.80), (1.88, 0.90), (-2.12, 0.97)], 'Paint', r=0.03, off=0.006)
    on_side(s, [(-2.12, 0.78), (1.72, 0.73), (1.75, 0.765), (-2.12, 0.82)], 'Paint', r=0.01, off=0.006, n=1)
    add(box((0.04, 2.05, 0.07), (s * 0.872, 0.03, 0.27), 'Dark', r=0.015))
    # espejo grande y redondeado
    ext([tube([(s * 0.83, 1.05, 1.14), (s * 0.93, 1.07, 1.17)], 0.03, 'Dark'), box((0.17, 0.12, 0.22), (s * 0.99, 1.08, 1.27), 'White', r=0.045, seg=2), box((0.13, 0.01, 0.17), (s * 0.99, 1.017, 1.27), 'Glass', r=0)])
    # faro rasgado que envuelve la esquina, con punta naranja
    q = [(s * 0.40, 2.40, 0.645), (s * 0.80, 2.28, 0.70), (s * 0.855, 2.02, 0.93), (s * 0.45, 2.30, 0.80)]
    o = (s * 0.6, 1, 0.35)
    add(decal(body, on_quad(q, -0.05, 1.05, -0.13, 1.13), o, 'Dark', off=0.006, nu=7))  # marco
    add(decal(body, on_quad(q, 0, 0.77, 0, 1), o, 'HeadLight', off=0.014, nu=6))
    add(decal(body, on_quad(q, 0.79, 1, 0, 1), o, 'Indicator', off=0.014, nu=3))
    ext([cyl(0.052, 0.04, (s * 0.68, 2.375, 0.45), 'Dark', 'Y', seg=14), cyl(0.04, 0.05, (s * 0.68, 2.383, 0.45), 'HeadLight', 'Y', seg=12)])
    # luz trasera vertical en la esquina
    q = [(s * 0.71, -2.38, 0.70), (s * 0.868, -2.16, 0.70), (s * 0.85, -2.16, 1.13), (s * 0.71, -2.38, 1.09)]
    o = (s * 0.7, -1, 0)
    add(decal(body, q, o, 'TailLight', off=0.016, nu=5, nv=2))
    add(decal(body, on_quad(q, 0.05, 0.6, 0.36, 0.5), o, 'Plate', off=0.022, nu=3, nv=1))
both(side)

# ---------- frente ----------
zw = lambda y: 1.17 + (1.52 - y) * 0.58 / 0.80
q = [(-0.80, 1.47, zw(1.47)), (0.80, 1.47, zw(1.47)), (0.755, 0.78, zw(0.78)), (-0.755, 0.78, zw(0.78))]
add(panel(on_quad(q, 0.035, 0.965, 0.03, 0.97), (0, 1, 1), 'Glass', r=0.08))
for u in (0.10, 0.45):
    p = on_quad(q, u, u + 0.36, 0.05, 0.11)
    add(tube([p[0] + Vector((0, 0.02, 0.02)), p[2] + Vector((0, 0.02, 0.02))], 0.012, 'Dark', seg=5))
# parrilla en V: marco metálico, rejilla central y dos tomas
f = lambda pts, m, r, off: add(panel([(x, y, z) for x, y, z in pts], (0, 1, 0.6), m, r=r, off=off))
Yn = lambda z: 2.405 - 0.30 * max(0, z - 0.58)
grid = lambda x0, x1, z0, z1, k=0.0: [(x0 + k, Yn(z0), z0), (x1 - k, Yn(z0), z0), (x1, Yn(z1), z1), (x0, Yn(z1), z1)]
f(grid(-0.40, 0.40, 0.60, 0.775, 0.14), 'Rim', 0.03, 0.012)
f(grid(-0.185, 0.185, 0.625, 0.755, 0.03), 'Dark', 0.02, 0.022)
both(lambda s: f([(s * 0.225, Yn(0.65), 0.65), (s * 0.29, Yn(0.65), 0.65), (s * 0.365, Yn(0.755), 0.755), (s * 0.225, Yn(0.755), 0.755)], 'Dark', 0.012, 0.022))
add(cyl(0.04, 0.02, (0, Yn(0.69) + 0.03, 0.69), 'Rim', 'Y', seg=14))
# toma inferior y paragolpes
add(loft([[(x, y + d, z) for d, z in ((-0.12, 0.38), (0.025, 0.38), (0.03, 0.40), (0.03, 0.50), (0.025, 0.52), (-0.12, 0.52))]
          for x, y in ((-0.56, 2.365), (-0.48, 2.39), (0, 2.41), (0.48, 2.39), (0.56, 2.365))], 'Dark'))
for z in (0.42, 0.45, 0.48):
    add(box((0.96, 0.02, 0.008), (0, 2.425, z), 'Rim', r=0))
add(loft([[(x, y + d, z) for d, z in ((-0.14, 0.25), (0.02, 0.25), (0.035, 0.29), (0.02, 0.34), (-0.14, 0.34))]
          for x, y in ((-0.86, 2.08), (-0.80, 2.27), (-0.62, 2.36), (0, 2.40), (0.62, 2.36), (0.80, 2.27), (0.86, 2.08))], 'Dark'))
add(box((0.40, 0.02, 0.11), (0, 2.445, 0.45), 'Plate', r=0))

# ---------- cola ----------
rear = lambda x0, x1, z0, z1: [(x0, -2.372, z0), (x1, -2.372, z0), (x1, -2.372, z1), (x0, -2.372, z1)]
for x0, x1 in ((-0.64, -0.04), (0.04, 0.64)):
    add(panel(rear(x0, x1, 1.18, 1.55), (0, -1, 0), 'Glass', r=0.07, off=0.012))
add(box((0.012, 0.03, 1.22), (0.0, -2.367, 1.00), 'Dark', r=0))
add(panel(rear(-0.66, 0.66, 0.86, 0.96), (0, -1, 0), 'Paint', r=0.02, off=0.008))
add(box((0.52, 0.04, 0.05), (0.32, -2.385, 1.06), 'Rim', r=0.012))
add(box((0.40, 0.02, 0.12), (0.32, -2.385, 0.70), 'Plate', r=0))
add(box((0.26, 0.04, 0.05), (0, -2.355, 1.64), 'TailLight', r=0.012))
add(loft([[(x, y - d, z) for d, z in ((-0.14, 0.29), (0.03, 0.29), (0.05, 0.33), (0.05, 0.46), (0.03, 0.49), (-0.14, 0.49))]
          for x, y in ((-0.895, -2.00), (-0.875, -2.24), (-0.76, -2.36), (0.76, -2.36), (0.875, -2.24), (0.895, -2.00))], 'White'))
add(box((1.30, 0.03, 0.03), (0, -2.41, 0.485), 'Dark', r=0))

# ---------- techo elevable ----------
add(box((1.30, 2.35, 0.05), (0, -0.90, 1.87), 'Dark', r=0.015))
add(box((1.22, 2.27, 0.10), (0, -0.90, 1.92), 'TentFabric', r=0.015))
add(prism([(-2.09, 1.955), (-2.11, 2.0), (-2.04, 2.08), (0.05, 2.10), (0.28, 2.05), (0.36, 1.97), (0.34, 1.955)], -0.665, 0.665, 'White', r=0.04, seg=2, min_angle=45))
add(prism([(-1.60, 2.08), (-1.60, 2.105), (-0.45, 2.115), (-0.45, 2.09)], -0.42, 0.42, 'Glass', r=0.008, seg=1))  # panel solar
add(tube([(0, 0.42, 1.83), (0, 0.33, 2.02)], 0.008, 'Dark', seg=5))
join(B, 'Body')

four_wheels(WX, YF, YR, R, 0.205, spokes=7)
finish('camper', 8000, (4.6, 4.95))
