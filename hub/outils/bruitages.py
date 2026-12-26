"""Fabrique tous les bruitages du jeu : métal lourd, bois, chair, et l'écho d'un sous-sol trop grand. Tout est synthétisé, rien n'est emprunté.
Usage : python3 bruitages.py sortie.wav ../src/banque.json   (les sons se suivent dans un seul fichier ; le .json dit où est chacun)"""
import sys, json, wave, zlib
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, lfilter

F = 44100
rg = np.random.default_rng(666)
def tps(d): return np.arange(int(d * F)) / F
def bruit(d): return rg.standard_normal(int(d * F))
def passe(x, f, genre='low', ordre=2): return sosfilt(butter(ordre, np.clip(np.array(f, float) / (F / 2), 1e-4, .98), genre, output='sos'), x)
def bas(x, f, o=2): return passe(x, f, 'low', o)
def haut(x, f, o=2): return passe(x, f, 'high', o)
def bande(x, a, b, o=2): return passe(x, (a, b), 'band', o)
def norme(x, v=1.): return x * v / (np.abs(x).max() + 1e-9)
def env(d, a, c, forme=1.):
    """Attaque en a secondes, puis chute de constante c."""
    t = tps(d); return np.minimum(1, t / a) ** forme * np.exp(-np.maximum(0, t - a) / c)
def mix(*l):
    """Superpose des (son, instant, volume)."""
    x = np.zeros(max(int(q * F) + len(s) for s, q, _ in l))
    for s, q, g in l:
        i = int(q * F); m = min(len(s) // 5, int(.12 * F)); x[i:i + len(s)] += s * g
        x[i + len(s) - m:i + len(s)] -= s[len(s) - m:] * g * np.linspace(0, 1, m)      # rien ne s'arrête net : sinon, on entend un tic
    return x
def glisser(x, courbe):
    """Fait monter et descendre tout le son, comme une bande qu'on freine à la main."""
    n = len(x); v = np.interp(np.arange(n) / n, np.linspace(0, 1, len(courbe)), courbe); return np.interp(np.cumsum(v) * n / v.sum(), np.arange(n), x)
def ton(f, d, phase=0.):
    """Un son dont la fréquence peut varier : f est un nombre ou une courbe."""
    n = int(d * F); f = np.full(n, f) if np.isscalar(f) else np.interp(np.arange(n) / n, np.linspace(0, 1, len(f)), f)
    return np.sin(2 * np.pi * np.cumsum(f) / F + phase)
def errance(d, vite, seuil=1.):
    """Une courbe qui dérive au hasard, entre -1 et 1."""
    n = max(4, int(d * vite) + 3); return np.interp(tps(d) * vite, np.arange(n), np.clip(rg.standard_normal(n) * .6, -seuil, seuil))
def sature(x, k): return np.tanh(x * k) / np.tanh(k)


# ---------- la matière : ce qui résonne quand on tape dedans
def modes(d, liste, frappe=None):
    """Une pièce qui sonne : liste de (fréquence, durée, volume). `frappe` : ce qui l'excite."""
    t = tps(d); x = sum(g * np.sin(2 * np.pi * f * t + rg.uniform(0, 6.28)) * np.exp(-t / c) for f, c, g in liste) * np.minimum(1, t * 2500)
    return x if frappe is None else fftconvolve(frappe, x)[:len(x)]
def plaque(f0, n, duree, clair=1.):
    """Les modes d'une tôle : jamais justes entre eux, d'où le son sale."""
    r = np.sort(np.concatenate([[1.], 1 + rg.uniform(.25, 11, n - 1)])); return [(f0 * a, duree / a ** (.75 / clair) * rg.uniform(.6, 1.2), rg.uniform(.35, 1) / a ** (.55 / clair)) for a in r]
def boum(f, d, c): t = tps(d); return np.sin(2 * np.pi * np.cumsum(f * (1 + 1.9 * np.exp(-t * 30))) / F) * np.exp(-t / c) * np.minimum(1, t * 700)
def choc(c=.004, f=6000): return bas(bruit(.05), f) * np.exp(-tps(.05) / c)

def frotte(d, vitesse, resonances, rugueux=.35):
    """Deux surfaces qui accrochent et lâchent : des à-coups serrés, d'autant plus aigus que ça glisse vite, qui font sonner la pièce."""
    n = int(d * F); v = np.interp(np.arange(n) / n, np.linspace(0, 1, len(vitesse)), vitesse) * (1 + rugueux * np.interp(np.arange(n), np.linspace(0, n, max(4, int(d * 26))), rg.standard_normal(max(4, int(d * 26))) * .5))
    ph = np.cumsum(np.maximum(v, 0)) / F; coups = np.flatnonzero(np.diff(np.floor(ph)) > 0); x = np.zeros(n); x[coups] = rg.uniform(.35, 1, len(coups)) * np.minimum(1, 60 / np.maximum(v[coups], 1)) ** .3
    y = np.zeros(n)
    for f, q, g in resonances:                               # résonateurs à deux pôles
        r = np.exp(-np.pi * f / q / F); y += g * lfilter([1 - r], [1, -2 * r * np.cos(2 * np.pi * f / F), r * r], x)
    return y

def gorge(d, hauteur, formants=((430, 9), (900, 11), (2400, 12)), souffle=.25):
    """Quelque chose qui a une gorge. On reconnaît une voix, jamais un mot."""
    n = int(d * F); f = np.interp(np.arange(n) / n, np.linspace(0, 1, len(hauteur)), hauteur) * (1 + .02 * errance(d, 9)); ph = np.cumsum(f) / F % 1
    s = (np.where(ph < .6, np.sin(np.pi * ph / .6) ** 2, 0) - .35) * (1 + .5 * errance(d, 38)) + souffle * bruit(d)[:n] * .3; y = np.zeros(n)
    for f0, q in formants: r = np.exp(-np.pi * f0 / q / F); y += lfilter([1 - r], [1, -2 * r * np.cos(2 * np.pi * f0 / F), r * r], s)
    return y
def chair(d, n, f=(180, 1500)):
    """Mouillé : des bulles et des fibres qui lâchent."""
    x = np.zeros(int(d * F) + F // 5)
    for q in np.sort(rg.uniform(0, d, n)):
        f0 = rg.uniform(*f); l = rg.uniform(.012, .05); g = ton([f0, f0 * rg.uniform(1.3, 2.4)], l) * np.hanning(int(l * F)) if rg.random() < .6 else bande(bruit(l), f0, f0 * 2.5) * np.exp(-tps(l) / .008); i = int(q * F); x[i:i + len(g)] += g * rg.uniform(.2, 1)
    return x


# ---------- les lieux
def salle(d, sombre, tarde=.012, graine=1):
    r = np.random.default_rng(graine); t = tps(d); y = []
    for _ in range(2):
        q = r.standard_normal(len(t)); clair = bas(q, sombre) * np.exp(-t * 6.9 / (d * .62)); grave = bas(q, sombre * .28) * np.exp(-t * 6.9 / d) * 1.7
        x = (clair + grave) * np.minimum(1, t / .02)
        for k in range(9): i = int((tarde + r.uniform(0, .075)) * F); x[i:i + 40] += r.uniform(-1, 1) * 2.4 * np.hanning(40) * .8 ** k
        y.append(haut(x, 55))
    y = np.stack(y, 1); return y / np.sqrt((y ** 2).sum(0).mean())
CAVE, PIECE, RUE = salle(3.4, 1500, graine=3), salle(1.1, 3000, .006, 5), salle(1.9, 2200, .03, 8)

BANQUE = {}
def garder(nom, x, volume, echo=.3, lieu=CAVE, cote=0., queue=None):
    """Range un son : volume de crête, part d'écho, place entre l'oreille gauche (-1) et la droite (1)."""
    x = norme(haut(x, 28)); q = np.stack([fftconvolve(x, lieu[:, c]) for c in (0, 1)], 1) * echo; q[:len(x)] += np.stack([x * np.sqrt((1 - cote) / 2), x * np.sqrt((1 + cote) / 2)], 1) * 1.414
    q = np.tanh(norme(q) * 1.25) / np.tanh(1.25) * volume
    niveau = np.sqrt(np.convolve((q ** 2).mean(1), np.ones(441) / 441, 'same')); fin = np.flatnonzero(niveau > volume * .0035)[-1] + 1; fin = min(fin, len(q), int(queue * F) if queue else 10 ** 9)
    q = q[:fin]; m = min(fin, int(.25 * F)); q[-m:] *= np.linspace(1, 0, m)[:, None] ** 1.5; BANQUE[nom] = q


# ---------- les pas : une semelle mouillée, le gravier, et un tout petit retard, comme si quelqu'un marchait en même temps
for i in range(4):
    talon = mix((boum(rg.uniform(62, 78), .3, .045), 0, 1.), (bas(bruit(.12), 700) * env(.12, .002, .022), 0, .55), (bande(bruit(.16), 900, 3800) * env(.16, .012, .03), .035, .16), (chair(.09, 7, (500, 2600)), .05, .10))
    suivant = bas(talon, 260); garder(f'pas{i}', mix((talon, 0, 1), (suivant, .31 + .03 * i, .15)), .42, .30, cote=.12 * (-1) ** i)

# ---------- la porte de fer
tole = plaque(58, 26, 1.5)
def cogne(g): return mix((modes(1.9, tole, choc(.003, 3400)), 0, .8 * g), (boum(52, .8, .16), 0, g), (bas(bruit(.05), 1800) * env(.05, .001, .008), 0, .5 * g))
garder('frapper', mix((norme(cogne(1)), 0, .9), (norme(cogne(1)), .62, .8), (norme(cogne(1)), 1.24, 1.), (norme(bas(cogne(1), 190)), 2.55, .22)), .85, .5)          # après nos trois coups, un quatrième, de l'autre côté
garder('volet', mix((norme(frotte(.42, (30, 210, 320, 140), [(740, 18, 1), (1530, 26, .8), (2890, 30, .5), (4100, 30, .2)])), 0, .7), (modes(.9, plaque(310, 14, .35), choc(.002)), .40, .5), (boum(95, .3, .05), .40, .6)), .55, .35)
def pene(f, g): return mix((modes(1.1, plaque(f, 18, .5), choc(.002, 5000)), 0, .55 * g), (boum(f * .42, .5, .09), 0, g), (bruit(.03) * env(.03, .001, .004), 0, .2 * g))
chaine = np.zeros(int(1.5 * F))
for q in np.sort(rg.beta(1.6, 2.2, 26) * 1.2): m = modes(.22, plaque(rg.uniform(1500, 2700), 6, .07), choc(.001)); i = int(q * F); chaine[i:i + len(m)] += norme(m)[:len(chaine) - i] * rg.uniform(.15, .6)
garder('verrou', mix((norme(pene(190, 1)), 0, .75), (norme(frotte(.5, (18, 60, 45, 20), [(210, 12, 1), (560, 20, .8), (1240, 24, .5)])), .12, .4), (norme(pene(150, 1)), .62, 1.), (chaine, .5, .22), (norme(pene(118, 1)), 1.22, .9)), .75, .42)
# le long gémissement : le métal accroche, monte, et finit par ressembler à une voix
G = [(173, 26, 1.1), (311, 34, 1.), (467, 40, .9), (698, 44, .8), (1090, 40, .55), (1730, 36, .3), (2630, 30, .14)]
plainte = norme(frotte(3.1, (0, 11, 26, 17, 52, 88, 61, 118, 150, 96, 128, 70, 24, 6), G, .5)); plainte = glisser(plainte, (.72, .80, 1.05, .86, 1.12, 1.38, 1.10, 1.30, .98, .70)); aigu = norme(frotte(2.2, (240, 310, 296, 402, 371, 455, 330, 260), [(911, 90, 1), (1366, 120, .9), (2051, 110, .5)], .10)); aigu = glisser(aigu, (.8, 1.1, .95, 1.25, 1.05, .85)); aigu = aigu * np.sin(np.pi * tps(2.2) / 2.2) ** 1.4
voix = norme(gorge(2.4, (78, 96, 91, 118, 104, 71), ((390, 8), (760, 10), (2300, 12)), .5)) * np.sin(np.pi * tps(2.4) / 2.4) ** 2
garder('grincer', mix((plainte * np.minimum(1, tps(3.1) * 3), 0, 1.), (aigu, .75, .24), (voix, .6, .20), (boum(41, 2.2, .7), 0, .3), (bas(bruit(3), 130) * np.hanning(3 * F), 0, .4)), .72, .45, queue=5.2)
garder('claquer', mix((norme(modes(3.4, plaque(43, 34, 2.4), choc(.004, 2200))), 0, .8), (boum(33, 1.8, .45), 0, 1.2), (bas(bruit(.4), 420) * env(.4, .001, .07), 0, .8), (norme(pene(140, 1)), .16, .35), (chaine, .2, .14), (norme(gorge(2.3, (52, 47, 40, 36), ((280, 7), (610, 9), (1900, 10)), .7)) * np.hanning(int(2.3 * F)), .7, .13)), .95, .60, queue=5.5)
garder('levier', mix((modes(.6, plaque(240, 14, .22), choc(.0015)), 0, .5), (boum(88, .3, .05), 0, .9), (norme(haut(bruit(.12), 2400) * (rg.random(int(.12 * F)) < .05) * env(.12, .001, .04)), .015, .35), (ton(100, .5) * env(.5, .01, .12) * .4 + ton(50, .5) * env(.5, .01, .16), .02, .35)), .62, .28)
def arc(d, n):
    x = np.zeros(int(d * F))
    for q in np.sort(rg.uniform(0, d - .06, n)): l = rg.uniform(.01, .055); s = bande(bruit(l), 1400, 9000) * np.sign(ton(100, l)) * np.exp(-tps(l) / (l * .4)); i = int(q * F); x[i:i + len(s)] += s * rg.uniform(.3, 1)
    return x
garder('gresiller', mix((norme(arc(.75, 13)), 0, .7), (sature(ton(50, .9) + .6 * ton(150, .9) + .3 * ton(350, .9), 2) * env(.9, .05, .3) * (.6 + .4 * errance(.9, 30)), 0, .45), (boum(70, .4, .06), .55, .5)), .50, .35)

# ---------- le fusil
garder('tir', mix((sature(bruit(.5) * env(.5, .0004, .035), 3), 0, 1.), (bas(bruit(1.5), 520) * env(1.5, .001, .22), 0, 1.5), (boum(36, 1.4, .34), 0, 1.8), (modes(2.6, plaque(160, 24, 1.1), choc(.002)), .01, .22), (ton([3850, 3790], 3.2) * env(3.2, .2, .9), .15, .025)), 1., .85, queue=4.8)
garder('clic', mix((modes(.35, plaque(690, 12, .10), choc(.0008)), 0, .8), (boum(130, .15, .02), 0, .6), (modes(.3, plaque(1700, 6, .05), choc(.0006)), .035, .25)), .55, .45)
garder('pompe', mix((norme(frotte(.17, (120, 420, 260), [(420, 9, 1), (980, 14, .8), (2300, 18, .5)])), 0, .5), (norme(pene(260, 1)), .15, .85), (norme(frotte(.15, (200, 480, 300), [(480, 9, 1), (1150, 14, .8), (2600, 18, .5)])), .30, .45), (norme(pene(330, 1)), .43, 1.)), .72, .35)
garder('cartouche', mix((modes(.3, plaque(820, 7, .06), choc(.001, 3500)), 0, .6), (boum(170, .12, .02), 0, .7), (modes(.2, plaque(980, 6, .05), choc(.001, 3500)), .09, .25)), .36, .30, PIECE)
def rebonds(f, l): return mix(*[(modes(.35, plaque(f * rg.uniform(.97, 1.04), 7, .11), choc(.0006)), q, g) for q, g in l])
garder('douille', rebonds(2050, ((.25, 1), (.43, .6), (.55, .4), (.62, .28), (.67, .2), (.71, .14))), .32, .5)

# ---------- les objets
garder('poser', mix((boum(74, .3, .05), 0, 1.), (modes(.3, [(210, .05, 1), (365, .04, .7), (590, .03, .5), (940, .02, .3)], choc(.002, 2500)), 0, .55), (norme(frotte(.09, (30, 90), [(260, 8, 1), (700, 10, .4)])), .05, .15)), .50, .22, PIECE)
def va(d, f): return norme(frotte(d, (90, 520, 610, 260), [(f, 16, 1), (f * 1.63, 22, .8), (f * 2.74, 26, .6), (3900, 14, .4)], .25))
garder('scier', mix(*[(va(.21, 640 if i % 2 else 760) * np.hanning(int(.21 * F)) ** .5, i * .20 + rg.uniform(-.01, .01), .7 + .3 * (i % 2)) for i in range(6)], (norme(gorge(1.0, (210, 330, 290), ((800, 14), (1900, 18), (3300, 18)), .1)) * np.hanning(F), .25, .10)), .60, .30, PIECE)
garder('briquet', mix((norme(haut(bruit(.05), 3500)) * env(.05, .001, .012), 0, .6), (modes(.15, plaque(2100, 5, .03), choc(.0006)), 0, .3), (norme(haut(bruit(.05), 3500)) * env(.05, .001, .012), .24, .7), (norme(bande(bruit(.9), 240, 1500)) * env(.9, .06, .22) * (1 + .5 * errance(.9, 25)), .27, .3), (norme(bande(bruit(1.3), 500, 2600)) * np.sin(np.pi * tps(1.3) / 1.3) ** 2, 1.0, .28)), .45, .20, PIECE)
def avale(): return mix((ton([140, 95, 210], .16) * np.hanning(int(.16 * F)), 0, 1.), (chair(.14, 9, (300, 1300)), .02, .35))
garder('boire', mix((norme(haut(bruit(.5), 2400)) * env(.5, .003, .10), 0, .5), (modes(.2, plaque(1300, 6, .05), choc(.001)), 0, .4), *[(avale(), .55 + .33 * i, .8) for i in range(3)], (norme(bande(bruit(.7), 350, 1800)) * np.sin(np.pi * tps(.7) / .7) ** 2, 1.62, .22)), .48, .18, PIECE)
coeur = mix((boum(44, .4, .07), 0, 1), (boum(39, .4, .08), .17, .75))
garder('piqure', mix((norme(chair(.10, 12, (900, 3800))), 0, .4), (norme(haut(bruit(.35), 3800)) * env(.35, .08, .10), .06, .16), (coeur, .45, 1.), (coeur, 1.05, 1.), (coeur, 1.52, .8)), .75, .15, PIECE)
garder('dent', mix((norme(chair(.10, 9, (400, 1800))), 0, .35), *[(modes(.10, [(1180 * k, .018, 1), (2350 * k, .012, .7), (3900 * k, .008, .5)], choc(.0006)), q, g) for q, g, k in ((.10, 1, 1), (.27, .6, 1.08), (.37, .4, .97), (.43, .25, 1.05), (.47, .15, 1))]), .42, .42)
def carte(): return mix((norme(bande(bruit(.17), 700, 4200)) * np.hanning(int(.17 * F)) * (1 + .4 * errance(.17, 60)), 0, .5), (boum(120, .09, .016), .15, .6), (bas(bruit(.03), 2200) * env(.03, .001, .006), .15, .4))
for i in range(2): garder(f'carte{i}', carte(), .34, .20, PIECE)
def os_(f): return modes(.12, [(f, .016, 1), (f * 2.3, .010, .8), (f * 3.9, .006, .5)], choc(.0007, 4500))
garder('gobelet', mix(*[(os_(rg.uniform(520, 1150)), q, rg.uniform(.35, 1)) for q in np.sort(rg.uniform(0, .95, 24))], (norme(bande(bruit(1.05), 160, 700)) * np.hanning(int(1.05 * F)), 0, .25), (boum(82, .3, .05), 1.06, 1.6)), .52, .25, PIECE)
for i in range(2): garder(f'de{i}', mix((os_(rg.uniform(700, 900)), 0, 1), (os_(rg.uniform(700, 950)), .07, .45), (boum(150, .1, .018), 0, .5)), .34, .28, PIECE)
def crisse(d, f): return norme(frotte(d, (200, 330, 280, 390), [(f, 40, 1), (f * 1.51, 44, .6), (4300, 12, .5)], .15)) * np.hanning(int(d * F)) ** .6
garder('craie', mix((crisse(.13, 1900), 0, .7), (crisse(.10, 2250), .17, .6), (crisse(.19, 2080), .31, .9), (boum(190, .06, .01), .5, .4)), .30, .25, PIECE)
garder('sonnette', mix((modes(3.2, [(1417, .9, 1), (1431, .8, .8), (2210, .5, .5), (3777, .35, .35), (3821, .3, .3), (6100, .12, .2)], choc(.0008)), 0, 1.), (boum(110, .1, .015), 0, .25), (modes(2.4, [(708, 1.2, 1), (716, 1.1, .9)]), .02, .22)), .42, .55)                    # fêlée : deux notes qui se battent
garder('hacher', mix((boum(58, .5, .09), 0, 1.2), (sature(bruit(.05) * env(.05, .0006, .008), 2), 0, .7), (norme(chair(.30, 24, (160, 1400))), .015, .55), *[(os_(rg.uniform(900, 1700)), .008 + .012 * i, .6) for i in range(4)], (modes(1.3, plaque(1340, 9, .5), choc(.0008)), .004, .16), (norme(chair(.35, 9, (200, 700))), .34, .16)), .90, .42)
garder('metal', mix((modes(1.4, plaque(880, 11, .45), choc(.0009)), 0, 1.), (boum(130, .12, .02), 0, .35), (norme(frotte(.22, (120, 260, 90), [(1240, 60, 1), (2770, 70, .6)], .2)), .05, .14)), .38, .45)
garder('couler', mix((norme(chair(1.7, 62, (170, 620))) * np.interp(tps(1.9), (0, .15, 1.3, 1.9), (.2, 1, .7, 0)), 0, .9), (norme(bande(bruit(1.7), 180, 900)) * np.hanning(int(1.7 * F)) * (1 + .5 * errance(1.7, 14)), 0, .35), *[(ton([310 * k, 560 * k], .06) * np.hanning(int(.06 * F)), q, .7) for q, k in ((1.85, 1), (2.25, .86), (2.95, .8))]), .50, .42)

# ---------- les machines et les voix
garder('touche', mix((modes(.12, plaque(900, 6, .025), choc(.001, 3000)), 0, .6), (sature(ton(620, .10) + .5 * ton(633, .10), 2.5) * env(.10, .003, .035), .01, .25), (boum(140, .06, .012), 0, .4)), .30, .30, RUE)
garder('refus', mix((sature(ton(73, .7) + ton(77.5, .7) + .5 * ton(219, .7), 3) * np.interp(tps(.7), (0, .01, .5, .7), (0, 1, .9, 0)), 0, 1.), (norme(arc(.5, 5)), .05, .12)), .36, .40)
garder('accord', mix((sature(ton(622, .16) + ton(659, .16), 1.5) * env(.16, .004, .07), 0, .5), (sature(ton(466, .5) + ton(440, .5), 1.5) * env(.5, .004, .18), .17, .6), (norme(pene(230, 1)), .30, .5)), .34, .45)
garder('tele', mix((boum(60, .3, .05), 0, .9), (norme(bande(bruit(.9), 600, 6000)) * np.interp(tps(.9), (0, .02, .3, .9), (0, 1, .35, 0)) * (1 + .5 * errance(.9, 40)), .02, .28), (ton([90, 5200, 6100], 1.1) * env(1.1, .12, .35), .02, .05), (sature(ton(50, .9) + .5 * ton(100, .9), 2) * env(.9, .05, .3), .02, .30)), .40, .28, PIECE)
garder('sonnerie', mix(*[(modes(.10, [(1063 + 74 * (k % 2), .05, 1), (2540, .03, .5), (3920, .02, .3)], choc(.0008)), .045 * k + (.62 if k >= 9 else 0), 1.) for k in range(18)], (norme(gorge(.9, (92, 84, 88, 70), ((480, 8), (1250, 10), (2100, 12)), .8)) * np.hanning(int(.9 * F)), 1.75, .32)), .36, .40)
def rit(f): return norme(gorge(.19, (f * 1.15, f * .8), ((360, 7), (820, 9), (2100, 11)), .45)) * np.hanning(int(.19 * F))
garder('rire', mix(*[(rit(69 - 3.6 * i), .23 * i + .012 * i * i, 1 - .06 * i) for i in range(6)], *[(bas(rit(35 - 1.5 * i), 500), .23 * i + .012 * i * i, .8) for i in range(6)], (norme(gorge(1.5, (46, 41, 33), ((300, 7), (700, 9), (1900, 11)), 1.2)) * np.hanning(int(1.5 * F)), 1.5, .5)), .62, .60)


# ---------- la machine à écrire : la tringle rouillée couine, le marteau tape le rouleau, tout le châssis tremble
def frappe(k):
    couine = norme(frotte(.07, (260 * k, 620 * k, 340), [(1650 * k, 40, 1), (3100 * k, 44, .7), (4700, 20, .3)], .5)) * np.hanning(int(.07 * F))
    return mix((couine, 0, .20), (modes(.10, plaque(1150 * k, 7, .028), choc(.0006, 7000)), .028, .8), (boum(118 * k, .12, .020), .030, 1.), (bas(bruit(.03), 3200) * env(.03, .0008, .006), .030, .7), (modes(.35, plaque(205 * k, 9, .10), choc(.002, 2500)), .032, .30), (modes(.06, plaque(1900 * k, 5, .02), choc(.0006)), .095, .22))
for i, k in enumerate((1., .94, 1.07, .89, 1.12)): garder(f'frappe{i}', frappe(k), .44, .24, PIECE, cote=(-.25, .2, 0, .3, -.1)[i])
garder('espace', mix((boum(84, .2, .035), 0, 1.), (modes(.3, plaque(260, 9, .10), choc(.002, 2200)), .004, .5), (norme(frotte(.10, (120, 300, 160), [(840, 20, 1), (1900, 26, .5)], .5)), .03, .18)), .42, .24, PIECE)
cran = mix(*[(modes(.05, plaque(1300, 5, .018), choc(.0006)), .026 * i, rg.uniform(.5, 1)) for i in range(17)])
garder('chariot', mix((modes(1.6, [(1870, .5, 1), (1893, .45, .8), (3140, .2, .4), (5020, .1, .25)], choc(.0008)), 0, .5), (norme(cran), .10, .55), (norme(frotte(.5, (90, 260, 330, 180), [(520, 14, 1), (1330, 24, .6), (2900, 26, .3)], .5)), .10, .4), (norme(pene(210, 1)), .58, .9)), .46, .35, PIECE)

# ---------- le revolver du Menteur
garder('barillet', mix((norme(mix(*[(modes(.05, plaque(1750, 6, .016), choc(.0005)), q, g) for q, g in zip(np.cumsum(np.linspace(.022, .085, 17)), np.linspace(1, .5, 17))])), 0, .7), (norme(bande(bruit(.9), 900, 3800)) * env(.9, .02, .3), 0, .10), (norme(pene(390, 1)), .98, .8)), .46, .40, PIECE)
garder('armer', mix((modes(.2, plaque(980, 8, .05), choc(.0008)), 0, .6), (norme(frotte(.10, (140, 380), [(760, 18, 1), (1980, 26, .7)])), .02, .3), (norme(pene(430, 1)), .13, 1.)), .50, .42, PIECE)
# ---------- les bêtes : des centaines de pattes sèches sur du bois, tout près
pattes = np.zeros(int(1.8 * F))
for q in np.sort(rg.beta(1.5, 1.8, 420) * 1.7): l = rg.uniform(.002, .006); g = bande(bruit(l), rg.uniform(1500, 3000), rg.uniform(4500, 9000)) * np.hanning(int(l * F)); i = int(q * F); pattes[i:i + len(g)] += g * rg.uniform(.15, 1)
garder('grouiller', mix((norme(pattes), 0, 1.), (norme(chair(1.4, 18, (700, 2600))), .15, .18)), .34, .18, PIECE)

# ---------- à plusieurs : le poing sur la table, un ricanement, un souffle dans la nuque, et ce qu'on traîne à la fin
garder('poing', mix((boum(63, .55, .10), 0, 1.3), (modes(.5, plaque(170, 10, .13), choc(.003, 1800)), .001, .7), (bas(bruit(.05), 900) * env(.05, .001, .012), 0, .6), *[(modes(.16, plaque(rg.uniform(1300, 2700), 5, .04), choc(.0006)), .05 + .035 * i + rg.uniform(0, .02), .16 * .8 ** i) for i in range(6)]), .72, .34)
def glousse(f, d=.13): return norme(gorge(d, (f * 1.2, f * .85), ((560, 7), (1080, 9), (2500, 12)), .7)) * np.hanning(int(d * F)) ** .8
garder('ricaner', mix(*[(glousse(118 - 5 * i + 6 * (i % 2)), .165 * i + .006 * i * i, (.7, 1, .9, .8, .6, .45, .3)[i]) for i in range(7)], (norme(gorge(.6, (70, 58), ((420, 7), (900, 9), (2100, 11)), 1.6)) * np.hanning(int(.6 * F)), 1.30, .35)), .46, .42)
def chuchote(d, l):
    x = np.zeros(int(d * F))                                 # du souffle qui prend la forme d'une bouche : on croit entendre un mot
    for q, dur, (a, b, c), g in l:
        n = bruit(dur); s = bande(n, a * .8, a * 1.25) + .8 * bande(n, b * .85, b * 1.18) + .5 * bande(n, c * .9, c * 1.12); i = int(q * F); s = norme(s) * np.hanning(len(s)) ** .7 * g; x[i:i + len(s)] += s[:len(x) - i]
    return x
O, I, E, S = (480, 900, 2500), (320, 2200, 3100), (560, 1800, 2600), (3800, 5600, 7800)
garder('murmure0', mix((chuchote(1.9, [(.0, .22, S, .5), (.16, .30, I, .9), (.46, .12, (900, 2600, 5200), .5), (.56, .38, O, 1), (.98, .26, E, .8), (1.2, .5, O, .6)]), 0, 1.), (norme(bande(bruit(2.2), 220, 1400)) * np.hanning(int(2.2 * F)), 0, .35)), .52, .16, PIECE)
garder('murmure1', mix((chuchote(1.9, [(.0, .34, E, .8), (.32, .20, S, .45), (.50, .24, I, 1), (.80, .16, S, .4), (.94, .50, O, .9), (1.42, .4, (420, 1100, 2300), .6)]), 0, 1.), (norme(gorge(1.6, (52, 44), ((300, 6), (760, 8), (1900, 10)), 1.8)) * np.hanning(int(1.6 * F)), .2, .30)), .52, .16, PIECE)
garder('trainer', mix((norme(frotte(3.2, (30, 90, 40, 120, 60, 150, 20), [(148, 9, 1), (232, 12, .8), (410, 14, .5), (980, 18, .2)], .7)), 0, 1.), (norme(chair(3.2, 60, (140, 700))), 0, .4), *[(boum(58, .3, .06), q, .6) for q in (.35, 1.2, 2.05, 2.8)]), .66, .55)


if __name__ == '__main__':
    TROU, piste, ou = int(.12 * F), [np.zeros((int(.5 * F), 2))], {}
    piste[0][int(.25 * F)] = .9                              # un repère : la compression décale tout, la page le retrouve et corrige
    n = len(piste[0])
    for nom, x in BANQUE.items(): ou[nom] = [round(n / F, 4), round(len(x) / F, 4)]; piste += [x, np.zeros((TROU, 2))]; n += len(x) + TROU
    y = np.concatenate(piste); json.dump({'version': zlib.crc32((y * 32767).astype('<i2').tobytes()), 'repere': .25, 'sons': ou}, open(sys.argv[2], 'w'), separators=(',', ':'))
    with wave.open(sys.argv[1], 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(F); w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes())
    print(f'{len(ou)} sons, {n / F:.1f} s'); print('  '.join(f'{k} {len(x) / F:.1f}s {20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9):.0f}dB' for k, x in BANQUE.items()))
