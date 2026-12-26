# La main nue du joueur et des personnages, ouverte et presque à plat pour que chaque doigt se plie bien.
# python mains.py : écrit ../public/mains/main.json (formes, couleurs, articulations). Pas besoin de Blender.
# Main droite. x : vers le bout des doigts ; y : le dos de la main ; z : vers l'auriculaire. Origine : le poignet. En mètres.
import base64, json, os, sys
D = os.path.dirname(os.path.abspath(__file__)) + '/'
sys.argv = sys.argv[:1]; sys.path.insert(0, D + '../../maquettes/arriere-salle/scene')
import numpy as np
from skimage.measure import marching_cubes
from sculpture import cap, ell, smin, ns, fb

A = lambda *p: np.array(p, np.float32)


def chaine(k, angle, longueurs):
    """Les articulations d'un doigt : la base, deux plis, le bout. Il retombe un peu, comme une main molle."""
    p, l, pente = A(*k), [A(*k)], 0.05
    for n in longueurs:
        p = p + n * A(np.cos(pente) * np.cos(angle), -np.sin(pente), np.cos(pente) * np.sin(angle)); l.append(p); pente += .09
    return l


DOIGTS = [
    [A(.024, -.008, -.024), A(.060, -.018, -.050), A(.088, -.024, -.066), A(.110, -.027, -.076)],       # pouce
    chaine((.090, .001, -.028), -.10, (.045, .027, .021)),
    chaine((.095, .003, -.007), -.01, (.049, .031, .022)),
    chaine((.090, .001, .013), .08, (.045, .029, .021)),
    chaine((.080, -.003, .031), .19, (.035, .021, .019)),
]
RAYONS = [(.0145, .0112, .0100, .0080), (.0105, .0088, .0078, .0064), (.0108, .0090, .0080, .0065), (.0103, .0086, .0076, .0062), (.0090, .0074, .0066, .0054)]


def main(p):
    d = ell(p, (.048, -.003, .003), (.054, .0145, .040)); d = smin(d, cap(p, (-.07, .000, .003), (.012, -.001, .003), .0235, .024), .022)
    d = smin(d, ell(p, (.045, -.012, .028), (.036, .013, .013)), .014)                                                       # le bord de la paume
    for i, (l, r) in enumerate(zip(DOIGTS, RAYONS)):
        f = cap(p, l[0], l[1], r[0], r[1] * .92)
        for j in (1, 2): f = smin(f, cap(p, l[j], l[j + 1], r[j] * .93, r[j + 1]), .003)
        for j in (1, 2): f = smin(f, np.linalg.norm(p - l[j] - A(0, .0012, 0), axis=-1) - r[j] * 1.07, .005)                # les os se voient
        f = np.minimum(f, 1)
        d = smin(d, f, .016 if i == 0 else .0055)
        if i:
            d = smin(d, np.linalg.norm(p - l[0] - A(-.001, .0065, 0), axis=-1) - r[0] * .62, .008)                           # phalange
            d = smin(d, cap(p, l[0] + A(-.002, .0105, 0), A(.012, .0155, .006 * (i - 2.3)), .0022, .0016), .006)             # tendon
    veine = np.abs(ns(p, 34)); d = d - .0009 * np.exp(-(veine / .03)**2) * np.clip(p[..., 1] * 120, 0, 1)
    for a, b in (((.030, -.022, -.018), (.074, -.020, .004)), ((.066, -.020, .034), (.082, -.020, -.012))):                  # plis de la paume
        d = d + .0016 * np.exp(-(cap(p, a, b, 0, 0) / .0022)**2)
    for l, r in zip(DOIGTS, RAYONS):
        for j in (1, 2):
            u = (l[j + 1] - l[j - 1]); u = u / np.linalg.norm(u); le = (p - l[j]) @ u; pres = np.exp(-(np.linalg.norm(p - l[j], axis=-1) / (r[j] * 1.7))**4)
            d = d + pres * .0007 * (np.exp(-(le / .0010)**2) + .7 * np.exp(-((le - .0028) / .0009)**2) + .6 * np.exp(-((le + .0030) / .0009)**2))
    return d + .0010 * fb(p, 60, 3)


def ongles(p):
    d = np.full(p.shape[:-1], 1., np.float32)
    for l, r in zip(DOIGTS, RAYONS):
        u = l[3] - l[2]; u = u / np.linalg.norm(u); haut = A(0, 1, 0) if l is not DOIGTS[0] else A(.25, .85, -.45); haut = haut - (haut @ u) * u; haut = haut / np.linalg.norm(haut); c = np.cross(u, haut)
        q = p - (l[3] + u * .0005 + haut * r[3] * .72); a, b, e = q @ u, q @ c, q @ haut
        d = np.minimum(d, np.maximum(np.maximum(np.abs(a) - .0068, np.abs(b) - r[3] * .74), np.abs(e + 60 * b * b) - .0014))
    return d


def manche(p):
    d = cap(p, (-.40, .0, .003), (-.040, .0, .003), .060, .040); pli = np.sin(p[..., 0] * 95 + 22 * ns(p, 7)) * .5 + np.sin(p[..., 0] * 60 + p[..., 2] * 90 + 20 * ns(p + 5, 5)) * .5
    d = d - .004 * np.exp(-((p[..., 0] + .040) / .007)**2); d = d + .0045 * pli * np.clip(.5 + 2 * ns(p, 5), 0, 1)
    d = np.maximum(d, p[..., 0] + .030 + .003 * ns(p, 40)); return np.maximum(d, -cap(p, (-.075, 0, .003), (.02, 0, .003), .0325, .0350)) + .004 * fb(p, 16, 4)


def maille(fn, lo, hi, v):
    ax = [np.arange(l, h, v, dtype=np.float32) for l, h in zip(lo, hi)]; p = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    d = np.concatenate([fn(q) for q in np.array_split(p, 6)], 0); vs, f, _, _ = marching_cubes(d, 0, spacing=(v,) * 3); vs = vs.astype(np.float32) + A(*lo); f = f[:, ::-1]
    if np.einsum('ij,ij->', vs[f[:, 0]].astype(float), np.cross(vs[f[:, 1]], vs[f[:, 2]])) < 0: f = f[:, ::-1]
    e = .0012; n = np.stack([fn(vs + e * A(*u)) - fn(vs - e * A(*u)) for u in np.eye(3)], -1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    creux = np.clip(np.mean([fn(vs + n * k) / k for k in (.004, .009, .018)], 0), 0, 1)
    return vs, f, n, creux


def peindre_main(v, n, creux):
    b = lambda f, o=4, s=0: fb(v + s, f, o); t = np.clip(.5 + 1.6 * b(22), 0, 1)[:, None]
    c = A(.300, .175, .115) * (1 - t) + A(.390, .265, .185) * t
    rouge = np.zeros(len(v))
    for l, r in zip(DOIGTS, RAYONS):
        for j in (0, 1, 2, 3): rouge = np.maximum(rouge, np.exp(-(np.linalg.norm(v - l[j], axis=1) / (r[j] * 1.5))**2))
    c = c * (1 - .42 * rouge[:, None]) + A(.300, .085, .055) * .42 * rouge[:, None]
    veine = np.exp(-(np.abs(ns(v, 34)) / .03)**2) * np.clip(v[:, 1] * 120, 0, 1); c = c * (1 - .28 * veine[:, None] * A(1, .5, .3))
    sale = np.clip(3.2 * b(38, 5, 3) - .25, 0, 1) * .75 + np.clip(1 - creux * 1.6, 0, 1) * .8; c = c * (1 - np.clip(sale, 0, .88)[:, None]) + A(.030, .017, .009) * np.clip(sale, 0, .88)[:, None]
    croute = np.clip(8 * (b(26, 4, 9) - .235), 0, 1)[:, None]; c = c * (1 - croute) + A(.085, .010, .006) * croute
    on = np.clip(.5 - ongles(v) / .0010, 0, 1)[:, None]; bord = np.clip(.5 + 2.2 * b(90, 2, 5), 0, 1)[:, None]; c = c * (1 - on) + (A(.150, .105, .060) * bord + A(.035, .020, .010) * (1 - bord)) * on
    return c * (.35 + .65 * creux[:, None])


def peindre_manche(v, n, creux):
    t = np.clip(.5 + 2 * fb(v, 30, 4), 0, 1)[:, None]; c = A(.040, .038, .030) * (1 - t) + A(.085, .078, .060) * t
    s = np.clip(6 * (fb(v + 4, 14, 4) - .12), 0, 1)[:, None] * .8; c = c * (1 - s) + A(.050, .008, .005) * s
    return c * (.30 + .70 * creux[:, None])


b64 = lambda a: base64.b64encode(a.tobytes()).decode()
sortie = dict(echelle=1 / 60000, doigts=[[[round(float(x), 5) for x in p] for p in l] for l in DOIGTS], rayons=RAYONS)
for nom, fn, lo, hi, pas, peindre in (('main', lambda p: np.minimum(main(p), smin(ongles(p), main(p), .0006)), (-.075, -.055, -.100), (.215, .040, .070), .0021, peindre_main), ('manche', manche, (-.42, -.09, -.09), (-.015, .09, .09), .0048, peindre_manche)):
    v, f, n, cr = maille(fn, lo, hi, pas); c = peindre(v, n, cr); print(nom, len(v), len(f))
    assert len(v) < 65536 and np.abs(v).max() < .54
    sortie[nom] = dict(v=b64(np.round(v * 60000).astype('<i2')), n=b64(np.round(n * 127).astype('i1')), c=b64(np.round(np.clip(c, 0, 1)**(1 / 2.2) * 255).astype('u1')), f=b64(f.astype('<u2')))
open(D + '../public/mains/main.json', 'w').write(json.dumps(sortie, separators=(',', ':')))
