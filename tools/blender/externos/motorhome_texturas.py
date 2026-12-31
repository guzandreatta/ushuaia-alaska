"""Texturas del motorhome: python3 motorhome_texturas.py <carpeta textures> <carpeta de trabajo> <assets/models>
Necesita numpy y Pillow. Deja la pintura en gris neutro y una máscara (R carrocería, G franjas) para teñirla en el juego."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC, WORK, OUT = sys.argv[1:4]
N = 2048
load = lambda n, m='RGB', s=N: Image.open(f'{SRC}/{n}').convert(m).resize((s, s), Image.LANCZOS)
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - 0.055)
base = load('gmc_exterior_dif.png')
d = ImageDraw.Draw(base)
d.rectangle([int(v * N / 1000) for v in (207, 214, 226, 257)], fill=(26, 26, 28))  # insignia de la parrilla
a = np.asarray(base).astype(np.float32) / 255
mx, mn = a.max(2), a.min(2); s = (mx - mn) / (mx + 1e-4); r, g, b = a[..., 0], a[..., 1], a[..., 2]
hue = 60 * (g - b) / (mx - mn + 1e-4); calido = (r >= g) & (g >= b)
A = calido & (s > .5) & (hue > 16) & (hue < 48) & (mx > .13)
B = calido & (s > .12) & (s <= .5) & (mx > .68) & (hue > 30) & (hue < 60)
fuera = Image.new('L', (N, N), 0); d = ImageDraw.Draw(fuera)  # faros, luces de giro y patente no se pintan
for q in ((112, 34, 156, 50), (388, 672, 471, 832), (493, 812, 766, 854), (448, 853, 468, 892), (797, 90, 884, 176), (6, 893, 28, 934), (245, 893, 267, 934)):
    d.rectangle([int(v * N / 1000) for v in q], fill=255)
f = np.asarray(fuera) > 0; A &= ~f; B &= ~f
suave = lambda m: np.asarray(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.7))).astype(np.float32) / 255
mA, mB = suave(A), suave(B)
L = lin(a); lum = L @ np.array([.2126, .7152, .0722], np.float32)
rA, rB = np.median(lum[A]), np.median(lum[B])
k = np.clip(mA + mB, 0, 1)[..., None]
neutro = np.where((mA >= mB)[..., None], (lum / rA)[..., None], (lum / rB)[..., None]) * 0.6  # 0.6: margen para los brillos; el juego lo compensa
c = L * (1 - k) + np.clip(neutro, 0, 1) * k
Image.fromarray((srgb(c) * 255).astype('uint8')).save(f'{WORK}/base.png')
m = np.zeros((N, N, 3), np.float32); m[..., 0] = mA; m[..., 1] = mB
Image.fromarray((m * 255).astype('uint8')).resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/motorhome_mascara.png', optimize=True)
sp = np.asarray(load('gmc_exterior_spc.jpg', 'L', 1024)).astype(np.float32) / 255
rs = lambda q: np.asarray(Image.fromarray((np.clip(q, 0, 1) * 255).astype('uint8')).resize((1024, 1024))).astype(np.float32) / 255
kk, sat, val = rs(k[..., 0]), rs(s), rs(mx)
metal = np.clip((val - .3) / .25, 0, 1) * (sat < .12) * (1 - kk) * (1 - rs(f.astype(np.float32)))
orm = np.stack([np.ones_like(sp), np.clip(.92 - .52 * sp, .25, 1) * (1 - metal * .35), metal * .85], 2)
Image.fromarray((orm * 255).astype('uint8')).save(f'{WORK}/orm.png')
load('378a17f0c925492aa9d0ca3f6aa9b2ec.jpeg', 'RGB', 1024).save(f'{WORK}/luces.png')
