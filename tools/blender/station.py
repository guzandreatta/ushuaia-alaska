"""Parador de ruta chico. El frente (hacia la ruta) es +Y: surtidores adelante, local atrás."""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import box as _box

box = lambda *a, seg=1, **k: _box(*a, seg=seg, **k)  # se ve de lejos: un solo bisel

start(
    Wall=(0xEEDFBF, 0, 0.9, {}), WallBase=(0xB98A5E, 0, 0.9, {}), RoofRed=(0xC5392B, 0, 0.7, {}), RoofDark=(0x9C2A20, 0, 0.75, {}), Concrete=(0xB5B1A6, 0, 0.95, {}),
    Curb=(0xD8D4C8, 0, 0.9, {}), SignYellow=(0xFFC93C, 0, 0.6, {'emit': (0xFFC93C, 0.35)}), Wood=(0x8A5F3C, 0, 0.85, {}), Leaf=(0x5F9A48, 0, 0.9, {}), Ice=(0x6FA9C9, 0, 0.5, {}),
)
B = []
add, ext = B.append, B.extend
G = 0.24  # nivel del piso terminado

# platea
add(box((20, 17, G), (0, 0, G / 2), 'Concrete', r=0.06, seg=1))

# ---------- local ----------
LY, D, W, H = -4.9, 5.6, 11.0, 3.5  # centro, fondo, ancho, alto
F = LY + D / 2  # plano de la fachada
add(box((W, D, H), (-1.5, LY, G + H / 2), 'Wall', r=0.08))
add(box((W + 0.1, D + 0.1, 0.55), (-1.5, LY, G + 0.275), 'WallBase', r=0.04))
add(box((W + 1.0, D + 1.0, 0.32), (-1.5, LY + 0.1, G + H + 0.1), 'RoofRed', r=0.08))
z = G + H + 0.24
add(hexa([(-1.5 - W / 2 - 0.35, LY - D / 2 - 0.25, z), (-1.5 + W / 2 + 0.35, LY - D / 2 - 0.25, z), (-1.5 + W / 2 + 0.35, LY + D / 2 + 0.45, z), (-1.5 - W / 2 - 0.35, LY + D / 2 + 0.45, z)],
         [(-1.5 - W / 2 + 1.5, LY - 0.25, z + 1.15), (-1.5 + W / 2 - 1.5, LY - 0.25, z + 1.15), (-1.5 + W / 2 - 1.5, LY + 0.35, z + 1.15), (-1.5 - W / 2 + 1.5, LY + 0.35, z + 1.15)], 'RoofRed', r=0.07))
ext([box((0.7, 0.7, 1.3), (-5.0, LY - 0.9, z + 0.8), 'WallBase', r=0.05), box((0.9, 0.9, 0.14), (-5.0, LY - 0.9, z + 1.48), 'RoofDark', r=0.03)])


def window(x, z, w, h, y=F, material='Glass'):
    ext([box((w + 0.2, 0.12, h + 0.2), (x, y + 0.02, z), 'White', r=0.03), box((w, 0.05, h), (x, y + 0.075, z), material, r=0.015)])
window(-4.9, G + 1.75, 2.5, 1.4)
window(1.9, G + 1.75, 2.5, 1.4)
for x in (-4.9, 1.9):
    add(box((0.06, 0.04, 1.4), (x, F + 0.105, G + 1.75), 'White', r=0))
window(-1.5, G + 1.2, 1.9, 2.25)  # puerta doble
add(box((0.07, 0.04, 2.25), (-1.5, F + 0.105, G + 1.2), 'White', r=0))
both(lambda s: add(box((0.04, 0.06, 0.6), (-1.5 + s * 0.14, F + 0.13, G + 1.15), 'Rim', r=0)))
add(box((2.4, 1.0, 0.08), (-1.5, F + 0.5, G + 0.03), 'Curb', r=0.02))
# toldo a rayas
for k in range(9):
    x0 = -1.5 - 4.95 + k * 1.1
    add(hexa([(x0, F, G + 2.66), (x0 + 1.1, F, G + 2.66), (x0 + 1.1, F + 1.15, G + 2.42), (x0, F + 1.15, G + 2.42)],
             [(x0, F, G + 3.04), (x0 + 1.1, F, G + 3.04), (x0 + 1.1, F + 1.15, G + 2.56), (x0, F + 1.15, G + 2.56)], 'White' if k % 2 else 'RoofRed', r=0))
# costado: ventana, puerta y aire acondicionado
xr = -1.5 + W / 2
ext([box((0.12, 1.4, 1.0), (xr + 0.01, LY + 0.8, G + 1.9), 'White', r=0.03), box((0.05, 1.2, 0.8), (xr + 0.06, LY + 0.8, G + 1.9), 'Glass', r=0),
     box((0.12, 1.0, 2.1), (xr + 0.01, LY - 1.5, G + 1.06), 'Wood', r=0.03)])
ext([box((0.4, 0.9, 0.6), (-1.5 - W / 2 - 0.2, LY, G + 2.5), 'Curb', r=0.04), cyl(0.22, 0.03, (-1.5 - W / 2 - 0.41, LY, G + 2.5), 'Dark', seg=14)])
# vereda del local: heladera de hielo, banco, macetas, tacho
ext([box((1.3, 0.7, 1.35), (-6.0, F + 0.42, G + 0.68), 'Ice', r=0.05), box((1.32, 0.05, 0.4), (-6.0, F + 0.77, G + 0.98), 'White', r=0.01)])
ext([box((1.7, 0.42, 0.08), (3.1, F + 0.5, G + 0.48), 'Wood', r=0.02), box((1.7, 0.07, 0.36), (3.1, F + 0.27, G + 0.80), 'Wood', r=0.02)])
both(lambda s: add(box((0.08, 0.40, 0.46), (3.1 + s * 0.7, F + 0.46, G + 0.23), 'Dark', r=0)))
for x in (0.15, -3.15):
    ext([cyl(0.27, 0.5, (x, F + 0.42, G + 0.25), 'WallBase', 'Z', seg=10), ball((0.40, 0.40, 0.42), (x, F + 0.42, G + 0.78), 'Leaf', seg=8, rings=6)])

# ---------- surtidores ----------
CY, CH = 3.9, 4.6
add(box((9.4, 5.6, 0.62), (0, CY, G + CH + 0.31), 'RoofRed', r=0.12))
add(box((9.44, 5.64, 0.13), (0, CY, G + CH + 0.30), 'White', r=0.02))
add(box((9.0, 5.2, 0.06), (0, CY, G + CH - 0.01), 'White', r=0))
for x in (-2.9, 2.9):
    add(box((1.7, 0.36, 0.05), (x, CY + 1.5, G + CH - 0.05), 'HeadLight', r=0))
    add(box((1.7, 0.36, 0.05), (x, CY - 1.5, G + CH - 0.05), 'HeadLight', r=0))


def island(s):
    x = s * 2.7
    add(box((1.15, 3.5, 0.18), (x, CY, G + 0.08), 'Curb', r=0.05))
    both(lambda t: add(cyl(0.13, CH, (x, CY + t * 1.35, G + CH / 2), 'White', 'Z', seg=10)))
    both(lambda t: add(cyl(0.15, 0.7, (x, CY + t * 1.35, G + 0.5), 'RoofRed', 'Z', seg=10)))
    # surtidor
    z = G + 0.17
    ext([box((0.62, 1.0, 1.35), (x, CY, z + 0.67), 'White', r=0.07), box((0.66, 1.04, 0.42), (x, CY, z + 1.55), 'RoofRed', r=0.08), box((0.66, 1.03, 0.16), (x, CY, z + 0.09), 'Dark', r=0.02)])
    for t in (-1, 1):  # las dos caras
        ext([box((0.03, 0.62, 0.34), (x + t * 0.315, CY, z + 1.08), 'Dark', r=0.01), box((0.02, 0.46, 0.10), (x + t * 0.332, CY, z + 1.14), 'HeadLight', r=0),
             box((0.03, 0.62, 0.20), (x + t * 0.315, CY, z + 0.62), 'SignYellow', r=0.01),
             box((0.10, 0.10, 0.26), (x + t * 0.33, CY + t * 0.40, z + 0.86), 'Dark', r=0.02),
             tube([(x + t * 0.33, CY + t * 0.42, z + 0.76), (x + t * 0.46, CY + t * 0.50, z + 0.35), (x + t * 0.42, CY + t * 0.56, z + 0.75), (x + t * 0.22, CY + t * 0.50, z + 1.40)], 0.025, 'Dark', seg=4, sub=2)])
both(island)

# ---------- cartel alto ----------
SX, SY = 8.4, 5.9
add(box((2.3, 1.1, 0.4), (SX, SY, G + 0.16), 'WallBase', r=0.05))
both(lambda s: add(cyl(0.13, 8.6, (SX + s * 0.75, SY, G + 4.3), 'White', 'Z', seg=10)))
add(box((3.1, 0.42, 2.1), (SX, SY, G + 7.75), 'SignYellow', r=0.12, seg=2))
add(box((3.1, 0.40, 0.75), (SX, SY, G + 6.15), 'RoofRed', r=0.08))
add(box((2.3, 0.34, 0.95), (SX, SY, G + 5.15), 'White', r=0.06))
for s in (-1, 1):  # surtidor y taza en las dos caras, sin texto
    y = SY + s * 0.22
    ext([box((0.62, 0.05, 1.05), (SX - 0.62, y, G + 7.70), 'RoofRed', r=0.02), box((0.40, 0.07, 0.30), (SX - 0.62, y, G + 7.97), 'White', r=0), box((0.82, 0.05, 0.12), (SX - 0.62, y, G + 7.14), 'RoofRed', r=0),
         tube([(SX - 0.32, y, G + 7.42), (SX - 0.12, y, G + 7.36), (SX - 0.10, y, G + 7.95), (SX - 0.28, y, G + 8.12)], 0.04, 'RoofRed', seg=4, sub=1),
         box((0.62, 0.05, 0.55), (SX + 0.58, y, G + 7.55), 'RoofRed', r=0.02), box((0.86, 0.05, 0.10), (SX + 0.60, y, G + 7.14), 'RoofRed', r=0),
         tube([(SX + 0.88, y, G + 7.74), (SX + 1.10, y, G + 7.70), (SX + 1.08, y, G + 7.45), (SX + 0.88, y, G + 7.38)], 0.04, 'RoofRed', seg=4, sub=1)])
    for x in (0.44, 0.72):
        add(tube([(SX + x, y, G + 7.95), (SX + x + 0.06, y, G + 8.08), (SX + x - 0.02, y, G + 8.20), (SX + x + 0.04, y, G + 8.34)], 0.03, 'RoofRed', seg=4, sub=1))
    for z in (4.95, 5.35):
        add(box((1.7, 0.03, 0.17), (SX, SY + s * 0.175, G + z), 'Dark', r=0))
join(B, 'Station')
finish('station', 4000, (16, 18), center_x=True)
