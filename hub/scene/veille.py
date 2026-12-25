# Le décor de Ronde de nuit : la loge du veilleur, un gros moniteur, six boutons, une fiche. Le bureau est en z = 0.
from base import *

LT, Y0T, Y1T = 1.05, -.86, .80
YM, XM, Z0, HM_ = 1.25, 1.75, -.78, 2.55
T = 'table'; K = 'salle'


def sous_main(u, v):
    """Dessus de bureau en lino, usé jusqu'au bois devant la chaise, avec des ronds de tasse et des brûlures."""
    x, y = u - LT, v + Y0T
    t = np.array([.030, .042, .034], np.float32) * (1 + 1.4 * bruit(u, v, 2.4, 3))[..., None]; h = .003 * bruit(u, v, 3, 4) + .0008 * bruit(u, v, 30, 6, 3)
    use = lisse(bruit(u, v, 1.6, 21, 6) + .32 * np.exp(-(x**2 / .35 + (y + .80)**2 / .03)), .20, .25)[..., None]
    t = t * (1 - use) + np.array([.085, .050, .024], np.float32) * (1 + .8 * bruit(u, v * 9, 3, 7))[..., None] * use; h = h - .002 * use[..., 0]
    rond = np.zeros_like(u)
    for px, py, r in ((.62, -.52, .045), (.70, -.44, .044), (.55, -.60, .046), (-.40, -.70, .045)):
        d = np.abs(np.hypot(x - px, y - py) - r); rond = np.maximum(rond, lisse(.005 - d, 0, .004) * np.clip(.6 + 3 * bruit(u, v, 7, 31), 0, 1))
    t = t * (1 - .75 * rond[..., None])
    for px, py, a in ((.83, -.20, .4), (.78, -.30, 1.0), (-.20, -.74, .2)):
        s, d = (x - px) * math.cos(a) + (y - py) * math.sin(a), -(x - px) * math.sin(a) + (y - py) * math.cos(a)
        t = t * (1 - .9 * (lisse(.010 - np.abs(d), 0, .008) * lisse(.035 - np.abs(s), 0, .02))[..., None])
    sang = lisse(bruit(u, v, 1.5, 58, 6) + .30 * np.exp(-((x + .72)**2 + (y + .62)**2) / .012), .27, .29)[..., None]
    return h.astype(np.float32), (t * (1 - sang) + np.array([.045, .004, .0025]) * sang).astype(np.float32)


paroi('bureau', (-LT, Y0T, 0), (1, 0, 0), (0, 1, 0), 2 * LT, Y1T - Y0T, sous_main, matiere('lino', None, 3, (.3, .75), .5, crasse=.6), pas=.004)
for y in (Y0T - .02, Y1T + .02): bloc((0, y, -.035), (2 * LT + .08, .04, .075), FER, T, bis=.008)
for s in (-1, 1): bloc((s * (LT + .02), (Y0T + Y1T) / 2, -.035), (.04, Y1T - Y0T, .075), FER, T, bis=.008)

# ---------- le gros moniteur
ETV = .90
TV = Matrix.Translation((-.13, .36, .0)) @ Matrix.Scale(ETV, 4) @ Matrix.Translation((0, -1.95, -.85))
sculpture('tv', TELE, 'moniteur', TV, .14)
fil([(.25, .62, .30), (.42, .80, .12), (.75, .92, .02), (1.0, 1.05, -.5)], .012, NOIR, T); fil([(-.2, .62, .4), (-.5, .95, .35), (-.8, 1.1, .7), (-.85, 1.2, 1.5)], .010, NOIR, K)

# ---------- pupitre : six touches carrées
PX, PY, PL, PP = -.10, -.265, .74, .15
PUP = Matrix.Translation((PX, PY, .040)) @ Matrix.Rotation(.22, 4, 'X')
def sur(o, m): o.matrix_world = m @ o.matrix_world; return o
sur(bloc((0, 0, 0), (PL, PP, .055), TOLE, T, bis=.010), PUP); bloc((PX, PY + .02, .012), (PL + .03, PP + .05, .03), FER, T, bis=.006)
for x in (-.35, .35):
    for y in (-.06, .06): sur(tube((x, y, .026), (x, y, .031), .007, FER, T, 10), PUP)
BOUTONS = [(-.285 + .114 * i, -.018) for i in range(6)]
for i, (x, y) in enumerate(BOUTONS):
    sur(bloc((x, y, .0285), (.088, .078, .006), NOIR, T, bis=.003), PUP)
    sur(panneau((x, y + .054, .0283), .080, .022, f'cam{i}.png', T, (0, 0, 0)), PUP)
sur(bloc((*BOUTONS[0], .036), (.070, .060, .022), TOUCHE, 'bouton', bis=.007), PUP)

# ---------- la fiche, sur sa planchette (le papier est dessiné par la page)
FICHE = Matrix.Translation((-.10, -.565, .012)) @ Matrix.Rotation(-.035, 4, 'Z')
sur(bloc((0, 0, 0), (.52, .335, .014), BOIS, T, bis=.005), FICHE); sur(bloc((0, .150, .013), (.15, .032, .014), FER, T, bis=.005), FICHE); sur(tube((-.06, .164, .020), (.06, .164, .020), .008, FER, T, 12), FICHE)
sur(bloc((0, -.008, .0078), (.48, .305, .0016), PAPIER, T, bis=.0004), FICHE)
# stylo mâchonné
tube((.24, -.62, .010), (.33, -.50, .010), .0055, NOIR, T, 12); tube((.225, -.64, .010), (.24, -.62, .010), .0035, FER, T, 10)

# ---------- téléphone à cadran
BAK = matiere('bakelite', [(.010, .008, .007), (.028, .020, .016)], 7, (.10, .4), .2, crasse=.5, vernis=.7)
tx, ty = -.76, -.18; TEL = Matrix.Translation((tx, ty, 0)) @ Matrix.Rotation(.35, 4, 'Z')
sur(bloc((0, 0, .03), (.21, .19, .055), BAK, T, bis=.022), TEL); sur(bloc((0, .035, .075), (.16, .10, .06), BAK, T, bis=.024), TEL)
CAD = TEL @ Matrix.Translation((0, -.042, .066)) @ Matrix.Rotation(.55, 4, 'X')
sur(tube((0, 0, -.004), (0, 0, .010), .062, BAK, T, 36), CAD); sur(tube((0, 0, .010), (0, 0, .013), .024, PAPIER, T, 24), CAD)
for i in range(10): a = .9 + i * .52; sur(tube((.043 * math.cos(a), .043 * math.sin(a), .0095), (.043 * math.cos(a), .043 * math.sin(a), .0108), .0088, TOUCHE, T, 14), CAD)
for s in (-1, 1): sur(bloc((s * .055, .04, .115), (.022, .035, .03), BAK, T, bis=.006), TEL); sur(boule((s * .105, .04, .135), .034, BAK, 'combine', (1, 1, .85), 20), TEL)
sur(tube((-.10, .04, .150), (.10, .04, .150), .017, BAK, 'combine', 18), TEL)
fil([(tx - .08, ty - .10, .02)] + [(tx - .10 + .02 * math.cos(i * 1.6) - .006 * i, ty - .12 - .014 * i, .016 + .012 * math.sin(i * 1.6)) for i in range(22)] + [(tx - .25, ty - .5, .01), (tx - .33, ty - .6, -.1)], .0045, BAK, T)

# ---------- lampe de bureau, tasse, cendrier, trousseau
LP = (.62, -.36, .43)
tube((.86, -.05, 0), (.86, -.05, .022), .085, FER, T, 28); fil([(.86, -.05, .02), (.90, -.03, .28), (.88, -.10, .46), (.74, -.26, .545), (.65, -.335, .50)], .009, FER, T)
bpy.ops.mesh.primitive_cone_add(radius1=.095, radius2=.030, depth=.12, location=(.635, -.348, .465), rotation=(.35, -.30, 0), vertices=36, end_fill_type='NOTHING'); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(matiere('abat', [(.02, .045, .03), (.035, .07, .045)], 6, (.2, .5), .3, crasse=.5, vernis=.4)); k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = .004; ranger(o, T)
boule(LP, .026, lueur('ampoule', (1, .66, .30), 7), T, n=16)
EMAIL = matiere('email', [(.30, .28, .20), (.42, .39, .28)], 6, (.12, .35), .2, crasse=.6, vernis=.5)
tube((.70, -.47, 0), (.70, -.47, .092), .041, EMAIL, T, 28); tube((.70, -.47, .0925), (.70, -.47, .0935), .036, NOIR, T, 28); fil([(.738, -.47, .078), (.775, -.475, .070), (.775, -.475, .032), (.738, -.47, .022)], .006, EMAIL, T)
tube((.50, -.24, 0), (.50, -.24, .022), .062, FER, T, 28)
for i in range(6): t = i * 1.15; tube((.50 + .045 * math.cos(t), -.24 + .045 * math.sin(t), .026), (.50 + .078 * math.cos(t + .3), -.24 + .078 * math.sin(t + .3), .030), .0048, PAPIER, T, 8)
for i in range(5): bloc((-.72 + .03 * (i % 2), -.60 + .02 * i, .003 + .0025 * i), (.21, .15, .002), PAPIER, T, (0, 0, .3 + .25 * math.sin(i * 2.3)), bis=.0004)

# ---------- pièce : béton, porte vitrée, tableau de clés, câbles
TROU = (XM + .72, XM + 1.42, 0, 1.98)
paroi('fondV', (-XM, YM, Z0), (1, 0, 0), (0, 0, 1), 2 * XM, HM_, beton(61, 1.25), CARR, (TROU,), pas=.008)
paroi('coteG', (-XM, -1.6, Z0), (0, 1, 0), (0, 0, 1), YM + 1.6, HM_, beton(62), MUR); paroi('coteD', (XM, YM, Z0), (0, -1, 0), (0, 0, 1), YM + 1.6, HM_, beton(63), MUR)
bloc((0, -.1, Z0 - .05), (2 * XM, 3.2, .1), BETON, K); bloc((0, -.1, Z0 + HM_ + .05), (2 * XM, 3.2, .1), BETON, K)
DX = -XM + (TROU[0] + TROU[1]) / 2; DZ = Z0 + 1.42; VIT = (.44, .62)                   # porte : centre, hauteur du carreau, taille du carreau
for s in (-1, 1): bloc((DX + s * .37, YM - .01, Z0 + 1.0), (.06, .12, 2.04), FER, K); bloc((DX + s * .285, YM + .03, Z0 + .99), (.13, .045, 1.96), PORTE, K, bis=.006)
bloc((DX, YM - .01, Z0 + 2.01), (.80, .12, .06), FER, K); bloc((DX, YM + .03, Z0 + .555), (.50, .045, 1.10), PORTE, K, bis=.006); bloc((DX, YM + .03, Z0 + 1.86), (.50, .045, .25), PORTE, K, bis=.006)
for x in (-.147, 0, .147): tube((DX + x, YM + .02, DZ - .32), (DX + x, YM + .02, DZ + .32), .006, FER, K, 8)
for z in (-.155, .155): tube((DX - .23, YM + .02, DZ + z), (DX + .23, YM + .02, DZ + z), .005, FER, K, 8)
tube((DX - .27, YM + .02, Z0 + .98), (DX - .27, YM - .06, Z0 + .98), .012, FER, K); tube((DX - .27, YM - .06, Z0 + .98), (DX - .16, YM - .06, Z0 + .98), .012, FER, K)
bloc((-1.18, YM - .03, .62), (.56, .03, .40), BOIS, K)
rg = np.random.default_rng(5)
for i in range(5):
    for j in range(2):
        x, z = -1.38 + .10 * i, .74 - .17 * j; tube((x, YM - .04, z), (x, YM - .08, z), .004, FER, K, 8)
        if rg.random() < .75: bpy.ops.mesh.primitive_torus_add(major_radius=.012, minor_radius=.0025, major_segments=14, minor_segments=6, location=(x, YM - .068, z - .012), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.data.materials.append(FER); ranger(o, K); bloc((x, YM - .066, z - .055), (.009, .004, .060), FER, K, (0, rg.uniform(-.15, .15), 0), bis=.001)
panneau((-1.16, YM - .028, 1.10), .36, .27, 'consigne.png', K, (math.pi / 2, .04, 0)); panneau((-XM + .03, .45, .75), .30, .40, 'affiche0.png', K, (math.pi / 2, .05, math.pi / 2))
for i, z in enumerate((1.45, 1.52, 1.57)): fil([(-1.75, YM - .04, z), (-.9, YM - .05, z - .02 * i), (0, YM - .04, z + .02), (.7, YM - .05, z + .06), (.72, YM - .05, 1.72)], .011 - .002 * i, NOIR, K)
bloc((1.62, YM - .10, .30), (.22, .18, .34), TOLE, K); chaine(-1.45, .85, Z0 + HM_, 9, K); sac(1.50, .55, .24, K, Z0 + .15, 5); sac(-1.45, .60, .28, K, Z0 + .17, 9)
bloc((-.35, .95, Z0 + HM_ - .10), (.30, .42, .12), TOLE, K)

# ---------- lumières : la lampe de bureau, la lueur du moniteur, un tube mourant derrière la porte
lumiere('vive', 'SPOT', (.53, -.42, .385), 26, (1, .70, .38), .03, (.05, -.58, 0), spot_size=2.2, spot_blend=.7); lumiere('vive', 'POINT', (.605, -.375, .375), 1.6, (1, .66, .34), .04)
lumiere('fond', 'AREA', (-.13, -.06, .44), 6.0, (.52, .86, .60), .75, (-.10, -1.6, .15)); lumiere('fond', 'AREA', (-.4, -1.2, 1.55), 5.0, (.42, .55, .50), .9, (0, .6, .2))
lumiere('fond', 'AREA', (1.55, .2, 1.6), 5.5, (.55, .12, .06), .5, (.6, 1.2, .2)); lumiere('fond', 'AREA', (-1.3, .1, 1.65), 5, (.35, .50, .42), .6, (-1.2, 1.25, .5))
VUES = {'jeu': ((-.15, -1.46, 1.06), (-.17, -.17, .200)), 'assis': ((-.05, -1.42, .86), (0, .5, .40)), 'porte': ((.05, -1.05, .62), (.75, 1.25, .62))}
TAILLES = dict(bureau=(2048, 1619), table=(2048, 2048), moniteur=(1536, 1536), bouton=(256, 256), combine=(512, 512), fondV=(2048, 1492), coteG=(1024, 916), coteD=(1024, 916), salle=(2048, 2048))
VUE = {g: 'jeu' for g in TAILLES}
MOBILES = ['bouton', 'combine']
PLAN = dict(boutons=BOUTONS, pupitre=[list(r) for r in PUP], fiche=[list(r) for r in FICHE], tele=[list(r) for r in TV], lampe=LP, vitre=[DX, YM + .03, DZ, *VIT], telephone=[tx, ty], vues=VUES)
