# Le décor du Standard : un vieux meuble de standardiste, vingt lignes, un levier pour couper. La tablette est en z = 0.
from base import *

LT, Y0T, Y1T = .78, -.62, .16
YM, XM, Z0, HM_ = 1.0, 1.75, -.76, 2.55
T = 'meuble'; K = 'salle'
PAN = (-.62, .62, .13, .81); YP = .165                                     # panneau : gauche, droite, bas, haut ; plan de la façade


def tablette(u, v):
    """Bois verni rayé par les cordons, avec un creux d'usure devant l'opératrice."""
    x, y = u - LT, v + Y0T; f = bruit(u * 1.2, v * 14, 2.2, 5, 5)
    t = np.array([.072, .036, .016], np.float32) * (1 + 1.5 * f + .5 * bruit(u, v, 2, 8))[..., None]; h = .0016 * f + .002 * bruit(u, v, 3, 4)
    use = lisse(bruit(u, v, 1.7, 23, 6) + .30 * np.exp(-(x**2 / .22 + (y + .55)**2 / .02)), .17, .24)[..., None]; t = t * (1 - use) + np.array([.15, .092, .048], np.float32) * (1 + f)[..., None] * use
    ray = np.zeros_like(u); r = np.random.default_rng(8)
    for k in range(34):
        px, a, l, py = r.uniform(-.6, .6), r.normal(1.57, .35), r.uniform(.04, .2), r.uniform(-.5, .1); s, d = (x - px) * math.cos(a) + (y - py) * math.sin(a), -(x - px) * math.sin(a) + (y - py) * math.cos(a)
        ray = np.maximum(ray, lisse(.0016 - np.abs(d), 0, .0012) * lisse(l - np.abs(s), 0, .03))
    t = t * (1 - .6 * ray[..., None]); sang = lisse(bruit(u, v, 1.6, 71, 6) + .30 * np.exp(-((x - .52)**2 + (y + .46)**2) / .012), .27, .29)[..., None]
    return (h - .001 * ray).astype(np.float32), (t * (1 - sang) + np.array([.045, .004, .0025]) * sang).astype(np.float32)


VERNI = matiere('verni', None, 4, (.18, .55), .4, crasse=.5, vernis=.35)
paroi('tablette', (-LT, Y0T, 0), (1, 0, 0), (0, 1, 0), 2 * LT, Y1T - Y0T, tablette, VERNI, pas=.004)
bloc((0, Y0T - .012, -.03), (2 * LT + .06, .035, .075), BOIS, T, bis=.012)
for s in (-1, 1): bloc((s * (LT + .015), (Y0T + Y1T) / 2, -.03), (.035, Y1T - Y0T, .075), BOIS, T, bis=.01)

# ---------- meuble et façade
EBO = matiere('ebonite', [(.012, .011, .010), (.030, .026, .021)], 5, (.22, .5), .35, crasse=.6, vernis=.25); LAITON = matiere('laiton', [(.24, .15, .04), (.40, .26, .08)], 30, (.18, .45), .2, metal=.8, crasse=.5)
bloc((0, YP + .16, (PAN[2] + PAN[3]) / 2), (PAN[1] - PAN[0], .30, PAN[3] - PAN[2]), EBO, T, bis=.004)
for s in (-1, 1): bloc((s * (PAN[1] + .05), YP + .14, .50), (.10, .38, 1.06), BOIS, T, bis=.012); bloc((s * (PAN[1] + .05), YP - .055, .50), (.07, .012, .98), BOIS, T, bis=.004)
bloc((0, YP + .13, PAN[3] + .025), (1.36, .36, .05), BOIS, T, bis=.012); bloc((0, YP + .13, PAN[2] - .035), (1.30, .34, .07), BOIS, T, bis=.010)
bloc((0, YP + .16, 1.02), (1.24, .24, .36), BOIS, T, bis=.012); bloc((0, YP + .14, 1.215), (1.46, .40, .045), BOIS, T, bis=.014)
COLS, RANGS = 5, 4
PRISES = [(-.46 + .23 * (i % COLS), YP + .008, .715 - .160 * (i // COLS)) for i in range(COLS * RANGS)]
for i, (x, y, z) in enumerate(PRISES):
    tube((x, y + .004, z), (x, y - .010, z), .027, LAITON, T, 28); tube((x, y - .008, z), (x, y - .0115, z), .0145, VIDE, T, 20)
    tube((x - .062, y + .004, z + .012), (x - .062, y - .008, z + .012), .0165, FER, T, 20); boule((x - .062, y - .007, z + .012), .0125, matiere('verreR', [(.10, .012, .006), (.16, .02, .01)], 8, (.08, .25), .1, crasse=.4, vernis=.9), T, (1, .7, 1), 16)
    panneau((x + .066, y - .003, z + .010), .052, .040, f'num{i + 1}.png', T)
for i in range(1, RANGS): tube((-.56, YP + .008, .795 - .160 * i), (.56, YP + .008, .795 - .160 * i), .0022, LAITON, T, 6)
for x in (-.59, .59):
    for z in (.16, .78): tube((x, YP + .012, z), (x, YP - .002, z), .008, LAITON, T, 12)

# ---------- consignes : une feuille épinglée en haut (le texte est dessiné par la page)
FEU = (0, YP + .030, 1.02, .96, .30)
bloc((0, YP + .034, 1.02), (FEU[3], .003, FEU[4]), PAPIER, T, (0, .008, 0), bis=.0006)
for x in (-.45, .45): boule((x, YP + .028, 1.145), .008, LAITON, T, n=10)
# petit miroir rond sur le côté : on y voit la pièce derrière soi
MIR = (-.985, .02, .70, .125); MM = Matrix.Translation(MIR[:3]) @ Matrix.Rotation(.62, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')
def sur(o, m): o.matrix_world = m @ o.matrix_world; return o
bpy.ops.mesh.primitive_torus_add(major_radius=MIR[3] + .010, minor_radius=.014, major_segments=48, minor_segments=12); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(LAITON); ranger(o, T); sur(o, MM)
sur(tube((0, 0, -.012), (0, 0, -.004), MIR[3], NOIR, T, 40), MM); fil([(-.985, .05, .57), (-.95, .10, .42), (-.86, .16, .34), (-.70, .2, .32)], .010, LAITON, T)

# ---------- tablette : fiches de cordon, levier, casque, lampe
TROUS = [(-.12, -.02), (.12, -.02)]
for x, y in TROUS: tube((x, y, -.002), (x, y, .012), .024, LAITON, T, 24); tube((x, y, .011), (x, y, .0135), .015, VIDE, T, 20)
LEV = (.46, -.20); bloc((*LEV, .012), (.15, .22, .028), TOLE, T, bis=.006); bloc((*LEV, .027), (.026, .16, .006), VIDE, T, bis=.002); panneau((LEV[0], LEV[1] - .092, .0268), .10, .028, 'couper.png', T, (0, 0, 0))
tube((LEV[0], LEV[1] + .02, .010), (LEV[0], LEV[1] + .055, .125), .0085, FER, 'levier', 14); boule((LEV[0], LEV[1] + .060, .138), .023, matiere('rougeB', [(.16, .010, .006), (.26, .022, .012)], 9, (.12, .4), .2, crasse=.45, vernis=.6), 'levier', n=20)
BAK = matiere('bakelite', [(.010, .008, .007), (.028, .020, .016)], 7, (.10, .4), .2, crasse=.5, vernis=.7)
for s in (-1, 1): tube((-.52 + .085 * s, -.26 + .02 * s, .030), (-.52 + .125 * s, -.26 + .03 * s, .030), .040, BAK, T, 28)
fil([(-.625, -.285, .045), (-.60, -.22, .11), (-.52, -.18, .13), (-.43, -.17, .11), (-.41, -.235, .045)], .008, FER, T); fil([(-.64, -.29, .02), (-.70, -.36, .008), (-.60, -.46, .006), (-.72, -.55, .006), (-.80, -.64, -.05)], .005, BAK, T)
LP = (.86, -.10, .60); tube((.72, .10, 0), (.72, .10, .02), .06, FER, T, 24); fil([(.72, .10, .02), (.80, .08, .36), (.90, .02, .66), (.88, -.06, .70)], .009, FER, T)
bpy.ops.mesh.primitive_cone_add(radius1=.095, radius2=.030, depth=.12, location=(.865, -.085, .635), rotation=(.25, .35, 0), vertices=36, end_fill_type='NOTHING'); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(TOLE); k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = .004; ranger(o, T)
boule(LP, .024, lueur('ampoule', (1, .66, .30), 7), T, n=16)
tube((.62, -.42, 0), (.62, -.42, .022), .058, FER, T, 28)
for i in range(7): t = i * 1.0; tube((.62 + .042 * math.cos(t), -.42 + .042 * math.sin(t), .026), (.62 + .074 * math.cos(t + .3), -.42 + .074 * math.sin(t + .3), .030), .0048, PAPIER, T, 8)

# ---------- pièce
paroi('fondS', (-XM, YM, Z0), (1, 0, 0), (0, 0, 1), 2 * XM, HM_, beton(81, 1.15), CARR, pas=.008)
paroi('coteG', (-XM, -1.7, Z0), (0, 1, 0), (0, 0, 1), YM + 1.7, HM_, beton(82), MUR); paroi('coteD', (XM, YM, Z0), (0, -1, 0), (0, 0, 1), YM + 1.7, HM_, beton(83), MUR)
bloc((0, -.3, Z0 - .05), (2 * XM, 3.0, .1), BETON, K); bloc((0, -.3, Z0 + HM_ + .05), (2 * XM, 3.0, .1), BETON, K)
rg = np.random.default_rng(3)
for i in range(16): x = -.62 + .083 * i; fil([(x, YP + .28, 1.20), (x + rg.uniform(-.05, .05), YP + .34, 1.38), (x * 1.3 + rg.uniform(-.1, .1), YM - .10, 1.52), (x * 1.6, YM - .05, 1.79)], .0075, NOIR if i % 3 else BAK, K)
for z in (.95, 1.02): fil([(-XM, YM - .05, z), (-1.1, YM - .06, z + .03), (-.75, YM - .2, z + .1)], .016, FER, K)
bloc((1.30, YM - .08, .55), (.40, .14, .56), TOLE, K); bloc((1.30, YM - .155, .55), (.36, .012, .52), PORTE, K, bis=.005); fil([(1.30, YM - .1, .83), (1.32, YM - .08, 1.2), (1.28, YM - .05, 1.79)], .02, FER, K)
panneau((-1.28, YM - .02, .78), .30, .40, 'affiche0.png', K, (math.pi / 2, .05, 0)); panneau((1.33, YM - .02, 1.22), .40, .30, 'affiche1.png', K, (math.pi / 2, -.04, 0))
sac(-1.42, .55, .26, K, Z0 + .16, 4); chaine(1.05, .62, Z0 + HM_, 8, K); chaine(-1.15, .5, Z0 + HM_, 12, K)

lumiere('vive', 'SPOT', (.80, -.16, .56), 20, (1, .70, .38), .03, (-.10, .05, .30), spot_size=2.4, spot_blend=.8); lumiere('vive', 'POINT', (.80, -.20, .70), 3.0, (1, .66, .34), .05)
lumiere('fond', 'AREA', (0, -.75, 1.45), 8.5, (.50, .60, .48), .8, (0, .16, .55)); lumiere('fond', 'AREA', (-1.45, -.5, 1.5), 6, (.55, .10, .05), .5, (-.6, .6, .5)); lumiere('fond', 'AREA', (0, .55, 1.70), 5, (.38, .52, .46), 1.2, (0, 1.0, .9))
VUES = {'jeu': ((-.03, -1.42, .74), (-.02, .16, .545)), 'assis': ((0, -1.4, .80), (0, .3, .55)), 'miroir': ((-.30, -.80, .70), (-.99, .02, .70))}
TAILLES = dict(tablette=(2048, 1024), meuble=(3072, 3072), levier=(256, 256), fondS=(1536, 1119), coteG=(768, 725), coteD=(768, 725), salle=(1536, 1536))
VUE = {g: 'jeu' for g in TAILLES}
MOBILES = ['levier']
PLAN = dict(prises=PRISES, feuille=FEU, miroir=[*MIR, .62], trous=TROUS, levier=[*LEV, .010], lampe=LP, vues=VUES)
