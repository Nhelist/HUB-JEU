# La salle à plusieurs : une table ronde, trois places en face de la nôtre. Les quatre jeux s'y jouent.
# Le plateau de la table est en z = 0. Les pièces de chaque jeu (fusil, dés, cartes…) viennent des autres décors.
from croupier import *

R, ZS, ZT = .93, -.79, 0                            # rayon de la table, sol
XM, YM, HM_ = 2.35, 2.35, 2.75
T, K = 'table', 'salle'
PLACES = [(-55, 0), (0, 1), (55, 2)]                 # angle depuis le fond, et qui s'y assoit
RS = 1.28


# ---------- plateau rond, feutre usé jusqu'au bois
def rond(pas=.0042):
    n = int(2 * R / pas) + 1; a = np.linspace(-R, R, n, dtype=np.float32); x, y = np.meshgrid(a, a); u, v = x + R, y + R
    r = np.hypot(x, y); t = np.array([.046, .062, .034], np.float32) * (1 + 1.3 * bruit(u, v, 2.2, 33))[..., None]
    h = .004 * bruit(u, v, 3, 4) + .0015 * bruit(u, v, 24, 6, 3)
    use = lisse(bruit(u, v, 1.7, 21, 6) + .34 * np.exp(-((r - .80) / .10)**2), .16, .26)[..., None]                    # le bois, là où l'on pose les bras
    fibre = (.72 + .9 * bruit(u * 6, v * .35, 3, 8) + .10 * np.sin(u * 70 + 9 * bruit(u, v * .3, 2.5, 8)))[..., None]; t = t * (1 - use) + np.array([.085, .045, .020]) * fibre * use; h = h - .0022 * use[..., 0]
    trait = lisse(.0045 - np.abs(r - .300), 0, .003) + lisse(.0035 - np.abs(r - .735), 0, .003); trait *= np.clip(.95 - 2.4 * np.clip(bruit(u, v, 5, 8) + .05, 0, 1), 0, 1); t = t * (1 - trait[..., None]) + np.array([.30, .27, .17]) * trait[..., None]
    sang = lisse(bruit(u, v, 1.5, 51, 6) + .26 * np.exp(-((x + .32)**2 + (y - .30)**2) / .03) + .28 * np.exp(-((x - .25)**2 + (y + .55)**2) / .03), .285, .305)[..., None]
    for cx, cy, rr in ((.47, -.10, .045), (-.36, .52, .041), (.10, .60, .043)): t = t * (1 - .55 * lisse(.004 - np.abs(np.hypot(x - cx, y - cy) - rr), 0, .003) * (bruit(u, v, 6, 3) > -.12))[..., None]   # ronds de verres
    t = t * (1 - .85 * lisse(bruit(u, v, 2.6, 60, 4), .40, .46)[..., None]); t = t * (1 - sang) + np.array([.050, .0045, .0025]) * sang
    k = r[:-1, :-1] < R - .004; i = np.arange(n * n).reshape(n, n); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1)[k]
    me = bpy.data.meshes.new('plateau'); me.vertices.add(n * n); me.vertices.foreach_set('co', np.stack([x, y, h.astype(np.float32)], -1).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype(np.int32))
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    me.uv_layers.new(name='cuisson').data.foreach_set('uv', np.stack([u / (2 * R), v / (2 * R)], -1).reshape(-1, 2)[f.ravel()].ravel())
    c = me.color_attributes.new('teinte', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.concatenate([t.reshape(-1, 3), np.ones((n * n, 1))], 1).astype(np.float32).ravel())
    me.materials.append(matiere('feutre', None, 3, (.7, 1), .7, crasse=.55)); o = bpy.data.objects.new('plateau', me); S.collection.objects.link(o); ranger(o, 'plateau')
    b = [(R - .004) * np.array((math.cos(q), math.sin(q))) for q in np.linspace(0, 2 * math.pi, 72, endpoint=False)]; pv = [(0, 0, 0), *((*q, 0) for q in b)]
    PLANS['plateau'] = (pv, [(0, i + 1, (i + 1) % 72 + 1) for i in range(72)], [(p[0] / (2 * R) + .5, p[1] / (2 * R) + .5) for p in pv])


rond()
for i in range(36):                                   # cerclage de bois, planche par planche
    q = i * math.pi / 18; bloc(((R + .022) * math.cos(q), (R + .022) * math.sin(q), -.016), (.055, .1695, .062), BOIS, T, (0, 0, q), bis=.006)
for q in range(0, 360, 30): a = math.radians(q + 5); boule(((R + .022) * math.cos(a), (R + .022) * math.sin(a), .016), .008, FER, T, (1, 1, .5), 12)
tube((0, 0, -.05), (0, 0, ZS), .13, BOIS, T, 28); tube((0, 0, ZS), (0, 0, ZS + .08), .36, FER, T, 32)
CPT = moniteur((-.66, -.13, .075), .62, T)
fil([(-.70, -.05, .04), (-.80, .02, .02), (-.90, .04, .012), (-1.0, .05, -.03), (-1.02, .06, -.4)], .006, NOIR, T)
CX, CY = .245, .800; tube((CX, CY, 0), (CX, CY, .020), .052, FER, T)          # le cendrier, là où personne ne pose rien
for i in range(5): t = i * 1.25; tube((CX + .026 * math.cos(t), CY + .026 * math.sin(t), .022), (CX + .058 * math.cos(t), CY + .058 * math.sin(t), .028), .0042, PAPIER, T, 8)

# ---------- la pièce : carrelage jusqu'à mi-hauteur, tuyaux, une grille au plafond
FEN = (1.20, 1.62, .50, .30)                          # soupirail : x, z au-dessus du sol, demi-tailles
paroi('fondS', (-XM, YM, ZS), (1, 0, 0), (0, 0, 1), 2 * XM, HM_, beton(61, 1.45), CARR, [(XM - 1.62, XM - .72, 0, 2.02)], pas=.0085)
paroi('coteG', (-XM, -1.7, ZS), (0, 1, 0), (0, 0, 1), YM + 1.7, HM_, beton(62, 1.45), CARR, pas=.0085); paroi('coteD', (XM, YM, ZS), (0, -1, 0), (0, 0, 1), YM + 1.7, HM_, beton(63, 1.45), CARR, pas=.0085)
bloc((0, .3, ZS - .05), (2 * XM, 4.2, .1), BETON, K); bloc((0, .3, ZS + HM_ + .05), (2 * XM, 4.2, .1), BETON, K)
for s in (-1, 1): bloc((-1.17 + s * .48, YM, ZS + 1.01), (.10, .18, 2.08), BOIS, K)
bloc((-1.17, YM, ZS + 2.06), (1.08, .18, .10), BOIS, K); bloc((-1.17, YM + .05, ZS + 1.0), (.90, .05, 2.02), PORTE, K, bis=.01)   # la porte par où l'on est entré, refermée
for z in (.35, 1.0, 1.68): bloc((-1.17, YM + .015, ZS + z), (.86, .03, .055), FER, K, bis=.006)
tube((-.82, YM - .02, ZS + .98), (-.82, YM - .11, ZS + .98), .014, FER, K); tube((-.82, YM - .11, ZS + .98), (-.96, YM - .11, ZS + .98), .014, FER, K)
tube((-XM, YM - .13, 1.50), (XM, YM - .13, 1.50), .055, FER, K); tube((-.42, YM - .10, 1.34), (XM, YM - .10, 1.34), .024, FER, K); tube((-.42, YM - .10, 1.34), (-.42, YM - .10, ZS), .024, FER, K)
for x in (-1.9, -.5, .9, 2.0): tube((x - .03, YM - .13, 1.50), (x + .03, YM - .13, 1.50), .072, FER, K)
tube((.44, YM - .16, ZS), (.44, YM - .16, 1.46), .062, FER, K); tube((.44, YM - .16, .52), (.44, YM - .16, .60), .080, FER, K)
bpy.ops.mesh.primitive_torus_add(major_radius=.115, minor_radius=.013, major_segments=32, minor_segments=8, location=(.44, YM - .30, .34), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.data.materials.append(matiere('vanne', [(.16, .018, .010), (.26, .035, .02)], 9, (.35, .7), .5, crasse=.6, rouille=.6)); ranger(o, K); tube((.44, YM - .20, .34), (.44, YM - .30, .34), .016, FER, K)
for a in range(4): q = a * math.pi / 2 + .5; tube((.44, YM - .30, .34), (.44 + .11 * math.cos(q), YM - .30, .34 + .11 * math.sin(q)), .008, FER, K, 10)
SOU = (1.42, 1.12); bloc((SOU[0], YM - .015, SOU[1]), (.72, .06, .40), BETON, K, bis=.01); bloc((SOU[0], YM - .050, SOU[1]), (.60, .01, .29), lueur('dehors', (.42, .60, .52), .55), K, bis=.001)
for i in range(6): tube((SOU[0] - .25 + .10 * i, YM - .065, SOU[1] - .16), (SOU[0] - .25 + .10 * i, YM - .065, SOU[1] + .16), .011, FER, K, 10)
for x, y, n in ((-1.75, 1.6, 15), (-.62, 1.95, 9), (1.02, 1.85, 12), (1.95, 1.3, 17), (.12, 2.0, 6)): chaine(x, y, ZS + HM_, n, K)
sac(1.95, 1.75, .27, K, ZS + .17, 5); sac(-2.0, .95, .24, K, ZS + .15, 9)
LP = (0, .02, 1.40)
fil([(0, .02, 1.47), (.02, .02, 1.7), (0, .02, ZS + HM_)], .007, NOIR, K)
bpy.ops.mesh.primitive_cone_add(radius1=.24, radius2=.05, depth=.15, location=(0, .02, 1.45), vertices=36, end_fill_type='NOTHING'); o = bpy.context.object; o.data.materials.append(TOLE); k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = .007; ranger(o, K)

# ---------- les chaises et les joueurs
TOILE = matiere('toile', [(.20, .155, .085), (.30, .24, .14), (.10, .07, .035)], 26, (.8, .97), .9, crasse=.7, ccrasse=(.030, .014, .007), coulures=.5)
BANDE = matiere('bande', [(.32, .28, .19), (.42, .38, .27), (.16, .05, .03)], 12, (.75, .95), .5, crasse=.65, ccrasse=(.07, .018, .009), coulures=.4)
LAINE = matiere('laine', [(.020, .026, .022), (.040, .046, .038)], 14, (.8, .97), .6, crasse=.5); VESTE = [matiere(f'veste{i}', c, 8, (.55, .9), .5, crasse=.55) for i, c in enumerate(([(.045, .035, .022), (.075, .058, .036)], [(.020, .026, .022), (.040, .046, .038)], [(.040, .014, .011), (.070, .026, .018)]))]
CUIR = matiere('cuir', [(.24, .18, .11), (.36, .28, .18), (.18, .08, .06)], 12, (.4, .7), .5, crasse=.6, ccrasse=(.03, .014, .008))
SANG = matiere('sang', [(.055, .003, .002), (.11, .006, .004), (.020, .002, .002)], 14, (.08, .30), .4, crasse=.4, ccrasse=(.012, .001, .001), vernis=.9)
CHAIR = matiere('chair', [(.16, .016, .012), (.26, .040, .030), (.05, .004, .004)], 34, (.10, .32), .6, crasse=.5, ccrasse=(.03, .002, .002), vernis=.9); OS = matiere('os', [(.30, .24, .16), (.42, .35, .24), (.16, .02, .015)], 26, (.2, .5), .4, crasse=.5, ccrasse=(.10, .010, .008), vernis=.4)
SIEGES = []
for angle, v in PLACES:
    q = math.radians(angle); px, py = RS * math.sin(q), RS * math.cos(q) + (.02 if v == 1 else 0); M = Matrix.Translation((px, py, ZS)) @ Matrix.Rotation(math.atan2(-px, py), 4, 'Z'); SIEGES.append([list(l) for l in M])
    def b(c, d, rot=0): o = bloc((0, 0, 0), d, BOIS, K, bis=.006); o.matrix_world = M @ Matrix.Translation(c) @ Matrix.Rotation(rot, 4, 'X')
    b((0, 0, .43), (.44, .42, .035))
    for s in (-1, 1): b((s * .19, -.18, .22), (.04, .04, .44)); b((s * .19, .23, .60), (.04, .04, 1.20), -.06)
    for z in (.70, .88, 1.06): b((0, .24 + (z - .5) * .06, z), (.38, .02, .085), -.06)
    g = f'buste{v}'; sculpture(f'buste{v}', VESTE[v], g, M, .35); sculpture(f'tete{v}', (TOILE, LAINE, BANDE)[v], g, M, .5)
    if v == 0:
        for s in (-1, 1): boule(M @ Vector((.043 * s + .004, -.128, 1.355)), .019, VIDE, g, (1, .7, 1.1))
        fil([M @ Vector((.088 * math.cos(t), .088 * math.sin(t), 1.192 + .004 * math.sin(3 * t))) for t in np.linspace(0, 6.28, 14)] + [M @ Vector(p_) for p_ in ((.10, -.05, 1.15), (.09, -.10, 1.08))], .006, TOILE, g)
    if v == 1: boule(M @ Vector((0, -.01, 1.305)), .125, VIDE, g, (.80, .85, 1.05))
    # sans la tête : ce qu'il reste quand on est éliminé
    sculpture(f'sang{v}', SANG, f'moignon{v}', M, .5); sculpture(f'moignon{v}', CHAIR, f'moignon{v}', M, .6); sculpture(f'vertebre{v}', OS, f'moignon{v}', M, .6)
    for c in 'DG': sculpture(f'manche{v}{c}', VESTE[v], f'bras{v}{c}', M, .4); sculpture(f'paume{v}{c}', CUIR, f'bras{v}{c}', M, .4)

# ---------- ce qu'on ajoute selon le jeu
ETAIN = matiere('etain', [(.11, .10, .08), (.22, .20, .16)], 9, (.25, .6), .5, metal=.7, crasse=.6, rouille=.35)
GAM = (.45, -.56)                                      # gamelle où l'on garde son or
pr = [(.052, .000), (.060, .003), (.074, .030), (.082, .055), (.092, .060), (.092, .063), (.079, .059), (.070, .032), (.056, .008), (.0, .006)]; n = 40
vs = [(GAM[0] + r * math.cos(a) * (1 + .02 * math.sin(3 * a)), GAM[1] + r * math.sin(a), z) for r, z in pr for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
maille('gamelle', vs, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(pr) - 1) for j in range(n)], ETAIN, 'gamelle')
RP = .205                                              # la gueule du puits, au milieu de la table
for i in range(16):
    q = i * math.pi / 8 + .05; bloc(((RP + .030) * math.cos(q), (RP + .030) * math.sin(q), .010), (.062, .088 - .006 * (i % 3), .026 + .004 * (i % 2)), BETON, 'margelle', (0, 0, q), bis=.008)
TRE = (.70, -.18, .27); bloc((TRE[0], TRE[1] + .045, .15), (.070, .055, .30), BOIS, 'treuil', bis=.008); bloc((TRE[0], TRE[1] + .045, .012), (.17, .13, .022), FER, 'treuil', bis=.004); tube((TRE[0], TRE[1] + .09, TRE[2]), (TRE[0], TRE[1] - .01, TRE[2]), .018, FER, 'treuil'); tube((TRE[0], TRE[1] + .075, TRE[2]), (TRE[0], TRE[1] + .125, TRE[2]), .050, FER, 'treuil', 24)
ARDOISE = Matrix.Translation((.50, -.50, .040)) @ Matrix.Rotation(-.20, 4, 'Z') @ Matrix.Rotation(.30, 4, 'X')
o = bloc((0, 0, 0), (.40, .26, .012), matiere('ardoise', [(.018, .020, .018), (.035, .038, .034)], 8, (.5, .8), .4, crasse=.4), 'ardoise', bis=.003); o.matrix_world = ARDOISE
for c, d in (((0, .137, .004), (.43, .022, .022)), ((0, -.137, .004), (.43, .022, .022)), ((-.207, 0, .004), (.022, .26, .022)), ((.207, 0, .004), (.022, .26, .022))): o = bloc((0, 0, 0), d, BOIS, 'ardoise', bis=.004); o.matrix_world = ARDOISE @ Matrix.Translation(c)
SON = (.30, -.20); LAITON = matiere('laiton', [(.24, .15, .04), (.40, .26, .08)], 30, (.18, .45), .2, metal=.8, crasse=.45)   # sonnette, pour dire « exact »
tube((*SON, 0), (*SON, .010), .048, NOIR, 'sonnette', 28); boule((*SON, .012), .042, LAITON, 'sonnette', (1, 1, .72), 28); tube((*SON, .040), (*SON, .054), .006, LAITON, 'sonnette', 12)

# ---------- lumières
lumiere('vive', 'POINT', LP, 27, (1, .80, .46), .06)
lumiere('fond', 'AREA', (SOU[0], YM - .12, SOU[1]), 16, (.50, .72, .60), .5, (.2, 0, .1)); lumiere('fond', 'AREA', (-1.9, 1.2, 1.7), 7, (1, .16, .07), .5, (-1.2, 2.2, 0))
lumiere('fond', 'AREA', (0, -1.5, 1.25), 3.4, (.52, .66, .58), 1.1, (0, .6, .1)); lumiere('fond', 'AREA', (0, 1.0, 1.85), 5, (.55, .72, .52), 1.8, (0, 1.9, 0))
VUES = {'jeu': ((0, -1.30, .98), (0, .10, .16)), 'assis': ((0, -1.34, .84), (0, .50, .22)), 'table': ((0, -.92, .80), (0, -.12, 0)), 'fond': ((0, -.30, .72), (0, .02, -.4))}
BRAS = [f'bras{v}{c}' for v in range(3) for c in 'DG']; PIECES = ['gamelle', 'margelle', 'treuil', 'ardoise', 'sonnette']
TAILLES = dict(plateau=(2560, 2560), table=(1536, 1536), fondS=(2048, 1198), coteG=(1152, 782), coteD=(1152, 782), salle=(2560, 2560), **{f'buste{v}': (1280, 1280) for v in range(3)}, **{f'moignon{v}': (768, 768) for v in range(3)}, **{b_: (640, 640) for b_ in BRAS}, gamelle=(384, 384), margelle=(640, 640), treuil=(512, 512), ardoise=(512, 512), sonnette=(256, 256))
VUE = {g: 'jeu' for g in TAILLES}
MOBILES = [*(f'{g_}{v}' for v in range(3) for g_ in ('buste', 'moignon')), *BRAS, *PIECES]
PLAN = dict(rayon=R, sieges=SIEGES, coude=[.285, -.13, .87], gamelle=GAM, puits=RP, treuil=TRE, ardoise=[list(r) for r in ARDOISE], sonnette=SON, lampe=LP, compteur=[list(r) for r in CPT], vues=VUES)
