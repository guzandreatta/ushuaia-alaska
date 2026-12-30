"""Moto crucero de viaje con parabrisas y alforjas (referencia: assets/vehicles_ref/moto), con piloto. Sin marcas."""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

start(
    Jacket=(0x6B7A3F, 0, 0.9, {}), JacketDark=(0x4C5830, 0, 0.9, {}), Pants=(0x39445A, 0, 0.9, {}),
    Backpack=(0xE8791C, 0, 0.8, {}), BackpackDark=(0xB9540F, 0, 0.85, {}), SleepingRoll=(0x3E7F62, 0, 0.9, {}),
    Seat=(0x221F1E, 0, 0.6, {}), Engine=(0x33363B, 0.4, 0.5, {}), Boot=(0x3B2A20, 0, 0.8, {}), Leather=(0x1F1E20, 0, 0.55, {}), Windshield=(0xCFE3EA, 0, 0.08, {'alpha': 0.32}),
)
MATS['Paint'] = (0x7A1A22, 0.15, 0.35, {'coat': 1.0})  # color de las vistas previas; el juego lo tiñe
MATS['Rim'] = (0xD2D6DA, 0.75, 0.22, {})  # cromo
YF, YR, R = 0.815, -0.80, 0.325


def wheel(name, y, w):
    P = [lathe([(w * 0.5 * math.cos(a), R - w * 0.5 + w * 0.5 * math.sin(a)) for a in [math.radians(-30 + 240 * k / 5) for k in range(6)]], 'Tire', seg=22, closed=True)]
    ri = R - w * 0.80
    P.append(lathe([(-w * 0.36, ri), (-w * 0.36, ri + 0.035), (w * 0.36, ri + 0.035), (w * 0.36, ri)], 'Rim', seg=22, closed=True))
    P.append(cyl(0.05, w * 0.95, (0, 0, 0), 'Rim', seg=9, r=0.012))
    for k in range(16):
        a = 2 * math.pi * k / 16
        s = 1 if k % 2 else -1
        P.append(tube([(s * w * 0.36, -math.sin(a) * 0.04, math.cos(a) * 0.04), (0, -math.sin(a + 0.25) * ri, math.cos(a + 0.25) * ri)], 0.0045, 'Rim', seg=3, sub=1))
    P.append(cyl(0.12, 0.008, (-w * 0.50, 0, 0), 'Engine', seg=12))
    return join(P, name, (0, y, R))


wheel('Wheel_F', YF, 0.135)
wheel('Wheel_R', YR, 0.155)
B = []
add, ext = B.append, B.extend


# guardabarros envolventes: el delantero baja por detrás de la rueda
def skirt(y, a0, a1, r, hw, drop, n=10):
    """Guardabarros con faldón lateral: sección en U a lo largo del arco."""
    rings = []
    for k in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * k / n)
        d = drop * (0.55 + 0.45 * math.sin(math.pi * min(1, k / n * 1.15)))
        f = lambda x, q: (x, y + math.cos(a) * q, R + math.sin(a) * q)
        o = [(-hw, r - d), (-hw, r - 0.035), (-hw * 0.72, r), (0, r + 0.012), (hw * 0.72, r), (hw, r - 0.035), (hw, r - d)]
        i = [(x * 0.90, q - (0.008 if abs(x) < hw else 0)) for x, q in reversed(o)]
        rings.append([f(x, q) for x, q in o + i])
    return loft(rings, 'Paint')
add(skirt(YF, 28, 196, R + 0.045, 0.098, 0.13))
add(skirt(YR, 12, 172, R + 0.055, 0.115, 0.15))
both(lambda s: add(tube([(s * 0.099, YF + math.cos(a) * 0.331, R + math.sin(a) * 0.331) for a in [math.radians(28 + k * 14) for k in range(4)]], 0.009, 'Rim', seg=5, sub=1)))  # moldura cromada

# ---------- tren delantero ----------
def fork(s):
    x = s * 0.115
    ext([tube([(x, YF, R - 0.03), (x, 0.60, 0.69)], 0.034, 'Rim', seg=8), tube([(x, 0.605, 0.68), (x, 0.455, 0.94)], 0.044, 'Rim', seg=10),
         ball((0.04, 0.045, 0.05), (x, YF, R - 0.02), 'Rim', seg=7, rings=4), box((0.012, 0.03, 0.12), (x + s * 0.034, 0.72, 0.49), 'Indicator', r=0.005, rot=(0.52, 0, 0)),
         ball((0.045, 0.045, 0.045), (s * 0.20, 0.635, 0.775), 'Rim', seg=7, rings=4), ball((0.036, 0.03, 0.036), (s * 0.20, 0.662, 0.775), 'Indicator', seg=7, rings=4)])
both(fork)
add(cyl(0.02, 0.27, (0, YF, R), 'Rim', seg=8))
add(cyl(0.016, 0.42, (0, 0.62, 0.775), 'Rim', seg=8))
for y, z in ((0.585, 0.72), (0.465, 0.925)):
    add(box((0.29, 0.075, 0.04), (0, y, z), 'Rim', r=0.012, rot=(-0.52, 0, 0)))
add(lathe([(-0.10, 0.03), (-0.06, 0.075), (0.0, 0.103), (0.045, 0.108), (0.055, 0.10), (0.055, 0)], 'Rim', seg=18))  # farol
B[-1].data.transform(Matrix.Translation((0, 0.62, 0.885)) @ Euler((0, 0, math.pi / 2)).to_matrix().to_4x4())
add(cyl(0.092, 0.03, (0, 0.672, 0.885), 'HeadLight', 'Y', seg=18, r=0.01))

# parabrisas alto con marco inferior
W = ((0.175, 0.615, 0.80), (0.235, 0.555, 0.98), (0.245, 0.49, 1.13), (0.21, 0.43, 1.27), (0.12, 0.395, 1.345))
cols = (-1, -0.6, 0, 0.6, 1)
add(loft([[(x * w, y - 0.07 * x * x, z) for x in cols] + [(x * w, y - 0.07 * x * x - 0.01, z) for x in reversed(cols)] for w, y, z in W], 'Windshield'))
add(tube([(x * 0.24, 0.548 - 0.07 * x * x, 1.0) for x in cols], 0.013, 'Rim', sub=1))
both(lambda s: add(tube([(s * 0.21, 0.51, 0.98), (s * 0.13, 0.50, 0.86)], 0.011, 'Rim')))

# manubrio ancho tirado hacia atrás, espejos
add(tube([(-0.41, 0.12, 1.02), (-0.33, 0.25, 1.065), (-0.17, 0.40, 1.04), (0, 0.43, 0.985), (0.17, 0.40, 1.04), (0.33, 0.25, 1.065), (0.41, 0.12, 1.02)], 0.016, 'Rim', seg=6))
def grip(s):
    ext([tube([(s * 0.365, 0.195, 1.048), (s * 0.415, 0.105, 1.014)], 0.022, 'Leather', seg=8, round_caps=True),
         tube([(s * 0.33, 0.26, 1.07), (s * 0.36, 0.30, 1.17), (s * 0.38, 0.29, 1.21)], 0.008, 'Rim'),
         box((0.13, 0.03, 0.075), (s * 0.385, 0.285, 1.235), 'Rim', r=0.013),
         panel([(s * 0.385 + x, 0.27, 1.235 + z) for x, z in ((-0.055, -0.028), (0.055, -0.028), (0.055, 0.028), (-0.055, 0.028))], (0, -1, 0), 'Glass', r=0.02, off=0.003, depth=0.002, n=2)])
both(grip)

# ---------- tanque, asiento, chasis ----------
add(loft([rrect(y, w, zb, zt, r, 4, wt) for y, w, zb, zt, r, wt in ((0.40, 0.07, 0.76, 0.88, 0.05, 0.06), (0.35, 0.135, 0.71, 0.94, 0.08, 0.10), (0.22, 0.168, 0.685, 0.965, 0.10, 0.125), (0.06, 0.158, 0.68, 0.93, 0.10, 0.11),
                                                               (-0.08, 0.115, 0.685, 0.845, 0.07, 0.08), (-0.17, 0.06, 0.69, 0.77, 0.035, 0.04))], 'Paint'))
add(box((0.11, 0.30, 0.03), (0, 0.17, 0.965), 'Rim', r=0.012, rot=(0.09, 0, 0)))
add(cyl(0.05, 0.02, (0, 0.24, 0.985), 'Leather', 'Z', seg=16))
both(lambda s: add(ball((0.012, 0.075, 0.032), (s * 0.163, 0.20, 0.83), 'Rim', seg=10, rings=4)))  # escudo liso
add(loft([rrect(y, w, zb, zt, 0.04, 3) for y, w, zb, zt in ((-0.10, 0.07, 0.68, 0.76), (-0.20, 0.13, 0.62, 0.73), (-0.34, 0.18, 0.60, 0.705), (-0.46, 0.175, 0.61, 0.74), (-0.53, 0.15, 0.63, 0.80),
                                                      (-0.66, 0.145, 0.66, 0.80), (-0.80, 0.13, 0.67, 0.805), (-0.90, 0.09, 0.69, 0.775))], 'Seat'))
both(lambda s: ext([hexa([(s * 0.09, -0.02, 0.40), (s * 0.09, -0.36, 0.38), (s * 0.145, -0.36, 0.38), (s * 0.145, -0.02, 0.40)],
                         [(s * 0.09, -0.06, 0.64), (s * 0.09, -0.42, 0.63), (s * 0.14, -0.42, 0.63), (s * 0.145, -0.06, 0.64)], 'Rim', r=0.03),  # tanque de aceite cromado
                    tube([(s * 0.06, 0.40, 0.82), (s * 0.10, 0.34, 0.46), (s * 0.12, 0.24, 0.24), (s * 0.12, -0.40, 0.24), (s * 0.115, YR, R)], 0.024, 'Dark', seg=6),
                    tube([(s * 0.05, 0.36, 0.74), (s * 0.09, -0.10, 0.62), (s * 0.12, -0.45, 0.48), (s * 0.115, YR, R)], 0.022, 'Dark', seg=6)]))
add(cyl(0.022, 0.30, (0, YR, R), 'Rim', seg=8))

# ---------- motor en V ----------
add(box((0.22, 0.42, 0.20), (0, 0.06, 0.33), 'Engine', r=0.05, seg=2))
for t in (-1, 1):  # dos cilindros con aletas y tapa cromada
    T = Matrix.Translation((0, 0.08, 0.40)) @ Euler((-t * math.radians(24), 0, 0)).to_matrix().to_4x4()
    C = [box((0.17, 0.13, 0.22), (0, 0, 0.15), 'Engine', r=0.02)]
    for k in range(6):
        C.append(box((0.205, 0.165, 0.012), (0, 0, 0.075 + k * 0.03), 'Rim' if k == 5 else 'Engine', r=0))
    C.append(box((0.16, 0.15, 0.065), (0, 0, 0.275), 'Rim', r=0.025, seg=1))
    for c in C:
        c.data.transform(T)
    ext(C)
ext([cyl(0.085, 0.05, (0.13, 0.06, 0.33), 'Rim', seg=18, r=0.015), cyl(0.05, 0.02, (0.16, 0.06, 0.33), 'Leather', seg=14),
     ball((0.05, 0.115, 0.062), (0.15, 0.09, 0.60), 'Rim', seg=12, rings=6), ball((0.012, 0.085, 0.036), (0.195, 0.09, 0.60), 'Leather', seg=12, rings=4),
     hexa([(-0.12, 0.27, 0.25), (-0.12, -0.32, 0.27), (-0.165, -0.30, 0.28), (-0.165, 0.24, 0.26)], [(-0.12, 0.25, 0.42), (-0.12, -0.30, 0.40), (-0.16, -0.28, 0.39), (-0.16, 0.22, 0.41)], 'Rim', r=0.03)])
# doble escape cromado del lado derecho
add(tube([(0.10, 0.22, 0.57), (0.16, 0.30, 0.46), (0.185, 0.18, 0.335), (0.19, -0.10, 0.325)], 0.026, 'Rim', seg=8))
add(tube([(0.10, -0.03, 0.58), (0.165, -0.02, 0.48), (0.19, -0.10, 0.40), (0.195, -0.25, 0.385)], 0.026, 'Rim', seg=8))
for z, y0, y1 in ((0.375, -0.22, -1.10), (0.275, -0.02, -0.98)):
    add(tube([(0.195, y0 + 0.06, z + 0.01), (0.20, y0 - 0.08, z), (0.205, y1, z)], [0.028, 0.046, 0.046], 'Rim', seg=12, sub=1))
    add(cyl(0.032, 0.01, (0.205, y1 - 0.003, z), 'Dark', 'Y', seg=10))
# plataformas para los pies
both(lambda s: ext([box((0.11, 0.30, 0.02), (s * 0.255, 0.20, 0.265), 'Leather', r=0.006), box((0.12, 0.31, 0.012), (s * 0.255, 0.20, 0.252), 'Rim', r=0), cyl(0.012, 0.12, (s * 0.17, 0.20, 0.25), 'Dark', seg=6)]))

# ---------- cola y alforjas ----------
def bag(s):
    def ring(y, z0, z1, k):  # sección de la alforja en el plano XZ
        return [(s * 0.225 + x * 0.085 * k, y, z) for x, z in ((-1, z0 + 0.03), (-0.6, z0), (0.6, z0), (1, z0 + 0.04), (1, z1 - 0.07), (0.7, z1 - 0.015), (0, z1), (-1, z1 - 0.01))]
    add(loft([ring(*q) for q in ((-0.47, 0.47, 0.65, 0.75), (-0.51, 0.43, 0.68, 0.98), (-0.62, 0.41, 0.695, 1), (-0.95, 0.41, 0.70, 1), (-1.06, 0.43, 0.69, 0.98), (-1.10, 0.48, 0.65, 0.75))], 'Leather'))
    X = s * 0.312
    ext([box((0.012, 0.50, 0.014), (X, -0.79, 0.575), 'Strap', r=0), box((0.014, 0.12, 0.035), (X, -0.79, 0.545), 'Rim', r=0.004), box((0.012, 0.07, 0.026), (X, -1.00, 0.475), 'TailLight', r=0)])
    for k in range(5):  # tachas
        add(box((0.012, 0.022, 0.014), (X - s * 0.006, -0.59 - k * 0.10, 0.635), 'Rim', r=0))
    ext([ball((0.034, 0.04, 0.034), (s * 0.13, -1.135, 0.50), 'Indicator', seg=6, rings=4), tube([(0, -1.13, 0.50), (s * 0.12, -1.13, 0.50)], 0.012, 'Rim', seg=5)])
both(bag)
ext([box((0.12, 0.06, 0.08), (0, -1.165, 0.60), 'Rim', r=0.02), box((0.095, 0.03, 0.058), (0, -1.195, 0.60), 'TailLight', r=0.012), box((0.17, 0.012, 0.11), (0, -1.185, 0.43), 'Plate', r=0, rot=(-0.15, 0, 0))])
# parrilla y bolso trasero
both(lambda s: add(tube([(s * 0.12, -0.62, 0.72), (s * 0.12, -0.78, 0.825), (s * 0.12, -1.08, 0.825), (s * 0.10, -1.06, 0.62)], 0.011, 'Rim', sub=1)))
add(box((0.27, 0.30, 0.014), (0, -0.94, 0.828), 'Dark', r=0))
add(cyl(0.115, 0.54, (0, -0.94, 0.95), 'Canvas', seg=18, r=0.035))
for x in (-0.14, 0.14):
    add(cyl(0.121, 0.028, (x, -0.94, 0.95), 'Strap', seg=18))
add(tube([(-0.09, -0.94, 1.06), (0, -0.94, 1.095), (0.09, -0.94, 1.06)], 0.011, 'Strap'))

# el piloto y la mochila se modelan sobre un asiento a 0,90 m y después se bajan al de esta moto
RIDER = len(B)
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

def limbs(s):  # en coordenadas del asiento alto: +0.10 en y, +0.20 en z respecto de la moto
    ext([tube([(s * 0.165, -0.15, 1.45), (s * 0.255, -0.12, 1.385), (s * 0.355, -0.03, 1.225), (s * 0.385, 0.08, 1.21), (s * 0.392, 0.19, 1.235)], [0.075, 0.074, 0.06, 0.055, 0.043], 'Jacket', seg=10, round_caps=True),
         tube([(s * 0.392, 0.175, 1.232), (s * 0.393, 0.21, 1.24)], 0.05, 'JacketDark', seg=10),
         ball((0.045, 0.06, 0.044), (s * 0.392, 0.25, 1.245), 'Leather', seg=10, rings=6)])
    ext([tube([(s * 0.10, -0.26, 0.955), (s * 0.19, -0.06, 0.965), (s * 0.255, 0.17, 0.945), (s * 0.262, 0.20, 0.86), (s * 0.26, 0.19, 0.72), (s * 0.255, 0.19, 0.62)], [0.10, 0.098, 0.078, 0.072, 0.064, 0.055], 'Pants', seg=10, round_caps=True),
         tube([(s * 0.256, 0.19, 0.70), (s * 0.255, 0.19, 0.60), (s * 0.255, 0.19, 0.53)], [0.07, 0.062, 0.055], 'Boot', seg=12),
         tube([(s * 0.255, 0.16, 0.525), (s * 0.257, 0.26, 0.53), (s * 0.262, 0.36, 0.515)], [0.045, 0.052, 0.042], 'Boot', seg=10, round_caps=True),
         box((0.10, 0.28, 0.025), (s * 0.258, 0.26, 0.49), 'Dark', r=0.008)])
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

move(B[RIDER:], (0, -0.10, -0.20))

join(B, 'Body')
finish('moto', 12000, (2.25, 2.5))
