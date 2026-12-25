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
# etiquettes
def label(txt,w,h,size,name,seed,font='rock-salt',bg=(190,172,118),ink=(18,12,7)):
    im=Image.new('RGB',(w,h),bg); ImageDraw.Draw(im).text((w/2,h/2),txt,font=ImageFont.truetype(F+font+'.ttf',size),fill=ink,anchor='mm',stroke_width=6 if font=='rock-salt' else 1,stroke_fill=ink)
    n=max(w,h); g=fbm(n,5,7,seed)[:h,:w,None]; a=np.asarray(im,np.float32)/255*(.6+g*.6)
    e=np.minimum.reduce([*np.meshgrid(np.minimum(np.arange(w),w-1-np.arange(w)),np.minimum(np.arange(h),h-1-np.arange(h)))])[...,None]
    a*=np.clip(.35+e/40+g*.3,0,1); s=np.clip((fbm(n,4,6,seed+9)[:h,:w,None]-.74)*6,0,.6); a=a*(1-s)+np.array([.17,.035,.015])*s
    Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).save(name)
for i,t in enumerate(['Rouge','Noir','Pair','Impair','Vert']): label(t,512,256,118 if i!=3 else 100,f'lab{i}.png',30+i)
for i,t in enumerate(['5','10','25']): label(t,256,256,120,f'st{i}.png',50+i)
label('LANCER',768,300,150,'go.png',77,'saira-stencil-one',(120,16,9),(232,214,170))
