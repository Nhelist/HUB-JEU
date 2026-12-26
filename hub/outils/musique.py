"""Compose la musique du sous-sol : pas un air, un endroit. Une machine malade, des voix qui glissent, du métal qu'on frotte, une boîte à musique qui se meurt.
Tout est synthétisé, rien n'est emprunté. Le morceau est calculé en cercle (la fin déborde sur le début) : il boucle sans couture. Usage : python3 musique.py sortie.wav"""
import sys, wave
import numpy as np
from scipy.signal import lfilter

F, DUREE = 44100, 112.0
N = int(round(F * DUREE)); rg = np.random.default_rng(31); t = np.arange(N) / F
freqs = np.fft.rfftfreq(N, 1 / F)


def filtrer(x, f): return np.fft.irfft(np.fft.rfft(x) * f, N)
def bas(fc, ordre=2): return 1 / np.sqrt(1 + (freqs / fc) ** (2 * ordre))
def haut(fc, ordre=2): return 1 - bas(fc, ordre)
def bande(fc, q): return 1 / (1 + (q * (freqs / fc - fc / np.maximum(freqs, 1e-3))) ** 2)
def cercle(f): return round(f * DUREE) / DUREE            # fréquence qui retombe juste à la fin de la boucle
def lent(k, phase=0.): return .5 + .5 * np.sin(2 * np.pi * k * t / DUREE + phase)
def bruit(): return rg.standard_normal(N)
def tps(d): return np.arange(int(d * F)) / F
def courbe(d, pts): k = tps(d); return np.interp(k / d, np.linspace(0, 1, len(pts)), pts)
def derive(d, vite, force): n = int(d * vite) + 4; k = tps(d); return 1 + force * np.interp(k * vite, np.arange(n), rg.standard_normal(n).clip(-2, 2))
def bosse(centre, large):
    """Une présence qui monte puis s'en va, autour d'un instant (en secondes)."""
    d = np.abs((t - centre + DUREE / 2) % DUREE - DUREE / 2) / large; return np.where(d < 1, .5 + .5 * np.cos(np.pi * d), 0)
def poser(piste, son, quand, gain=1.):
    """Ajoute un son à un instant ; ce qui dépasse revient au début."""
    np.add.at(piste, (int(quand * F) + np.arange(len(son))) % N, son * gain)


gauche, droite, salle = np.zeros(N), np.zeros(N), np.zeros(N)
def ajouter(x, pan=0., echo=.3):
    global gauche, droite, salle
    gauche += x * np.sqrt((1 - pan) / 2) * 1.414; droite += x * np.sqrt((1 + pan) / 2) * 1.414; salle += x * echo
def rang(x, v): return x / (np.sqrt((x ** 2).mean()) + 1e-9) * v      # même poids pour tout le monde, puis on dose
def crete(x, v): return x / (np.abs(x).max() + 1e-9) * v


# ---------- le fond : deux graves presque pareils qui se battent, et le triton au-dessus
x = np.zeros(N)
for f, g in ((32.7, 1.), (33.05, .9), (46.25, .55), (65.4, .5), (66.1, .45), (92.5, .30), (93.4, .26), (138.6, .10), (196.9, .06)): x += g * np.sin(2 * np.pi * cercle(f) * t + rg.uniform(0, 6.28)) * (.55 + .45 * lent(int(rg.integers(2, 7)), rg.uniform(0, 6)))
ajouter(rang(np.tanh(x * .9), .052), 0, .15)
air_ = filtrer(bruit(), bande(170, 1.4)) * (.35 + lent(7, 1.) ** 3) + .5 * filtrer(bruit(), bande(620, 3)) * lent(5, 3.) ** 4; ajouter(rang(air_, .014), -.25, .5)

# ---------- les voix : un chœur sans paroles, serré à se cogner, qui glisse vers le bas
def choeur(f0, d, chute, n=7):
    k = tps(d); y = np.zeros(len(k))
    for i in range(n):
        f = f0 * 2 ** ((i - n / 2) * .55 / 12) * courbe(d, [1, 1, 2 ** (chute * rg.uniform(.6, 1.3) / 12), 2 ** (chute * rg.uniform(.9, 1.6) / 12)]) * derive(d, 1.3, .006) * (1 + .007 * np.sin(2 * np.pi * rg.uniform(4.2, 5.9) * k + rg.uniform(0, 6)))
        ph = np.cumsum(f) / F % 1; y += np.exp(-((ph - .5) / .13) ** 2) * courbe(d, [0, rg.uniform(.5, 1), rg.uniform(.7, 1), 0])
    y -= y.mean(); s = np.zeros(len(k))
    for a, q, g in ((480, 7, 1.), (820, 9, .7), (2450, 12, .16)): r = np.exp(-np.pi * a / q / F); s += g * lfilter([1 - r], [1, -2 * r * np.cos(2 * np.pi * a / F), r * r], y)
    return s * np.sin(np.pi * k / d) ** 1.3
voix = np.zeros(N)
for quand, f, d, ch, g in ((9, 196, 13, -2.2, .7), (30, 233, 15, -3.5, 1.), (41, 156, 12, 1.4, .6), (63, 208, 17, -5., 1.), (72, 311, 11, -2., .45), (92, 175, 16, -4., .9)): poser(voix, crete(choeur(f, d, ch), 1), quand, g)
ajouter(crete(filtrer(voix, bas(2600)), .105), -.15, 1.5)

# ---------- la machine : elle boite. Un choc, un autre qui arrive trop tard, un treuil qu'on remonte
def choc_(f, d): k = tps(d); return np.sin(2 * np.pi * np.cumsum(f * (1 + 1.7 * np.exp(-k * 26))) / F) * np.exp(-k * 7.5 / d) * np.minimum(1, k * 500)
def tole(f, d):
    k = tps(d * 2.2); y = np.zeros(len(k))
    for r in (1, 1.41, 1.93, 2.57, 3.31, 4.44, 5.9): f1 = f * r * rg.uniform(.985, 1.015); y += np.sin(2 * np.pi * f1 * k + rg.uniform(0, 6)) * np.exp(-k * (1.6 + r * .9) / d) / r ** .7
    return y * np.minimum(1, k * 900)
def cran(f): k = tps(.06); return (np.sin(2 * np.pi * f * k) + .7 * np.sin(2 * np.pi * f * 2.63 * k)) * np.exp(-k * 110)
lourd, fer, tic = np.zeros(N), np.zeros(N), np.zeros(N); q, i = 0., 0
CYCLE = DUREE / 28                                        # un tour de machine : quatre secondes
for m in range(28):
    o = m * CYCLE
    if m in (6, 7, 13, 20, 21, 27): continue              # elle cale. C'est là qu'on écoute.
    poser(lourd, choc_(37, .9), o, 1.); poser(lourd, choc_(41, .7), o + CYCLE * .40 + rg.uniform(0, .10), .62)
    if m % 3 == 2: poser(lourd, choc_(35, .8), o + CYCLE * .80, .45)
    poser(fer, crete(tole((143., 151., 136.)[m % 3], 1.3), 1), o + CYCLE * .41 + rg.uniform(0, .05), .8)
    if m % 4 == 1: poser(fer, crete(tole(377., .7), 1), o + CYCLE * .72, .30)
    if m % 7 in (2, 3): 
        for c in range(13): poser(tic, cran(1180 * (1 + .012 * c)), o + CYCLE * (.44 + .037 * c + .0009 * c * c) + rg.uniform(-.006, .006), rg.uniform(.5, 1))
ajouter(crete(filtrer(lourd, bas(900)), .30), 0, .35); ajouter(crete(filtrer(fer, bas(2100)), .085), .4, 1.2); ajouter(crete(filtrer(tic, bande(1500, 1)), .040), -.45, .8)

# ---------- le métal qu'on frotte : un archet sur une tôle, un cri au loin
def archet(f0, d, pts):
    k = tps(d); y = np.zeros(len(k)); c = courbe(d, pts) * derive(d, 7, .008)
    for r, g in ((1, 1.), (1.183, .8), (1.506, .7), (2.02, .5), (2.741, .35), (3.61, .2)): y += g * np.sin(2 * np.pi * np.cumsum(f0 * r * c) / F + rg.uniform(0, 6)) * derive(d, 11, .35)
    return y * np.sin(np.pi * k / d) ** 1.6
crisse = np.zeros(N)
for quand, f, d, pts, g in ((21, 523, 7, (1, 1.03, .97, 1.12), .7), (25.5, 740, 5, (1.1, 1, 1.06, .9), .5), (50, 415, 9, (1, .96, 1.09, 1.04, .82), 1.), (81, 622, 6, (.9, 1, 1.15, 1.31), .8), (85, 880, 5, (1.05, 1, .93), .4), (105, 466, 8, (1, 1.05, .88), .8)): poser(crisse, crete(archet(f, d, pts), 1), quand, g)
ajouter(crete(filtrer(crisse, bas(3800, 1)), .042), .55, 2.0)

# ---------- la boîte à musique : elle ralentit, se tait au milieu de l'air, repart à l'envers
def lame(f, d=5.):
    k = tps(d); pleure = 1 + .007 * np.sin(2 * np.pi * .7 * k + rg.uniform(0, 6)) + .0016 * np.sin(2 * np.pi * 6.3 * k); ph = 2 * np.pi * np.cumsum(f * pleure) / F
    return (np.sin(ph) * np.exp(-k * 1.3) + .38 * np.sin(2.76 * ph) * np.exp(-k * 4) + .13 * np.sin(5.4 * ph) * np.exp(-k * 11)) * np.minimum(1, k * 700)
MI, FA, SOL, LAb, SI, DO, REb = 329.6, 349.2, 392., 415.3, 493.9, 523.3, 554.4
boite = np.zeros(N)
def air(debut, notes, pas, freine):
    o, p = debut, pas
    for f in notes:
        if f: poser(boite, lame(f * rg.uniform(.988, 1.010)), o + rg.uniform(-.02, .03), rg.uniform(.6, 1.))
        o += p; p *= freine
air(26.5, (DO, SI, LAb, 0, MI, FA, MI), .62, 1.13)
air(56.0, (DO, SI, LAb, SOL, LAb, MI, REb / 2), .74, 1.17)
for k, f in enumerate((MI, LAb, SI, DO)): poser(boite, lame(f * .985, 3.2)[::-1], 78 + k * 1.3, .55)
air(98.0, (DO, 0, SI, 0, 0, LAb * .97), .95, 1.12)
ajouter(crete(filtrer(boite, bas(2100, 1)), .075), .3, 1.7)

# ---------- quand la machine cale : un cœur, tout bas, et quelque chose qui respire avec toi
coeur = np.zeros(N)
for a, b in ((23.5, 32), (51.5, 56), (79.5, 88), (107.5, 112)):
    o = a
    while o < b: poser(coeur, choc_(46, .35), o, 1.); poser(coeur, choc_(41, .35), o + .23, .7); o += 1.18
ajouter(crete(filtrer(coeur, bas(240)), .16), 0, .1)
souffle = np.zeros(N)
for a, n in ((24.6, 2), (80.8, 2), (52.4, 1)):
    for k in range(n):
        d = 1.5; s = np.convolve(rg.standard_normal(int(d * F)), np.ones(3) / 3, 'same') * np.sin(np.pi * tps(d) / d) ** 2; poser(souffle, s, a + 3.4 * k, .8); d = 1.9; s = rg.standard_normal(int(d * F)) * np.sin(np.pi * tps(d) / d) ** 1.5; poser(souffle, s, a + 3.4 * k + 1.6, 1.)
ajouter(crete(filtrer(souffle, bande(780, 1.6)), .030), .7, .25)
grond = filtrer(bruit(), bande(48, 3)) * (bosse(38, 9) + bosse(70, 8) + bosse(103, 7)); ajouter(crete(grond, .14), 0, .3)          # un convoi, sous le plancher

# ---------- la pièce : un écho long et sombre, différent à gauche et à droite
def piece():
    k = tps(6.5); r = np.zeros(N); r[:len(k)] = rg.standard_normal(len(k)) * np.exp(-k * 1.05) * np.minimum(1, k * 40); return np.fft.rfft(r) * bas(1500, 1) * haut(80) / np.sqrt(F * .45)
S = np.fft.rfft(salle); gauche += np.fft.irfft(S * piece(), N) * .60; droite += np.fft.irfft(S * piece(), N) * .60
x = np.stack([filtrer(c, haut(26)) for c in (gauche, droite)], 1); x /= np.abs(x).max(); x = np.tanh(x * 1.7) / np.tanh(1.7) * .84
if __name__ == '__main__':
    marge = F                                             # une seconde de plus de chaque côté, pour que la boucle ignore le silence ajouté par la compression
    y = np.concatenate([x[-marge:], x, x[:marge]]); print(f'boucle {DUREE:.1f} s, niveau {20 * np.log10(np.sqrt((x ** 2).mean())):.1f} dB')
    with wave.open(sys.argv[1], 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(F); w.writeframes((y * 32767).astype('<i2').tobytes())
