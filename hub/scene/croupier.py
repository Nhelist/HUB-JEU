# Le croupier à tête de télé, commun à toutes les tables : la sculpture de la roulette, à moitié de sa taille.
from base import *
from PIL import Image, ImageDraw, ImageFilter

IVOIRE = matiere('ivoire', [(.62, .52, .30), (.74, .66, .45), (.30, .17, .06)], 14, (.12, .35), .3, crasse=.3, ccrasse=(.10, .045, .015), vernis=.5)


def croupier(manteau=((.012, .012, .010), (.028, .027, .021)), crasse=.5, ccrasse=(.012, .009, .005)):
    """Groupes créés : corps, tete, paupiere, mainD, mainG. Rend la position de l'œil, son rayon et la matrice de la sculpture."""
    ECH = Matrix.Translation((0, .03, -.09)) @ Matrix.Scale(.5, 4)
    FL = matiere('chair', [(.23, .06, .04), (.36, .15, .10), (.12, .02, .018)], 9, (.12, .38), .6, crasse=.35, ccrasse=(.05, .004, .003), vernis=.6)
    PEAU = matiere('peau', [(.30, .25, .155), (.46, .40, .27), (.21, .105, .085)], 9, (.32, .62), .55, crasse=.62, ccrasse=(.03, .016, .008))
    MANTEAU = matiere('manteau', manteau, 8, (.45, .85), .5, crasse=crasse, ccrasse=ccrasse)
    CHEMISE = matiere('chemise', [(.24, .21, .14), (.33, .30, .21), (.10, .03, .015)], 7, (.7, .95), .4, crasse=.6, ccrasse=(.05, .022, .01)); CRAVATE = matiere('cravate', [(.06, .006, .004), (.10, .012, .008)], 12, (.5, .8), .4)
    ONGLE = matiere('ongle', [(.05, .03, .015), (.13, .09, .04)], 30, (.3, .5), .4, crasse=.7)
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
    return OEIL, ROEIL, ECH


TAILLES_CROUPIER = dict(corps=(1024, 1024), tete=(1536, 1536), paupiere=(512, 512), mainD=(1024, 1024), mainG=(1024, 1024))


def moniteur(place, tour, g):
    """Petit écran vert posé sur la table. Rend sa matrice."""
    m = Matrix.Translation(place) @ Matrix.Rotation(tour, 4, 'Z') @ Matrix.Rotation(-.25, 4, 'X')
    bloc((0, 0, 0), (.24, .15, .17), TELE, g, bis=.02).matrix_world = m @ Matrix.Translation((0, .03, 0)); bloc((0, 0, 0), (.20, .02, .13), NOIR, g, bis=.012).matrix_world = m @ Matrix.Translation((0, -.043, 0))
    return m


def peindre_oeil(dossier):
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
