"""Compose la musique du sous-sol : une machine qui respire, une boîte à musique cassée. Tout est synthétisé, rien n'est emprunté.
Le morceau est calculé en cercle (la fin déborde sur le début) : il boucle sans couture. Usage : python3 musique.py sortie.wav"""
import sys, wave
import numpy as np

F, TEMPS, MESURES = 44100, 1.2, 16                       # échantillons par seconde, durée d'un temps, mesures de quatre temps
N = int(round(F * TEMPS * 4 * MESURES)); DUREE = N / F
rg = np.random.default_rng(13); t = np.arange(N) / F
freqs = np.fft.rfftfreq(N, 1 / F)


def filtrer(x, f): return np.fft.irfft(np.fft.rfft(x) * f, N)
def bas(fc, ordre=2): return 1 / np.sqrt(1 + (freqs / fc) ** (2 * ordre))
def haut(fc, ordre=2): return 1 - bas(fc, ordre)
def bande(fc, q): return 1 / (1 + (q * (freqs / fc - fc / np.maximum(freqs, 1e-3))) ** 2)
def cercle(f): return round(f * DUREE) / DUREE            # fréquence qui retombe juste à la fin de la boucle
def lent(k, phase=0.): return .5 + .5 * np.sin(2 * np.pi * k * t / DUREE + phase)
def bruit(): return rg.standard_normal(N)


def poser(piste, son, quand, gain=1.):
    """Ajoute un son à un instant ; ce qui dépasse revient au début."""
    i = int(quand * F) % N; k = np.arange(len(son)); np.add.at(piste, (i + k) % N, son * gain)




gauche, droite, salle = np.zeros(N), np.zeros(N), np.zeros(N)
def ajouter(x, pan=0., echo=.3):
    global gauche, droite, salle
    gauche += x * np.sqrt((1 - pan) / 2); droite += x * np.sqrt((1 + pan) / 2); salle += x * echo


# ---------- le souffle de la cave : un bourdon grave, qui glisse d'un demi-ton et revient
notes = [(36.71, 0), (36.71, 1), (38.89, 2), (34.65, 3)]    # ré, ré, mi bémol, do dièse : quatre mesures chacun
for f0, bloc in notes:
    centre = (bloc + .5) * DUREE / 4; d = np.abs((t - centre + DUREE / 2) % DUREE - DUREE / 2); env = np.clip((DUREE / 8 + 1.6 - d) / 3.2, 0, 1); env = env * env * (3 - 2 * env)
    x = np.zeros(N)
    for h, g in ((1, .42), (2, .34), (3, .27), (4, .20), (6, .13), (8, .07)):
        for ecart in (-.22, .19): x += g * np.sin(2 * np.pi * cercle(f0 * h + ecart * h * .5) * t + rg.uniform(0, 6.28))
    ajouter(x * env * (.048 + .026 * lent(3, bloc)), 0, .2)
quinte = sum(np.sin(2 * np.pi * cercle(f) * t + p) for f, p in ((146.83, 0), (147.3, 2), (155.56, 1), (220.4, 4)))
ajouter(filtrer(quinte, bas(400)) * .016 * lent(2, 4.) ** 2, .3, .8)
souffle = filtrer(bruit(), bande(310, 2.2)); ajouter(souffle / souffle.std() * .012 * (.3 + lent(8, -1.57) ** 3), -.2, .5)

# ---------- la machine : un piston, un cliquet, de la tôle, de la vapeur
def piston():
    k = np.arange(int(.9 * F)) / F; ph = 2 * np.pi * np.cumsum(38 + 62 * np.exp(-k * 28)) / F
    return np.sin(ph) * np.exp(-k * 6.5) * np.minimum(1, k * 400)
def cliquet(f):
    k = np.arange(int(.07 * F)) / F; return (np.sin(2 * np.pi * f * k) + .6 * np.sin(2 * np.pi * f * 2.71 * k)) * np.exp(-k * 95)
def tole(f, duree):
    k = np.arange(int(duree * 3 * F)) / F
    return sum(g * np.sin(2 * np.pi * f * r * k + p) * np.exp(-k * a / duree) for r, g, a, p in ((1, 1, 2.2, 0), (1.483, .7, 2.9, 1), (2.317, .5, 4, 2), (3.09, .35, 5.5, 3), (4.71, .22, 8, 1.5), (6.33, .13, 11, .7))) * np.minimum(1, k * 900)
def vapeur(duree):
    k = np.arange(int(duree * F)) / F; b = rg.standard_normal(len(k)); b = b - np.concatenate([[0], b[:-1]]) * .6
    return b * np.minimum(1, k * 9) * np.exp(-k * 3.2)

lourd, tic, fer, gaz = (np.zeros(N) for _ in range(4))
for m in range(MESURES):
    o = m * 4 * TEMPS; plein = m not in (0, 8)              # la machine cale au début de chaque moitié
    if plein:
        poser(lourd, piston(), o, 1.); poser(lourd, piston(), o + 2 * TEMPS + .035, .62)
        if m % 4 == 3: poser(lourd, piston(), o + 3.5 * TEMPS, .45)
    for i in range(16):
        if not plein and i < 10: continue
        boite = .012 * np.sin(i * 1.7) + rg.uniform(-.006, .006); g = (1. if i % 4 == 0 else .55 if i % 2 == 0 else .3) * rg.uniform(.75, 1.1)
        if (i + m) % 11 == 7: continue                       # une dent manque à l'engrenage
        poser(tic, cliquet(1650 if i % 4 else 1240), o + i * TEMPS / 4 + boite, g)
    if plein and m % 2: poser(fer, tole((196., 174.6, 207.7, 185.)[(m // 2) % 4], 1.5), o + 1.5 * TEMPS + .02, .8)
    if plein and m % 4 == 2: poser(fer, tole(311., .8), o + 3.25 * TEMPS, .35)
    if m % 4 == 3: poser(gaz, vapeur(1.7), o + 2.9 * TEMPS, 1.)
ajouter(filtrer(lourd, bas(1400)) * .34, 0, .3)
ajouter(filtrer(tic, bande(1700, .9)) * .085, .45, .55)
ajouter(filtrer(fer, bas(2600)) * .070, -.5, 1.1)
ajouter(filtrer(gaz, bande(3000, .8)) * .045, .5, .7)

# ---------- la boîte à musique : trop lente, désaccordée, des lames cassées
def lame(f):
    k = np.arange(int(4.5 * F)) / F; pleure = 1 + .0045 * np.sin(2 * np.pi * .8 * k + rg.uniform(0, 6)) + .0012 * np.sin(2 * np.pi * 6.1 * k); ph = 2 * np.pi * np.cumsum(f * pleure) / F
    return (np.sin(ph) * np.exp(-k * 1.5) + .35 * np.sin(2.76 * ph) * np.exp(-k * 4.5) + .12 * np.sin(5.4 * ph) * np.exp(-k * 12)) * np.minimum(1, k * 700)
RE, MIb, FA, LA, SIb, DO, REa, MIba, FAa = 293.66, 311.13, 349.23, 440., 466.16, 554.37, 587.33, 622.25, 698.46
air = {2: [(0, LA), (1, FA), (2, MIb), (3, RE)], 3: [(1.5, LA * .985)], 5: [(0, LA), (1, FA), (2, MIb), (2.5, SIb)], 6: [(0, LA), (2, DO * .5)],
       10: [(0, REa), (1, LA), (2, SIb), (3, FA)], 11: [(1, MIba * 1.008)], 13: [(0, REa), (1, LA), (2, SIb), (3, MIb)], 14: [(.5, RE), (1.5, RE * 1.012)], 15: [(2, FAa * .99)]}
boite = np.zeros(N)
for m, l in air.items():
    for b, f in l: poser(boite, lame(f), (m * 4 + b) * TEMPS + rg.uniform(-.03, .05), rg.uniform(.7, 1.))
ajouter(filtrer(boite, bas(2300, 1)) * .062, .2, 1.3)

# ---------- quelque chose, plus loin
for quand, f, d in ((7.4, 92, 5.), (15.1, 82, 6.)):
    k = np.arange(int(d * F)) / F; g = f * (1 + .16 * np.sin(np.pi * k / d) + .012 * np.sin(2 * np.pi * 4.3 * k)); ph = 2 * np.pi * np.cumsum(g) / F; x = np.zeros(N)
    poser(x, np.sin(ph + 1.6 * np.sin(ph * 2.02)) * np.sin(np.pi * k / d) ** 2, quand * 4 * TEMPS)
    ajouter(filtrer(x, bande(420, 1.1)) * .045, -.5, 1.6)

# ---------- la pièce : un écho long et sombre, différent à gauche et à droite
def piece():
    k = np.arange(int(4.2 * F)) / F; r = np.zeros(N); r[:len(k)] = rg.standard_normal(len(k)) * np.exp(-k * 1.65) * np.minimum(1, k * 60); return np.fft.rfft(r) * bas(1900, 1) * haut(90) / np.sqrt(F * .3)
S = np.fft.rfft(salle); gauche += np.fft.irfft(S * piece(), N) * .55; droite += np.fft.irfft(S * piece(), N) * .55
x = np.stack([gauche, droite], 1); x = np.stack([filtrer(c, haut(24)) for c in x.T], 1); x /= np.abs(x).max(); x = np.tanh(x * 1.5) / np.tanh(1.5) * .84
if __name__ == '__main__':
    marge = F                                             # une seconde de plus de chaque côté, pour que la boucle ignore le silence ajouté par la compression
    y = np.concatenate([x[-marge:], x, x[:marge]]); print(f'boucle {DUREE:.3f} s')
    with wave.open(sys.argv[1], 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(F); w.writeframes((y * 32767).astype('<i2').tobytes())
