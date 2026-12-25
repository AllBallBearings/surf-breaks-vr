# The land behind every break, ray-marched from real elevation and coloured from satellite photographs. Needs NumPy, SciPy, Pillow and curl.
# usage: DEM=folder python3 bake-land.py [teahupoo|pipeline|waimea|sunset|nazare|jaws|mavericks ...]
#   DEM      where the elevation and photo tiles are kept. Missing ones are downloaded, about 65 MB for every break. Keep it outside the repository.
#   PREVIEW  a folder for quarter-size pictures, instead of the game's assets
# Tiles: Terrain Tiles on AWS (https://registry.opendata.aws/terrain-tiles) and Sentinel-2 cloudless 2016 by EOX (https://cloudless.eox.at), both credited in README.md.
# Use only the 2016 photo layer: the ones from 2018 on may not be used commercially.
# Axes as in the game: +x inland, +z to the right when facing the beach. Each picture spans -105..105 degrees.
import numpy as np, os, sys, math, subprocess
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter, median_filter, spline_filter
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','')
OUT=os.environ.get('PREVIEW');DEM=os.environ['DEM'];Q=4 if OUT else 1;W=6144//Q;A=OUT+'/' if OUT else A
def st(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
T=np.random.default_rng(11).random((256,256)).astype(np.float32)
def vn(x,z):
    i=np.floor(x);j=np.floor(z);f=x-i;g=z-j;f=f*f*(3-2*f);g=g*g*(3-2*g);i=i.astype(np.int64)&255;j=j.astype(np.int64)&255;i1=(i+1)&255;j1=(j+1)&255
    return (T[j,i]*(1-f)+T[j,i1]*f)*(1-g)+(T[j1,i]*(1-f)+T[j1,i1]*f)*g
def fbm(x,z,n,s=0): # -1..1
    o=0;a=.5
    for k in range(n): o=o+a*(vn(x*.8-z*.6+s*17.3+k*5.1,x*.6+z*.8+s*9.7)*2-1);x=x*2.03;z=z*2.03;a*=.5
    return o
def ridge(x,z,n,s=0): # 0..1, sharp crests
    o=0;a=.55
    for k in range(n): o=o+a*(1-np.abs(vn(x*.8-z*.6+s*13.1+k*3.7,x*.6+z*.8+s*7.9)*2-1));x=x*2.05;z=z*2.05;a*=.48
    return o
blend=lambda c,b,t:c*(1-np.asarray(t)[...,None])+np.array(b)*np.asarray(t)[...,None]
# ---- elevation: three nested mosaics, about 15 m, 32 m and 130 m to the pixel
def tilexy(la,lo,z): n=2.**z;return (lo+180)/360*n,(1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*n
HILL='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';PHOTO='https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
def fetch(jobs,streams):
    jobs=[(u,o) for u,o in jobs if not os.path.exists(o)]
    if not jobs: return
    os.makedirs(DEM,exist_ok=True);run=lambda p:subprocess.run(['curl','-sSf','--retry','3','--max-time','60','-K','-'],check=True,text=True,input=''.join(f'url="{u}"\noutput="{o}"\n' for u,o in p))
    with ThreadPoolExecutor(streams) as ex: list(ex.map(run,[jobs[k::streams] for k in range(streams) if jobs[k::streams]]))
def mosaics(la,lo,look):
    R=[]
    for z,r in ((13,8),(12,30),(10,85)):
        k=40075*math.cos(math.radians(la))/2**z;x,y=tilexy(la,lo,z);X=range(int(x-r/k),int(x+r/k)+1);Y=range(int(y-r/k),int(y+r/k)+1);name=lambda i,j:os.path.join(DEM,f'{z}_{i}_{j}.png');pic=lambda i,j:os.path.join(DEM,f'photo_{z}_{i}_{j}.jpg')
        fetch([(HILL.format(z=z,x=i,y=j),name(i,j)) for i in X for j in Y],6);cut=lambda a,b:np.s_[b*256:b*256+256,a*256:a*256+256]
        g=np.zeros((len(Y)*256,len(X)*256),np.float32)
        for a,i in enumerate(X):
            for b,j in enumerate(Y): t=np.asarray(Image.open(name(i,j)).convert('RGB')).astype(np.float32);g[cut(a,b)]=t[...,0]*256+t[...,1]+t[...,2]/256-32768
        g=np.maximum(g,-30);mid=median_filter(g,7);g=np.where(np.abs(g-mid)>(130 if z<13 else 70),mid,g) # a few false spikes in the data
        land=[(a,b) for a in range(len(X)) for b in range(len(Y)) if g[cut(a,b)].max()>4];fetch([(PHOTO.format(z=z,x=X[a],y=Y[b]),pic(X[a],Y[b])) for a,b in land],3)
        c=np.zeros(g.shape+(3,),np.float32)
        for a,b in land: c[cut(a,b)]=np.asarray(Image.open(pic(X[a],Y[b])).convert('RGB'))
        R.append((z,X[0],Y[0],spline_filter(gaussian_filter(g,.8),3).astype(np.float32),ground(c,g,k/.256,*look)))
    return R
def ground(c,h,m,lum,sat,contrast,built): # the bare colour of the land, from a photograph. m: metres to the pixel
    hi,lo=c.max(-1),c.min(-1);cloud=(lo>(150 if built else 88))&(hi-lo<(60 if built else 55));cloud=gaussian_filter(cloud.astype(np.float32),2)>.06 # cloud and its soft edge
    w=((h>2.5)&~cloud).astype(np.float32);c=(c/255)**2.2;on=w>0
    if on.sum()>500: c=np.maximum(c-np.percentile(c[on],1,axis=0)*.9,.0008) # the air between the satellite and the ground
    c[...,0]=np.maximum(c[...,0],.66*c[...,1]) # satellite pictures make forest too green: photographs of the bluff at Waimea give two parts red to three of green
    c[...,2]=np.minimum(c[...,2],.62*c.max(-1));o=np.zeros_like(c);left=np.ones(h.shape,np.float32)
    for s in (.7,4,14,50): # holes are filled from the land around them
        b=gaussian_filter(w,s);t=np.clip(b*2.2-.1,0,1)*left
        for q in range(3): o[...,q]+=t*gaussian_filter(c[...,q]*w,s)/np.maximum(b,1e-4)
        left=left-t
    L=np.maximum(o@np.array([.3,.6,.1],np.float32),1e-4);ok=(h>2.5)&(left<.5);mid=float(np.exp(np.log(L[ok]).mean())) if ok.any() else .05
    o=np.where((left<.5)[...,None],o,np.array([.9,1.05,.6])*mid);L=np.where(left<.5,L,mid)
    return (np.maximum(1+(o/L[...,None]-1)*sat,.12)*(lum*(L/mid)**contrast)[...,None]).astype(np.float32) # the photo's own sun and shade are softened, ours are added later
def terrain(la,lo,bearing,look):
    M=mosaics(la,lo,look);b=math.radians(bearing);c,s=math.cos(b),math.sin(b)
    def at(x,z,paint=False):
        d=np.hypot(x,z);lat=la+(x*c-z*s)/111200;lon=lo+(x*s+z*c)/(111320*math.cos(math.radians(la)));o=np.zeros(np.shape(d)+((3,) if paint else ()),np.float32)
        for q,(zoom,X,Y,g,col) in enumerate(M):
            m=(d<7000) if q==0 else (d>=7000)&(d<28000) if q==1 else d>=28000
            if not m.any(): continue
            px,py=tilexy(lat[m],lon[m],zoom);p=[(py-Y)*256-.5,(px-X)*256-.5]
            if paint: o[m]=np.stack([map_coordinates(col[...,k],p,order=1,mode='nearest') for k in range(3)],-1)
            else: o[m]=map_coordinates(g,p,order=3,prefilter=False,mode='nearest')
        return o
    return at
# ---- light: the sun of each sky (degrees from inland, height), horizon, sun and sky colours
v=np.array
LIGHT={'oahu':(80,21,v([.70,.76,.84]),v([1.75,1.45,1.05]),v([.36,.46,.60])),'tahiti':(-98,36,v([.55,.66,.80]),v([2.4,2.2,1.9]),v([.22,.36,.62]))}
# look: average brightness of the land, colour strength, contrast, and whether towns are kept (bright ground is cloud where they are not)
# where you sit and which way is inland; nearest distance to draw (closer land is a mesh); degrees to the top of the picture and its height in pixels;
# lift: how much far mountains are raised, since a screen or headset makes them look smaller than they feel; haze distance; cloud: bottom and top on the slopes, cover, and how far off the range is
P={
 'teahupoo':dict(at=(-17.8660,-149.2575,30),file='tahiti',near=620,top=26,px=960,lift=2.0,far=19000,look=(.054,.95,.55,0),light='tahiti',cloud=(600,1020,.86,4300),cut=13),
 'pipeline':dict(at=(21.6671,-158.0552,137),file='oahu',near=480,top=13,px=480,lift=1.25,far=26000,look=(.066,1.6,.80,0),light='oahu',cloud=None,cut=8),
 'waimea':dict(at=(21.6440,-158.0695,122),file='waimea',near=480,top=13,px=480,lift=1.25,far=26000,look=(.066,1.6,.80,0),light='oahu',cloud=None,cut=8),
 'sunset':dict(at=(21.6800,-158.0435,150),file='sunset',near=480,top=10,px=480,lift=1.35,far=26000,look=(.066,1.6,.80,0),light='oahu',cloud=None,cut=8),
 'nazare':dict(at=(39.6110,-9.0868,102),file='nazare',near=520,top=9,px=480,lift=1.45,far=22000,look=(.058,.62,.60,1),light='oahu',cloud=None,cut=3),
 'jaws':dict(at=(20.9450,-156.2560,180),file='maui',near=900,top=17,px=576,lift=2.15,far=36000,look=(.062,.85,.70,0),light='oahu',cloud=(900,2050,1.0,(21000,34000)),cut=14),
 'mavericks':dict(at=(37.4950,-122.5035,75),file='california',near=1350,top=10,px=480,lift=1.80,far=32000,look=(.036,1.0,.75,1),light='oahu',cloud=None,cut=12)}
def bake(name):
    p=P[name];H=p['px']//Q;TOP=p['top'];base=terrain(*p['at'],p['look']);saz,sel,HOR,LIT,AMB=LIGHT[p['light']];a,e=np.radians(saz),np.radians(sel);SUN=v([np.cos(e)*np.cos(a),np.sin(e),np.cos(e)*np.sin(a)])
    f=lambda x,z:base(x,z)*st(p['near']*.85,p['near']*1.7,np.hypot(x,z)) # rises out of the nearer land, which is a mesh
    lift=lambda d:1+(p['lift']-1)*st(900,5000,d)
    az=np.radians(-105+210*(np.arange(W)+.5)/W);ca,sa=np.cos(az),np.sin(az);r=1.0075
    t=p['near']*r**np.arange(0,int(np.log(62000/p['near'])/np.log(r)))
    y=-42+(np.arange(H)+.5)/H*(np.tan(np.radians(TOP))*3500+40);el=np.arctan2(y-2,3500) # the cylinder the picture is hung on, see applyEnv() in js/main.js
    E=np.stack([np.arctan2(np.maximum(f(ca*d,sa*d),0)*lift(d)-6-d*d/12.74e6*.86,d) for d in t]).astype(np.float32);C=np.maximum.accumulate(E,0)
    k=np.stack([np.searchsorted(C[:,i],el) for i in range(W)],1);hit=k<len(t);k0=np.clip(k,1,len(t)-1);ii=np.arange(W)[None]
    e0,e1=C[k0-1,ii],C[k0,ii];u=np.clip((el[:,None]-e0)/np.maximum(e1-e0,1e-9),0,1);d=t[k0-1]*(1-u)+t[k0]*u;d[k==0]=t[0]
    x,z=ca*d,sa*d;h=f(x,z);q=np.maximum(9,d*.0011);L=lift(d);gx=(f(x+q,z)-f(x-q,z))/(2*q);gz=(f(x,z+q)-f(x,z-q))/(2*q);sl=np.hypot(gx,gz)
    # gullies finer than the data can hold, cut only where it is steep
    wave=np.maximum(70,d*.012);det=lambda X,Z:ridge(X/wave,Z/wave,4,12)*wave;w=wave*.06;cut=p['cut']*.05*st(.12,.7,sl)
    g=np.maximum(1,d/3500);X,Z=x+.55*h*L,z+.8*h*L # height goes into the patterns too, or steep faces turn into vertical stripes
    gx=(gx+cut*(det(X+w,Z)-det(X-w,Z))/(2*w))*L;gz=(gz+cut*(det(X,Z+w)-det(X,Z-w))/(2*w))*L
    l=1/np.sqrt(1+gx*gx+gz*gz);n=np.stack([-gx*l,l,-gz*l],-1);tree=fbm(X/(26*g),Z/(26*g),4,13)
    c=base(x,z,True);lit=st(.13,.24,c.mean(-1));c=c*(1+lit*(1.5*(vn(X/11,Z/11)>.6)-.55))[...,None] # roofs break up where the photo shows a town
    c=c*np.clip(.92+.75*tree,.35,1.7)[...,None]*(1-.35*st(.45,.75,1-ridge(X/wave,Z/wave,3,12))*st(.2,.8,sl))[...,None]
    nl=np.clip(n@SUN*.92+.08,0,1);c=c*(LIT*(nl*1.8)[...,None]+AMB*(.42+.6*n[...,1])[...,None])
    far=1-np.exp(-(d/p['far'])**1.15);c=blend(c,HOR*v([.62,.78,.98]),far);c=blend(c,HOR*.90,.20*st(170,0,h)*(1-np.exp(-d/5000)))
    al=np.where(hit&(h>1.2),1.,0.);rgb=np.where(hit[...,None],c,HOR*.6)
    if p['cloud']: # cloud caught on the slopes between two heights, with a level base; the summit can stand clear above it
        lo,hi,cover,D=p['cloud'];D=D[0]+(D[1]-D[0])*st(35,75,np.degrees(az))[None] if type(D) is tuple else D;Y=(np.tan(el)[:,None]*D+D*D/12.74e6*.86)/lift(D)+np.zeros((1,W)) # height above the sea at the distance of the range
        X=np.arange(W)*Q/330.+0*Y;V=Y/((hi-lo)*.42);near=gaussian_filter(st(lo*.55,lo*1.0,np.stack([f(ca*s,sa*s) for s in t[::4]]).max(0)),W/60,mode='nearest')[None]
        wx=.6*fbm(X*1.1,V*.8,3,21);nn=fbm(X+wx,V,6,22);n2=fbm(X+wx+.08,V+.20,6,22);b=st(lo*(1+.10*fbm(X*1.7,0*X,3,5)),lo*1.22,Y)*st(hi*1.18,hi*.78,Y)
        m=st(.02,.38,nn+cover*b+.55*fbm(X*.33,0*X+2,2,23)-.30)*b*near*.94;kk=(LIT*.46*np.clip(.66+1.3*(nn-n2),.28,1.2)[...,None]+AMB*.85)*.8+HOR*.22
        na=m+al*(1-m);rgb=(kk*m[...,None]+rgb*(al*(1-m))[...,None])/np.maximum(na,1e-4)[...,None];rgb=np.where(na[...,None]>1e-3,rgb,HOR*.6);al=na
    o=np.concatenate([np.clip(rgb/2,0,1)**(1/2.2)*255,al[...,None]*255],-1)[::-1].astype(np.uint8);im=Image.fromarray(o)
    out=A+f"mtn_{p['file']}.webp";im.save(out,quality=86,exact=True);print(name,'skyline',round(float(np.degrees(C[-1].max())),2),'of',TOP,'degrees',os.path.getsize(out)//1024,'KB',flush=True)
for n in sys.argv[1:] or P: bake(n)
