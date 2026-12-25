# scene 3D : piece, croupier, table, roue. Un calcul par couche (p=man|room|table|rotor|shade|eye|molar)
import bpy, numpy as np, math, sys, time, json, os
D=os.path.dirname(os.path.abspath(__file__))+'/'
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view as w2c
A=dict(a.split('=') for a in sys.argv[1:]); PASS=A.get('p','all'); W=int(A.get('w',640)); SPP=int(A.get('s',32))
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; S.render.engine='CYCLES'; C=S.cycles; C.device='CPU'; C.samples=SPP; C.use_adaptive_sampling=True; C.adaptive_threshold=.02
C.use_denoising=True; C.max_bounces=5; C.diffuse_bounces=3; C.glossy_bounces=3; C.transmission_bounces=2; C.caustics_reflective=C.caustics_refractive=False; C.sample_clamp_indirect=3
S.render.resolution_x=W; S.render.resolution_y=W*800//1280; S.view_settings.view_transform='Standard'; S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'
if 't' in A: S.render.threads_mode='FIXED'; S.render.threads=int(A['t'])
wd=bpy.data.worlds.new('w'); S.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.02,.03,.022,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.25; wd.cycles_visibility.camera=False
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera=cam
cam.location=(0,-4.35,3.0); cam.rotation_euler=(Vector((0,.62,.60))-cam.location).to_track_quat('-Z','Y').to_euler(); cam.data.angle=math.radians(50)
G={'room':[],'man':[],'table':[]}
def link(o,g): S.collection.objects.link(o); G[g].append(o); return o
# ---- matieres
def mat(name,cols,scale=3,rough=(.5,.9),bump=.4,metal=0,dirt=.6,sss=0,dirtc=(.012,.009,.005),img=None,imgmap=None,blood=False,coat=0,pores=0,emit=0,rust=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; n=nt.nodes; L=nt.links.new; b=n['Principled BSDF']
    tc=n.new('ShaderNodeTexCoord').outputs['Object']
    def noise(sc,det=8,dist=0,rgh=.6):
        x=n.new('ShaderNodeTexNoise'); L(tc,x.inputs['Vector']); x.inputs['Scale'].default_value=sc; x.inputs['Detail'].default_value=det; x.inputs['Distortion'].default_value=dist; x.inputs['Roughness'].default_value=rgh; return x.outputs[0]
    def ramp(f,lo,hi,c0=(0,0,0),c1=(1,1,1)):
        r=n.new('ShaderNodeValToRGB'); L(f,r.inputs[0]); e=r.color_ramp.elements; e[0].position=lo; e[1].position=hi; e[0].color=(*c0,1); e[1].color=(*c1,1); return r.outputs[0]
    def mix(f,a,c,mode='MIX'):
        x=n.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type=mode
        for s,v in((0,f),(6,a),(7,c)):
            if hasattr(v,'links') or hasattr(v,'is_linked'): L(v,x.inputs[s])
            else: x.inputs[s].default_value=v if s==0 else (*v,1)
        return x.outputs[2]
    n1=noise(scale,9,.6); col=ramp(n1,.32,.68,cols[0],cols[1])
    if len(cols)>2: col=mix(ramp(noise(scale*.45,7,1.5),.5,.62),col,cols[2])
    if img:
        t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(img); 
        if imgmap=='uv': pass
        L(n.new('ShaderNodeTexCoord').outputs['UV'],t.inputs[0]); col=mix(.35,t.outputs[0],mix(1,t.outputs[0],ramp(n1,.2,.6,(.25,.25,.25),(1,1,1)),'MULTIPLY'))
    if rust: col=mix(ramp(noise(scale*1.3,10,2,.7),.62-rust*.2,.70-rust*.2),col,ramp(noise(scale*6,8),.3,.7,(.035,.012,.005),(.19,.065,.018)))
    d=ramp(noise(scale*.8,10,1.2,.72),.40,.66); 
    dm=n.new('ShaderNodeMath'); dm.operation='MULTIPLY'; L(d,dm.inputs[0]); dm.inputs[1].default_value=dirt; col=mix(dm.outputs[0],col,dirtc)
    rg=n.new('ShaderNodeMapRange'); L(noise(scale*2.2,8),rg.inputs[0]); rg.inputs[1].default_value=.3; rg.inputs[2].default_value=.7; rg.inputs[3].default_value=rough[0]; rg.inputs[4].default_value=rough[1]; ro=rg.outputs[0]
    if blood:
        t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(D+'blood.png'); t.image.colorspace_settings.name='Non-Color'; mp=n.new('ShaderNodeMapping'); L(tc,mp.inputs[0]); mp.inputs['Scale'].default_value=(.21,.30,1); mp.inputs['Location'].default_value=(.5,.52,0); L(mp.outputs[0],t.inputs[0])
        col=mix(t.outputs[0],col,(.075,.004,.002)); x=n.new('ShaderNodeMix'); L(t.outputs[0],x.inputs[0]); L(ro,x.inputs[2]); x.inputs[3].default_value=.16; ro=x.outputs[0]
    L(col,b.inputs['Base Color']); L(ro,b.inputs['Roughness']); b.inputs['Metallic'].default_value=metal
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.06,.02,.01); b.inputs['Subsurface Scale'].default_value=.6
    if coat: b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.12
    h=noise(scale*5,12,.3,.68); bp=n.new('ShaderNodeBump'); L(h,bp.inputs['Height']); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.03; nr=bp.outputs[0]
    if pores:
        v=n.new('ShaderNodeTexVoronoi'); v.feature='DISTANCE_TO_EDGE'; L(tc,v.inputs['Vector']); v.inputs['Scale'].default_value=pores; b2=n.new('ShaderNodeBump'); L(v.outputs[0],b2.inputs['Height']); b2.inputs['Strength'].default_value=.35; b2.inputs['Distance'].default_value=.012; L(nr,b2.inputs['Normal']); nr=b2.outputs[0]
    L(nr,b.inputs['Normal'])
    if emit: b.inputs['Emission Strength'].default_value=emit; L(col,b.inputs['Emission Color'])
    return m
def glow(name,c,s):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(0,0,0,1); b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=s; return m
SK=mat('skin',[(.30,.25,.155),(.46,.40,.27),(.21,.105,.085)],5,(.32,.62),.55,dirt=.62,sss=.35,pores=42,dirtc=(.03,.016,.008))
FL=mat('flesh',[(.23,.06,.04),(.36,.15,.10),(.12,.02,.018)],7,(.12,.38),.6,dirt=.35,sss=.4,pores=26,coat=.6,dirtc=(.05,.004,.003))
NA=mat('nail',[(.05,.03,.015),(.13,.09,.04)],20,(.3,.5),.4,dirt=.7)
CO=mat('coat',[(.010,.010,.008),(.022,.021,.016)],6,(.45,.85),.5,dirt=.5)
SH=mat('shirt',[(.24,.21,.14),(.33,.30,.21),(.10,.03,.015)],4,(.7,.95),.4,dirt=.6,dirtc=(.05,.022,.01)); TI=mat('tie',[(.06,.006,.004),(.10,.012,.008)],8,(.5,.8),.4)
CB=mat('tv',[(.055,.058,.040),(.12,.12,.080)],3,(.30,.75),.5,dirt=.8,rust=.55)
WL=mat('wall',[(.085,.090,.062),(.155,.155,.105),(.045,.052,.034)],1.3,(.55,.95),.9,dirt=.85,rust=.25)
FE=mat('felt',[(.040,.052,.024),(.078,.088,.042),(.040,.030,.015)],2.2,(.75,1),.8,dirt=.75,blood=True)
WD=mat('wood',[(.05,.026,.012),(.11,.06,.027)],4,(.3,.7),.8,dirt=.6)
IR=mat('iron',[(.045,.040,.032),(.15,.13,.10)],5,(.28,.7),.7,metal=.6,dirt=.6,rust=.85)
BK=mat('black',[(.012,.011,.009),(.03,.027,.02)],6,(.3,.7),.5,dirt=.5)
TO=mat('tooth',[(.62,.52,.30),(.74,.66,.45),(.30,.17,.06)],1.6,(.12,.35),.3,dirt=.3,sss=.2,dirtc=(.10,.045,.015),coat=.5)
def obj(name,v,f,m,g,smooth=True):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in v],[],[tuple(map(int,x)) for x in f]); 
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    me.materials.append(m); me.update(); return link(bpy.data.objects.new(name,me),g)
def load(name,m,g,mx=False):
    d=np.load(D+f'm_{name}.npz'); v,f=d['v'].copy(),d['f']
    if name=='hand':
        from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
        e=np.concatenate([f[:,:2],f[:,1:]]); _,lb=cc(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(v),)*2),False); f=f[lb[f[:,0]]==np.bincount(lb).argmax()]
    if mx: v[:,0]*=-1; f=f[:,::-1]
    return obj(name+('L' if mx else ''),v,f,m,g)
def grid(fn,nu,nv):
    u,v=np.meshgrid(np.linspace(0,1,nu),np.linspace(0,1,nv)); p=fn(u,v).reshape(-1,3); i=np.arange(nu*nv).reshape(nv,nu)
    return p,np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4)
def cube(name,loc,dim,m,g,rot=(0,0,0),bev=.02):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot); o=bpy.context.object; o.scale=dim; o.name=name; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3; o.data.materials.append(m); G[g].append(o); return o
def cyl(a,b,r,m,g):
    a,b=Vector(a),Vector(b); bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=(b-a).length,location=(a+b)/2,rotation=(b-a).to_track_quat('Z','Y').to_euler(),vertices=40); o=bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth_by_angle(); G[g].append(o); return o
def curve(pts,r,m,g):
    c=bpy.data.curves.new('c','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=4; s=c.splines.new('NURBS'); s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts): p.co=(*q,1)
    s.use_endpoint_u=True; s.order_u=4; o=bpy.data.objects.new('c',c); c.materials.append(m); return link(o,g)
def fb2(x,y,f,seed=0,o=5):
    r=np.random.default_rng(seed); from scipy.ndimage import map_coordinates as mc; V=r.random((64,64))-.5; return sum(mc(V,[x*f*2**i+5,y*f*2**i+9],order=3,mode='wrap')*.5**i for i in range(o))
# ---- piece
def wall(u,v):
    x=-4.5+6.05*u; z=-2.6+6.4*v; n=fb2(x,z,1.1,1); chip=np.clip((n-.12)*14,0,1)*.045; crack=np.exp(-(fb2(x,z,.8,4)/.012)**2)*.03
    return np.stack([x,2.9+chip+crack-.05*fb2(x,z,2.5,2),z],-1)
obj('wall',*grid(wall,420,300),WL,'room'); cube('wtop',(3.05,2.95,2.80),(3.0,.16,1.9),WL,'room'); cube('wr',(3.55,2.95,0),(1.9,.16,5),WL,'room')
RD=bpy.data.materials.new('red'); RD.use_nodes=True; nt=RD.node_tree; e=nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(1,.035,.012,1); tc=nt.nodes.new('ShaderNodeTexCoord'); vm=nt.nodes.new('ShaderNodeVectorMath'); vm.operation='DISTANCE'; vm.inputs[1].default_value=(.15,0,.10); nt.links.new(tc.outputs['Object'],vm.inputs[0]); mr=nt.nodes.new('ShaderNodeMapRange'); mr.interpolation_type='SMOOTHSTEP'; mr.inputs[1].default_value=.1; mr.inputs[2].default_value=1.5; mr.inputs[3].default_value=.62; mr.inputs[4].default_value=.012; nt.links.new(vm.outputs['Value'],mr.inputs[0]); nt.links.new(mr.outputs[0],e.inputs[1]); nt.links.new(e.outputs[0],nt.nodes['Material Output'].inputs[0])
cube('redroom',(2.1,4.6,1.2),(3.2,.05,7),RD,'room'); load('man',BK,'room')
for x in(1.50,2.52): cube('jamb',(x,2.84,1.0),(.10,.20,5),WD,'room')
cube('lint',(2.0,2.84,1.86),(1.12,.20,.12),WD,'room')
cyl((-4,2.72,2.38),(1.3,2.72,2.38),.055,IR,'room'); cyl((-4,2.74,2.22),(-.9,2.74,2.22),.03,IR,'room'); cyl((-.9,2.74,2.22),(-.9,2.74,3.2),.03,IR,'room')
def chain(x,y,z0,n):
    for i in range(n):
        bpy.ops.mesh.primitive_torus_add(major_radius=.042,minor_radius=.012,location=(x+.006*math.sin(i),y,z0-i*.066),rotation=(math.pi/2,0,(i%2)*math.pi/2+.3)); o=bpy.context.object; o.scale=(.8,1,1); o.data.materials.append(IR); G['room'].append(o)
    z=z0-n*.066; curve([(x,y,z+.03),(x,y,z-.10),(x+.02,y-.04,z-.24),(x+.13,y-.06,z-.30),(x+.20,y-.06,z-.20),(x+.19,y-.05,z-.12)],.017,IR,'room')
chain(-1.72,2.45,2.9,24); chain(-1.45,2.6,2.9,17); chain(1.12,2.5,2.9,20)
BL=(-1.02,2.05,1.52); bpy.ops.mesh.primitive_uv_sphere_add(radius=.052,location=BL); o=bpy.context.object; o.scale=(1,1,1.3); o.data.materials.append(glow('bulb',(1,.80,.38),26)); G['room'].append(o); cyl((BL[0],BL[1],BL[2]+.06),(BL[0],BL[1],BL[2]+.16),.034,BK,'room'); cyl((BL[0],BL[1],BL[2]+.15),(BL[0]+.02,BL[1],3.4),.008,BK,'room')
# ---- croupier
load('tv',CB,'man'); load('coat',CO,'man'); load('shirt',SH,'man'); load('tie',TI,'man'); load('neck',FL,'man')
for i,(a,b) in enumerate([((-.35,1.75,.86),(-.50,1.98,.60)),((.10,1.75,.86),(.30,1.95,.62)),((.34,1.8,.87),(.42,1.95,.62))]): curve([a,(a[0]-.02,a[1]-.07,a[2]-.06),((a[0]+b[0])/2,(a[1]+b[1])/2-.10,.70),b],.017,BK,'man')
curve([(-.12,2.0,1.78),(-.2,2.0,2.0),(-.42,2.0,2.2),(-.5,2.02,2.5)],.008,IR,'man'); curve([(.05,2.0,1.78),(.16,2,2.0),(.22,2,2.1),(.40,2.02,2.18)],.008,IR,'man')
EC=Vector((-.09,1.80,1.33)); CL=float(A.get('lid',1))
def flesh(u,v):
    x=(u-.5)*1.02; z=(v-.5)*.84; r=np.hypot(x,z); a=np.arctan2(z,x)
    n=fb2(x+2,z+2,6,11); wr=np.sin(r*70+5*fb2(x,z,3,12)*3)*.010*np.clip((r-.17)*7,0,1)*np.clip((.42-r)*8,0,1); rd=np.sin(a*19+9*fb2(x,z,3,14))*.012*np.clip((r-.2)*8,0,1)
    base=1.70-.03*np.cos(x*3)+.05*n+wr+rd+.10*np.clip(r-.34,0,1); sp=1.80-np.sqrt(np.maximum(.252**2-r*r,0)); k=.05; h=np.clip(.5+.5*(sp-base)/k,0,1); y=sp+(base-sp)*h-k*h*(1-h)
    q=np.clip(1-(x/.205)**2,0,1)**.8; t=.22*x; up=(.140*q)*CL-.02*(1-CL)+t*.25; lo=-(.100*q)*CL-.02*(1-CL)+t*.25; m=np.minimum(up-z,z-lo)+.006*fb2(x,z,14,15); m=np.where(np.abs(x)<.205,m,-.05)
    y=y-.020*np.exp(-((m+.014)/.014)**2)-.010*np.exp(-((m+.055)/.012)**2)+.006*n
    y=np.where(m>0,y+np.clip(m*30,0,1)*.30,y)
    if CL<.3: y=y+.02*np.exp(-(m/.006)**2)
    return np.stack([x-.09,y,z+1.33],-1)
obj('flesh',*grid(flesh,430,340),FL,'man')
from PIL import Image, ImageDraw, ImageFilter
rg=np.random.default_rng(2); n=1024; im=Image.new('RGB',(n,n),(196,176,128)); d=ImageDraw.Draw(im)
def vein(x,y,a,w,l):
    for _ in range(l):
        a+=rg.normal(0,.28); nx,ny=x+9*math.cos(a),y+9*math.sin(a)
        if math.hypot(nx-512,ny-512)<215: return
        d.line([x,y,nx,ny],fill=(int(120+rg.integers(0,30)),18,10),width=max(1,int(w))); x,y=nx,ny; w*=.985
        if rg.random()<.09 and w>1.2: vein(x,y,a+rg.choice([-.7,.7]),w*.7,l//2)
for i in range(60): t=rg.uniform(0,6.28); vein(512+490*math.cos(t),512+490*math.sin(t),t+math.pi+rg.normal(0,.3),rg.uniform(2,6),46)
E=np.asarray(im.filter(ImageFilter.GaussianBlur(1.6)),np.float32)/255; y,x=np.mgrid[0:n,0:n]; x=x-512.;y=y-512.; r=np.hypot(x,y); t=np.arctan2(y,x)
E=E*(1-np.clip((r-250)/330,0,1)[...,None]*np.array([.25,.62,.66])); f=.5+.5*np.sin(t*70+5*np.sin(t*9)+r*.03); f=f*.5+.5*np.abs(np.sin(t*23+np.sin(r*.05)*1.5))
I=np.array([.20,.26,.10])*(.35+f[...,None]*1.0)+np.array([.26,.15,.03])*np.exp(-((r-95)/26)**2)[...,None]; I*=np.clip((205-r)/46,.06,1)[...,None]; I*=np.clip((r-66)/9,0,1)[...,None]
k=np.clip((208-r)/16,0,1)[...,None]; E=E*(1-k)+I*k; Image.fromarray((np.clip(E,0,1)*255).astype('uint8')[::-1]).save(D+'eye.png')
em=bpy.data.materials.new('eye'); em.use_nodes=True; nn=em.node_tree.nodes; ll=em.node_tree.links.new; ti=nn.new('ShaderNodeTexImage'); ti.image=bpy.data.images.load(D+'eye.png'); mp=nn.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1/.43,1/.43,1/.43); mp.inputs['Rotation'].default_value=(-math.pi/2,0,0); mp.inputs['Location'].default_value=(.5,.5,0)
ll(nn.new('ShaderNodeTexCoord').outputs['Object'],mp.inputs[0]); ll(mp.outputs[0],ti.inputs[0]); b=nn['Principled BSDF']; ll(ti.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.25; b.inputs['Coat Weight'].default_value=1; b.inputs['Coat Roughness'].default_value=.03; b.inputs['Subsurface Weight'].default_value=.15; b.inputs['Subsurface Radius'].default_value=(.04,.01,.006)
bpy.ops.mesh.primitive_uv_sphere_add(radius=.215,segments=96,ring_count=64,location=EC); EY=bpy.context.object; bpy.ops.object.shade_smooth(); EY.data.materials.append(em); G['man'].append(EY)
def gaze(gx,gz):
    d=Vector((gx,-1,gz)).normalized(); EY.rotation_euler=Vector((0,-1,0)).rotation_difference(d).to_euler()
gaze(float(A.get('gx',0)),float(A.get('gz',-.34)))
GL=bpy.data.materials.new('glass'); GL.use_nodes=True; b=GL.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(.02,.03,.02,1); b.inputs['Roughness'].default_value=.08; b.inputs['Alpha'].default_value=.30; b.inputs['Coat Weight'].default_value=1
pass
# ---- table
def felt(u,v):
    x=-3.6+7.2*u; y=-2.6+3.95*v; return np.stack([x,y,.012*fb2(x,y,1.2,21)+.006*fb2(x,y,6,22)],-1)
obj('felt',*grid(felt,420,240),FE,'table')
def edge(u,v):
    x=-3.6+7.2*u; a=v*math.pi*1.25-.3; n=fb2(x*.6,v*3,2,24)*.035; return np.stack([x,1.42-(.085+n)*np.cos(a),.02+(.085+n)*np.sin(a)],-1)
obj('edge',*grid(edge,500,40),WD,'table')
pr=np.array([(.99,.02),(.995,.085),(1.02,.095),(1.05,.105),(1.10,.135),(1.14,.165),(1.18,.18),(1.215,.172),(1.24,.14),(1.25,.08),(1.25,-.02)]); tt=np.linspace(0,1,len(pr)); 
def rim(u,v):
    r=np.interp(v,tt,pr[:,0]); z=np.interp(v,tt,pr[:,1]); a=u*2*math.pi; n=fb2(np.cos(a)*2+4,np.sin(a)*2+4+v*2,3,31); return np.stack([(r+.014*n)*np.cos(a),(r+.014*n)*np.sin(a),z+.012*n],-1)
obj('rim',*grid(rim,420,60),IR,'table')
for i in range(16):
    a=math.radians(i*22.5+11); bpy.ops.mesh.primitive_uv_sphere_add(radius=.024,location=(1.165*math.cos(a),1.165*math.sin(a),.178)); o=bpy.context.object; o.scale=(1,1,.55); o.data.materials.append(IR); G['table'].append(o)
DM=bpy.data.materials.new('disc'); DM.use_nodes=True; DM.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=((.5,.5,.5,1) if PASS=='shade' else (.01,.008,.005,1)); DM.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=1; DM.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=0
bpy.ops.mesh.primitive_circle_add(vertices=128,radius=1.0,fill_type='NGON',location=(0,0,.075)); o=bpy.context.object; o.data.materials.append(DM); G['table'].append(o)
for mx in(0,1): load('hand',SK,'table',mx); load('nails',NA,'table',mx)
for s in(-1,1): pass
# ---- commandes : plaques et pupitre
LIT=A.get('lit','0')=='1'
def plate(name,img,c,dim,tilt,m,label,lamp=True,emit=0,rz=0,lsz=None):
    R=Matrix.Translation(c)@Matrix.Rotation(rz,4,'Z')@Matrix.Rotation(tilt,4,'X'); o=cube(name,(0,0,0),dim,m,'table',bev=.022); o.matrix_world=R
    lw,lh,lx=lsz; me=bpy.data.meshes.new(name+'l'); z=dim[2]/2+.004; r2=np.random.default_rng(len(name)+int(c[0]*100)%50); q=[(lx-lw/2,-lh/2),(lx+lw/2,-lh/2),(lx+lw/2,lh/2),(lx-lw/2,lh/2)]; q=[(a+r2.uniform(-.008,.008),b+r2.uniform(-.008,.008),z) for a,b in q]
    me.from_pydata(q,[],[(0,1,2,3)]); uv=me.uv_layers.new(); 
    for i,t in enumerate([(0,0),(1,0),(1,1),(0,1)]): uv.data[i].uv=t
    me.materials.append(mat(name+'m',[(.3,.3,.3),(.4,.4,.4)],6,(.5,.9),.4,dirt=.12,img=img,emit=emit)); l=link(bpy.data.objects.new(name+'l',me),'table'); l.matrix_world=R
    if lamp:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.030); k=bpy.context.object; k.matrix_world=R@Matrix.Translation((dim[0]/2-.055,0,dim[2]/2+.005)); k.data.materials.append(glow('on',(1,.09,.02),14) if LIT else mat('off',[(.05,.006,.004),(.09,.01,.006)],9,(.1,.3),.2,coat=1)); G['table'].append(k)
    return R
ROW=[0,1,2,3,-1]  # rang sur la table : Vert (4) au-dessus de Rouge
for i in range(5): plate('bet%d'%i,D+f'lab{i}.png',(-1.735+.012*ROW[i],.16-.29*ROW[i],.07),(.62,.235,.08),math.radians(9),IR,None,emit=.55 if LIT else 0,rz=[.03,-.03,.02,-.015,-.02][i],lsz=(.42,.17,-.05))
RC=Matrix.Translation((1.745,-.30,.13))@Matrix.Rotation(math.radians(14),4,'X'); o=cube('console',(0,0,0),(.80,1.12,.24),CB,'table',bev=.05); o.matrix_world=RC
def on(x,y,z=.12): return RC@Vector((x,y,z))
t=math.radians(14)
plate('scr',D+'st0.png',on(0,.37,.115),(.66,.25,.05),t,BK,None,False,lsz=(.001,.001,0))
SC=bpy.data.materials.new('sc'); SC.use_nodes=True; b=SC.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(.004,.010,.004,1); b.inputs['Roughness'].default_value=.12; b.inputs['Emission Color'].default_value=(.10,.30,.07,1); b.inputs['Emission Strength'].default_value=.028
o=cube('scg',(0,0,0),(.60,.195,.05),SC,'table',bev=.024); o.matrix_world=Matrix.Translation(on(0,.37,.122))@Matrix.Rotation(t,4,'X')
for i in range(3): plate('stk%d'%i,D+f'st{i}.png',on(-.225+.225*i,.105,.125),(.19,.17,.07),t,IR,None,False,emit=.7 if LIT else 0,lsz=(.13,.125,0))
RB=mat('rb',[(.17,.010,.006),(.27,.018,.010)],6,(.22,.6),.5,dirt=.55,coat=.4)
plate('go',D+'go.png',on(0,-.22,.10 if LIT else .145),(.66,.30,.12),t,RB,None,False,emit=0,lsz=(.52,.20,0))
# ---- lumieres
def light(kind,loc,e,c,size,to=None,**k):
    l=bpy.data.lights.new('l',kind); l.energy=e; l.color=c; o=bpy.data.objects.new('l',l); o.location=loc; S.collection.objects.link(o)
    if kind=='AREA': l.size=size
    else: l.shadow_soft_size=size
    for a,b in k.items(): setattr(l,a,b)
    if to: o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
light('SPOT',(-.35,.25,3.7),520,(1,.86,.56),.14,(0,.12,0),spot_size=math.radians(68),spot_blend=.8)
light('POINT',(BL[0],BL[1]-.12,BL[2]-.03),46,(1,.76,.36),.06); light('AREA',(2.05,3.3,1.3),42,(1,.05,.02),.9,(.6,.8,.6))
light('AREA',(-.3,.2,1.0),10,(.62,.85,.50),.5,(-.09,1.8,1.33)); light('AREA',(1.6,-2.4,2.4),7,(.55,.68,.60),1.6,(.6,.4,.2)); light('AREA',(-1.9,-2.0,2.2),6,(.9,.75,.5),1.2,(-1.7,0,.1))
if PASS=='rotor':
    for o in list(S.collection.objects):
        if o.type!='CAMERA': bpy.data.objects.remove(o)
    G={'room':[],'man':[],'table':[],'rotor':[]}
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=4,y_subdivisions=4,size=2); o=bpy.context.object; o.data.materials.append(mat('rt',[(.2,.2,.2),(.3,.3,.3)],4,(.35,.8),.8,dirt=.22,img=D+'rotor_tex.png')); G['rotor'].append(o)
    M2=mat('fr',[(.10,.075,.045),(.24,.18,.10)],7,(.25,.6),.6,metal=.7,dirt=.5,rust=.5)
    for i in range(37):
        a=(i+.5)*2*math.pi/37; cyl((.70*math.sin(a),.70*math.cos(a),.0),(.985*math.sin(a),.985*math.cos(a),.0),.0085,M2,'rotor')
    for R_,q in((.70,.020),(.988,.014)):
        bpy.ops.mesh.primitive_torus_add(major_radius=R_,minor_radius=q,major_segments=160); o=bpy.context.object; o.data.materials.append(M2); bpy.ops.object.shade_smooth(); G['rotor'].append(o)
    def cone(u,v):
        rr=.70*v; a=u*2*math.pi; x=rr*np.cos(a);y=rr*np.sin(a); return np.stack([x,y,.005+.16*(1-v)**1.6+.016*fb2(x+3,y+3,4,41)*np.clip((1-v)*8,0,1)],-1)
    obj('cone',*grid(cone,300,120),IR,'rotor')
    for i in range(5):
        a=i*2*math.pi/5+.15; cyl((.05*math.sin(a),.05*math.cos(a),.21),(.60*math.sin(a),.60*math.cos(a),.09),.021,M2,'rotor'); bpy.ops.mesh.primitive_uv_sphere_add(radius=.045,location=(.61*math.sin(a),.61*math.cos(a),.09)); o=bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(M2); G['rotor'].append(o)
    for rr,z,h in((.17,.17,.08),(.11,.24,.08),(.06,.30,.07)):
        bpy.ops.mesh.primitive_cylinder_add(radius=rr,depth=h,location=(0,0,z)); o=bpy.context.object; b=o.modifiers.new('b','BEVEL'); b.width=.015; b.segments=3; o.data.materials.append(M2 if z<.3 else RB); bpy.ops.object.shade_smooth_by_angle(); G['rotor'].append(o)
    for i in range(6): a=i*math.pi/3; light('AREA',(2.4*math.cos(a),2.4*math.sin(a),2.2),34,(1,.92,.76),1.2,(0,0,0))
    cam.location=(0,0,5); cam.rotation_euler=(0,0,0); cam.data.type='ORTHO'; cam.data.ortho_scale=2.0; S.render.resolution_y=W; S.render.film_transparent=True
if PASS=='molar':
    for o in list(S.collection.objects):
        if o.type!='CAMERA': bpy.data.objects.remove(o)
    G={'room':[],'man':[],'table':[]}
    for i in range(12):
        o=load('molar',TO,'table'); r3=np.random.default_rng(i); o.scale=(.45,)*3; o.location=(i-5.5,0,0); o.rotation_euler=(1.0+.35*math.sin(i*2*math.pi/12),.5*math.cos(i*2*math.pi/12),i*2*math.pi/12) if i else (.25,0,.2)
    light('SUN',(0,0,5),3.2,(1,.88,.62),.2,(1,1.2,0)); light('SUN',(0,0,5),.5,(.6,.8,.6),.2,(-2,2,1))
    cam.location=(0,-6,3.6); cam.rotation_euler=(Vector((0,0,-.02))-cam.location).to_track_quat('-Z','Y').to_euler(); cam.data.type='ORTHO'; cam.data.ortho_scale=12; S.render.resolution_y=W//12; S.render.film_transparent=True
# ---- passes
bpy.context.view_layer.update()
def px(p): q=w2c(S,cam,Vector(p)); return [q.x*1280,(1-q.y)*800]
if A.get('info'):
    info={'rotor':[px(p) for p in((-1,1,.08),(1,1,.08),(1,-1,.08),(-1,-1,.08))],'scr':[px(on(*p)) for p in((-.30,.46,.15),(.30,.46,.15),(.30,.28,.15),(-.30,.28,.15))],
    'bets':[px((-1.735+.012*r,.16-.29*r,.11)) for r in ROW],'stk':[px(on(-.225+.225*i,.105,.16)) for i in range(3)],'go':px(on(0,-.22,.2)),'eye':px(EC),'tvbox':[px((-.75,1.5,1.9)),px((.75,1.5,.85))],'rad':[px((r,0,.10)) for r in(.70,1.0,1.03)],'dep':[(cam.location-Vector((0,y,.1))).length for y in(-1,1)]}
    json.dump(info,open(D+'info.json','w')); print(info)
vis={'all':['room','man','table'],'room':['room'],'man':['man'],'table':['table'],'shade':['table'],'eye':['man']}.get(PASS)
if vis or PASS in('rotor','molar'):
    for g,os in G.items():
        for o in os: o.visible_camera=not vis or g in vis
    if PASS=='table':
        for o in G['man']: o.visible_camera=True; o.is_holdout=True
    S.render.film_transparent=PASS not in('all','room')
    if 'b' in A:
        x0,y0,x1,y1=[float(q) for q in A['b'].split(',')]; r=S.render; r.use_border=r.use_crop_to_border=True; r.border_min_x=x0/1280; r.border_max_x=x1/1280; r.border_min_y=1-y1/800; r.border_max_y=1-y0/800
    S.render.filepath=D+'out/'+A.get('o',PASS)+'.png'; T=time.time(); bpy.ops.render.render(write_still=True); print('RENDER',PASS,round(time.time()-T,1))
