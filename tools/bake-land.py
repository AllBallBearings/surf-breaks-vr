# Distant land behind the three outer-coast breaks, ray-marched from simple height fields in metres. Needs NumPy and Pillow.
# usage: python3 bake-land.py [nazare|maui|california ...]   PREVIEW=folder writes quarter-size images there instead
# Axes as in the game: +x inland, +z to the right when facing the beach. Each image spans -105..105 degrees and 0..TOP degrees up.
import numpy as np, os, sys
from PIL import Image
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','')
OUT=os.environ.get('PREVIEW');W,H=(1536,120) if OUT else (6144,480);A=OUT+'/' if OUT else A
st=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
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
bump=lambda x,z,cx,cz,rx,rz,p=2:np.exp(-(np.abs((x-cx)/rx)**p+np.abs((z-cz)/rz)**p))
# Haleakala is a broad shield 26 km south of Pe'ahi. The West Maui Mountains, steep and cut by valleys, stand across the isthmus.
def maui(x,z):
    r=np.hypot(np.hypot(x-26000,(z+5200)*.86),4200)-2600;h=3300*np.clip(1-r/27500,0,1)**1.75
    g=ridge(z/1500+.35*fbm(x/3000,z/3000,3,2),x/9000,4,1);h=h*(1-.20*g*st(60,900,h))+(4+26*st(1500,6000,x))*(1+fbm(x/700,z/700,5,3))
    r=np.hypot(x-7500,z-29000);w=1760*np.clip(1-r/12500,0,1)**1.05*(.55+.62*ridge(x/3400,z/3400,5,4))
    return np.maximum(h,w)
# Praia do Norte backs onto dunes and pine forest. Low hills, then the limestone of the Serra dos Candeeiros 20 km inland.
def nazare(x,z):
    h=10+20*st(1300,3000,x)*(1+fbm(x/420,z/420,4,1))+95*st(1500,6500,x)*(.55+.9*fbm(x/2100,z/2100,5,2)+.25)
    h=h+150*bump(x,z,4300,2500,620,760)+62*st(500,1500,z)*st(3200,1500,x)*st(5200,2600,z) # Monte de Sao Bras, then the plateau of Sitio
    return np.maximum(np.maximum(h,3),560*st(15500,20500,x)*(.62+.45*ridge(x/9000,z/3800,4,3)))
# Montara Mountain and the redwood ridges of the Santa Cruz Mountains above the coastal terrace at Half Moon Bay.
def california(x,z):
    m=575*bump(x,z,7200,-7400,3600,4300,1.8)*(.55+.62*ridge(x/2500,z/2500,5,1))
    s=640*st(3800,11500,x)*st(-14000,-1500,z)*(.38+.72*ridge(x/4200,z/3300,5,2))
    return np.maximum(np.maximum(m,s),8+45*st(1300,3600,x)*(1+.7*fbm(x/600,z/600,4,3)))
def shade_maui(x,z,h,sl,n):
    w=z>13000;dry=st(.0,.5,fbm(x/1900,z/900,5,7)+.2);c=mix3((.050,.082,.028),(.135,.135,.052),dry*st(1300,300,h)) # cane, pasture and gulches full of trees
    c=blend(c,(.040,.064,.028),st(.05,.35,fbm(x/800,z/260,5,8)));c=blend(c,(.115,.092,.070),st(1900,2600,h));return blend(c,(.052,.078,.030),w*.8)
def shade_naz(x,z,h,sl,n):
    c=mix3((.036,.052,.024),(.080,.088,.040),st(-.1,.4,fbm(x/500,z/500,5,7)));c=blend(c,(.21,.185,.125),st(.25,.42,fbm(x/310,z/310,4,9))*st(9000,4000,x)*.8)
    town=(vn(x/16,z/16)>.80)*st(900,1300,z)*st(2600,1500,x)*st(4200,3000,z);c=blend(c,(.62,.58,.52),town*.85);return blend(c,(.13,.125,.095),st(14000,16000,x)*.8)
def shade_cal(x,z,h,sl,n):
    dry=st(-.05,.35,fbm(x/900,z/900,5,7)+.35*n[...,2]);c=mix3((.036,.056,.028),(.185,.150,.072),dry*.85);return blend(c,(.028,.046,.024),st(300,480,h)*.8)
mix3=lambda a,b,t:np.array(a)*(1-t[...,None])+np.array(b)*t[...,None]
blend=lambda c,b,t:c*(1-np.asarray(t)[...,None])+np.array(b)*np.asarray(t)[...,None]
PLACES={ # height, shading, degrees to the top of the image, distance at which haze has taken 63 %, how much cloud sits on the slopes
 'maui':(maui,shade_maui,8.6,21000,1),'nazare':(nazare,shade_naz,3.6,15000,0),'california':(california,shade_cal,5.2,11000,0)}
SUN=np.array([np.cos(np.radians(21))*np.cos(np.radians(80)),np.sin(np.radians(21)),np.cos(np.radians(21))*np.sin(np.radians(80))]) # the light of sky_oahu
HOR=np.array([.70,.76,.84]);LIT=np.array([1.75,1.45,1.05]);AMB=np.array([.36,.46,.60])
def bake(name):
    # nearer land is a mesh, see js/headland.js
    F,col,TOP,FAR,cloud=PLACES[name];f=lambda x,z:F(x,z)*st(900,3400,np.hypot(x,z));az=np.radians(-105+210*(np.arange(W)+.5)/W);ca,sa=np.cos(az),np.sin(az)
    t=1300*1.009**np.arange(0,int(np.log(46000/1300)/np.log(1.009)));el=np.radians(TOP)*(np.arange(H)+.5)/H
    E=np.stack([np.arctan2(f(ca*d,sa*d)-6-d*d/12.74e6*.86,d) for d in t]).astype(np.float32);C=np.maximum.accumulate(E,0) # the last term is the curve of the Earth
    k=np.stack([np.searchsorted(C[:,i],el) for i in range(W)],1);hit=k<len(t);k0=np.clip(k,1,len(t)-1);ii=np.arange(W)[None]
    e0,e1=C[k0-1,ii],C[k0,ii];u=np.clip((el[:,None]-e0)/np.maximum(e1-e0,1e-9),0,1);d=t[k0-1]*(1-u)+t[k0]*u;d[k==0]=t[0]
    x,z=ca*d,sa*d;h=f(x,z);q=np.maximum(14,d*.0016);gx=(f(x+q,z)-f(x-q,z))/(2*q);gz=(f(x,z+q)-f(x,z-q))/(2*q)
    rough=fbm(x/45,z/45,3,12)*.30*np.exp(-d/9000);gx=gx*1.5+rough;gz=gz*1.5+rough*.8;l=1/np.sqrt(1+gx*gx+gz*gz);n=np.stack([-gx*l,l,-gz*l],-1)
    c=col(x,z,h,np.hypot(gx,gz),n)*(.80+.45*fbm(x/90,z/90,4,13))[...,None]
    nl=np.clip(n@SUN*.9+.1,0,1);c=c*(LIT*(nl*1.7)[...,None]+AMB*(.45+.6*n[...,1])[...,None])
    c=blend(c,HOR*.86,1-np.exp(-d/FAR));c=blend(c,HOR*.86,.30*st(150,0,h)*(1-np.exp(-d/5000)))
    a=np.where(hit,1.,0.)
    rgb=np.where(hit[...,None],c,HOR*.6)
    if cloud: # trade-wind cloud banked on the windward slope
        R=np.arange(H)*480/H;X,Y=np.meshgrid(np.arange(W)*6144/W/330.,R/64.);wx=.6*fbm(X*1.1,Y*.8,3,21);nn=fbm(X+wx,Y,6,22);n2=fbm(X+wx+.10,Y+.22,6,22);b=st(130,215,R)*st(400,290,R);b=b[:,None]*st(.12,.45,.5+.5*fbm(X*.35,Y*0+2,3,23))
        m=st(.02,.40,nn+.50*b-.26)*b*.92;k=(LIT*.42*np.clip(.62+1.2*(nn-n2),.25,1.15)[...,None]+AMB*.8)*.75+HOR*.22;na=m+a*(1-m);rgb=(k*m[...,None]+rgb*(a*(1-m))[...,None])/np.maximum(na,1e-4)[...,None];rgb=np.where(na[...,None]>1e-3,rgb,HOR*.6);a=na
    # soften the skyline by the fraction of the last pixel that is covered
    o=np.concatenate([np.clip(rgb/2,0,1)**(1/2.2)*255,a[...,None]*255],-1)[::-1].astype(np.uint8);im=Image.fromarray(o)
    im.save(A+f'mtn_{name}.webp',quality=86,exact=True);print(name,'skyline',round(float(np.degrees(C[-1].max())),2),'of',TOP,'degrees',os.path.getsize(A+f'mtn_{name}.webp')//1024,'KB')
for n in sys.argv[1:] or PLACES: bake(n)
