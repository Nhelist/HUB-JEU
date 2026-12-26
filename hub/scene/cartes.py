# Les cartes des Cafards et du Menteur, dessinées à l'encre sur du papier sale. Planches de 4 × 2 cartes de 256 × 368.
import math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from etiquettes import D, P, fbm
L, H, Z = 256, 368, 3
ENCRE, ROUGE = (20, 12, 8), (104, 14, 8)


class Plume:
    """Dessine dans un repère centré, y vers le bas ; `m` double chaque trait en miroir."""
    def __init__(s, im, cx, cy, e=1.): s.d = ImageDraw.Draw(im); s.o = (cx, cy); s.e = e
    def pt(s, x, y): return ((s.o[0] + x * s.e) * Z, (s.o[1] + y * s.e) * Z)
    def trait(s, pts, a, b=None, c=ENCRE, m=True):
        """Un trait qui s'amincit de `a` à `b`, courbe par ses points."""
        b = a if b is None else b; p = np.array(pts, float); n = len(p); t = np.linspace(0, n - 1, 60)
        def cr(k):
            i = int(min(k, n - 2)); u = k - i; q = [p[max(0, min(n - 1, j))] for j in (i - 1, i, i + 1, i + 2)]
            return .5 * (2 * q[1] + (q[2] - q[0]) * u + (2 * q[0] - 5 * q[1] + 4 * q[2] - q[3]) * u**2 + (3 * q[1] - q[0] - 3 * q[2] + q[3]) * u**3)
        for s_ in ((1, -1) if m else (1,)):
            for k in t:
                x, y = cr(k); r = (a + (b - a) * k / (n - 1)) * s.e * Z / 2; u, w = s.pt(x * s_, y); s.d.ellipse([u - r, w - r, u + r, w + r], fill=c)
    def ove(s, x, y, a, b, c=ENCRE, m=False, tour=0):
        for s_ in ((1, -1) if m else (1,)): s.d.polygon([s.pt(s_ * (x + a * math.cos(t) * math.cos(tour) - b * math.sin(t) * math.sin(tour)), y + a * math.cos(t) * math.sin(tour) + b * math.sin(t) * math.cos(tour)) for t in np.linspace(0, 6.283, 60)], fill=c)
    def forme(s, pts, c=ENCRE, m=False):
        for s_ in ((1, -1) if m else (1,)): s.d.polygon([s.pt(s_ * x, y) for x, y in pts], fill=c)


def cafard(p, c):
    for q in ([(18, -38), (44, -52), (52, -78), (66, -88)], [(22, -8), (58, -14), (74, 12), (88, 18)], [(20, 18), (54, 34), (66, 74), (84, 96)]): p.trait(q, 9, 3)
    for y in (-60,): p.trait([(8, y - 14), (26, -106), (62, -118), (74, -96)], 3.5, 1.5)
    p.ove(0, 18, 34, 74); p.ove(0, -44, 30, 24); p.ove(0, -70, 16, 13)
    p.trait([(0, -22), (0, 88)], 2.5, 2, c, False); p.trait([(4, -24), (20, 10), (18, 66)], 1.6, 1, c); p.trait([(9, -44), (20, -38)], 5, 2, c); p.ove(8, -74, 2.6, 2.6, c, True)
    for y in range(8, 84, 13): p.trait([(6, y), (24, y + 5)], 1.4, .7, c)
def rat(p, c):
    p.trait([(0, 74), (30, 104), (74, 86), (66, 44), (92, 26)], 9, 2, m=False)
    for q in ([(24, -22), (46, -30), (50, -50)], [(30, 52), (56, 56), (58, 84)]):
        p.trait(q, 13, 7); x, y = q[-1]
        for a in (-7, 0, 7): p.trait([(x, y), (x + a, y + (-13 if y < 0 else 13))], 3, 1)
    p.ove(0, 28, 41, 54); p.ove(0, -28, 29, 40); p.forme([(-24, -58), (24, -58), (7, -112), (-7, -112)]); p.ove(0, -62, 25, 24); p.ove(27, -72, 15, 16, ENCRE, True); p.ove(27, -72, 8, 9, c, True); p.ove(11, -84, 3.6, 4.6, ROUGE, True); p.ove(0, -112, 7, 5, c)
    for a in (-8, 0, 8): p.trait([(6, -100), (30, -102 + a), (50, -96 + 2 * a)], 1.6, .8)
    for k in range(26): r = np.random.default_rng(k); x, y = r.uniform(-28, 28), r.uniform(-30, 66); p.trait([(x, y), (x * 1.08, y + 10)], 1.5, .6, c, False)
def mouche(p, c):
    for q in ([(14, -30), (48, -44), (54, -80), (70, -92)], [(18, -14), (62, -10), (86, 14)], [(14, 0), (44, 30), (48, 74), (66, 94)]): p.trait(q, 7, 2.5)
    gris = (92, 78, 52); p.ove(40, 34, 20, 62, gris, True, -.42)
    for a, b in (((16, -14), (58, 84)), ((18, -10), (40, 78)), ((20, -14), (70, 56))): p.trait([a, ((a[0] + b[0]) / 2 + 5, (a[1] + b[1]) / 2 - 5), b], 2, 1)
    p.ove(0, 32, 22, 42); p.ove(0, -22, 26, 26); p.ove(0, -60, 20, 15); p.ove(19, -64, 15, 19, ROUGE, True)
    for y in range(6, 70, 12): p.trait([(-16, y), (0, y + 4), (16, y)], 2, 2, c, False)
    for x in (4, 13): p.trait([(x, -38), (x, -8)], 2, 1, c)
    for x in range(12, 28, 5):
        for y in range(-76, -52, 6): p.ove(x, y, 1.2, 1.2, (170, 60, 40), True)
def araignee(p, c):
    for q in ([(12, -28), (40, -78), (56, -84), (62, -122)], [(16, -22), (62, -52), (84, -44), (104, -74)], [(16, -12), (64, 4), (84, 30), (106, 40)], [(12, -4), (42, 46), (54, 82), (52, 120)]): p.trait(q, 9, 2.5)
    p.ove(0, 44, 36, 46); p.ove(0, -18, 22, 24); p.trait([(6, -40), (12, -56), (5, -64)], 7, 2)
    for x, y in ((4, -34), (11, -31), (4, -27), (13, -24)): p.ove(x, y, 2.2, 2.2, ROUGE, True)
    p.forme([(0, 8), (12, 30), (0, 42)], ROUGE, True); p.forme([(0, 44), (10, 64), (0, 74)], ROUGE, True)
def scorpion(p, c):
    for y, k in ((-22, -.5), (-4, 0), (14, .4), (30, .9)): p.trait([(16, y), (46, y - 8 + 22 * k), (62, y + 26 + 18 * k), (70, y + 40 + 20 * k)], 7, 2)
    p.trait([(14, -34), (44, -48), (50, -80), (40, -92)], 11, 10); p.ove(38, -100, 14, 19, ENCRE, True, .3); p.trait([(44, -108), (46, -126), (30, -132)], 9, 2); p.trait([(30, -106), (24, -120), (28, -130)], 7, 2)
    for i in range(6): p.ove(0, -30 + i * 14, 25 - i * 1.8, 11)
    q = [(0, 46), (4, 68), (18, 88), (42, 96), (64, 82), (68, 58)]
    for i, (x, y) in enumerate(q): p.ove(x, y, 13 - i * .9, 13 - i * .9)
    p.trait([(68, 50), (62, 32), (46, 26)], 12, 1.5, ROUGE, False)
    for i in range(6): p.trait([(-18 + i, -23 + i * 14), (18 - i, -23 + i * 14)], 2, 2, c, False)
    p.ove(5, -36, 2.6, 2.6, c, True)
def chauve(p, c):
    p.forme([(8, -34), (44, -76), (62, -60), (106, -52), (112, 24), (92, 8), (78, 42), (58, 16), (40, 56), (22, 26), (8, 36)], ENCRE, True)
    for b in ((106, 10), (76, 34), (40, 46)): p.trait([(50, -66), ((50 + b[0]) / 2 + 4, (b[1] - 66) / 2 - 6), b], 2.4, 1, c)
    p.trait([(10, -30), (48, -68)], 3, 2, c); p.ove(0, 4, 22, 44); p.ove(0, -44, 21, 20); p.forme([(5, -54), (28, -92), (24, -46)], ENCRE, True); p.forme([(13, -60), (24, -80), (22, -54)], ROUGE, True)
    p.ove(8, -48, 4, 5, ROUGE, True); p.forme([(3, -34), (9, -34), (6, -22)], c, True); p.trait([(8, 42), (11, 60)], 4, 2)
    for y in range(-14, 34, 8): p.trait([(3, y), (13, y + 5)], 1.4, .7, c)


def tete(p, c, y=0, e=1.):
    """Un crâne."""
    p.ove(0, -18 * e + y, 46 * e, 44 * e, c); p.forme([(-30 * e, 10 * e + y), (30 * e, 10 * e + y), (24 * e, 50 * e + y), (-24 * e, 50 * e + y)], c)
    p.ove(18 * e, -8 * e + y, 13 * e, 14 * e, ENCRE, True, .2); p.forme([(0, 4 * e + y), (8 * e, 20 * e + y), (0, 17 * e + y)], ENCRE, True)
    for x in range(-3, 4): p.trait([(x * 7 * e, 30 * e + y), (x * 7 * e, 48 * e + y)], 2.4 * e, 2 * e, ENCRE, False)
def roi(p, c):
    p.ove(0, 14, 62, 74); tete(p, c, 22)
    p.forme([(-56, -26), (-66, -84), (-34, -56), (0, -104), (34, -56), (66, -84), (56, -26)], ROUGE); p.trait([(-54, -32), (54, -32)], 5, 5, ENCRE, False)
    for x, y in ((-66, -88), (0, -108), (66, -88)): p.ove(x, y, 7, 7, ENCRE)
def dame(p, c):
    p.forme([(-14, -96), (14, -96), (58, -50), (76, 92), (-76, 92), (-58, -50)]); p.ove(0, -40, 58, 62); tete(p, c, -8, .82)
    for x in (-3, -2, -1, 1, 2, 3): p.trait([(x * 13, -84 + abs(x) * 6), (x * 15, 20), (x * 20, 88)], 2, 1.2, ENCRE, False)       # le voile
    p.trait([(15, 6), (16, 30)], 5, 3, ROUGE); p.ove(16, 36, 4, 6, ROUGE, True)
    p.ove(0, 66, 14, 13, ROUGE); p.trait([(0, 78), (0, 100)], 4, 2, ROUGE, False)
def as_(p, c):
    p.ove(0, 8, 26, 70); p.forme([(-26, 2), (26, 2), (26, 88), (-26, 88)]); p.forme([(-31, 80), (31, 80), (31, 94), (-31, 94)]); p.ove(0, -14, 26, 58, ROUGE); p.forme([(-26, -14), (26, -14), (26, 18), (-26, 18)], ROUGE); p.trait([(-25, 20), (25, 20)], 3, 3, c, False); p.trait([(-14, 30), (-14, 74)], 5, 4, c, False); p.trait([(-12, -44), (-15, 2)], 5, 4, (170, 60, 40), False)
def joker(p, c):
    p.trait([(-30, -52), (-58, -108)], 5, 3, m=False); p.trait([(24, -52), (44, -104)], 5, 3, m=False); p.forme([(-74, -56), (74, -56), (78, 56), (-78, 56)]); p.forme([(-62, -45), (62, -45), (64, 44), (-64, 44)], (38, 42, 24))
    p.forme([(-48 + 0, 0), (0, -32), (48, 0), (0, 32)], c); p.ove(0, 0, 44, 25, c); p.ove(0, 0, 23, 23, (76, 84, 36)); p.ove(0, 0, 10, 10, ENCRE)
    for a in (-.9, -.4, .3, .8): p.trait([(44 * math.cos(a), 22 * math.sin(a)), (26 * math.cos(a), 14 * math.sin(a))], 2.4, 1, ROUGE)
    p.forme([(-22, 56), (22, 56), (40, 94), (-40, 94)]); p.forme([(0, 62), (10, 72), (0, 104), (-10, 72)], ROUGE)


def salir(im, n, mal=.70):
    r = fbm(H, 200 + n)[:H, :L, None]; a = np.asarray(im.filter(ImageFilter.GaussianBlur(.7)), np.float32) / 255
    use = np.clip((fbm(H, 500 + n, 7)[:H, :L, None] - .60) * 9, 0, .45); a = a * (1 - use) + np.array([.60, .54, .39]) * use          # l'encre s'est écaillée
    a = a * (.40 + .85 * r); s = np.clip((fbm(H, 300 + n)[:H, :L, None] - mal) * 9, 0, .8); a = a * (1 - s) + np.array([.20, .02, .01]) * s
    y, x = np.mgrid[0:H, 0:L]; b = np.minimum(np.minimum(x, L - 1 - x), np.minimum(y, H - 1 - y))[..., None]; return Image.fromarray((np.clip(a * np.clip(.30 + b / 16 + r * .3, 0, 1), 0, 1) * 255).astype('uint8'))


def planche(dossier, faces, dos, graine):
    """Les faces dans l'ordre, puis le dos. Chaque face : (dessin, lettre ou None, agrandissement)."""
    o = Image.new('RGB', (L * 4, H * 2)); papier = (184, 168, 122); ft = ImageFont.truetype(P + 'saira-stencil-one.ttf', 46 * Z)
    for n, (dessin, lettre, e) in enumerate(faces):
        im = Image.new('RGB', (L * Z, H * Z), papier); p = Plume(im, L / 2, H / 2, e); dessin(p, papier)
        if lettre:
            t = Image.new('L', (64 * Z, 64 * Z)); ImageDraw.Draw(t).text((32 * Z, 32 * Z), lettre, font=ft, fill=255, anchor='mm'); c = Image.new('RGB', t.size, ROUGE); im.paste(c, (0, 4 * Z), t); im.paste(c, ((L - 64) * Z, (H - 68) * Z), t.rotate(180))
        o.paste(salir(im.resize((L, H), Image.LANCZOS), graine + n, .74), (n % 4 * L, n // 4 * H))
    im = Image.new('RGB', (L * Z, H * Z), (40, 40, 26) if dos is cafard else (46, 10, 8)); p = Plume(im, L / 2, H / 2); d = ImageDraw.Draw(im); f = (22, 22, 14) if dos is cafard else (24, 5, 4)
    if dos is cafard:                                       # un papier peint d'insectes
        for i in range(4):
            for j in range(6): cafard(Plume(im, 32 + i * 64 + 32 * (j % 2), 24 + j * 64, .27), (40, 40, 26))
    else:
        for k in range(-H, L + H, 24): d.line([k * Z, 0, (k + H) * Z, H * Z], fill=f, width=5 * Z); d.line([k * Z, H * Z, (k + H) * Z, 0], fill=f, width=5 * Z)
        p.ove(0, 0, 66, 66, (24, 5, 4)); [p.ove(40 * math.cos(a), 40 * math.sin(a), 15, 15, (128, 104, 66)) for a in np.arange(6) * math.pi / 3 + .52]; p.ove(0, 0, 12, 12, (128, 104, 66)); p.ove(40 * math.cos(.52), 40 * math.sin(.52), 9, 9, (120, 16, 9))      # un barillet, une seule balle
    n = len(faces); o.paste(salir(im.resize((L, H), Image.LANCZOS), graine + 20, .76), (n % 4 * L, n // 4 * H)); os.makedirs(os.path.dirname(dossier), exist_ok=True); o.save(dossier, quality=88)


if __name__ == '__main__':
    planche(D + '../public/cafards/cartes.webp', [(cafard, None, 1.18), (rat, None, 1.16), (mouche, None, 1.18), (araignee, None, 1.08), (scorpion, None, 1.08), (chauve, None, 1.02)], cafard, 400)
    planche(D + '../public/menteur/cartes.webp', [(roi, 'R', 1.0), (dame, 'D', 1.0), (as_, 'A', 1.0), (joker, 'J', .98)], None, 460)
