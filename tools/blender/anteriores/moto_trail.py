"""Moto de viaje tipo trail, con piloto y equipaje."""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *

start(
    Jacket=(0x6B7A3F, 0, 0.9, {}), JacketDark=(0x4C5830, 0, 0.9, {}), Pants=(0x39445A, 0, 0.9, {}),
    Backpack=(0xE8791C, 0, 0.8, {}), BackpackDark=(0xB9540F, 0, 0.85, {}), SleepingRoll=(0x3E7F62, 0, 0.9, {}),
    Seat=(0x2E2723, 0, 0.8, {}), Engine=(0x5A5F66, 0.5, 0.5, {}), Boot=(0x3B2A20, 0, 0.8, {}),
)
YF, RF, YR, RR = 0.74, 0.36, -0.72, 0.345


def wheel(name, y, r, w, disc):
    P = [lathe([(w * 0.5 * math.cos(a) * 0.95, r - w * 0.5 + w * 0.5 * math.sin(a)) for a in [math.radians(-30 + 240 * k / 5) for k in range(6)]], 'Tire', seg=24, closed=True)]
    for k in range(13):  # tacos
        a = 2 * math.pi * (k + 0.5) / 13
        for s in (-1, 1):
            b = a + s * 0.07
            P.append(box((w * 0.3, 0.05, 0.03), (s * w * 0.2, -math.sin(b) * (r - 0.018), math.cos(b) * (r - 0.018)), 'Tire', r=0, rot=(b, 0, 0)))
    ri = r - w * 0.82
    P.append(lathe([(-w * 0.32, ri), (-w * 0.32, ri + 0.03), (w * 0.32, ri + 0.03), (w * 0.32, ri)], 'Rim', seg=24, closed=True))
    P.append(cyl(0.04, w * 1.05, (0, 0, 0), 'Dark', seg=8, r=0.008))
    for k in range(10):
        a = 2 * math.pi * k / 10
        s = 1 if k % 2 else -1
        P.append(tube([(s * w * 0.4, -math.sin(a) * 0.03, math.cos(a) * 0.03), (0, -math.sin(a + 0.12) * ri, math.cos(a + 0.12) * ri)], 0.005, 'Rim', seg=3, sub=1))
    P.append(cyl(disc, 0.008, (-w * 0.52, 0, 0), 'Engine', seg=12))
    return join(P, name, (0, y, r))


wheel('Wheel_F', YF, RF, 0.12, 0.135)
wheel('Wheel_R', YR, RR, 0.155, 0.11)

B = []
add = B.append
ext = B.extend

# ---------- moto ----------
# horquilla y eje delantero
def fork(s):
    ext([tube([(s * 0.1, YF, RF), (s * 0.1, 0.60, 0.68)], 0.033, 'Dark', seg=10),
         tube([(s * 0.1, 0.61, 0.66), (s * 0.1, 0.45, 1.03)], 0.024, 'Rim', seg=10),
         tube([(s * 0.1, YF - 0.02, RF - 0.05), (s * 0.1, YF, RF + 0.03)], 0.036, 'Dark', seg=8, round_caps=True)])
both(fork)
add(cyl(0.016, 0.26, (0, YF, RF), 'Rim', seg=8))
for y, z in ((0.575, 0.75), (0.46, 1.0)):
    add(box((0.27, 0.07, 0.035), (0, y, z), 'Dark', r=0.012, rot=(-0.4, 0, 0)))


def arc_fender(y, z, r, a0, a1, hw, material, n=6, t=0.012):
    rings = []
    for k in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * k / n)
        w = hw * (0.72 + 0.28 * math.sin(math.pi * k / n))
        f = lambda x, q: (x, y + math.cos(a) * q, z + math.sin(a) * q)
        rings.append([f(-w, r - 0.03), f(-w * 0.75, r), f(0, r + 0.012), f(w * 0.75, r), f(w, r - 0.03), f(w * 0.7, r - t), f(0, r + 0.012 - t), f(-w * 0.7, r - t)])
    return loft(rings, material)
add(arc_fender(YF, RF, RF + 0.035, 38, 150, 0.085, 'Dark'))
# pico alto, bien de moto trail
add(loft([rrect(y, w, z, z + h, 0.012, 2) for y, w, z, h in ((0.44, 0.10, 0.90, 0.09), (0.62, 0.105, 0.87, 0.075), (0.80, 0.08, 0.845, 0.05), (0.96, 0.045, 0.825, 0.025))], 'Paint'))

# carenado frontal, ópticas y parabrisas
add(loft([rrect(y, w, zb, zt, 0.05, 3, wt) for y, w, zb, zt, wt in ((0.36, 0.15, 0.93, 1.13, 0.13), (0.50, 0.17, 0.92, 1.16, 0.13), (0.62, 0.15, 0.94, 1.12, 0.11), (0.68, 0.12, 0.96, 1.08, 0.10))], 'Paint'))
add(box((0.23, 0.03, 0.10), (0, 0.683, 1.02), 'Dark', r=0.014))
both(lambda s: add(cyl(0.043, 0.03, (s * 0.055, 0.695, 1.02), 'HeadLight', 'Y', seg=14, r=0.008)))
add(loft([[(x * w, y - 0.10 * abs(x) ** 2 + d, z) for x, d in ((-1, 0), (-0.5, 0), (0, 0), (0.5, 0), (1, 0), (1, -0.012), (0.5, -0.012), (0, -0.012), (-0.5, -0.012), (-1, -0.012))]
          for w, y, z in ((0.14, 0.60, 1.12), (0.155, 0.545, 1.24), (0.14, 0.49, 1.36), (0.09, 0.46, 1.42))], 'Glass'))

# tanque, tomas laterales, asiento
add(loft([rrect(y, w, zb, zt, 0.075, 4, wt) for y, w, zb, zt, wt in ((0.38, 0.10, 0.82, 1.00, 0.08), (0.30, 0.155, 0.76, 1.08, 0.12), (0.16, 0.18, 0.74, 1.10, 0.14), (0.02, 0.165, 0.76, 1.05, 0.12), (-0.08, 0.12, 0.79, 0.96, 0.09))], 'Paint'))
add(cyl(0.035, 0.02, (0, 0.17, 1.105), 'Rim', 'Z', seg=14, r=0.005))
def shroud(s):
    x = lambda v: s * v
    ext([hexa([(x(0.15), 0.12, 0.70), (x(0.15), 0.44, 0.62), (x(0.205), 0.42, 0.63), (x(0.20), 0.12, 0.71)],
              [(x(0.12), 0.05, 0.93), (x(0.12), 0.50, 0.95), (x(0.185), 0.46, 0.94), (x(0.19), 0.05, 0.92)], 'Paint', r=0.018),
         box((0.012, 0.16, 0.035), (x(0.205), 0.29, 0.80), 'White', r=0.005, seg=1, rot=(0.35, 0, 0))])
both(shroud)
add(box((0.24, 0.035, 0.26), (0, 0.40, 0.71), 'Dark', r=0.012, rot=(-0.2, 0, 0)))  # radiador
add(loft([rrect(y, w, zb, zt, 0.035, 3) for y, w, zb, zt in ((0.0, 0.09, 0.84, 0.93), (-0.12, 0.13, 0.82, 0.905), (-0.30, 0.165, 0.82, 0.90), (-0.42, 0.155, 0.83, 0.935), (-0.66, 0.13, 0.86, 0.955), (-0.74, 0.10, 0.88, 0.94))], 'Seat'))
both(lambda s: add(hexa([(s * 0.08, -0.10, 0.70), (s * 0.08, -0.62, 0.80), (s * 0.14, -0.62, 0.80), (s * 0.155, -0.10, 0.70)],
                        [(s * 0.08, -0.05, 0.85), (s * 0.08, -0.74, 0.90), (s * 0.12, -0.74, 0.90), (s * 0.15, -0.05, 0.85)], 'Paint', r=0.015)))

# motor, chasis, basculante
add(box((0.27, 0.40, 0.24), (0, 0.06, 0.46), 'Engine', r=0.05, seg=2))
for k in range(5):
    add(box((0.24, 0.20, 0.022), (0, 0.17 + k * 0.012, 0.59 + k * 0.037), 'Engine', r=0, rot=(-0.3, 0, 0)))
add(box((0.19, 0.15, 0.2), (0, 0.19, 0.67), 'Dark', r=0.02, rot=(-0.3, 0, 0)))
both(lambda s: ext([cyl(0.10, 0.035, (s * 0.145, -0.02, 0.46), 'Rim', seg=16, r=0.012), cyl(0.065, 0.03, (s * 0.145, 0.15, 0.45), 'Dark', seg=12)]))
add(prism([(0.42, 0.60), (0.36, 0.36), (0.26, 0.28), (-0.16, 0.28), (-0.16, 0.31), (0.24, 0.32), (0.32, 0.39), (0.38, 0.60)], -0.13, 0.13, 'Rim', r=0.01, seg=1))
def frame(s):
    ext([tube([(s * 0.05, 0.42, 0.92), (s * 0.13, 0.20, 0.78), (s * 0.13, -0.12, 0.66), (s * 0.12, -0.18, 0.42)], 0.02, 'Dark', seg=6),
         tube([(s * 0.05, 0.43, 0.85), (s * 0.12, 0.34, 0.55), (s * 0.12, 0.25, 0.34), (s * 0.12, -0.16, 0.34)], 0.016, 'Dark', seg=6),
         tube([(s * 0.12, -0.10, 0.68), (s * 0.115, -0.45, 0.80), (s * 0.10, -0.85, 0.885)], 0.014, 'Dark', seg=8),
         hexa([(s * 0.095, -0.12, 0.40), (s * 0.095, YR - 0.05, RR - 0.03), (s * 0.13, YR - 0.05, RR - 0.03), (s * 0.13, -0.12, 0.40)],
              [(s * 0.095, -0.12, 0.49), (s * 0.095, YR - 0.05, RR + 0.03), (s * 0.13, YR - 0.05, RR + 0.03), (s * 0.13, -0.12, 0.49)], 'Rim', r=0.01),
         cyl(0.013, 0.12, (s * 0.20, -0.06, 0.375), 'Dark', seg=8)])
both(frame)
add(tube([(0, -0.24, 0.74), (0, -0.36, 0.48)], 0.036, 'Indicator', seg=10, sub=1))
add(cyl(0.02, 0.28, (0, YR, RR), 'Rim', seg=8))
# cadena
for z in (RR + 0.055, RR - 0.055):
    add(tube([(-0.115, YR, z), (-0.115, -0.14, 0.45 + (z - RR) * 0.5)], 0.011, 'Dark', seg=4))
# escape
add(tube([(0.07, 0.32, 0.62), (0.10, 0.40, 0.50), (0.13, 0.30, 0.37), (0.165, 0.0, 0.36), (0.17, -0.28, 0.46)], 0.024, 'Rim', seg=10))
add(tube([(0.17, -0.27, 0.455), (0.18, -0.36, 0.50), (0.19, -0.80, 0.66)], [0.028, 0.05, 0.052], 'Engine', seg=12, sub=1))
add(tube([(0.19, -0.79, 0.656), (0.1915, -0.84, 0.675)], 0.032, 'Dark', seg=12))

# cola: parrilla, guardabarros, luz, chapa
add(arc_fender(YR, RR, RR + 0.07, 62, 150, 0.09, 'Dark'))
both(lambda s: add(tube([(s * 0.14, -0.50, 0.935), (s * 0.14, -0.86, 0.955), (0, -0.95, 0.957)], 0.012, 'Dark', seg=6)))
add(box((0.30, 0.40, 0.018), (0, -0.74, 0.955), 'Dark', r=0.006, seg=1))
add(box((0.18, 0.05, 0.06), (0, -0.965, 0.885), 'Dark', r=0.015))
add(box((0.15, 0.025, 0.04), (0, -0.99, 0.887), 'TailLight', r=0.01))
add(box((0.17, 0.012, 0.12), (0, -1.0, 0.765), 'Plate', r=0.008, seg=1, rot=(-0.2, 0, 0)))
add(box((0.05, 0.03, 0.17), (0, -0.965, 0.80), 'Dark', r=0.01, rot=(-0.2, 0, 0)))
both(lambda s: ext([tube([(s * 0.06, -0.965, 0.86), (s * 0.13, -0.975, 0.86)], 0.007, 'Dark', seg=6), ball((0.03, 0.02, 0.018), (s * 0.145, -0.978, 0.86), 'Indicator', seg=6, rings=4),
                    ball((0.03, 0.02, 0.018), (s * 0.19, 0.60, 0.98), 'Indicator', seg=6, rings=4), tube([(s * 0.12, 0.58, 0.98), (s * 0.17, 0.60, 0.98)], 0.007, 'Dark', seg=6)]))

# manubrio, cubremanos, espejos
add(tube([(-0.40, 0.27, 1.13), (-0.24, 0.35, 1.145), (-0.08, 0.41, 1.10), (0.08, 0.41, 1.10), (0.24, 0.35, 1.145), (0.40, 0.27, 1.13)], 0.013, 'Dark', seg=8))
add(box((0.13, 0.03, 0.08), (0, 0.44, 1.17), 'Dark', r=0.012, rot=(0.5, 0, 0)))
def bar(s):
    ext([box((0.20, 0.03, 0.12), (s * 0.34, 0.375, 1.15), 'Paint', r=0.014, rot=(-0.25, 0, -s * 0.3)),
         tube([(s * 0.22, 0.36, 1.14), (s * 0.27, 0.40, 1.25), (s * 0.31, 0.39, 1.31)], 0.007, 'Dark', seg=6),
         box((0.12, 0.03, 0.085), (s * 0.33, 0.385, 1.335), 'Dark', r=0.014),
         panel([(s * 0.33 + x, 0.37, 1.335 + z) for x, z in ((-0.05, -0.033), (0.05, -0.033), (0.05, 0.033), (-0.05, 0.033))], (0, -1, 0), 'Rim', r=0.02, off=0.003, depth=0.002, n=2)])
both(bar)

# ---------- equipaje de la moto ----------
def pannier(s):
    x = s * 0.285
    ext([box((0.17, 0.40, 0.29), (x, -0.62, 0.70), 'Canvas', r=0.045, seg=2),
         box((0.19, 0.42, 0.09), (x, -0.62, 0.845), 'Strap', r=0.03, seg=1),
         box((0.05, 0.24, 0.16), (x + s * 0.09, -0.62, 0.67), 'Canvas', r=0.02)])
    for y in (-0.51, -0.73):
        ext([box((0.012, 0.03, 0.22), (x + s * 0.12, y, 0.75), 'Strap', r=0), box((0.014, 0.04, 0.03), (x + s * 0.128, y, 0.71), 'Rim', r=0)])
    add(tube([(s * 0.12, -0.45, 0.86), (s * 0.2, -0.45, 0.84)], 0.012, 'Dark', seg=6))
both(pannier)
# bolso trasero, cruzado sobre la parrilla
add(cyl(0.12, 0.56, (0, -0.80, 1.075), 'Canvas', seg=18, r=0.035))
for x in (-0.14, 0.14):
    add(cyl(0.127, 0.028, (x, -0.80, 1.075), 'Strap', seg=18))
add(tube([(-0.09, -0.80, 1.19), (0, -0.80, 1.225), (0.09, -0.80, 1.19)], 0.011, 'Strap', seg=6))

# ---------- piloto ----------
def ell(c, a, b, tilt=0.0, n=14, p=0.85):
    """Sección elíptica del torso, inclinada con la espalda."""
    out = []
    for k in range(n):
        t = 2 * math.pi * k / n
        cx, cy = math.cos(t), math.sin(t)
        q = math.copysign(abs(cy) ** p, cy) * b
        out.append((math.copysign(abs(cx) ** p, cx) * a, c[0] + q * math.cos(tilt), c[1] + q * math.sin(tilt)))
    return out

add(loft([ell((-0.27, 0.90), 0.13, 0.12), ell((-0.27, 0.94), 0.175, 0.15), ell((-0.25, 1.02), 0.17, 0.135)], 'Pants'))
T = -0.2
add(loft([ell((-0.255, 0.985), 0.165, 0.12, T), ell((-0.255, 1.00), 0.185, 0.14, T), ell((-0.235, 1.12), 0.172, 0.125, T), ell((-0.20, 1.28), 0.195, 0.135, T), ell((-0.165, 1.41), 0.205, 0.13, T),
          ell((-0.145, 1.49), 0.165, 0.105, T), ell((-0.13, 1.54), 0.09, 0.075, T)], 'Jacket'))
add(loft([ell((-0.253, 1.02), 0.187, 0.142, T), ell((-0.248, 1.055), 0.183, 0.138, T)], 'JacketDark'))  # cinturón
add(tube([(0, -0.125, 1.51), (0, -0.105, 1.60)], [0.082, 0.07], 'JacketDark', seg=12, sub=1))  # cuello
add(box((0.012, 0.012, 0.40), (0, -0.075, 1.27), 'JacketDark', r=0.003, seg=1, rot=(T, 0, 0)))  # cierre
both(lambda s: add(box((0.09, 0.02, 0.08), (s * 0.09, -0.052, 1.35), 'JacketDark', r=0.01, rot=(T, 0, 0))))

def limbs(s):
    # brazos
    ext([tube([(s * 0.165, -0.15, 1.45), (s * 0.25, -0.11, 1.39), (s * 0.335, -0.01, 1.245), (s * 0.35, 0.10, 1.19), (s * 0.335, 0.24, 1.155)], [0.075, 0.074, 0.06, 0.055, 0.043], 'Jacket', seg=10, round_caps=True),
         tube([(s * 0.336, 0.225, 1.16), (s * 0.335, 0.26, 1.15)], 0.05, 'JacketDark', seg=10),
         ball((0.048, 0.06, 0.042), (s * 0.33, 0.30, 1.145), 'Dark', seg=10, rings=6),
         tube([(s * 0.30, 0.31, 1.15), (s * 0.265, 0.285, 1.125)], 0.016, 'Dark', seg=6, round_caps=True)])
    # piernas y botas
    ext([tube([(s * 0.10, -0.26, 0.955), (s * 0.18, -0.08, 0.955), (s * 0.235, 0.125, 0.90), (s * 0.232, 0.13, 0.81), (s * 0.215, 0.04, 0.64), (s * 0.205, -0.02, 0.52)], [0.10, 0.098, 0.078, 0.072, 0.064, 0.055], 'Pants', seg=10, round_caps=True),
         tube([(s * 0.206, 0.0, 0.60), (s * 0.205, -0.035, 0.50), (s * 0.205, -0.06, 0.425)], [0.07, 0.062, 0.055], 'Boot', seg=12, sub=2),
         tube([(s * 0.205, -0.10, 0.425), (s * 0.207, 0.0, 0.43), (s * 0.212, 0.10, 0.415)], [0.045, 0.052, 0.042], 'Boot', seg=10, round_caps=True),
         box((0.10, 0.28, 0.025), (s * 0.208, -0.002, 0.392), 'Dark', r=0.008)])
both(limbs)

# casco con visor y visera
H = (0, -0.075, 1.72)
add(ball((0.128, 0.155, 0.142), H, 'White', seg=16, rings=10))
add(loft([ell((-0.055, 1.585), 0.085, 0.10, 0.1, 16, 1), ell((-0.045, 1.60), 0.10, 0.128, 0.1, 16, 1), ell((-0.045, 1.65), 0.115, 0.145, 0.05, 16, 1), ell((-0.055, 1.69), 0.118, 0.13, 0, 16, 1)], 'White'))
# visor: parche de esfera sobre el frente
rings = []
for k in range(5):
    e = math.radians(-13 + 41 * k / 4)
    pt = lambda a, q: (H[0] + math.sin(a) * math.cos(e) * 0.128 * q, H[1] + math.cos(a) * math.cos(e) * 0.155 * q, H[2] + math.sin(e) * 0.142 * q)
    A = [math.radians(-78 + 156 * j / 10) for j in range(11)]
    rings.append([pt(a, 1.07) for a in A] + [pt(a, 0.93) for a in reversed(A)])
add(loft(rings, 'Glass'))
add(loft([[(x * w, y - 0.045 * x * x, z - 0.022 * x * x + d) for x, d in ((-1, 0), (-0.5, 0), (0, 0), (0.5, 0), (1, 0), (1, -0.012), (0, -0.012), (-1, -0.012))]
          for w, y, z in ((0.10, 0.03, 1.822), (0.105, 0.09, 1.832), (0.085, 0.17, 1.822))], 'White'))
both(lambda s: add(cyl(0.024, 0.016, (s * 0.128, -0.06, 1.735), 'Dark', seg=10)))

# mochila grande, bolsa de dormir y tiras
R = (-0.13, 0, 0)
add(box((0.36, 0.23, 0.50), (0, -0.415, 1.30), 'Backpack', r=0.08, seg=3, rot=R))
add(box((0.37, 0.26, 0.11), (0, -0.395, 1.545), 'BackpackDark', r=0.05, rot=R))
add(box((0.27, 0.09, 0.24), (0, -0.545, 1.225), 'BackpackDark', r=0.035, seg=2, rot=R))
add(box((0.20, 0.012, 0.014), (0, -0.595, 1.28), 'Strap', r=0.004, seg=1, rot=R))
both(lambda s: ext([box((0.08, 0.15, 0.22), (s * 0.20, -0.425, 1.18), 'BackpackDark', r=0.03, seg=1, rot=R),
                    box((0.026, 0.012, 0.36), (s * 0.105, -0.532, 1.40), 'Strap', r=0.004, seg=1, rot=R),
                    tube([(s * 0.12, -0.36, 1.52), (s * 0.125, -0.24, 1.55), (s * 0.125, -0.10, 1.49), (s * 0.13, -0.045, 1.38), (s * 0.15, -0.075, 1.22), (s * 0.17, -0.20, 1.13), (s * 0.16, -0.36, 1.12)], 0.024, 'BackpackDark', seg=6, sub=1, flat=0.45)]))
add(cyl(0.032, 0.15, (0.245, -0.430, 1.29), 'Rim', 'Z', seg=12, r=0.01))
add(cyl(0.088, 0.46, (0, -0.385, 1.675), 'SleepingRoll', seg=20, r=0.022))
both(lambda s: ext([cyl(0.05, 0.012, (s * 0.232, -0.385, 1.675), 'BackpackDark', seg=16),
                    cyl(0.094, 0.024, (s * 0.12, -0.385, 1.675), 'Strap', seg=20)]))

join(B, 'Body')
finish('moto_trail', 12000, (2.0, 2.25))
