# 1) python cuire.py lieu geo          prépare le décor « lieu » (out/lieu.blend) et exporte ses formes
# 2) python cuire.py lieu rueG porte…  calcule la lumière de chaque groupe et l'enregistre en images (« tout » : tous les groupes)
#    PARTS=1 : ne refait que les petites images qui disent quelle lampe éclaire quoi
import sys, os, time, json, base64
D = os.path.dirname(os.path.abspath(__file__)) + '/'
sys.path.insert(0, D)
import bpy, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
OUT = D + 'out/'; SC = sys.argv[1]; PUB = D + '../public/' + SC + '/'; os.makedirs(PUB, exist_ok=True)
if sys.argv[2] == 'geo':
    import importlib
    m = importlib.import_module(SC); globals().update(vars(m))
    bpy.context.view_layer.update()
    exporte = []
    for g, obs in GROUPES.items():
        bpy.ops.object.select_all(action='DESELECT')
        if g in PLANS:
            obs[0].name = 'cuit_' + g
            pv, pf, pu = PLANS[g]; me = bpy.data.meshes.new(g); me.from_pydata([tuple(map(float, p)) for p in pv], [], pf); uv = me.uv_layers.new(name='cuisson')
            uv.data.foreach_set('uv', np.array([pu[i] for f in pf for i in f], np.float32).ravel()); o = bpy.data.objects.new(g, me); S.collection.objects.link(o); o.hide_render = True
            exporte.append(o); continue
        for o in obs: o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        bpy.ops.object.convert(target='MESH'); bpy.ops.object.make_single_user(object=True, obdata=True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if len(obs) > 1: bpy.ops.object.join()
        o = bpy.context.object; o.name = g; me = o.data
        if g not in TAILLES: exporte.append(o); print(g, 'sans lumière', len(me.vertices)); continue
        me.uv_layers.active = me.uv_layers.new(name='cuisson')
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0012 if g in ('rue', 'cave') else .003); bpy.ops.object.mode_set(mode='OBJECT')
        exporte.append(o)
        q = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['cuisson'].data.foreach_get('uv', q); q = q.reshape(-1, 2)
        au = sum(abs(sum(q[a][0] * q[b][1] - q[b][0] * q[a][1] for a, b in zip(p.loop_indices, [*p.loop_indices[1:], p.loop_indices[0]]))) / 2 for p in me.polygons); am = sum(p.area for p in me.polygons)
        print(g, len(me.vertices), 'sommets, remplissage %.2f, %d px/m' % (au, (au / am)**.5 * TAILLES.get(g, (0,))[0]), flush=True)
    S['vues'] = json.dumps(VUES); S['tailles'] = json.dumps(TAILLES); S['vue'] = json.dumps(VUE); S['mobiles'] = json.dumps(globals().get('MOBILES', [])); S['neons'] = json.dumps(globals().get('NEONS', [])); S['lum'] = json.dumps({k: [o.name for o in v] for k, v in LUM.items()})
    bpy.ops.file.make_paths_absolute(); bpy.ops.wm.save_as_mainfile(filepath=OUT + SC + '.blend')
    bpy.ops.object.select_all(action='DESELECT')
    for o in exporte:
        o.hide_render = False; o.select_set(True)
        for u in [u for u in o.data.uv_layers if u.name != 'cuisson']: o.data.uv_layers.remove(u)
        for a in list(o.data.color_attributes): o.data.color_attributes.remove(a)
    bpy.ops.export_scene.gltf(filepath=OUT + SC + '.glb', use_selection=True, export_materials='NONE', export_normals=False, export_animations=False, export_yup=True)
    b = open(OUT + SC + '.glb', 'rb').read(); json.dump({'glb': base64.b64encode(b).decode()}, open(PUB + 'formes.json', 'w'))   # en texte : certains hébergeurs refusent les .glb
    json.dump(PLAN, open(PUB + SC + '.json', 'w'))
    if 'apres_export' in globals(): apres_export(PUB)
    sys.exit()

bpy.ops.wm.open_mainfile(filepath=OUT + SC + '.blend'); S = bpy.context.scene; C = S.cycles
from mathutils import Vector
VUES, LUM, TAILLES, VUE, MOBILES = (json.loads(S[k]) for k in ('vues', 'lum', 'tailles', 'vue', 'mobiles')); S.render.use_persistent_data = True; NEONS = json.loads(S.get('neons', '[]'))


def cuire(g, w, h, spp, etat):
    for k, noms in LUM.items():
        for n in noms: bpy.data.objects[n].hide_render = etat not in ('tout', k)
    o = bpy.data.objects.get('cuit_' + g) or bpy.data.objects[g]; o.data.uv_layers.active = o.data.uv_layers['cuisson']
    for m in MOBILES: bpy.data.objects[m].hide_render = m != g      # ce qui bouge ne laisse pas d'ombre dans le décor
    im = bpy.data.images.new('c', w, h, float_buffer=True, alpha=False)
    for sl in o.material_slots:
        nt = sl.material.node_tree; n = nt.nodes.get('cible') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'cible'; n.image = im; nt.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    p, c = VUES[VUE[g]]; cam = S.camera; cam.location = p; cam.rotation_euler = (Vector(c) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    C.samples = spp; b = S.render.bake; b.view_from = 'ACTIVE_CAMERA'; b.margin = 6; b.use_clear = True
    bpy.ops.object.bake(type='COMBINED', uv_layer='cuisson')
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1, :, :3]


def coder(a): return np.clip(a, 0, 1)**(1 / 3.2)      # garde du détail dans le noir ; décodé dans la page


SPP = int(os.environ.get('SPP', 20)); QS = os.environ.get('ECH')
for g in (list(TAILLES) if sys.argv[2] == 'tout' else sys.argv[2:]):
    t = time.time(); w, h = TAILLES[g]
    if QS: w, h = int(w * float(QS)), int(h * float(QS))
    if not os.environ.get('PARTS'):
        np.save(OUT + f'c_{SC}_{g}.npy', cuire(g, w, h, SPP, 'tout').astype(np.float16)); a = coder(np.load(OUT + f'c_{SC}_{g}.npy').astype(np.float32)); Image.fromarray((a * 255 + .5).astype('uint8')).save(PUB + g + '.webp', quality=82, method=5)
    t1 = time.time(); q = max(1, min(w, h) // 256); l = {e: gaussian_filter(cuire(g, w // q, h // q, 24, e), (.6, .6, 0)) for e in LUM}; somme = sum(l.values()) + 1e-5
    for e, suf in (('vive', '_v'), *([('neon', '_n')] if g in NEONS else [])): Image.fromarray((np.clip(l[e] / somme, 0, 1) * 255).astype('uint8')).save(PUB + g + suf + '.webp', quality=80)
    print('CUIT', g, round(t1 - t), round(time.time() - t1), os.path.getsize(PUB + g + '.webp') // 1024, 'Ko', flush=True)
