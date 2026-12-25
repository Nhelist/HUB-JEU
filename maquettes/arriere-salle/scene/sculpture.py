# sculptures organiques : champs de distance -> maillages
import numpy as np, sys
from skimage.measure import marching_cubes
from scipy.ndimage import map_coordinates, gaussian_filter
V=np.random.default_rng(3).random((48,48,48)).astype(np.float32)-.5
def ns(p,f): return map_coordinates(V,[p[...,i]*f+7.3*i for i in range(3)],order=1,mode='wrap')
def fb(p,f,o=4): return sum(ns(p,f*2**i)*.5**i for i in range(o))
def cap(p,a,b,ra,rb):
    a,b=np.array(a,np.float32),np.array(b,np.float32); d=b-a; t=np.clip(((p-a)@d)/(d@d),0,1)
    return np.linalg.norm(p-a-t[...,None]*d,axis=-1)-(ra+(rb-ra)*t)
def ell(p,c,r): q=(p-np.array(c,np.float32))/np.array(r,np.float32); return (np.linalg.norm(q,axis=-1)-1)*min(r)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def box(p,c,h,r): q=np.abs(p-np.array(c,np.float32))-np.array(h,np.float32)+r; return np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-r
def mesh(name,fn,lo,hi,v):
    ax=[np.arange(l,h,v,dtype=np.float32) for l,h in zip(lo,hi)]; p=np.stack(np.meshgrid(*ax,indexing='ij'),-1)
    d=np.concatenate([fn(q) for q in np.array_split(p,8)],0); vs,fs,_,_=marching_cubes(d,0,spacing=(v,)*3)
    np.savez(f'm_{name}.npz',v=vs+np.array(lo),f=fs[:,::-1]); print(name,len(vs))
P=lambda r,a,z:np.array([r*np.sin(np.radians(a)),r*np.cos(np.radians(a)),z])
# main droite (x>0) agrippee au bord de la roue ; l'autre est son miroir
wr=np.array([1.30,1.42,.40]); K=[np.array(k) for k in([.80,1.24,.45],[.93,1.13,.48],[1.05,1.02,.46],[1.15,.90,.41])]
tips=[P(1.05,24,.20),P(1.03,36,.20),P(1.04,48,.20),P(1.07,60,.20)]
FG=[]
for k,t in zip(K,tips):
    d=t-k; m1=k+d*.30+np.array([.0,.0,.17]); m2=k+d*.78+np.array([0,0,.12]); FG.append((k,m1,m2,t))
th=(np.array([1.22,1.06,.38]),np.array([1.36,.86,.36]),np.array([1.33,.66,.27]),np.array([1.21,.52,.19]))
def hand(p):
    d=ell(p,(1.10,1.20,.40),(.20,.20,.075)); 
    for k in K: d=smin(d,cap(p,wr,k,.075,.05),.06)
    d=smin(d,cap(p,wr,wr+np.array([.22,.40,.16]),.085,.12),.06)
    for i,(k,a,b,t) in enumerate(FG):
        w=1-.08*abs(i-1.3)
        f=cap(p,k,a,.050*w,.034*w); f=smin(f,cap(p,a,b,.036*w,.027*w),.012); f=smin(f,cap(p,b,t,.029*w,.021*w),.010)
        for j,r in((k,.056),(a,.045),(b,.036)): f=smin(f,np.linalg.norm(p-j.astype(np.float32),axis=-1)-r*w,.022)
        d=smin(d,f,.022); tn=cap(p,k+[0,0,.03],wr+[(-.05+.03*i),-.02,.065],.012,.010); d=smin(d,tn,.03)
    f=cap(p,th[0],th[1],.058,.042); f=smin(f,cap(p,th[1],th[2],.041,.034),.014); f=smin(f,cap(p,th[2],th[3],.034,.024),.012)
    for j,r in((th[1],.050),(th[2],.043)): f=smin(f,np.linalg.norm(p-j.astype(np.float32),axis=-1)-r,.02)
    d=smin(d,f,.05)
    vein=np.abs(ns(p,5.5)); d=d-.010*np.exp(-(vein/.022)**2)*np.clip((p[...,2]-.36)*12,0,1)
    return d+.016*fb(p,14,3)
def nails(p):
    d=np.full(p.shape[:-1],9.,np.float32)
    for k,a,b,t in FG+[th]:
        u=(t-b)/np.linalg.norm(t-b); d=np.minimum(d,cap(p,t-u*.012+[0,0,.013],t+u*.05+[0,0,-.012],.017,.007))
    return d+.005*fb(p,20,2)
TV=(0,1.95,1.32)
def tv(p):
    q=p+.03*np.stack([ns(p,2.2),ns(p+3,2.2),ns(p+6,2.2)],-1)
    d=box(q,TV,(.62,.40,.47),.07); d=np.maximum(d,-box(q,(-.09,1.62,1.33),(.455,.44,.365),.10))
    d=smin(d,np.maximum(box(q,(-.09,1.53,1.33),(.50,.045,.41),.10),-box(q,(-.09,1.6,1.33),(.450,.6,.360),.10)),.02)
    for z in(1.60,1.42): d=smin(d,cap(q,(.50,1.60,z),(.50,1.49,z),.052,.045),.01)
    for i in range(7): d=np.maximum(d,-box(q,(.50,1.54,1.24-.042*i),(.062,.03,.009),.004))
    return d+.012*fb(p,9,4)-.03*np.clip(-ns(p,1.6)-.3,0,1)
def coat(p):
    q=p.copy(); q[...,0]=np.abs(q[...,0])
    d=ell(q,(0,2.10,.28),(.80,.40,.62)); d=smin(d,cap(q,(.30,2.10,.70),(.92,2.02,.60),.21,.20),.18)
    d=smin(d,cap(q,(.92,2.02,.60),(1.52,1.86,.52),.20,.155),.10); d=smin(d,cap(q,(1.52,1.86,.52),(1.36,1.56,.45),.155,.125),.08)
    d=np.maximum(d,-cap(q,(1.42,1.70,.47),(1.30,1.42,.40),.02,.108))
    v=np.maximum(q[...,0]-(p[...,2]-.12)*.34,p[...,1]-1.86); d=np.maximum(d,-np.maximum(v,-(p[...,2]-.12))) 
    fold=np.sin(q[...,0]*17+q[...,2]*9+7*ns(p,2.5)*2)*.5+np.sin(q[...,2]*21-q[...,0]*11+9*ns(p+5,2)*2)*.35
    return d+.022*fold*np.clip(.4+2*ns(p,1.5),0,1)+.03*fb(p,5,4)
def shirt(p): 
    d=ell(p,(0,2.10,.28),(.60,.375,.60)); return d+.020*np.sin(p[...,0]*30+8*ns(p,3))*.6+.02*fb(p,6,4)
def tie(p):
    q=p*np.array([1,1,1],np.float32); d=ell(q,(.015,1.735,.70),(.055,.05,.05)); d=smin(d,ell(q,(.0,1.70,.36),(.085,.035,.36)),.02); return d+.012*fb(p,9,3)
def neck(p):
    d=np.full(p.shape[:-1],9.,np.float32); r=np.random.default_rng(8)
    for i in range(13):
        a=r.uniform(0,6.28); x=np.array([.16*np.cos(a),2.0+.13*np.sin(a),.62]); y=np.array([.26*np.cos(a+.7),1.98+.15*np.sin(a+.7),.94]); m=(x+y)/2+[r.uniform(-.07,.07),-.05,-.02]; w=r.uniform(.018,.042)
        d=smin(d,smin(cap(p,x,m,w*1.2,w),cap(p,m,y,w,w*1.3),.02),.025)
    return d+.02*fb(p,9,4)
def molar(p):
    d=ell(p,(0,0,.10),(.50,.44,.34))
    for x in(-.24,.24):
        for y in(-.2,.2): d=smin(d,np.linalg.norm(p-np.array([x,y,.30],np.float32),axis=-1)-.20,.10)
    for x,y,tx,ty in((-.24,-.14,-.34,-.2),(.26,-.12,.32,-.22),(0,.2,.05,.3)): d=smin(d,cap(p,(x,y,-.1),(tx,ty,-.85),.20,.06),.10)
    return d+.05*fb(p,2.5,4)
def man(p):
    q=p-np.array([1.93,3.35,-.38],np.float32); d=ell(q-np.array([.02,0,0],np.float32),(0,0,1.66),(.13,.15,.185))
    d=smin(d,cap(q,(.01,0,1.5),(0,0,1.32),.065,.09),.06); d=smin(d,cap(q,(-.20,0,1.27),(.20,0,1.24),.10,.10),.12); d=smin(d,ell(q,(0,0,.85),(.25,.16,.55)),.14)
    for s in(-1,1): d=smin(d,smin(cap(q,(.24*s,0,1.22),(.31*s,-.02,.72),.075,.055),cap(q,(.31*s,-.02,.72),(.29*s,-.08,.15),.055,.04),.03),.05)
    d=smin(d,cap(q,(0,0,.6),(0,0,-.6),.24,.26),.1)
    return d+.045*fb(p,3.5,4)
J={'hand':(hand,(.60,.35,.06),(1.75,2.0,.80),.0075),'nails':(nails,(.35,.35,.08),(1.5,1.3,.42),.005),'tv':(tv,(-.75,1.40,.75),(.75,2.45,1.90),.011),
'coat':(coat,(-1.85,1.3,-.1),(1.85,2.65,1.05),.018),'shirt':(shirt,(-.62,1.65,.0),(.62,2.2,.92),.014),'tie':(tie,(-.12,1.6,.0),(.14,1.85,.80),.008),'neck':(neck,(-.4,1.7,.55),(.4,2.25,1.0),.009),'molar':(molar,(-.7,-.7,-1.1),(.7,.7,.7),.022),'man':(man,(1.35,3.0,-.9),(2.55,3.7,1.6),.02)}
for n in sys.argv[1:]: mesh(n,*J[n])
