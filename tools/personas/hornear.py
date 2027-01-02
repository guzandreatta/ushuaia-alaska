"""Low Detail Animated Crowd de Shahriar Shahrabi (CC BY 4.0): python3 -I hornear.py <scene.gltf> <carpeta_salida>
Calcula la caminata de cada persona en 36 cuadros y la guarda como matrices de huesos, así el juego dibuja muchas
personas con instancias y sin esqueletos. Salen gente.glb (mallas), y gente_huesos.bin (float16: persona, cuadro, hueso, 3x4)."""
import json, os, struct, sys
import numpy as np
src, out = sys.argv[1:3]; raiz = os.path.dirname(os.path.abspath(src)); J = json.load(open(src))
def archivo(uri):
    p = os.path.realpath(os.path.join(raiz, uri)); assert p.startswith(os.path.realpath(raiz) + os.sep), uri; return open(p, 'rb').read()
BUF = [archivo(b['uri']) for b in J['buffers']]; T = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def acc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; d = np.dtype(T[a['componentType']]); n = N[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or d.itemsize * n
    return np.ndarray((a['count'], n), d, BUF[v['buffer']], o, (st, d.itemsize)).copy()
def trs(t, r, s):
    x, y, z, w = r; M = np.eye(4); M[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(s); M[:3, 3] = t; return M
NO = J['nodes']; padre = {c: i for i, n in enumerate(NO) for c in n.get('children', [])}; AN = J['animations'][0]; can = {}
for c in AN['channels']:
    s = AN['samplers'][c['sampler']]; can.setdefault(c['target']['node'], {})[c['target']['path']] = (acc(s['input'])[:, 0], acc(s['output']).astype(float))
DUR = max(t[-1] for c in can.values() for t, _ in c.values())
def local(i, t):
    n = NO[i]
    if 'matrix' in n and i not in can: return np.array(n['matrix'], float).reshape(4, 4).T
    v = {'translation': n.get('translation', [0, 0, 0]), 'rotation': n.get('rotation', [0, 0, 0, 1]), 'scale': n.get('scale', [1, 1, 1])}
    for k, (ti, q) in can.get(i, {}).items():
        b = int(np.clip(np.searchsorted(ti, t, 'right'), 1, max(1, len(ti) - 1))); b = min(b, len(ti) - 1); a = max(0, b - 1); f = 0 if ti[b] == ti[a] else np.clip((t - ti[a]) / (ti[b] - ti[a]), 0, 1); x, y = q[a], q[b]
        if k == 'rotation' and x @ y < 0: y = -y
        r = x * (1 - f) + y * f; v[k] = r / np.linalg.norm(r) if k == 'rotation' else r
    return trs(v['translation'], v['rotation'], v['scale'])
def mundo(i, t, mem):
    if i not in mem: mem[i] = (mundo(padre[i], t, mem) if i in padre else np.eye(4)) @ local(i, t)
    return mem[i]
CU = 36; mems = [dict() for _ in range(CU)]; gente, huesos = [], []
for ni, n in enumerate(NO):
    if 'mesh' not in n or 'skin' not in n: continue
    sk = J['skins'][n['skin']]; ib = acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); pr = J['meshes'][n['mesh']]['primitives'][0]; at = pr['attributes']
    P, NR, UV, JO, WE, I = acc(at['POSITION']), acc(at['NORMAL']), acc(at['TEXCOORD_0']), acc(at['JOINTS_0']), acc(at['WEIGHTS_0']).astype(float), acc(pr['indices'])[:, 0]; WE /= WE.sum(1, keepdims=True)
    M = np.array([[mundo(j, DUR * c / CU, mems[c]) @ ib[k] for k, j in enumerate(sk['joints'])] for c in range(CU)])
    H = np.c_[P, np.ones(len(P))]; V = np.einsum('vk,cvkij,vj->cvi', WE, M[:, JO], H)[..., :3]  # posiciones por cuadro
    alto = (V[..., 1].max() - V[..., 1].min()); nom = [NO[j]['name'] for j in sk['joints']]; pie = [next(k for k, q in enumerate(nom) if p in q) for p in ('LeftFoot', 'RightFoot')]
    FP = [V[:, (JO[np.arange(len(P)), WE.argmax(1)] == k)].mean(1) for k in pie]; cad = V.mean(1); rel = FP[0] - cad; rng = rel.max(0) - rel.min(0); eje = 0 if rng[0] > rng[2] else 2
    bajo = FP[0][:, 1] < np.median(FP[0][:, 1]); d = np.diff(np.r_[rel[:, eje], rel[:1, eje]]); sent = -np.sign(d[bajo].mean())  # el pie apoyado va hacia atrás
    vel = abs(d[bajo].mean()) * CU / DUR; ce = [V[..., 0].mean(), V[..., 1].min(), V[..., 2].mean()]; fw = np.zeros(3); fw[eje] = sent
    R = np.eye(4); R[:3, :3] = np.array([np.cross(-fw, [0, 1, 0]) * -1, [0, 1, 0], -fw]); C = np.eye(4); C[:3, 3] = [-q for q in ce]; E = np.eye(4) * (1.72 / 1.8 if alto > 0 else 1); E[3, 3] = 1; G = E @ R @ C; M = G @ M
    print(len(gente), 'tri', len(I) // 3, 'vert', len(P), 'alto %.2f' % alto, 'eje', eje, 'sentido', sent, 'vel %.2f' % vel, 'deriva %.3f' % np.linalg.norm(cad[-1] - cad[0]), 'det %.2f' % np.linalg.det(R))
    gente.append((P, NR, UV, JO, WE, I)); huesos.append(M[:, :, :3, :])
H = np.array(huesos); print('matrices', H.shape, 'max', abs(H).max()); H.astype('<f2').tofile(os.path.join(out, 'gente_huesos.bin'))
b, vw, ac, me = b'', [], [], []
def poner(a, tipo, comp, blanco=34962, **k):
    global b
    b += b'\0' * (-len(b) % 4); vw.append({'buffer': 0, 'byteOffset': len(b), 'byteLength': a.nbytes, 'target': blanco}); b += a.tobytes(); ac.append({'bufferView': len(vw) - 1, 'componentType': comp, 'count': len(a), 'type': tipo, **k}); return len(ac) - 1
for k, (P, NR, UV, JO, WE, I) in enumerate(gente):
    w8 = np.round(WE * 255).astype(int); w8[np.arange(len(w8)), w8.argmax(1)] += 255 - w8.sum(1); n8 = np.c_[np.round(NR * 127), np.zeros(len(NR))].astype('i1')
    me.append({'name': f'persona{k}', 'primitives': [{'material': 0, 'indices': poner(I.astype('<u2'), 'SCALAR', 5123, 34963), 'attributes': {'POSITION': poner(P.astype('<f4'), 'VEC3', 5126, min=P.min(0).tolist(), max=P.max(0).tolist()), 'NORMAL': poner(NR.astype('<f4'), 'VEC3', 5126), 'TEXCOORD_0': poner(UV.astype('<f4'), 'VEC2', 5126), 'JOINTS_0': poner(JO.astype('u1'), 'VEC4', 5121), 'WEIGHTS_0': poner(w8.astype('u1'), 'VEC4', 5121, normalized=True)}}]})
img = archivo(J['images'][0]['uri']); b += b'\0' * (-len(b) % 4); vw.append({'buffer': 0, 'byteOffset': len(b), 'byteLength': len(img)}); b += img; b += b'\0' * (-len(b) % 4)
g = {'asset': {'version': '2.0', 'extras': J['asset'].get('extras', {})}, 'scene': 0, 'scenes': [{'nodes': list(range(len(me)))}], 'nodes': [{'mesh': k, 'name': m['name']} for k, m in enumerate(me)], 'meshes': me, 'accessors': ac, 'bufferViews': vw, 'buffers': [{'byteLength': len(b)}], 'images': [{'bufferView': len(vw) - 1, 'mimeType': 'image/jpeg'}], 'textures': [{'source': 0}], 'materials': [{'name': 'Gente', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.85}}]}
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(os.path.join(out, 'gente.glb'), 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(b)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(b), b'BIN\0') + b)
