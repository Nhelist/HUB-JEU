# Le décor de Cinq Doigts : une chaufferie, un billot de boucher, un croupier en tablier de cuir. Le plateau est en z = 0.
from croupier import *

LT, Y0T, Y1T = 1.0, -.85, .71
YM, XM, Z0, HM_ = 1.9, 2.2, -.80, 2.75
T = 'table'; K = 'salle'


def billot(u, v):
    """Bois debout : des carrés de fibres, creusés au milieu, avec des coups de hachoir."""
    x, y = u - LT, v + Y0T; c = .118; i, j = np.floor(u / c + .3 * (np.floor(v / c) % 2)), np.floor(v / c); fu, fv = u / c + .3 * (j % 2) - i - .5, v / c - j - .5
    ton = .62 + .75 * hasard(i, j, 3); cx, cy = (hasard(i, j, 5) - .5) * 2.4, (hasard(i, j, 6) - .5) * 2.4
    cernes = .5 + .5 * np.sin(np.hypot(fu - cx, fv - cy) * (34 + 16 * hasard(i, j, 7)) + 5 * bruit(u, v, 9, 4)); joint = lisse(np.maximum(np.abs(fu), np.abs(fv)), .465, .495)
    t = np.array([.115, .058, .025], np.float32) * (ton * (.72 + .45 * cernes) * (1 + .7 * bruit(u, v, 2, 9)) * (1 - .75 * joint))[..., None]
    h = -.004 * joint + .0012 * cernes - .012 * np.exp(-(x**2 + (y + .05)**2) / .35); coup = np.zeros_like(u); r = np.random.default_rng(4)
    for k in range(46):
        px, py, a, l = r.normal(0, .42), r.normal(-.08, .28), r.normal(.3, .5), r.uniform(.03, .10); dx, dy = x - px, y - py; s, d = dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a)
        coup = np.maximum(coup, lisse(.0032 - np.abs(d), 0, .0025) * lisse(l - np.abs(s), 0, .02))
    h = h - .006 * coup; t = t * (1 - .75 * coup[..., None])
    tache = bruit(u, v, 1.3, 88, 6); sang = np.maximum(lisse(tache + .28 * np.exp(-((x + .52)**2 + (y + .42)**2) / .02) + .28 * np.exp(-((x - .50)**2 + (y - .22)**2) / .02) + .16 * np.exp(-(x**2 + y**2) / .06), .235, .26), .7 * joint * lisse(tache, -.02, .12))[..., None]
    return h.astype(np.float32), (t * (1 - sang) + np.array([.055, .0045, .0025]) * sang).astype(np.float32)


BILLOT = matiere('billot', None, 4, (.30, .75), .5, crasse=.45)
paroi('plateau', (-LT, Y0T, 0), (1, 0, 0), (0, 1, 0), 2 * LT, Y1T - Y0T, billot, BILLOT, pas=.004)
for y in (Y0T - .02, Y1T + .02): bloc((0, y, -.07), (2 * LT + .10, .045, .16), BOIS, T, bis=.012); bloc((0, y + (.026 if y > 0 else -.026), -.06), (2 * LT + .11, .006, .035), FER, T, bis=.001)
for s in (-1, 1): bloc((s * (LT + .025), (Y0T + Y1T) / 2, -.07), (.045, Y1T - Y0T, .16), BOIS, T, bis=.012)
CPT = moniteur((-.86, .02, .075), .55, T)
CIRE = matiere('cire', [(.38, .32, .19), (.55, .47, .29)], 9, (.25, .5), .5, crasse=.45, vernis=.4)
BOUGIES = [(.90, .42, .11), (.82, .50, .07), (-.90, .46, .09)]
for x, y, h in BOUGIES:
    tube((x, y, -.002), (x, y, h), .024, CIRE, T, 20); boule((x, y, 0), .042, CIRE, T, (1, 1, .22)); tube((x, y, h), (x + .002, y, h + .014), .0016, NOIR, T, 6)
    for i in range(4): a = i * 1.7 + x * 9; fil([(x + .022 * math.cos(a), y + .022 * math.sin(a), h - .004), (x + .026 * math.cos(a), y + .026 * math.sin(a), h * .6), (x + .027 * math.cos(a), y + .027 * math.sin(a), h * (.2 + .1 * i))], .005, CIRE, T)
# ardoise où le joueur écrit son annonce, penchée vers lui
ARDOISE = Matrix.Translation((.56, -.40, .040)) @ Matrix.Rotation(-.16, 4, 'Z') @ Matrix.Rotation(.30, 4, 'X')
o = bloc((0, 0, 0), (.40, .26, .012), matiere('ardoise', [(.018, .020, .018), (.035, .038, .034)], 8, (.5, .8), .4, crasse=.4), T, bis=.003); o.matrix_world = ARDOISE
for c, d in (((0, .137, .004), (.43, .022, .022)), ((0, -.137, .004), (.43, .022, .022)), ((-.207, 0, .004), (.022, .26, .022)), ((.207, 0, .004), (.022, .26, .022))): o = bloc((0, 0, 0), d, BOIS, T, bis=.004); o.matrix_world = ARDOISE @ Matrix.Translation(c)
# sonnette de comptoir, pour dire « exact »
SON = (.36, .02); LAITON = matiere('laiton', [(.24, .15, .04), (.40, .26, .08)], 30, (.18, .45), .2, metal=.8, crasse=.45)
tube((*SON, 0), (*SON, .010), .048, NOIR, T, 28); boule((*SON, .012), .042, LAITON, T, (1, 1, .72), 28); tube((*SON, .040), (*SON, .054), .006, LAITON, T, 12)

# ---------- pièce : briques, chaudière ouverte, tuyaux, crochets
paroi('fondS', (-XM, YM, Z0), (1, 0, 0), (0, 0, 1), 2 * XM, HM_, briques(41), MUR, pas=.008)
paroi('coteG', (-XM, -1.6, Z0), (0, 1, 0), (0, 0, 1), YM + 1.6, HM_, briques(42), MUR); paroi('coteD', (XM, YM, Z0), (0, -1, 0), (0, 0, 1), YM + 1.6, HM_, briques(43), MUR)
bloc((0, .2, Z0 - .05), (2 * XM, 3.8, .1), BETON, K); bloc((0, .2, Z0 + HM_ + .05), (2 * XM, 3.8, .1), BETON, K)
FEU = (-1.22, 1.32, .52)                                                 # la gueule de la chaudière
tube((-1.22, 1.36, .52), (-1.22, 2.0, .52), .66, FER, K, 48)
for y in (1.40, 1.62): tube((-1.22, y, .52), (-1.22, y + .035, .52), .685, FER, K, 48)
for i in range(16): a = i * math.pi / 8; boule((-1.22 + .59 * math.cos(a), 1.355, .52 + .59 * math.sin(a)), .022, FER, K, n=10)
tube((-1.22, 1.345, .52), (-1.22, 1.365, .52), .30, lueur('braise', (1, .26, .04), 1.0), K, 40)
bpy.ops.mesh.primitive_torus_add(major_radius=.315, minor_radius=.035, major_segments=48, minor_segments=12, location=(-1.22, 1.34, .52), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(FER); ranger(o, K)
for i in range(5): tube((-1.22 - .24 + .12 * i, 1.325, .30 + .04 * abs(i - 2)), (-1.22 - .24 + .12 * i, 1.325, .74 - .04 * abs(i - 2)), .014, FER, K, 10)
tube((-1.62, 1.26, .52), (-1.98, 1.02, .52), .012, FER, K); o = bloc((0, 0, 0), (.62, .03, .62), FER, K, bis=.05); o.matrix_world = Matrix.Translation((-1.74, 1.10, .52)) @ Matrix.Rotation(1.0, 4, 'Z')
tube((-1.22, 1.75, 1.1), (-1.22, 1.75, 2.0), .13, TOLE, K); fil([(-.75, 1.7, .95), (-.35, 1.75, 1.25), (.3, 1.78, 1.32), (1.2, 1.78, 1.32), (2.2, 1.78, 1.32)], .055, FER, K); fil([(-.62, 1.7, .60), (-.42, 1.74, .60), (-.40, 1.76, .2), (-.40, 1.76, -.8)], .035, FER, K)
for x in (.35, .95, 1.55): tube((x, 1.78, 1.32), (x + .05, 1.78, 1.32), .078, FER, K, 24)
for x, z, a in ((.62, 1.02, .8), (.92, .90, 2.4)):                       # manomètres
    tube((x, 1.88, z), (x, 1.76, z), .10, LAITON, K, 32); tube((x, 1.762, z), (x, 1.752, z), .086, PAPIER, K, 32); tube((x, 1.748, z), (x + .07 * math.cos(a), 1.748, z + .07 * math.sin(a)), .005, NOIR, K, 6); tube((x, 1.82, z + .1), (x, 1.80, 1.32), .014, FER, K)
for x, y, n in ((.55, 1.45, 12), (1.45, 1.30, 17), (-.30, 1.62, 8), (1.0, 1.62, 9)): chaine(x, y, Z0 + HM_, n, K)
sac(1.45, 1.30, .24, K, .12, 8); sac(-.52, 1.55, .20, K, Z0 + .2, 2)
sculpture('man', NOIR, K, Matrix.Translation((1.55, YM - .25, Z0)) @ Matrix.Translation((-1.93, -3.35, .38)), .3)
LP = (0, .02, 1.52); fil([(0, .02, 1.60), (.015, .02, 1.8), (0, .02, Z0 + HM_)], .007, NOIR, K)
tube((0, .02, 1.56), (0, .02, 1.61), .030, NOIR, K); boule((0, .02, 1.52), .042, lueur('ampoule', (1, .62, .25), 6), K, (1, 1, 1.25), 20)
for i in range(6): a = i * math.pi / 3; fil([(.035 * math.cos(a), .02 + .035 * math.sin(a), 1.57), (.075 * math.cos(a), .02 + .075 * math.sin(a), 1.52), (.045 * math.cos(a), .02 + .045 * math.sin(a), 1.445)], .004, FER, K)

OEIL, ROEIL, ECH = croupier(manteau=((.070, .032, .016), (.135, .066, .034), (.035, .010, .006)), crasse=.7, ccrasse=(.040, .008, .004))

# ---------- ce qui bouge : gobelet, doigt, hachoir (modélisés à une place libre de la table)
CUIR = matiere('cuir', [(.055, .024, .011), (.105, .050, .024)], 14, (.35, .7), .7, crasse=.55, vernis=.25)
GOB = (.0, .14); RG, HG = .088, .150
a = np.linspace(0, 2 * np.pi, 49)[:-1]; prof = [(RG, 0), (RG + .004, .006), (RG - .004, .016), (RG - .016, HG - .012), (RG - .024, HG), (0.0005, HG + .001)]
maille('gobelet', [(GOB[0] + r * math.cos(t), GOB[1] + r * math.sin(t), z) for r, z in prof for t in a], [(j * 48 + i, j * 48 + (i + 1) % 48, (j + 1) * 48 + (i + 1) % 48, (j + 1) * 48 + i) for j in range(len(prof) - 1) for i in range(48)], CUIR, 'gobelet')
for z, r in ((.012, RG), (.060, RG - .010), (HG - .014, RG - .015)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=.0042, major_segments=48, minor_segments=8, location=(*GOB, z)); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(LAITON if z < .05 else CUIR); ranger(o, 'gobelet')
DOI = (-.12, -.40); PEAUM = matiere('peaumorte', [(.20, .165, .105), (.32, .27, .18), (.15, .06, .04)], 16, (.35, .65), .7, crasse=.5, ccrasse=(.06, .012, .006))
x, y = DOI
for p, q, r in (((0, -.040), (0, -.012), .0115), ((0, -.012), (.002, .014), .0105), ((.002, .014), (.004, .036), .0092)): tube((x + p[0], y + p[1], .0105), (x + q[0], y + q[1], .0110), r, PEAUM, 'doigt', 16)
for yy, r in ((-.012, .0128), (.014, .0114)): boule((x + (yy > 0) * .002, y + yy, .0110), r, PEAUM, 'doigt', n=14)
boule((x + .004, y + .037, .0108), .0094, PEAUM, 'doigt', (1, 1.25, .95), 16); boule((x + .005, y + .040, .0165), .0062, matiere('ongleM', [(.12, .08, .045), (.20, .14, .08)], 20, (.2, .4), .2, crasse=.6, vernis=.5), 'doigt', (1, 1.35, .55), 12)
tube((x, y - .046, .0105), (x, y - .038, .0105), .0108, matiere('chairM', [(.10, .008, .005), (.16, .015, .010)], 22, (.12, .3), .5, crasse=.2, vernis=.8), 'doigt', 16); tube((x, y - .050, .0105), (x, y - .040, .0105), .0045, IVOIRE if 'IVOIRE' in globals() else PAPIER, 'doigt', 10)
HA = (.78, .02); LAME = matiere('lame', [(.16, .16, .14), (.30, .30, .26), (.10, .03, .02)], 10, (.15, .45), .3, metal=.75, crasse=.55, ccrasse=(.06, .010, .005), rouille=.35)
M = Matrix.Translation((*HA, -.012)) @ Matrix.Rotation(.35, 4, 'Z') @ Matrix.Rotation(.20, 4, 'Y')          # planté dans le billot, la lame dans le plan x-z
def hache(o): o.matrix_world = M @ o.matrix_world; return o
pts = [(-.115, .0), (.105, .0), (.115, .012), (.115, .105), (-.105, .115), (-.118, .10)]; n = len(pts); me = bpy.data.meshes.new('lame')
me.from_pydata([(px, e, pz) for e, k in ((-.0035, 0), (.0035, 0)) for px, pz in pts], [], [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]); me.materials.append(LAME); o = bpy.data.objects.new('lame', me); S.collection.objects.link(o); hache(ranger(o, 'hachoir') or o)
hache(tube((.110, 0, .085), (.275, 0, .098), .0135, BOIS, 'hachoir', 16)); hache(boule((.278, 0, .098), .017, BOIS, 'hachoir', n=14))

# ---------- lumières : ampoule nue, gueule du four, bougies
lumiere('vive', 'POINT', (0, .02, 1.50), 38, (1, .66, .34), .05); lumiere('vive', 'POINT', (FEU[0], 1.18, FEU[2]), 34, (1, .30, .06), .22)
for x, y, h in BOUGIES: lumiere('vive', 'POINT', (x, y, h + .035), .55, (1, .52, .16), .012)
lumiere('fond', 'AREA', (-.12, .05, .42), 1.1, (.80, .60, .38), .25, (-.045, .9, .58)); lumiere('fond', 'AREA', (.8, -1.3, 1.1), 2.0, (.50, .55, .62), .8, (.2, .2, 0)); lumiere('fond', 'AREA', (1.5, .9, 1.8), 5, (.26, .42, .50), 1.0, (1.4, 1.8, 0))
VUES = {'jeu': ((0, -1.25, .95), (0, 0, .30)), 'assis': ((0, -1.32, .84), (0, .42, .23))}
TAILLES = dict(plateau=(2560, 1997), table=(1536, 1536), fondS=(2048, 1280), coteG=(1024, 804), coteD=(1024, 804), salle=(2560, 2560), **TAILLES_CROUPIER, gobelet=(768, 768), doigt=(512, 512), hachoir=(768, 768))
VUE = {g: 'jeu' for g in TAILLES}
MOBILES = ['paupiere', 'mainD', 'mainG', 'gobelet', 'doigt', 'hachoir']
PLAN = dict(gobelet=[*GOB, RG, HG], doigt=DOI, hachoir=HA, sonnette=SON, ardoise=[list(r) for r in ARDOISE], bougies=BOUGIES, feu=FEU, lampe=LP, oeil=[*OEIL, ROEIL], compteur=[list(r) for r in CPT], ecran=[list(r) for r in ECH], vues=VUES)
apres_export = peindre_oeil
