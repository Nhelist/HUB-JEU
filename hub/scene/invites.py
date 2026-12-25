# Les trois autres joueurs, assis : un sac de toile, un capuchon vide, une tête bandée.
# python invites.py : calcule leurs formes dans out/. Repère : la chaise est en (0, 0), le sol en z = 0, ils regardent vers -y.
import os, sys
D = os.path.dirname(os.path.abspath(__file__)) + '/'
sys.argv = sys.argv[:1]; sys.path.insert(0, D + '../../maquettes/arriere-salle/scene'); os.chdir(D + 'out')
import numpy as np
from sculpture import cap, ell, smin, ns, fb, mesh

f32 = lambda *a: np.array(a, np.float32)


def corps(p, v):
    """Manteau : buste, bras posés sur la table, cuisses. `v` change la pose de chacun."""
    d = ell(p, (0, .04, .80), (.185, .135, .34)); d = smin(d, cap(p, (-.17, .04, 1.07 - .02 * (v == 1)), (.17, .04, 1.07 + .015 * (v == 2)), .080, .080), .10)
    d = smin(d, cap(p, (0, .03, 1.08), (0, .0, 1.20), .070, .055), .05)
    for s in (-1, 1):
        av = -.46 + (.07 if v == 0 and s > 0 else 0) + (.10 if v == 2 and s < 0 else 0); dedans = .05 if v == 1 else .13
        b = smin(cap(p, (.225 * s, .04, 1.05), (.285 * s, -.13, .87), .066, .054), cap(p, (.285 * s, -.13, .87), (dedans * s, av, .835), .052, .040), .03)
        d = np.minimum(smin(d, b, .05), smin(d, cap(p, (.10 * s, 0, .54), (.12 * s, -.40, .54), .095, .075), .06)); d = smin(d, cap(p, (.12 * s, -.40, .52), (.12 * s, -.42, .04), .066, .05), .04)
    pli = np.sin(p[..., 0] * 46 + p[..., 2] * 30 + 14 * ns(p, 5)) * .5 + np.sin(p[..., 2] * 60 - p[..., 0] * 22 + 16 * ns(p + 5, 4)) * .4
    return d + .006 * pli * np.clip(.4 + 2 * ns(p, 3), 0, 1) + .010 * fb(p, 11, 4)


def mains(p, v):
    d = np.full(p.shape[:-1], 9., np.float32)
    for s in (-1, 1):
        av = -.46 + (.07 if v == 0 and s > 0 else 0) + (.10 if v == 2 and s < 0 else 0); x = (.05 if v == 1 else .13) * s; m = ell(p, (x * .96, av - .055, .815), (.040, .055, .020))
        for i in range(4): u = x * .96 + (i - 1.5) * .019; m = smin(m, smin(cap(p, (u, av - .09, .818), (u * 1.02, av - .135, .822), .0105, .0095), cap(p, (u * 1.02, av - .135, .822), (u * 1.03, av - .165, .800), .0095, .0075), .004), .010)
        m = smin(m, cap(p, (x * .96 - .035 * s, av - .05, .812), (x * .96 - .055 * s, av - .10, .800), .012, .009), .012); d = np.minimum(d, m)
    return d + .003 * fb(p, 40, 3)


def toile(p):                                                  # sac noué au cou
    d = ell(p, (.005, -.015, 1.335), (.118, .128, .160)); d = smin(d, cap(p, (0, 0, 1.24), (0, .01, 1.12), .070, .115), .05)
    for s in (-1, 1): d = smin(d, cap(p, (.055 * s, 0, 1.45), (.120 * s, .01, 1.515), .035, .010), .05)
    a = np.arctan2(p[..., 1], p[..., 0]); cou = np.exp(-((p[..., 2] - 1.19) / .05)**2)
    return d + cou * (.018 + .007 * np.sin(a * 19 + 5 * ns(p, 6))) + .009 * np.sin(p[..., 2] * 55 + 18 * ns(p, 5)) * np.clip(ns(p + 2, 4) + .3, 0, 1) + .008 * fb(p, 12, 4)


def capuche(p):
    d = ell(p, (0, .015, 1.32), (.150, .165, .185)); d = smin(d, cap(p, (0, .06, 1.22), (0, .05, 1.08), .13, .17), .07); d = smin(d, cap(p, (0, .06, 1.46), (.01, .13, 1.49), .06, .02), .06)
    d = np.maximum(d, -ell(p, (0, -.115, 1.305), (.098, .165, .135)))
    return d + .008 * np.sin(p[..., 0] * 50 + 16 * ns(p, 5)) * np.clip(ns(p, 4) + .4, 0, 1) + .008 * fb(p, 11, 4)


def bandee(p):
    d = ell(p, (0, -.01, 1.335), (.100, .118, .145)); d = smin(d, cap(p, (0, -.04, 1.26), (0, -.055, 1.245), .062, .055), .05); d = smin(d, cap(p, (0, .02, 1.25), (0, .03, 1.10), .056, .062), .03)
    z = p[..., 2]; t = np.minimum(np.abs(np.sin((z + .30 * p[..., 0] + .05 * ns(p, 4)) * 78)), np.abs(np.sin((z - .42 * p[..., 0] + .04 * ns(p + 3, 4)) * 64)))
    d = d - .006 * t - .004; d = np.maximum(d, -ell(p, (.004, -.135, 1.262), (.040, .050, .020))); d = np.maximum(d, -ell(p, (-.040, -.130, 1.352), (.021, .040, .014)))
    return d + .005 * fb(p, 16, 4)


for v, tete in enumerate((toile, capuche, bandee)):
    mesh(f'invite{v}', lambda p, v=v: corps(p, v), (-.42, -.60, .0), (.42, .30, 1.30), .010)
    mesh(f'main{v}', lambda p, v=v: mains(p, v), (-.24, -.68, .77), (.24, -.30, .87), .004)
    mesh(f'tete{v}', tete, (-.26, -.24, .98), (.26, .32, 1.60), .006)
