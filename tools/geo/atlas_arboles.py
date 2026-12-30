"""Une las imágenes de tools/blender/arboles.py en assets/real/arboles.webp. Uso: python atlas_arboles.py <carpeta_cache>"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
C = sys.argv[1]; B = C + '/arboles/horneado/'; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'real', 'arboles.webp')
A = np.zeros((1024, 2048, 4), np.uint8)
def celda(x, y, im):
    a = np.asarray(im.convert('RGBA').resize((512, 512), Image.LANCZOS)).copy(); al = a[..., 3]
    i = ndimage.distance_transform_edt(al < 140, return_distances=False, return_indices=True); a[..., :3] = a[..., :3][i[0], i[1]]  # color extendido: sin halos
    a[..., 3] = np.clip(al.astype(float) * 1.25, 0, 255); A[y:y + 512, x:x + 512] = a
for i, n in enumerate(('Lenga_0', 'Lenga_1', 'Abeto_0', 'Abeto_1')): celda(i * 512, 0, Image.open(B + n + '.png'))
for i, n in enumerate(('Lenga', 'Abeto')): celda(i * 512, 512, Image.open(B + n + '_rac.png'))
for i, n in enumerate(('tree_small_02/textures/tree_small_02_diff_1k.jpg', 'fir_sapling_medium/textures/fir_sapling_medium_branches_diff_1k.jpg')): celda(1024 + i * 512, 512, Image.open(C + '/arboles/' + n))
Image.fromarray(A).save(OUT, quality=88, exact=True, method=6); print('atlas', os.path.getsize(OUT) // 1024, 'KB; opacidad', [round((A[y:y + 512, x:x + 512, 3] > 128).mean(), 2) for y in (0, 512) for x in range(0, 2048, 512)])
