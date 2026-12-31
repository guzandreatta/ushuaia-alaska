"""Textura de la estación: python3 estacion_textura.py <None_baseColor.png> <salida.png>
Cambia la marca real del modelo por una inventada, "LENGA". Las medidas están en píxeles de la imagen original (1024) dada vuelta."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
src, out = sys.argv[1:3]
K = 2
VERDE, AMBAR, CREMA, GRIS = (18, 74, 60), (240, 165, 36), (246, 242, 230), (192, 192, 192)
a = np.asarray(Image.open(src).convert('RGB').transpose(Image.FLIP_TOP_BOTTOM)).astype(np.float32)
azul = np.array([0, 36, 107], np.float32)
t = np.clip((a[..., 0:1] - 0) / 255, 0, 1)  # azul → blanco: el rojo indica cuánto blanco hay
m = (a[..., 2] > a[..., 0] + 25) & (np.abs(a - (azul + t * (255 - azul))).max(2) < 60)
a[m] = (np.array(VERDE) + t * (np.array(CREMA, np.float32) - np.array(VERDE)))[m]
im = Image.fromarray(a.clip(0, 255).astype('uint8')).resize((1024 * K, 1024 * K), Image.LANCZOS)
d = ImageDraw.Draw(im)
F = lambda s: ImageFont.truetype('/System/Library/Fonts/Avenir Next.ttc', int(s * K), index=8)
caja = lambda x0, y0, x1, y1, c: d.rectangle((x0 * K, y0 * K, x1 * K - 1, y1 * K - 1), fill=c)


def texto(s, x, y, alto, c, ancho=None):
    f = F(alto)
    if ancho:
        while d.textlength(s, font=f) > ancho * K: alto *= 0.95; f = F(alto)
    d.text((x * K, y * K), s, font=f, fill=c, anchor='mm')


def hoja(x, y, r, c, vena):  # hoja de lenga: óvalo de borde ondulado con nervaduras
    p = []
    for i in range(121):
        g = i / 120 * 2 * np.pi; q = 1 + 0.05 * np.cos(14 * g); u, v = 0.68 * r * np.sin(g) * q, -r * np.cos(g) * q
        p.append(((x + u * 0.87 - v * 0.5) * K, (y + u * 0.5 + v * 0.87) * K))
    d.polygon(p, fill=c); G = lambda u, v: ((x + u * 0.87 - v * 0.5) * K, (y + u * 0.5 + v * 0.87) * K); w = max(1, int(r * 0.07 * K))
    d.line([G(0, -r * 0.8), G(0, r * 1.3)], fill=vena, width=w)
    for k in (-0.4, 0, 0.4):
        for s in (-1, 1): d.line([G(0, (k + 0.22) * r), G(s * 0.46 * r, (k - 0.08) * r)], fill=vena, width=max(1, int(w * 0.7)))


def vertical(s, x0, y0, x1, y1, alto):  # texto girado, como en el original
    q = Image.new('RGB', (int((y1 - y0) * K), int((x1 - x0) * K)), VERDE); e = ImageDraw.Draw(q)
    e.text((q.width / 2, q.height / 2), s, font=F(alto), fill=CREMA, anchor='mm'); im.paste(q.rotate(90, expand=True), (int(x0 * K), int(y0 * K)))


# marca del alero, cartel de los surtidores y tótem
caja(521, 52, 677, 100, VERDE); texto('LENGA', 599, 76, 40, CREMA)
caja(765, 18, 969, 233, VERDE); hoja(867, 88, 54, AMBAR, VERDE); texto('LENGA', 880, 191, 34, CREMA, 100); caja(765, 215, 969, 233, AMBAR)
caja(715, 473, 871, 912, VERDE); hoja(793, 556, 58, AMBAR, VERDE); texto('LENGA', 793, 644, 42, CREMA, 138)
caja(715, 671, 871, 718, CREMA); texto('NAFTA · GASOIL', 793, 694, 18, VERDE, 140); texto('PARADOR', 793, 746, 26, AMBAR, 138); texto('CAFÉ · BAÑOS', 793, 800, 18, CREMA, 138)
caja(715, 821, 871, 868, AMBAR); texto('ABIERTO 24 H', 793, 844, 20, VERDE, 138)
# alero: franja recta
caja(6, 288, 408, 431, VERDE); caja(6, 321, 408, 329, AMBAR)
# local
caja(408, 303, 651, 479, VERDE); caja(330, 431, 408, 479, VERDE); texto('PARADOR', 528, 397, 44, AMBAR, 180)
# precios y surtidor
caja(251, 70, 457, 255, CREMA); caja(272, 86, 437, 124, VERDE); texto('LENGA', 354, 105, 26, AMBAR)
for y, s in ((145, 'SÚPER'), (182, 'GASOIL'), (222, 'PREMIUM')): texto(s, 354, y, 26, VERDE); caja(251, y + 20, 457, y + 21.5, GRIS)
caja(79, 568, 111, 578, CREMA); texto('SÚPER', 95, 573, 8, VERDE); caja(231, 568, 261, 578, CREMA); texto('GASOIL', 246, 573, 8, VERDE)
caja(140, 736, 198, 800, (255, 255, 255)); hoja(169, 758, 17, VERDE, CREMA); texto('LENGA', 169, 789, 13, VERDE)
# carteles chicos
caja(674, 256, 767, 471, VERDE); caja(316, 628, 502, 738, VERDE); caja(403, 744, 483, 1016, VERDE); hoja(442, 790, 24, AMBAR, VERDE); vertical('Aire y agua', 420, 830, 465, 1010, 26)
im.transpose(Image.FLIP_TOP_BOTTOM).save(out)
