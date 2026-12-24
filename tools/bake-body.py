# Builds the surfer from the CC0 MakeHuman base mesh: athletic male, boardshorts, 60-bone rig, painted skin.
# usage: python3 bake-body.py <path to makehuman/makehuman/data>
import numpy as np, json, sys, os, math
from PIL import Image
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as EDT, map_coordinates
D=sys.argv[1]+'/';A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','')
rng=np.random.default_rng(7)
V=[];VT=[];F=[];g=''
for l in open(D+'3dobjs/base.obj'):
    s=l.split()
    if not s: continue
    if s[0]=='v': V.append([float(x) for x in s[1:4]])
    elif s[0]=='vt': VT.append([float(x) for x in s[1:3]])
    elif s[0]=='g': g=s[1]
    elif s[0]=='f': F.append((g,[tuple(int(y or 0)-1 for y in x.split('/')[:2]) for x in s[1:]]))
V=np.array(V);VT=np.array(VT)
def tgt(n,w):
    for l in open(D+'targets/'+n):
        if l[0]=='#': continue
        s=l.split()
        if len(s)==4: V[int(s[0])]+=w*np.array([float(x) for x in s[1:]])
for e in('african','asian','caucasian'): tgt(f'macrodetails/{e}-male-young.target',1/3)
tgt('macrodetails/universal-male-young-maxmuscle-averageweight.target',.62);tgt('macrodetails/universal-male-young-averagemuscle-averageweight.target',.38)
tgt('macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions.target',.6)
V*=.1
R=json.load(open(D+'rigs/default.mhskel'));J=R['joints'];W=json.load(open(D+'rigs/default_weights.mhw'))['weights']
jp=lambda n:V[J[n]].mean(0)
# ---- collapse 163 bones to the ones that matter
par={n:b['parent'] for n,b in R['bones'].items()}
def keep(n):
    b=n.split('.')[0]
    return b in('root','head','neck01','clavicle','shoulder01','upperarm01','upperarm02','lowerarm01','lowerarm02','wrist','upperleg01','upperleg02','lowerleg01','lowerleg02','foot') or b.startswith('spine') or b.startswith('finger')
names=[n for n in R['bones'] if keep(n)]
def up(n):
    if n.startswith('neck'): return 'neck01'
    while n not in names: n=par[n]
    return n
ix={n:i for i,n in enumerate(names)};nv=len(V);WM=np.zeros((nv,len(names)))
for n,l in W.items():
    for i,w in l:
        if i<nv: WM[i,ix[up(n)]]+=w
WM/=np.maximum(WM.sum(1,keepdims=True),1e-9)
ground=V[[i for q in F if q[0]=='body' for i,_ in q[1]]][:,1].min();V[:,1]-=ground
bones=[dict(name=n,parent=ix.get(up(par[n]),-1) if par[n] else -1,head=[round(float(x),5) for x in jp(R['bones'][n]['head'])],tail=[round(float(x),5) for x in jp(R['bones'][n]['tail'])]) for n in names]
B={b['name']:b for b in bones};H=lambda n:np.array(B[n]['head']);TL=lambda n:np.array(B[n]['tail'])
print('height',V[:13380,1].max(),'weights cover helpers',WM[13380:].sum(1).mean(),'bones',len(names))
eyeL=V[[i for q in F if q[0]=='helper-l-eye' for i,_ in q[1]]].mean(0);print('eye',eyeL,'wrist',H('wrist.L'),'hip',H('upperleg01.L'),'knee',H('lowerleg01.L'),'ankle',H('foot.L'),'sh',H('upperarm01.L'),'elbow',H('lowerarm01.L'))
def vnormals(verts,faces):
    n=np.zeros_like(verts)
    for f in faces:
        q=verts[f];c=sum(np.cross(q[k]-q[0],q[k+1]-q[0]) for k in range(1,len(f)-1))
        for i in f:n[i]+=c
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
body=[f for gg,f in F if gg=='body'];tights=[f for gg,f in F if gg=='helper-tights']
N=vnormals(V,[[i for i,_ in f] for f in body])
hw=WM[:,ix['head']]+WM[:,ix['neck01']]*.0
kneeY=H('lowerleg01.L')[1];hipY=H('upperleg01.L')[1];waist=hipY+.085;hem=kneeY+.10
arm=np.array([sum(WM[i,ix[n]] for n in names if any(k in n for k in('arm','wrist','finger','shoulder','clavicle'))) for i in range(nv)])
def fsel(fs,p): return [f for f in fs if p([i for i,_ in f])]
isHead=lambda I:np.mean([V[i,1] for i in I])>H('neck01')[1]-.035+.012*(np.mean([V[i,2] for i in I])<-.02) and np.mean(arm[I])<.3
hid=lambda I:np.mean([V[i,1] for i in I])<waist-.025 and np.mean([V[i,1] for i in I])>hem+.035 and np.mean(arm[I])<.3
headF=fsel(body,isHead);skinF=fsel(body,lambda I:not isHead(I) and not hid(I))
def catmull(faces,sel):
    """One Catmull-Clark step on the selected faces. The rim of the selection stays put and its neighbours are split to match, so there are no cracks."""
    global V,WM,VT,N
    Vl=list(V);Wl=list(WM);Tl=list(VT);S=[f for f,m in zip(faces,sel) if m];K=lambda a,b:(min(a,b),max(a,b))
    fp=[];ef={};vf={};ve={}
    for k,f in enumerate(S):
        I=[i for i,_ in f];fp.append(V[I].mean(0))
        for n,i in enumerate(I):
            j=I[(n+1)%len(I)];e=K(i,j);ef.setdefault(e,[]).append(k);vf.setdefault(i,set()).add(k);ve.setdefault(i,set()).add(e);ve.setdefault(j,set()).add(e)
    rim={e for e,l in ef.items() if len(l)<2};fixed={i for e in rim for i in e}
    for f,m in zip(faces,sel):
        if not m: fixed.update(i for i,_ in f)
    E={}
    for e,l in ef.items():
        a,b=e;E[e]=len(Vl);Vl.append((V[a]+V[b])/2 if e in rim else (V[a]+V[b]+fp[l[0]]+fp[l[1]])/4);Wl.append((WM[a]+WM[b])/2)
    for i,fs in vf.items():
        if i in fixed: continue
        n=len(ve[i]);Fm=np.mean([fp[k] for k in fs],0);Rm=np.mean([(V[a]+V[b])/2 for a,b in ve[i]],0);Vl[i]=(Fm+2*Rm+(n-3)*V[i])/n
    tm={}
    def tmid(a,b):
        k=K(a,b)
        if k not in tm: tm[k]=len(Tl);Tl.append((VT[a]+VT[b])/2)
        return tm[k]
    out=[]
    for f,m in zip(faces,sel):
        n=len(f)
        if m:
            c=len(Vl);I=[i for i,_ in f];Vl.append(V[I].mean(0));Wl.append(WM[I].mean(0));ct=len(Tl);Tl.append(np.mean([VT[t] for _,t in f],0))
            mid=[(E[K(f[k][0],f[(k+1)%n][0])],tmid(f[k][1],f[(k+1)%n][1])) for k in range(n)]
            for k in range(n): out.append([f[k],mid[k],(c,ct),mid[k-1]])
        else:
            q=[]
            for k in range(n):
                q.append(f[k]);e=K(f[k][0],f[(k+1)%n][0])
                if e in E: q.append((E[e],tmid(f[k][1],f[(k+1)%n][1])))
            out.append(q)
    V=np.array(Vl);WM=np.array(Wl);VT=np.array(Tl);return out
# ---- a surfer's arms: the base mesh is slim, so build up muscle and a broader, thicker hand around the bones
def bulk():
    nn=V.copy();mv=np.zeros_like(V);wsum=lambda f:sum((WM[:,i] for i,n in enumerate(names) if f(n)),np.zeros(len(V)))
    def seg(w,a,b,ts,ss_,flat=None,fs=1.0):
        d=b-a;L=np.linalg.norm(d);t=np.clip((nn-a)@d/L**2,0,1);r=nn-a-t[:,None]*d;s=np.interp(t,ts,ss_)
        g=r*(s-1)[:,None]
        if flat is not None: g+=((r@flat)*(fs-1))[:,None]*flat
        mv[:]+=w[:,None]*g
    for sd in('.L','.R'):
        side=lambda n:n.endswith(sd)
        seg(wsum(lambda n:side(n) and n.startswith('upperarm')),H('upperarm01'+sd),H('lowerarm01'+sd),[0,.2,.55,.85,1],[1.08,1.14,1.24,1.15,1.18])
        seg(wsum(lambda n:side(n) and n.startswith('lowerarm')),H('lowerarm01'+sd),H('wrist'+sd),[0,.22,.45,.7,.88,1],[1.18,1.36,1.30,1.17,1.14,1.18])
        a,b,c=H('wrist'+sd),H('finger3-1'+sd),H('finger2-1'+sd)-H('finger5-1'+sd);back=np.cross(c,b-a);back/=np.linalg.norm(back)
        seg(wsum(lambda n:side(n) and n.startswith('wrist')),a,b,[0,.4,1],[1.12,1.10,1.07],back,1.12)
        for f in range(1,6):
            for k in range(1,4):
                n=f'finger{f}-{k}{sd}';seg(wsum(lambda m:m==n),H(n),TL(n),[0,1],[[1.20,1.17,1.13][k-1]]*2)
    V[:]+=mv
bulk()
nbase=len(V)
skinF=catmull(skinF,[np.mean(arm[[i for i,_ in f]])>.45 for f in skinF])
N=vnormals(V,[[i for i,_ in f] for f in skinF+headF]);print('arms subdivided, verts',len(V)-nbase)
sF=fsel(tights,lambda I:hem-.05<np.mean([V[i,1] for i in I])<waist+.035 and np.mean(arm[I])<.3)
# ---- shorts: subdivide the tights twice, then hang them loose
SV=list(V);SW=list(WM);ST=list(VT)
def subdiv(fs):
    ev={};et={};o=[]
    def mid(a,b,d,S,extra=None):
        k=(min(a,b),max(a,b))
        if k not in d: S.append((S[a]+S[b])/2);d[k]=len(S)-1;(extra.append((extra[a]+extra[b])/2) if extra is not None else 0)
        return d[k]
    for f in fs:
        n=len(f);m=[(mid(f[k][0],f[(k+1)%n][0],ev,SV,SW),mid(f[k][1],f[(k+1)%n][1],et,ST)) for k in range(n)]
        SV.append(np.mean([SV[i] for i,_ in f],0));SW.append(np.mean([SW[i] for i,_ in f],0));ST.append(np.mean([ST[t] for _,t in f],0));c=(len(SV)-1,len(ST)-1)
        for k in range(n): o.append([f[k],m[k],c,m[k-1]])
    return o
S1=subdiv(subdiv(sF));used=sorted({i for f in S1 for i,_ in f});SV=np.array(SV);SW=np.array(SW);ST=np.array(ST)
nb={i:set() for i in used}
for f in S1:
    for k in range(4): a,b=f[k][0],f[(k+1)%4][0];nb[a].add(b);nb[b].add(a)
for it in range(5): # relax anatomy away
    q=SV.copy()
    for i in used: q[i]=.4*SV[i]+.6*np.mean([SV[j] for j in nb[i]],0)
    q[:,1]=SV[:,1];SV=q
crotch=hipY-.075
n0=vnormals(SV,[[i for i,_ in f] for f in S1])
for i in used:
    p=SV[i];s=1 if p[0]>0 else -1;h=H('upperleg01.L')*[s,1,1];k=H('lowerleg01.L')*[s,1,1];t=np.clip((h[1]-p[1])/(h[1]-k[1]),0,1);c=h+(k-h)*t+np.array([0,0,.004])
    r=p-c;r[1]=0;l=np.hypot(r[0],r[2]);dn=r/max(l,1e-6);leg=np.clip((crotch+.02-p[1])/.07,0,1);a=math.atan2(r[2],r[0]*s)
    want=max(l*1.05+.010,.086+.026*t);fold=.0045*math.sin(a*5+p[1]*34+s)*math.sin(p[1]*21+a*2)+.004*math.sin(a*9-p[1]*50)
    q=c+dn*(want+fold*(.4+t*1.6));q[1]=p[1];o=p+n0[i]*(.009+.0025*math.sin(p[0]*70)*math.sin(p[1]*55))
    x=o*(1-leg)+q*leg
    if leg>0 and x[0]*s<.004: x[0]=.004*s*leg+x[0]*(1-leg)
    if p[1]>waist-.03: x+=n0[i]*.002
    SV[i]=x
for i in used: SV[i,1]=np.clip(SV[i,1],hem+.004*math.sin(SV[i,0]*60),waist+.010*(SV[i,2]<0))
# own UVs: each leg is a sleeve, so the print has real resolution
uv2=[];S2=[]
def ang(p,s):
    h=H('upperleg01.L');k=H('lowerleg01.L');t=np.clip((h[1]-p[1])/(h[1]-k[1]),0,1);c=h+(k-h)*t;return math.atan2(p[2]-c[2],p[0]*s-c[0])
for f in S1:
    m=np.mean([SV[i] for i,_ in f],0);s=1 if m[0]>0 else -1;am=ang(m,s);am=am if am>-2.2 else am+2*math.pi;q=[]
    for i,_ in f:
        a=ang(SV[i],s);a+=2*math.pi*round((am-a)/(2*math.pi));uv2.append([(.25 if s>0 else .75)+np.clip((a-.94)/(2*math.pi),-.53,.53)*.46,.02+.96*(SV[i,1]-hem+.004)/(waist-hem+.018)]);q.append((i,len(uv2)-1))
    S2.append(q)
S1=S2;ST=np.array(uv2);key2={}
for f in S1:
    for k,(i,j) in enumerate(f):
        kk=(i,round(ST[j][0],4),round(ST[j][1],4));f[k]=(i,key2.setdefault(kk,j))
SN=vnormals(SV,[[i for i,_ in f] for f in S1])
# ---- texture baking: rasterise rest-pose position and normal into UV space
def raster(fs,verts,nor,vt,W_,size):
    P=np.zeros((size,size,3),np.float32);Q=np.zeros((size,size,3),np.float32);C=np.zeros((size,size),bool);VI=np.zeros((size,size),np.int32)
    for f in fs:
        for t in [(0,k,k+1) for k in range(1,len(f)-1)]:
            a=[f[k] for k in t];uv=np.array([[vt[x[1]][0],1-vt[x[1]][1]] for x in a])*size;lo=np.floor(uv.min(0)-1).astype(int);hi=np.ceil(uv.max(0)+1).astype(int);lo=np.maximum(lo,0);hi=np.minimum(hi,size-1)
            X,Y=np.meshgrid(np.arange(lo[0],hi[0]+1)+.5,np.arange(lo[1],hi[1]+1)+.5);d=(uv[1,1]-uv[2,1])*(uv[0,0]-uv[2,0])+(uv[2,0]-uv[1,0])*(uv[0,1]-uv[2,1])
            if abs(d)<1e-9: continue
            u=((uv[1,1]-uv[2,1])*(X-uv[2,0])+(uv[2,0]-uv[1,0])*(Y-uv[2,1]))/d;w=((uv[2,1]-uv[0,1])*(X-uv[2,0])+(uv[0,0]-uv[2,0])*(Y-uv[2,1]))/d;z=1-u-w;m=(u>-.02)&(w>-.02)&(z>-.02)
            yy,xx=np.nonzero(m);yy2=yy+lo[1];xx2=xx+lo[0];b=np.stack([u[m],w[m],z[m]],1);P[yy2,xx2]=b@verts[[x[0] for x in a]];Q[yy2,xx2]=b@nor[[x[0] for x in a]];C[yy2,xx2]=1;VI[yy2,xx2]=np.array([x[0] for x in a])[b.argmax(1)]
    _,(iy,ix_)=EDT(~C,return_indices=True);return P[iy,ix_],Q[iy,ix_]/np.maximum(np.linalg.norm(Q[iy,ix_],axis=-1,keepdims=True),1e-6),C,VI[iy,ix_]
NS=128;vol=[G(np.random.default_rng(k).normal(size=(NS,)*3),1.2,mode='wrap') for k in range(3)];vol=[v/v.std() for v in vol]
def n3(p,f,k=0,oct=1):
    r=0;a=1
    for o in range(oct): r=r+a*map_coordinates(vol[k],[(p[...,c]*f*2**o+31.7*c)%NS for c in range(3)],order=1,mode='grid-wrap');a*=.55
    return r
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def bone_t(p,n):
    a,b=H(n),TL(n);d=b-a;L=np.linalg.norm(d);t=(p-a)@d/L**2;return t,np.linalg.norm(p-a-t[...,None]*d,axis=-1),L
def skin(size=2048):
    P,Q,C,VI=raster(skinF+headF,V,N,VT,WM,size);col=np.zeros((size,size,3));w=lambda k:sum(WM[:,ix[n]] for n in names if any(q in n for q in k))[VI]
    hand=G(w(('wrist','finger')),2);foot=G(w(('foot',)),2);farm=G(w(('lowerarm',)),3);shank=G(w(('lowerleg',)),3)
    mot=.6*n3(P,60,0,3)+.4*n3(P,300,1,2);base=np.array([.385,.232,.148]);col[:]=base
    col*=(1+.075*mot)[...,None];col*=(1+.085*n3(P,22,2,3)[...,None]*np.array([.6,1.0,1.1]));red=np.zeros((size,size));H_=np.zeros((size,size)) # height in metres
    def spot(c,r,amt): 
        nonlocal red;red+=amt*np.exp(-((P-c)**2).sum(-1)/r**2)
    for s in('.L','.R'):
        spot(H('lowerleg01'+s)+[0,0,.05],.055,.5);spot(H('lowerarm01'+s)+[0,0,-.03],.045,.55);spot(H('foot'+s)+[0,-.06,.13],.05,.3)
        for f in range(1,6):
            for k in range(1,4):
                h=H(f'finger{f}-{k}{s}');spot(h,.010,.55)
                t,r,L=bone_t(P,f'finger{f}-{k}{s}');near=(r<.019)
                if k>1 or f==1: # joint creases
                    for dt in(-.0022,0,.0026): x=(t*L-dt)/.0007;H_-=np.where(near,.00042*np.exp(-x*x),0)
    # palms and soles
    ax=[(H('wrist'+s),H('finger3-1'+s),H('finger2-1'+s)-H('finger5-1'+s)) for s in('.L','.R')];palm=np.zeros((size,size))
    for si,(a,b,c) in enumerate(ax):
        nn=np.cross(b-a,c);nn/=np.linalg.norm(nn);nn=nn*(-1 if si==0 else 1);side=(P[...,0]>0)==(si==0);d=Q@nn
        palm+=np.where(side,hand*ss(.05,.55,-d if False else d),0)
    if (palm*(Q[...,1]>.3)).sum()>(palm*(Q[...,1]<-.3)).sum(): # palms face down or forward in the rest pose, never up
        palm=hand*0
        for si,(a,b,c) in enumerate(ax):
            nn=np.cross(b-a,c);nn/=np.linalg.norm(nn);nn=nn*(1 if si==0 else -1);side=(P[...,0]>0)==(si==0);palm+=np.where(side,hand*ss(.05,.55,Q@nn),0)
    sole=foot*ss(-.35,-.85,Q[...,1]);pale=np.clip(palm+sole,0,1)
    H_-=pale*.00025*(1-np.abs(np.clip(n3(P,520,2,2)*1.6,-1,1)))*(np.abs(n3(P,520,2,2))<.22)
    # veins: ridged noise on hands, forearms, feet
    vn=1-np.abs(n3(P*[1,.55,1],95,2,2));ve=ss(.82,1,vn)*np.clip(hand*1.0+farm*.75+foot*.8+shank*.2,0,1)*(1-pale);H_+=.0009*G(ve,1.4)
    # tendons on the back of the hand and foot
    for s in('.L','.R'):
        for f in range(2,6):
            a,b=H('wrist'+s),H(f'finger{f}-1{s}');d=b-a;L=np.linalg.norm(d);t=(P-a)@d/L**2;r=np.linalg.norm(P-a-t[...,None]*d,axis=-1);H_+=np.where((t>.15)&(t<1.02),.0011*np.exp(-(np.maximum(r-.010,0)/.0035)**2)*(1-pale)*hand*ss(.15,.5,t),0)
    # nails
    nail=np.zeros((size,size))
    for s in('.L','.R'):
        for f in range(1,6):
            n=f'finger{f}-3{s}';a,b=H(n),TL(n);d=b-a;L=np.linalg.norm(d);d/=L;t=(P-a)@d/L;dors=-(np.cross(H('finger3-1'+s)-H('wrist'+s),H('finger2-1'+s)-H('finger5-1'+s))*(1 if s=='.L' else -1));dors/=np.linalg.norm(dors)
            if f==1: dors=dors*.35+np.array([0,0,1.0])*.8;dors/=np.linalg.norm(dors)
            dors=dors-d*(dors@d);dors/=np.linalg.norm(dors);sd=np.cross(d,dors);rel=P-(a+b)/2;x=np.abs(rel@sd)/(.0071 if f>1 else .0090);y=(t-.72)/.30;rr=np.linalg.norm(P-a-((P-a)@d)[...,None]*d,axis=-1)
            m=((np.abs(x)**3+np.abs(y)**4)<1)&(Q@dors>.35)&(rr<.024);nail=np.maximum(nail,m.astype(float));spot(a+d*L*.55-dors*.004,.008,.25)
    for s in('.L','.R'): # toenails: tips of the feet, facing up
        a,b=H('foot'+s),TL('foot'+s);zt=P[...,2];tip=(foot>.5)&(Q[...,1]>.55)&(zt>V[:13380,2][WM[:13380,ix['foot'+s]]>.8].max()-.034);cell=n3(P,900,0);nail=np.maximum(nail,(tip&(zt>V[:13380,2][WM[:13380,ix['foot'+s]]>.8].max()-.020)&((P[...,0]>0)==(s=='.L'))).astype(float)*.55)
    nail=G(nail,.8)
    col=col*(1-.55*pale[...,None])+np.array([.66,.38,.28])*.55*pale[...,None]
    red=np.clip(red,0,1)[...,None];col=col*(1-red*[.01,.15,.17])
    col*=1-.12*(G(ve,1.2)[...,None])*[1.0,.55,.35]
    # limb hair, drawn along the limb
    hp=P*[1,.12,1];hr=ss(1.5,2.3,n3(hp,1000,1))*np.clip(farm*.6+shank*1.0,0,1)*(1-pale)*ss(-.6,.5,n3(P,45,2));col*=(1-.38*hr)[...,None]
    fr=ss(2.35,2.9,n3(P,420,2))*(1-pale)*ss(H('spine03')[1],H('neck01')[1],P[...,1]);col*=(1-.28*fr[...,None]*[.6,1,1.1])
    cav=G(H_,1)-G(H_,7);col*=np.clip(1+cav*420,.72,1.12)[...,None]
    # areola, navel shading come from geometry; add colour
    ch=V[8451] if False else None
    col=col*(1-nail[...,None])+np.array([.80,.56,.48])*nail[...,None]
    lun=ss(.0,.0001,G(nail,2.2)-G(nail,.8))*(1-nail);col*=(1-.22*lun)[...,None]
    # skin grain, goose bumps, water beads
    H_+=.00010*n3(P,900,0)+.00012*n3(P,430,1)-(1-nail)*0
    cells=map_coordinates(vol[2],[(P[...,c]*640)%NS for c in range(3)],order=1,mode='grid-wrap')*.5+n3(P,190,0)*.35;bead=ss(1.25,1.55,cells);H_+=.0011*np.sqrt(np.clip(bead,0,1))*(1-hand*.5)
    rough=.50+.05*mot-.10*pale-.24*nail-.34*bead-.10*ss(-.2,1.2,n3(P,16,1,2));rough=np.clip(rough,.10,.75)
    # normal map in UV space
    px=np.maximum(np.linalg.norm(np.gradient(P,axis=1),axis=-1),1e-5),np.maximum(np.linalg.norm(np.gradient(P,axis=0),axis=-1),1e-5);px=[np.clip(q,2e-4,2.5e-3) for q in px]
    gx=np.gradient(H_,axis=1)/px[0];gy=np.gradient(H_,axis=0)/px[1];n=np.stack([-gx,gy,np.ones_like(gx)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
    e=lambda c:np.where(c<.0031308,12.92*c,1.055*np.clip(c,1e-6,1)**(1/2.4)-.055)
    Image.fromarray((np.clip(e(col),0,1)*255).astype(np.uint8)).save(A+'skin.webp',quality=90)
    Image.fromarray((np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,rough],-1)*255).astype(np.uint8)).save(A+'skin_nr.webp',quality=92)
    Image.fromarray((np.clip(e(col),0,1)*255).astype(np.uint8)).resize((900,900)).save('/tmp/skin.png')
def shorts(size=2048):
    P,Q,C,VI=raster(S1,SV,SN,ST,SW,size);x,y,z=P[...,0],P[...,1],P[...,2];s=np.sign(x);leg=np.stack([np.interp(y,[H('lowerleg01.L')[1],H('upperleg01.L')[1]],[H('lowerleg01.L')[k],H('upperleg01.L')[k]]) for k in(0,2)],-1);a=np.arctan2(z-leg[...,1],np.abs(x)-leg[...,0])
    a=np.where(y>crotch+.03,np.arctan2(z,np.abs(x)),a);col=np.zeros((size,size,3));col[:]=[.018,.055,.075]
    # sun-faded geometric side panel
    side=np.exp(-(a/.62)**6);u=a/.62*3;v=(y-hem)*26;tri=np.abs(((v+np.abs(((u*1.0)%2)-1))%1)-.5)*2;pat=ss(.42,.5,tri);band=(np.floor(v)%3);c1=np.array([.66,.60,.47]);c2=np.array([.60,.17,.075]);c3=np.array([.05,.24,.26])
    pc=np.where((band==0)[...,None],c1,np.where((band==1)[...,None],c2,c3))*pat[...,None]+np.array([.02,.05,.065])*(1-pat[...,None]);col=col*(1-side[...,None])+pc*side[...,None]
    st=lambda d,w=.0007:np.exp(-(d/w)**2);dash=(np.sin(P[...,0]*2200+P[...,2]*2200)>-.2);H_=np.zeros((size,size))
    for yy in(hem-.012,hem-.006,waist-.030,waist-.012): m=st(y-yy)*dash;col=col*(1-.55*m[...,None])+np.array([.62,.6,.52])*.55*m[...,None];H_-=.0006*st(y-yy,.0016)
    for e in(-.62,.62): m=st((a-e)*.1,.0008);H_-=.0008*m;col*=(1-.4*m)[...,None]
    wb=ss(waist-.034,waist-.031,y);col=col*(1-wb[...,None])+np.array([.012,.035,.048])*wb[...,None]
    fly=(z>0)&(np.abs(x)<.0016)&(y>crotch+.05);H_-=.001*G(fly.astype(float),1.5)
    lace=(z>0)&(y>waist-.035)&(((np.abs(np.abs(x)-.012+(.0)*y)<.0022)&(y<waist-.0))|((np.abs(np.abs(x)-(.004+(waist-y)*.25))<.002)&(y<waist-.005)));col=np.where(lace[...,None],np.array([.62,.6,.54]),col);H_+=.0018*G(lace.astype(float),1.2)
    H_+=.0022*n3(P*[1,.6,1],36,0,3)*.5+.0010*n3(P*[1,.35,1],130,1,2);wv=np.sin(P[...,0]*5200+P[...,2]*5200)*np.sin(P[...,1]*5200);H_+=.00005*wv
    col*=(1+.10*n3(P,30,1,3)+.03*n3(P,500,2))[...,None];col*=np.clip(1+(G(H_,1)-G(H_,9))*150,.6,1.2)[...,None]
    px=[np.clip(np.linalg.norm(np.gradient(P,axis=k),axis=-1),4e-4,5e-3) for k in(1,0)];n=np.stack([-np.gradient(H_,axis=1)/px[0],np.gradient(H_,axis=0)/px[1],np.ones_like(H_)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
    rough=np.clip(.62+.12*n3(P,40,2,2)*.6,.3,.9);e=lambda c:np.where(c<.0031308,12.92*c,1.055*np.clip(c,1e-6,1)**(1/2.4)-.055)
    Image.fromarray((np.clip(e(col),0,1)*255).astype(np.uint8)).save(A+'shorts.webp',quality=90);Image.fromarray((np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,rough],-1)*255).astype(np.uint8)).save(A+'shorts_nr.webp',quality=90)
skin();shorts()
# ---- close the neck so you cannot look inside yourself
from collections import Counter
ec=Counter();
for f in skinF:
    I=[i for i,_ in f]
    for k in range(len(I)): ec[frozenset((I[k],I[(k+1)%len(I)]))]+=1
ny=H('neck01')[1]-.06;loop=[(f[k],f[(k+1)%len(f)]) for f in skinF for k in range(len(f)) if ec[frozenset((f[k][0],f[(k+1)%len(f)][0]))]==1 and V[f[k][0],1]>ny and V[f[(k+1)%len(f)][0],1]>ny]
c=np.mean([V[a[0]] for a,b in loop],0)-[0,.008,0];rim={a[0] for a,b in loop}|{b[0] for a,b in loop};chest=np.zeros(len(names));chest[ix['spine01']]=1
for i in {i for f in skinF for i,_ in f}:
    n=WM[i,ix['neck01']]+WM[i,ix['head']]
    if i in rim: WM[i]=chest
    elif n>0: WM[i,ix['neck01']]=WM[i,ix['head']]=0;WM[i]+=chest*n  # the collar stays with the chest, however far the head turns
V=np.vstack([V,c]);N=np.vstack([N,[0,1,0]]);WM=np.vstack([WM,chest]);ci=(len(V)-1,loop[0][0][1]);skinF=skinF+[[(b[0],ci[1]),(a[0],ci[1]),ci] for a,b in loop]
# ---- pack
blob=b'';parts={}
for nm,fs,ve,no,t,wm in(('skin',skinF,V,N,VT,WM),('head',headF,V,N,VT,WM),('shorts',S1,SV,SN,ST,SW)):
    m={};I=[];key=[]
    for f in fs:
        q=[]
        for i,j in f:
            k=(i,j) if nm!='head' else (i,0)
            if k not in m: m[k]=len(key);key.append(k)
            q.append(m[k])
        I+=[x for k in range(1,len(q)-1) for x in (q[0],q[k],q[k+1])]
    vi=np.array([k[0] for k in key]);w=wm[vi];o=np.argsort(-w,1)[:,:4];ww=np.take_along_axis(w,o,1);ww/=ww.sum(1,keepdims=True);q=np.floor(ww*255);q[:,0]+=255-q.sum(1)
    pad=lambda b:b+b'\0'*(-len(b)%4);off=len(blob)
    blob+=ve[vi].astype('<f4').tobytes()+pad((no[vi]*127).astype('i1').tobytes())+(np.clip(np.array([t[k[1]] for k in key]),0,1)*65535).astype('<u2').tobytes()+o.astype('u1').tobytes()+q.astype('u1').tobytes()+pad(np.array(I,'<u2').tobytes())
    parts[nm]=[off,len(key),len(I)];print(nm,len(key),len(I)//3)
open(A+'surfer.bin','wb').write(blob);json.dump(dict(parts=parts,bones=bones,eye=[round(float(x),4) for x in eyeL]),open(A+'surfer.json','w'));print(len(blob))
