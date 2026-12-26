// Spray. The lip's impact and the bore replay droplets from the baked fluid simulation; the veil off the crest, drops torn from the lip
// and the spit are placed on the GPU from the wave itself. Every sprite is lit from the real sun direction.
import * as THREE from 'three';
import { COMMON, WAVE, SPLASH, SIM } from './glsl.js';
import { LITE } from './device.js';
const quad = (n, extra) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const k in extra) g.setAttribute(k, extra[k]); g.instanceCount = n; return g; };
// atlas: 8x8 cells. books 0 burst, 1 sheet, 2 mist, 3 droplets; 16 frames each. RGB = light from above, right, left. A = density
const BOOK = `varying vec4 vUv; varying vec4 vK; varying vec4 vS;
vec2 cellUV(float book,float f,vec2 q){f=clamp(f,0.,15.);float r=book*2.+floor(f/8.),c=mod(f,8.);return (vec2(c,7.-r)+clamp(q*.5+.5,.02,.98))*.125;}
void frames(float book,float k,vec2 q,float flip){float f=k*15.,a=floor(f);if(flip<0.)q.x=-q.x;vUv=vec4(cellUV(book,a,q),cellUV(book,a+1.,q));vK.y=f-a;vec3 s=(viewMatrix*vec4(uSunDir,0.)).xyz;float r=max(s.x*flip,0.),l=max(-s.x*flip,0.);vS=vec4(max(s.y,0.),r,l,s.z);}`;
const FS = `uniform sampler2D tSplash; uniform vec3 uSunCol,uHor,uZen; varying vec4 vUv; varying vec4 vK; varying vec4 vS; // vK: alpha, frame blend, shade, softness
void main(){vec4 t=mix(texture2D(tSplash,vUv.xy),texture2D(tSplash,vUv.zw),vK.y);float a=t.a*vK.x;if(a<.006)discard;
  float back=max(-vS.w,0.),front=max(vS.w,0.);float L=vS.x*t.r+vS.y*t.g+vS.z*t.b+front*.62+back*(.30+1.15*(1.-t.a));float occ=.36+.64*(t.r*.5+t.g*.25+t.b*.25);
  vec3 c=vec3(.95,.97,.985)*(uSunCol*L*.29*vK.z+mix(uHor,uZen,.45)*.56*occ*(.6+.4*vK.z));c*=mix(vec3(.62,.82,.88),vec3(1.),smoothstep(.10,.75,t.r*.6+t.g*.2+t.b*.2+back*.25));gl_FragColor=vec4(c,min(a,.96));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export class WaveSpray {
  constructor(U, n = LITE ? 520 : 1040) {
    const id = new Float32Array(n); for (let i = 0; i < n; i++) id[i] = (i * 0.6180339887) % 1; this.n = n; // shuffled, so thinning the count thins every kind equally
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uHero: { value: 0 }, uAmt: { value: 1 } }, fragmentShader: FS, vertexShader: `${COMMON}${WAVE}
attribute float id; uniform int uHero; uniform float uAmt; uniform vec3 uSunDir; ${BOOK}
void main(){
  int w=uHero; vec4 W=uW0[w]; float H=W.z,dir=W.w,c=uW2[w].z,vp=uW2[w].y,hol=uW1[w].y; vec4 s0=h4(id*917.13+1.); int ty=id<.30?0:id<.42?3:id<.54?4:5;
  float T=sqrt(H/9.81),life=ty==0?2.1:ty==3?1.15:ty==5?T*(1.05+.9*s0.y):1.5; float ph=uT/life+s0.x,cy=floor(ph),k=ph-cy,age=k*life; vec4 r=h4(id*413.7+cy*13.1),g=h4(id*735.3+cy*7.7+4.);
  float zeta=ty==0?mix(1.32,-2.3,r.x):ty==3?mix(-.45,-2.6,r.x):ty==5?mix(-.92,-4.2,r.x*r.x*.55+r.x*.45):0.;
  // Some of it belongs to the lip running the other way from the peak.
  bool oth=h4(id*57.31+3.).x<.30; float way=oth?-dir:dir,zb=oth?uW4[w].x+dir*uPk.w*age:W.y-dir*vp*age,z=zb+way*zeta*H,xb=W.x-c*age+wobv(w,z); float S=uW1[w].x,p=P0(max(zeta,oth?(z-W.y)*dir/H:(uW4[w].x-z)*dir/H)+lag(w,z,uT-age))*S*(1.-.62*ss(-15.,40.,z*dir-uW1[w].z)),hs=hsv(w,z)*ss(.0,.2,uW2[w].x);
  vec3 P=vec3(0.,-60.,0.); float low=H*hs*lev(w,.5,p); vec2 size=vec2(0.); float al=0.,book=2.,rot=0.,base=0.,flip=g.w>.5?1.:-1.,L=sqrt(H),shd=1.;
  if(ty==0){ // offshore wind tearing a veil off the crest
    float on=ss(.32,.43,p)*ss(.86,.72,p),lx=mix(-.41,edgeXi(p),r.y); vec4 A=mix(textureLod(tA,tuv(lx,p,1.),0.),textureLod(tA,tuv(lx,p,0.),0.),hol);
    // Linear drag on droplets. Fine spray reaches wind speed faster than the coarse drops.
    bool fine=r.w>.27;
    float tau=fine?.68:1.55, travel=tau*(1.-exp(-age/tau));
    float lift=sat(-uWind.x*.14),gust=.82+.25*sin(z*.72+uT);
    vec2 drift=uWind.xy*(age-travel)*gust;
    P=vec3(xb+(lx+hs*A.x)*H+c*travel+drift.x,
           low+H*hs*A.y+(1.25+2.35*g.y+lift*1.7)*L*.45*age-(fine?1.67:4.6)*age*age,
           z+drift.y+(g.z-.5)*1.8*age);
    size=H*vec2(.09+.39*k,.055+.30*k)*(.53+.65*r.z);
    al=on*(.26+.26*uWind.z+.28*lift)*ss(1.,.28,k)*ss(0.,.09,k)*ss(-2.3,-1.5,zeta);
    book=fine?2.:3.; if(!fine){al*=1.1;size*=.59;}
    rot=(g.x-.5)*.87;}
  else if(ty==3){ // heavy droplets flung off the lip and out of the impact
    float on=ss(.47,.56,p)*ss(.86,.72,p)*mix(.4,1.,hol),lp=step(.5,r.w); float lip=edgeXi(p); vec4 A=mix(textureLod(tA,tuv(lip,p,1.),0.),textureLod(tA,tuv(lip,p,0.),0.),hol); P=lp>.5?vec3(xb+H*(lip+hs*A.x)+c*1.05*age,low+H*hs*A.y-3.*age*age+age*1.5,z):vec3(xb+H*1.15*hs+c*1.08*age,low+H*.16*hs+age*L*2.6*(.5+r.y)-4.6*age*age,z); P.xz+=uWind.xy*age*age*.12;size=H*vec2(.09+.22*k)*(.6+.6*r.z); al=on*1.2*ss(0.,.05,k)*(1.-k*.5); book=3.;}
  else if(ty==5){ // haze blown out of the impact: it leaves the toe of the lip low and shoreward, then hangs and drifts
    float on=ss(.56,.64,p)*ss(1.,.86,p)*mix(.6,1.,hol),G=sqrt(9.81*H),thin=r.w*r.w;
    // A hollow lip lands like a plank, so the water leaves in a fan centred about 40 degrees above the flats.
    float ang=mix(.30,1.02,g.x),spd=G*mix(.45,1.15,r.y)*mix(.75,1.,hol),tau=T*(.34+.5*r.z),e=tau*(1.-exp(-age/tau));
    vec2 v0=vec2(c*.62+cos(ang)*spd,sin(ang)*spd);
    P=vec3(xb+H*(1.02+.30*g.y)+v0.x*e+uWind.x*(age-e)*.8,low+H*.03+v0.y*e-1.15*age*age,z+(g.z-.5)*G*.34*e+uWind.y*(age-e)*.8);
    vec2 sv=(viewMatrix*vec4(v0*exp(-age/tau)+vec2(uWind.x,-1.5)*.5,0.,0.)).xy; rot=atan(sv.y,sv.x);
    size=H*${LITE ? 'vec2(.15+.38*k,.10+.31*k)' : 'vec2(.18+.44*k,.13+.36*k)'}*(.6+.75*r.z);
    al=on*mix(${LITE ? '.76,.38' : '.44,.24'},thin)*ss(0.,.08,k)*pow(1.-k,1.1)*ss(-4.2,-2.9,zeta);
    book=g.w<.22?1.:2.; if(book<1.5){size*=.62;al*=1.35;} shd=.72+.28*r.w;}
  else { // spit: the barrel exhales
    // Each parcel retains its radial position as the jet expands. Don't re-seed in flight.
    float t0=uW2[w].w-s0.x*.63;
    k=t0/1.52;
    if(t0>0.&&k<1.){
      float impulse=1.-exp(-t0*1.85),a=s0.y*6.283+k*.8;
      float run=impulse*sqrt(9.81*H)*2.65;
      vec2 spread=vec2(cos(a),sin(a))*sqrt(s0.z)*(.14*H+.15*run);
      float zz=W.y+dir*(-1.48*H+run*(.72+.48*s0.w)-vp*.42*t0);
      P=vec3(W.x+wobv(w,zz)+H*.52+spread.x,H*(.32-uPk.z)+spread.y*.85-.85*t0*t0,zz);
      P.xz+=uWind.xy*k*k*.55;
      size=H*vec2(.055+.24*k)*(.72+s0.z*.53);
      al=.48*ss(1.,.18,k)*ss(0.,.06,k)*hol;
      book=s0.w<.37?3.:2.;flip=s0.z>.5?1.:-1.;
      shd=.62+.41*impulse; rot=(s0.w-.5)*5.2+(s0.y-.5)*k;
    }else k=0.;}
  al*=uAmt; float dist=distance(P,cameraPosition); size=min(size,vec2(max(.6,dist*.30)));
  vec3 rt=normalize(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])),up=normalize(mix(vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),vec3(0.,1.,0.),base)); vec2 q=position.xy; float cr=cos(rot),sr=sin(rot); vec2 e=vec2(q.x*cr-q.y*sr,q.x*sr+q.y*cr)*size; P+=rt*e.x+up*(e.y+size.y*base*.93);
  vec4 mv=viewMatrix*vec4(P,1.); float nf=ty==5?ss(2.5,11.,-mv.z):ty==4?ss(1.5,6.5,-mv.z):ss(.6,2.6,-mv.z); /* haze never fills the view on its own */ al*=nf; if(al<.006||nf<=0.){gl_Position=vec4(2.,2.,2.,1.);vUv=vec4(0.);vK=vec4(0.);vS=vec4(0.);return;} mv.z+=min(size.x*.30,-mv.z*.2); gl_Position=projectionMatrix*mv; frames(book,k,q,flip); vK.x=al;vK.z=shd;vK.w=0.;
}` });
    this.mesh = new THREE.Mesh(quad(n, { id: new THREE.InstancedBufferAttribute(id, 1) }), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
}
// Resolve the continuous sheet into drops on both sides of the moving rim.
// The FLIP tank starts at impact. Before that, solve short ballistic paths
// with a size-dependent drag time, then a separate upward rebound fan.
export class LipSpray {
  constructor(U,n=5400) {
    this.n=n;
    const keys=Float32Array.from({length:n},(_,i)=>(.5+i)/n);
    const mat=this.mat=new THREE.ShaderMaterial({
      uniforms:{...U,uHero:{value:0}}, transparent:true, depthWrite:false,
      vertexShader:`${COMMON}${WAVE}
      uniform int uHero;
      attribute float key;
      varying vec2 q;
      varying vec3 light;
      uniform vec3 uSunDir;
      void main(){
        gl_Position=vec4(2.,2.,2.,1.);
        q=position.xy;light=vec3(0.);
        int w=uHero;
        vec4 W=uW0[w];float H=W.z,dir=W.w,c=uW2[w].z,vp=uW2[w].y,ho=uW1[w].y;
        float tau=sqrt(H/9.81), scale=H/tau;
        vec4 seed=h4(key*7801.);
        bool splash=seed.z<.33;
        bool sheet=!splash&&seed.z>.74;
        float life=tau*(splash?.58:sheet?.18:.39)*(.58+.90*seed.w);
        float clock=uT/life+seed.x,age=fract(clock)*life, birth=uT-age;
        vec4 r=h4(key*3851.+floor(clock)*3.71),g=h4(key*957.+floor(clock)*5.2);
        float eta=splash?mix(-1.73,-.90,r.x):mix(-1.10,.04,r.x);
        bool oth=fract(seed.w*17.3)<.30;
        float z=oth?uW4[w].x-dir*(eta*H-uPk.w*age):W.y+dir*(eta*H-vp*age);
        float gain=uW1[w].x*(1.-.62*ss(-15.,40.,z*dir-uW1[w].z));
        float h=hsv(w,z);
        float p=P0(max(eta,oth?(z-W.y)*dir/H:(uW4[w].x-z)*dir/H)+lag(w,z,birth))*gain;
        float source=ss(.436,.49,p)*ss(.28,.65,h);if(!splash)source*=mix(.5,1.,coat(w,z));
        if(source<.01)return;
        vec3 x,vel;
        float spread=r.y-.5;
        if(splash){
          // The rising sheet accelerates from the impact toe into clean water.
          source*=ss(.55,.60,p);
          x=vec3(1.12+.23*spread,.025,z/H);
          vel=vec3(c/scale+.17+.77*g.y,.25+1.09*r.w,(g.x-.5)*.98);
        }else{
          float xi=edgeXi(p)+.046*spread;
          vec2 a=tuv(xi,p,0.),b=tuv(xi,p,1.);
          vec4 A=mix(textureLod(tA,b,0.),textureLod(tA,a,0.),ho);
          vec2 fold=mix(textureLod(tC,b,0.),textureLod(tC,a,0.),ho).zw;
          source*=.40+.50*fold.x+.49*fold.y;
          vec2 dp=mix(textureLod(tB,b,0.),textureLod(tB,a,0.),ho).zw;
          float edge=ligament(z,birth,H);
          x=vec3(xi+h*A.x+.69*edge,h*A.y-.85*edge,z/H);
          float dpdt=(1.-p)*.273*vp/scale;
          vel=vec3(c/scale,0.,0.)+vec3(clamp(dp*dpdt*h,vec2(-.19,-1.1),vec2(.85,.3)),0.);
          vel+=vec3(.91*g.x-.23,.94*g.y-.59,.58*g.z-.29);
          source*=ho*ss(.605,.55,p);
        }
        x*=H; x.y+=H*h*lev(w,.5,p);
        x.x+=W.x-c*age+wobv(w,z);
        float size=pow(r.z,3.);
        float drag=tau*(sheet?1.34:.23+.90*r.z);
        vec3 terminal=vec3(uWind.x,-9.81*drag,uWind.y);
        float e=exp(-age/drag);
        vec3 dv=vel*scale-terminal;
        x+=terminal*age+dv*drag*(1.-e);
        vec4 mv=viewMatrix*vec4(x,1.);
        if(mv.z>-.25||x.y<-.12*H)return;
        vec2 v=(viewMatrix*vec4(terminal+dv*e,0.)).xy;
        float speed=length(v),t=age/life;
        vec2 ax=speed>.01?v/speed:vec2(0.,1.);
        float radius=H*(sheet?.006+.016*size:.00045+.00165*size);

        float rad=min(-mv.z*(sheet?.045:.0045),max(-mv.z*.0012,radius));
        float blur=min(rad*2.,speed*(sheet?.009:.0017));
        float alpha=source*ss(0.,.064,t)*ss(1.,.66,t)*ss(.30,1.4,-mv.z)*min(1.,radius/rad);
        mv.xy+=ax*q.y*(rad+blur)+vec2(ax.y,-ax.x)*q.x*rad;
        gl_Position=projectionMatrix*mv;
        light=vec3(min(.99,alpha),sheet?-seed.y-.01:seed.y,pow(sat(dot(normalize(x-cameraPosition),uSunDir)),6.));
      }`,
      fragmentShader:`
        uniform vec3 uSunCol,uHor,uZen;
        uniform sampler2D tShred;
        varying vec2 q;
        varying vec3 light;
        void main(){
          float r=dot(q,q);
          if(r>1.)discard;
          float glint=exp(-10.*dot(q-vec2(.20,.34),q-vec2(.20,.34)));
          vec3 c=mix(uHor,uZen,.42)*(.54+r)+uSunCol*(.26+.74*light.z+glint*3.6);
          if(light.y<0.){
            float cell=floor(-light.y*15.);
            vec2 uv=(vec2(mod(cell,4.),floor(cell/4.))+.49*q+.5)*.25;
            vec4 t=texture2D(tShred,uv);
            gl_FragColor=vec4(c*(.54+.52*t.r),.86*light.x*t.a);
          }else gl_FragColor=vec4(c,light.x*(.28+.55*light.y)*(1.-smoothstep(.48,1.,r)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.mesh=new THREE.Mesh(quad(n,{key:new THREE.InstancedBufferAttribute(keys,1)}),mat);
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=7;
  }
}
// Droplets from the fluid simulation. Each instance is one slot of flight paths in one stretch of the crest; the stretches stay put while the break runs past.
const NS = 1536, FAR = 768, TA = 4, TB = 5, DUP = 2; // every path is flown by two droplets a moment apart
const FS2 = FS.replace('min(a,.96)', 'min(a,.94)').replace('*.29*vK.z', '*.33*vK.z').replace('.36+.64*', '.44+.62*').replace('smoothstep(.10,.75,', 'smoothstep(.0,.45,');
export class SimSpray {
  constructor(U) {
    const n = (NS * TA + FAR * TB) * DUP, id = new Float32Array(n * 2), ord = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(((i * 7919 + 104729) % 65537) / 65537 * (i + 1)); [ord[i], ord[j]] = [ord[j], ord[i]]; }
    ord.forEach((q0, i) => { const M = NS * TA + FAR * TB, q = q0 % M, two = q0 >= M ? .5 : 0; const near = q < NS * TA; id[i * 2] = (near ? q % NS : (q - NS * TA) % FAR) + two; id[i * 2 + 1] = near ? Math.floor(q / NS) : 100 + Math.floor((q - NS * TA) / FAR); }); this.n = n;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uHero: { value: 0 }, uGrow: { value: 1 } }, fragmentShader: FS2.replace(/tSplash/g, 'tShred'), vertexShader: `${COMMON}${WAVE}${SPLASH}
attribute vec2 id; uniform int uHero; uniform float uGrow; uniform highp sampler2D tTrk; uniform vec3 uSunDir; varying vec4 vUv,vK,vS;
void main(){
  gl_Position=vec4(2.,2.,2.,1.);vUv=vK=vS=vec4(0.); int w=uHero; vec4 W=uW0[w]; float H=W.z,dir=W.w,Wz=1.5*H,s=W.y*dir,K=uW3[w].x; bool bore=id.y>99.;
  // which stretch of crest, and how long since the lip came down there
  float n0=floor((s-(bore?4.1:.85)*H)/Wz),n=n0-(bore?id.y-100.:id.y); vec4 r=h4(id.x*7.31+n*3.7+W.x*0.),g=h4(id.x*3.17+91.); float z0=(n+.75)*Wz*dir,l;
  int sl=int(id.x); if(bore){l=loopL(w);}else{ // each droplet keeps its own clock from the moment the lip reached it
    float zs=texelFetch(tTrk,ivec2(sl,20),0).z; l=(simAge(w,z0)-.45)*16.; vec4 q=texelFetch(tTrk,ivec2(sl,int(clamp(l,0.,63.))),0); l=(simAge(w,(n+q.z/1.5)*Wz*dir)-.45)*16.; if(l<0.||l>63.)return;}
  if(fract(id.x)>.25)l=bore?64.+mod(l-64.+.9+r.w*1.2,60.):min(l+.9+r.w*1.2,63.);
  float a=floor(l),f=l-a; float nx=bore?(a>122.5?64.:a+1.):min(a+1.,63.); vec4 A=texelFetch(tTrk,ivec2(sl,int(a)),0),B=texelFetch(tTrk,ivec2(sl,int(nx)),0); float aA=fract(A.w),aB=fract(B.w); if(aA+aB<.02||A.y<-5.&&B.y<-5.)return; if(A.y<-5.)A.xyz=B.xyz; if(B.y<-5.)B.xyz=A.xyz; vec3 dv=B.xyz-A.xyz; if(dot(dv,dv)>.12){if(f<.5)B=A;else A=B;dv=vec3(0.);}
  vec3 q=mix(A.xyz,B.xyz,f); float al=mix(aA,aB,f)*(bore?1.-ss(.6,1.,(id.y-100.)/6.):1.),li=mix(floor(A.w),floor(B.w),f)/15.;
  if(fract(id.x)>.25)q+=(vec3(g.z,g.w,r.z)-.5)*vec3(.07,.06,.09);
  float z=(n+q.z/1.5)*Wz*dir,p=phs(w,z),hs=hsv(w,z),age=simAge(w,z); if(p<.50||hs<.08)return; al*=ss(.08,.4,hs)*(bore?ss(3.6,4.4,age):ss(4.4,3.7,age)); float amp=hs*mix(.55,1.,max(uW1[w].y,ss(.7,.85,p)));
  vec3 P=vec3(W.x+wobv(w,z)+H*(q.x+.62*q.y*amp),H*(q.y*amp*.66+hs*lev(w,1.2,p)),z); vec3 v=vec3(dv.x+.62*dv.y,dv.y*.66,dv.z*dir)*H*16.;
  bool mist=g.x>.93; P.xz+=uWind.xy*(mist?.086:.016)*max(0.,q.y)*H; float big=pow(g.y,3.); float sz=(mist?H*(.09+.16*g.z):min(H,3.+.35*H)*(.011+.040*big))*uGrow; al*=mist?.17:mix(.80,.62,big);
  float dist=distance(P,cameraPosition),mn=dist*.0016; if(sz<mn){al*=sz/mn;sz=mn;} sz=min(sz,dist*(mist?.20:.045)); al*=ss(.35,1.4,dist); if(al<.01)return;
  vec4 mv=viewMatrix*vec4(P,1.); vec2 vs=(viewMatrix*vec4(v,0.)).xy; float sp=length(vs),st=mist?0.:min(sp*.030/sz*.5,1.5); vec2 ax=sp>.05?vs/sp:vec2(0.,1.); float an=mist?0.:ss(.1,1.,st); vec2 e=position.xy; float ra=r.x*6.283; vec2 rr=vec2(cos(ra),sin(ra)); ax=normalize(mix(rr,ax,an)); vec2 o=ax*e.y*(1.+st)*sz+vec2(ax.y,-ax.x)*e.x*sz*(1.-.25*an); mv.xy+=o; mv.z+=min(sz*.4,-mv.z*.2);
  gl_Position=projectionMatrix*mv; float c=floor(r.y*16.); vec2 uv=(vec2(mod(c,4.),3.-floor(c/4.))+clamp(e*.5+.5,.01,.99))*.25; vUv=vec4(uv,uv);
  vec3 sl3=(viewMatrix*vec4(uSunDir,0.)).xyz; vec2 X=vec2(ax.y,-ax.x); float sy=dot(sl3.xy,ax),sx=dot(sl3.xy,X); vS=vec4(max(sy,0.)+.35*max(-sy,0.),max(sx,0.),max(-sx,0.),sl3.z); vK=vec4(al,0.,.55+.60*li,0.);
}` });
    this.mesh = new THREE.Mesh(quad(n, { id: new THREE.InstancedBufferAttribute(id, 2) }), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
}
export function simTextures(h, t) { // splash.bin, spray.bin
  const a = new THREE.Data3DTexture(new Uint8Array(h), 64, 48, SIM.N + 1); a.format = THREE.RedFormat; a.minFilter = a.magFilter = THREE.LinearFilter; a.wrapS = a.wrapR = THREE.ClampToEdgeWrapping; a.wrapT = THREE.RepeatWrapping; a.unpackAlignment = 1; a.needsUpdate = true;
  const b = new THREE.DataTexture(new Uint16Array(t), NS, SIM.N, THREE.RGBAFormat, THREE.HalfFloatType); b.minFilter = b.magFilter = THREE.NearestFilter; b.needsUpdate = true; return [a, b];
}
// Pool for water thrown by the surfer: tail-whip rooster tails, rail spray, hands, paddle splashes, bubbles.
export class Splash {
  constructor(U, n = 440) {
    this.n = n; this.i = 0; this.d = new Float32Array(n * 4); this.e = new Float32Array(n * 4); this.v = new Float32Array(n * 3); this.p = Array.from({ length: n }, () => ({ life: 0, max: 1, s0: 0, s1: 0, a: 0, g: 0, dr: 0 }));
    const A = this.A = new THREE.InstancedBufferAttribute(this.d, 4), B = this.B = new THREE.InstancedBufferAttribute(this.e, 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, fragmentShader: FS, vertexShader: `${COMMON} attribute vec4 a,b; uniform vec3 uSunDir; ${BOOK} void main(){if(b.x<.004){gl_Position=vec4(2.,2.,2.,1.);vUv=vec4(0.);vK=vec4(0.);vS=vec4(0.);return;} vec2 q=position.xy;float ca=cos(b.y),sa=sin(b.y);vec2 r=vec2(q.x*ca-q.y*sa,q.x*sa+q.y*ca)*a.w;vec4 mv=viewMatrix*vec4(a.xyz,1.);mv.xy+=r;float al=b.x*ss(.10,.45,-mv.z);gl_Position=projectionMatrix*mv;frames(b.w,b.z,q,1.);vK.x=al;vK.z=1.;}` });
    this.mesh = new THREE.Mesh(quad(n, { a: A, b: B }), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
  }
  // book: 0 burst, 1 sheet, 2 mist, 3 droplets
  emit(x, y, z, vx, vy, vz, s0, s1, life, a, book = 3, g = 9.8, rot = Math.random() * 6.3, dr = 0) { const i = this.i = (this.i + 1) % this.n, q = this.p[i]; q.life = q.max = life; q.s0 = s0; q.s1 = s1; q.a = a; q.g = g; q.dr = dr; this.d.set([x, y, z, s0], i * 4); this.v.set([vx, vy, vz], i * 3); this.e.set([a, rot, 0, book], i * 4); }
  step(dt) { for (let i = 0; i < this.n; i++) { const q = this.p[i]; if (q.life <= 0) { this.e[i * 4] = 0; continue; } q.life -= dt; const k = 1 - q.life / q.max; if (q.dr > 0) { const f = Math.exp(-q.dr * dt); this.v[i * 3] *= f; this.v[i * 3 + 1] *= f; this.v[i * 3 + 2] *= f; } this.v[i * 3 + 1] -= q.g * dt; for (let c = 0; c < 3; c++) this.d[i * 4 + c] += this.v[i * 3 + c] * dt; this.d[i * 4 + 3] = q.s0 + (q.s1 - q.s0) * k; this.e[i * 4] = q.a * (1 - k * k); this.e[i * 4 + 2] = Math.min(1, .12 + k * .85); } this.A.needsUpdate = this.B.needsUpdate = true; }
}
