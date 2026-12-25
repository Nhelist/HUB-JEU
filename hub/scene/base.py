# Boîte à outils commune à tous les décors : matières, formes, reliefs, lumières.
# Repère : x vers la droite, y vers l'avant, z vers le haut, en mètres.
import bpy, numpy as np, math, os
from mathutils import Vector, Matrix
from scipy.ndimage import map_coordinates

D = os.path.dirname(os.path.abspath(__file__)) + '/'
OUT = D + 'out/'

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
GROUPES = {}      # nom -> objets à cuire ensemble
PLANS = {}        # nom -> plan simplifié exporté à la place du relief


def ranger(o, g):
    GROUPES.setdefault(g, []).append(o)
    return o


# ---------- bruit
_V = np.random.default_rng(7).random((128, 128)).astype(np.float32) - .5


def bruit(x, y, f, graine=0, o=5):
    return sum(map_coordinates(_V, [x * f * 2**i + 5 + graine * 13.7, y * f * 2**i + 9 + graine * 5.3], order=1 if i > 2 else 3, mode='grid-wrap') * .5**i for i in range(o))


def lisse(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hasard(i, j, k=0):
    v = np.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453
    return v - np.floor(v)


# ---------- matières
def matiere(nom, cols=None, ech=3, rug=(.5, .9), relief=.4, metal=0, crasse=.6, ccrasse=(.012, .009, .005), rouille=0, img=None, vernis=0, coulures=0, emit=0):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree; n = nt.nodes; L = nt.links.new; b = n['Principled BSDF']
    tc = n.new('ShaderNodeTexCoord').outputs['Object']

    def nz(s, det=8, dist=0, r=.6, vec=tc):
        x = n.new('ShaderNodeTexNoise'); L(vec, x.inputs['Vector'])
        for k, v in (('Scale', s), ('Detail', det), ('Distortion', dist), ('Roughness', r)): x.inputs[k].default_value = v
        return x.outputs[0]

    def rampe(f, lo, hi, c0=(0, 0, 0), c1=(1, 1, 1)):
        r = n.new('ShaderNodeValToRGB'); L(f, r.inputs[0]); e = r.color_ramp.elements
        e[0].position, e[1].position, e[0].color, e[1].color = max(0, lo), min(1, hi), (*c0, 1), (*c1, 1)
        return r.outputs[0]

    def mel(f, a, c, mode='MIX'):
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = mode
        for s, v in ((0, f), (6, a), (7, c)):
            if hasattr(v, 'is_linked'): L(v, x.inputs[s])
            else: x.inputs[s].default_value = v if s == 0 else (*v, 1)
        return x.outputs[2]

    def fois(f, k):
        x = n.new('ShaderNodeMath'); x.operation = 'MULTIPLY'; L(f, x.inputs[0]); x.inputs[1].default_value = k
        return x.outputs[0]

    n1 = nz(ech, 9, .6)
    if cols is None:                                   # couleur peinte point par point
        a = n.new('ShaderNodeAttribute'); a.attribute_name = 'teinte'
        col = mel(1, a.outputs[0], rampe(n1, .28, .72, (.55, .55, .55), (1.25, 1.2, 1.1)), 'MULTIPLY')
    elif img:
        t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img)
        u = n.new('ShaderNodeUVMap'); u.uv_map = 'img'; L(u.outputs[0], t.inputs[0])
        col = mel(.5, t.outputs[0], mel(1, t.outputs[0], rampe(n1, .2, .6, (.2, .2, .2), (1, 1, 1)), 'MULTIPLY'))
    else:
        col = rampe(n1, .32, .68, cols[0], cols[1])
        if len(cols) > 2: col = mel(rampe(nz(ech * .45, 7, 1.5), .5, .62), col, cols[2])
    if rouille: col = mel(rampe(nz(ech * 1.3, 10, 2, .7), .62 - rouille * .2, .70 - rouille * .2), col, rampe(nz(ech * 6), .3, .7, (.035, .012, .005), (.19, .065, .018)))
    if coulures:                                       # traînées verticales
        mp = n.new('ShaderNodeMapping'); L(tc, mp.inputs[0]); mp.inputs['Scale'].default_value = (9, 9, .55)
        col = mel(fois(rampe(nz(1, 7, .3, .65, mp.outputs[0]), .50, .68), coulures), col, ccrasse)
    col = mel(fois(rampe(nz(ech * .8, 10, 1.2, .72), .40, .66), crasse), col, ccrasse)
    rg = n.new('ShaderNodeMapRange'); L(nz(ech * 2.2), rg.inputs[0])
    for i, v in enumerate((.3, .7, *rug)): rg.inputs[i + 1].default_value = v
    L(col, b.inputs['Base Color']); L(rg.outputs[0], b.inputs['Roughness']); b.inputs['Metallic'].default_value = metal
    if vernis: b.inputs['Coat Weight'].default_value = vernis; b.inputs['Coat Roughness'].default_value = .15
    if emit: L(col, b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emit
    bp = n.new('ShaderNodeBump'); L(nz(ech * 5, 12, .3, .68), bp.inputs['Height']); bp.inputs['Strength'].default_value = relief; bp.inputs['Distance'].default_value = .02
    L(bp.outputs[0], b.inputs['Normal'])
    return m


MUR = matiere('mur', None, 2.2, (.40, .9), .6, crasse=.9, coulures=.9)
SOL = matiere('sol', None, 3, (.4, .8), .5, crasse=.55)
CARR = matiere('carreaux', None, 1.6, (.15, .6), .3, crasse=.7, coulures=.75, ccrasse=(.03, .018, .007))
FER = matiere('fer', [(.045, .040, .032), (.15, .13, .10)], 5, (.28, .7), .7, metal=.55, crasse=.55, rouille=.85)
TOLE = matiere('tole', [(.050, .062, .048), (.095, .11, .082), (.03, .032, .025)], 2.6, (.3, .7), .6, metal=.25, crasse=.6, rouille=.75, coulures=.5)
PORTE = matiere('porte', [(.040, .046, .038), (.075, .082, .064), (.030, .028, .022)], 2.4, (.28, .65), .7, metal=.35, crasse=.75, rouille=.62, coulures=.55)
BENNE = matiere('benne', [(.018, .045, .032), (.035, .075, .05), (.05, .04, .025)], 2, (.35, .75), .6, metal=.3, crasse=.65, rouille=.8, coulures=.6)
SAC = matiere('sac', [(.006, .006, .007), (.015, .015, .016)], 6, (.18, .4), .5, crasse=.2)
BOIS = matiere('bois', [(.055, .028, .013), (.12, .065, .03)], 4, (.35, .75), .8, crasse=.6)
NOIR = matiere('noir', [(.010, .009, .008), (.025, .022, .017)], 6, (.3, .7), .5, crasse=.5)
BETON = matiere('beton', [(.10, .10, .075), (.17, .165, .12), (.055, .058, .04)], 1.6, (.5, .95), .9, crasse=.8, coulures=.5)
TELE = matiere('tele', [(.055, .058, .040), (.12, .12, .080)], 3, (.30, .75), .5, crasse=.75, rouille=.5)
PAPIER = matiere('papier', [(.22, .20, .14), (.34, .31, .21)], 5, (.7, .95), .4, crasse=.75, ccrasse=(.05, .03, .015))
TOUCHE = matiere('touche', [(.20, .18, .13), (.32, .29, .20)], 9, (.3, .6), .3, crasse=.55)
VIDE = matiere('vide', [(.003, .003, .003), (.004, .004, .004)], 2, crasse=0, relief=0)


def lueur(nom, c, f):
    m = bpy.data.materials.new(nom); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = f
    return m


# ---------- formes
def maille(nom, v, f, m, g, doux=True):
    me = bpy.data.meshes.new(nom)
    me.from_pydata([tuple(map(float, x)) for x in v], [], [tuple(map(int, x)) for x in f])
    if doux: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(m); me.update()
    o = bpy.data.objects.new(nom, me); S.collection.objects.link(o)
    return ranger(o, g) if g else o


def paroi(nom, o, du, dv, L_, H_, fn, m, trous=(), pas=.012):
    """Mur en relief : fn(u, v) en mètres -> (hauteur, teinte). Exporté comme un plan percé des mêmes trous."""
    o, du, dv = (np.array(a, np.float32) for a in (o, du, dv)); no = np.cross(du, dv)
    nu, nv = int(L_ / pas) + 1, int(H_ / pas) + 1
    u, v = np.meshgrid(np.linspace(0, L_, nu, dtype=np.float32), np.linspace(0, H_, nv, dtype=np.float32))
    h, t = fn(u, v)
    p = (o + u[..., None] * du + v[..., None] * dv + h[..., None] * no).reshape(-1, 3)
    i = np.arange(nu * nv).reshape(nv, nu)
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1)
    uc, vc = (u[:-1, :-1] + u[1:, 1:]) / 2, (v[:-1, :-1] + v[1:, 1:]) / 2
    k = np.ones(uc.shape, bool)
    for a, b, c, d in trous: k &= ~((uc > a) & (uc < b) & (vc > c) & (vc < d))
    f = f[k]
    me = bpy.data.meshes.new(nom); me.vertices.add(len(p)); me.vertices.foreach_set('co', p.ravel())
    me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype(np.int32))
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    uv = np.stack([u / L_, v / H_], -1).reshape(-1, 2)[f.ravel()]
    me.uv_layers.new(name='cuisson').data.foreach_set('uv', uv.ravel())
    c = me.color_attributes.new('teinte', 'FLOAT_COLOR', 'POINT')
    c.data.foreach_set('color', np.concatenate([t.reshape(-1, 3), np.ones((len(p), 1), np.float32)], 1).astype(np.float32).ravel())
    me.materials.append(m); ob = bpy.data.objects.new(nom, me); S.collection.objects.link(ob); ranger(ob, nom)
    us = sorted({0, L_, *[x for t_ in trous for x in t_[:2] if 0 < x < L_]}); vs = sorted({0, H_, *[x for t_ in trous for x in t_[2:] if 0 < x < H_]})
    pv, pf, pu = [], [], []
    for a, b in zip(us, us[1:]):
        for c_, d in zip(vs, vs[1:]):
            um, vm = (a + b) / 2, (c_ + d) / 2
            if any(q[0] < um < q[1] and q[2] < vm < q[3] for q in trous): continue
            n0 = len(pv)
            for x, y in ((a, c_), (b, c_), (b, d), (a, d)): pv.append(o + x * du + y * dv); pu.append((x / L_, y / H_))
            pf.append((n0, n0 + 1, n0 + 2, n0 + 3))
    PLANS[nom] = (pv, pf, pu)
    return ob


def bloc(c, d, m, g, rot=(0, 0, 0), bis=.012):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=rot); o = bpy.context.object; o.scale = d
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = min(bis, min(d) * .45); b.segments = 2
    o.data.materials.append(m); return ranger(o, g)


def tube(a, b, r, m, g, n=20):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=(b - a).length, location=(a + b) / 2, rotation=(b - a).to_track_quat('Z', 'Y').to_euler(), vertices=n)
    o = bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth_by_angle(); return ranger(o, g)


def fil(pts, r, m, g, res=2):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = res; c.resolution_u = 5
    s = c.splines.new('NURBS'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    s.use_endpoint_u = True; s.order_u = min(4, len(pts)); o = bpy.data.objects.new('c', c); S.collection.objects.link(o); c.materials.append(m)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.convert(target='MESH')
    return ranger(bpy.context.object, g)


def boule(c, r, m, g, ech=(1, 1, 1), n=16):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=c, segments=n, ring_count=n // 2); o = bpy.context.object; o.scale = ech
    bpy.ops.object.shade_smooth(); o.data.materials.append(m); return ranger(o, g)


def panneau(c, l, h, img, g, rot=(math.pi / 2, 0, 0), emit=0):
    """Image collée sur une surface ; par défaut face à la ruelle (-y)."""
    M = Matrix.Translation(c) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[1], 4, 'Z')
    me = bpy.data.meshes.new('pan'); me.from_pydata([(-l / 2, -h / 2, 0), (l / 2, -h / 2, 0), (l / 2, h / 2, 0), (-l / 2, h / 2, 0)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name='img')
    for i, t in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]): uv.data[i].uv = t
    me.materials.append(matiere('pan', [(0, 0, 0)], 6, (.5, .9), .3, crasse=.25, img=OUT + img, emit=emit))
    o = bpy.data.objects.new('pan', me); o.matrix_world = M; S.collection.objects.link(o); return ranger(o, g)


def chaine(x, y, z0, n, g, crochet=True):
    for i in range(n):
        bpy.ops.mesh.primitive_torus_add(major_radius=.034, minor_radius=.009, major_segments=12, minor_segments=6, location=(x, y, z0 - i * .054), rotation=(math.pi / 2, 0, (i % 2) * math.pi / 2 + .3))
        o = bpy.context.object; o.scale = (.8, 1, 1); o.data.materials.append(FER); ranger(o, g)
    if crochet:
        z = z0 - n * .054
        fil([(x, y, z + .03), (x, y, z - .10), (x + .02, y, z - .22), (x + .11, y, z - .27), (x + .17, y, z - .18), (x + .16, y, z - .11)], .013, FER, g)


def forme(nom):
    d = np.load(OUT + f'm_{nom}.npz'); p, f = d['v'].copy(), d['f']
    if np.einsum('ij,ij->', p[f[:, 0]].astype(float), np.cross(p[f[:, 1]], p[f[:, 2]])) < 0: f = f[:, ::-1]   # faces vers l'extérieur, sinon la lumière calculée est noire
    return p, f


def sculpture(nom, m, g, M, reduit=1.0):
    p, f = forme(nom); o = maille(nom, p, f, m, g)
    if reduit < 1:
        k = o.modifiers.new('d', 'DECIMATE'); k.ratio = reduit
    o.matrix_world = M; return o


def sac(x, y, r, g, z=None, gr=0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1); o = bpy.context.object; me = o.data
    p = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', p); p = p.reshape(-1, 3); a = np.arctan2(p[:, 1], p[:, 0])
    h = 1 + .16 * bruit(p[:, 0] + gr, p[:, 1] + p[:, 2] * .7, .7, gr) + .035 * np.sin(a * 11 + 6 * bruit(p[:, 0], p[:, 2], .6, gr)) * np.clip(p[:, 2] + .3, 0, 1) - .10 * np.abs(bruit(p[:, 0] + p[:, 1], p[:, 2], 1.3, gr + 2))
    p = p * h[:, None]; cou = lisse(p[:, 2], .55, 1.0); p[:, :2] *= (1 - .82 * cou)[:, None]; p[:, 2] = np.maximum(p[:, 2] * .86 + cou * .18, -.62)
    me.vertices.foreach_set('co', (p * r).ravel()); me.update(); o.location = (x, y, z if z is not None else .62 * r); o.rotation_euler = (0, 0, gr * 1.7); bpy.ops.object.shade_smooth(); o.data.materials.append(SAC)
    k = o.modifiers.new('d', 'DECIMATE'); k.ratio = .3; ranger(o, g)


# ---------- reliefs peints
def briques(graine, base=((.105, .050, .034), (.066, .042, .032), (.085, .072, .054)), l=.225, h=.075, trous=.012):
    def fn(u, v):
        uu = u + .012 * bruit(u, v, 1.1, graine, 3); vv = v + .014 * bruit(u, v, .8, graine + 1, 3)
        j = np.floor(vv / h); x = uu / l + .5 * (j % 2); i = np.floor(x)
        dx = np.minimum(x - i, 1 - x + i) * l; dy = np.minimum(vv / h - j, 1 - vv / h + j) * h
        r = hasard(i, j, graine); r2 = hasard(i, j, graine + 3)
        eb = .004 + .010 * np.clip(bruit(u, v, 7, graine + 2) + .15, 0, 1)
        corps = lisse(np.minimum(dx, dy) + .004 * bruit(u, v, 22, graine, 3), eb * .4, eb + .006)
        corps = corps * (r2 > trous)
        ht = corps * (.014 + .008 * r) + .006 * bruit(u, v, 9, graine + 4) - .02 * (r2 <= trous)
        c = np.array(base, np.float32); t = c[0] * (1 - r[..., None]) + c[1] * r[..., None]; t = np.where((r2 > .78)[..., None], c[2], t) * (.6 + .8 * hasard(i, j, 9))[..., None]
        mo = np.array([.10, .092, .072], np.float32) * (.7 + .8 * bruit(u, v, 5, 3))[..., None]
        t = t * corps[..., None] + mo * (1 - corps[..., None])
        enduit = lisse(bruit(u, v, .55, graine + 6, 6) + .10 * lisse(v, 2.8, 4.5), .16, .19)       # plaques d'enduit
        ht = ht * (1 - enduit) + enduit * (.030 + .006 * bruit(u, v, 4, graine + 7) - .02 * np.exp(-(bruit(u, v, 1.3, graine + 8) / .012)**2))
        t = t * (1 - enduit[..., None]) + np.array([.115, .108, .080], np.float32) * enduit[..., None]
        bas = lisse(.9 - v + .7 * bruit(u, v, 1.2, 12), 0, .9)[..., None]                         # humidité au pied du mur
        return ht.astype(np.float32), (t * (1 - .62 * bas) + np.array([.012, .020, .008]) * .5 * bas).astype(np.float32)
    return fn


def beton(graine, carreaux=0):
    def fn(u, v):
        n = bruit(u, v, 1.1, graine); creux = lisse(n, .12, .19); fis = np.exp(-(bruit(u, v, .8, graine + 4) / .010)**2)
        ht = -.030 * creux - .018 * fis + .014 * bruit(u, v, 2.5, graine + 2)
        t = np.array([.150, .150, .105], np.float32) * (1 + .9 * bruit(u, v, 3, graine + 5))[..., None]
        t = t * (1 - creux[..., None] * .5) * (1 - .6 * fis[..., None])
        if carreaux:
            q = .15; i, j = np.floor(u / q), np.floor(v / q); a, b = u / q - i, v / q - j; d = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b)) * q
            r = hasard(i, j, graine); la = (v < carreaux) & (r + .8 * bruit(i * q, j * q, .8, graine + 9, 3) > .10); k = lisse(d, .002, .006) * la
            incl = (a - .5) * (hasard(i, j, 2) - .5) * .006 + (b - .5) * (hasard(i, j, 5) - .5) * .006
            ht = np.where(la, .010 + k * .008 + incl - .004 * np.exp(-(bruit(u, v, 3.3, 77) / .006)**2) * (r > .7), ht)
            c = np.array([.33, .33, .235], np.float32) * (.65 + .5 * hasard(i, j, 8))[..., None]; c = np.where((r > .93)[..., None], np.array([.13, .05, .035]), c)
            c = c * k[..., None] + np.array([.03, .024, .014]) * (1 - k[..., None]); t = np.where(la[..., None], c, t)
        bas = lisse(.55 - v + .6 * bruit(u, v, 1.4, 12), 0, .7)[..., None]
        return ht.astype(np.float32), (t * (1 - .7 * bas)).astype(np.float32)
    return fn


# ---------- lumières : « vive » = ampoules qui peuvent clignoter, « fond » = le reste
LUM = {'vive': [], 'fond': []}         # et « neon » dans la ruelle


def lumiere(q, genre, loc, e, c, t, vers=None, **k):
    l = bpy.data.lights.new('l', genre); l.energy = e; l.color = c; o = bpy.data.objects.new('l', l); o.location = loc; S.collection.objects.link(o)
    if genre == 'AREA': l.size = t
    else: l.shadow_soft_size = t
    for a, b in k.items(): setattr(l, a, b)
    if vers: o.rotation_euler = (Vector(vers) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    LUM.setdefault(q, []).append(o)


wd = bpy.data.worlds.new('w'); S.world = wd; wd.use_nodes = True; fd = wd.node_tree.nodes['Background']; fd.inputs[0].default_value = (.03, .045, .042, 1); fd.inputs[1].default_value = 0
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.data.angle = math.radians(74); cam.data.clip_start = .02


def viser(p, c):
    cam.location = p; cam.rotation_euler = (Vector(c) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()


S.render.engine = 'CYCLES'; C = S.cycles; C.device = 'CPU'; C.use_adaptive_sampling = True; C.adaptive_threshold = .03; C.use_denoising = True
C.max_bounces = 5; C.diffuse_bounces = 3; C.glossy_bounces = 2; C.caustics_reflective = C.caustics_refractive = False; C.sample_clamp_indirect = 3; S.render.use_persistent_data = True
S.view_settings.view_transform = 'Standard'
