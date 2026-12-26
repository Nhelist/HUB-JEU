# Le décor du Menteur : un bar clandestin, une table de jeu tachée, un revolver par joueur. Le plateau est en z = 0.
from croupier import *

LT, Y0T, Y1T = 1.0, -.85, .71
YM, XM, Z0, HM_ = 1.9, 2.2, -.80, 2.75
T = 'table'; K = 'salle'


def feutre(u, v):
    """Feutre rouge sombre, brûlures de cigarette, un cercle usé au milieu, là où l'on jette les cartes."""
    x, y = u - LT, v + Y0T; t = np.array([.088, .017, .012], np.float32) * (1 + 1.3 * bruit(u, v, 2.0, 13))[..., None]; h = .003 * bruit(u, v, 3, 4) + .0014 * bruit(u, v, 24, 6, 3)
    use = lisse(bruit(u, v, 1.6, 21, 6) + .22 * np.exp(-(((y + .56) / .16)**2)) + .20 * np.exp(-((y - .42) / .12)**2), .20, .30)[..., None]; fibre = (.72 + .9 * bruit(u * .35, v * 6, 3, 8) + .1 * np.sin(v * 70 + 9 * bruit(u * .3, v, 2.5, 8)))[..., None]
    t = t * (1 - use) + np.array([.075, .040, .018]) * fibre * use; h = h - .0020 * use[..., 0]
    r_ = np.hypot(x, (y + .02) * 1.25); trait = lisse(.0042 - np.abs(r_ - .245), 0, .003) + lisse(.0025 - np.abs(r_ - .265), 0, .002); trait *= np.clip(.95 - 2.4 * np.clip(bruit(u, v, 5, 8) + .05, 0, 1), 0, 1); t = t * (1 - trait[..., None]) + np.array([.34, .25, .12]) * trait[..., None]
    g = np.random.default_rng(3)
    for _ in range(26): px, py = g.uniform(-.9, .9), g.uniform(-.75, .62); d = np.hypot(x - px, (y - py) * g.uniform(.6, 1.5)); t = t * (1 - .92 * lisse(.010 - d, 0, .006)[..., None]); h = h - .002 * lisse(.007 - d, 0, .004)
    for cx, cy, rr in ((.60, -.52, .041), (.66, -.44, .041), (-.62, .30, .043)): t = t * (1 - .6 * (lisse(.004 - np.abs(np.hypot(x - cx, y - cy) - rr), 0, .003) * (bruit(u, v, 6, 3) > -.12))[..., None])
    sang = lisse(bruit(u, v, 1.4, 67, 6) + .32 * np.exp(-((x - .55)**2 + (y - .40)**2) / .035) + .20 * np.exp(-((x + .55)**2 + (y + .60)**2) / .02), .28, .30)[..., None]
    return h.astype(np.float32), (t * (1 - sang) + np.array([.032, .0030, .0020]) * sang).astype(np.float32)


FEUTRE = matiere('feutre', None, 3, (.7, 1), .7, crasse=.5)
paroi('plateau', (-LT, Y0T, 0), (1, 0, 0), (0, 1, 0), 2 * LT, Y1T - Y0T, feutre, FEUTRE, pas=.004)
ACAJOU = matiere('acajou', [(.060, .018, .009), (.115, .040, .019), (.030, .010, .006)], 4, (.18, .5), .5, crasse=.5, vernis=.4)
for y in (Y0T - .035, Y1T + .035): bloc((0, y, -.010), (2 * LT + .14, .075, .062), ACAJOU, T, bis=.022)
for s in (-1, 1): bloc((s * (LT + .035), (Y0T + Y1T) / 2, -.010), (.075, Y1T - Y0T, .06), ACAJOU, T, bis=.022)
CPT = moniteur((-.86, .02, .075), .55, T)
LAITON = matiere('laiton', [(.24, .15, .04), (.40, .26, .08), (.09, .055, .02)], 30, (.18, .45), .2, metal=.8, crasse=.5)
ALCOOL = [matiere(f'alcool{i}', c, 9, (.05, .20), .15, crasse=.5, vernis=1, coulures=.35) for i, c in enumerate(([(.13, .050, .010), (.22, .095, .022)], [(.014, .035, .016), (.030, .065, .028)], [(.085, .010, .006), (.15, .022, .012)], [(.10, .105, .070), (.17, .175, .12)]))]
CX, CY = .84, -.02; tube((CX, CY, 0), (CX, CY, .022), .060, FER, T, 32)                                      # cendrier plein
for i in range(9): t = i * .72; tube((CX + .024 * math.cos(t), CY + .024 * math.sin(t), .024 + .003 * (i % 3)), (CX + .064 * math.cos(t), CY + .064 * math.sin(t), .031), .0044, PAPIER, T, 8)


def verre(x, y, z, r, h, k, g):
    tube((x, y, z), (x, y, z + h * .5), r * .92, ALCOOL[k], g, 24); pr = [(r * .90, 0), (r, h), (r * .93, h), (r * .86, h * .5)]; n = 28; m = ALCOOL[3]
    maille('verre', [(x + q * math.cos(a), y + q * math.sin(a), z + w) for q, w in pr for a in np.linspace(0, 6.2832, n, endpoint=False)], [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(3) for j in range(n)], m, g)
def bouteille(x, y, z, r, h, k, g, im=None):
    pr = [(0, 0), (r, .004), (r, h * .56), (r * .80, h * .66), (r * .34, h * .74), (r * .30, h * .95), (r * .38, h * .955), (r * .38, h), (0, h)]; n = 28
    maille('bout', [(x + max(q, .0004) * math.cos(a), y + max(q, .0004) * math.sin(a), z + w) for q, w in pr for a in np.linspace(0, 6.2832, n, endpoint=False)], [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(pr) - 1) for j in range(n)], ALCOOL[k], g); tube((x, y, z + h * .99), (x, y, z + h * 1.05), r * .27, BOIS, g, 12)
    if im: panneau((x, y - r - .0015, z + h * .30), r * 1.5, r * 1.15, im, g)


verre(.66, -.44, 0, .034, .075, 0, T); bouteille(.88, .40, 0, .046, .30, 0, T, 'etiq0.png'); verre(-.62, .30, 0, .034, .075, 2, T); bouteille(-.90, .44, 0, .042, .26, 1, T, 'etiq1.png')

# ---------- pièce : le comptoir, un miroir piqué, des étagères de bouteilles, des tabourets
paroi('fondS', (-XM, YM, Z0), (1, 0, 0), (0, 0, 1), 2 * XM, HM_, briques(91, ((.075, .030, .022), (.046, .026, .021), (.060, .048, .036))), MUR, pas=.008)
paroi('coteG', (-XM, -1.6, Z0), (0, 1, 0), (0, 0, 1), YM + 1.6, HM_, briques(92), MUR); paroi('coteD', (XM, YM, Z0), (0, -1, 0), (0, 0, 1), YM + 1.6, HM_, briques(93), MUR)
bloc((0, .2, Z0 - .05), (2 * XM, 3.8, .1), BETON, K); bloc((0, .2, Z0 + HM_ + .05), (2 * XM, 3.8, .1), BETON, K)
bloc((0, 1.48, Z0 + .50), (3.9, .10, 1.0), ACAJOU, K, bis=.01); bloc((0, 1.50, Z0 + 1.03), (4.1, .34, .055), ACAJOU, K, bis=.018)
for i in range(9): bloc((-1.72 + .43 * i, 1.42, Z0 + .50), (.34, .03, .74), ACAJOU, K, bis=.010)
tube((-2.0, 1.36, Z0 + .22), (2.0, 1.36, Z0 + .22), .022, LAITON, K)
MIROIR = matiere('miroir', [(.045, .055, .045), (.09, .10, .08), (.015, .014, .010)], 3, (.10, .45), .1, metal=.75, crasse=.7, coulures=.5)
for s in (-1, 1): bloc((s * 1.28, YM - .03, Z0 + 1.62), (1.24, .03, 1.02), MIROIR, K, bis=.004); [bloc((s * 1.28 + a, YM - .05, Z0 + 1.62), (.07, .07, 1.16), ACAJOU, K, bis=.01) for a in (-.65, .65)]; [bloc((s * 1.28, YM - .05, Z0 + 1.62 + b), (1.36, .08, .08), ACAJOU, K, bis=.012) for b in (-.55, .55)]
r = np.random.default_rng(8); k = 0
for s in (-1, 1):
    for z in (Z0 + 1.20, Z0 + 1.66):
        bloc((s * 1.28, YM - .15, z - .014), (1.30, .20, .028), ACAJOU, K, bis=.005); x = s * 1.28 - .55
        while x < s * 1.28 + .56:
            ra = r.uniform(.036, .056); bouteille(x, YM - .15 + r.uniform(-.02, .02), z, ra, r.uniform(.24, .36), int(r.integers(0, 4)), K, f'etiq{k % 4}.png' if r.random() < .65 else None); x += 2 * ra + r.uniform(.006, .05); k += 1
for x, h, q in ((-1.62, .27, 2), (-1.48, .22, 0), (.98, .30, 1), (1.62, .24, 0)): bouteille(x, 1.52, Z0 + 1.058, .044, h, q, K, f'etiq{q}.png')
for x in (-1.1, 1.18, 1.30): verre(x, 1.50, Z0 + 1.058, .036, .085, int(abs(x) * 7) % 3, K)
bloc((-.98, 1.51, Z0 + 1.24), (.40, .02, .27), ACAJOU, K, (-.14, 0, .1), bis=.004); panneau((-.98, 1.496, Z0 + 1.242), .36, .23, 'dettes.png', K, (math.pi / 2 - .14, 0, .1))
CUIR = matiere('cuir', [(.060, .012, .008), (.115, .026, .017), (.030, .010, .007)], 14, (.3, .6), .7, crasse=.55, vernis=.2)
for x, y in ((-1.52, 1.02), (1.42, 1.06), (1.86, .86)):
    tube((x, y, Z0 + .68), (x, y, Z0 + .75), .17, CUIR, K, 32); tube((x, y, Z0 + .66), (x, y, Z0 + .69), .175, LAITON, K, 32); tube((x, y, Z0), (x, y, Z0 + .67), .022, FER, K); tube((x, y, Z0), (x, y, Z0 + .03), .15, FER, K, 28)
sculpture('man', NOIR, K, Matrix.Translation((1.02, YM - .22, Z0)) @ Matrix.Translation((-1.93, -3.35, .38)), .3)      # quelqu'un tient encore le bar
tube((-XM, YM - .12, 1.76), (XM, YM - .12, 1.76), .038, FER, K)
for x, y, n in ((-1.9, 1.25, 12), (1.75, 1.35, 15)): chaine(x, y, Z0 + HM_, n, K)
LP = (0, .02, 1.42)                                             # suspension de billard, verre rouge sale
fil([(0, .02, 1.56), (.015, .02, 1.75), (0, .02, Z0 + HM_)], .007, NOIR, K); bpy.ops.mesh.primitive_cone_add(radius1=.27, radius2=.07, depth=.16, location=(0, .02, 1.48), vertices=40, end_fill_type='NOTHING'); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(matiere('abat', [(.10, .012, .008), (.17, .024, .015), (.04, .012, .008)], 5, (.15, .45), .3, crasse=.6, vernis=.4)); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .007; ranger(o, K); tube((0, .02, 1.55), (0, .02, 1.60), .05, LAITON, K, 24)
boule((0, .02, 1.435), .038, lueur('ampoule', (1, .68, .30), 5), K, (1, 1, 1.2), 20)

OEIL, ROEIL, ECH = croupier(manteau=((.050, .010, .009), (.095, .020, .016), (.022, .008, .007)), crasse=.55, ccrasse=(.020, .008, .005))

# ---------- le revolver, couché sur le côté : le canon vers +x, la crosse vers -y. Son barillet tourne.
RX, RY, RZ = .0, -.02, .0235; G = 'revolver'; ACIER = matiere('acier', [(.045, .045, .042), (.11, .11, .10), (.055, .028, .014)], 16, (.16, .42), .25, metal=.8, crasse=.45, rouille=.35); at = lambda x, y, z=0: (RX + x, RY + y, RZ + z)
tube(at(.034, .014), at(.172, .014), .0105, ACIER, G, 24); tube(at(.172, .014), at(.1722, .014), .0068, VIDE, G, 18); tube(at(.034, -.004), at(.120, -.004), .0070, ACIER, G, 18); bloc(at(.100, .0255), (.135, .006, .006), ACIER, G, bis=.0015); bloc(at(.160, .0305), (.018, .009, .0035), ACIER, G, bis=.001)
bloc(at(0, .0305), (.080, .009, .020), ACIER, G, bis=.003); bloc(at(-.002, -.0245), (.076, .009, .020), ACIER, G, bis=.003); bloc(at(.037, .004), (.010, .060, .023), ACIER, G, bis=.003); bloc(at(-.041, .000), (.018, .064, .024), ACIER, G, bis=.005)
fil([at(-.045, .024), at(-.060, .036), at(-.066, .048), at(-.078, .050)], .0045, ACIER, G); bloc(at(-.060, .008), (.030, .036, .020), ACIER, G, (0, 0, .5), bis=.006)      # chien, culasse
fil([at(.026, -.028), at(.022, -.052), at(-.004, -.060), at(-.028, -.050), at(-.034, -.028)], .0030, ACIER, G); fil([at(-.002, -.026), at(.004, -.040), at(-.002, -.050)], .0028, ACIER, G)
CROSSE = matiere('crosse', [(.050, .024, .012), (.105, .055, .028), (.040, .008, .005)], 18, (.25, .55), .4, crasse=.5, vernis=.3)
for i in range(11): t = i / 10; o = boule((0, 0, 0), 1, CROSSE, G, n=18); o.matrix_world = Matrix.Translation(at(-.050 - .040 * t - .012 * t * t, -.012 - .098 * t)) @ Matrix.Rotation(.45, 4, 'Z') @ Matrix.Diagonal((.0165 + .005 * t, .014, .0150 + .002 * t, 1))
bpy.ops.mesh.primitive_torus_add(major_radius=.009, minor_radius=.0016, major_segments=20, minor_segments=6, location=at(-.106, -.120)); o = bpy.context.object; o.data.materials.append(ACIER); ranger(o, G)
B = 'barillet'; tube(at(-.030, .004), at(.030, .004), .0225, ACIER, B, 36)
for i in range(6): a = i * math.pi / 3 + .26; c, s = math.cos(a), math.sin(a); tube(at(-.0305, .004 + .0148 * c, .0148 * s), at(-.0295, .004 + .0148 * c, .0148 * s), .0058, LAITON, B, 14); tube(at(.0295, .004 + .0148 * c, .0148 * s), at(.0303, .004 + .0148 * c, .0148 * s), .0054, VIDE, B, 14); a += math.pi / 6; tube(at(.004, .004 + .0238 * math.cos(a), .0238 * math.sin(a)), at(.0302, .004 + .0238 * math.cos(a), .0238 * math.sin(a)), .0052, NOIR, B, 12)

# ---------- lumières : ambre au-dessus, rouge derrière le bar, un peu de vert dans les bouteilles
lumiere('vive', 'POINT', (0, .02, 1.39), 27, (1, .72, .36), .06)
for s in (-1, 1): lumiere('fond', 'AREA', (s * 1.28, YM - .30, Z0 + 2.28), 7, (1, .20, .07), .7, (s * 1.28, YM - .12, Z0 + 1.3), size_y=.1)
lumiere('fond', 'AREA', (0, 1.72, Z0 + 1.4), 4, (.30, .70, .34), .8, (0, YM, Z0 + 1.9)); lumiere('fond', 'AREA', (-.12, .05, .42), 1.2, (.85, .60, .42), .25, (-.045, .9, .58)); lumiere('fond', 'AREA', (.8, -1.3, 1.1), 2.0, (.55, .58, .60), .8, (.2, .2, 0)); lumiere('fond', 'AREA', (0, .7, 1.7), 5, (.75, .50, .36), 1.6, (0, 1.7, 0))
VUES = {'jeu': ((0, -1.25, .95), (0, 0, .30)), 'assis': ((0, -1.32, .84), (0, .42, .23)), 'table': ((0, -.95, .72), (0, -.20, 0))}
TAILLES = dict(plateau=(2560, 1997), table=(1536, 1536), fondS=(2048, 1280), coteG=(1024, 804), coteD=(1024, 804), salle=(2560, 2560), **TAILLES_CROUPIER, revolver=(768, 768), barillet=(384, 384))
VUE = {g: 'jeu' for g in TAILLES}
MOBILES = ['paupiere', 'mainD', 'mainG', 'revolver', 'barillet']
PLAN = dict(revolver=[RX, RY, RZ], lampe=LP, oeil=[*OEIL, ROEIL], compteur=[list(r_) for r_ in CPT], ecran=[list(r_) for r_ in ECH], vues={**VUES, 'jeu': [[0, -1.42, .96], [0, .1, .36]]})  # un peu en retrait : sa tête entière, et nos cartes
apres_export = peindre_oeil
