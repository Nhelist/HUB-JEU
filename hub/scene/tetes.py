# Les têtes que l'on peut choisir en plus des trois de la cave : un masque de porc, un masque à gaz, une poupée fêlée.
# python tetes.py : écrit ../public/tetes/tetes.json (formes et couleurs). Pas besoin de Blender.
# Repère : celui de la chaise (x à gauche du joueur, regard vers -y, z vers le haut), avec l'origine à la base du cou.
import base64, json, os, sys
D = os.path.dirname(os.path.abspath(__file__)) + '/'
sys.argv = sys.argv[:1]; sys.path.insert(0, D + '../../maquettes/arriere-salle/scene'); sys.path.insert(0, D)
import numpy as np
from skimage.measure import marching_cubes
from sculpture import cap, ell, smin, ns, fb

COU = np.array((0, .01, 1.19), np.float32); A = lambda *p: np.array(p, np.float32)
mel = lambda a, b, k: a * (1 - k[:, None]) + A(*b) * k[:, None]
bruit = lambda v, f, o=4, s=0: fb(v + s, f, o)
creuser = lambda d, x, k=.006: -smin(-d, x, k)                     # comme max(d, -x), avec un bord doux


def tore(p, c, axe, grand, petit):
    axe = A(*axe) / np.linalg.norm(axe); q = p - A(*c); h = q @ axe; r = np.linalg.norm(q - h[..., None] * axe, axis=-1); return np.hypot(r - grand, h) - petit


def cylindre(p, a, b, r):
    a, b = A(*a), A(*b); u = b - a; l = np.linalg.norm(u); u = u / l; q = p - a; h = q @ u; e = np.linalg.norm(q - h[..., None] * u, axis=-1) - r
    return np.maximum(e, np.abs(h - l / 2) - l / 2)


def cou(p, r=.058): return cap(p, (0, .015, 1.27), (0, .03, 1.08), r, r * 1.12)


# ---------- le porc : une peau tannée, cousue, trop petite pour la tête qui est dessous
def porc(p):
    x = np.abs(p[..., 0]); q = np.stack([x, p[..., 1], p[..., 2]], -1)
    d = ell(p, (0, -.005, 1.335), (.112, .122, .148)); d = smin(d, ell(q, (.058, -.070, 1.285), (.046, .044, .042)), .035)                  # les bajoues
    d = smin(d, cap(p, (0, -.100, 1.318), (0, -.168, 1.306), .046, .040), .030)                                                              # le groin
    d = smin(d, cylindre(p, (0, -.166, 1.306), (0, -.184, 1.303), .046) - .004, .010)
    for s in (-1, 1): d = creuser(d, ell(p, (.0165 * s, -.192, 1.308), (.0085, .022, .0125)))
    d = smin(d, cap(q, (.024, -.106, 1.392), (.066, -.088, 1.402), .012, .010), .016)                                                        # les arcades
    d = creuser(d, ell(q, (.041, -.122, 1.366), (.0165, .034, .0125)), .005)
    # la gueule, tirée par la couture
    d = creuser(d, ell(p, (0, -.112, 1.254 + 0), (.040, .040, .007)), .006)
    # les oreilles, molles, une déchirée
    o = smin(ell(q, (.108, -.018, 1.452), (.040, .016, .052)), ell(q, (.128, -.046, 1.462), (.026, .018, .034)), .02); o = creuser(o, ell(q, (.110, -.040, 1.452), (.026, .016, .038)), .006)
    d = smin(d, np.where(p[..., 0] > 0, np.maximum(o, -(p[..., 2] - 1.475 - .25 * (p[..., 0] - .12) + .02 * ns(p, 40)) * -1), o), .014)
    d = smin(d, cou(p, .066), .03)
    ride = np.sin(p[..., 2] * 210 + 26 * ns(p, 9)) * np.exp(-((p[..., 1] + .135) / .028)**2) * .0016 + np.sin(p[..., 2] * 120 + p[..., 0] * 60 + 20 * ns(p, 7)) * .0012
    return d + ride + .006 * fb(p, 14, 4) + .0016 * np.abs(ns(p, 70))


def couture_porc(p):
    """Le gros fil noir : au milieu du crâne, et le long de la gueule."""
    d = np.full(p.shape[:-1], 1., np.float32)
    for i in range(9): t = .25 + i * .16; y, z = -.005 - .124 * np.cos(t), 1.335 + .150 * np.sin(t); d = np.minimum(d, cap(p, (-.011, y, z), (.011, y + .003 * (i % 2), z + .004), .0024, .0022))
    for i in range(7): u = (i - 3) * .0125; y = -.150 + 7 * u * u; d = np.minimum(d, cap(p, (u, y, 1.244), (u + .003, y - .001, 1.268), .0022, .0020))
    return d


def peindre_porc(v, n, cr):
    w = v; t = np.clip(.5 + 1.7 * bruit(w, 15), 0, 1); c = A(.300, .150, .105) * (1 - t[:, None]) + A(.430, .255, .185) * t[:, None]
    c = mel(c, (.260, .060, .040), np.exp(-((w[:, 1] + .185) / .022)**2) * .55); c = mel(c, (.150, .085, .045), np.clip(3 * bruit(w, 7, 4, 3) - .1, 0, .7))
    c = mel(c, (.030, .012, .008), np.clip(1 - cr * 1.5, 0, 1) * .85); c = mel(c, (.075, .008, .005), np.clip(7 * (bruit(w, 13, 4, 8) - .16), 0, .9))
    fil = np.clip(.5 - couture_porc(w) / .002, 0, 1); c = mel(c, (.012, .010, .008), fil)
    trou = np.minimum(ell(np.stack([np.abs(w[:, 0]), w[:, 1], w[:, 2]], -1), (.041, -.112, 1.366), (.013, .020, .010)), 1); c = mel(c, (.004, .002, .002), np.clip(.5 - trou / .004, 0, 1))
    return c * (.30 + .70 * cr[:, None])


# ---------- le masque à gaz : du caoutchouc mort, deux verres sales
def gaz(p):
    x = np.abs(p[..., 0]); q = np.stack([x, p[..., 1], p[..., 2]], -1)
    d = ell(p, (0, .000, 1.342), (.110, .124, .146)); d = smin(d, ell(p, (0, -.075, 1.270), (.062, .060, .062)), .04); d = smin(d, cou(p, .062), .03)
    # bord du masque et sangles
    bord = np.abs(p[..., 1] - .018 + .12 * (p[..., 2] - 1.34) + .5 * (p[..., 2] - 1.34)**2); d = d - .0050 * np.exp(-(bord / .008)**4)
    for z, k in ((1.392, .25), (1.318, -.12)): s = np.abs(p[..., 2] - z - k * p[..., 1]); d = d - .0045 * np.exp(-(s / .010)**6) * (p[..., 1] > .012)
    d = d - .0045 * np.exp(-(x / .010)**6) * (p[..., 1] > -.02) * (p[..., 2] > 1.40)
    d = smin(d, cap(p, (0, -.10, 1.405), (0, -.128, 1.335), .012, .015), .020)
    oeil, vers = (.0475, -.108, 1.365), (.30, -1., .05)
    d = smin(d, tore(q, oeil, vers, .0315, .0075), .006)
    # la cartouche, de travers, et la valve
    d = smin(d, cylindre(p, (.004, -.120, 1.268), (.010, -.150, 1.255), .034) - .002, .008); d = np.minimum(d, cylindre(p, (.010, -.150, 1.255), (.020, -.215, 1.232), .0415) - .002)
    a = (p - A(.010, -.150, 1.255)) @ (A(.010, -.065, -.023) / .0697); d = d - .0022 * np.exp(-((np.abs((a * 90) % 1 - .5) - .5) / .16)**2) * (a > .004) * (a < .062) * (d < .01)
    d = smin(d, cylindre(q, (.060, -.070, 1.262), (.088, -.094, 1.256), .017) - .002, .006)
    pli = np.sin(p[..., 2] * 150 + 30 * ns(p, 6)) * np.clip(ns(p + 3, 6) + .2, 0, 1) * .0018
    return d + pli + .0035 * fb(p, 16, 4)


def verres(p):
    q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1); u = A(.30, -1., .05) / np.linalg.norm((.30, 1, .05)); c = A(.0475, -.108, 1.365); return np.linalg.norm((q - c) - ((q - c) @ u)[..., None] * u, axis=-1) - .026


def peindre_gaz(v, n, cr):
    t = np.clip(.5 + 1.7 * bruit(v, 17), 0, 1); c = A(.050, .052, .040) * (1 - t[:, None]) + A(.105, .108, .080) * t[:, None]
    c = mel(c, (.165, .150, .105), np.clip(5 * (bruit(v, 24, 5, 2) - .10), 0, .7) * np.clip(cr * 1.4 - .4, 0, 1))                             # le caoutchouc blanchit et craquelle
    metal = np.clip(.5 - (cylindre(v, (.004, -.120, 1.268), (.020, -.216, 1.232), .047)) / .004, 0, 1); c = mel(c, (.115, .100, .070), metal * .9); c = mel(c, (.150, .055, .018), metal * np.clip(5 * (bruit(v, 30, 4, 6) - .02), 0, .85))
    q = np.stack([np.abs(v[:, 0]), v[:, 1], v[:, 2]], -1); anneau = np.clip(.5 - (tore(q, (.0475, -.108, 1.365), (.30, -1., .05), .0315, .0088)) / .003, 0, 1); c = mel(c, (.130, .105, .060), anneau * .85)
    vit = np.clip(.5 - verres(v) / .002, 0, 1) * (v[:, 1] < -.05); c = mel(c, (.012, .016, .010), vit); c = mel(c, (.070, .060, .030), vit * np.clip(4 * (bruit(v, 34, 4, 4) - .05), 0, .6))
    c = mel(c, (.018, .010, .006), np.clip(1 - cr * 1.5, 0, 1) * .8); c = mel(c, (.085, .010, .006), np.clip(8 * (bruit(v, 12, 4, 9) - .20), 0, .85))
    return c * (.32 + .68 * cr[:, None])


# ---------- la poupée : porcelaine fendue, un œil parti, des mèches
def fissure(p):
    e = 9.
    for a, b in (((.045, -.125, 1.372), (.020, -.105, 1.425)), ((.020, -.105, 1.425), (.034, -.075, 1.462)), ((.020, -.105, 1.425), (-.018, -.092, 1.448)), ((.045, -.125, 1.360), (.070, -.092, 1.318)), ((.070, -.092, 1.318), (.060, -.092, 1.276)), ((.070, -.092, 1.318), (.098, -.050, 1.330)), ((-.018, -.092, 1.448), (-.040, -.060, 1.470))): e = np.minimum(e, cap(p + .010 * np.stack([ns(p, 30), ns(p + 4, 30), ns(p + 8, 30)], -1), a, b, 0, 0))
    return e


def poupee(p):
    q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    d = ell(p, (0, -.002, 1.345), (.112, .120, .138)); d = smin(d, ell(q, (.046, -.080, 1.302), (.040, .038, .036)), .035); d = smin(d, ell(p, (0, -.092, 1.252), (.028, .026, .022)), .030)
    d = smin(d, ell(p, (0, -.124, 1.326), (.0105, .014, .011)), .012); d = smin(d, ell(p, (0, -.116, 1.284), (.017, .010, .0065)), .006); d = d + .0030 * np.exp(-((p[..., 2] - 1.2845) / .0016)**2) * (np.abs(p[..., 0]) < .018) * (p[..., 1] < -.08)
    d = creuser(d, ell(q, (.043, -.122, 1.362), (.0205, .022, .0140)), .006); oeil = np.linalg.norm(p - A(-.043, -.0985, 1.362), axis=-1) - .0175; d = np.minimum(d, oeil)
    d = creuser(d, ell(p, (.044, -.104, 1.362), (.0215, .055, .0185)), .003)                                                                # l'œil parti : un trou
    d = d + .0045 * np.exp(-(fissure(p) / .0016)**2)
    d = creuser(d, ell(p, (.046, -.098, 1.432), (.020, .030, .015)) + .008 * ns(p, 50), .002)                                               # l'éclat manquant
    # des mèches, par paquets, avec des trous
    a = np.arctan2(p[..., 0], p[..., 1] - .01); h = ell(p, (0, .012, 1.352), (.122, .122, .145)) + .0050 * np.sin(a * 34 + 9 * ns(p * (1, 1, .25), 9)) + .010 * ns(p * (1, 1, .2), 16)
    front = 1.425 - .55 * (p[..., 1] + .09) + .020 * np.sin(p[..., 0] * 90) - 1.2 * np.clip(np.abs(p[..., 0]) - .070, 0, 1); h = np.maximum(h, front - p[..., 2]) ; d = smin(d, h, .003)
    for i, (x, y, z) in enumerate(((.105, -.030, 1.21), (.115, .010, 1.17), (-.108, -.028, 1.19), (-.112, .020, 1.16), (.060, .095, 1.15), (-.060, .100, 1.16), (0, .108, 1.14))): d = smin(d, cap(p + .012 * np.stack([ns(p, 12), ns(p + 3, 12), p[..., 0] * 0], -1), (x * .95, y * .8, 1.37), (x, y, z), .021, .005) + .0035 * np.sin(a * 60 + 10 * ns(p, 12)), .006)
    d = smin(d, cou(p, .050), .02); return d + .0008 * fb(p, 40, 3)


def peindre_poupee(v, n, cr):
    t = np.clip(.5 + 1.4 * bruit(v, 12), 0, 1); c = A(.400, .340, .255) * (1 - t[:, None]) + A(.540, .480, .380) * t[:, None]
    q = np.stack([np.abs(v[:, 0]), v[:, 1], v[:, 2]], -1); c = mel(c, (.430, .130, .085), np.exp(-(np.linalg.norm(q - A(.056, -.100, 1.306), axis=1) / .020)**2) * .55)
    c = mel(c, (.210, .018, .014), np.clip(.5 - ell(v, (0, -.118, 1.285), (.0165, .02, .0068)) / .002, 0, 1) * .9)
    c = mel(c, (.030, .018, .012), np.exp(-(np.abs(np.linalg.norm((q - A(.043, -.11, 1.362)) * (1, 0, 1.45), axis=1) - .0205) / .0022)**2) * (v[:, 1] < -.08) * .8)
    o = np.linalg.norm(v - A(-.043, -.0985, 1.362), axis=1) - .0182; c = mel(c, (.500, .460, .380), np.clip(.5 - o / .001, 0, 1)); iris = np.linalg.norm((v - A(-.041, -.116, 1.360)) * (1, .3, 1), axis=1); c = mel(c, (.060, .085, .075), np.clip(.5 - (iris - .0085) / .0012, 0, 1)); c = mel(c, (.004, .004, .004), np.clip(.5 - (iris - .0042) / .0008, 0, 1))
    pleure = np.exp(-((v[:, 0] - .046 - .004 * np.sin(v[:, 2] * 90)) / .0065)**2) * (v[:, 2] < 1.352) * (v[:, 2] > 1.235) * (v[:, 1] < -.05); c = mel(c, (.030, .006, .004), np.clip(pleure * (1 + bruit(v, 50)), 0, .92))
    f = fissure(v); c = mel(c, (.020, .013, .008), np.exp(-(f / .0028)**2)); c = mel(c, (.200, .150, .090), np.exp(-(f / .012)**2) * .35)
    face = np.maximum(ell(v, (0, .012, 1.352), (.1165, .1165, .140)), 0); front = 1.425 - .55 * (v[:, 1] + .09) + .020 * np.sin(v[:, 0] * 90) - 1.2 * np.clip(np.abs(v[:, 0]) - .070, 0, 1)
    chev = np.clip((v[:, 2] - front) / .003, 0, 1) * np.clip(face / .001, 0, 1); bas = np.clip((np.hypot(v[:, 0], v[:, 1] - .01) - .066) / .004, 0, 1) * np.clip((v[:, 1] + .062) / .006, 0, 1) * (v[:, 2] < 1.40); chev = np.maximum(chev, bas)
    c = c * (1 - chev[:, None]) + (A(.045, .024, .013) + A(.050, .030, .016) * np.clip(.5 + 2 * bruit(v * (1, 1, .2), 60), 0, 1)[:, None]) * chev[:, None]
    c = mel(c, (.055, .035, .018), np.clip(3 * bruit(v, 9, 5, 3) - .25, 0, .75) * (1 - chev)); c = mel(c, (.004, .003, .003), np.clip(.5 - ell(v, (.044, -.090, 1.362), (.020, .045, .017)) / .003, 0, 1)); c = mel(c, (.018, .010, .006), np.clip(1 - cr * 1.4, 0, 1) * .75)
    return c * (.30 + .70 * cr[:, None])


def maille(fn, lo, hi, pas):
    ax = [np.arange(l, h, pas, dtype=np.float32) for l, h in zip(lo, hi)]; p = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    d = np.concatenate([fn(q) for q in np.array_split(p, 6)], 0); vs, f, _, _ = marching_cubes(d, 0, spacing=(pas,) * 3); vs = vs.astype(np.float32) + A(*lo)
    if np.einsum('ij,ij->', vs[f[:, 0]].astype(float), np.cross(vs[f[:, 1]], vs[f[:, 2]])) < 0: f = f[:, ::-1]
    e = .0018; n = np.stack([fn(vs + e * A(*u)) - fn(vs - e * A(*u)) for u in np.eye(3)], -1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    return vs, f, n, np.clip(np.mean([fn(vs + n * k) / k for k in (.006, .014, .028)], 0), 0, 1)


if __name__ == '__main__':
    b64 = lambda a: base64.b64encode(a.tobytes()).decode(); sortie = dict(echelle=1 / 60000, tetes=[])
    os.makedirs(D + '../public/tetes', exist_ok=True)
    for nom, fn, peindre in (('porc', lambda p: smin(porc(p), couture_porc(p), .001), peindre_porc), ('gaz', gaz, peindre_gaz), ('poupee', poupee, peindre_poupee)):
        v, f, n, cr = maille(fn, (-.20, -.24, 1.10), (.20, .18, 1.56), .0038); c = peindre(v, n, cr); print(nom, len(v), len(f)); assert len(v) < 65536; v = v - COU
        sortie['tetes'].append(dict(nom=nom, v=b64(np.round(v * 60000).astype('<i2')), n=b64(np.round(n * 127).astype('i1')), c=b64(np.round(np.clip(c, 0, 1)**(1 / 2.2) * 255).astype('u1')), f=b64(f.astype('<u2'))))
        if os.environ.get('VOIR'): np.savez(f'/tmp/t_{nom}.npz', v=v, n=n, c=c)
    open(D + '../public/tetes/tetes.json', 'w').write(json.dumps(sortie, separators=(',', ':')))
