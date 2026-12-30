"""Camión de carga con cabina frontal y caja, para el tráfico."""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import box as _box

box = lambda *a, seg=1, **k: _box(*a, seg=seg, **k)  # a la distancia del tráfico alcanza un solo bisel

start(Cargo=(0xEDE8DA, 0, 0.6, {}), CargoTrim=(0xB9BCB8, 0.3, 0.5, {}), Tank=(0xA9AEB3, 0.6, 0.4, {}))
R, WX = 0.48, 0.98
YF, YR1, YR2 = 3.18, -2.20, -3.28

# cabina
cab = prism([(2.42, 0.62), (2.42, 2.66), (2.56, 2.80), (3.70, 2.80), (3.98, 2.62), (4.40, 1.62), (4.46, 1.45), (4.46, 0.62)], -1.18, 1.18, 'Paint', r=0.11, seg=3, min_angle=35,
            lean=lambda z: 1 - 0.035 * max(0, z - 1.5))
cut(cab, [cyl(0.60, 0.75, (s * 1.08, YF, R + 0.02), 'Dark', seg=24) for s in (-1, 1)])
B = [cab]
add, ext = B.append, B.extend
X = lambda z: 1.18 * (1 - 0.035 * max(0, z - 1.5))
ws = [(-X(1.62), 4.40, 1.62), (X(1.62), 4.40, 1.62), (X(2.62), 3.98, 2.62), (-X(2.62), 3.98, 2.62)]
add(panel(on_quad(ws, 0.07, 0.93, 0.08, 0.88), (0, 1, 0.3), 'Glass', r=0.10))
for x in (0.25, 0.60):
    p = on_quad(ws, x, x + 0.17, 0.09, 0.26)
    add(tube([p[0] + Vector((0, 0.025, 0)), p[2] + Vector((0, 0.025, 0))], 0.013, 'Dark', seg=5))
add(hexa([(-0.98, 3.98, 2.66), (0.98, 3.98, 2.66), (0.98, 4.24, 2.54), (-0.98, 4.24, 2.54)], [(-0.98, 3.94, 2.72), (0.98, 3.94, 2.72), (0.98, 4.22, 2.60), (-0.98, 4.22, 2.60)], 'Dark', r=0.02))  # visera
add(hexa([(-0.95, 2.50, 2.76), (0.95, 2.50, 2.76), (0.90, 3.75, 2.76), (-0.90, 3.75, 2.76)], [(-0.93, 2.50, 3.22), (0.93, 2.50, 3.22), (0.80, 2.95, 3.20), (-0.80, 2.95, 3.20)], 'Paint', r=0.07, seg=3))  # deflector


def side(s):
    o = (s, 0, 0)
    add(panel([(s * X(1.68), 2.98, 1.68), (s * X(1.68), 4.18, 1.68), (s * X(2.5), 3.86, 2.50), (s * X(2.5), 2.98, 2.50)], o, 'Glass', r=0.08))
    for y in (2.86, 4.27):
        z1 = 2.62 if y < 3 else 1.60
        add(box((0.02, 0.014, z1 - 1.12), (s * X((1.12 + z1) / 2), y, (1.12 + z1) / 2), 'Dark', r=0))
    add(box((0.04, 0.20, 0.045), (s * 1.19, 3.06, 1.50), 'Dark', r=0.012))
    a = [math.radians(10 + 160 * k / 12) for k in range(13)]
    add(tube([(s * 1.175, YF + math.cos(t) * 0.605, R + 0.02 + math.sin(t) * 0.605) for t in a], 0.03, 'Dark', seg=6, sub=1))
    # espejo doble
    ext([tube([(s * 1.12, 4.12, 2.35), (s * 1.36, 4.20, 2.33), (s * 1.36, 4.20, 1.78), (s * 1.15, 4.24, 1.76)], 0.018, 'Dark', seg=6, sub=1),
         box((0.20, 0.08, 0.42), (s * 1.37, 4.18, 2.08), 'Dark', r=0.025), box((0.16, 0.01, 0.36), (s * 1.37, 4.135, 2.08), 'Glass', r=0)])
    # ópticas en el paragolpes
    ext([box((0.40, 0.06, 0.19), (s * 0.86, 4.545, 0.80), 'HeadLight', r=0.035), box((0.10, 0.06, 0.19), (s * 1.125, 4.52, 0.80), 'Indicator', r=0.02),
         box((0.34, 0.05, 0.14), (s * 0.90, -4.46, 0.79), 'TailLight', r=0.02), box((0.13, 0.05, 0.14), (s * 0.64, -4.46, 0.79), 'Indicator', r=0.02),
         box((0.10, 0.03, 0.06), (s * 0.7, 3.12, 3.02), 'Indicator', r=0)])
    # laterales del chasis: tanque, defensa, guardabarros
    add(cyl(0.29, 1.05, (s * 0.90, 1.45, 0.76), 'Tank', 'Y', seg=14, r=0.03))
    for y in (1.12, 1.78):
        add(cyl(0.298, 0.05, (s * 0.90, y, 0.76), 'Dark', 'Y', seg=14))
    for z in (0.58, 0.80):
        add(box((0.03, 1.95, 0.09), (s * 1.16, -0.35, z), 'CargoTrim', r=0))
    for y in (0.35, -1.05):
        add(box((0.05, 0.06, 0.50), (s * 1.13, y, 0.78), 'Dark', r=0))
    add(box((0.46, 2.30, 0.04), (s * WX, (YR1 + YR2) / 2, 1.045), 'Dark', r=0.012))
    add(box((0.44, 0.025, 0.42), (s * WX, -4.02, 0.52), 'Dark', r=0.008))
    # caja: parantes, zócalo y luces de posición
    for y in (1.98, 0.40, -1.20, -2.80, -4.38):
        add(box((0.03, 0.07, 2.36), (s * 1.235, y, 2.36), 'CargoTrim', r=0))
    add(box((0.05, 6.52, 0.14), (s * 1.22, -1.20, 1.17), 'CargoTrim', r=0))
    add(box((0.05, 6.52, 0.10), (s * 1.215, -1.20, 3.46), 'CargoTrim', r=0))
    for y in (1.2, -0.4, -2.0, -3.6):
        add(box((0.02, 0.10, 0.045), (s * 1.25, y, 1.17), 'Indicator', r=0))
    # puertas traseras
    for x in (0.24, 0.78):
        add(cyl(0.02, 2.16, (s * x, -4.49, 2.32), 'CargoTrim', 'Z', seg=6))
        add(box((0.14, 0.05, 0.04), (s * x, -4.495, 1.72), 'Dark', r=0))
    for z in (1.5, 2.3, 3.1):
        add(box((0.14, 0.03, 0.07), (s * 1.12, -4.475, z), 'CargoTrim', r=0))
both(side)
# parrilla, paragolpes y patente
add(box((1.70, 0.05, 0.40), (0, 4.455, 1.22), 'Dark', r=0.03))
for z in (1.10, 1.19, 1.28, 1.37):
    add(box((1.56, 0.03, 0.03), (0, 4.485, z), 'Rim', r=0))
add(box((2.34, 0.24, 0.36), (0, 4.42, 0.74), 'White', r=0.05))
add(box((1.05, 0.03, 0.14), (0, 4.54, 0.74), 'Dark', r=0.01))
add(box((0.42, 0.02, 0.12), (0, 4.56, 0.74), 'Plate', r=0))
# chasis y caja
both(lambda s: add(box((0.12, 8.1, 0.22), (s * 0.42, 0.05, 0.90), 'Dark', r=0.01)))
add(box((2.44, 6.55, 2.46), (0, -1.20, 2.33), 'Cargo', r=0.06))
add(box((0.02, 0.03, 2.24), (0, -4.475, 2.33), 'Dark', r=0))
add(box((2.36, 0.14, 0.17), (0, -4.40, 0.79), 'Dark', r=0.02))
add(box((0.42, 0.02, 0.12), (0, -4.475, 0.79), 'Plate', r=0))
add(box((1.70, 0.40, 0.62), (0, 2.24, 2.55), 'CargoTrim', r=0.05))  # equipo de frío
add(cyl(0.05, 1.5, (-1.0, 2.25, 1.55), 'Rim', 'Z', seg=10))  # escape
for y in (YF, YR1, YR2):
    add(cyl(0.07, 1.8, (0, y, R), 'Dark', seg=8))
join(B, 'Body')


# los dos ejes traseros van en Wheel_RL / Wheel_RR (origen en el primero) y Wheel_RL2 / Wheel_RR2
four_wheels(WX, YF, YR1, R, 0.30, spokes=6, seg=16, ring=False)
car_wheel('Wheel_RL2', -WX, YR2, R, 0.30, spokes=6, seg=16, ring=False)
car_wheel('Wheel_RR2', WX, YR2, R, 0.30, spokes=6, seg=16, ring=False)
finish('truck', 6000, (8.7, 9.3))
