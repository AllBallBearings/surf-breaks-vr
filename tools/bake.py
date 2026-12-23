# Second half of the asset bake: shoreline, water spectrum, caustics, spray, body. Run after bake.c (reads /tmp/*.raw)
import numpy as np, cairocffi as C, math, json, struct
from PIL import Image
from scipy.ndimage import gaussian_filter as G
from skimage.measure import marching_cubes
import os
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','')
rng=np.random.default_rng(4)
def raw(n,w,h,c): return np.fromfile('/tmp/'+n+'.raw',np.uint8).reshape(h,w,c)
Image.fromarray(raw('foam',1024,1024,3)).save(A+'foam.webp',quality=90)
Image.fromarray(raw('reef',2048,2048,4)).save(A+'reef.webp',quality=86,exact=True)
for s in('tahiti','oahu'):
    Image.fromarray(raw('sky_'+s,4096,1024,3)).save(A+f'sky_{s}.webp',quality=90)
    m=raw('mtn_'+s,4096,640,4); 
    if s=='oahu': m=np.asarray(Image.fromarray(m[320:]).resize((4096,320)))
    Image.fromarray(m).save(A+f'mtn_{s}.webp',quality=88,exact=True)
# ---- shoreline ----
def shore(name,style,sun,amb,dirx):
    W,H,S=8192,128,3; mpp=2200/W/S; w,h=W*S,H*S
    sf=C.ImageSurface(C.FORMAT_ARGB32,w,h);c=C.Context(sf);c.translate(0,h);c.scale(1/mpp,-1/mpp)
    enc=lambda v:[min(1,max(0,x/2))**(1/2.2) for x in v]
    def col(alb,l): return enc([a*(s*l*1.1+m*.8) for a,s,m in zip(alb,sun,amb)])
    def blob(x,y,rx,ry,alb,n):
        for k in range(n):
            a=rng.uniform(0,6.28);r=math.sqrt(rng.uniform());dx=math.cos(a)*r;dy=math.sin(a)*r
            lit=np.clip(.35+.45*dy+.35*dx*dirx+rng.normal(0,.16),.03,1)*(1-.25*r)
            c.set_source_rgb(*col([q*rng.uniform(.75,1.25) for q in alb],lit));c.arc(x+dx*rx,y+dy*ry,rng.uniform(.12,.42),0,7);c.fill()
    def palm(x,y0,ht,sc):
        lean=rng.normal(0,.22)*ht;pts=[(x+lean*(t**1.8),y0+ht*t) for t in np.linspace(0,1,9)]
        c.set_line_cap(C.LINE_CAP_ROUND)
        for i in range(8):
            c.set_line_width(.42-.02*i);c.set_source_rgb(*col([.16,.13,.10],.55+rng.uniform(-.1,.1)));c.move_to(*pts[i]);c.line_to(*pts[i+1]);c.stroke()
        X,Y=pts[-1];n=rng.integers(15,22);an=np.sort(rng.uniform(-.75,math.pi+.75,n));rng.shuffle(an)
        for a in an:
            L=rng.uniform(3.2,4.8)*sc;dead=math.sin(a)<-.45;g=[.13,.10,.04] if dead else [.045+rng.uniform(0,.05),.10+rng.uniform(0,.05),.018]
            px,py=X,Y;vx,vy=math.cos(a),math.sin(a);prev=None
            for k in range(1,13):
                t=k/12;vy-=.13;m=math.hypot(vx,vy);qx=px+vx/m*L/12;qy=py+vy/m*L/12
                lit=np.clip(.25+.5*(vy/m*.3+.5)+.3*vx/m*dirx+rng.normal(0,.13),.03,1.1)
                c.set_source_rgb(*col(g,lit));c.set_line_width(.09);c.move_to(px,py);c.line_to(qx,qy);c.stroke()
                ll=.95*sc*math.sin(math.pi*min(1,t*.85+.12))
                c.set_line_width(.075)
                for sgn in(-1,1):
                    ex=qx+ll*(.55*vx/m-.5*sgn*vy/m);ey=qy+ll*(.45*vy/m+.35*sgn*abs(vx/m))-ll*.55
                    c.move_to(qx,qy);c.line_to(ex,ey);c.stroke()
                px,py=qx,qy
    ph=rng.uniform(0,9,6)
    ground=lambda x:(1.6 if style else .9)+.5*math.sin(x/90+ph[0])+.3*math.sin(x/37+ph[1])
    if style: # wide sand beach
        for x in np.arange(0,2200,.8):
            for k in range(3):
                yy=rng.uniform(0,1)*(ground(x)+2.4);c.set_source_rgb(*col([.62,.50,.35],.72+.2*yy/4+rng.normal(0,.05)));c.rectangle(x,yy-1.2,1.6,1.5);c.fill()
        c.set_source_rgb(*col([.62,.50,.35],.75));c.move_to(0,-1);
        for x in np.arange(0,2201,4): c.line_to(x,ground(x)+1.8)
        c.line_to(2200,-1);c.close_path();c.fill()
    for layer in range(3):
        for x in np.arange(0,2200,2.6-.5*layer):
            x+=rng.uniform(-2,2);b=ground(x)+(1.4 if style else 0);n=.5+.5*math.sin(x/61+ph[2]+layer)*math.sin(x/143+ph[3])
            top=(3+6*n if style else 5+9*n)*(1.15-.3*layer)
            alb=[.032,.06,.018] if layer<1 else [.05,.085,.024]
            if rng.uniform()<.25: alb=[.075,.095,.03]
            hh=rng.uniform(.35,1)*top;blob(x,b+hh*.5,rng.uniform(1.5,3.4),hh*.55,alb,int(26+hh*7))
            if rng.uniform()<(.13 if style else .16): palm(x,b,rng.uniform(9,19),rng.uniform(.8,1.1))
        for x in np.arange(0,2200,120):
            if layer==1 and rng.uniform()<(.75 if style else .4):
                x+=rng.uniform(0,90);b=ground(x)+(1.5 if style else .5);ww=rng.uniform(7,13);wall=[(.6,.57,.5),(.35,.42,.4),(.5,.36,.24)][rng.integers(3)]
                c.set_source_rgb(*col(wall,.55));c.rectangle(x,b,ww,3);c.fill();c.set_source_rgb(*col((.05,.06,.07),.4))
                for k in range(int(ww/2.4)): c.rectangle(x+.7+k*2.4,b+1,1.2,1.4);c.fill()
                c.set_source_rgb(*col([(.22,.09,.06),(.18,.2,.2),(.12,.1,.08)][rng.integers(3)],.8));c.move_to(x-.9,b+2.9);c.line_to(x+ww*.25,b+5.2);c.line_to(x+ww*.75,b+5.2);c.line_to(x+ww+.9,b+2.9);c.close_path();c.fill()
    if not style: # rocky waterline
        for x in np.arange(0,2200,1.1):
            r=rng.uniform(.3,1.1);c.set_source_rgb(*col([.09,.075,.06],rng.uniform(.3,.9)));c.arc(x,rng.uniform(-.2,.7),r,0,7);c.fill()
    a=np.frombuffer(sf.get_data(),np.uint8).reshape(h,w,4).astype(np.float32);a=a.reshape(H,S,W,S,4).mean((1,3))
    al=a[...,3:];rgb=np.where(al>1,a[...,2::-1]*255/np.maximum(al,1),0)
    # bleed colour outwards so mipmaps do not halo
    fill=rgb*al/255;wt=al/255
    for s in(1,3,9): 
        f=np.stack([G(fill[...,k],s) for k in range(3)],-1);g=G(wt[...,0],s)[...,None];rgb=np.where(al>8,rgb,f/np.maximum(g,1e-3));
    Image.fromarray(np.concatenate([np.clip(rgb,0,255),al],-1).astype(np.uint8)).save(A+f'shore_{name}.webp',quality=90,exact=True)
shore('tahiti',0,(2.4,2.2,1.9),(.3,.42,.6),-.6);shore('oahu',1,(2.2,1.6,1.05),(.4,.46,.56),-.6)
# ---- ocean spectrum tile: slopes + height ----
N=512;L=12.;k1=np.fft.fftfreq(N,1/N)*2*np.pi/L;kx,kz=np.meshgrid(k1,k1);k=np.hypot(kx,kz);k[0,0]=1
wd=np.array([.75,.66]);cs=(kx*wd[0]+kz*wd[1])/k
P=np.exp(-1/(k*1.1)**2)/k**3.55*(.18+cs**2)*np.exp(-(k*.012)**2);P[0,0]=0
h=np.fft.fft2(rng.normal(size=(N,N)))*np.sqrt(P);H=np.fft.ifft2(h).real;sx=np.fft.ifft2(1j*kx*h).real;sz=np.fft.ifft2(1j*kz*h).real
q=np.sqrt((sx**2+sz**2).mean());enc=lambda a,s:np.clip(127.5+127.5*a/s,0,255).astype(np.uint8)
Image.fromarray(np.stack([enc(sx,q*3),enc(sz,q*3),enc(H,H.std()*3)],-1)).save(A+'water.png')
# ---- caustics by photon splatting ----
def caus(seed):
    r=np.random.default_rng(seed);n=512;U=4;l=4.;k1=np.fft.fftfreq(n*U,1/(n*U))*2*np.pi/l;kx,kz=np.meshgrid(k1,k1);k=np.hypot(kx,kz);k[0,0]=1
    P=np.exp(-1/(k*.22)**2)/k**4.6*np.exp(-(k*.03)**2);P[0,0]=0;h=np.fft.fft2(r.normal(size=(n*U,n*U)))*np.sqrt(P)
    sx=np.fft.ifft2(1j*kx*h).real;sz=np.fft.ifft2(1j*kz*h).real;s=np.sqrt((sx**2+sz**2).mean());sx*=.15/s;sz*=.15/s
    i=np.arange(n*U)/U;X,Z=np.meshgrid(i,i);d=1.5*n/l*.25*4;o=np.zeros(n*n)
    x=(X+sx*d)%n;z=(Z+sz*d)%n;x0=np.floor(x).astype(int);z0=np.floor(z).astype(int);fx=x-x0;fz=z-z0
    for a,b,w in((0,0,(1-fx)*(1-fz)),(1,0,fx*(1-fz)),(0,1,(1-fx)*fz),(1,1,fx*fz)): o+=np.bincount((((z0+b)%n)*n+(x0+a)%n).ravel(),w.ravel(),n*n)
    return G(o.reshape(n,n)/U/U,.7,mode='wrap')
a,b=caus(1),caus(2);print('caustic max',a.max(),a.std())
Image.fromarray(np.stack([np.clip(np.sqrt(q/5)*255,0,255) for q in(a,b,b*0)],-1).astype(np.uint8)).save(A+'caustic.webp',quality=92)
# ---- spray sprites 2x2 atlas ----
S=256;out=np.zeros((512,512));yy,xx=np.mgrid[0:S,0:S]/S*2-1;rr=np.hypot(xx,yy)
def nz(s,sd): 
    r=np.random.default_rng(sd);f=np.zeros((S,S));a=1
    for o in range(5): g=G(r.normal(size=(S,S)),s,mode='wrap');f+=a*g/g.std();s/=2;a*=.62
    return f
for t in range(4):
    f=nz(34,t+3);r=np.random.default_rng(t);body=np.clip(1.15-rr*1.35+f*.17,0,1)**1.4*np.clip(1.4+.45*nz(16,t+20)*.5,0,1)
    dr=np.zeros((S*2,S*2))
    for _ in range(900 if t>1 else 380):
        a=r.uniform(0,6.28);q=abs(r.normal(0,.36));x,y=int((1+q*math.cos(a))*S),int((1+q*math.sin(a))*S)
        if 4<x<2*S-4 and 4<y<2*S-4: k=r.choice([1,1,1,2]);dr[y-k:y+k,x-k:x+k]+=r.uniform(.4,1)
    dr=G(dr,.8).reshape(S,2,S,2).mean((1,3));v=np.clip(body*(.75 if t<2 else .28)+dr*1.3,0,1)*np.clip((1-rr)*5,0,1)
    out[(t//2)*S:(t//2+1)*S,(t%2)*S:(t%2+1)*S]=v
Image.fromarray((out*255).astype(np.uint8)).save(A+'spray.png')
# ---- body parts from signed distance fields ----
def cap(p,a,b,ra,rb,sq=(1,1,1)):
    a,b=np.array(a),np.array(b);d=b-a;t=np.clip(((p-a)@d)/(d@d+1e-12),0,1);return np.linalg.norm((p-a-t[...,None]*d)/np.array(sq),axis=-1)-(ra+(rb-ra)*t)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def mesh(f,lo,hi,res):
    ax=[np.arange(l,h+res,res) for l,h in zip(lo,hi)];p=np.stack(np.meshgrid(*ax,indexing='ij'),-1);d=f(p)
    vv,ff,nn,_=marching_cubes(d,0,spacing=(res,)*3);vv=vv+np.array(lo)
    e=res*.6;n=np.stack([f(vv+e*np.eye(3)[i])-f(vv-e*np.eye(3)[i]) for i in range(3)],-1);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    c=np.cross(vv[ff[:,1]]-vv[ff[:,0]],vv[ff[:,2]]-vv[ff[:,0]]);
    if (c*n[ff[:,0]]).sum()<0: ff=ff[:,::-1]
    return vv,n,ff
def foot(p):
    d=cap(p,(-.115,.036,0),(-.02,.032,.002),.036,.033,(1,1,.95));d=smin(d,cap(p,(-.02,.032,.004),(.075,.024,.0),.034,.026,(1,.85,1.5)),.03)
    d=smin(d,cap(p,(-.085,.10,0),(.05,.04,-.008),.036,.022),.035);d=smin(d,cap(p,(-.09,.07,0),(-.088,.17,0),.034,.036),.03)
    d=smin(d,np.linalg.norm(p-[-.085,.088,.032],axis=-1)-.011,.014);d=smin(d,np.linalg.norm(p-[-.082,.094,-.033],axis=-1)-.011,.014)
    d=smin(d,cap(p,(-.118,.05,0),(-.105,.15,0),.012,.012),.02)
    for z0,z1,x0,x1,r in((-.034,-.036,.085,.137,.0145),(-.012,-.011,.09,.139,.0105),(.006,.008,.087,.13,.0098),(.022,.026,.08,.119,.0092),(.036,.042,.068,.104,.0088)):
        t=smin(cap(p,(x0,.024,z0),((x0+x1)/2+.004,.021,z1),r*1.0,r*.92),np.linalg.norm((p-[x1-.004,.0125,z1])/[1.1,.95,1],axis=-1)-r*1.02,.008);d=smin(d,t,.0075)
    return np.maximum(d,-(p[...,1]-.001))
def shin(p):
    d=cap(p,(0,-.02,0),(0,.42,0),.034,.05);d=smin(d,cap(p,(-.03,.2,.006),(-.03,.33,.0),.034,.04),.05);d=smin(d,np.linalg.norm((p-[.012,.42,0])/[1,1.15,1],axis=-1)-.052,.03)
    return smin(d,cap(p,(.018,.08,0),(.02,.36,0),.02,.026),.03)
def thigh(p):
    a=np.arctan2(p[...,2],p[...,0]);w=.0045*np.sin(a*7+p[...,1]*40)*np.sin(p[...,1]*23+a*2)
    s=cap(p,(0,.13,0),(0,.44,0),.092,.115)+w;s=np.maximum(s,-(p[...,1]-.115));return np.minimum(s,cap(p,(0,0,0),(0,.3,0),.053,.075))
def arm(p): # wrist at origin, elbow at -z
    d=cap(p,(0,0,.01),(0,0,-.10),.024,.031,(1.25,.92,1));d=smin(d,cap(p,(0,0,-.10),(0,-.004,-.2),.034,.044),.03);return smin(d,cap(p,(0,0,-.2),(0,0,-.30),.043,.043),.03)
def torso(p):
    d=np.linalg.norm((p-[0,.0,0])/[.115,.13,.165],axis=-1)*.12-.12;return smin(d,np.linalg.norm((p-[.01,.17,0])/[.105,.2,.15],axis=-1)*.11-.11,.05)
P={'foot':mesh(foot,(-.17,-.01,-.07),(.16,.21,.08),.0055),'shin':mesh(shin,(-.1,-.07,-.09),(.1,.5,.09),.011),'thigh':mesh(thigh,(-.15,-.07,-.15),(.15,.58,.15),.014),'arm':mesh(arm,(-.07,-.07,-.36),(.07,.07,.05),.009),'torso':mesh(torso,(-.17,-.18,-.2),(.17,.42,.2),.016)}
head={};blob=b''
for n,(vv,nn,ff) in P.items():
    head[n]=[len(blob),len(vv),len(ff)];blob+=vv.astype('<f4').tobytes()+(nn*127).astype('i1').tobytes();blob+=b'\0'*(-len(blob)%4);blob+=ff.astype('<u2').tobytes();blob+=b'\0'*(-len(blob)%4);print(n,len(vv),len(ff))
open(A+'body.bin','wb').write(blob);json.dump(head,open(A+'body.json','w'))
