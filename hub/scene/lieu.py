# Le lieu du menu : ruelle, porte en fer, escalier, cave. La porte est en y = 0.
from base import *
from PIL import Image

PX, PL, PH = .25, 1.04, 2.14            # porte : axe, largeur, hauteur
NM, HM, GM = 13, .21, .28               # marches : nombre, hauteur, giron
Y0, Y1 = .35, 1.15                      # palier
YB = Y1 + NM * GM                       # bas de l'escalier
ZC = -NM * HM                           # sol de la cave
YC = YB + .16                           # mur d'entrée de la cave
YF = YC + 5.5                           # mur du fond
RL = 1.75                               # demi-largeur de la ruelle
XG, XD, HC = -2.75, 3.25, 2.55          # cave : gauche, droite, hauteur
PORTES = tuple(PX + 1.14 * (i - 1.5) for i in range(4))   # portes des jeux
TABLE = (PX, YC + 2.2, ZC + .78)


def eau(x, y):
    """Niveau d'eau de la ruelle : 1 dans les flaques, 0 au sec."""
    b = bruit(x, y, .34, 21, 4) + .10 * np.exp(-((x + .15 + .25 * np.sin(y * .8)) / .5)**2)
    return lisse(b, .02, .12)


def paves(u, v):
    x, y = u - RL, v - 9.5
    jj = np.floor(y / .13 + .3 * bruit(x, y, .5, 2, 2)); xx = x / .17 + .5 * (jj % 2) + .12 * bruit(x, y, 1, 4, 2); i = np.floor(xx); yy = y / .13 + .3 * bruit(x, y, .5, 2, 2)
    a, b = xx - i, yy - jj; d = np.minimum(np.minimum(a, 1 - a) * .17, np.minimum(b, 1 - b) * .13); r = hasard(i, jj, 1)
    k = lisse(d + .006 * bruit(x, y, 14, 3, 3), .004, .034); w = eau(x, y)
    ht = (k * (.022 + .014 * r) + .005 * bruit(x, y, 11, 5)) * (1 - .93 * w)
    t = np.array([.085, .083, .070], np.float32) * (.5 + .9 * r)[..., None] * k[..., None] + np.array([.014, .013, .009]) * (1 - k[..., None])
    return ht.astype(np.float32), (t * (1 - .72 * w[..., None])).astype(np.float32)


def sol_cave(u, v):
    q = .30; i, j = np.floor(u / q), np.floor(v / q); a, b = u / q - i, v / q - j; d = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b)) * q
    casse = lisse(bruit(u, v, .6, 33), .10, .14); k = lisse(d, .002, .008)
    t = np.where(((i + j) % 2 == 0)[..., None], np.array([.17, .16, .11]), np.array([.045, .035, .028])) * (.6 + .6 * hasard(i, j, 4))[..., None]
    t = t * k[..., None] + np.array([.02, .017, .011]) * (1 - k[..., None]); t = t * (1 - casse[..., None]) + np.array([.055, .05, .036]) * casse[..., None]
    sang = lisse(bruit(u, v, .7, 41, 6) + .20 * np.exp(-((u - 4.3)**2 + (v - 3.9)**2) / .5), .17, .20)[..., None]   # vieille tache devant la porte de droite
    return ((k * .004 - .012) * (1 - casse) - .02 * casse + .006 * bruit(u, v, 6, 3)).astype(np.float32), (t * (1 - sang) + np.array([.045, .006, .003]) * sang).astype(np.float32)


# ---------- ruelle
LR = 9.5
paroi('rueG', (-RL, -LR, 0), (0, 1, 0), (0, 0, 1), LR, 5.6, briques(1), MUR)
paroi('rueD', (RL, 0, 0), (0, -1, 0), (0, 0, 1), LR, 5.6, briques(2), MUR)
FEN = (-1.62 + RL + .02, -1.62 + RL + .70, 3.05, 4.05)
paroi('rueF', (-RL, 0, 0), (1, 0, 0), (0, 0, 1), 2 * RL, 5.6, briques(3), MUR, [(PX - PL / 2 + RL - .04, PX + PL / 2 + RL + .04, 0, PH + .04), FEN], pas=.008)
paroi('rueS', (-RL, -LR, 0), (1, 0, 0), (0, 1, 0), 2 * RL, LR, paves, SOL, pas=.009)
R = 'rue'
for s in (-1, 1): bloc((PX + s * (PL / 2 + .05), .13, PH / 2), (.10, .44, PH + .1), FER, R)            # huisserie
bloc((PX, .13, PH + .06), (PL + .23, .46, .11), FER, R)
bloc((PX, -.18, .05), (PL + .5, .42, .13), BETON, R, bis=.03)
fx = (FEN[0] + FEN[1]) / 2 - RL; fz = (FEN[2] + FEN[3]) / 2                                             # fenêtre
bloc((fx, -.03, FEN[2] - .04), (.86, .20, .09), BETON, R)
for s in (-1, 1): bloc((fx + s * .36, .1, fz), (.05, .3, 1.02), BOIS, R)
bloc((fx, .1, FEN[3] + .02), (.8, .3, .07), BOIS, R)
bloc((fx, .02, fz), (.03, .03, 1), BOIS, R); bloc((fx, .02, fz + .12), (.7, .03, .03), BOIS, R)
bloc((fx, .95, fz), (1.6, .02, 1.8), lueur('fen', (.55, .30, .085), .30), R)
# lampe
LAMPE = (PX, -.46, 2.46)
fil([(PX, .02, 2.52), (PX, -.16, 2.66), (PX, -.36, 2.72), (PX, -.46, 2.64), (PX, -.46, 2.58)], .016, FER, R)
bpy.ops.mesh.primitive_cone_add(radius1=.17, radius2=.045, depth=.13, location=(PX, -.46, 2.57), vertices=32, end_fill_type='NOTHING'); o = bpy.context.object; o.data.materials.append(TOLE); k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = .008; ranger(o, R)
# tuyaux, gouttière, câbles
tube((1.62, -.95, 0), (1.62, -.95, 5.6), .055, FER, R)
for z in (.7, 2.2, 3.7): tube((1.62, -.95, z), (1.62, -.95, z + .08), .070, FER, R)
tube((-1.66, -LR, 2.55), (-1.66, -.05, 2.55), .045, FER, R); tube((-1.68, -LR, 2.40), (-1.68, -1.3, 2.40), .022, FER, R); tube((-1.68, -1.3, 2.40), (-1.68, -1.3, 0), .022, FER, R)
for y in (-6.5, -4.5, -2.5, -.6): bloc((-1.68, y, 2.5), (.13, .04, .26), FER, R)
rg = np.random.default_rng(4)
for i in range(7):
    y = -.8 - i * .85 + rg.uniform(-.2, .2); a, b = rg.uniform(3.3, 4.9, 2); f = rg.uniform(.25, .6)
    fil([(-RL, y, a), (-.8, y + .1, (a * 2 + b) / 3 - f), (.6, y, (a + 2 * b) / 3 - f), (RL, y + rg.uniform(-.5, .5), b)], rg.uniform(.007, .014), NOIR, R)
# benne
B = (-1.16, -2.75)
for x, y, l, p in ((B[0] - .46, B[1], .04, 1.5), (B[0] + .46, B[1], .04, 1.5), (B[0], B[1] - .73, .95, .04), (B[0], B[1] + .73, .95, .04)): bloc((x, y, .66), (l, p, 1.05), BENNE, R)
bloc((B[0], B[1], .3), (.95, 1.5, .1), BENNE, R)
for z in (.40, .80, 1.17): bloc((B[0] + .49, B[1], z), (.05, 1.52, .05), BENNE, R)
for y in (-.7, -.25, .25, .7): bloc((B[0] + .49, B[1] + y, .68), (.06, .05, 1.0), BENNE, R)
bloc((B[0] - .10, B[1], 1.36), (.98, 1.54, .035), BENNE, R, (0, math.radians(20), 0))
for x in (-.36, .36):
    for y in (-.6, .6): tube((B[0] + x - .02, B[1] + y, .07), (B[0] + x + .03, B[1] + y, .07), .075, NOIR, R)


for i, (x, y, r) in enumerate(((1.25, -1.75, .36), (1.38, -2.35, .30), (.98, -2.15, .26), (-1.25, -1.45, .33), (-1.42, -.85, .27), (1.36, -4.6, .34), (-1.0, -3.95, .28))): sac(x, y, r, R, gr=i + 1)
sac(-1.0, -2.6, .34, R, z=1.32, gr=9)
# climatiseur, palette, cartons, papiers, bouteilles
bloc((1.50, -3.5, 2.75), (.46, .82, .58), TOLE, R)
for i in range(8): bloc((1.262, -3.5, 2.53 + i * .06), (.015, .66, .02), NOIR, R)
for s in (-1, 1): bloc((1.55, -3.5 + s * .3, 2.42), (.4, .04, .04), FER, R)
for i in range(6): bloc((1.60 - .012 * i, -3.35 - .0 * i, .12 + i * .19), (.03, 1.0, .11), BOIS, R, (0, math.radians(-9), 0))
for y in (-3.8, -3.35, -2.9): bloc((1.60, y, .6), (.07, .09, 1.15), BOIS, R, (0, math.radians(-9), 0))
bloc((-1.32, -4.75, .2), (.5, .42, .40), PAPIER, R, (0, 0, .3)); bloc((-1.38, -4.78, .52), (.38, .36, .26), PAPIER, R, (0, 0, -.2))
for i in range(13):
    x, y = rg.uniform(-1.3, 1.3), rg.uniform(-7, -.7); a = rg.uniform(0, 6)
    n = 8; q = np.linspace(-.5, .5, n); qx, qy = np.meshgrid(q * .26, q * .19); qz = .028 + .05 * np.abs(bruit(qx + i, qy, 4, i, 2)); c_, s_ = math.cos(a), math.sin(a)
    j = np.arange(n * n).reshape(n, n); maille('papier', np.stack([x + qx * c_ - qy * s_, y + qx * s_ + qy * c_, qz], -1).reshape(-1, 3), np.stack([j[:-1, :-1], j[:-1, 1:], j[1:, 1:], j[1:, :-1]], -1).reshape(-1, 4), PAPIER, R)
for x, y in ((.98, -.55), (1.08, -.62), (-.75, -.5), (-.55, -4.1)): tube((x, y, .02), (x, y, .20), .035, NOIR, R); tube((x, y, .2), (x, y, .29), .013, NOIR, R)
bloc((.15, -3.3, .022), (.5, .5, .03), FER, R)
for i in range(6): bloc((-.05 + i * .08, -3.3, .04), (.02, .44, .02), NOIR, R)
panneau((-RL + .045, -2.15, 1.95), .40, .54, 'affiche0.png', R, (math.pi / 2, .06, math.pi / 2)); panneau((RL - .045, -2.6, 1.65), .52, .39, 'affiche1.png', R, (math.pi / 2, -.05, -math.pi / 2))
# enseigne : une tôle peinte, et le néon « RED ROOM » posé dessus. Le tube s'allume dans la page (voir src/neon.ts).
bloc((PX, -.12, 3.22), (1.66, .22, .58), TOLE, 'enseigne', bis=.03); panneau((PX, -.235, 3.22), 1.56, .48, 'enseigne.png', 'enseigne')
TUBE = matiere('tube', [(.10, .06, .05), (.16, .10, .08)], 9, (.08, .3), .2, crasse=.5); LN, HN, EN = .152, .330, .040
TRAITS = {                                             # une lettre d'un seul tube, dans un carré de 1 ; None : le tube est peint en noir
    'R': [(0, 0), (0, 1), (.72, 1), (1, .86), (1, .62), (.72, .48), (.06, .48), (.45, .47), (1, 0)], 'E': [(1, 1), (0, 1), (0, .52), (.80, .52), (0, .47), (0, 0), (1, 0)],
    'D': [(0, .04), (0, 1), (.62, 1), (1, .74), (1, .26), (.62, 0), (.08, 0)], 'O': [(.44, 1), (.24, 1), (0, .78), (0, .22), (.24, 0), (.76, 0), (1, .22), (1, .78), (.76, 1), (.56, 1)], 'M': [(0, 0), (0, 1), (.5, .36), (1, 1), (1, 0)]}


def rond_(pts, r=.022):
    """Arrondit les coins d'une ligne brisée, comme un tube de verre plié à chaud."""
    pts = [np.array(p, float) for p in pts]; l = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        u, w = a - b, c - b; k = min(r, np.linalg.norm(u) * .45, np.linalg.norm(w) * .45); u, w = b + u / np.linalg.norm(u) * k, b + w / np.linalg.norm(w) * k; l += [u * (1 - t)**2 + 2 * b * t * (1 - t) + w * t * t for t in np.linspace(0, 1, 6)]
    return l + [pts[-1]]


NEON = []                                              # le milieu de chaque lettre, de gauche à droite
xn = PX - (7 * LN + 5 * EN + .115) / 2
for c in 'RED ROOM':
    if c == ' ': xn += .115 - EN; continue
    yn = -.285; pts = [(xn + a * LN, yn - .010 * np.sin(a * 5 + b * 3), 3.22 + (b - .5) * HN) for a, b in TRAITS[c]]; l = rond_(pts); bouts = [(l[0][0], -.225, l[0][2]), (l[-1][0], -.225, l[-1][2])]
    fil([bouts[0], (l[0][0], yn + .015, l[0][2]), *l, (l[-1][0], yn + .015, l[-1][2]), bouts[1]], .0088, TUBE, 'neon', 3); NEON.append([xn + LN / 2, yn, 3.22])
    for b in bouts: tube((b[0], -.232, b[2]), (b[0], -.262, b[2]), .014, NOIR, 'enseigne', 12)                        # douilles
    xn += LN + EN
for a, b in zip(NEON, NEON[1:]): fil([(a[0] + .05, -.24, 3.22 - HN / 2 - .02), ((a[0] + b[0]) / 2, -.245, 3.22 - HN / 2 - .055), (b[0] - .05, -.24, 3.22 - HN / 2 - .02)], .004, NOIR, 'enseigne')
for s in (-1, 1): tube((PX + s * .6, 0, 3.5), (PX + s * .6, -.1, 3.95), .012, FER, 'enseigne', 10)
# silhouette à la fenêtre
sculpture('man', NOIR, 'guetteur', Matrix.Translation((fx + .04, .55, fz - 1.16)) @ Matrix.Translation((-1.93, -3.35, .38)), .25)

# ---------- porte (fermée, battant en y = .02)
JZ, JL, JH = 1.60, .36, .125                                                                          # judas
P_ = 'porte'; x0, x1 = PX - PL / 2, PX + PL / 2
for a, b, c, d in ((x0, x1, .02, JZ - JH / 2), (x0, x1, JZ + JH / 2, PH), (x0, PX - JL / 2, JZ - JH / 2, JZ + JH / 2), (PX + JL / 2, x1, JZ - JH / 2, JZ + JH / 2)): bloc(((a + b) / 2, .05, (c + d) / 2), (b - a, .06, d - c), PORTE, P_, bis=.002)
for z in (.12, .72, 1.28, 2.03): bloc((PX, .012, z), (PL - .02, .022, .11), PORTE, P_, bis=.006); bloc((PX, .088, z), (PL - .02, .02, .11), PORTE, P_, bis=.006)
for s in (-1, 1): bloc((PX + s * (PL / 2 - .05), .015, PH / 2), (.09, .022, PH - .04), PORTE, P_, bis=.006)
for z in (.12, .72, 1.28, 2.03):
    for i in range(7): boule((x0 + .05 + i * (PL - .10) / 6, .0, z), .017, FER, P_, (1, .6, 1), 10)
for s in (-1, 1): bloc((PX, .008, JZ + s * (JH / 2 + .02)), (JL + .10, .03, .035), FER, P_); bloc((PX + s * (JL / 2 + .02), .008, JZ), (.035, .03, JH + .07), FER, P_)
bloc((x1 - .13, -.012, 1.02), (.10, .03, .26), FER, P_); fil([(x1 - .13, -.02, 1.10), (x1 - .13, -.10, 1.10), (x1 - .13, -.11, .95), (x1 - .13, -.02, .92)], .014, FER, P_)
bloc((x1 - .11, .10, 1.05), (.2, .04, .06), FER, P_); panneau((PX, -.003, .98), .34, .085, 'sonner.png', P_, (math.pi / 2, .04, 0))
bloc((PX, .087, JZ), (JL + .06, .008, JH + .03), FER, 'volet', bis=.003)
# commandes : digicode et armoire électrique
C_ = 'digicode'; XK, ZK = 1.27, 1.42
bloc((XK, -.05, ZK), (.34, .10, .56), TOLE, C_, bis=.02); bloc((XK, -.105, ZK + .185), (.26, .02, .10), NOIR, C_, bis=.004)
for i in range(5): bloc((XK, -.102, ZK - .185 - i * .015), (.2, .006, .006), NOIR, C_, bis=.001)
TK = [(XK - .085 + .085 * (i % 3), ZK + .085 - .072 * (i // 3)) for i in range(12)]
for i, (x, z) in enumerate(TK): bloc((x, -.108, z), (.064, .026, .056), TOUCHE, C_, bis=.008); panneau((x, -.1225, z), .046, .042, f'k{i}.png', C_)
panneau((XK, -.062, ZK + .345), .24, .08, 'code.png', C_, (math.pi / 2, .05, 0)); bloc((XK, -.03, ZK + .345), (.26, .05, .10), TOLE, C_)
fil([(XK, -.04, ZK + .38), (XK + .02, -.04, 2.3), (XK - .1, -.04, 3.0), (XK + .1, -.03, 4.4)], .012, NOIR, R)
A_ = 'armoire'; XA, ZA = -.80, 1.42
bloc((XA, -.02, ZA), (.56, .06, .52), TOLE, A_, bis=.01)
for x, z, l, h in ((XA - .27, ZA, .025, .52), (XA + .27, ZA, .025, .52), (XA, ZA + .262, .57, .025), (XA, ZA - .262, .57, .025)): bloc((x, -.081, z), (l, .14, h), TOLE, A_, bis=.004)
bloc((XA - .41, -.17, ZA), (.02, .27, .52), TOLE, A_, (0, 0, .75))
LV = [(XA - .206 + .103 * i, ZA + .03) for i in range(5)]             # dans l'ordre du petit menu : volume, musique, filtre, caméra, sursauts
for i, (x, z) in enumerate(LV): bloc((x, -.06, z), (.082, .03, .22), NOIR, A_); bloc((x, -.076, z), (.022, .004, .16), VIDE, A_, bis=.001); panneau((x, -.053, ZA - .165), .098, .033, f'lev{i}.png', A_, (math.pi / 2, .03 * (i % 3 - 1), 0))
for x, z in LV[:2]:                                      # les deux premiers glissent : des crans, du silence au plus fort
    for k in range(5): bloc((x + .026, -.0755, z - .064 + .032 * k), (.008 + .003 * k, .003, .004), PAPIER, A_, bis=.0005)
panneau((XA, -.04, ZA + .36), .32, .085, 'reglages.png', A_, (math.pi / 2, -.03, 0)); bloc((XA, -.018, ZA + .36), (.34, .035, .10), TOLE, A_)
for i in range(4): fil([(XA - .15 + .1 * i, -.07, ZA + .15), (XA - .17 + .11 * i, -.10, ZA + .20), (XA - .12 + .08 * i, -.07, ZA + .24)], .007, [NOIR, PORTE, NOIR, BENNE][i], A_)
tube((XA, -.05, ZA + .26), (XA, -.05, ZA + .31), .02, FER, A_); tube((XA - .1, -.05, 0), (XA - .1, -.05, ZA - .26), .022, FER, R)
bloc((LV[0][0], -.12, LV[0][1]), (.030, .09, .030), PORTE, 'levier', bis=.008); boule((LV[0][0], -.17, LV[0][1]), .026, PORTE, 'levier')

# ---------- escalier
XE = .68; E_ = 'escalier'; LE = YC - Y0; HE = 2.5 - ZC
paroi('escG', (PX - XE, Y0, ZC), (0, 1, 0), (0, 0, 1), LE, HE, beton(5), MUR); paroi('escD', (PX + XE, YC, ZC), (0, -1, 0), (0, 0, 1), LE, HE, beton(6), MUR)
bloc((PX, (Y0 + Y1) / 2, -.10), (2 * XE, Y1 - Y0, .20), BETON, E_, bis=.02)
for i in range(NM): bloc((PX + .01 * math.sin(i * 2.3), Y1 + GM * (i + .5) + .01, -HM * (i + 1) - .15), (2 * XE, GM + .03, .30), BETON, E_, (0, .006 * math.sin(i * 1.7), 0), bis=.022)
for i in range(NM + 1): bloc((PX, Y1 + GM * i + .012, -HM * i - .008), (2 * XE - .1, .035, .02), FER, E_, bis=.004)
a = math.atan2(HM, GM); lp = math.hypot(NM * GM, NM * HM)
bloc((PX, (Y1 + YB) / 2, 2.42 - NM * HM / 2), (2 * XE, lp + .3, .12), BETON, E_, (-a, 0, 0)); bloc((PX, .75, 2.42), (2 * XE, 1.0, .12), BETON, E_)
bloc((PX, Y0 + .02, PH + .3), (2 * XE, .06, .5), BETON, E_)
for s in (-1, 1): bloc((PX + s * .62, Y0 + .02, 1.2), (.14, .06, 2.6), BETON, E_)
tube((PX + XE - .09, .8, .95), (PX + XE - .09, YB, .95 - NM * HM * (YB - .8) / (YB - Y1)), .021, FER, E_)
for i in range(5): y = 1.2 + i * .85; z = .95 - NM * HM * (y - .8) / (YB - Y1); tube((PX + XE, y, z - .05), (PX + XE - .09, y, z), .011, FER, E_, 10)
for dx, r in ((-.50, .035), (-.40, .018)): tube((PX + dx, Y0, 2.62), (PX + dx, YB, 2.62 - NM * HM), r, FER, E_)
AMP = (PX + .1, 2.75, 2.36 - HM * (2.75 - Y1) / GM - .20)
tube((AMP[0], AMP[1], AMP[2] + .06), (AMP[0], AMP[1], AMP[2] + .22), .032, NOIR, E_)
for i in range(6): t = i * math.pi / 3; fil([(AMP[0] + .035 * math.cos(t), AMP[1] + .035 * math.sin(t), AMP[2] + .09), (AMP[0] + .075 * math.cos(t), AMP[1] + .075 * math.sin(t), AMP[2] + .03), (AMP[0] + .07 * math.cos(t), AMP[1] + .07 * math.sin(t), AMP[2] - .06), (AMP[0], AMP[1], AMP[2] - .10)], .004, FER, E_, 1)
panneau((PX - .02, YC - .005, ZC + 2.36), .78, .26, 'sortie.png', E_)

# ---------- cave
LC = XD - XG; PC = YF - YC; lp_, hp_ = .96, 2.04
paroi('caveE', (XD, YC, ZC), (-1, 0, 0), (0, 0, 1), LC, HC, beton(7, 1.35), CARR, [(XD - PX - XE, XD - PX + XE, 0, 2.2)])
paroi('caveF', (XG, YF, ZC), (1, 0, 0), (0, 0, 1), LC, HC, beton(8, 1.35), CARR, [(p - XG - lp_ / 2, p - XG + lp_ / 2, 0, hp_) for p in PORTES], pas=.01)
paroi('caveG', (XG, YC, ZC), (0, 1, 0), (0, 0, 1), PC, HC, beton(9, 1.35), CARR); paroi('caveD', (XD, YF, ZC), (0, -1, 0), (0, 0, 1), PC, HC, beton(10, 1.35), CARR)
paroi('caveS', (XG, YC, ZC), (1, 0, 0), (0, 1, 0), LC, PC, sol_cave, CARR); paroi('caveP', (XG, YF, ZC + HC), (1, 0, 0), (0, -1, 0), LC, PC, beton(11), MUR, pas=.02)
K = 'cave'; bloc((PX, (YB + YC) / 2, ZC - .06), (2 * XE, .25, .12), BETON, K)
for s in (-1, 1): bloc((PX + s * (XE + .03), YC + .0, ZC + 1.1), (.10, .22, 2.24), BOIS, K)
bloc((PX, YC, ZC + 2.24), (2 * XE + .2, .22, .12), BOIS, K)
for p in PORTES:
    for s in (-1, 1): bloc((p + s * (lp_ / 2 + .01), YF + .02, ZC + hp_ / 2), (.09, .22, hp_), BOIS, K)
    bloc((p, YF + .02, ZC + hp_ + .02), (lp_ + .12, .22, .08), BOIS, K)
# table et chaises
tx, ty, tz = TABLE
for i in range(6): bloc((tx, ty - .40 + i * .16, tz - .02), (1.90 + .02 * math.sin(i * 3), .155, .04), BOIS, K, bis=.008)
for a in (-1, 1):
    for b in (-1, 1): bloc((tx + a * .84, ty + b * .36, (tz + ZC) / 2 - .02), (.07, .07, tz - ZC - .04), BOIS, K)
    bloc((tx + a * .84, ty, tz - .09), (.04, .8, .10), BOIS, K)


def chaise(x, y, r, g):
    M = Matrix.Translation((x, y, ZC)) @ Matrix.Rotation(r, 4, 'Z')
    def b(c, d, rot=(0, 0, 0)):
        o = bloc((0, 0, 0), d, BOIS, g, bis=.006); o.matrix_world = M @ Matrix.Translation(c) @ Matrix.Rotation(rot[0], 4, 'X')
    b((0, 0, .45), (.42, .42, .035))
    for s in (-1, 1): b((s * .18, .18, .22), (.038, .038, .45)); b((s * .18, -.21, .58), (.038, .038, 1.18), (.06, 0, 0)); b((s * .18, 0, .2), (.02, .36, .025))
    for z in (.66, .82, .98, 1.12): b((0, -.21 - (z - .5) * .06, z), (.36, .02, .08), (.06, 0, 0))


# la nôtre, dos à l'escalier, puis les trois autres en face
CHAISES = [(tx, ty - .98, 0), *((tx + .76 * s, ty + .78 + .10 * (s == 0), math.pi + .30 * -s) for s in (-1, 0, 1))]
chaise(*CHAISES[0], 'chaise0')
for c_ in CHAISES[1:]: chaise(*c_, K)
TOILE = matiere('toile', [(.20, .155, .085), (.30, .24, .14), (.10, .07, .035)], 26, (.8, .97), .9, crasse=.7, ccrasse=(.030, .014, .007), coulures=.5)
BANDE = matiere('bande', [(.32, .28, .19), (.42, .38, .27), (.16, .05, .03)], 12, (.75, .95), .5, crasse=.65, ccrasse=(.07, .018, .009), coulures=.4)
LAINE = matiere('laine', [(.020, .026, .022), (.040, .046, .038)], 14, (.8, .97), .6, crasse=.5); VESTE = [matiere(f'veste{i}', c, 8, (.55, .9), .5, crasse=.55) for i, c in enumerate(([(.045, .035, .022), (.075, .058, .036)], [(.020, .026, .022), (.040, .046, .038)], [(.040, .014, .011), (.070, .026, .018)]))]
CUIR = matiere('cuir', [(.24, .18, .11), (.36, .28, .18), (.18, .08, .06)], 12, (.4, .7), .5, crasse=.6, ccrasse=(.03, .014, .008))
for i, (x, y, a) in enumerate(CHAISES[1:]):                     # les invités : chacun son groupe, pour apparaître à son arrivée
    g = f'invite{i}'; M = Matrix.Translation((x, y, ZC)) @ Matrix.Rotation(a - math.pi, 4, 'Z')
    sculpture(f'invite{i}', VESTE[i], g, M, .35); sculpture(f'main{i}', CUIR, g, M, .5); sculpture(f'tete{i}', (TOILE, LAINE, BANDE)[i], g, M, .5)
    if i == 0:
        for s in (-1, 1): boule(M @ Vector((.043 * s + .004, -.128, 1.355)), .019, VIDE, g, (1, .7, 1.1))
        fil([M @ Vector((.088 * math.cos(t), .088 * math.sin(t), 1.192 + .004 * math.sin(3 * t))) for t in np.linspace(0, 6.28, 14)] + [M @ Vector(p_) for p_ in ((.10, -.05, 1.15), (.09, -.10, 1.08))], .006, TOILE, g)
    if i == 1:
        boule(M @ Vector((0, -.01, 1.305)), .125, VIDE, g, (.80, .85, 1.05))
        for s in (-1, 1): boule(M @ Vector((.036 * s, -.116, 1.318)), .0055, lueur('oeil', (1, .62, .25), 2.2), g, n=10)
    if i == 2: boule(M @ Vector((0, -.055, 1.30)), .058, VIDE, g); boule(M @ Vector((-.040, -.103, 1.352)), .016, TOUCHE, g); boule(M @ Vector((-.041, -.1185, 1.351)), .0062, VIDE, g, n=10)
# télé, lampe
TV = Matrix.Translation((tx, ty - .02, tz + .012)) @ Matrix.Rotation(.05, 4, 'Z') @ Matrix.Scale(.31, 4) @ Matrix.Translation((0, -1.95, -.85))
sculpture('tv', TELE, 'tele', TV, .10)
fil([(tx + .08, ty + .10, tz + .10), (tx + .36, ty + .35, tz + .015), (tx + .40, ty + .53, tz - .02), (tx + .42, ty + .56, ZC + .3), (tx + 1.2, ty + 1.3, ZC + .02), (tx + 2.0, ty + 2.6, ZC + .02)], .008, NOIR, K)
ZL = ZC + 2.16; YL = ty + .12; fil([(tx, YL, ZL + .1), (tx + .02, YL, ZL + .25), (tx, YL, ZC + HC)], .008, NOIR, K)
bpy.ops.mesh.primitive_cone_add(radius1=.24, radius2=.05, depth=.17, location=(tx, YL, ZL + .05), vertices=36, end_fill_type='NOTHING'); o = bpy.context.object; o.data.materials.append(TOLE); k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = .008; ranger(o, K)
for x, y, h in ((tx - .46, ty - .24, .10), (tx + .74, ty + .02, .09), (tx - .78, ty + .10, .10)): tube((x, y, tz), (x, y, tz + h), .032, TOUCHE, K)
tube((tx + .46, ty - .02, tz), (tx + .46, ty - .02, tz + .025), .07, FER, K)
for i in range(5): t = i * 1.3; tube((tx + .46 + .05 * math.cos(t), ty - .02 + .05 * math.sin(t), tz + .03), (tx + .46 + .09 * math.cos(t), ty - .02 + .09 * math.sin(t), tz + .035), .005, PAPIER, K, 8)
for i in range(7): bloc((tx - .30 + rg.uniform(-.12, .12), ty - .30 + rg.uniform(-.07, .07), tz + .003 + i * .0012), (.063, .088, .001), PAPIER, K, (0, 0, rg.uniform(-1.5, 1.5)), bis=.0002)
# tuyaux, chaînes, étagère, siphon
tube((XG, YC + 1.0, ZC + 2.36), (XD, YC + 1.0, ZC + 2.36), .055, FER, K); tube((XG, YC + 1.2, ZC + 2.40), (XD, YC + 1.2, ZC + 2.40), .025, FER, K); tube((XG + .12, YC, ZC + 2.25), (XG + .12, YF, ZC + 2.25), .045, FER, K); tube((XD - .1, YF - .7, ZC), (XD - .1, YF - .7, ZC + HC), .05, FER, K)
for x, y, n in ((-1.5, YC + 2.4, 9), (-1.25, YC + 3.3, 14), (2.75, YC + 3.1, 12), (2.9, YC + 4.3, 7)): chaine(x, y, ZC + HC, n, K)
for z in (1.15, 1.6): bloc((XG + .16, YC + 2.6, ZC + z), (.28, 1.6, .03), BOIS, K)
for i in range(11): y = YC + 1.9 + (i % 6) * .27; z = ZC + (1.165 if i < 6 else 1.615); h = rg.uniform(.12, .22); tube((XG + .16, y, z), (XG + .16, y, z + h), rg.uniform(.04, .065), [TOUCHE, NOIR, BENNE, PORTE][i % 4], K); tube((XG + .16, y, z + h), (XG + .16, y, z + h + .02), .045, FER, K)
bloc((.9, YC + 1.1, ZC + .004), (.34, .34, .02), FER, K); sac(2.75, YC + .6, .36, K, ZC + .22, 12); sac(2.45, YC + 1.15, .28, K, ZC + .17, 13)
# portes des jeux, et au-dessus de chacune un vieil écran qui montre le jeu (l'image est dessinée par le navigateur)
JEUX = ((BOIS, BOIS), (PORTE, FER), (TOLE, FER), (BENNE, FER)); PHOSPHORE = (.50, .92, .36); ECRANS = []
ZE = 2.33                                # hauteur des écrans
for n, (p, (m_, b_)) in enumerate(zip(PORTES, JEUX)):
    g = f'porteJeu{n}'; e = f'enseigne{n}'
    bloc((p, YF + .03, ZC + hp_ / 2), (lp_ - .02, .05, hp_ - .02), m_, g)
    for z in (.45, 1.15, 1.75): bloc((p, YF - .002, ZC + z), (lp_ - .12, .025, .10), b_, g)
    boule((p + .37, YF - .05, ZC + 1.0), .032, FER, g); tube((p + .37, YF, ZC + 1.0), (p + .37, YF - .05, ZC + 1.0), .013, FER, g, 10)
    M_ = Matrix.Translation((p, YF - .27, ZC + ZE)) @ Matrix.Rotation((.02, -.012, .024, -.018)[n], 4, 'Y') @ Matrix.Rotation(.13, 4, 'X') @ Matrix.Diagonal((.80, .34, .40, 1)) @ Matrix.Translation((.05, -1.6, -1.33))
    sculpture('tv', TELE, e, M_, .07); ECRANS.append([list(l_) for l_ in M_])
    for s in (-1, 1): tube((p + s * .34, YF, ZC + ZE + .10), (p + s * .34, YF - .20, ZC + ZE + .10), .014, FER, e, 8)      # équerres

# ---------- lumières : « vive » = ampoules qui peuvent clignoter, « fond » = le reste
lumiere('vive', 'SPOT', LAMPE, 210, (1, .80, .44), .05, (PX, -.75, 0), spot_size=math.radians(150), spot_blend=.6)
lumiere('vive', 'POINT', AMP, 34, (1, .74, .36), .04)
lumiere('vive', 'POINT', (tx, YL, ZL - .02), 62, (1, .80, .44), .05)
lumiere('neon', 'AREA', (PX, -.36, 3.22), 15, (1, .045, .015), 1.3, (PX, -3, 2.0))
lumiere('fond', 'AREA', (0, -4.5, 8.5), 120, (.50, .68, .62), 3.0, (0, -4.5, 0))
lumiere('fond', 'SPOT', (.7, -13.5, 4.6), 900, (1, .55, .20), .25, (-.3, -2.5, .9), spot_size=math.radians(50), spot_blend=.9)
lumiere('fond', 'AREA', (fx, .7, fz), 4, (1, .6, .2), .5, (fx, -2, fz - 1))
lumiere('fond', 'AREA', (PX, YC - .1, ZC + 1.4), 5, (1, .10, .04), .9, (PX, 2.5, -1.2))
lumiere('fond', 'AREA', (tx - .03, ty - .24, tz + .20), 3, (.40, 1, .32), .24, (tx - .1, ty - 2, tz))
LENS = [(p, YF - .34, ZC + ZE) for p in PORTES]
for x, y, z in LENS: lumiere('fond', 'AREA', (x, y - .10, z - .06), 5.5, PHOSPHORE, .30, (x, y - .62, z - 1))
lumiere('fond', 'AREA', (0, YC + 1.0, ZC + 2.3), 16, (.55, .75, .55), 2.5, (0, YC + 3.6, ZC + .5))
VUES = {  # nom -> position, cible
    'rue': ((.0, -7.2, 1.62), (.12, 0, 1.95)), 'porte': ((PX - .03, -1.5, 1.60), (PX, 0, 1.55)), 'digicode': ((XK - .05, -.95, 1.46), (XK, 0, ZK + .02)), 'armoire': ((XA + .05, -.95, 1.46), (XA, 0, ZA + .04)),
    'escalier': ((PX, .7, 1.6), (PX, 3.6, -.9)), 'cave': ((PX, TABLE[1] - 1.12, ZC + 1.36), (PX, YF, ZC + 1.04)), 'fond': ((PORTES[1] + .25, YF - 1.6, ZC + 1.55), (PORTES[1], YF, ZC + 1.2)),
    'entree': ((PX + .1, YC + .35, ZC + 1.62), (PX - .02, YF, ZC + 1.02)),
}

# taille en pixels de chaque image de lumière, et vue depuis laquelle on calcule les reflets ('rue' ou 'cave' par défaut)
TAILLES = dict(rueG=(2048, 1208), rueD=(2048, 1208), rueF=(2048, 3277), rueS=(1024, 2780), rue=(3072, 3072), enseigne=(1024, 1024), porte=(2048, 2048), volet=(256, 256), digicode=(1536, 1536), armoire=(1536, 1536), levier=(256, 256),
               escG=(1536, 1666), escD=(1536, 1666), escalier=(2048, 2048), caveE=(1536, 656), caveF=(2560, 1088), caveG=(1536, 712), caveD=(1536, 712), caveS=(2048, 1880), caveP=(640, 586), cave=(3072, 3072), tele=(1024, 1024), chaise0=(640, 640),
               **{f'enseigne{i}': (1024, 1024) for i in range(4)}, **{f'porteJeu{i}': (1024, 1024) for i in range(4)}, **{f'invite{i}': (1024, 1024) for i in range(3)})
VUE = dict(digicode='digicode', armoire='armoire', levier='armoire', porte='porte', volet='porte', escG='escalier', escD='escalier', escalier='escalier', porteJeu1='fond')
for g in GROUPES: VUE.setdefault(g, 'rue' if g.startswith('rue') or g == 'enseigne' else 'cave')
PLAN = dict(neon=NEON, porte=[PX, PL, PH, JZ, JL, JH], touches=TK, digicode=[XK, ZK], leviers=LV, armoire=[XA, ZA], lampe=LAMPE, ampoule=AMP, lampeCave=(tx, YL, ZL), enseignes=LENS, ecrans=ECRANS, tele=[list(r) for r in TV], table=TABLE, chaises=CHAISES, portes=PORTES, cave=dict(yc=YC, yf=YF, zc=ZC, xg=XG, xd=XD), escalier=dict(y1=Y1, yb=YB, n=NM, h=HM, g=GM), fenetre=(fx, fz), rl=RL, lr=LR, vues=VUES)

NEONS = ['rueG', 'rueD', 'rueF', 'rueS', 'rue', 'enseigne', 'porte', 'volet', 'digicode', 'armoire']      # ce que le néon éclaire
MOBILES = ['levier', 'neon', 'chaise0', *[f'invite{i}' for i in range(3)]]      # ce qui apparaît ou disparaît ne laisse pas d'ombre


def apres_export(dossier):
    x, y = np.meshgrid(np.linspace(-RL, RL, 512, dtype=np.float32), np.linspace(-LR, 0, 1390, dtype=np.float32))
    Image.fromarray((eau(x, y)[::-1] * 255).astype('uint8')).save(dossier + 'flaques.webp', quality=85)
