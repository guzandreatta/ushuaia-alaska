"""Barco varado frente a la costanera, inspirado en el Saint Christopher. La proa es +Y; va escorado y oxidado."""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

start(Hull=(0x3A4650, 0.2, 0.8, {}), Rust=(0x9A4A26, 0.1, 0.95, {}), Deck=(0x7B6A55, 0, 0.95, {}), Cabin=(0xD8D2C2, 0, 0.8, {}), Mast=(0xB98B3A, 0.1, 0.8, {}))
B = []
SEC = [(-22, 3.2, 1.6, 6.0), (-20, 4.4, 0.8, 5.8), (-12, 5.2, 0, 5.4), (0, 5.3, 0, 5.4), (10, 4.7, 0, 5.9), (16, 3.2, 0.2, 6.8), (20, 1.5, 0.8, 7.8), (22, 0.25, 2.4, 8.4)]


def casco(z0, z1, mat_, k):  # franja del casco entre dos fracciones de su altura
    R = []
    for y, w, b, t in SEC:
        f = lambda q: (w * (0.35 + 0.65 * min(1, q * 1.7) ** 0.6) * k, b + (t - b) * q)
        L = [f(z0 + (z1 - z0) * i / 3) for i in range(4)]
        R.append([(-x, y, z) for x, z in L] + [(x, y, z) for x, z in reversed(L)])
    return loft(R, mat_)


B += [casco(0, 0.42, 'Rust', 1), casco(0.42, 1, 'Hull', 1.0), casco(0.86, 0.92, 'Rust', 1.02)]
B += [box((6.4, 11, 2.7), (0, -4, 6.7), 'Cabin', r=0.12), box((5.4, 6, 2.5), (0, -2.2, 9.2), 'Cabin', r=0.12), box((5.8, 6.6, 0.25), (0, -2.2, 10.5), 'Rust', r=0),
      box((4.6, 6.1, 0.9), (0, -2.2, 9.6), 'Glass', r=0), box((5.5, 4.6, 0.9), (0, -2.2, 9.6), 'Glass', r=0),
      cyl(1.25, 4.2, (0, -8, 9.8), 'Mast', axis='Z', seg=14), cyl(1.32, 0.8, (0, -8, 11.4), 'Dark', axis='Z', seg=14)]
for i in range(5):
    B.append(box((6.5, 0.7, 0.7), (0, -8.4 + i * 2.1, 6.9), 'Glass', r=0))
B += [tube([(0, 7, 5.5), (0, 7, 17.5)], 0.2, 'Mast', seg=6, sub=1), tube([(0, 7, 8), (0, 13.5, 14)], 0.13, 'Mast', seg=5, sub=1), tube([(0, 7, 17), (0, 21, 8.6)], 0.04, 'Dark', seg=4, sub=1),
      tube([(0, 7, 17), (0, -2, 10.6)], 0.04, 'Dark', seg=4, sub=1), box((2.6, 3.4, 0.9), (0, 8.8, 6), 'Rust', r=0.05), box((1.6, 1.2, 1.1), (0, 14.5, 6.9), 'Dark', r=0.05)]
for i in range(9):  # chorreaduras de óxido
    y = -15 + i * 3.1
    for s in (-1, 1):
        B.append(box((0.08, 0.5 + (i * 7 % 4) * 0.25, 1.5 + (i * 5 % 3) * 0.5), (s * 5.27 if y < 6 else s * 4.95, y, 4.0), 'Rust', r=0)) if y < 9 else None
for o in B:
    o.data.transform(Euler((math.radians(1.5), math.radians(7), 0)).to_matrix().to_4x4())
join(B, 'Barco')
finish('barco', 5000, (40, 50), center_x=True)
