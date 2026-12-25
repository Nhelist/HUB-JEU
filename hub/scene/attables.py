# Les mêmes joueurs que dans la cave, mais avec des avant-bras qui bougent : ils prennent une carte, un gobelet, un fusil.
# python attables.py : calcule leurs formes dans out/. Même repère que invites.py ; le coude est le pivot.
import os, sys
D = os.path.dirname(os.path.abspath(__file__)) + '/'
sys.argv = sys.argv[:1]; sys.path.insert(0, D + '../../maquettes/arriere-salle/scene'); os.chdir(D + 'out')
import numpy as np
from sculpture import cap, ell, smin, ns, fb, mesh

COUDE = (.285, -.13, .87)


def fin(v, s):
    """Où repose le poignet de chacun : personne ne se tient pareil."""
    return (.05 if v == 1 else .13) * s, -.46 + (.07 if v == 0 and s > 0 else 0) + (.10 if v == 2 and s < 0 else 0)


def tissu(p):
    pli = np.sin(p[..., 0] * 46 + p[..., 2] * 30 + 14 * ns(p, 5)) * .5 + np.sin(p[..., 2] * 60 - p[..., 0] * 22 + 16 * ns(p + 5, 4)) * .4
    return .006 * pli * np.clip(.4 + 2 * ns(p, 3), 0, 1) + .010 * fb(p, 11, 4)


def buste(p, v):
    d = ell(p, (0, .04, .80), (.185, .135, .34)); d = smin(d, cap(p, (-.17, .04, 1.07 - .02 * (v == 1)), (.17, .04, 1.07 + .015 * (v == 2)), .080, .080), .10)
    d = smin(d, cap(p, (0, .03, 1.08), (0, .0, 1.20), .070, .055), .05)
    for s in (-1, 1):
        d = smin(d, cap(p, (.225 * s, .04, 1.05), (.285 * s, -.13, .87), .066, .055), .05)
        d = smin(d, cap(p, (.10 * s, 0, .54), (.12 * s, -.40, .54), .095, .075), .06)
    return d + tissu(p)


def manche(p, v, s):
    x, y = fin(v, s); a = np.array(COUDE) * (s, 1, 1); b = np.array((x, y, .835)); c = a + (b - a) * .90
    d = cap(p, a, c, .053, .044); e = p - c; n = (b - a) / np.linalg.norm(b - a); le = (e * n).sum(-1)
    ourlet = np.exp(-((le + .008) / .010)**2) * .006                                        # bord de manche, creux au bout
    d = d - ourlet; return np.maximum(d, -cap(p, c + n * .030, c + n * .08, .034, .036)) + tissu(p) * .8


def main(p, v, s):
    x, av = fin(v, s); m = smin(ell(p, (x * .96, av - .055, .815), (.040, .055, .020)), cap(p, (x * 1.12, av + .055, .834), (x * .98, av - .02, .822), .026, .027), .025)
    for i in range(4):
        u = x * .96 + (i - 1.5) * .019; l = (.0, .012, .008, -.010)[i if s > 0 else 3 - i]
        m = smin(m, smin(cap(p, (u, av - .09, .818), (u * 1.02, av - .135 - l, .826), .0105, .0095), cap(p, (u * 1.02, av - .135 - l, .826), (u * 1.03, av - .165 - l, .801), .0095, .0075), .004), .010)
    m = smin(m, cap(p, (x * .96 - .035 * s, av - .05, .812), (x * .96 - .055 * s, av - .10, .800), .012, .009), .012)
    return m + .003 * fb(p, 40, 3)


def sang(p, v):
    """Ce qui a coulé du cou sur les épaules : une peau très fine, posée sur les vêtements."""
    a = np.arctan2(p[..., 0], -p[..., 1] + .03); loin = np.hypot(p[..., 0], p[..., 1] - .02)
    bas = 1.03 - .13 * np.clip(np.sin(a * 5 + v * 2 + 5 * ns(p * (1, 1, .1), 4)) + .4, 0, 1.4) - .10 * np.clip(np.sin(a * 11 + v + 4 * ns(p * (1, 1, .1), 7)), 0, 1)
    return np.maximum(buste(p, v) - .0045 - .003 * ns(p, 30), smin(bas - p[..., 2], loin - .19 - .05 * ns(p, 8), .02))


def moignon(p, v):
    """Ce qui reste du cou."""
    a = np.arctan2(p[..., 1] - .01, p[..., 0]); haut = 1.185 + .030 * np.sin(a * 3 + v * 2) + .022 * np.sin(a * 7 + v) + .05 * ns(p, 16)
    d = cap(p, (0, .03, 1.05), (0, .005, 1.24), .072, .062); d = np.maximum(d, p[..., 2] - haut); d = np.maximum(d, -ell(p, (0, .0, 1.225), (.044, .044, .058)))
    d = smin(d, cap(p, (0, .022, 1.10), (.003, .020, 1.200), .021, .019), .008)                      # la gorge
    d = np.maximum(d, -cap(p, (.003, -.022, 1.12), (.003, -.026, 1.25), .010, .012))
    for i in range(6): t = i * 1.05 + v; q = np.array((.055 * np.cos(t), .01 + .055 * np.sin(t), 1.20)); d = smin(d, cap(p, q, q + (.018 * np.cos(t), .018 * np.sin(t), .012 + .018 * (i % 3)), .010, .002), .014)
    return d + .006 * fb(p, 24, 4) + .004 * np.abs(ns(p, 45))


def vertebre(p, v):
    d = cap(p, (0, .024, 1.12), (.004, .022, 1.232), .0155, .0145); d = smin(d, cap(p, (-.030, .034, 1.205), (.030, .034, 1.208), .006, .006), .010); d = smin(d, cap(p, (0, .03, 1.21), (0, .060, 1.216), .007, .004), .008)
    return np.maximum(d, p[..., 2] - 1.228 - .02 * ns(p, 22)) + .003 * fb(p, 30, 3)


for v in range(3):
    mesh(f'sang{v}', lambda p, v=v: sang(p, v), (-.27, -.24, .74), (.27, .26, 1.16), .006)
    mesh(f'moignon{v}', lambda p, v=v: moignon(p, v), (-.11, -.10, 1.06), (.11, .13, 1.28), .0026)
    mesh(f'vertebre{v}', lambda p, v=v: vertebre(p, v), (-.05, -.01, 1.10), (.05, .08, 1.26), .0026)
    mesh(f'buste{v}', lambda p, v=v: buste(p, v), (-.42, -.52, .40), (.42, .30, 1.30), .010)
    for c, s in (('D', 1), ('G', -1)):
        x0, x1 = sorted((-.03 * s, .37 * s))
        mesh(f'manche{v}{c}', lambda p, v=v, s=s: manche(p, v, s), (x0, -.56, .74), (x1, -.05, .96), .006)
        mesh(f'paume{v}{c}', lambda p, v=v, s=s: main(p, v, s), (x0 - .02, -.70, .77), (x1, -.30, .88), .004)
