"""Genera assets/real/desgaste.jpg, repetible: R = grietas (0 = grieta), G = manchas, B = grano fino. Uso: python tools/geo/desgaste.py"""
import os
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage
N = 1024; rng = np.random.default_rng(11); f = np.fft.fftfreq(N) * N; K = np.hypot(*np.meshgrid(f, f)); K[0, 0] = 1
def ruido(p, a=0, b=1e9):  # ruido periódico con espectro 1/k^p entre las frecuencias a y b
    h = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * K ** -p * (K >= a) * (K <= b)).real; return (h - h.mean()) / h.std()
y, x = np.mgrid[:N, :N].astype(float)
def grietas(n, ancho, temblor):
    P = rng.random((n, 2)) * N; T = cKDTree(P, boxsize=N); q = np.dstack([x + ruido(1.6, 2) * temblor, y + ruido(1.6, 2) * temblor]) % N
    d, _ = T.query(q.reshape(-1, 2), k=2); return np.clip((d[:, 1] - d[:, 0]).reshape(N, N) / ancho, 0, 1)
zona = np.clip(ruido(1.7, 1, 40) * 0.8 + 0.1, 0, 1); fino = np.clip(ruido(1.7, 1, 40) - 0.7, 0, 1)
g = np.minimum(1 - (1 - grietas(14, 3.2, 20)) * zona, 1 - (1 - grietas(420, 3.0, 9)) * fino)
norm = lambda h, s: np.clip(h * s + 0.5, 0, 1)
im = np.dstack([ndimage.gaussian_filter(g, 0.6, mode='wrap'), norm(ruido(1.5, 1, 200), 0.2), norm(ruido(0.5, 30), 0.2)])
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'real', 'desgaste.png')
Image.fromarray((im * 255).astype(np.uint8)).quantize(256).convert('RGB').save(out.replace('.png', '.jpg'), quality=86)
