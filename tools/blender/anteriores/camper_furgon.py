"""Furgón camper blanco con franja de color y techo elevable (cerrado, en posición de marcha)."""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *

start(TentFabric=(0xD9B98A, 0, 0.95, {}), Curtain=(0xE8D9B5, 0, 0.9, {}))
R, WX, YF, YR = 0.36, 0.86, 1.72, -1.62
lean = lambda z: 1 - 0.055 * (z - 0.9)  # los costados se cierran hacia arriba
X = lambda z, o=0.0: 1.0 * lean(z) + o

P0 = [(-2.62, 0.36), (-2.67, 0.62), (-2.65, 1.20), (-2.55, 2.02), (-2.42, 2.14), (1.02, 2.14), (1.30, 2.06), (2.02, 1.32), (2.50, 1.14), (2.63, 0.96), (2.67, 0.62), (2.60, 0.36)]
body = prism(P0, -1.0, 1.0, 'White', r=0.10, seg=3, min_angle=45, lean=lean)
cut(body, [cyl(0.44, 0.55, (s * 1.02, y, R + 0.01), 'Dark', seg=28) for s in (-1, 1) for y in (YF, YR)])
B = [body]
add, ext = B.append, B.extend


def on_side(s, pts, material, r=0.05, off=0.01, **k):
    add(panel([(s * X(z), y, z) for y, z in pts], (s, 0, 0), material, r=r, off=off, **k))


def side(s):
    for y in (YF, YR):
        a = [math.radians(2 + 176 * k / 12) for k in range(13)]
        add(tube([(s * X(R + math.sin(t) * 0.445, 0.0), y + math.cos(t) * 0.445, R + 0.01 + math.sin(t) * 0.445) for t in a], 0.026, 'Dark', seg=6, sub=1))
    # franja de la carrocería: es lo que tiñe el juego
    on_side(s, [(-2.55, 0.92), (2.40, 0.92), (2.30, 1.08), (-2.55, 1.08)], 'Paint', r=0.03, off=0.008)
    on_side(s, [(-2.55, 0.83), (2.48, 0.83), (2.46, 0.87), (-2.55, 0.87)], 'Paint', r=0.01, off=0.008, n=1)
    # ventanas
    on_side(s, [(0.92, 1.28), (1.86, 1.28), (1.26, 1.90), (0.92, 1.93)], 'Glass', r=0.07)
    on_side(s, [(-0.72, 1.28), (0.76, 1.28), (0.76, 1.93), (-0.72, 1.93)], 'Glass', r=0.08)
    on_side(s, [(-2.38, 1.28), (-0.90, 1.28), (-0.90, 1.93), (-2.32, 1.93)], 'Glass', r=0.08)
    for y0, y1 in ((-2.28, -2.06), (-1.12, -0.96), (-0.66, -0.50)):
        on_side(s, [(y0, 1.33), (y1, 1.33), (y1, 1.88), (y0, 1.88)], 'Curtain', r=0.02, off=0.014, n=1)
    # puertas y manijas
    for y in (0.84, -0.81, 1.60):
        z0, z1 = (0.46, 1.96) if y != 1.60 else (0.86, 1.24)
        on_side(s, [(y - 0.006, z0), (y + 0.006, z0), (y + 0.006, z1), (y - 0.006, z1)], 'Dark', r=0.001, off=0.012, n=1)
    for y in (0.98, 0.70):
        add(box((0.03, 0.17, 0.035), (s * X(1.17, 0.012), y, 1.17), 'Dark', r=0.01))
    add(box((0.05, 2.36, 0.10), (s * 0.99, 0.05, 0.40), 'Dark', r=0.02))
    # espejo
    ext([tube([(s * 0.95, 1.70, 1.36), (s * 1.09, 1.76, 1.40)], 0.018, 'Dark', seg=6), box((0.13, 0.09, 0.24), (s * 1.12, 1.76, 1.46), 'White', r=0.03, seg=2), box((0.10, 0.01, 0.19), (s * 1.12, 1.712, 1.46), 'Glass', r=0)])
    # ópticas
    ext([cyl(0.135, 0.05, (s * 0.70, 2.655, 0.80), 'Rim', 'Y', seg=20, r=0.015), cyl(0.108, 0.06, (s * 0.70, 2.665, 0.80), 'HeadLight', 'Y', seg=20, r=0.018),
         box((0.18, 0.05, 0.07), (s * 0.72, 2.66, 0.595), 'Indicator', r=0.015),
         box((0.13, 0.06, 0.40), (s * 0.86, -2.655, 0.92), 'TailLight', r=0.025), box((0.13, 0.062, 0.09), (s * 0.86, -2.656, 1.16), 'Indicator', r=0.02)])
both(side)
# toldo enrollado del lado derecho (vereda)
add(cyl(0.065, 2.5, (0.985, -0.95, 2.05), 'Dark', 'Y', seg=12, r=0.015))

# frente: parabrisas, franja, paragolpes
def front(z0, z1, w0, w1, y0, y1):
    return [(-w0, y0, z0), (w0, y0, z0), (w1, y1, z1), (-w1, y1, z1)]
q = front(1.32, 2.06, 0.97, 0.93, 2.02, 1.30)
add(panel(on_quad(q, 0.08, 0.92, 0.08, 0.90), (0, 1, 1), 'Glass', r=0.09))
for x in (-0.45, 0.20):
    p = on_quad(q, (x + 1) / 2, (x + 1.35) / 2, 0.10, 0.24)
    add(tube([p[0] + Vector((0, 0.02, 0.015)), p[2] + Vector((0, 0.02, 0.015))], 0.011, 'Dark', seg=5))
add(panel(front(0.95, 1.10, 0.86, 0.84, 2.637, 2.532), (0, 1, 0.5), 'Paint', r=0.03, off=0.008))
add(box((1.05, 0.03, 0.17), (0, 2.655, 0.78), 'Dark', r=0.014))
for z in (0.74, 0.78, 0.82):
    add(box((0.98, 0.012, 0.012), (0, 2.672, z), 'Rim', r=0))
for sy in (1, -1):
    add(loft([[(x, y + d * sy, z) for d, z in ((-0.12, 0.34), (0.04, 0.34), (0.07, 0.38), (0.07, 0.50), (0.04, 0.54), (-0.12, 0.54))]
              for x, y in ((-1.06, 2.34 * sy), (-1.03, 2.56 * sy), (-0.90, 2.66 * sy), (0.90, 2.66 * sy), (1.03, 2.56 * sy), (1.06, 2.34 * sy))], 'Dark'))
add(box((0.42, 0.02, 0.12), (0, 2.735, 0.44), 'Plate', r=0.008))

# cola: luneta, franja, junta de puertas, rueda de auxilio
def rear(z0, z1, w0, w1):
    y = lambda z: -2.65 + 0.10 * max(0, z - 1.2) / 0.82
    return [(-w0, y(z0), z0), (w0, y(z0), z0), (w1, y(z1), z1), (-w1, y(z1), z1)]
for a, b in ((0.0, 0.485), (0.515, 1.0)):
    add(panel(on_quad(rear(1.34, 1.92, 0.80, 0.77), a, b, 0, 1), (0, -1, 0), 'Glass', r=0.07))
add(panel(rear(0.92, 1.08, 0.77, 0.77), (0, -1, 0), 'Paint', r=0.02, off=0.016))
add(box((0.012, 0.03, 1.35), (0, -2.655, 0.95), 'Dark', r=0))
add(lathe([(-0.09, 0.19), (-0.09, 0.30), (-0.06, 0.335), (0.06, 0.335), (0.09, 0.30), (0.09, 0.19)], 'Tire', seg=22, closed=True))
add(lathe([(-0.08, 0), (-0.08, 0.20), (0.07, 0.20), (0.085, 0.0)], 'White', seg=22))
for o in B[-2:]:
    o.data.transform(Matrix.Translation((0.36, -2.74, 0.96)) @ Euler((0, 0, -math.pi / 2)).to_matrix().to_4x4())
add(box((0.42, 0.02, 0.12), (-0.36, -2.675, 0.72), 'Plate', r=0.008))

# techo elevable: base oscura, lona plegada a la vista y tapa blanca
add(box((1.58, 2.95, 0.06), (0, -0.72, 2.155), 'Dark', r=0.02))
add(box((1.48, 2.85, 0.14), (0, -0.72, 2.21), 'TentFabric', r=0.02))
lid = [(-2.24, 2.25), (-2.27, 2.31), (-2.20, 2.42), (0.35, 2.47), (0.72, 2.40), (0.86, 2.27), (0.84, 2.25)]
add(prism(lid, -0.80, 0.80, 'White', r=0.05, seg=2, min_angle=45))
add(prism([(-1.55, 2.44), (-1.55, 2.475), (-0.25, 2.50), (-0.25, 2.46)], -0.45, 0.45, 'Glass', r=0.01, seg=1))  # panel solar
both(lambda s: add(cyl(0.02, 2.5, (s * 0.62, -0.75, 2.475), 'Dark', 'Y', seg=6)))
join(B, 'Body')

four_wheels(WX, YF, YR, R, 0.24, spokes=6)
finish('camper_furgon', 8000, (5.2, 5.65), scale=0.975)
