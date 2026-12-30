"""Hatchback compacto con portaequipaje. "Luggage" es un objeto aparte: el tráfico lo oculta."""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *

start(Tent=(0x3E7F62, 0, 0.9, {}))
R, WX, YF, YR = 0.325, 0.765, 1.29, -1.27

# carrocería baja
SEC = ((2.09, 0.60, 0.36, 0.62, 0.10), (2.03, 0.73, 0.27, 0.71, 0.12), (1.86, 0.815, 0.22, 0.79, 0.13), (1.45, 0.86, 0.20, 0.87, 0.12), (0.95, 0.875, 0.20, 0.95, 0.10),
       (0.0, 0.88, 0.20, 0.965, 0.09), (-1.0, 0.88, 0.20, 0.975, 0.09), (-1.6, 0.865, 0.21, 0.97, 0.10), (-1.92, 0.82, 0.25, 0.95, 0.12), (-2.06, 0.74, 0.31, 0.90, 0.12), (-2.10, 0.64, 0.38, 0.82, 0.10))
body = loft([rrect(y, w, zb, zt, r, 4) for y, w, zb, zt, r in SEC], 'Paint')
cut(body, [cyl(0.395, 0.6, (s * 0.90, y, R + 0.01), 'Dark', seg=28) for s in (-1, 1) for y in (YF, YR)])
B = [body]
add, ext = B.append, B.extend


def arch(s, y):
    a = [math.radians(-8 + 196 * k / 12) for k in range(13)]
    add(tube([(s * (0.862 if abs(math.cos(t)) < 0.8 else 0.855), y + math.cos(t) * 0.40, R + 0.01 + math.sin(t) * 0.40) for t in a], 0.022, 'Dark', seg=6, sub=1))
both(lambda s: [arch(s, YF), arch(s, YR)])

# habitáculo: sólido pintado con vidrios apoyados en cada cara
bw, tw, zb, zt = 0.80, 0.62, 0.92, 1.475
b = [(-bw, 0.98, zb), (bw, 0.98, zb), (bw, -1.98, zb), (-bw, -1.98, zb)]
t = [(-tw, 0.12, zt), (tw, 0.12, zt), (tw, -1.52, zt), (-tw, -1.52, zt)]
add(hexa(b, t, 'Paint', r=0.075, seg=3))
add(panel(on_quad((b[0], b[1], t[1], t[0]), 0.07, 0.93, 0.10, 0.90), (0, 1, 1), 'Glass', r=0.07))
add(panel(on_quad((b[3], b[2], t[2], t[3]), 0.10, 0.90, 0.20, 0.86), (0, -1, 1), 'Glass', r=0.07))
def side(s):
    q = [(s * bw, 0.98, zb), (s * bw, -1.98, zb), (s * tw, -1.52, zt), (s * tw, 0.12, zt)]
    o = (s, 0, 0.3)
    f = lambda u, v: on_quad(q, u, u, v, v)[0]
    add(panel([f(0.10, 0.13), f(0.46, 0.13), f(0.455, 0.86), f(0.085, 0.86)], o, 'Glass', r=0.05))
    add(panel([f(0.49, 0.13), f(0.76, 0.13), f(0.765, 0.86), f(0.49, 0.86)], o, 'Glass', r=0.05))
    add(panel([f(0.79, 0.16), f(0.91, 0.20), f(0.885, 0.80), f(0.80, 0.84)], o, 'Glass', r=0.04))
    # juntas de puertas, manijas, zócalo, espejo
    for y, z0 in ((0.62, 0.33), (-0.40, 0.33)):
        add(box((0.012, 0.012, 0.56), (s * 0.877, y, z0 + 0.28), 'Dark', r=0))
    for y in (-0.22, -1.02):
        add(box((0.03, 0.17, 0.03), (s * 0.885, y, 0.80), 'Rim', r=0.01))
    add(box((0.05, 1.72, 0.10), (s * 0.868, 0.01, 0.26), 'Dark', r=0.02))
    ext([box((0.17, 0.11, 0.12), (s * 0.93, 0.70, 1.03), 'Paint', r=0.035), box((0.13, 0.012, 0.085), (s * 0.935, 0.644, 1.03), 'Glass', r=0),
         box((0.10, 0.05, 0.04), (s * 0.81, 0.71, 1.0), 'Dark', r=0)])
    # ópticas: siguen la curva de la trompa y de la cola
    add(hexa([(s * 0.38, 2.15, 0.50), (s * 0.72, 2.115, 0.51), (s * 0.70, 1.90, 0.51), (s * 0.38, 1.95, 0.50)],
             [(s * 0.40, 2.145, 0.665), (s * 0.74, 2.09, 0.685), (s * 0.73, 1.88, 0.685), (s * 0.40, 1.93, 0.665)], 'HeadLight', r=0.03))
    add(hexa([(s * 0.735, 2.03, 0.585), (s * 0.80, 1.93, 0.585), (s * 0.76, 1.85, 0.585), (s * 0.70, 1.90, 0.585)],
             [(s * 0.745, 1.985, 0.70), (s * 0.812, 1.89, 0.71), (s * 0.77, 1.84, 0.71), (s * 0.71, 1.88, 0.70)], 'Indicator', r=0.01))
    add(hexa([(s * 0.55, -2.135, 0.56), (s * 0.77, -2.085, 0.56), (s * 0.835, -1.93, 0.56), (s * 0.55, -1.95, 0.56)],
             [(s * 0.55, -2.115, 0.82), (s * 0.77, -2.07, 0.83), (s * 0.835, -1.91, 0.83), (s * 0.55, -1.94, 0.82)], 'TailLight', r=0.03))
    add(cyl(0.045, 0.04, (s * 0.52, 2.15, 0.37), 'HeadLight', 'Y', seg=12, r=0.008))
both(side)

# frente y cola: paragolpes, parrilla, patentes
for sy in (1, -1):
    add(loft([[(x, y + d, z) for d, z in ((-0.10 * sy, 0.27), (0.02 * sy, 0.27), (0.045 * sy, 0.31), (0.045 * sy, 0.43), (0.02 * sy, 0.47), (-0.10 * sy, 0.47))]
              for x, y in ((-0.86, 1.80 * sy), (-0.80, 2.01 * sy), (-0.64, 2.10 * sy), (0, 2.115 * sy), (0.64, 2.10 * sy), (0.80, 2.01 * sy), (0.86, 1.80 * sy))], 'Dark'))
add(box((0.80, 0.05, 0.085), (0, 2.075, 0.60), 'Dark', r=0.02))
add(cyl(0.045, 0.03, (0, 2.10, 0.60), 'Rim', 'Y', seg=14, r=0.008))
add(box((0.40, 0.02, 0.12), (0, 2.16, 0.385), 'Plate', r=0.008))
add(box((0.40, 0.02, 0.12), (0, -2.105, 0.70), 'Plate', r=0.008))
add(box((0.24, 0.03, 0.03), (0, -2.10, 0.80), 'Rim', r=0.01))
add(tube([(-0.35, 0.99, 0.965), (0.12, 0.90, 1.00)], 0.009, 'Dark', seg=5))
add(tube([(0.20, 0.99, 0.965), (0.60, 0.90, 1.00)], 0.009, 'Dark', seg=5))
add(cyl(0.028, 0.14, (0.48, -2.08, 0.255), 'Rim', 'Y', seg=10))
add(hexa([(-0.58, -1.40, 1.44), (0.58, -1.40, 1.44), (0.56, -1.72, 1.415), (-0.56, -1.72, 1.415)], [(-0.58, -1.38, 1.485), (0.58, -1.38, 1.485), (0.56, -1.70, 1.45), (-0.56, -1.70, 1.45)], 'Paint', r=0.018))  # alerón
join(B, 'Body')

# portaequipaje con bolso
L = []
for y in (-0.10, -1.12):
    L.append(tube([(-0.57, y, 1.46), (-0.57, y, 1.55), (0.57, y, 1.55), (0.57, y, 1.46)], 0.02, 'Dark', seg=6, sub=1))
for x in (-0.50, -0.17, 0.17, 0.50):
    L.append(cyl(0.014, 1.30, (x, -0.61, 1.572), 'Dark', 'Y', seg=6))
L.append(box((0.92, 0.92, 0.26), (0, -0.66, 1.71), 'Canvas', r=0.09, seg=3))
for y in (-0.42, -0.90):
    L.append(box((0.945, 0.045, 0.275), (0, y, 1.71), 'Strap', r=0.085, seg=3))
L.append(cyl(0.085, 0.86, (0, -0.09, 1.665), 'Tent', seg=16, r=0.025))
join(L, 'Luggage')

four_wheels(WX, YF, YR, R, 0.21)
finish('hatchback', 8000, (4.0, 4.35), scale=0.97)
