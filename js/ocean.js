// One continuous mesh for the whole sea. Its columns bunch up around the surfer and around the folding part of each wave.
import * as THREE from 'three';
import { NC, NP, NW } from './sim.js';
import { COMMON, SKY, WAVE, BATHY } from './glsl.js';
const NX = 240, NZ = 188;
export function waveTextures(buf) {
  const u = new Uint16Array(buf), mk = o => { const d = new Uint16Array(NC * NP * 2 * 4); for (let i = 0; i < NC * NP * 2; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = u[i * 12 + o + k]; const t = new THREE.DataTexture(d, NC, NP * 2, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return [mk(0), mk(4), mk(8)];
}
// Board footprint: the sea dips under the hull, darkens around it and foams along the rails, so water never cuts through the deck.
const HULL = `uniform mat4 uBI; uniform vec4 uBD; // world to board; half length, half width, on, wash
vec3 hullPt(vec3 P){return (uBI*vec4(P,1.)).xyz;}`;
const VS = `${COMMON}${WAVE}${BATHY}${HULL}
uniform vec4 uGX[${NX / 4}],uGZ[${NZ / 4}]; uniform sampler2D tWW;
varying vec3 vP,vN,vT; varying vec4 vA,vB; varying vec2 vC;
void main(){
  int i=int(position.x),j=int(position.y); float X=uGX[i>>2][i&3],z=uGZ[j>>2][j&3];
  int w=nearW(X); Srf s=surf(X,z,w); vec3 P=s.P; float H=uW0[w].z;
  // whitewater left behind by every wave that has already broken here
  float tr=0.; for(int k=0;k<${NW};k++){float b=uW0[k].x-X-uW0[k].z*.5;float q=phs(k,z);tr=max(tr,ss(.62,.85,q)*uW2[k].x*step(0.,b)*exp(-b/(uW0[k].z*8.)));}
  float D=distance(cameraPosition,P),nr=ss(1.2,4.5,D);
  // tumbling whitewater is a boiling pile, not a sheet: three sizes of lump, rolling forward
  float brk=ss(.60,.80,s.p)*ss(.25,.8,s.foam)*s.hs;
  if(brk>.01&&D<140.){vec2 q=vec2(s.tex,z);float a=textureLod(tWW,q/17.+vec2(uT*.03,0.),3.).b-.52,b=textureLod(tWW,q/6.5+vec2(uT*.10,0.),2.).b-.52,c=textureLod(tWW,q.yx/2.1+vec2(0.,uT*.22),2.).b-.52;P+=s.N*(a*.42+b*.20+c*.07)*H*brk*nr;P.y+=H*.05*brk*nr;}
  // the lip tears into fingers as it is thrown
  float tip=exp(-pow((s.xi+.13)/.10,2.))*ss(.45,.53,s.p)*ss(.72,.62,s.p)*s.hs*uW1[w].y;
  if(tip>.01){float n=textureLod(tWW,vec2(z/3.1+uT*.05,uT*.13),2.).b-.5,m=textureLod(tWW,vec2(z/.9,uT*.21),1.).b-.5;P+=vec3(.75,-.66,0.)*(n*.42+m*.16)*H*tip*.55;}
  float hl=ss(-.42,-.2,s.xi)*ss(.0,-.16,s.xi)*ss(.44,.5,s.p)*ss(.8,.6,s.p)*s.hs; if(hl>.01)P+=s.N*(textureLod(tWW,vec2(s.tex*.09,z/2.6),2.).b-.5)*.11*H*hl;
  if(uBD.z>.5&&D<5.){vec3 b=hullPt(P);if(b.y<.6){float e=max(abs(b.x)/(uBD.x+.16),abs(b.z)/(uBD.y+.20)),m=ss(1.35,.8,e);P-=vec3(uBI[0][1],uBI[1][1],uBI[2][1])*max(b.y+.052,0.)*m;}}
  vP=P;vN=s.N;vT=s.TX;vA=vec4(s.p,s.foam,s.ao,s.th);vB=vec4(s.tex,z,s.xi,s.hs);vC=vec2(tr,uW0[w].w);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const FS = `${COMMON}${SKY}${BATHY}${HULL}
uniform float uT,uUnder; uniform vec3 uTint; uniform sampler2D tN,tWW,tLace,tReef,tCau;
varying vec3 vP,vN,vT; varying vec4 vA,vB; varying vec2 vC;
void main(){
  vec3 V=cameraPosition-vP; float D=length(V); V/=D; vec3 N0=normalize(vN),T=normalize(vT); vec3 B=cross(T,N0);
  float p=vA.x,ao=vA.z,xi=vB.z; vec2 uv=vB.xy; vec3 amb=mix(uHor,uZen,.55);
  float wall=ss(.27,.44,p)*ss(.84,.72,p)*ss(-.35,.0,xi)*ss(1.15,.75,xi);
  float curt=ss(-.52,-.36,xi)*ss(.0,-.10,xi)*ss(.45,.55,p)*ss(.86,.74,p)*vB.w; // outside of the falling lip
  // ripples: wind chop on the flats, glassy ribs drawn up the face
  vec3 n1=texture2D(tN,uv/12.+uT*vec2(.011,.006)).xyz; vec3 n2=texture2D(tN,uv.yx*vec2(.27,-.27)+uT*vec2(-.021,.016)).xyz;
  vec2 rib=texture2D(tN,uv*vec2(.022,.15)).xy-.5; float far=1./(1.+D*.006);
  vec2 sl=(n1.xy-.5)*mix(.62,.20,wall)+(n2.xy-.5)*mix(.30,.13,wall)+vec2(rib.x*.14,rib.y*.42)*wall; sl*=far;
  vec3 N=normalize(N0-T*sl.x-B*sl.y);
  float dB=bathy(vP.xz),d0=max(dB+vP.y,.15);
  // contact with the board and shade of the surfer
  float shade=1.,wash=0.; if(uBD.z>.5&&D<6.){vec3 b=hullPt(vP);if(abs(b.y)<.7){vec2 q=abs(b.xz)/uBD.xy;float e=pow(q.x*q.x*q.x*q.x+q.y*q.y*q.y,.27);shade=mix(.30,1.,ss(.80,1.75,e));wash=uBD.w*ss(1.9,1.02,e)*ss(-1.,-.2,b.x/uBD.x+.35*uBD.w);}
    vec3 c=vec3(uBI[0][1],uBI[1][1],uBI[2][1]); vec3 S=(uBI*vec4(uSunDir,0.)).xyz; float t=clamp(dot(-b.xz,S.xz)/max(dot(S.xz,S.xz),.02),0.,4.);vec3 q=b+S*t; shade*=1.-.55*ss(.42,.10,length(q.xz*vec2(.8,1.)))*step(q.y,1.6)*step(.0,t);}
  // ---- foam coverage: how much of the surface is aerated here ----
  vec3 la=texture2D(tLace,uv/10.5).rgb,lb=texture2D(tLace,uv.yx/3.3+.37).rgb; float stk=texture2D(tLace,uv*vec2(.040,.30)).r;
  float cov=vA.y*vB.w; cov=max(cov,vC.x*(.70+.35*(n1.z-.5))); cov=max(cov,wall*ss(.55,1.,stk*.7+la.b*.12+lb.g*.25)*.36*ss(.3,.5,p)); cov=max(cov,curt*(.30+.62*stk)); cov=max(cov,wash*(.45+.4*lb.g));
  if(dB<14.)cov=max(cov,.36*ss(.42,.85,textureLod(tLace,uv/67.,2.).r)*ss(14.,5.,dB)*(1.-ss(.2,.36,p)));
  float body=ss(.60,.97,cov),web=la.r*.60+lb.g*.40,foam=0.,ca=1.; vec3 fc=vec3(0.),Hh=normalize(V+uSunDir);
  if(cov>.02){
    vec2 roll=vec2(uT*1.5*ss(.66,.82,p)*vB.w,0.); vec4 w1=texture2D(tWW,uv/6.5+roll*.066),w2=texture2D(tWW,(uv+roll).yx*vec2(.476,-.476)),w3=texture2D(tWW,(uv+roll*1.2)*1.31);
    float h=w1.b*.46+w2.b*.32+w3.b*.22; float fld=mix(web,h*.92+.10*la.b,body*.8); foam=1.-exp(-max(fld-(1.-cov*1.16),0.)*mix(9.,14.,body)); foam=max(foam,body*ss(.9,1.,cov)*.96); foam*=1.-.62*wall*(1.-ss(.35,.7,vA.y))*(1.-ss(.2,.5,wash));
    vec2 g=(w1.xy*2.-1.)*mix(.35,1.,body)+vec2(1.-w2.y*2.,w2.x*2.-1.)*mix(.55,.95,body)+(w3.xy*2.-1.)*.62*ss(60.,8.,D);
    vec3 Nf=normalize(N0*mix(1.7,1.05,body)+T*g.x+B*g.y); ca=mix(1.,w1.a,.80*body)*mix(1.,w2.a,.30+.5*body)*mix(1.,w3.a,.55); ca=pow(ca,.8);
    float nl=dot(Nf,uSunDir),dif=sat(nl*.80+.20)*mix(.35,1.,ao)*mix(.30,1.,ca)*mix(1.,shade,.7),thin=1.-body;
    fc=vec3(.94,.965,.98)*(uSunCol*(.41*dif+.16*pow(sat(dot(-V,uSunDir)*.6+.4),4.)*(.35+.65*thin))+amb*.82*mix(.38,1.,ao)*(.26+.74*ca)*(.62+.38*Nf.y)*mix(1.,shade,.5));
    fc*=mix(vec3(.42,.74,.82),vec3(1.),ss(.10,.72,ca+.25*(1.-body)*foam)); fc+=uSunCol*pow(sat(dot(Nf,Hh)),48.)*.42*dif;
  }
  vec3 col;
  if(gl_FrontFacing){
    float nv=sat(dot(N,V)),sunUp=uSunDir.y;
    // ---- light that goes into the water ----
    vec3 Rr=refract(-V,normalize(mix(N0,N,mix(.42,.2,ss(4.,30.,D)))),.7519); float ty=max(-Rr.y,.0),t=min(d0/max(ty,.02),45.); float deep=ss(4.,18.,dB);
    vec3 ext=vec3(.42,.100,.064)/uTint; vec3 light=uSunCol*(.25+.75*sunUp)*.62+amb*.8;
    vec3 wb=mix(vec3(.008,.092,.118),vec3(.003,.024,.058),deep)*uTint; wb=mix(wb,vec3(.004,.050,.074)*uTint,ss(.15,.5,vB.w*ss(.1,.4,p))*(1.-deep)*.8);
    wb=mix(wb,vec3(.045,.235,.250)*uTint,sat(cov*1.1)*(1.-.6*wall)*.62); // milky, bubble-filled water around foam
    vec3 refr=wb*light*(1.-exp(-t*vec3(.30,.24,.22)))*mix(.45,1.,ao);
    float rf=ss(55.,6.,D)*.86*(1.-.8*ss(.12,.55,vB.w*max(0.,vP.y)*.22)*ss(.1,.3,p))*(1.-.75*ss(.1,.7,cov)); if(dB<13.&&rf>.01&&ty>.03){
      float lod=.2+log2(max(1.,.15*(D+t)/max(nv,.10))); vec2 h=vP.xz+Rr.xz*t; float hh=textureLod(tReef,h/13.,lod+2.5).a*1.2; t=max(t-hh*.8/max(ty,.02),.05); h=vP.xz+Rr.xz*t;
      vec4 r=textureLod(tReef,h/13.,lod); r.rgb*=.66; float big=textureLod(tReef,h/171.,3.).a; vec3 rc=mix(r.rgb,vec3(.50,.44,.32)*(.8+.4*textureLod(tN,h/2.,lod).z),ss(150.,260.,h.x)*.75); rc*=.80+.5*big;
      vec2 cu=h/4.6; float cz=min(textureLod(tCau,cu+uT*vec2(.028,.018),max(lod-1.,0.)).r,textureLod(tCau,cu*.83-uT*vec2(.022,-.026),max(lod-1.,0.)).g); cz=cz*cz*5.;
      float dd=max(d0-hh,.0); vec3 li=uSunCol*(.46+.90*cz*exp(-dd*.12))*sunUp*mix(.3,1.,ao)*shade+amb*.7;
      refr=mix(refr,refr*.9+rc*li*exp(-ext*(t*1.3+dd*1.3+.6)),rf);
    }
    if(cov>.04&&cov<.9&&D<60.){float s=texture2D(tLace,(uv+uSunDir.xz*.22)/10.5).r*.6+lb.g*.4;refr*=1.-.50*ss(0.,.16,s-(1.-cov*1.16))*(1.-foam);} // foam throws its shadow into the water
    refr*=mix(shade,1.,.25);
    // sun glowing through the thin lip and crest
    float ph=.32+1.5*pow(sat(dot(-V,uSunDir)*.6+.4),3.); vec3 sss=mix(uSunCol,vec3(dot(uSunCol,vec3(.333))),.7)*vec3(.13,.58,.58)*uTint*exp(-vA.w*vec3(1.15,.34,.30))*ph*vB.w*ss(.22,.45,p); refr+=sss*.30*(.34+.55*stk+1.1*(rib.y+.18)+.5*(n1.x-.5));
    refr+=uSunCol*vec3(.02,.16,.15)*uTint*vB.w*ss(.25,.5,p)*ss(.2,-.25,xi-.25)*exp(-vA.w*.18)*.35;
    // ---- reflection ----
    vec3 R=reflect(-V,normalize(mix(N0,N,.38))); float open=ss(.35,.95,R.z*vC.y),vis=mix(max(ao,open*.8),1.,ss(.5,.95,ao)); float up=ss(-.40,.12,R.y); R.y=sqrt(R.y*R.y+.014); R=normalize(R);
    vec3 sky=skyLod(R,clamp(4.2+D*.03,4.2,6.)); vec3 wat=wb*light*1.3+sss*.5; vec3 refl=mix(wat,sky,up*vis);
    float F=.02+.98*pow(1.-nv,5.); F*=mix(1.,.72,ss(20.,220.,D))*mix(.5,1.,shade);
    col=mix(refr,refl,F);
    float a=clamp(.05+D*.0011,.05,.30),a2=a*a,nh=sat(dot(N,Hh)),q=nh*nh*(a2-1.)+1.; col+=uSunCol*min(a2/(PI*q*q)*(.02+.98*pow(1.-sat(dot(V,Hh)),5.))*.35,9.)*ss(.25,.8,ao)*step(0.,dot(N0,uSunDir)+.25)*shade;
    col=mix(col,max(fc+sss*.42*(1.-body*.6),col*1.15),foam);
  } else {
    // looking up from below: the bright circle overhead, mirror-like water around it
    vec3 n=-normalize(mix(N0,N,.45)); vec3 Rf=refract(-V,n,1.333); vec3 teal=vec3(.02,.20,.24)*uTint*(uSunCol*.3+amb); float k=ss(.0,.30,dot(Rf,N0))*step(.001,dot(Rf,Rf)); vec3 s=dot(Rf,Rf)>.001?skyLod(normalize(vec3(Rf.x,abs(Rf.y)+.05,Rf.z)),2.5)*.9+uSunCol*4.*pow(sat(dot(normalize(Rf+1e-5),uSunDir)),220.):teal;
    float Fr=1.-k*(1.-pow(1.-sat(abs(dot(V,n))),4.)); col=mix(s,teal,Fr); col*=.55+.9*n1.z; col=mix(col,teal*(1.3+1.3*ca),foam*.85);
  }
  if(uUnder>.5){vec3 uc=vec3(.008,.11,.145)*uTint*(uSunCol*.35+amb); col=mix(uc,col,exp(-D*.13));}
  else {float fo=1.-exp(-D/3800.); col=mix(col,uHor*.93,fo*fo*.96+fo*.04);}
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Ocean {
  constructor(U) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(NX * NZ * 3), idx = new Uint16Array((NX - 1) * (NZ - 1) * 6); let k = 0;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { pos[(j * NX + i) * 3] = i; pos[(j * NX + i) * 3 + 1] = j; }
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1; idx.set([a, c, b, b, c, d], k); k += 6; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.gx = Array.from({ length: NX / 4 }, () => new THREE.Vector4()); this.gz = Array.from({ length: NZ / 4 }, () => new THREE.Vector4());
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...U, uGX: { value: this.gx }, uGZ: { value: this.gz } }, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
    this.xs = []; const e = t => Math.sign(t) * (Math.exp(Math.abs(t)) - 1); this.rel = Array.from({ length: 401 }, (_, i) => e((i / 200 - 1) * 7.2) * .28 * 11); // probe offsets
  }
  layout(px, pz, waves) {
    // columns
    const near = waves.list.slice().sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px)).slice(0, 2); const xs = [];
    for (const r of this.rel) xs.push(px + r); for (const w of near) for (let i = -40; i <= 40; i++) xs.push(w.x + i / 40 * 1.6 * w.H); xs.sort((a, b) => a - b); const X = xs.filter(x => x > -4200 && x < 720); X.unshift(-4200); X.push(720);
    const dens = x => { let d = 1 / (.30 + .115 * Math.abs(x - px)); for (const w of near) { const u = (x - w.x) / w.H, b = Math.exp(-(((u - .12) / .62) ** 4)); if (b > .01) d = Math.max(d, b / (.0165 * w.H + .0055 * Math.abs(px - w.x))); } return d; };
    const cum = [0]; for (let i = 1; i < X.length; i++) cum.push(cum[i - 1] + (X[i] - X[i - 1]) * .5 * (dens(X[i]) + dens(X[i - 1]))); let j = 0; const tot = cum[cum.length - 1];
    for (let i = 0; i < NX; i++) { const t = i / (NX - 1) * tot; while (j < X.length - 2 && cum[j + 1] < t) j++; const f = (t - cum[j]) / (cum[j + 1] - cum[j] || 1); this.gx[i >> 2].setComponent(i & 3, X[j] + (X[j + 1] - X[j]) * f); }
    // rows, snapped so the pattern does not swim as you travel
    const h = NZ / 2, snap = Math.round(pz / .5) * .5; for (let i = 0; i < NZ; i++) { const q = i - h + .5, a = Math.abs(q), n = a < 70 ? .19 / .046 * (Math.exp(.046 * a) - 1) : 0, z = a < 70 ? n : .19 / .046 * (Math.exp(.046 * 70) - 1) + 4.75 / .2 * (Math.exp(.2 * (a - 70)) - 1); this.gz[i >> 2].setComponent(i & 3, snap + Math.sign(q) * z); }
  }
}
