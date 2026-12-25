# Ce qui sort de l'écran quand on perd seul contre le croupier : python cri.py [essai]  ->  public/cri/{0,1,2}.webp
# Trois ouvertures de la même gueule ; la page passe de l'une à l'autre.
import os, sys
D = os.path.dirname(os.path.abspath(__file__)) + '/'; essai = 'essai' in sys.argv
from base import *
sys.path.insert(0, D + '../../maquettes/arriere-salle/scene'); os.chdir(OUT); _a, sys.argv = sys.argv, sys.argv[:1]
from sculpture import cap, ell, smin, ns, fb, mesh
from PIL import Image
PUB = D + '../public/cri/'; os.makedirs(PUB, exist_ok=True)
OEIL = [(-.31, -.50, .30, .150), (.33, -.49, .27, .135)]


def bouche(o): return (0, -.86, -.50 - .30 * o), (.34 + .10 * o, .92, .13 + .50 * o)


def tete(p, o):
    q = p.copy(); q[..., 0] = np.abs(p[..., 0]); bas = -.86 - .62 * o
    d = ell(q, (0, .15, .36), (.80, .92, .98)); d = smin(d, ell(q, (0, -.22, bas), (.44, .52, .24)), .22)
    d = smin(d, cap(q, (.56, -.42, .02), (.42, -.36, bas + .06), .15, .13), .16); d = smin(d, cap(q, (.18, -.76, .62), (.58, -.52, .50), .12, .10), .10)       # joues tendues, arcades
    d = smin(d, cap(q, (0, .25, -.5), (0, .45, -2.0), .36, .40), .2)
    for x, y, z, r in OEIL: d = np.maximum(d, -ell(p, (x, y - .28, z - .01), (r * 1.55, .50, r * 1.42)))
    d = np.maximum(d, -cap(q, (.055, -.98, .02), (.085, -.70, -.10), .035, .055)); c, r = bouche(o); d = -smin(-d, ell(p, c, r), .05)
    rides = np.sin((np.hypot(q[..., 0] - .34, p[..., 2] - .28) + .05 * ns(p, 3)) * 62) * np.exp(-((np.hypot(q[..., 0] - .34, p[..., 2] - .28) - .33) / .13)**2)
    plis = np.sin((q[..., 0] + .10 * ns(p, 2.5)) * 70) * np.exp(-((ell(p, c, r) - .07) / .08)**2); v = np.abs(ns(p, 2.6))
    return d + .010 * rides + .014 * plis - .020 * np.exp(-(v / .02)**2) + .035 * fb(p, 5, 4) + .022 * fb(p, 18, 4) - .012 * np.abs(ns(p, 11))


def dents(p, o):
    c, r = bouche(o); d = np.full(p.shape[:-1], 9., np.float32); g = np.random.default_rng(4)
    for haut in (1, -1):
        for i in range(13):
            t = (i - 6) / 6.6; x = c[0] + r[0] * .93 * np.sin(t * 1.35); y = -.70 + .34 * (1 - np.cos(t * 1.35)); z = c[2] + haut * r[2] * (.98 * np.cos(t * 1.25)**.5)
            l = (.17 + .10 * g.random()) * (.6 + .55 * o) * (1.25 if abs(i - 6) in (2, 3) else 1); w = .040 + .014 * g.random()
            if g.random() < .10: continue
            d = np.minimum(d, cap(p, (x, y + .03, z + haut * .05), (x * .97 + g.normal(0, .014), y - .02 + g.normal(0, .02), z - haut * l), w, .012))
    return d + .010 * fb(p, 14, 3)


PEAU = matiere('peau', None, 5, (.16, .48), .55, crasse=.35, ccrasse=(.05, .010, .006), vernis=.7); DENT = matiere('dent', [(.42, .33, .17), (.62, .54, .34), (.16, .07, .03)], 9, (.12, .4), .4, crasse=.6, ccrasse=(.10, .030, .012), vernis=.8)
BLANC = matiere('blanc', [(.50, .42, .34), (.66, .58, .48), (.42, .05, .03)], 6, (.05, .14), .10, crasse=.35, ccrasse=(.35, .03, .02), vernis=1)
for n, o in enumerate((.12, .62, 1.12)):
    pas = .020 if essai else .010
    for nom, f, lo, hi in (('cri', lambda p: tete(p, o), (-1.0, -1.05, -2.0), (1.0, 1.15, 1.42)), ('cridents', lambda p: dents(p, o), (-.55, -1.0, -1.75), (.55, -.35, .1))): mesh(nom, f, lo, hi, pas * (1 if nom == 'cri' else .6))
    for x in [x for x in S.collection.objects if x is not cam]: bpy.data.objects.remove(x, do_unlink=True)
    v, f = forme('cri'); ob = maille('t', v, f, PEAU, 'g'); c, r = bouche(o); dm = ell(v.astype(np.float32), c, r); de = np.min([np.linalg.norm(v - np.array([x, y, z]), axis=1) - k for x, y, z, k in OEIL], 0)
    b = bruit(v[:, 0], v[:, 2], 2, 4); t = np.array([.26, .235, .20]) * (1 + .7 * b)[:, None]; ve = np.exp(-(bruit(v[:, 0] + v[:, 1], v[:, 2], 1.6, 9) / .012)**2)[:, None] * .6; t = t * (1 - ve) + np.array([.07, .05, .10]) * ve
    for k, coul in ((lisse(.26 - de + .3 * b, 0, .24), (.030, .008, .009)), (lisse(.12 - dm + .35 * b, 0, .16), (.15, .012, .008)), (lisse(-dm, -.02, .03), (.05, .004, .004))): t = t * (1 - k[:, None]) + np.array(coul) * k[:, None]
    a = ob.data.color_attributes.new('teinte', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([t, np.ones((len(v), 1))], 1).astype(np.float32).ravel())
    maille('d', *forme('cridents'), DENT, 'g')
    for x, y, z, k in OEIL: boule((x, y, z), k, BLANC, 'g', n=48); boule((x * .93, y - k * .93, z - .012), k * .20, matiere('iris', [(.30, .27, .22), (.40, .36, .30)], 20, (.05, .1), .1, crasse=.2, vernis=1), 'g', (1, .35, 1), 24); boule((x * .93, y - k * 1.0, z - .012), k * .10, VIDE, 'g', (1, .5, 1), 16)
    g = np.random.default_rng(2)                             # des fils de bave entre les dents
    for i in range(7 if o > .3 else 0): x = g.uniform(-.8, .8) * r[0]; fil([(x, -.72, c[2] + r[2] * .7), (x * 1.02 + .02, -.75, c[2]), (x * 1.05, -.72, c[2] - r[2] * .8)], .0045, BLANC, 'g')
    lumiere('vive', 'AREA', (-.25, -1.9, -2.1), 62, (.95, .95, .82), .16, (0, -.5, .1)); lumiere('vive', 'AREA', (1.9, .1, .9), 60, (1, .05, .02), .5, (0, 0, .1)); lumiere('vive', 'AREA', (-2.0, .4, .8), 20, (.45, .80, .55), .6, (0, 0, .1))
    cam.data.angle = math.radians(58); viser((.06, -2.55, -.62), (0, -.2, -.24 - .12 * o)); C.samples = 16 if essai else 56; w = 480 if essai else 1100; S.render.resolution_x = S.render.resolution_y = w
    S.render.filepath = OUT + f'cri_{n}.png'; S.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
    if not essai: Image.open(OUT + f'cri_{n}.png').convert('RGB').save(PUB + f'{n}.webp', quality=80, method=5)
