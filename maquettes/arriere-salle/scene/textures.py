# textures peintes : roue, etiquettes, sang
import numpy as np, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
rng=np.random.default_rng(5)
def fbm(n,base=4,octs=6,seed=0):
    r=np.random.default_rng(seed); o=np.zeros((n,n),np.float32); a=1
    for i in range(octs):
        k=min(n,base*2**i)+3; g=r.random((k,k)).astype(np.float32)
        z=zoom(g,n/(k-3)+.01,order=3)[:n,:n]; o+=a*(z-.5); a*=.55
    return (o-o.min())/(o.max()-o.min())
def warp(a,s,seed):
    n=a.shape[0]; dx=(fbm(n,6,4,seed)-.5)*s; dy=(fbm(n,6,4,seed+1)-.5)*s
    y,x=np.mgrid[0:n,0:n]; return map_coordinates(a,[np.clip(y+dy,0,n-1),np.clip(x+dx,0,n-1)],order=1)
F='polices/'
N=[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26]
RED={1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36}
S=2048; C=S/2; U=S/2/1.0   # disque de rayon 1.0
im=Image.new('RGB',(S,S),(30,24,17)); d=ImageDraw.Draw(im); st=360/37
for i,n in enumerate(N):
    c=(58,72,30) if n==0 else (118,20,12) if n in RED else (24,20,15)
    d.pieslice([C-U*.99,C-U*.99,C+U*.99,C+U*.99],-90+(i-.5)*st,-90+(i+.5)*st,fill=c)
d.ellipse([C-U*.7,C-U*.7,C+U*.7,C+U*.7],fill=(46,33,20))
f=ImageFont.truetype(F+'saira-stencil-one.ttf',118); mask=Image.new('L',(S,S),0)
for i,n in enumerate(N):
    t=Image.new('L',(240,240),0); ImageDraw.Draw(t).text((120,120),str(n),font=f,fill=255,anchor='mm')
    t=t.rotate(-i*st,resample=Image.BICUBIC); a=math.radians(i*st); r=U*.875
    mask.paste(255,(int(C+r*math.sin(a)-120),int(C-r*math.cos(a)-120)),t)
m=warp(np.asarray(mask,np.float32)/255,9,70); wear=fbm(S,24,5,3)
m=gaussian_filter(m,1.3)*np.clip((wear-.27)*7,.62,1)
a=np.asarray(im,np.float32)/255; a=a*(1-m[...,None]*.92)+np.array([.86,.78,.55])*m[...,None]*.92
g=fbm(S,8,7,9)[...,None]; a*=.55+.75*g
rust=np.clip((fbm(S,14,7,21)-.66)*7,0,.6)[...,None]; a=a*(1-rust)+np.array([.21,.085,.03])*(.5+g)*rust
Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).save('rotor_tex.png')
# sang : masque organique
B=1024; b=np.zeros((B,B),np.float32); y,x=np.mgrid[0:B,0:B]/B
for cx,cy,r in[(.72,.30,.075),(.79,.27,.04),(.24,.62,.05),(.60,.86,.045),(.18,.25,.06)]: b=np.maximum(b,1-np.hypot((x-cx),(y-cy)*1.2)/r/1.6)
for _ in range(260):
    k=rng.integers(0,3); cx,cy=[(.72,.3),(.24,.62),(.6,.86)][k]; q=rng.normal(0,.075,2); r=rng.uniform(.0012,.006); b=np.maximum(b,1.2-np.hypot(x-cx-q[0],y-cy-q[1])/r/1.4)
b=warp(b,70,40)+ (fbm(B,20,5,8)-.5)*.5
Image.fromarray((np.clip((b-.42)*7,0,1)*255).astype('uint8')).save('blood.png')
