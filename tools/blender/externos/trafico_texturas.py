"""Texturas del tráfico: python3 trafico_texturas.py <carpeta textures> <carpeta de trabajo>
Pasa la pintura a gris (blanco = 0.6) y guarda dónde está en el canal R del mapa de rugosidad y metal."""
import sys
import numpy as np
from PIL import Image, ImageFilter
SRC, WORK = sys.argv[1:3]
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - 0.055)
for k in ['Body'] + [f'Body_{i}' for i in range(9)]:
    a = np.asarray(Image.open(f'{SRC}/{k}_baseColor.png').convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255
    mx, mn = a.max(2), a.min(2)
    M = ((mx - mn) / (mx + 1e-4) > .3) & (mx > .06) & (mx - mn > .04)
    m = np.asarray(Image.fromarray((M * 255).astype('uint8')).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(.6))).astype(np.float32) / 255
    L = lin(a); v = L.max(2)
    if M.any(): v = np.clip(v / np.percentile(v[M], 85), 0, 1.5) ** 0.6 * 0.6  # el original trae sombras muy marcadas: se suavizan
    c = L * (1 - m[..., None]) + np.clip(v, 0, 1)[..., None] * m[..., None]
    Image.fromarray((srgb(c) * 255).astype('uint8')).save(f'{WORK}/{k}_base.png')
    o = np.asarray(Image.open(f'{SRC}/{k}_metallicRoughness.png').convert('RGB').resize((1024, 1024), Image.LANCZOS)).copy()
    o[..., 0] = (m * 255).astype('uint8'); o[..., 1] = np.maximum(o[..., 1], 70)
    Image.fromarray(o).resize((512, 512), Image.LANCZOS).save(f'{WORK}/{k}_orm.png'); print(k, round(float(M.mean()), 2))
