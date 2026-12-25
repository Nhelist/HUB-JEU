# Le décor de La Saignée : une salle d'opération, une table en acier, deux bocaux de sang. Le plateau est en z = 0.
from croupier import *

LT, Y0T, Y1T = 1.0, -.85, .71
YM, XM, Z0, HM_ = 1.9, 2.2, -.80, 2.75
T = 'table'; K = 'salle'
SLOTS = dict(joueur=[(x, y) for y in (-.22, -.42) for x in (.47, .66)], croupier=[(x, y) for y in (.28, .08) for x in (-.47, -.66)])
CASE = .17
PAQUET = (.36, -.07); BOCAUX = dict(joueur=(-.74, -.40), croupier=(.78, .26))


def acier(u, v):
    x, y = u - LT, v + Y0T; ray = bruit(u * .15, v * 9, 6, 3) + .6 * bruit(u * 5, v * .2, 5, 5)
    t = np.array([.235, .240, .205], np.float32) * (1 + .55 * ray + .7 * bruit(u, v, 1.6, 9))[..., None]
    rig = np.maximum(lisse(.030 - np.abs(np.maximum(np.abs(x) - .24, np.abs(y + .035) - .30)), 0, .02) * 0, lisse(.012 - np.abs(np.maximum(np.abs(x) / LT, np.abs((y - (Y0T + Y1T) / 2) / ((Y1T - Y0T) / 2))) - .955), 0, .006))
    h = -.010 * rig + .002 * bruit(u, v, 3, 4)
    trait = np.zeros_like(u)
    for c in SLOTS.values():
        for cx, cy in c: trait = np.maximum(trait, lisse(.0045 - np.abs(np.maximum(np.abs(x - cx), np.abs(y - cy)) - CASE / 2), 0, .0025))
    t = t * (1 - .75 * trait[..., None]) * (1 - .6 * rig[..., None])
    sang = np.maximum(lisse(bruit(u, v, 1.4, 53, 6) + .30 * np.exp(-((x + .05)**2 + (y + .10)**2) / .03) + .26 * np.exp(-((x - .60)**2 + (y - .46)**2) / .03), .25, .27), .8 * rig * lisse(bruit(u, v, 1, 61), -.05, .1))[..., None]
    trainee = lisse(bruit(u * 2.4, v * .35, 2.2, 71, 5) - .5 * np.abs(x + .1), .10, .24)[..., None] * .55
    t = t * (1 - trainee) + np.array([.060, .008, .004]) * trainee
    return h.astype(np.float32), (t * (1 - sang) + np.array([.052, .0045, .0025]) * sang).astype(np.float32)


INOX = matiere('inox', None, 5, (.18, .5), .15, metal=.55, crasse=.35, ccrasse=(.03, .02, .01))
paroi('plateau', (-LT, Y0T, 0), (1, 0, 0), (0, 1, 0), 2 * LT, Y1T - Y0T, acier, INOX, pas=.004)
METAL = matiere('metal', [(.13, .135, .115), (.24, .24, .20), (.06, .055, .045)], 6, (.2, .55), .4, metal=.6, crasse=.5, rouille=.35)
for y in (Y0T - .012, Y1T + .012): tube((-LT - .01, y, .004), (LT + .01, y, .004), .018, METAL, T)
for s in (-1, 1): tube((s * (LT + .012), Y0T, .004), (s * (LT + .012), Y1T, .004), .018, METAL, T)
CUIR = matiere('cuir', [(.06, .028, .014), (.11, .055, .028)], 12, (.4, .8), .6, crasse=.6)
for s in (-1, 1):                                                       # sangles usées, côté joueur
    fil([(s * .30, Y0T - .02, -.05), (s * .29, Y0T + .02, .022), (s * .26, -.74, .008), (s * .20, -.70, .006)], .013, CUIR, T); bloc((s * .19, -.695, .008), (.05, .045, .008), METAL, T, (0, 0, s * .4), bis=.002)
CPT = moniteur((-.86, .02, .075), .55, T)
BAC = (.86, -.10); bloc((BAC[0], BAC[1], .008), (.17, .12, .012), METAL, T, (0, 0, .2), bis=.004)      # haricot en métal et cotons sales
for i in range(4): bloc((BAC[0] - .04 + .026 * i, BAC[1] + .015 * (i % 2), .020), (.026, .022, .016), PAPIER, T, (0, 0, i * .8), bis=.006)
# bocaux : fonds, couvercles, tuyaux ; le verre et le sang sont dessinés dans le jeu
RB, HB = .058, .20
for c, (x, y) in BOCAUX.items():
    tube((x, y, 0), (x, y, .012), RB + .008, METAL, T, 32); tube((x, y, HB), (x, y, HB + .028), RB + .005, METAL, T, 32); tube((x, y, HB + .02), (x, y, HB + .05), .010, METAL, T, 14)
    s = -1 if c == 'joueur' else 1; a = (x, y, HB + .05)
    fil([a, (x, y, HB + .11), (x + s * .05, y + (-.10 if s < 0 else .10), HB + .10), (x + s * .10, y + (-.25 if s < 0 else .22), .05), (x + s * .12, y + (-.42 if s < 0 else .34), -.10)], .0065, matiere('tuyau' + c, [(.20, .02, .012), (.30, .035, .02)], 20, (.1, .3), .1, crasse=.3, vernis=.8), T)
    panneau((x, y - RB - .010, .045), .07, .035, 'bocal0.png' if s < 0 else 'bocal1.png', T)

# ---------- pièce : carrelage jusqu'en haut, hublot, porte battante, paravent
paroi('fondS', (-XM, YM, Z0), (1, 0, 0), (0, 0, 1), 2 * XM, HM_, beton(31, 2.4), CARR, [(-1.55 + XM, -.75 + XM, 0, 2.0)], pas=.008)
paroi('coteG', (-XM, -1.6, Z0), (0, 1, 0), (0, 0, 1), YM + 1.6, HM_, beton(32, 2.4), CARR); paroi('coteD', (XM, YM, Z0), (0, -1, 0), (0, 0, 1), YM + 1.6, HM_, beton(33, 2.4), CARR)
bloc((0, .2, Z0 - .05), (2 * XM, 3.8, .1), BETON, K); bloc((0, .2, Z0 + HM_ + .05), (2 * XM, 3.8, .1), BETON, K)
for s in (-1, 1): bloc((-1.15 + s * .42, YM, Z0 + 1), (.08, .16, 2.05), TOLE, K)
bloc((-1.15, YM, Z0 + 2.04), (.92, .16, .09), TOLE, K); bloc((-1.15, YM + 1.5, .4), (2.6, .05, 3), lueur('couloir', (.35, .62, .36), .11), K)
for i in range(7):                                                      # rideau de lanières plastique, comme aux abattoirs
    x = -1.50 + i * .117; bloc((x, YM - .02 - .03 * (i % 2), Z0 + .98 + .02 * (i % 3)), (.112, .006, 1.9), matiere(f'lan{i}', [(.22, .20, .12), (.34, .30, .19), (.16, .03, .015)], 3, (.15, .4), .2, crasse=.6, coulures=.7, ccrasse=(.07, .010, .005), vernis=.7), K, (0, 0, .10 * math.sin(i * 2.1)), bis=.002)
sculpture('man', NOIR, K, Matrix.Translation((-1.02, YM + .55, Z0)) @ Matrix.Translation((-1.93, -3.35, .38)), .3)
PLI = lambda x: .05 * math.sin(x * 26)                                  # paravent en tissu taché, à droite
v = [(x, 1.45 + PLI(x) + .15 * (x - 1.0), z) for z in np.linspace(-.6, 1.15, 14) for x in np.linspace(.72, 1.85, 60)]
maille('drap', v, [(j * 60 + i, j * 60 + i + 1, (j + 1) * 60 + i + 1, (j + 1) * 60 + i) for j in range(13) for i in range(59)], matiere('drap', [(.20, .22, .16), (.30, .31, .23), (.10, .02, .012)], 2.2, (.7, 1), .4, crasse=.7, coulures=.55, ccrasse=(.055, .010, .006)), K)
tube((.70, 1.48, 1.17), (1.90, 1.60, 1.17), .014, METAL, K); tube((.70, 1.48, Z0), (.70, 1.48, 1.17), .014, METAL, K)
for x, y, s in ((-.62, 1.25, -1), (.62, 1.20, 1)):                      # pieds à perfusion et poches
    tube((x, y, Z0), (x, y, 1.18), .011, METAL, K); tube((x - .10, y, 1.18), (x + .10, y, 1.18), .008, METAL, K)
    bloc((x + s * .085, y - .01, 1.02), (.115, .035, .20), matiere(f'poche{s}', [(.20, .012, .008), (.30, .02, .012)], 14, (.1, .3), .2, crasse=.3, vernis=1), K, (0, .06 * s, 0), bis=.016)
    fil([(x + s * .085, y, .92), (x + s * .10, y - .05, .70), (x + s * .06, y - .12, .50), (x + s * .02, y - .20, .40), (x * .75, y - .30, .33)], .0045, PORTE, K)
tube((-XM, YM - .10, 1.72), (XM, YM - .10, 1.72), .045, FER, K); tube((1.95, YM - .1, Z0), (1.95, YM - .1, 2), .035, FER, K)
LP = (0, .05, 1.40)                                                     # scialytique : une coupole et sept lampes
bpy.ops.mesh.primitive_uv_sphere_add(radius=.44, location=(0, .05, 1.36), segments=40, ring_count=20); o = bpy.context.object; o.scale = (1, 1, .42); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
import bmesh
bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[w for w in bm.verts if w.co.z < -.001], context='VERTS'); bm.to_mesh(o.data); bm.free(); bpy.ops.object.shade_smooth(); o.data.materials.append(METAL); k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = .012; ranger(o, K)
LAMPES = [(0, .05)] + [(.25 * math.cos(i * math.pi / 3), .05 + .25 * math.sin(i * math.pi / 3)) for i in range(6)]
for i, (x, y) in enumerate(LAMPES): tube((x, y, 1.36), (x, y, 1.44), .075, METAL, K, 24)
fil([(0, .05, 1.54), (0, .05, 1.75), (.5, .4, 1.86), (.6, .5, Z0 + HM_)], .024, METAL, K)

OEIL, ROEIL, ECH = croupier(manteau=((.20, .195, .135), (.33, .315, .225), (.115, .016, .009)), crasse=.75, ccrasse=(.060, .009, .005))

# ---------- instruments
OB = {}
CASES = [*SLOTS['joueur'], *SLOTS['croupier']]
LAME = matiere('lame', [(.30, .30, .26), (.46, .46, .40), (.12, .03, .02)], 20, (.12, .35), .2, metal=.75, crasse=.4, ccrasse=(.06, .012, .006))


def poser(nom): OB[nom] = CASES[len(OB)]; return (*OB[nom], nom)


def anneau(c, R, r, m, g, ech=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=28, minor_segments=8, location=c); o = bpy.context.object; o.scale = ech; bpy.ops.object.shade_smooth(); o.data.materials.append(m); return ranger(o, g)


x, y, g = poser('pince')
for s in (-1, 1): fil([(x + s * .024, y - .052, .008), (x + s * .012, y - .020, .009), (x - s * .004, y + .012, .009 + s * .003), (x - s * .005, y + .045, .008), (x - s * .001, y + .074, .008)], .0042, LAME, g); anneau((x + s * .028, y - .064, .008), .015, .0036, LAME, g)
boule((x + .001, y + .008, .010), .008, LAME, g, (1, 1, .6), 12)
x, y, g = poser('crochet'); tube((x, y - .072, .012), (x, y - .018, .012), .011, BOIS, g, 16); tube((x, y - .020, .012), (x, y + .024, .012), .0042, LAME, g, 12); fil([(x, y + .02, .012), (x, y + .05, .012), (x + .018, y + .074, .012), (x + .044, y + .058, .014), (x + .036, y + .030, .018)], .0040, LAME, g, 3)
x, y, g = poser('garrot')
for i in range(3): anneau((x + .004 * i, y + .003 * i, .010 + .013 * i), .040 - .002 * i, .0075, CUIR, g, (1, 1.15, 1))
bloc((x + .038, y - .012, .026), (.014, .034, .030), METAL, g, bis=.003); fil([(x + .03, y - .03, .02), (x + .05, y - .06, .008), (x + .02, y - .075, .008)], .006, CUIR, g)
x, y, g = poser('entaille'); bloc((x, y - .024, .007), (.013, .090, .007), LAME, g, bis=.002)
me = bpy.data.meshes.new('lame'); pts = [(-.0055, .018), (.0065, .018), (.0085, .040), (.0050, .062), (-.0060, .076)]; n = len(pts); me.from_pydata([(x + a, y + b, z) for z in (.0062, .0080) for a, b in pts], [], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]); me.materials.append(LAME); ranger(bpy.data.objects.new('lame', me), g); S.collection.objects.link(GROUPES[g][-1])
x, y, g = poser('miroir'); tube((x - .030, y - .070, .010), (x + .014, y + .024, .016), .0042, LAME, g, 12); tube((x + .014, y + .024, .016), (x + .026, y + .046, .022), .0022, LAME, g, 10); tube((x + .032, y + .056, .021), (x + .0325, y + .0565, .027), .024, LAME, g, 28); tube((x + .0325, y + .0565, .027), (x + .0326, y + .0566, .0278), .021, matiere('glace', [(.30, .36, .30), (.52, .58, .48)], 9, (.03, .08), .05, metal=.9, crasse=.25), g, 28)
x, y, g = poser('aiguille'); a = lambda t: (x - .040 + t * .056, y - .052 + t * .072, .013)
tube(a(0), a(1), .0110, matiere('verre2', [(.38, .40, .30), (.52, .54, .42)], 20, (.05, .15), .1, crasse=.3, vernis=1), g, 18); tube(a(.35), a(.98), .0114, PORTE, g, 18); tube(a(-.02), a(.04), .0165, METAL, g, 18); tube(a(-.40), a(0), .0035, METAL, g, 8); tube(a(-.44), a(-.38), .013, METAL, g, 16); tube(a(1), a(1.10), .006, METAL, g, 12); tube(a(1.10), a(1.62), .0011, LAME, g, 6)
for nom, r, h, im in (('petitPoids', .034, .046, 'poids17.png'), ('grosPoids', .045, .060, 'poids24.png')):
    x, y, g = poser(nom); couleur = matiere('fonte' + nom, [(.030, .028, .024), (.075, .070, .058)], 14, (.35, .7), .5, metal=.4, crasse=.4, rouille=.55)
    tube((x, y, 0), (x, y, h), r, couleur, g, 32); tube((x, y, h), (x, y, h + .012), r * .45, couleur, g, 24); boule((x, y, h + .024), r * .40, couleur, g, n=18); panneau((x, y - r - .0012, h * .5), r * 1.15, r * 1.0, im, g)

# ---------- lumières : froide au-dessus, verte au fond, rouge derrière le paravent
for x, y in LAMPES: lumiere('vive', 'SPOT', (x, y, 1.35), 6.5, (.90, 1, .80), .05, (x * .3, y * .3, 0), spot_size=math.radians(110), spot_blend=.8)
lumiere('vive', 'POINT', (0, .05, 1.28), 5, (.88, 1, .80), .10)
lumiere('fond', 'AREA', (-1.15, YM + .9, .6), 24, (.38, 1, .45), .8, (.2, 0, .1)); lumiere('fond', 'AREA', (1.35, YM - .12, .3), 9, (1, .06, .025), .6, (1.0, 0, .3))
lumiere('fond', 'AREA', (-.12, .05, .42), 1.4, (.62, .85, .50), .25, (-.045, .9, .58)); lumiere('fond', 'AREA', (.8, -1.3, 1.1), 1.4, (.55, .68, .60), .8, (.2, .2, 0)); lumiere('fond', 'AREA', (0, .6, 1.7), 4, (.55, .72, .52), 1.8, (0, 1.6, 0))
VUES = {'jeu': ((0, -1.25, .95), (0, 0, .30)), 'assis': ((0, -1.32, .84), (0, .42, .23)), 'table': ((0, -.92, .74), (0, -.10, 0))}
TAILLES = dict(plateau=(2560, 1997), table=(1280, 1280), fondS=(2048, 1280), coteG=(1024, 804), coteD=(1024, 804), salle=(2560, 2560), **TAILLES_CROUPIER, **{n: (512, 512) for n in OB})
VUE = {g: 'jeu' for g in TAILLES}
MOBILES = ['paupiere', 'mainD', 'mainG', *OB]
PLAN = dict(slots=SLOTS, objets=OB, bocaux=BOCAUX, bocal=[RB, HB], paquet=PAQUET, lampe=LP, lampes=LAMPES, oeil=[*OEIL, ROEIL], compteur=[list(r) for r in CPT], ecran=[list(r) for r in ECH], vues=VUES)
apres_export = peindre_oeil
