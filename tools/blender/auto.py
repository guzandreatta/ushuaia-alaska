"""Todo terreno corto de dos puertas (referencia: assets/vehicles_ref/jeep), sin marcas ni textos.

"Luggage" es un objeto aparte: el tráfico lo oculta. "Accent" son los detalles lima.
"""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

start(Accent=(0x9BE01E, 0, 0.45, {}), Trim=(0x3A3E43, 0.1, 0.6, {}), Tent=(0xE8791C, 0, 0.9, {}), TowHook=(0xC5281C, 0, 0.5, {}))
MATS['Paint'] = (0x5D6163, 0.15, 0.42, {'coat': 1.0})  # color de las vistas previas; el juego lo tiñe
R, WX, YF, YR = 0.405, 0.77, 1.20, -1.20
B = []
add, ext = B.append, B.extend

# ---------- carrocería ----------
tub = hexa([(-0.76, 0.66, 0.52), (0.76, 0.66, 0.52), (0.76, -1.86, 0.52), (-0.76, -1.86, 0.52)],
           [(-0.76, 0.66, 1.15), (0.76, 0.66, 1.15), (0.76, -1.88, 1.15), (-0.76, -1.88, 1.15)], 'Paint', r=0.05, seg=2)
cut(tub, [cyl(0.50, 0.5, (s * 0.82, YR, R + 0.03), 'Dark', seg=20) for s in (-1, 1)])
add(tub)
hood = hexa([(-0.72, 0.60, 0.62), (0.72, 0.60, 0.62), (0.60, 1.70, 0.62), (-0.60, 1.70, 0.62)],
            [(-0.72, 0.60, 1.155), (0.72, 0.60, 1.155), (0.60, 1.70, 1.075), (-0.60, 1.70, 1.075)], 'Paint', r=0.06, seg=3)
add(hood)
add(hexa([(-0.36, 0.72, 1.12), (0.36, 0.72, 1.12), (0.28, 1.56, 1.06), (-0.28, 1.56, 1.06)],
         [(-0.33, 0.76, 1.185), (0.33, 0.76, 1.185), (0.25, 1.50, 1.13), (-0.25, 1.50, 1.13)], 'Paint', r=0.02))  # lomo del capó
add(box((1.10, 3.45, 0.16), (0, -0.10, 0.50), 'Dark', r=0.02))  # chasis
for y in (YF, YR):
    add(cyl(0.05, 1.3, (0, y, R), 'Dark', seg=8))
    add(ball((0.13, 0.13, 0.13), (0.12, y, R), 'Dark', seg=10, rings=6))

# cabina
bw, tw, zb, zt = 0.735, 0.665, 1.11, 1.79
b = [(-bw, 0.62, zb), (bw, 0.62, zb), (bw, -1.86, zb), (-bw, -1.86, zb)]
t = [(-tw, 0.30, zt), (tw, 0.30, zt), (tw, -1.76, zt), (-tw, -1.76, zt)]
add(hexa(b, t, 'Paint', r=0.05, seg=2))
add(hexa([(-tw - 0.02, 0.33, zt - 0.035), (tw + 0.02, 0.33, zt - 0.035), (tw + 0.02, -1.80, zt - 0.035), (-tw - 0.02, -1.80, zt - 0.035)],
         [(-tw + 0.01, 0.27, zt + 0.055), (tw - 0.01, 0.27, zt + 0.055), (tw - 0.01, -1.77, zt + 0.055), (-tw + 0.01, -1.77, zt + 0.055)], 'Dark', r=0.03, seg=2))  # techo rígido
ws = (b[0], b[1], t[1], t[0])
add(panel(on_quad(ws, 0.055, 0.945, 0.12, 0.90), (0, 1, 0.3), 'Glass', r=0.05))
for u in (0.16, 0.52):
    p = on_quad(ws, u, u + 0.30, 0.115, 0.20)
    add(tube([p[0] + Vector((0, 0.03, 0)), p[2] + Vector((0, 0.03, 0))], 0.01, 'Dark', seg=5))
add(panel(on_quad((b[3], b[2], t[2], t[3]), 0.09, 0.91, 0.16, 0.88), (0, -1, 0), 'Glass', r=0.05))


def flare(y0, dz=0.0):
    """Guardabarros trapezoidal ancho, como una tira doblada."""
    out = [(-0.60, 0.50), (-0.50, 0.83), (-0.36, 0.95), (0.36, 0.95), (0.52, 0.86), (0.60, 0.62)]
    inn = [(0.55, 0.62), (0.48, 0.81), (0.33, 0.895), (-0.33, 0.895), (-0.45, 0.80), (-0.545, 0.50)]
    return [(y0 + y, z + dz) for y, z in out + inn]


def side(s):
    o = (s, 0, 0.1)
    q = [(s * bw, 0.62, zb), (s * bw, -1.86, zb), (s * tw, -1.76, zt), (s * tw, 0.30, zt)]
    f = lambda u, v: on_quad(q, u, u, v, v)[0]
    add(panel([f(0.075, 0.15), f(0.43, 0.15), f(0.42, 0.88), f(0.065, 0.88)], o, 'Glass', r=0.05))
    add(panel([f(0.50, 0.15), f(0.945, 0.15), f(0.945, 0.88), f(0.49, 0.88)], o, 'Glass', r=0.05))
    # guardabarros
    for y in (YF, YR):
        P = flare(y)
        x0, x1 = (0.58, 0.935) if y > 0 else (0.72, 0.935)
        add(prism(P, *sorted((s * x0, s * x1)), 'Trim', r=0))
    # puerta: juntas, bisagras y manija
    X = 0.762
    for y in (0.50, -0.56):
        add(box((0.012, 0.012, 0.52), (s * X, y, 0.86), 'Dark', r=0))
    add(box((0.012, 1.06, 0.012), (s * X, -0.03, 0.605), 'Dark', r=0))
    for z in (0.74, 1.02):
        add(box((0.035, 0.13, 0.055), (s * (X + 0.005), 0.49, z), 'Trim', r=0.012))
    add(box((0.04, 0.16, 0.035), (s * (X + 0.012), -0.42, 1.03), 'Trim', r=0.01))
    # estribo y franja lima al costado del capó
    add(tube([(s * 0.78, 0.60, 0.47), (s * 0.86, 0.50, 0.44), (s * 0.86, -0.50, 0.44), (s * 0.78, -0.62, 0.47)], 0.04, 'Dark', seg=8, sub=1))
    add(panel([(s * 0.712, 0.71, 0.93), (s * 0.70, 0.82, 0.93), (s * 0.69, 0.79, 1.115), (s * 0.712, 0.68, 1.12)], (s, 0, 0), 'Accent', r=0.01, off=0.014, n=1))
    ext([box((0.05, 0.09, 0.07), (s * 0.625, 1.50, 1.055), 'Dark', r=0.012),
         tube([(s * 0.72, 0.52, 1.16), (s * 0.86, 0.50, 1.18)], 0.022, 'Dark', seg=6),
         box((0.21, 0.10, 0.17), (s * 0.93, 0.50, 1.25), 'Dark', r=0.03, seg=2), box((0.17, 0.01, 0.13), (s * 0.93, 0.447, 1.25), 'Glass', r=0)])
    # faros redondos, luz diurna en el guardabarros, antiniebla y gancho
    ext([cyl(0.118, 0.05, (s * 0.455, 1.725, 0.89), 'Dark', 'Y', seg=16), cyl(0.094, 0.05, (s * 0.455, 1.742, 0.89), 'HeadLight', 'Y', seg=16, r=0.016),
         box((0.21, 0.03, 0.055), (s * 0.80, YF + 0.565, 0.79), 'HeadLight', r=0.012), box((0.045, 0.05, 0.055), (s * 0.92, YF + 0.55, 0.79), 'Indicator', r=0.012),
         box((0.27, 0.10, 0.13), (s * 0.60, 1.90, 0.60), 'Trim', r=0.03), cyl(0.045, 0.03, (s * 0.60, 1.955, 0.60), 'HeadLight', 'Y', seg=10),
         tube([(s * 0.34, 1.90, 0.68), (s * 0.34, 1.98, 0.70), (s * 0.34, 1.98, 0.62)], 0.016, 'TowHook', seg=6)])
    # luces traseras cuadradas
    ext([box((0.17, 0.10, 0.25), (s * 0.70, -1.895, 0.98), 'Dark', r=0.02), box((0.13, 0.05, 0.13), (s * 0.70, -1.935, 1.02), 'TailLight', r=0.012),
         box((0.13, 0.05, 0.055), (s * 0.70, -1.935, 0.905), 'Indicator', r=0.01)])
both(side)

# parrilla lima con siete ranuras
add(panel([(-0.61, 1.70, 0.68), (0.61, 1.70, 0.68), (0.61, 1.70, 1.07), (-0.61, 1.70, 1.07)], (0, 1, 0), 'Accent', r=0.11, off=0.025, n=4))
add(panel([(-0.545, 1.70, 0.735), (0.545, 1.70, 0.735), (0.545, 1.70, 1.02), (-0.545, 1.70, 1.02)], (0, 1, 0), 'Dark', r=0.09, off=0.032, n=4))
for k in range(8):
    add(box((0.022, 0.03, 0.27), ((k - 3.5) * 0.082, 1.738, 0.877), 'Trim', r=0))
# paragolpes
add(prism([(1.70, 0.50), (1.70, 0.68), (1.86, 0.69), (1.92, 0.65), (1.92, 0.53), (1.84, 0.47)], -0.52, 0.52, 'Dark', r=0.025, seg=1))
both(lambda s: add(hexa([(s * 0.50, 1.70, 0.52), (s * 0.50, 1.90, 0.52), (s * 0.90, 1.78, 0.54), (s * 0.90, 1.64, 0.54)],
                        [(s * 0.50, 1.70, 0.68), (s * 0.50, 1.90, 0.68), (s * 0.90, 1.78, 0.67), (s * 0.90, 1.64, 0.67)], 'Dark', r=0.025)))
add(box((0.42, 0.03, 0.11), (0, 1.925, 0.60), 'Trim', r=0.012))
add(box((1.62, 0.17, 0.17), (0, -1.93, 0.58), 'Dark', r=0.03, seg=2))
add(box((0.36, 0.02, 0.12), (-0.50, -2.025, 0.60), 'Plate', r=0.006))
add(box((0.012, 0.02, 0.5), (0.52, -1.885, 0.86), 'Dark', r=0))
for z in (0.76, 1.04):
    add(box((0.16, 0.04, 0.055), (0.60, -1.89, z), 'Trim', r=0.01))
join(B, 'Body')

# rueda de auxilio en el portón, girada para mirar hacia atrás
sp = car_wheel('Spare', 1, 0, R * 0.94, 0.25, ring_mat='Accent', spoke_mat='Trim', knobs=12, seg=18)
sp.data.transform(Matrix.Translation((0.02, -2.04, 1.02)) @ Euler((0, 0, -math.pi / 2)).to_matrix().to_4x4())
sp.location = (0, 0, 0)

# portaequipaje con bolsos
L = []
for y in (0.05, -1.35):
    L.append(tube([(-0.60, y, 1.83), (-0.60, y, 1.91), (0.60, y, 1.91), (0.60, y, 1.83)], 0.02, 'Dark', sub=1))
for x in (-0.55, -0.18, 0.18, 0.55):
    L.append(cyl(0.014, 1.55, (x, -0.65, 1.93), 'Dark', 'Y', seg=6))
L.append(box((0.95, 0.80, 0.26), (0, -0.85, 2.07), 'Canvas', r=0.09, seg=3))
for y in (-0.65, -1.05):
    L.append(box((0.975, 0.045, 0.275), (0, y, 2.07), 'Strap', r=0.085, seg=1))
L.append(cyl(0.10, 0.95, (0, -0.28, 2.04), 'Tent', seg=16, r=0.025))
join(L, 'Luggage')

four_wheels(WX, YF, YR, R, 0.27, ring_mat='Accent', spoke_mat='Trim', knobs=12, seg=18)
finish('auto', 8000, (4.0, 4.35))
