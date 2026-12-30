"""Ex presidio de Ushuaia (hoy Museo Marítimo): rotonda central y 5 pabellones. +Y es el norte; medidas de OpenStreetMap."""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

start(Wall=(0xD9BE82, 0, 0.9, {}), Base=(0x8E8779, 0, 0.95, {}), Roof=(0x8C3B2E, 0.1, 0.7, {}), Trim=(0xEFE6CF, 0, 0.8, {}))
B = []
HUB = Vector((-5, 8, 0))


def ala(a, largo):  # se arma a lo largo de +X y se gira hacia su lugar
    w, h = 7.0, 7.2
    P = [box((largo, 2 * w, h), (largo / 2, 0, h / 2), 'Wall', r=0), box((largo + 0.3, 2 * w + 0.3, 0.9), (largo / 2, 0, 0.45), 'Base', r=0),
         hexa([(0, -w - 0.6, h), (largo + 0.6, -w - 0.6, h), (largo + 0.6, w + 0.6, h), (0, w + 0.6, h)], [(0, -0.05, h + 4), (largo - 1.5, -0.05, h + 4), (largo - 1.5, 0.05, h + 4), (0, 0.05, h + 4)], 'Roof', r=0),
         box((5, 2 * w + 5, h + 0.8), (largo - 2.5, 0, h / 2 + 0.4), 'Wall', r=0), box((5.8, 2 * w + 5.8, 0.4), (largo - 2.5, 0, h + 0.9), 'Trim', r=0)]
    n = int((largo - 20) / 4.2)
    for i in range(n):
        for z in (2.6, 5.5):
            P.append(box((0.95, 2 * w + 0.12, 1.3), (15 + i * 4.2, 0, z), 'Glass', r=0))
    for z in (2.6, 5.5):
        for y in (-5, 0, 5):
            P.append(box((0.12, 1.1, 1.4), (largo + 0.02, y, z), 'Glass', r=0))
    for o in P:
        o.data.transform(Matrix.Translation(HUB) @ Matrix.Rotation(math.radians(a), 4, 'Z'))
    B.extend(P)


for a, l in ((-60, 52), (-131, 55), (187, 65), (48, 70), (4, 58)):
    ala(a, l)
B += [cyl(13, 9, HUB + Vector((0, 0, 4.5)), 'Wall', axis='Z', seg=20), cyl(13.7, 0.5, HUB + Vector((0, 0, 9.2)), 'Trim', axis='Z', seg=20),
      loft([[(HUB.x + r * math.cos(i * math.pi / 10), HUB.y + r * math.sin(i * math.pi / 10), z) for i in range(20)] for r, z in ((13.6, 9.4), (4.2, 13.6), (4.2, 15.8), (4.9, 15.9), (0.2, 18.6))], 'Roof')]
join(B, 'Presidio')
finish('presidio', 4000, (90, 125), center_x=True)
