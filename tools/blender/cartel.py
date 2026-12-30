"""Cartel de bienvenida de madera. El frente es +Y."""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

start(Wood=(0x7A5232, 0, 0.9, {}), Board=(0x1F4E79, 0, 0.7, {}), Letter=(0xF6F1E2, 0, 0.6, {'emit': (0xF6F1E2, 0.15)}), Stone=(0x8B877E, 0, 0.95, {}))
B = [box((7.6, 0.18, 2.5), (0, 0, 2.55), 'Board', r=0.03), box((8.0, 0.3, 0.2), (0, 0, 3.86), 'Wood', r=0.03), box((8.0, 0.3, 0.2), (0, 0, 1.24), 'Wood', r=0.03), box((8.4, 1.3, 0.5), (0, 0, 0.25), 'Stone', r=0.08)]
for s in (-1, 1):
    B.append(box((0.32, 0.32, 4.4), (s * 4.0, 0, 2.2), 'Wood', r=0.04))
for txt, size, z in (('USHUAIA', 1.45, 2.45), ('fin del mundo', 0.72, 1.62)):
    c = bpy.data.curves.new('t', 'FONT')
    c.body, c.size, c.align_x, c.extrude, c.resolution_u = txt, size, 'CENTER', 0.03, 2
    o = bpy.data.objects.new('t', c)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.transform(Matrix.Translation((0, 0.12, z)) @ Euler((math.radians(90), 0, math.radians(180))).to_matrix().to_4x4())
    me.materials.clear()
    me.materials.append(mat('Letter'))
    t = bpy.data.objects.new('part', me)
    bpy.context.collection.objects.link(t)
    B.append(t)
join(B, 'Cartel')
finish('cartel', 3000, (0.8, 2), center_x=True)
