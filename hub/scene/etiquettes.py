# Écritures peintes : enseigne, plaques, touches, affiches.
import numpy as np, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import zoom
D = os.path.dirname(os.path.abspath(__file__)) + '/'
P = D + '../../maquettes/arriere-salle/scene/polices/'
os.makedirs(D + 'out', exist_ok=True)


def fbm(n, graine, o=6):
    r = np.random.default_rng(graine); s = 0
    for i in range(o):
        k = 5 * 2**i + 3; s = s + .55**i * (zoom(r.random((k, k)).astype(np.float32), n / (k - 3) + .02, order=1)[:n, :n] - .5)
    return (s - s.min()) / (s.max() - s.min())


def ecrit(nom, txt, l, h, taille, police='rock-salt', fond=(190, 172, 118), encre=(18, 12, 7), graine=1, usure=.25):
    im = Image.new('RGB', (l, h), fond); d = ImageDraw.Draw(im); f = ImageFont.truetype(P + police + '.ttf', taille)
    d.multiline_text((l / 2, h / 2), txt, font=f, fill=encre, anchor='mm', align='center', stroke_width=max(1, taille // 34) if police == 'rock-salt' else 0, stroke_fill=encre)
    n = max(l, h); g = fbm(n, graine)[:h, :l, None]; e = fbm(n, graine + 9)[:h, :l, None]
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(.7)), np.float32) / 255
    a = a * (1 - np.clip((e - .62) * 7, 0, 1) * usure) * (.45 + g * .75)
    y, x = np.mgrid[0:h, 0:l]; b = np.minimum(np.minimum(x, l - x), np.minimum(y, h - y))[..., None] / (.12 * min(l, h))
    a *= np.clip(.35 + b + g * .3, 0, 1)
    Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(D + 'out/' + nom + '.png')


ecrit('enseigne', 'HUB JEU', 1024, 320, 215, 'saira-stencil-one', (18, 3, 2), (255, 46, 20), 3, .55)
ecrit('sonner', 'FRAPPER', 512, 128, 66, graine=5)
ecrit('code', 'code', 384, 128, 72, graine=6)
ecrit('reglages', 'réglages', 512, 128, 74, graine=7)
for i, t in enumerate(('son', 'filtre', 'secousses')): ecrit(f'lev{i}', t, 384, 112, (62, 62, 46)[i], graine=20 + i)
for i, t in enumerate('123456789<0>'): ecrit(f'k{i}', {'<': '←', '>': 'OK'}.get(t, t) if t != '<' else 'C', 128, 128, 78 if t != '>' else 62, 'saira-stencil-one', (150, 138, 100), (20, 14, 9), 40 + i, .4)


def logo(nom, txt, couleur, dessin, graine):
    """Enseigne lumineuse d'un jeu : un dessin et son nom, découpés dans la tôle."""
    l, h = 1128, 408; m = Image.new('L', (l, h), 0); d = ImageDraw.Draw(m); dessin(d)
    t = 230; f = ImageFont.truetype(P + 'saira-stencil-one.ttf', t); seul = '\n' not in txt
    while d.multiline_textbbox((0, 0), txt, font=f, spacing=6)[2] > 770 or (not seul and t > 178): t -= 2; f = ImageFont.truetype(P + 'saira-stencil-one.ttf', t)
    d.multiline_text((700, h / 2 - (0 if seul else 12)), txt, font=f, fill=255, anchor='mm', align='center', spacing=6); d.rounded_rectangle((14, 14, l - 15, h - 15), 26, outline=150, width=7)
    a = np.asarray(m.filter(ImageFilter.GaussianBlur(1.2)), np.float32)[..., None] / 255; halo = np.asarray(m.filter(ImageFilter.GaussianBlur(26)), np.float32)[..., None] / 255
    e = fbm(l, graine)[:h, :, None]; use = 1 - np.clip((e - .60) * 6, 0, 1) * .55; c = np.array(couleur, np.float32) / 255
    im = np.array([.016, .010, .008]) * (.6 + e) + c * halo * .16 + c * a * use * (.75 + .5 * e)
    Image.fromarray((np.clip(im, 0, 1) * 255).astype('uint8')).save(D + 'out/' + nom + '.png')


def goutte(d):
    d.ellipse((92, 172, 262, 342), fill=255); d.polygon([(177, 52), (98, 222), (256, 222)], fill=255); d.arc((122, 206, 232, 316), 80, 175, fill=0, width=13)


def main_coupee(d):
    d.rounded_rectangle((98, 200, 250, 348), 46, fill=255); d.line((112, 300, 58, 224), fill=255, width=36); d.ellipse((40, 206, 76, 242), fill=255)
    for x, y in ((118, 84), (200, 78), (236, 118)): d.rounded_rectangle((x - 16, y, x + 16, 240), 16, fill=255)
    d.rounded_rectangle((143, 176, 175, 240), 4, fill=255); d.line((138, 160, 180, 150), fill=255, width=6)      # le doigt qui manque


def cartouches(d):
    for x, y in ((74, 84), (190, 60)):
        d.rounded_rectangle((x, y, x + 88, y + 178), 12, fill=255); d.rectangle((x, y + 190, x + 88, y + 240), fill=255); d.rectangle((x - 7, y + 248, x + 95, y + 264), fill=255)
        for i in (22, 44, 66): d.line((x + i, y + 26, x + i, y + 156), fill=0, width=5)


def puits(d):
    for k in range(4): d.ellipse((153, 38 + k * 42, 185, 88 + k * 42), outline=255, width=9)
    d.arc((86, 176, 252, 330), 180, 360, fill=255, width=9); d.polygon([(78, 254), (260, 254), (236, 362), (102, 362)], fill=255); d.line((90, 290, 248, 290), fill=0, width=8)


logo('l_saignee', 'LA\nSAIGNÉE', (255, 26, 14), goutte, 61); logo('l_doigts', 'CINQ\nDOIGTS', (255, 92, 18), main_coupee, 62)
logo('l_chevrotine', 'CHEVROTINE', (255, 160, 30), cartouches, 63); logo('l_puits', 'LE\nPUITS', (120, 235, 90), puits, 64)
ecrit('affiche0', 'PERDU\n\nil souriait\nencore', 384, 512, 60, fond=(170, 158, 120), graine=71, usure=.6)
ecrit('affiche1', 'NE PAS\nFRAPPER\nTROIS FOIS', 512, 384, 62, fond=(150, 138, 104), encre=(110, 14, 8), graine=72, usure=.4)
ecrit('sortie', 'ON NE\nREMONTE PAS', 640, 320, 84, 'saira-stencil-one', (46, 44, 34), (150, 22, 12), 73, .7)
# duel
ecrit('paquet', 'GOUDRON\n20', 256, 384, 44, 'saira-stencil-one', (168, 150, 108), (110, 16, 10), 80, .5)
ecrit('canette', 'BIDON', 512, 256, 120, 'saira-stencil-one', (92, 74, 30), (206, 190, 140), 81, .5)
ecrit('flacon', 'périmé', 384, 192, 78, fond=(180, 168, 130), encre=(110, 16, 10), graine=82)
ecrit('inv', '+ / -', 256, 128, 74, 'saira-stencil-one', (150, 138, 100), (20, 14, 9), 83, .4)
# saignée : poids de la balance, bocaux, cartes
ecrit('poids17', '17', 192, 192, 104, 'saira-stencil-one', (40, 38, 32), (190, 172, 118), 90, .4)
ecrit('poids24', '24', 192, 192, 104, 'saira-stencil-one', (40, 38, 32), (190, 172, 118), 91, .4)
ecrit('bocal0', 'toi', 256, 128, 66, graine=92)
ecrit('bocal1', 'lui', 256, 128, 72, graine=93)


def cartes(dossier):
    """Onze faces et un dos sur une seule planche : 4 × 3 cartes de 256 × 368."""
    l, h = 256, 368; planche = Image.new('RGB', (l * 4, h * 3)); rs = ImageFont.truetype(P + 'rock-salt.ttf', 120); pt = ImageFont.truetype(P + 'saira-stencil-one.ttf', 46)
    for n in range(12):
        im = Image.new('RGB', (l, h), (176, 160, 116) if n else (52, 12, 8)); d = ImageDraw.Draw(im); r = np.random.default_rng(100 + n); g = fbm(h, 200 + n)[:h, :l, None]
        if n:
            encre = (96, 12, 7)
            d.text((l / 2, 118), str(n), font=rs, fill=(22, 13, 8), anchor='mm', stroke_width=4, stroke_fill=(22, 13, 8)); d.text((30, 34), str(n), font=pt, fill=encre, anchor='mm'); d.text((l - 30, h - 34), str(n), font=pt, fill=encre, anchor='mm')
            for k in range(n):                               # autant d'entailles que la valeur, barrées par cinq
                q, m = divmod(k, 5); x0 = l / 2 + (q - (n - 1) // 5 / 2) * 74; y0 = 258
                if m < 4: x = x0 + (m - 1.5) * 13; d.line([x + r.uniform(-3, 3), y0 - 34, x + r.uniform(-3, 3), y0 + 34], fill=encre, width=6)
                else: d.line([x0 - 32, y0 + 22, x0 + 32, y0 - 22], fill=encre, width=6)
        else:
            for k in range(-h, l + h, 26): d.line([k, 0, k + h, h], fill=(30, 6, 4), width=5); d.line([k, h, k + h, 0], fill=(30, 6, 4), width=5)
            d.ellipse([l / 2 - 62, h / 2 - 40, l / 2 + 62, h / 2 + 40], fill=(168, 150, 108)); d.ellipse([l / 2 - 30, h / 2 - 30, l / 2 + 30, h / 2 + 30], fill=(70, 78, 34)); d.ellipse([l / 2 - 12, h / 2 - 12, l / 2 + 12, h / 2 + 12], fill=(8, 6, 4))
        a = np.asarray(im.filter(ImageFilter.GaussianBlur(.8)), np.float32) / 255 * (.40 + .85 * g); s = np.clip((fbm(h, 300 + n)[:h, :l, None] - .70) * 9, 0, .8); a = a * (1 - s) + np.array([.20, .02, .01]) * s
        y, x = np.mgrid[0:h, 0:l]; b = np.minimum(np.minimum(x, l - 1 - x), np.minimum(y, h - 1 - y))[..., None]; a *= np.clip(.30 + b / 16 + g * .3, 0, 1)
        planche.paste(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')), (n % 4 * l, n // 4 * h))
    planche.save(dossier, quality=88)


os.makedirs(D + '../public/saignee', exist_ok=True)
cartes(D + '../public/saignee/cartes.webp')
# ronde de nuit
for i, t in enumerate(('RUE', 'ESCAL.', 'CAVE', 'DUEL', 'BLOC', 'FOUR')): ecrit(f'cam{i}', t, 256, 72, 50, 'saira-stencil-one', (150, 138, 100), (20, 14, 9), 90 + i, .4)
ecrit('consigne', 'NE LUI\nOUVRE PAS', 512, 384, 88, fond=(160, 148, 112), encre=(110, 14, 8), graine=98, usure=.4)
# standard
for i in range(20): ecrit(f'num{i + 1}', str(i + 1), 128, 98, 70, 'saira-stencil-one', (176, 160, 112), (24, 14, 8), 120 + i, .3)
ecrit('couper', 'COUPER', 256, 72, 52, 'saira-stencil-one', (150, 138, 100), (120, 16, 8), 145, .35)
# puits
