# La vieille télé qui explique les règles avant chaque jeu : python poste.py  ->  public/poste/{large,haut}.webp
# La même que sur la table de la cave, vue de face. Le texte est posé dessus par la page (voir src/regles-ecran.ts).
from base import *
from bpy_extras.object_utils import world_to_camera_view as cadre
from PIL import Image
import json, sys
PUB = D + '../public/poste/'; os.makedirs(PUB, exist_ok=True)
CX, CY, CZ = -.09, 1.55, 1.33                       # milieu de l'écran dans le repère de la sculpture
essai = len(sys.argv) > 1 and sys.argv[1] == 'essai'
sculpture('tv', TELE, 'tv', Matrix(), 1)
tv = bpy.data.objects['tv']
bloc((CX, CY + .02, CZ), (.98, .01, .80), VIDE, 'tv'); fondn = bloc((CX, CY + 1.6, CZ), (9, .1, 9), BETON, 'mur')
lumiere('vive', 'POINT', (CX - .5, CY - 1.3, CZ + 1.7), 110, (1, .80, .46), .12); lumiere('fond', 'AREA', (CX + 2.2, CY - .4, CZ + .2), 26, (.45, .70, .50), .8, (CX, CY, CZ)); lumiere('fond', 'AREA', (CX, CY - .55, CZ), 2.4, (.40, .85, .35), .7, (CX, CY + 1, CZ))
C.samples = 24 if essai else 64; cam.data.clip_end = 60
infos = {}
for nom, (w, h), ez, dist in (('large', (1600, 1200), 1, 0), ('haut', (1000, 1720), 1.75, 0)):
    for o in GROUPES['tv']: o.matrix_world = Matrix.Translation((0, 0, CZ * (1 - ez))) @ Matrix.Diagonal((1, 1, ez, 1)) @ (Matrix() if o is tv else Matrix.Translation(o.location) @ o.matrix_world.to_3x3().to_4x4() if ez == 1 else o.matrix_world)
    S.render.resolution_x, S.render.resolution_y = (w // 3, h // 3) if essai else (w, h); cam.data.sensor_fit = 'HORIZONTAL'; cam.data.angle = math.radians(24)
    d, dx = {'large': (3.75, .17), 'haut': (2.72, .03)}[nom]; viser((CX + dx, CY - d, CZ), (CX + dx, CY, CZ)); bpy.context.view_layer.update()
    a = [cadre(S, cam, Vector((CX + sx * .455, CY - .02, CZ + sz * .365 * ez))) for sx, sz in ((-1, 1), (1, -1))]
    infos[nom] = [round(a[0].x, 4), round(1 - a[0].y, 4), round(a[1].x, 4), round(1 - a[1].y, 4)]
    S.render.filepath = OUT + f'poste_{nom}.png'; bpy.ops.render.render(write_still=True)
    if not essai: Image.open(OUT + f'poste_{nom}.png').convert('RGB').save(PUB + nom + '.webp', quality=86, method=5)
print(json.dumps(infos)); json.dump(infos, open(PUB + 'poste.json', 'w'))
