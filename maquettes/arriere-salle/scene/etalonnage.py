# etalonnage des couleurs et decoupe des calques -> ../images
import numpy as np, json
from PIL import Image, ImageFilter
O='out/'; I=json.load(open('info.json')); D='../images/'; import os; os.makedirs(D,exist_ok=True)
def L(n): return np.asarray(Image.open(O+n+'.png').convert('RGBA'),np.float32)/255
def grade(a):
    c=a[...,:3]; l=(c@np.array([.3,.59,.11],np.float32))[...,None]; c=l+(c-l)*.88; c=1-np.exp(-c*1.45); c=np.clip(c,0,1)**1.24*1.06
    c=c*np.array([1.03,1.0,.90])+np.array([.004,.006,.003]); return np.concatenate([np.clip(c,0,1),a[...,3:]],-1)
def sv(a,n,q=84): Image.fromarray((np.clip(a,0,1)*255+.5).astype('uint8')).save(D+n+'.webp',quality=96 if a.shape[1]>400 else 92,method=5); print(n,a.shape,os.path.getsize(D+n+'.webp')//1024,'KB')
r=grade(L('room'))
from scipy.ndimage import gaussian_filter as gf
lum=r[...,1]; bl=np.stack([gf(np.where(lum>.55,r[...,i],0),9)*.5+gf(np.where(lum>.55,r[...,i],0),46)*.75+gf(np.where(lum>.55,r[...,i],0),130)*.55 for i in range(3)],-1); r[...,:3]=1-(1-r[...,:3])*(1-np.clip(bl*np.array([1,.86,.6]),0,1)); sv(r[...,:3],'room'); sv(grade(L('man')),'man'); tb=grade(L('table')); sv(tb,'table')
ro=L('rotor'); n=ro.shape[0]; y,x=np.mgrid[0:n,0:n]; d=np.hypot(x-n/2+.5,y-n/2+.5)/(n/2); ro=grade(ro); ro[...,3]=np.clip((.995-d)*n/3,0,1); sv(ro,'rotor',88)
sh=L('shade'); l=sh[...,:3].mean(-1); q=np.array(I['rotor'])*sh.shape[1]/1280; k=sh.shape[1]/1280
s1=np.array([[-1,1],[1,1],[1,-1],[-1,-1]],float)
def hom(src,dst):
    A=[]
    for (u,v),(X,Y) in zip(src,dst): A+= [[u,v,1,0,0,0,-u*X,-v*X],[0,0,0,u,v,1,-u*Y,-v*Y]]
    h=np.linalg.solve(np.array(A),np.array(dst,float).ravel()); return np.append(h,1).reshape(3,3)
H=hom(s1,I['rotor']); Hi=np.linalg.inv(H); yy,xx=np.mgrid[0:sh.shape[0],0:sh.shape[1]]/k; p=np.stack([xx,yy,np.ones_like(xx)],-1)@Hi.T; rad=np.hypot(p[...,0]/p[...,2],p[...,1]/p[...,2])
mx=np.percentile(l[rad<.95],97); a=1-np.clip(l/mx,0,1)**.8; a*=np.clip((1.0-rad)*60,0,1); o=np.zeros(sh.shape,np.float32); o[...,3]=a; sv(o,'shade',80)
m=grade(L('molar')); m[...,:3]*=1; sv(m,'molar',90)
# yeux
f=[grade(L(f'eye{i}')) for i in range(12)]+[grade(L('lid0')),grade(L('lid1'))]; h,w=f[0].shape[:2]; yy,xx=np.mgrid[0:h,0:w]; ed=np.minimum.reduce([xx,w-1-xx,yy,h-1-yy])/14
for g in f: g[...,3]=np.clip(ed,0,1)
sv(np.concatenate(f,1),'eyes',88)
# plaques allumees
def lit(img,x0,y0,boxes):
    for name,(cx,cy,hw,hh) in boxes.items():
        k=1.25; X0,Y0,X1,Y1=[int(round(v)) for v in((cx-hw-x0)*k,(cy-hh-y0)*k,(cx+hw-x0)*k,(cy+hh-y0)*k)]; X0=max(X0,0);Y0=max(Y0,0); c=img[Y0:Y1,X0:X1].copy(); h,w=c.shape[:2]; yy,xx=np.mgrid[0:h,0:w]; c[...,3]*=np.clip(np.minimum.reduce([xx,w-1-xx,yy,h-1-yy])/7,0,1); sv(c,name,86)
B=[(x,y,95 if x>100 else 77,25) for x,y in I['bets']]; Bx={f'b{i}':b for i,b in enumerate(B)}
Sx={f's{i}':(x,y,33,25) for i,(x,y) in enumerate(I['stk'])}
lit(grade(L('litL')),40,470,Bx); lit(grade(L('litR')),1010,470,Sx|{'go':(I['go'][0]-2,I['go'][1]+2,95,46)})
g=np.random.default_rng(1).normal(0,1,(256,256)); g=.75*g+.6*np.asarray(Image.fromarray(g).filter(ImageFilter.GaussianBlur(1)) if False else (g+np.roll(g,1,0)+np.roll(g,1,1))/3); n=np.zeros((256,256,4)); n[...,:3]=(g>0)[...,None]; n[...,3]=np.clip(np.abs(g)*.055,0,.2); Image.fromarray((n*255).astype('uint8')).save(D+'grain.png')
json.dump({'H':H.tolist(),'B':B,'S':list(Sx.values()),'eye':[w,h]},open('geo.json','w'))
# apercu
base=Image.fromarray((r[...,:3]*255).astype('uint8')).convert('RGBA')
for z in('man','table'): base.alpha_composite(Image.open(D+z+'.webp').convert('RGBA'))
R=Image.open(D+'rotor.webp').convert('RGBA'); Hf=hom([(0,0),(R.width,0),(R.width,R.height),(0,R.height)],np.array(I['rotor'])*1.25); Z=np.linalg.inv(Hf); Z/=Z[2,2]; base.alpha_composite(R.transform((1600,1000),Image.PERSPECTIVE,Z.ravel()[:8].tolist(),Image.BICUBIC)); base.alpha_composite(Image.open(D+'shade.webp').convert('RGBA').resize((1600,1000)))
base.convert('RGB').resize((1280,800)).save('../apercu.png')
