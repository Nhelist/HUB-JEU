# Le décor de Chevrotine : la table, le croupier, le fusil et les objets. Le plateau de la table est en z = 0.
from base import *
from PIL import Image, ImageDraw, ImageFilter

LT, Y0T, Y1T = 1.0, -.85, .71                     # table : demi-largeur, bord du joueur, bord du croupier
YM, XM, Z0, HM_ = 1.9, 2.2, -.80, 2.75            # pièce : fond, côtés, sol, hauteur
T = 'table'; K = 'salle'
SLOTS = dict(joueur=[(x, y) for y in (-.24, -.42) for x in (-.66, -.47, .47, .66)], croupier=[(x, y) for y in (.10, .28) for x in (-.66, -.47, .47, .66)])
CASE = .17


# ---------- table
def tapis(u, v):
    x, y = u - LT, v + Y0T
    t = np.array([.052, .064, .031], np.float32) * (1 + 1.3 * bruit(u, v, 2.2, 3))[..., None]
    h = .004 * bruit(u, v, 3, 4) + .0015 * bruit(u, v, 24, 6, 3); trait = np.zeros_like(u)
    for c in SLOTS.values():
        for cx, cy in c:
            d = np.maximum(np.abs(x - cx), np.abs(y - cy)); trait = np.maximum(trait, lisse(.0055 - np.abs(d - CASE / 2), 0, .003))
    for yy in (-.335, .19):
        d = np.maximum(np.abs(x) - .30, np.abs(y - yy) - .045); trait = np.maximum(trait, lisse(.0040 - np.abs(d), 0, .003))
    trait *= np.clip(.95 - 2.4 * np.clip(bruit(u, v, 5, 8) + .05, 0, 1), 0, 1); t = t * (1 - trait[..., None]) + np.array([.34, .30, .19]) * trait[..., None]
    sang = lisse(bruit(u, v, 1.5, 47, 6) + .30 * np.exp(-((x - .12)**2 + (y + .55)**2) / .035) + .24 * np.exp(-((x + .33)**2 + (y - .42)**2) / .02), .20, .235)[..., None]
    brule = lisse(bruit(u, v, 2.6, 60, 4), .27, .33)[..., None]
    t = t * (1 - .9 * brule) ; return h.astype(np.float32), (t * (1 - sang) + np.array([.050, .0045, .0025]) * sang).astype(np.float32)


TAPIS = matiere('tapis', None, 3, (.7, 1), .7, crasse=.55)
paroi('tapis', (-LT, Y0T, 0), (1, 0, 0), (0, 1, 0), 2 * LT, Y1T - Y0T, tapis, TAPIS, pas=.004)
for y in (Y0T - .035, Y1T + .035): bloc((0, y, -.012), (2 * LT + .14, .075, .062), BOIS, T, bis=.02)
for s in (-1, 1): bloc((s * (LT + .035), (Y0T + Y1T) / 2, -.012), (.075, Y1T - Y0T, .06), BOIS, T, bis=.02)
CPT = Matrix.Translation((-.86, -.06, .075)) @ Matrix.Rotation(.62, 4, 'Z') @ Matrix.Rotation(-.25, 4, 'X')        # compteur
o = bloc((0, 0, 0), (.24, .15, .17), TELE, T, bis=.02); o.matrix_world = CPT @ Matrix.Translation((0, .03, 0)); o = bloc((0, 0, 0), (.20, .02, .13), NOIR, T, bis=.012); o.matrix_world = CPT @ Matrix.Translation((0, -.043, 0))
fil([(-.90, .02, .04), (-.96, .16, .02), (-.98, .4, .015), (-1.02, .6, .0), (-1.05, .7, -.3)], .006, NOIR, T)
tube((.86, -.10, 0), (.86, -.10, .022), .058, FER, T)                                                               # cendrier
for i in range(6): t = i * 1.1; tube((.86 + .03 * math.cos(t), -.10 + .03 * math.sin(t), .024), (.86 + .066 * math.cos(t), -.10 + .066 * math.sin(t), .03), .0042, PAPIER, T, 8)
tube((.90, .10, 0), (.90, .10, .085), .030, TOUCHE, T)
# ---------- pièce
FAN = (-1.18, .86, .36)                                                                                              # ventilateur : x, z, rayon
paroi('fondS', (-XM, YM, Z0), (1, 0, 0), (0, 0, 1), 2 * XM, HM_, beton(21, 1.55), CARR, [(FAN[0] + XM - FAN[2], FAN[0] + XM + FAN[2], FAN[1] - Z0 - FAN[2], FAN[1] - Z0 + FAN[2]), (.95 + XM, 1.75 + XM, 0, 2.0)], pas=.008)
paroi('coteG', (-XM, -1.6, Z0), (0, 1, 0), (0, 0, 1), YM + 1.6, HM_, beton(22, 1.55), CARR); paroi('coteD', (XM, YM, Z0), (0, -1, 0), (0, 0, 1), YM + 1.6, HM_, beton(23, 1.55), CARR)
bloc((0, .2, Z0 - .05), (2 * XM, 3.8, .1), BETON, K); bloc((0, .2, Z0 + HM_ + .05), (2 * XM, 3.8, .1), BETON, K)
for s in (-1, 1): bloc((FAN[0] + s * FAN[2], YM + .06, FAN[1]), (.05, .22, 2 * FAN[2] + .1), FER, K); bloc((FAN[0], YM + .06, FAN[1] + s * FAN[2]), (2 * FAN[2] + .1, .23, .05), FER, K)
for s in (-1, 1): bloc((1.35 + s * .42, YM, Z0 + 1), (.09, .16, 2.05), BOIS, K)
bloc((1.35, YM, Z0 + 2.04), (.95, .16, .10), BOIS, K); bloc((1.35 + .62, YM - .42, Z0 + 1), (.05, .82, 1.98), TOLE, K, (0, 0, -.35))
bloc((1.35, YM + 1.6, .4), (2.4, .05, 3), lueur('rougeP', (1, .045, .015), .42), K)
sculpture('man', NOIR, K, Matrix.Translation((1.42, YM + .75, Z0)) @ Matrix.Translation((-1.93, -3.35, .38)), .3)
tube((-XM, YM - .12, 1.62), (XM, YM - .12, 1.62), .05, FER, K); tube((-XM, YM - .1, 1.48), (.2, YM - .1, 1.48), .022, FER, K); tube((.2, YM - .1, 1.48), (.2, YM - .1, 2), .022, FER, K); tube((-1.9, YM - .1, Z0), (-1.9, YM - .1, 2), .045, FER, K)
for x, y, n in ((-.62, 1.5, 11), (-1.62, 1.35, 16), (.62, 1.62, 7), (.86, 1.3, 13), (-.36, 1.7, 5)): chaine(x, y, Z0 + HM_, n, K)
sac(-1.60, 1.35, .26, K, .15, 5)
LP = (0, -.02, 1.46)
fil([(0, -.02, 1.53), (.02, -.02, 1.75), (0, -.02, Z0 + HM_)], .007, NOIR, K)
bpy.ops.mesh.primitive_cone_add(radius1=.20, radius2=.045, depth=.14, location=(0, -.02, 1.50), vertices=36, end_fill_type='NOTHING'); o = bpy.context.object; o.data.materials.append(TOLE); k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = .007; ranger(o, K)
for i in range(5):                                                                                                    # pales, tournées dans le jeu
    a = i * 2 * math.pi / 5; o = bloc((0, 0, 0), (.13, .006, .29), FER, 'pales', bis=.002); o.matrix_world = Matrix.Translation((FAN[0], YM + .10, FAN[1])) @ Matrix.Rotation(a, 4, 'Y') @ Matrix.Translation((0, 0, .18)) @ Matrix.Rotation(.45, 4, 'Z')
o = bloc((0, 0, 0), (.10, .10, .10), FER, 'pales', bis=.04); o.matrix_world = Matrix.Translation((FAN[0], YM + .10, FAN[1]))
bloc((FAN[0], YM + .5, FAN[1]), (1.4, .02, 1.4), lueur('jour', (.75, .62, .25), .55), K)

# ---------- croupier : la sculpture de la roulette, à l'échelle de cette table
ECH = Matrix.Translation((0, .03, -.09)) @ Matrix.Scale(.5, 4)
FL = matiere('chair', [(.23, .06, .04), (.36, .15, .10), (.12, .02, .018)], 9, (.12, .38), .6, crasse=.35, ccrasse=(.05, .004, .003), vernis=.6)
PEAU = matiere('peau', [(.30, .25, .155), (.46, .40, .27), (.21, .105, .085)], 9, (.32, .62), .55, crasse=.62, ccrasse=(.03, .016, .008))
MANTEAU = matiere('manteau', [(.012, .012, .010), (.028, .027, .021)], 8, (.45, .85), .5, crasse=.5)
CHEMISE = matiere('chemise', [(.24, .21, .14), (.33, .30, .21), (.10, .03, .015)], 7, (.7, .95), .4, crasse=.6, ccrasse=(.05, .022, .01)); CRAVATE = matiere('cravate', [(.06, .006, .004), (.10, .012, .008)], 12, (.5, .8), .4)
ONGLE = matiere('ongle', [(.05, .03, .015), (.13, .09, .04)], 30, (.3, .5), .4, crasse=.7)
IVOIRE = matiere('ivoire', [(.62, .52, .30), (.74, .66, .45), (.30, .17, .06)], 14, (.12, .35), .3, crasse=.3, ccrasse=(.10, .045, .015), vernis=.5)
sculpture('coat', MANTEAU, 'corps', ECH, .25); sculpture('shirt', CHEMISE, 'corps', ECH, .25); sculpture('tie', CRAVATE, 'corps', ECH, .3); sculpture('neck', FL, 'corps', ECH, .3)
sculpture('tv', TELE, 'tete', ECH, .14)


def mains():
    d = np.load(OUT + 'm_hand.npz'); v, f = d['v'].copy(), d['f']
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([f[:, :2], f[:, 1:]]); _, lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(v),) * 2), False); f = f[lb[f[:, 0]] == np.bincount(lb).argmax()]
    n = np.load(OUT + 'm_nails.npz')
    for g, mx in (('mainD', False), ('mainG', True)):                 # D : à droite de l'écran
        for vv, ff, m, r in ((v, f, PEAU, .12), (n['v'], n['f'], ONGLE, .4)):
            vv = vv.copy()
            if mx: vv[:, 0] *= -1; ff = ff[:, ::-1]
            o = maille(g, vv, ff, m, g); k = o.modifiers.new('d', 'DECIMATE'); k.ratio = r; o.matrix_world = Matrix.Translation((0, 0, -.052)) @ ECH


mains()


def chair(fermee):
    fb = lambda x, z, f, s, o=5: bruit(x + 3, z + 3, f * .5, s, o); cl = 0 if fermee else 1
    u, v = np.meshgrid(np.linspace(0, 1, 260, dtype=np.float32), np.linspace(0, 1, 210, dtype=np.float32))
    x = (u - .5) * 1.02; z = (v - .5) * .84; r = np.hypot(x, z); a = np.arctan2(z, x)
    n = fb(x, z, 6, 11); wr = np.sin(r * 70 + 15 * fb(x, z, 3, 12)) * .010 * np.clip((r - .17) * 7, 0, 1) * np.clip((.42 - r) * 8, 0, 1); rd = np.sin(a * 19 + 9 * fb(x, z, 3, 14)) * .012 * np.clip((r - .2) * 8, 0, 1)
    base = 1.70 - .03 * np.cos(x * 3) + .05 * n + wr + rd + .10 * np.clip(r - .34, 0, 1); sp = 1.80 - np.sqrt(np.maximum(.252**2 - r * r, 0)); k = .05; h = np.clip(.5 + .5 * (sp - base) / k, 0, 1); y = sp + (base - sp) * h - k * h * (1 - h)
    q = np.clip(1 - (x / .205)**2, 0, 1)**.8; t = .22 * x; up = .140 * q * cl - .02 * (1 - cl) + t * .25; lo = -.100 * q * cl - .02 * (1 - cl) + t * .25; m = np.minimum(up - z, z - lo) + .006 * fb(x, z, 14, 15); m = np.where(np.abs(x) < .205, m, -.05)
    y = y - .020 * np.exp(-((m + .014) / .014)**2) - .010 * np.exp(-((m + .055) / .012)**2) + .006 * n
    if fermee: y = y + .02 * np.exp(-(m / .006)**2); garde = r < .30
    else: garde = m < .004
    p = np.stack([x - .09, y - (.004 if fermee else 0), z + 1.33], -1).reshape(-1, 3); i = np.arange(p.shape[0]).reshape(u.shape); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    f = f[garde.ravel()[f].all(1)]; g = 'paupiere' if fermee else 'tete'
    o = maille(g, p, f, FL, g); o.matrix_world = ECH; k = o.modifiers.new('d', 'DECIMATE'); k.ratio = .22


chair(False); chair(True)
OEIL = ECH @ Vector((-.09, 1.80, 1.33)); ROEIL = .5 * .215

# ---------- fusil : canon vers +x, posé à plat
FU = (-.06, -.07, .030); F_ = 'fusil'
ACIER = matiere('acier', [(.030, .030, .028), (.085, .083, .075)], 14, (.18, .5), .35, metal=.7, crasse=.4, rouille=.35)
NOYER = matiere('noyer', [(.07, .030, .012), (.16, .075, .030), (.035, .015, .007)], 9, (.22, .5), .5, crasse=.45, vernis=.3)
LAITON = matiere('laiton', [(.30, .19, .05), (.45, .30, .09)], 30, (.2, .45), .2, metal=.8, crasse=.4)


def couler(sections, m, g, n=20):
    """Volume arrondi le long de x : (x, z, largeur, hauteur) par tranche."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); c, s = np.cos(a), np.sin(a); r = 1 / (np.abs(c)**3.2 + np.abs(s)**3.2)**(1 / 3.2)
    v = [(FU[0] + x, FU[1] + w / 2 * ci * ri, FU[2] + z + h / 2 * si * ri) for x, z, w, h in sections for ci, si, ri in zip(c, s, r)]; k = len(sections)
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(k - 1) for j in range(n)] + [tuple(range(n)), tuple(range((k - 1) * n, k * n))[::-1]]
    me = bpy.data.meshes.new('c'); me.from_pydata([tuple(map(float, q)) for q in v], [], f); me.materials.append(m); o = bpy.data.objects.new('c', me); S.collection.objects.link(o); bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.shade_smooth_by_angle(); return ranger(o, g)


def ft(x0, x1, z, r, m, g): return tube((FU[0] + x0, FU[1], FU[2] + z), (FU[0] + x1, FU[1], FU[2] + z), r, m, g, 24)


couler([(-.335, -.034, .034, .092), (-.325, -.034, .040, .100), (-.22, -.022, .038, .078), (-.14, -.012, .034, .052), (-.09, -.006, .033, .046), (-.06, -.002, .034, .050)], NOYER, F_)
couler([(-.342, -.034, .036, .096), (-.333, -.034, .038, .101)], NOIR, F_)
couler([(-.075, .002, .034, .052), (-.065, .006, .040, .062), (.055, .008, .040, .062), (.075, .008, .034, .050)], ACIER, F_)
bloc((FU[0] + .02, FU[1] - .020, FU[2] + .014), (.062, .004, .020), NOIR, F_, bis=.001); ft(.07, .31, .022, .0135, ACIER, F_); ft(.07, .30, -.006, .0125, ACIER, F_)
couler([(.135, -.006, .040, .036), (.145, -.006, .046, .042)] + [(.15 + i * .012, -.006, .046 - .006 * (i % 2), .042 - .006 * (i % 2)) for i in range(12)] + [(.295, -.006, .046, .042), (.303, -.006, .040, .036)], NOYER, F_)
fil([(FU[0] - .06, FU[1], FU[2] - .020), (FU[0] - .055, FU[1], FU[2] - .052), (FU[0] - .01, FU[1], FU[2] - .054), (FU[0] + .012, FU[1], FU[2] - .022)], .0035, ACIER, F_); fil([(FU[0] - .022, FU[1], FU[2] - .022), (FU[0] - .028, FU[1], FU[2] - .034), (FU[0] - .020, FU[1], FU[2] - .044)], .003, ACIER, F_)
ft(.300, .3105, .022, .0095, VIDE, F_)
ft(.30, .47, .022, .0130, ACIER, 'canon'); ft(.30, .40, -.006, .0122, ACIER, 'canon'); ft(.398, .408, -.006, .0135, ACIER, 'canon'); ft(.462, .4705, .022, .0092, VIDE, 'canon'); boule((FU[0] + .455, FU[1], FU[2] + .038), .0035, LAITON, 'canon', n=8)
# cartouches
ROUGE = matiere('rouge', [(.30, .020, .012), (.42, .035, .020)], 40, (.25, .5), .3, crasse=.45); GRIS = matiere('gris', [(.10, .13, .17), (.17, .20, .24)], 40, (.25, .5), .3, crasse=.45)
CART = {'cartVive': (.10, -.20), 'cartBlanche': (.16, -.20)}
for g, m in (('cartVive', ROUGE), ('cartBlanche', GRIS)): x, y = CART[g]; tube((x, y, .016), (x, y, .060), .0105, m, g, 18); tube((x, y, 0), (x, y, .018), .0112, LAITON, g, 18); tube((x, y, 0), (x, y, .002), .0130, LAITON, g, 18); tube((x, y, .0585), (x, y, .0612), .007, m, g, 12)
DENT = (.02, -.335, .024)
sculpture('molar', IVOIRE, 'dent', Matrix.Translation(DENT) @ Matrix.Rotation(1.25, 4, 'X') @ Matrix.Scale(.043, 4), .25)

# ---------- objets, chacun posé sur une case
OB = {}


def poser(nom, camp, i): x, y = SLOTS[camp][i]; OB[nom] = (x, y); return x, y


x, y = poser('loupe', 'joueur', 0); bpy.ops.mesh.primitive_torus_add(major_radius=.040, minor_radius=.005, major_segments=36, minor_segments=8, location=(x + .018, y + .018, .010)); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(LAITON); ranger(o, 'loupe')
tube((x - .010, y - .010, .010), (x - .062, y - .062, .010), .0085, BOIS, 'loupe', 14); tube((x - .008, y - .008, .010), (x - .018, y - .018, .010), .0095, LAITON, 'loupe', 14)
x, y = poser('cigarettes', 'joueur', 1); bloc((x, y - .01, .013), (.062, .092, .025), PAPIER, 'cigarettes', (0, 0, .12), bis=.002); panneau((x, y - .01, .0262), .058, .087, 'paquet.png', 'cigarettes', (0, .12, 0))
for i in range(3): tube((x - .018 + i * .013, y + .03, .014), (x - .024 + i * .013, y + .062 + .012 * (i % 2), .014), .0042, TOUCHE, 'cigarettes', 10)
x, y = poser('biere', 'joueur', 2); g = 'biere'; tube((x, y, .006), (x, y, .108), .032, matiere('alu', [(.20, .17, .10), (.34, .28, .16)], 12, (.25, .5), .4, metal=.5, crasse=.5, rouille=.4), g, 32); tube((x, y, .104), (x, y, .113), .028, FER, g, 32); tube((x, y, 0), (x, y, .008), .028, FER, g, 32); panneau((x, y - .0325, .058), .040, .044, 'canette.png', g); bloc((x, y - .006, .114), (.012, .022, .002), FER, g, bis=.0005)
x, y = poser('scie', 'joueur', 3); g = 'scie'
me = bpy.data.meshes.new('lame'); pts = [(-.070, .020), (.040, .030)] + [(.040 - i * .0055, -.012 - .006 * (i % 2)) for i in range(21)]; n = len(pts); vs = [(x + a, y + b, z) for z in (.008, .0105) for a, b in pts]
me.from_pydata(vs, [], [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]); me.materials.append(ACIER); o = bpy.data.objects.new('lame', me); S.collection.objects.link(o); ranger(o, g)
for dy, l in ((.030, .035), (-.022, .035)): bloc((x + .055, y + dy, .010), (l, .016, .018), BOIS, g, bis=.005)
bloc((x + .040, y + .004, .010), (.014, .062, .018), BOIS, g, bis=.005); bloc((x + .070, y + .004, .010), (.014, .062, .018), BOIS, g, bis=.005)
x, y = poser('menottes', 'joueur', 4); g = 'menottes'
for s in (-1, 1):
    bpy.ops.mesh.primitive_torus_add(major_radius=.030, minor_radius=.0055, major_segments=32, minor_segments=8, location=(x + s * .038, y + s * .012, .0065 + .002 * s)); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(ACIER); ranger(o, g); bloc((x + s * .014, y + s * .004, .0075), (.016, .020, .012), ACIER, g, (0, 0, .3), bis=.002)
for i in range(3): bpy.ops.mesh.primitive_torus_add(major_radius=.0065, minor_radius=.0018, major_segments=12, minor_segments=6, location=(x + (i - 1) * .008, y - .004, .010), rotation=((i % 2) * 1.5, 0, 0)); o = bpy.context.object; o.data.materials.append(ACIER); ranger(o, g)
x, y = poser('telephone', 'joueur', 5); g = 'telephone'; bloc((x, y - .022, .009), (.050, .062, .017), NOIR, g, bis=.004); bloc((x, y + .040, .022), (.050, .062, .012), NOIR, g, (.42, 0, 0), bis=.004); o = bloc((x, y + .0385, .0288), (.036, .038, .002), matiere('lcd', [(.05, .09, .04), (.08, .13, .06)], 20, (.1, .3), .1, crasse=.3, emit=.5), g, (.42, 0, 0), bis=.0005)
for i in range(12): bloc((x - .014 + .014 * (i % 3), y - .004 - .011 * (i // 3), .0185), (.010, .0075, .003), TOUCHE, g, bis=.001)
tube((x + .021, y + .06, .032), (x + .021, y + .085, .044), .0028, NOIR, g, 8)
x, y = poser('inverseur', 'joueur', 6); g = 'inverseur'; bloc((x, y, .017), (.078, .098, .034), TOLE, g, (0, 0, -.1), bis=.004); bloc((x + .002, y - .012, .035), (.034, .042, .004), NOIR, g, (0, 0, -.1), bis=.001); tube((x + .002, y - .012, .036), (x + .002, y - .026, .060), .0045, FER, g, 12); boule((x + .002, y - .027, .062), .0075, ROUGE, g, n=12); panneau((x + .004, y + .030, .0348), .046, .022, 'inv.png', g, (0, -.1, 0))
fil([(x - .03, y + .045, .02), (x - .05, y + .07, .012), (x - .02, y + .078, .01), (x + .01, y + .06, .012), (x + .02, y + .048, .02)], .0022, ROUGE, g)
x, y = poser('adrenaline', 'joueur', 7); g = 'adrenaline'; a = lambda t: (x - .055 + t * .080, y - .040 + t * .060, .0125)
tube(a(0), a(.95), .0115, matiere('verre', [(.42, .38, .24), (.55, .50, .33)], 20, (.08, .2), .1, crasse=.35, vernis=1), g, 18); tube(a(.15), a(.62), .0120, matiere('jus', [(.42, .20, .015), (.55, .28, .03)], 30, (.1, .2), .1, crasse=.2), g, 18); tube(a(-.10), a(.02), .0165, NOIR, g, 18); tube(a(-.32), a(0), .0035, FER, g, 8); tube(a(-.36), a(-.30), .0125, NOIR, g, 14); tube(a(.95), a(1.06), .006, FER, g, 12); tube(a(1.06), a(1.42), .0011, ACIER, g, 6)
OB['pilules'] = (.30, -.20); x, y = OB['pilules']; g = 'pilules'; tube((x, y, 0), (x, y, .062), .026, matiere('ambre', [(.30, .10, .015), (.42, .16, .03)], 16, (.12, .3), .2, crasse=.45, vernis=.6), g, 28); tube((x, y, .060), (x, y, .078), .0285, TOUCHE, g, 28); panneau((x, y - .0265, .032), .036, .030, 'flacon.png', g)
tube((x + .036, y - .020, .004), (x + .044, y - .026, .004), .0042, TOUCHE, g, 10); tube((x - .034, y - .028, .004), (x - .028, y - .036, .004), .0042, TOUCHE, g, 10)

# ---------- lumières
lumiere('vive', 'POINT', LP, 20, (1, .80, .46), .05)
lumiere('fond', 'AREA', (1.35, YM + .5, .5), 26, (1, .05, .02), .7, (.2, 0, .1)); lumiere('fond', 'AREA', (FAN[0], YM + .3, FAN[1]), 9, (.85, .72, .32), .6, (.2, 0, 0))
lumiere('fond', 'AREA', (-.12, .05, .42), 1.6, (.62, .85, .50), .25, (-.045, .9, .58)); lumiere('fond', 'AREA', (.8, -1.3, 1.1), 1.6, (.55, .68, .60), .8, (.2, .2, 0)); lumiere('fond', 'AREA', (0, .6, 1.8), 5, (.55, .72, .52), 1.8, (0, 1.6, 0))
VUES = {'assis': ((0, -1.32, .84), (0, .42, .23)), 'table': ((0, -.80, .62), (0, -.14, 0)), 'face': ((0, -.45, .62), (-.03, .9, .55))}
TAILLES = dict(tapis=(2560, 1997), table=(1024, 1024), fondS=(2048, 1280), coteG=(1024, 804), coteD=(1024, 804), salle=(2048, 2048), pales=(384, 384), corps=(1024, 1024), tete=(1536, 1536), paupiere=(512, 512), mainD=(1024, 1024), mainG=(1024, 1024), fusil=(1280, 1280), canon=(384, 384), cartVive=(192, 192), cartBlanche=(192, 192), dent=(192, 192), **{n: (512, 512) for n in OB})
VUE = {g: 'assis' for g in TAILLES}
MOBILES = ['pales', 'paupiere', 'mainD', 'mainG', 'fusil', 'canon', 'cartVive', 'cartBlanche', 'dent', *OB]
PLAN = dict(slots=SLOTS, objets=OB, fusil=FU, canon=[.47, .31, .022], cartouches=CART, dent=DENT, lampe=LP, oeil=[*OEIL, ROEIL], compteur=[list(r) for r in CPT], ventilateur=[FAN[0], YM + .10, FAN[1]], ecran=[list(r) for r in ECH], vues=VUES)


def apres_export(dossier):
    """L'œil, peint à plat puis plaqué sur une boule dans le jeu."""
    rg = np.random.default_rng(2); n = 1024; im = Image.new('RGB', (n, n), (196, 176, 128)); d = ImageDraw.Draw(im)
    def veine(x, y, a, w, l):
        for _ in range(l):
            a += rg.normal(0, .28); nx, ny = x + 9 * math.cos(a), y + 9 * math.sin(a)
            if math.hypot(nx - 512, ny - 512) < 215: return
            d.line([x, y, nx, ny], fill=(int(120 + rg.integers(0, 30)), 18, 10), width=max(1, int(w))); x, y = nx, ny; w *= .985
            if rg.random() < .09 and w > 1.2: veine(x, y, a + rg.choice([-.7, .7]), w * .7, l // 2)
    for i in range(60): t = rg.uniform(0, 6.28); veine(512 + 490 * math.cos(t), 512 + 490 * math.sin(t), t + math.pi + rg.normal(0, .3), rg.uniform(2, 6), 46)
    e = np.asarray(im.filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255; y, x = np.mgrid[0:n, 0:n] - 512.; r = np.hypot(x, y); t = np.arctan2(y, x)
    e = e * (1 - np.clip((r - 250) / 330, 0, 1)[..., None] * np.array([.25, .62, .66])); f = .5 + .5 * np.sin(t * 70 + 5 * np.sin(t * 9) + r * .03); f = f * .5 + .5 * np.abs(np.sin(t * 23 + np.sin(r * .05) * 1.5))
    i = np.array([.20, .26, .10]) * (.35 + f[..., None]) + np.array([.26, .15, .03]) * np.exp(-((r - 95) / 26)**2)[..., None]; i *= np.clip((205 - r) / 46, .06, 1)[..., None]; i *= np.clip((r - 66) / 9, 0, 1)[..., None]
    k = np.clip((208 - r) / 16, 0, 1)[..., None]; Image.fromarray((np.clip(e * (1 - k) + i * k, 0, 1) * 255).astype('uint8')).resize((512, 512), Image.LANCZOS).save(dossier + 'oeil.webp', quality=88)
