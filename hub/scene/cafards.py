# Le décor des Cafards : une cuisine à l'abandon, une toile cirée, des bocaux où quelque chose bouge. Le plateau est en z = 0.
from croupier import *

LT, Y0T, Y1T = 1.0, -.85, .71
YM, XM, Z0, HM_ = 1.9, 2.2, -.80, 2.75
T = 'table'; K = 'salle'


def toile(u, v):
    """Toile cirée à carreaux, usée jusqu'à la trame, des ronds de casserole et des taches."""
    x, y = u - LT, v + Y0T; c = .095; a, b = np.floor(u / c) % 2, np.floor(v / c) % 2; n = (a + b)[..., None] / 2; d = np.minimum(np.abs(u / c - np.round(u / c)), np.abs(v / c - np.round(v / c))) * c
    t = np.array([.26, .235, .155], np.float32) * (1 - n) + np.array([.085, .024, .014], np.float32) * n; t = t * (.75 + .9 * bruit(u, v, 1.8, 5) + .25 * bruit(u, v, 14, 6))[..., None]
    h = .0035 * bruit(u, v, 1.4, 4) + .0008 * np.sin(u * 700) * np.sin(v * 700) - .001 * lisse(.0016 - d, 0, .001)
    use = lisse(bruit(u, v, 1.5, 24, 6) + .20 * np.exp(-((y + .55) / .22)**2) + .16 * np.exp(-((y - .34) / .16)**2), .20, .27)[..., None]; bois = np.array([.060, .036, .018]) * (.6 + .9 * bruit(u * .3, v * 7, 5, 8) + .5)[..., None]; t = t * (1 - use) + bois * use; h = h - .0018 * use[..., 0]
    for cx, cy, r in ((-.60, -.36, .105), (.33, .38, .12), (.70, -.52, .09)): rd = np.abs(np.hypot(x - cx, y - cy) - r); t = t * (1 - .75 * (lisse(.010 - rd, 0, .007) * (bruit(u, v, 4, 31) > -.16))[..., None])
    gras = lisse(bruit(u, v, 1.1, 71, 6), .10, .30)[..., None]; t = t * (1 - gras) + t * np.array([.55, .42, .20]) * gras
    sang = lisse(bruit(u, v, 1.4, 93, 6) + .24 * np.exp(-((x + .42)**2 + (y - .10)**2) / .02) + .22 * np.exp(-((x - .30)**2 + (y + .62)**2) / .02), .27, .29)[..., None]
    return h.astype(np.float32), (t * (1 - sang) + np.array([.050, .0045, .0025]) * sang).astype(np.float32)


CIREE = matiere('ciree', None, 4, (.22, .6), .3, crasse=.5, vernis=.25)
paroi('plateau', (-LT, Y0T, 0), (1, 0, 0), (0, 1, 0), 2 * LT, Y1T - Y0T, toile, CIREE, pas=.004)
for y in (Y0T - .02, Y1T + .02): bloc((0, y, -.03), (2 * LT + .10, .045, .07), BOIS, T, bis=.012)
for s in (-1, 1): bloc((s * (LT + .025), (Y0T + Y1T) / 2, -.03), (.045, Y1T - Y0T, .07), BOIS, T, bis=.012)
for i in range(22): bloc((-1.0 + i * .095, Y0T - .046, -.065), (.090, .003, .09 + .02 * math.sin(i * 2.3)), matiere(f'pan{i % 2}', [(.085, .024, .014), (.05, .014, .008)] if i % 2 else [(.24, .215, .14), (.15, .13, .08)], 6, (.3, .6), .2, crasse=.7), T, (0, .04 * math.sin(i * 1.7), 0), bis=.001)      # le bord de la toile pend
CPT = moniteur((-.86, .02, .075), .55, T)


# ---------- les bocaux et ce qu'il y a dedans
CARAPACE = matiere('carapace', [(.045, .014, .005), (.10, .034, .011), (.020, .007, .003)], 60, (.10, .30), .25, crasse=.25, vernis=.9)


def modeler():
    """Un cafard, la tête vers +y, fait une seule fois puis recopié."""
    boule((0, -.012, .010), .013, CARAPACE, 'modele', (.95, 2.1, .62), 12); boule((0, .017, .011), .011, CARAPACE, 'modele', (1.05, .85, .62), 10); boule((0, .028, .009), .006, CARAPACE, 'modele', (1, .9, .8), 6)
    fil([(0, .008, .0185), (0, -.018, .0190), (0, -.036, .013)], .0006, NOIR, 'modele', 0)
    for s in (-1, 1):
        for y0, x1, y1, x2, y2 in ((.014, .018, .022, .024, .036), (.004, .022, .004, .034, -.004), (-.006, .020, -.018, .030, -.042)): fil([(s * .006, y0, .008), (s * x1 * .7, (y0 + y1) / 2, .016), (s * x1, y1, .010), (s * x2, y2, .0008)], .0011, CARAPACE, 'modele', 0)
        fil([(s * .003, .031, .010), (s * .010, .046, .018), (s * .022, .058, .012)], .0005, CARAPACE, 'modele', 0)
    l = GROUPES.pop('modele')
    for o in l:                                              # des centaines de copies : chaque patte reste grossière
        if len(o.data.vertices) > 90: q = o.modifiers.new('d', 'DECIMATE'); q.ratio = .34; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in l]; bpy.context.view_layer.objects.active = l[0]; bpy.ops.object.transform_apply(); bpy.ops.object.join(); o = bpy.context.object; S.collection.objects.unlink(o); return o.data


def insecte(M, e, g):
    o = bpy.data.objects.new('insecte', MODELE); S.collection.objects.link(o); o.matrix_world = M @ Matrix.Scale(e, 4); return ranger(o, g)


MODELE = modeler()
GLAUQUE = matiere('glauque', [(.075, .085, .030), (.13, .125, .050), (.040, .050, .018)], 9, (.06, .22), .15, crasse=.55, vernis=1, coulures=.6)
AMBRE = matiere('ambre', [(.16, .070, .016), (.24, .115, .030), (.07, .025, .008)], 9, (.06, .22), .15, crasse=.55, vernis=1, coulures=.6)


def bocal(x, y, z, r, h, k, dedans, im=None, g=K):
    tube((x, y, z), (x, y, z + h * .86), r, GLAUQUE if k % 2 else AMBRE, g, 28); boule((x, y, z + h * .86), r, GLAUQUE if k % 2 else AMBRE, g, (1, 1, .35), 24); tube((x, y, z + h * .90), (x, y, z + h * 1.04), r * .80, TOLE, g, 28)
    rg = np.random.default_rng(k)
    for i in range(dedans):                                  # collés contre la paroi, ventre au verre
        a = rg.uniform(-2.5, -.6); q = Vector((math.cos(a), math.sin(a), 0)); M = Matrix.Translation((x + q.x * r * .97, y + q.y * r * .97, z + h * rg.uniform(.18, .72))) @ q.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(rg.uniform(0, 6.28), 4, 'Z'); insecte(M, rg.uniform(.9, 1.5) * r / .075, g)
    if im: panneau((x, y - r - .002, z + h * .40), r * 1.25, r * .78, im, g)


for x, y, r, h, k, n in ((-.80, .46, .062, .165, 1, 5), (.84, .44, .070, .15, 2, 6), (.90, .27, .050, .12, 3, 4)): bocal(x, y, 0, r, h, k, n, g=T)
ASS = (.80, .06)                                             # une assiette, un reste, et ceux qui en profitent
pr = [(.040, .000), (.050, .004), (.080, .012), (.084, .016), (.079, .015), (.048, .008), (0, .007)]; n = 40
maille('assiette', [(ASS[0] + r * math.cos(a), ASS[1] + r * math.sin(a), z) for r, z in pr for a in np.linspace(0, 6.2832, n, endpoint=False)], [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(pr) - 1) for j in range(n)], matiere('faience', [(.34, .31, .22), (.44, .41, .30)], 9, (.15, .4), .3, crasse=.6, vernis=.5), T)
for i in range(7): boule((ASS[0] - .02 + .013 * (i % 4), ASS[1] - .012 + .016 * (i // 3), .014), .013, matiere('reste', [(.09, .020, .010), (.15, .050, .020), (.05, .045, .015)], 30, (.12, .4), .8, crasse=.5, vernis=.6), T, (1.2, 1, .7), 14)
for x, y, a, e in ((.835, .085, 2.2, .75), (.760, .035, -.8, .8), (-.70, .30, .6, .8), (-.93, -.42, 2.6, .85), (.93, -.30, 1.2, .8), (.60, .60, -2.2, .75)): insecte(Matrix.Translation((x, y, .012 if .75 < x < .84 else .001)) @ Matrix.Rotation(a, 4, 'Z'), e, T)

# ---------- pièce : carrelage gras, étagères, évier, gazinière, papier tue-mouches
paroi('fondS', (-XM, YM, Z0), (1, 0, 0), (0, 0, 1), 2 * XM, HM_, beton(81, 1.65), CARR, pas=.008)
paroi('coteG', (-XM, -1.6, Z0), (0, 1, 0), (0, 0, 1), YM + 1.6, HM_, beton(82, 1.65), CARR); paroi('coteD', (XM, YM, Z0), (0, -1, 0), (0, 0, 1), YM + 1.6, HM_, beton(83, 1.65), CARR)
bloc((0, .2, Z0 - .05), (2 * XM, 3.8, .1), BETON, K); bloc((0, .2, Z0 + HM_ + .05), (2 * XM, 3.8, .1), BETON, K)
r = np.random.default_rng(12); k = 10
for x0, x1, z in ((-2.0, -.52, .62), (-2.0, -.52, 1.06), (.55, 2.0, .80), (.55, 2.0, 1.24)):
    bloc(((x0 + x1) / 2, YM - .15, z - .015), (x1 - x0, .24, .030), BOIS, K, bis=.006)
    for x in (x0 + .14, x1 - .14): fil([(x, YM - .02, z - .20), (x, YM - .05, z - .06), (x, YM - .24, z - .035)], .010, FER, K)
    x = x0 + .12
    while x < x1 - .10:
        ra = r.uniform(.060, .092); h = r.uniform(.17, .29); bocal(x, YM - .16, z, ra, h, k, int(r.integers(1, 4)), f'pot{k % 4}.png' if r.random() < .6 else None); x += 2 * ra + r.uniform(.015, .10); k += 1
bloc((1.42, YM - .32, Z0 + .42), (.72, .62, .84), TOLE, K, bis=.02); bloc((1.42, YM - .32, Z0 + .86), (.76, .66, .03), FER, K, bis=.008)      # gazinière
for a, b in ((-.17, -.14), (.17, -.14), (-.17, .14), (.17, .14)):
    bpy.ops.mesh.primitive_torus_add(major_radius=.09, minor_radius=.012, major_segments=28, minor_segments=8, location=(1.42 + a, YM - .32 + b, Z0 + .885)); o = bpy.context.object; o.data.materials.append(NOIR); ranger(o, K)
tube((1.25, YM - .46, Z0 + .89), (1.25, YM - .46, Z0 + 1.10), .125, FER, K, 32); tube((1.10, YM - .52, Z0 + 1.05), (.88, YM - .62, Z0 + 1.09), .013, FER, K); boule((1.25, YM - .46, Z0 + 1.09), .118, matiere('soupe', [(.05, .012, .006), (.10, .035, .012)], 22, (.08, .3), 1, crasse=.4, vernis=.9), K, (1, 1, .22), 28)
for i in range(4): tube((1.18 + .16 * i, YM - .63, Z0 + .74), (1.18 + .16 * i, YM - .67, Z0 + .74), .026, NOIR, K, 16)
bloc((-1.38, YM - .30, Z0 + .40), (.95, .58, .80), BOIS, K, bis=.015); bloc((-1.38, YM - .30, Z0 + .83), (1.0, .62, .06), CARR, K, bis=.015); bloc((-1.38, YM - .33, Z0 + .865), (.56, .38, .012), NOIR, K)      # évier
fil([(-1.38, YM - .03, Z0 + 1.02), (-1.38, YM - .10, Z0 + 1.20), (-1.38, YM - .30, Z0 + 1.20), (-1.38, YM - .32, Z0 + 1.06)], .017, FER, K); fil([(-1.38, YM - .32, Z0 + 1.05), (-1.38, YM - .32, Z0 + .92)], .0035, matiere('goutte', [(.05, .008, .004), (.07, .012, .006)], 9, (.1, .2), .1, vernis=1), K)
COLLE = matiere('colle', [(.24, .150, .035), (.33, .22, .06), (.12, .06, .015)], 14, (.10, .35), .5, crasse=.55, vernis=.8)
for x, y, l, s in ((-.62, 1.15, .72, 0), (.70, 1.30, .85, 2), (1.62, .85, .66, 4), (-1.55, .95, .80, 1)):      # rubans tue-mouches, bien pleins
    z1 = Z0 + HM_ - .12; v = []
    for i in range(41): t = i / 40; a = t * 9 + s; v += [(x + .026 * math.cos(a), y + .026 * math.sin(a), z1 - l * t), (x - .026 * math.cos(a), y - .026 * math.sin(a), z1 - l * t)]
    o = maille('ruban', v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(40)], COLLE, K); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .002; tube((x, y, z1), (x, y, Z0 + HM_), .003, NOIR, K, 6); tube((x, y, z1 - l - .03), (x, y, z1 - l), .014, PAPIER, K, 12)
    for i in range(16): t = r.uniform(.05, .98); a = t * 9 + s; d = r.uniform(-.022, .022); boule((x + d * math.cos(a) + .004 * math.sin(a), y + d * math.sin(a) - .004 * math.cos(a), z1 - l * t), .0065, NOIR, K, (1, 1, 1.5), 8)
for i in range(26):                                          # et ceux qui courent sur le mur
    x, z = r.uniform(-2.0, 2.0), r.uniform(-.1, 1.75); insecte(Matrix.Translation((x, YM - .022, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Rotation(r.uniform(0, 6.28), 4, 'Z'), r.uniform(.9, 1.5), K)
tube((-XM, YM - .10, 1.74), (XM, YM - .10, 1.74), .045, FER, K); tube((.32, YM - .08, Z0), (.32, YM - .08, 1.74), .034, FER, K); sac(-.36, 1.52, .22, K, Z0 + .15, 5); sac(.42, 1.58, .19, K, Z0 + .13, 7)
LP = (0, .02, 1.46); fil([(0, .02, 1.56), (.02, .02, 1.75), (0, .02, Z0 + HM_)], .007, NOIR, K)      # une vieille suspension de cuisine
bpy.ops.mesh.primitive_cone_add(radius1=.25, radius2=.06, depth=.13, location=(0, .02, 1.52), vertices=40, end_fill_type='NOTHING'); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(matiere('email', [(.17, .19, .13), (.25, .27, .19), (.06, .05, .03)], 5, (.15, .4), .3, crasse=.6, rouille=.5, vernis=.4)); k_ = o.modifiers.new('s', 'SOLIDIFY'); k_.thickness = .007; ranger(o, K)
boule((0, .02, 1.475), .040, lueur('ampoule', (.95, .85, .45), 5), K, (1, 1, 1.2), 20)

OEIL, ROEIL, ECH = croupier(manteau=((.060, .064, .038), (.105, .108, .066), (.050, .018, .008)), crasse=.75, ccrasse=(.040, .016, .005))

# ---------- ce qui bouge
JETONS = dict(vrai=(.36, .02), faux=(.52, .02))
for nom, (x, y) in JETONS.items(): bloc((x, y, .0125), (.135, .072, .025), BOIS, nom, bis=.004); panneau((x, y, .0256), .122, .060, nom + '.png', nom, (0, 0, 0))
INS = (.0, -.02); insecte(Matrix.Translation((*INS, .001)), 1.0, 'insecte')

# ---------- lumières : jaune gras au-dessus, vert dans les bocaux, rouge sous la casserole
lumiere('vive', 'POINT', (0, .02, 1.42), 29, (1, .86, .42), .06)
lumiere('fond', 'AREA', (-1.25, YM - .55, 1.40), 9, (.42, .72, .24), .7, (-1.25, YM, .8)); lumiere('fond', 'AREA', (1.25, YM - .60, 1.55), 7, (.42, .72, .24), .7, (1.25, YM, 1.0)); lumiere('fond', 'POINT', (1.25, YM - .62, Z0 + .92), 3.2, (1, .22, .05), .08)
lumiere('fond', 'AREA', (-.12, .05, .42), 1.2, (.70, .74, .42), .25, (-.045, .9, .58)); lumiere('fond', 'AREA', (.8, -1.3, 1.1), 1.8, (.55, .62, .55), .8, (.2, .2, 0)); lumiere('fond', 'AREA', (0, .6, 1.7), 3, (.55, .72, .40), 1.8, (0, 1.6, 0))
VUES = {'jeu': ((0, -1.25, .95), (0, 0, .30)), 'assis': ((0, -1.32, .84), (0, .42, .23)), 'table': ((0, -.95, .72), (0, -.20, 0))}
TAILLES = dict(plateau=(2560, 1997), table=(1536, 1536), fondS=(2048, 1280), coteG=(1024, 804), coteD=(1024, 804), salle=(2560, 2560), **TAILLES_CROUPIER, vrai=(384, 384), faux=(384, 384), insecte=(256, 256))
VUE = {g: 'jeu' for g in TAILLES}
MOBILES = ['paupiere', 'mainD', 'mainG', 'vrai', 'faux', 'insecte']
PLAN = dict(objets=dict(**JETONS, insecte=INS), lampe=LP, oeil=[*OEIL, ROEIL], compteur=[list(r_) for r_ in CPT], ecran=[list(r_) for r_ in ECH], vues={**VUES, 'jeu': [[0, -1.42, .96], [0, .1, .36]]})  # un peu en retrait : sa tête entière, et nos cartes
apres_export = peindre_oeil
