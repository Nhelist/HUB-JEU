"""Après cuire.py lieu : quelques points des invités restent noirs (pris dans l'ombre d'un pli, ou jamais éclairés), et font des taches nettes sur les manches.
On les remplace par la couleur du point éclairé le plus proche. À passer une seule fois après chaque calcul : python retouche.py lieu"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

def lieu():
    for i in range(3):
        f = f'../public/lieu/invite{i}.webp'
        a = np.asarray(Image.open(f).convert('RGB')).astype(np.float32); s = a.shape[0]
        if i == 0:                                    # toute sa manche gauche est dans l'ombre : on la remonte au ton de l'autre
            z = a[int(.78 * s):, int(.885 * s):int(.965 * s)]; sombre = (z.max(2) > 14) & (z.max(2) < 60)
            z[sombre] = (np.array([82, 75, 58], np.float32) * np.clip(0.72 + z.mean(2, keepdims=True) / 90, 0.8, 1.15))[sombre]
        if i == 1:                                    # le dessus de son avant-bras est coupé net entre l'ombre et la lampe : on adoucit l'ombre
            z = a[int(.43 * s):int(.53 * s), int(.40 * s):int(.54 * s)]; m = z.max(2, keepdims=True); z *= np.where((m > 14) & (m < 84), (0.42 * m + 48.7) / np.maximum(m, 1), 1)
        trou = nd.binary_dilation(a.max(2) < 16, iterations=1)
        loin, (y, x) = nd.distance_transform_edt(trou, return_indices=True)
        b = a[y, x]; doux = nd.gaussian_filter(b, (2, 2, 0)); m = trou & (loin < 40)
        a[m] = doux[m]
        Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(f, quality=90, method=6)

def tablee():
    """Après cuire.py tablee : sous l'écharpe, le manteau est resté noir, et on le voit quand la tête tourne. On y prolonge le tissu, un peu assombri."""
    for i, (x0, y0, x1, y1) in ((0, (.36, .86, .52, 1)), (1, (.13, .78, .36, 1))):
        for nom, seuil in ((f'buste{i}', 26), (f'buste{i}_v', 90)):
            f = f'../public/tablee/{nom}.webp'
            a = np.asarray(Image.open(f).convert('RGB')).astype(np.float32); s = a.shape[0]
            z = a[int(y0 * s):int(y1 * s), int(x0 * s):int(x1 * s)]
            trou = nd.binary_dilation(z.max(2) < seuil, iterations=max(1, s // 256))
            loin, (y, x) = nd.distance_transform_edt(trou, return_indices=True)
            doux = nd.gaussian_filter(z[y, x], (s / 90, s / 90, 0)) * np.clip(1 - loin / (s * .5), .8, 1)[..., None]
            z[trou] = doux[trou]
            Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(f, quality=90, method=6)

{'lieu': lieu, 'tablee': tablee}[sys.argv[1]]()
