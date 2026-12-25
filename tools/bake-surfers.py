# Adds to the male surfer made by bake-body.py: a female surfer on the same 60-bone rig and UVs, the male hips that
# bake-body.py leaves out under the boardshorts (needed under a wetsuit), and hair for both. Uses the CC0 MakeHuman data.
# usage: python3 bake-surfers.py <path to makehuman/data>
import numpy as np, json, sys, os
from scipy.sparse import lil_matrix, csr_matrix
from scipy.sparse.linalg import spsolve
D=sys.argv[1]+'/';A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','')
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
        s=l.split()
        if l[0]!='#' and len(s)==4: V[int(s[0])]+=w*np.array([float(x) for x in s[1:]])
for e in('african','asian','caucasian'): tgt(f'macrodetails/{e}-female-young.target',1/3)
# lean and athletic, the build of someone who paddles every day
for n,w in(('averagemuscle-averageweight',.40),('maxmuscle-averageweight',.30),('averagemuscle-minweight',.30)): tgt(f'macrodetails/universal-female-young-{n}.target',w)
tgt('macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions.target',.75)
tgt('breast/female-young-averagemuscle-averageweight-averagecup-maxfirmness.target',.8)
V*=.1
# ---- rig: the same bones in the same order as the male
male=json.load(open(A+'surfer.json'));mb=open(A+'surfer.bin','rb').read()
R=json.load(open(D+'rigs/default.mhskel'));J=R['joints'];W=json.load(open(D+'rigs/default_weights.mhw'))['weights'];par={n:b['parent'] for n,b in R['bones'].items()}
names=[b['name'] for b in male['bones']];ix={n:i for i,n in enumerate(names)}
def up(n):
    if n.startswith('neck'): return 'neck01'
    while n not in ix: n=par[n]
    return n
nv=len(V);WM=np.zeros((nv,len(names)))
for n,l in W.items():
    for i,w in l:
        if i<nv: WM[i,ix[up(n)]]+=w
WM/=np.maximum(WM.sum(1,keepdims=True),1e-9)
body=[f for gg,f in F if gg=='body'];used=np.array(sorted({i for f in body for i,_ in f}))
eyev=[i for gg,f in F if gg=='helper-l-eye' for i,_ in f]
V[:,1]-=V[used,1].min();V*=male['eye'][1]/V[eyev][:,1].mean() # one eye height, so one set of poses fits both
head=lambda n:V[J[R['bones'][n]['head']]].mean(0);tail=lambda n:V[J[R['bones'][n]['tail']]].mean(0)
bones=[dict(name=b['name'],parent=b['parent'],head=[round(float(x),5) for x in head(b['name'])],tail=[round(float(x),5) for x in tail(b['name'])]) for b in male['bones']]
H=lambda n:head(n);MH=lambda n:np.array(male['bones'][ix[n]]['head'])
# ---- the male again, on base-mesh vertices. UV corners identify each one.
def part(n):
    o,c,t=male['parts'][n];pad=lambda x:x+(-x&3);p=np.frombuffer(mb,'<f4',c*3,o).reshape(-1,3);o+=c*12;o=pad(o+c*3);uv=np.frombuffer(mb,'<u2',c*2,o).reshape(-1,2);return p,uv
look={};
for f in body:
    for i,j in f: look.setdefault(tuple((np.clip(VT[j],0,1)*65535).astype(int)),set()).add(i)
def base(p,t): # mirrored parts share UVs, so take the nearer of the candidates
    c=look.get(tuple(int(x) for x in t));return min(c,key=lambda i:((V[i]-p)**2).sum()) if c else None
mean=lambda P,f,k:np.mean([P[i,k] for i,_ in f])
M=np.full((nv,3),np.nan)
p,uv=part('skin');v2=np.array([base(a,q) for a,q in zip(p,uv)]);M[v2]=p
o,c,t=male['parts']['skin'];pad=lambda x:x+(-x&3);off=o+c*12
for k in(3,4,4,4): off=pad(off+c*k)
have={frozenset(v2[k]) for k in np.frombuffer(mb,'<u2',t,off).reshape(-1,3)}
rest=[f for f in body if frozenset(x[0] for x in f[:3]) not in have] # head and hips. The head part keeps no UVs, but it does keep face order.
mhF=[f for f in rest if mean(V,f,1)>1.3];p,_=part('head');key=list(dict.fromkeys(i for f in mhF for i,_ in f));assert len(key)==len(p),(len(key),len(p));M[key]=p
print('build difference',np.nanpercentile(np.linalg.norm(M-V,axis=1),[50,95,100]).round(3));gone=[i for i in used if np.isnan(M[i,0])];print('hidden male vertices',len(gone))
nb={i:set() for i in used}
for f in body:
    for k in range(len(f)): a,b=f[k][0],f[(k+1)%len(f)][0];nb[a].add(b);nb[b].add(a)
# fill the hidden hips with the female shape plus the smoothest change of build that meets the visible skin (biharmonic)
order={i:k for k,i in enumerate(used)};n=len(used);L=lil_matrix((n,n))
for i in used:
    k=order[i];L[k,k]=1
    for j in nb[i]: L[k,order[j]]=-1/len(nb[i])
L=L.tocsr();B=(L.T@L).tocsr();u=np.array([order[i] for i in gone]);kn=np.array([order[i] for i in used if not np.isnan(M[i,0])]);dl=np.zeros((n,3));dl[kn]=(M-V)[used[kn]]
for c in range(3): dl[u,c]=spsolve(B[u][:,u].tocsc(),-(B[u][:,kn]@dl[kn,c]))
for i in gone: M[i]=V[i]+dl[order[i]]
def normals(P,fs):
    N=np.zeros_like(P)
    for f in fs:
        q=P[f];c=np.cross(q[1]-q[0],q[2]-q[0])+(np.cross(q[2]-q[0],q[3]-q[0]) if len(f)==4 else 0)
        for i in f:N[i]+=c
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
bf=[[i for i,_ in f] for f in body]
# ---- cloth bridges the small hollows and points of the body, so smooth what a swimsuit covers
def smooth(P,w,it=30):
    P=P.copy();act=[i for i in used if w[i]>.01]
    for _ in range(it):
        Q={i:P[list(nb[i])].mean(0) for i in act}
        for i in act: P[i]+=(Q[i]-P[i])*.6*w[i]
    return P
st=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
bust=max(used[(np.abs(V[used,0])>.04)&(np.abs(V[used,0])<.14)&(V[used,1]>1.1)&(V[used,1]<1.36)],key=lambda i:V[i,2]);bp=V[bust].copy();bp[0]=abs(bp[0]);print('bust',bp,'hip',H('upperleg01.L'),'eye',V[eyev].mean(0),'shoulder',H('upperarm01.L'),'male',MH('upperarm01.L'))
ax=np.abs(V[:,0]);d=np.sqrt((ax-bp[0])**2+(V[:,1]-bp[1])**2+(V[:,2]-bp[2])**2)
V=smooth(V,st(.075,.040,d),46)
V=smooth(V,.55*st(.05,.10,ax)*st(.93,.98,V[:,1])*st(1.09,1.03,V[:,1])*(ax<.22),16)
hy=H('upperleg01.L')[1];V=smooth(V,st(.060,.030,np.hypot(V[:,0],(V[:,1]-(hy-.075))*.8))*.9,14);my=MH('upperleg01.L')[1];M=smooth(M,st(.085,.045,np.hypot(M[:,0],(M[:,1]-(my-.07))*.8)),30)
# ---- faces
ny=H('neck01')[1];armw=np.array([sum(WM[i,ix[n]] for n in names if any(k in n for k in('arm','wrist','finger','shoulder','clavicle'))) for i in range(nv)])
def split(P,ny):
    hd=lambda f:mean(P,f,1)>ny-.012+.10*(mean(P,f,2)<-.02) and np.mean([armw[i] for i,_ in f])<.3
    return [f for f in body if not hd(f)],[f for f in body if hd(f)],[f for f in body if not hd(f) and max(P[i,1] for i,_ in f)>ny-.045 and np.mean([armw[i] for i,_ in f])<.5]
fs,fh,fn=split(V,ny)
hips=[f for f in rest if mean(V,f,1)<1.3];print('male hip faces',len(hips))
_,_,mnF=split(M,MH('neck01')[1])
# ---- hair: a displaced shell over the scalp, and for the woman a tied-back tail
rng=np.random.default_rng(5);T_=rng.random((64,64))
def vn(x,y):
    x=np.asarray(x)%64;y=np.asarray(y)%64;i=np.floor(x).astype(int);j=np.floor(y).astype(int);f=x-i;h=y-j;f=f*f*(3-2*f);h=h*h*(3-2*h);a=lambda p,q:T_[p%64,q%64]
    return (a(i,j)*(1-f)+a(i+1,j)*f)*(1-h)+(a(i,j+1)*(1-f)+a(i+1,j+1)*f)*h
def hair(P,fem):
    ey=male['eye'][1];eye=P[eyev].mean(0);hi=np.array([i for f in (fh if fem else mhF) for i,_ in f]);top=P[hi,1].max();back=P[hi,2].min();frontz=P[hi,2].max();cz=(back+eye[2])*.5-.004;c=np.array([0,ey+.035,cz]);NN=normals(P,bf)
    # hairline height around the head: forehead, temple, over the ear, nape
    def line(a): # a = 0 front .. pi back
        return np.interp(a,[0,.5,.95,1.25,1.6,2.1,np.pi],[.066,.062,.036,.004,-.002,-.052,-.078] if fem else [.066,.060,.030,.000,-.004,-.050,-.066])+ey
    rays=[];nu,nt=96,30;tri=[]
    for f in (fh if fem else mhF)+(fn if fem else mnF):
        q=[P[i] for i,_ in f];tri.append((q[0],q[1],q[2]));len(q)==4 and tri.append((q[0],q[2],q[3]))
    tri=np.array(tri);e1=tri[:,1]-tri[:,0];e2=tri[:,2]-tri[:,0]
    def hit(o,d):
        p=np.cross(d,e2);de=(e1*p).sum(1);t0=o-tri[:,0];u=(t0*p).sum(1)/np.where(abs(de)<1e-12,1e-12,de);q=np.cross(t0,e1);v=(q@d)/np.where(abs(de)<1e-12,1e-12,de);t=(e2*q).sum(1)/np.where(abs(de)<1e-12,1e-12,de);ok=(u>-1e-4)&(v>-1e-4)&(u+v<1.0001)&(t>.02)&(t<.24)
        return t[ok].min() if ok.any() else .1
    pos=[];uv=[];idx=[];ws=[]
    crown=np.array([0,1,-.30]);crown/=np.linalg.norm(crown)
    for a in range(nu+1):
        th=a/nu*2*np.pi;az=abs(np.arctan2(np.sin(th),np.cos(th)));dirh=np.array([np.sin(th),0,np.cos(th)])
        lo=np.arctan2(line(az)-c[1],.095);
        for k in range(nt+1):
            s=k/nt;el=np.pi/2+(lo-np.pi/2)*s;d_=np.cos(el)*dirh+np.sin(el)*np.array([0,1,0]);r=hit(c,d_)
            soft=st(0,.30,s);ph=np.arctan2(d_[0],d_[1]+.25)*10 if fem else th*7/.98+1.6*s;clump=vn(ph+40,(d_[2]*2 if fem else s*2.6)+3)*.6+vn(ph*2.7+9,(d_[2]*3 if fem else s*5)+9)*.4;clump=.5+(clump-.5)*soft;edge=st(1,.80,s);full=(.007+.0065*clump if fem else .008+.017*clump*(1-.35*s))*edge+.0012
            if not fem: full+=.010*st(.75,.25,s)*st(1.5,.2,az)*vn(th*5,2)*soft
            q=c+d_*(r+full);pos.append(q);uv.append((ph/40+.5,d_[2]*.25+.3) if fem else (a/nu,s));ws.append((1,0))
    for a in range(nu):
        for k in range(nt): i=a*(nt+1)+k;j=i+nt+1;idx+=[(i,i+1,j+1,j)]
    if fem:
        # tail: gathered at the back of the crown, falling between the shoulder blades
        base=c+np.array([0,.045,-.085]);base[2]=c[2]-hit(c,np.array([0,.35,-.94]))*.94-.006;base[1]=c[1]+.040;n0=len(pos);ns,nr=26,14
        for k in range(ns+1):
            t=k/ns;p=base+np.array([.006*np.sin(t*5),.012*np.sin(min(1,t*4)*np.pi)-.285*t**1.25,-.046*np.sin(min(1,t*2.2)*np.pi/2)+.012*t]);rad=(.013+.020*np.sin(np.pi*min(1,t*1.25+.08))**.8)*(1-t**5) if t>.05 else .012+.006*(t<.03)
            for a in range(nr+1):
                q=a/nr*2*np.pi;rr=rad*(1+.24*(vn(a%nr*1.9+7,t*3+20)-.5));pos.append(p+np.array([np.cos(q)*rr*1.15,.0,np.sin(q)*rr*.8]));uv.append((a/nr*.4+.3,t*1.6+1));ws.append((1-.55*st(.35,1,t),.55*st(.35,1,t)))
        for k in range(ns):
            for a in range(nr): i=n0+k*(nr+1)+a;idx+=[(i,i+1,i+nr+2,i+nr+1)]
    pos=np.array(pos);N=normals(pos,[list(q) for q in idx]);
    for k in range(nt+1): N[k]=N[nu*(nt+1)+k]=(N[k]+N[nu*(nt+1)+k])/2
    pole=N[[a*(nt+1) for a in range(nu+1)]].mean(0)
    for a in range(nu+1): N[a*(nt+1)]=pole
    N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    w=np.zeros((len(pos),len(names)));w[:,ix['head']]=[x[0] for x in ws];w[:,ix['spine01']]=[x[1] for x in ws]
    return pos,N,np.array(uv),idx,w
# ---- pack. 'twin' is where the same spot sits on the male, so one skin shader fits both.
def pack(items,extra,fn):
    blob=b'';parts={};pad=lambda b:b+b'\0'*(-len(b)%4)
    for nm,(P,N,uv,fs,w,twin) in items.items():
        off=len(blob);o=np.argsort(-w,1)[:,:4];ww=np.take_along_axis(w,o,1);ww/=ww.sum(1,keepdims=True);q=np.floor(ww*255);q[:,0]+=255-q.sum(1);I=[]
        for f in fs: I+=[f[0],f[1],f[2]]+([f[0],f[2],f[3]] if len(f)==4 else [])
        blob+=P.astype('<f4').tobytes()+pad((N*127).astype('i1').tobytes())+(np.clip(uv/(1 if uv.max()<=1 else 4),0,1)*65535).astype('<u2').tobytes()+o.astype('u1').tobytes()+q.astype('u1').tobytes()+pad(np.array(I,'<u2').tobytes())+(twin.astype('<f4').tobytes() if twin is not None else b'')
        parts[nm]=[off,len(P),len(I)]+([1] if twin is not None else []);print(fn,nm,len(P),len(I)//3)
    open(A+fn+'.bin','wb').write(blob);json.dump(dict(parts=parts,**extra),open(A+fn+'.json','w'));print(fn,len(blob))
def mesh(P,N,fs,twin=None):
    m={};key=[];o=[]
    for f in fs:
        q=[]
        for i,j in f:
            if (i,j) not in m: m[(i,j)]=len(key);key.append((i,j))
            q.append(m[(i,j)])
        o.append(q)
    v=[k[0] for k in key];return P[v],N[v],VT[[k[1] for k in key]],o,WM[v],twin[v] if twin is not None else None
NF=normals(V,bf);NM=normals(M,bf)
pack({'skin':mesh(V,NF,fs,M),'head':mesh(V,NF,fh+fn,M),'hair':(*hair(V,True),None)},dict(bones=bones,eye=[0,round(float(V[eyev][:,1].mean()),4),round(float(V[eyev][:,2].mean()),4)],bust=[round(float(x),4) for x in bp]),'surfer_f')
ME=M.copy();ME[eyev]=np.array(male['eye'])
pack({'hips':mesh(M,NM,hips),'head':mesh(M,NM,mhF+mnF),'hair':(*hair(ME,False),None)},{},'surfer_m')
