"""Ramitas de lenga con hojas sueltas: dibuja la celda del atlas y rearma la copa de assets/real/lenga.glb con láminas chicas.

Uso: python3 tools/geo/ramas_lenga.py   (numpy y pillow; después de arboles.py y atlas_arboles.py. Se puede repetir)
"""
import json, math, os, struct
import numpy as np
from PIL import Image, ImageDraw
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'real'); rng = np.random.default_rng(11)
# --- ramita: eje, ramas laterales y hojas ovaladas alternadas
K = 4; N = 512 * K; im = None
def rama(x, y, a, largo, ancho, nivel):
    n = max(4, int(largo / (15 * K))); paso = largo / n; giro = rng.uniform(-.05, .05)
    for i in range(n):
        x2, y2 = x + math.cos(a) * paso, y - math.sin(a) * paso; w = max(K, int(ancho * (1 - .7 * i / n) * K)); g.line((x, y, x2, y2), fill=(84, 66, 48, 255) if im else 0, width=w); t = i / n
        if nivel < 2 and i > 1 and rng.random() < (.62 if nivel == 0 else .42):
            rama(x2, y2, a + (1 if i % 2 else -1) * rng.uniform(.6, 1.0), largo * (1 - t) * rng.uniform(.45, .7) + 24 * K, ancho * .55, nivel + 1)
        if nivel or t > .35:
            for s in (1, -1): hojas.append((x2, y2, a + s * rng.uniform(.6, 1.25), rng.uniform(12, 18) * K, nivel))
        x, y, a = x2, y2, a + giro + rng.uniform(-.1, .1)
    hojas.append((x, y, a, 17 * K, nivel))
mejor = (-9e9, 0)
for sem in range(400):  # de muchas ramas al azar, la más pareja que entre entera
    rng = np.random.default_rng(sem); hojas = []; g = ImageDraw.Draw(Image.new('L', (1, 1))); rama(N * .5, N * .985, math.pi / 2, N * .84, 5, 0); h = np.array([q[:2] for q in hojas]) / N
    oc = len({(int(x * 12), int(y * 12)) for x, y in h if 0 < x < 1 and 0 < y < 1}); fuera = ((h < .04) | (h > .96)).any(1).sum()
    mejor = max(mejor, (oc - abs(h[:, 0].mean() - .5) * 250 - fuera * 1.5 - max(0, len(h) - 1300) * .03, sem))
rng = np.random.default_rng(mejor[1]); hojas = []; im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); g = ImageDraw.Draw(im); rama(N * .5, N * .985, math.pi / 2, N * .84, 5, 0)
rng.shuffle(hojas)
for x, y, a, l, _ in hojas:
    x, y = float(x), float(y); c, s = math.cos(a), -math.sin(a); w = l * rng.uniform(.30, .38); k = rng.uniform(.62, 1.2); am = rng.random() ** 3
    col = np.array([61 + 40 * am, 83 + 9 * am, 50 - 5 * am]) * k
    P = [(x + c * l * t - s * w * math.sin(math.pi * t ** .8) * q, y + s * l * t + c * w * math.sin(math.pi * t ** .8) * q) for q, T in ((1, np.linspace(0, 1, 9)), (-1, np.linspace(1, 0, 9))) for t in T]
    g.polygon(P, fill=(*[int(v) for v in np.clip(col, 0, 255)], 255)); g.polygon(P[:9], fill=(*[int(v) for v in np.clip(col * 1.14, 0, 255)], 255)); g.line((x, y, x + c * l * .9, y + s * l * .9), fill=(*[int(v) for v in np.clip(col * 1.35, 0, 255)], 255), width=K)
a = np.asarray(im).astype(float); al = a[..., 3:] / 255; q = lambda v: v.reshape(512, K, 512, K, -1).mean((1, 3)); A = q(al); C = q(a[..., :3] * al) / np.maximum(A, 1e-6)
m = A[..., 0] > .3; med = C[m].mean(0); print('hojas', len(hojas), 'opacidad', round(m.mean(), 2), 'color', med.round())
F = np.where(A > .02, C, 0); W = (A > .02).astype(float)  # color extendido hacia afuera: sin halos
for _ in range(24):
    s = sum(np.roll(F * W, d, ax) for ax in (0, 1) for d in (1, -1)); n = sum(np.roll(W, d, ax) for ax in (0, 1) for d in (1, -1)); F = np.where(W > 0, F, s / np.maximum(n, 1)); W = np.maximum(W, (n > 0))
F = np.where(W > 0, F, med); cel = np.dstack([F, A * 255]); cel[:3, :, 3] = cel[-2:, :, 3] = cel[:, :3, 3] = cel[:, -3:, 3] = 0
p = R + '/arboles.webp'; at = np.asarray(Image.open(p).convert('RGBA')).copy(); at[512:, :512] = cel.clip(0, 255).astype(np.uint8); Image.fromarray(at).save(p, quality=90, exact=True, method=6)
# --- copa: se conservan la madera y los centros de los racimos originales
p = R + '/lenga.glb'; b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; d = json.loads(b[20:20 + n]); B = b[28 + n:]
def acc(i): a = d['accessors'][i]; v = d['bufferViews'][a['bufferView']]; w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; return np.frombuffer(B, {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
at_ = d['meshes'][0]['primitives'][0]['attributes']; V, NR, U, I = acc(at_['POSITION']), acc(at_['NORMAL']), acc(at_['TEXCOORD_0']), acc(d['meshes'][0]['primitives'][0]['indices']).reshape(-1, 3).astype(int)
ex = d['meshes'][0].get('extras', {}); hoja = U[I][:, :, 0].max(1) < .25; mad = I[~hoja]
if 'centros' in ex: cen = np.array(ex['centros'])
else: t = V[I[hoja]].mean(1); cen = (t[::2] + t[1::2]) / 2
us, inv = np.unique(mad, return_inverse=True); V, NR, U, mad = V[us], NR[us], U[us], inv.reshape(-1, 3); print('madera', len(mad), 'centros', len(cen))
med = cen.mean(0); ra = np.abs(cen - med).max(0); fondo = lambda P: np.clip(np.linalg.norm((P - med) / ra, axis=-1), 0, 1.15)  # 0 en el centro de la copa, 1 en el borde
P, Nn, T, Q, L = [V], [NR], [U], [mad], [np.clip(.95 - .45 * np.exp(-((V[:, 1] - med[1]) / ra[1]) ** 2 * 2), 0, 1)]; k0 = len(V); uni = lambda v: v / (np.linalg.norm(v) + 1e-9)
for c in cen:
    for _ in range(4):
        c2 = c + rng.normal(size=3) * [.42, .3, .42]; out = uni((c2 - med) / ra); up = uni(out * [1, .55, 1] + rng.normal(size=3) * .5 + [0, .1, 0]); nr = uni(np.array([0, 1, 0]) + rng.normal(size=3) * .75); rt = uni(np.cross(up, nr)); t = rng.uniform(1.0, 1.5); esp = 1 if rng.random() < .5 else -1
        q = np.array([c2 + rt * x * t * esp + up * y * t for x, y in ((-.5, -.4), (.5, -.4), (.5, .6), (-.5, .6))]); P.append(q); Nn.append([uni(uni(o) + np.array([0, .3, 0])) for o in (q - med) / ra]); T.append([(.003, .995), (.247, .995), (.247, .503), (.003, .503)]); L.append((.24 + .76 * fondo(q) ** 1.6 * (.8 + .2 * np.clip((q[:, 1] - med[1]) / ra[1], -1, 1))) * rng.uniform(.68, 1.15)); Q.append([[k0, k0 + 1, k0 + 2], [k0, k0 + 2, k0 + 3]]); k0 += 4
P, Nn, T, Q, L = (np.concatenate(x) for x in (P, Nn, T, Q, L)); L = np.repeat(L[:, None].clip(0, 1.1) / 1.1, 3, 1)
bufs = [P.astype('<f4'), Nn.astype('<f4'), T.astype('<f4'), L.astype('<f4'), Q.astype('<u2' if k0 < 65536 else '<u4').ravel()]; bv, ac, o, raw = [], [], 0, b''
for i, x in enumerate(bufs):
    by = x.tobytes(); bv.append({'buffer': 0, 'byteOffset': len(raw), 'byteLength': len(by), 'target': 34963 if i == 4 else 34962}); e = {'bufferView': i, 'componentType': 5126 if i < 4 else 5123, 'count': len(x), 'type': ('VEC3', 'VEC3', 'VEC2', 'VEC3', 'SCALAR')[i]}
    if i == 0: e.update(min=x.min(0).tolist(), max=x.max(0).tolist())
    ac.append(e); raw += by + b'\0' * (-len(by) % 4)
d.update(bufferViews=bv, accessors=ac, buffers=[{'byteLength': len(raw)}]); d['meshes'][0]['primitives'][0].update(attributes={'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2, 'COLOR_0': 3}, indices=4); d['meshes'][0]['extras'] = {'centros': cen.round(3).tolist()}
j = json.dumps(d, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(p, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(raw)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(raw), b'BIN\0') + raw); print('triángulos', len(Q), 'KB', os.path.getsize(p) // 1024)
