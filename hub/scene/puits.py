# Le décor du Puits : une cave voûtée, un puits en travers de la table, une chaîne. La dalle est en z = 0.
from croupier import *

LT, Y0T, Y1T = 1.0, -.85, .71
YM, XM, Z0, HM_ = 1.9, 2.2, -.80, 2.75
T = 'table'; K = 'salle'
PX, PY, RP, RM = .20, .0, .215, .355                                     # puits : centre, rayon du trou, rayon de la margelle


def dalle(u, v):
    """Grandes pierres usées, mousse dans les joints, traces mouillées autour du trou."""
    x, y = u - LT, v + Y0T; w = .05 * bruit(u, v, 1.4, 3, 4); l, h = .46, .33; j = np.floor((v + w) / h); fu = (u + w) / l + .5 * (j % 2); i = np.floor(fu)
    d = np.minimum(np.minimum(fu - i, 1 - fu + i) * l, np.minimum((v + w) / h - j, 1 - (v + w) / h + j) * h); joint = 1 - lisse(d, .004, .018)
    f = bruit(u, v, 5, 11, 6); t = np.array([.105, .105, .085], np.float32) * ((.7 + .55 * hasard(i, j, 4)) * (1 + 1.1 * f))[..., None]; r = np.hypot(x - PX, y - PY)
    mousse = (lisse(joint + .9 * bruit(u, v, 3, 21), .45, .8) * lisse(bruit(u, v, 1.1, 30) + .1, 0, .2))[..., None]; t = t * (1 - .75 * joint[..., None]) * (1 - mousse) + np.array([.022, .040, .012]) * mousse
    eau = lisse(.62 - r + .35 * bruit(u, v, 2.2, 40), 0, .16)[..., None]; t = t * (1 - .55 * eau)
    sang = lisse(bruit(u, v, 1.7, 63, 6) + .30 * np.exp(-((x + .18)**2 + (y + .46)**2) / .018), .24, .28)[..., None]
    return (-.012 * joint + .006 * f + .003 * bruit(u, v, 18, 9)).astype(np.float32), (t * (1 - sang) + np.array([.050, .005, .003]) * sang).astype(np.float32)


PIERRE = matiere('pierre', [(.075, .075, .060), (.15, .148, .118), (.030, .040, .020)], 5, (.35, .85), .9, crasse=.6)
DALLE = matiere('dalle', None, 4, (.22, .8), .6, crasse=.4)
q = .235; paroi('plateau', (-LT, Y0T, 0), (1, 0, 0), (0, 1, 0), 2 * LT, Y1T - Y0T, dalle, DALLE, trous=[(LT + PX - q, LT + PX + q, PY - q - Y0T, PY + q - Y0T)], pas=.004)
for y in (Y0T - .02, Y1T + .02): bloc((0, y, -.09), (2 * LT + .08, .05, .18), PIERRE, T, bis=.02)
for s in (-1, 1): bloc((s * (LT + .025), (Y0T + Y1T) / 2, -.09), (.05, Y1T - Y0T, .18), PIERRE, T, bis=.02)
# margelle : quinze pierres en couronne, et la gorge du puits dessous
rg = np.random.default_rng(6); N = 15
for i in range(N):
    a0, a1 = (i + .03) * 2 * math.pi / N, (i + .97) * 2 * math.pi / N; hz = .050 + rg.uniform(-.008, .010); n = 7; v_, f_ = [], []
    for k in range(n):
        a = a0 + (a1 - a0) * k / (n - 1); c, s = math.cos(a), math.sin(a); e = .008 if k in (0, n - 1) else 0
        for r, z in ((RP, -.10), (RP, hz - .012 - e), (RP + .014, hz - e), (RM - .018, hz - .004 - e), (RM, hz - .022 - e), (RM + .004, -.02)): v_.append((PX + r * c, PY + r * s, z))
    for k in range(n - 1):
        for m in range(5): p = k * 6 + m; f_.append((p, p + 1, p + 7, p + 6))
    f_ += [tuple(range(6))[::-1], tuple(range((n - 1) * 6, n * 6))]; maille('marg', v_, f_, PIERRE, T, False)
a = np.linspace(0, 2 * np.pi, 41)[:-1]; pr = [(RP + .012, -.06), (RP + .020, -.30), (RP + .010, -.34), (RP + .022, -.62), (RP + .012, -.66), (RP + .02, -1.6), (.0005, -1.6)]
maille('gorge', [(PX + r * (1 + .02 * math.sin(7 * t + z * 9)) * math.cos(t), PY + r * math.sin(t), z) for r, z in pr for t in a], [(j * 40 + i, (j + 1) * 40 + i, (j + 1) * 40 + (i + 1) % 40, j * 40 + (i + 1) % 40)[::-1] for j in range(len(pr) - 1) for i in range(40)], PIERRE, 'gorge')
CPT = moniteur((-.52, .0, .075), .34, T)
# deux bourses de cuir pour l'or à l'abri
CUIR = matiere('cuir', [(.055, .028, .013), (.11, .058, .028)], 14, (.4, .75), .7, crasse=.5, vernis=.15)
SACS = dict(joueur=(-.56, -.42), croupier=(-.74, .36))
for (x, y), r in ((SACS['joueur'], .080), (SACS['croupier'], .070)):
    pr = [(.0005, .004), (r * .8, .004), (r * 1.05, r * .4), (r * .98, r * .85), (r * .62, r * 1.30), (r * .46, r * 1.42), (r * .66, r * 1.70), (r * .60, r * 1.71), (r * .38, r * 1.40), (.0005, r * 1.2)]
    maille('bourse', [(x + q_ * (1 + .07 * math.sin(9 * t + 2) * (z > r * .8)) * math.cos(t), y + q_ * (1 + .05 * math.sin(5 * t)) * math.sin(t), z) for q_, z in pr for t in a], [(j * 40 + i, j * 40 + (i + 1) % 40, (j + 1) * 40 + (i + 1) % 40, (j + 1) * 40 + i) for j in range(len(pr) - 1) for i in range(40)], CUIR, T)
    fil([(x + r * .5 * math.cos(t), y + r * .5 * math.sin(t), r * 1.42) for t in np.linspace(0, 6.4, 14)] + [(x + r * .9, y - r * .6, r * .9), (x + r * 1.2, y - r * .9, .006)], .0045, matiere('corde', [(.16, .11, .05), (.26, .19, .10)], 30, (.7, .95), .6, crasse=.4), T)

# ---------- potence, poulie et manivelle
for s in (-1, 1): bloc((s * .90, .50, .54), (.085, .085, 1.08), BOIS, T, bis=.014); fil([(s * .90, .48, .90), (s * .72, .48, 1.09)], .022, BOIS, T)
bloc((0, .50, 1.12), (2.0, .10, .10), BOIS, T, bis=.016); bloc((PX, .24, 1.13), (.075, .62, .075), BOIS, T, bis=.012); 
tube((PX - .020, PY + .035, 1.0), (PX + .020, PY + .035, 1.0), .048, FER, T, 28); bloc((PX - .030, PY + .035, 1.03), (.008, .05, .12), FER, T, bis=.002); bloc((PX + .030, PY + .035, 1.03), (.008, .05, .12), FER, T, bis=.002)
for i in range(27): t = i / 26; bpy.ops.mesh.primitive_torus_add(major_radius=.017, minor_radius=.0048, major_segments=12, minor_segments=6, location=(PX + .46 * t, PY + .07 - .02 * t, 1.045 - .62 * t), rotation=(math.pi / 2, (i % 2) * math.pi / 2, .6)); o = bpy.context.object; o.scale = (1.5, 1, 1); o.data.materials.append(FER); ranger(o, T)
MX, MY, MZ = .74, .06, .34                                              # manivelle : treuil à droite de la dalle
bloc((MX, MY, MZ / 2), (.075, .075, MZ), BOIS, T, bis=.012); tube((MX - .01, MY + .02, MZ + .02), (MX - .10, MY + .02, MZ + .02), .055, BOIS, T, 24); tube((MX + .02, MY - .09, MZ + .02), (MX + .02, MY + .05, MZ + .02), .015, FER, T)
MAN = (MX + .02, MY - .085, MZ + .02); tube((MAN[0], MAN[1] - .012, MAN[2]), (MAN[0], MAN[1] + .014, MAN[2]), .026, FER, 'manivelle', 20); bloc((MAN[0], MAN[1], MAN[2] - .070), (.026, .014, .165), FER, 'manivelle', bis=.004); tube((MAN[0], MAN[1], MAN[2] - .140), (MAN[0], MAN[1] - .105, MAN[2] - .140), .0170, BOIS, 'manivelle', 18)

# ---------- pièce : pierres, étais, racines, soupirail
paroi('fondS', (-XM, YM, Z0), (1, 0, 0), (0, 0, 1), 2 * XM, HM_, briques(61, ((.075, .078, .066), (.055, .060, .050), (.095, .090, .070)), .40, .17, .03), MUR, pas=.008)
paroi('coteG', (-XM, -1.6, Z0), (0, 1, 0), (0, 0, 1), YM + 1.6, HM_, briques(62, ((.075, .078, .066), (.055, .060, .050), (.095, .090, .070)), .40, .17), MUR); paroi('coteD', (XM, YM, Z0), (0, -1, 0), (0, 0, 1), YM + 1.6, HM_, briques(63, ((.075, .078, .066), (.055, .060, .050), (.095, .090, .070)), .40, .17), MUR)
bloc((0, .2, Z0 - .05), (2 * XM, 3.8, .1), BETON, K); bloc((0, .2, Z0 + HM_ + .05), (2 * XM, 3.8, .1), BETON, K)
for x in (-1.55, 1.55): bloc((x, YM - .16, Z0 + HM_ / 2), (.17, .17, HM_), BOIS, K, bis=.02); fil([(x, YM - .16, 1.35), (x * .72, YM - .16, 1.86)], .05, BOIS, K)
bloc((0, YM - .16, 1.82), (2 * XM, .19, .17), BOIS, K, bis=.02)
rr = np.random.default_rng(12)
for i in range(22):
    x, y, z = rr.uniform(-2, 2), rr.uniform(.9, 1.75), Z0 + HM_; p = [(x, y, z)]
    for k in range(5): x += rr.normal(0, .07); y += rr.normal(0, .05); z -= rr.uniform(.06, .22); p.append((x, y, z))
    fil(p, rr.uniform(.006, .017), matiere(f'racine{i % 2}', [(.050, .036, .020), (.10, .075, .045)], 12, (.6, .9), .7, crasse=.4), K, 1)
SOU = (-1.05, 1.32); bloc((SOU[0], YM - .015, SOU[1]), (.62, .06, .36), PIERRE, K, bis=.01); bloc((SOU[0], YM - .050, SOU[1]), (.50, .01, .25), lueur('dehors', (.30, .62, .80), .9), K, bis=.001)
for i in range(5): tube((SOU[0] - .20 + .10 * i, YM - .065, SOU[1] - .14), (SOU[0] - .20 + .10 * i, YM - .065, SOU[1] + .14), .012, FER, K, 10)
for x, y, n in ((1.05, 1.55, 10), (-1.75, 1.2, 15), (.62, 1.7, 7)): chaine(x, y, Z0 + HM_, n, K)
sac(1.60, 1.25, .26, K, Z0 + .16, 5); sculpture('man', NOIR, K, Matrix.Translation((-1.80, YM - .45, Z0)) @ Matrix.Translation((-1.93, -3.35, .38)), .3)
LP = (-.62, .38, .80)                                                   # lanterne pendue à la potence
fil([(-.62, .46, 1.09), (-.62, .37, .99), (-.62, .38, .94)], .006, FER, T); tube((-.62, .38, .905), (-.62, .38, .925), .045, FER, T, 20); tube((-.62, .38, .700), (-.62, .38, .725), .050, FER, T, 20)
for i in range(4): a_ = i * math.pi / 2 + .4; tube((-.62 + .044 * math.cos(a_), .38 + .044 * math.sin(a_), .72), (-.62 + .040 * math.cos(a_), .38 + .040 * math.sin(a_), .91), .0035, FER, T, 8)
boule(LP, .022, lueur('flamme', (1, .55, .18), 7), T, (1, 1, 1.5), 16)

OEIL, ROEIL, ECH = croupier(manteau=((.018, .026, .024), (.040, .052, .046), (.012, .014, .010)), crasse=.7)

# ---------- ce qui remonte (posé à une place libre pour le calcul)
OR = matiere('or', [(.52, .32, .07), (.80, .54, .16), (.20, .10, .02)], 16, (.12, .35), .3, metal=.85, crasse=.3)
PR = {}
def poser(nom, x, y): PR[nom] = (x, y); return x, y
x, y = poser('dent', -.28, -.30); sculpture('molar', OR, 'dent', Matrix.Translation((x, y, .001)) @ Matrix.Scale(.040 / max(np.ptp(forme('molar')[0], axis=0)), 4) @ Matrix.Translation(-Vector([*((forme('molar')[0].min(0) + forme('molar')[0].max(0)) / 2)[:2], forme('molar')[0][:, 2].min()])), .25)
CHAIRM = matiere('chairM', [(.20, .165, .105), (.32, .27, .18), (.13, .05, .04)], 12, (.3, .6), .7, crasse=.55, ccrasse=(.05, .010, .006), vernis=.3)
x, y = poser('main', -.04, -.50); hv, hf = forme('hand'); c0 = (hv.min(0) + hv.max(0)) / 2; ech = .15 / max(np.ptp(hv, axis=0))
hv = (hv - [c0[0], c0[1], hv[:, 2].min()]) * ech; o = maille('mainM', hv + [x, y, .002], hf, CHAIRM, 'main'); k = o.modifiers.new('d', 'DECIMATE'); k.ratio = .10
x, y = poser('globe', .15, -.50); boule((x, y, .034), .034, matiere('globe', [(.42, .36, .24), (.55, .48, .34), (.30, .06, .04)], 14, (.06, .2), .2, crasse=.25, ccrasse=(.20, .02, .01), vernis=.9), 'globe', n=28)
boule((x + .004, y - .024, .048), .0165, matiere('irisM', [(.05, .09, .05), (.12, .16, .08)], 40, (.1, .2), .2, crasse=.3, vernis=.9), 'globe', (1, .75, .75), 20); boule((x + .005, y - .034, .054), .0070, VIDE, 'globe', (1, .6, .9), 14); fil([(x, y + .030, .028), (x + .008, y + .060, .010), (x - .012, y + .090, .006), (x + .010, y + .115, .005)], .006, matiere('nerf', [(.22, .03, .02), (.32, .08, .05)], 20, (.2, .4), .4, crasse=.3, vernis=.6), 'globe')
x, y = poser('poupee', .33, -.48); PORC = matiere('porcelaine', [(.42, .38, .30), (.55, .50, .40)], 9, (.12, .35), .2, crasse=.65, ccrasse=(.05, .03, .02), vernis=.6); ROBE = matiere('robe', [(.10, .016, .012), (.17, .035, .025)], 18, (.7, .95), .6, crasse=.6)
boule((x, y + .050, .030), .030, PORC, 'poupee', (.92, 1.05, .9), 24); tube((x, y + .024, .022), (x, y - .055, .016), .020, ROBE, 'poupee', 18)
bpy.ops.mesh.primitive_cone_add(radius1=.046, radius2=.016, depth=.085, location=(x, y - .035, .022), rotation=(-math.pi / 2, 0, 0), vertices=24); o = bpy.context.object; o.scale = (1, .55, 1); o.data.materials.append(ROBE); ranger(o, 'poupee')
for s in (-1, 1): tube((x + s * .016, y + .012, .022), (x + s * .056, y - .022, .010), .0075, PORC, 'poupee', 12); tube((x + s * .014, y - .070, .014), (x + s * .018, y - .115, .010), .0085, PORC, 'poupee', 12); boule((x + s * .011, y + .050, .0545), .0062, VIDE, 'poupee', (1, 1, .5), 12)
boule((x, y + .068, .026), .030, matiere('tignasse', [(.020, .012, .007), (.05, .03, .016)], 40, (.5, .8), .8, crasse=.4), 'poupee', (1.05, .75, .85), 18)
x, y = poser('cheveux', .51, -.48); CHV = matiere('cheveux', [(.012, .009, .007), (.035, .024, .016)], 30, (.25, .5), .4, crasse=.3, vernis=.4); rc = np.random.default_rng(5)
for i in range(46): t = rc.uniform(0, 6.28); r0 = rc.uniform(.01, .045); p = [(x + r0 * math.cos(t + k * .9) * (1 + .3 * rc.normal()), y + r0 * math.sin(t + k * .9) * 1.3 - .010 * k * (i % 3 == 0), .010 + .030 * rc.random() * (1 - r0 / .06)) for k in range(6)]; fil(p, .0024, CHV, 'cheveux', 1)
boule((x, y, .012), .034, CHV, 'cheveux', (1, 1.2, .5), 16)
x, y = poser('crane', .70, -.46); OS = matiere('os', [(.30, .25, .15), (.44, .38, .25), (.14, .09, .045)], 9, (.4, .75), .6, crasse=.7, ccrasse=(.04, .022, .010))
boule((x, y + .012, .052), .046, OS, 'crane', (.92, 1.12, .95), 32); bloc((x, y - .034, .028), (.050, .030, .036), OS, 'crane', bis=.010); bloc((x, y - .030, .008), (.046, .034, .012), OS, 'crane', bis=.005)
for s in (-1, 1): boule((x + s * .0185, y - .034, .052), .0130, VIDE, 'crane', (1, .7, 1), 16); boule((x + s * .034, y - .018, .038), .011, OS, 'crane', (.7, 1.3, .7), 12)
boule((x, y - .049, .036), .0060, VIDE, 'crane', (.8, .5, 1.2), 10)
for i in range(6): tube((x - .018 + .0072 * i, y - .050, .022), (x - .018 + .0072 * i, y - .049, .010), .0032, IVOIRE, 'crane', 8)
CR = poser('crochet', -.12, -.72); fil([(CR[0], CR[1], .13), (CR[0], CR[1], .095), (CR[0] + .004, CR[1], .060), (CR[0] + .030, CR[1], .030), (CR[0] + .052, CR[1], .052), (CR[0] + .050, CR[1], .072)], .0065, FER, 'crochet')
bpy.ops.mesh.primitive_torus_add(major_radius=.014, minor_radius=.004, major_segments=14, minor_segments=6, location=(CR[0], CR[1], .135), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.data.materials.append(FER); ranger(o, 'crochet')

# ---------- lumières : lanterne, lune par le soupirail, lueur au fond du puits
lumiere('vive', 'POINT', LP, 32, (1, .58, .24), .035); lumiere('vive', 'POINT', (.10, -.55, 1.55), 22, (1, .70, .42), .10)
lumiere('fond', 'AREA', (SOU[0], YM - .12, SOU[1]), 13, (.30, .60, .85), .42, (.1, -.2, 0)); lumiere('fond', 'AREA', (.9, -1.3, 1.2), 3.2, (.40, .55, .62), .8, (.1, .2, 0))
lumiere('fond', 'AREA', (-.12, .05, .42), 1.0, (.55, .75, .70), .25, (-.045, .9, .58)); lumiere('fond', 'AREA', (1.5, .9, 1.8), 5, (.22, .42, .50), 1.0, (1.4, 1.8, 0)); lumiere('fond', 'POINT', (PX, PY, -.95), 1.6, (.12, .55, .42), .08)
VUES = {'jeu': ((0, -1.33, 1.08), (0, -.02, .20)), 'assis': ((0, -1.32, .84), (0, .42, .23)), 'fond': ((PX, PY - .16, .62), (PX, PY + .02, -.4))}
TAILLES = dict(plateau=(2560, 1997), table=(2048, 2048), gorge=(768, 768), fondS=(2048, 1280), coteG=(1024, 804), coteD=(1024, 804), salle=(2048, 2048), **TAILLES_CROUPIER, manivelle=(384, 384), dent=(256, 256), main=(512, 512), globe=(384, 384), poupee=(512, 512), cheveux=(384, 384), crane=(512, 512), crochet=(256, 256))
VUE = {g: 'jeu' for g in TAILLES}
MOBILES = ['paupiere', 'mainD', 'mainG', 'manivelle', *[k for k in PR]]
PLAN = dict(puits=[PX, PY, RP, RM], poulie=[PX, PY, 1.0], manivelle=MAN, sacs=SACS, prises=PR, lampe=LP, oeil=[*OEIL, ROEIL], compteur=[list(r) for r in CPT], ecran=[list(r) for r in ECH], vues=VUES)
apres_export = peindre_oeil
