# assemble ../index.html a partir des calques et des mesures de la scene
import json, numpy as np
from PIL import Image
G=json.load(open('geo.json')); I=json.load(open('info.json')); K=1.25  # images calculees en 1600 px pour une scene de 1280
IMG='images/'; EW,EH=G['eye'][0]/K,G['eye'][1]/K; ex,ey=545,95
def hom(src,dst):
    A=[]
    for (u,v),(X,Y) in zip(src,dst): A+=[[u,v,1,0,0,0,-u*X,-v*X],[0,0,0,u,v,1,-u*Y,-v*Y]]
    return np.append(np.linalg.solve(np.array(A,float),np.array(dst,float).ravel()),1).reshape(3,3)
def m3(w,h,q):
    a=hom([(0,0),(w,0),(w,h),(0,h)],q); c=[a[0,0],a[1,0],0,a[2,0],a[0,1],a[1,1],0,a[2,1],0,0,1,0,a[0,2],a[1,2],0,a[2,2]]
    return 'matrix3d('+','.join(f'{x:.8f}'.rstrip('0').rstrip('.') for x in c)+')'
def calque(n,alt=''): return f'<img class="calque" src="{IMG}{n}.webp" alt="{alt}">'
def allume(id,n,cx,cy,hw,hh,xmin=0):
    w,h=[v/K for v in Image.open(f'../images/{n}.webp').size]
    return f'<img id="{id}" class="allume" src="{IMG}{n}.webp" alt="" style="left:{max(cx-hw,xmin):.1f}px;top:{cy-hh:.1f}px;width:{w:.1f}px;height:{h:.1f}px">'
def bouton(attr,nom,cx,cy,hw,hh): return f'<button type="button" {attr} aria-label="{nom}" style="left:{cx-hw:.0f}px;top:{cy-hh:.0f}px;width:{2*hw:.0f}px;height:{2*hh:.0f}px"></button>'
paris=['rouge','noir','pair','impair','vert']; mises=[5,10,25]; gx,gy=I['go']
lum='\n'.join([allume(f'pari-{k}',f'b{i}',*G['B'][i],xmin=40) for i,k in enumerate(paris)]+[allume(f'mise-{k}',f's{i}',*G['S'][i]) for i,k in enumerate(mises)]+[allume('lancer-allume','go',gx-2,gy+2,95,46)])
rang=sorted(range(5),key=lambda i:G['B'][i][1])  # de haut en bas sur la table
bp='\n'.join(bouton(f'data-pari="{paris[i]}"',paris[i].capitalize(),*G['B'][i][:2],82,20.5) for i in rang)
bm='\n'.join(bouton(f'data-mise="{k}"',f'Miser {k}',*G['S'][i][:2],30,23) for i,k in enumerate(mises))
geo=json.dumps({'oeil':round(EW,1),'H':[[round(v,6) for v in r] for r in G['H']]})
oeil=f'left:{ex}px;top:{ey}px;width:{EW:.1f}px;height:{EH:.1f}px'
open('../index.html','w').write(f'''<!doctype html>
<!-- Page produite par scene/page.py : modifier ce fichier-là, pas celui-ci. -->
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Arrière-salle, maquette</title>
<style>
@font-face{{font-family:"Special Elite";src:url(polices/special-elite-latin-400-normal.woff2) format("woff2")}}
body{{margin:0;height:100vh;overflow:hidden;background:#030302}}
#scene{{position:absolute;left:50%;top:50%;width:1280px;height:800px;overflow:hidden;color:#c9bd93;font-family:"Special Elite","Courier New",monospace}}
#scene *{{box-sizing:border-box}}
#scene img,.pose{{position:absolute;pointer-events:none;user-select:none}}
.calque,.plein{{left:0;top:0;width:1280px;height:800px}}
#croupier{{transform-origin:620px 345px;transition:transform 1.4s cubic-bezier(.3,0,.2,1)}}
.oeil{{{oeil};background:url({IMG}eyes.webp) 0 0/{14*EW:.1f}px {EH:.1f}px no-repeat}}
.ferme{{background-position:{-12*EW:.1f}px 0;opacity:0}}
#paupiere{{transition:opacity .25s}}
#clin{{animation:clin 6.5s steps(1) infinite}}
#resultat{{left:518px;top:78px;width:204px;height:158px;display:grid;place-items:center;opacity:0;transition:opacity .5s .2s;font-size:88px;line-height:1;color:#ffd9a8;text-shadow:0 0 6px #ff5a26,0 0 22px #d4200c,0 0 48px #a3170d}}
#plateau{{left:0;top:0;width:1000px;height:1000px;transform-origin:0 0;transform:{m3(1000,1000,I['rotor'])}}}
#roue{{left:0;top:0;width:1000px;height:1000px;will-change:transform}}
.allume{{opacity:0;transition:opacity .15s}}
#bille{{left:0;top:0}}
#bille i{{position:absolute}}
#ombre{{left:-23px;top:-4px;width:48px;height:20px;background:radial-gradient(closest-side,rgba(0,0,0,.85),transparent)}}
#dent{{left:-32px;top:-42px;width:64px;height:64px;background:url({IMG}molar.webp) 0 0/768px 64px}}
#ecran{{left:0;top:0;width:320px;height:104px;padding:6px 22px 0;display:flex;align-items:center;justify-content:space-between;transform-origin:0 0;transform:{m3(320,104,I['scr'])};font-size:30px;color:#a9d68a;text-shadow:0 0 10px #4f9a35,0 0 26px #2f6a1f}}
#credits{{font-size:68px;line-height:1}}
#noir{{background:#010100;opacity:0;animation:noir 13s steps(1) infinite}}
#vignette{{background:radial-gradient(ellipse 84% 84% at 50% 54%,rgba(1,1,0,0) 52%,rgba(1,1,0,.8) 100%)}}
#grain{{background:url({IMG}grain.png);animation:grain 1s steps(1) infinite}}
h1{{left:40px;top:38px;margin:0;font-size:34px;line-height:1;font-weight:400;text-shadow:0 0 1px #c9bd93,0 2px 10px #000}}
#replique{{left:40px;top:84px;width:300px;margin:0;font-size:22px;line-height:1.35;color:#e0d4a8;text-shadow:0 0 6px #000,0 0 14px #000}}
#tirages{{left:1040px;top:716px;width:200px;display:flex;justify-content:space-between;font-size:22px;line-height:1;text-shadow:0 0 8px #000}}
button{{position:absolute;padding:0;border:0;border-radius:6px;background:transparent;cursor:pointer}}
button:hover{{box-shadow:0 0 26px 4px rgba(255,190,110,.22)}}
button:focus-visible{{outline:3px solid #f0e2b4;outline-offset:2px}}
@keyframes noir{{0%,100%{{opacity:0}}38%{{opacity:.42}}40%{{opacity:0}}74%{{opacity:.3}}77%{{opacity:.68}}82%{{opacity:0}}}}
@keyframes clin{{0%,100%{{opacity:0}}55%{{opacity:1}}57%{{opacity:0}}}}
@keyframes grain{{0%{{background-position:0 0}}20%{{background-position:90px 40px}}40%{{background-position:30px 170px}}60%{{background-position:200px 110px}}80%{{background-position:140px 220px}}}}
@media (prefers-reduced-motion:reduce){{#noir,#clin,#grain{{animation:none}}.allume,#croupier{{transition:none}}}}
</style>
</head>
<body>
<main id="scene">
{calque('room','Une arrière-salle insalubre, une silhouette dans une porte rouge')}
<div id="croupier" class="pose plein">
{calque('man','Un croupier dont la tête est une vieille télévision remplie de chair, avec un œil')}
<div id="oeil" class="pose oeil"></div>
<div id="clin" class="pose oeil ferme"></div>
<div id="paupiere" class="pose oeil ferme"></div>
<div id="resultat" class="pose"></div>
</div>
{calque('table','Des mains osseuses agrippées au bord d’une roulette rouillée')}
<div id="plateau" class="pose"><img id="roue" src="{IMG}rotor.webp" alt=""></div>
{calque('shade')}
{lum}
<div id="bille" class="pose"><i id="ombre"></i><i id="dent"></i></div>
<div id="ecran" class="pose"><span>Crédits</span><span id="credits"></span></div>
<div id="noir" class="pose plein"></div>
<div id="vignette" class="pose plein"></div>
<div id="grain" class="pose plein"></div>
<h1 class="pose">Arrière-salle</h1>
<p id="replique" class="pose" aria-live="polite"></p>
<div id="tirages" class="pose" aria-label="Derniers tirages"></div>
<div role="group" aria-label="Pari">
{bp}
</div>
<div role="group" aria-label="Mise">
{bm}
</div>
{bouton('id="lancer"','Lancer',gx,gy+1,90,43)}
</main>
<script>const GEO={geo};</script>
<script src="jeu.js"></script>
</body>
</html>
''')
