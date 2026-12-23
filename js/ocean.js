// One continuous mesh for the whole sea. Its columns bunch up around the surfer and around the folding part of each wave.
import * as THREE from 'three';
import { NC, NP, NW } from './sim.js';
import { COMMON, SKY, WAVE, BATHY } from './glsl.js';
const NX = 240, NZ = 188;
export function waveTextures(buf) {
  const u = new Uint16Array(buf), mk = o => { const d = new Uint16Array(NC * NP * 2 * 4); for (let i = 0; i < NC * NP * 2; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = u[i * 12 + o + k]; const t = new THREE.DataTexture(d, NC, NP * 2, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return [mk(0), mk(4), mk(8)];
}
const VS = `${COMMON}${WAVE}${BATHY}
uniform vec4 uGX[${NX / 4}],uGZ[${NZ / 4}]; uniform sampler2D tFoam;
varying vec3 vP,vN,vT; varying vec4 vA,vB; varying vec2 vC;
void main(){
  int i=int(position.x),j=int(position.y); float X=uGX[i>>2][i&3],z=uGZ[j>>2][j&3];
  int w=nearW(X); Srf s=surf(X,z,w); vec3 P=s.P;
  // whitewater left behind by every wave that has already broken here
  float tr=0.; for(int k=0;k<${NW};k++){float b=uW0[k].x-X-uW0[k].z*.5;float q=phs(k,z);tr=max(tr,ss(.62,.85,q)*uW2[k].x*step(0.,b)*exp(-b/(uW0[k].z*7.)));}
  float D=distance(cameraPosition,P);
  if(s.foam>.05&&D<90.){float n=textureLod(tFoam,vec2(s.tex,z)/9.,1.).g-.45,m=textureLod(tFoam,vec2(s.tex,z)/3.3+uT*.05,1.).g-.45;P+=s.N*(n*.13+m*.05)*uW0[w].z*ss(.3,1.,s.foam)*ss(.66,.82,s.p)*ss(1.5,5.,D);}
  vP=P;vN=s.N;vT=s.TX;vA=vec4(s.p,s.foam,s.ao,s.th);vB=vec4(s.tex,z,s.xi,s.hs);vC=vec2(tr,uW0[w].w);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const FS = `${COMMON}${SKY}${BATHY}
uniform float uT,uUnder; uniform vec3 uTint; uniform sampler2D tN,tFoam,tReef,tCau;
varying vec3 vP,vN,vT; varying vec4 vA,vB; varying vec2 vC;
void main(){
  vec3 V=cameraPosition-vP; float D=length(V); V/=D; vec3 N0=normalize(vN),T=normalize(vT); vec3 B=cross(T,N0);
  float p=vA.x,ao=vA.z,xi=vB.z; vec2 uv=vB.xy; vec3 amb=mix(uHor,uZen,.55);
  float wall=ss(.27,.44,p)*ss(.84,.72,p)*ss(-.35,.0,xi)*ss(1.15,.75,xi);
  // ripples: wind chop on the flats, glassy ribs drawn up the face
  vec3 n1=texture2D(tN,uv/12.+uT*vec2(.011,.006)).xyz; vec3 n2=texture2D(tN,uv.yx*vec2(.27,-.27)+uT*vec2(-.021,.016)).xyz;
  vec2 rib=texture2D(tN,uv*vec2(.022,.15)).xy-.5; float far=1./(1.+D*.006);
  vec2 sl=(n1.xy-.5)*mix(.62,.20,wall)+(n2.xy-.5)*mix(.30,.13,wall)+vec2(rib.x*.14,rib.y*.42)*wall; sl*=far;
  vec3 N=normalize(N0-T*sl.x-B*sl.y);
  float dB=bathy(vP.xz),d0=max(dB+vP.y,.15);
  // foam
  vec3 f1=texture2D(tFoam,uv/8.3).rgb,f2=texture2D(tFoam,uv/2.7+.37).rgb; float stk=texture2D(tFoam,uv*vec2(.021,.17)).r;
  float cov=vA.y*vB.w; cov=max(cov,vC.x*(.62+.25*n1.z)); cov=max(cov,wall*ss(.70,1.,stk*.7+.35*f2.r)*.42); if(dB<14.)cov=max(cov,.30*ss(.5,.85,textureLod(tFoam,uv/61.,1.).r)*ss(14.,5.,dB)*(1.-ss(.2,.36,p)));
  float fh=f1.r*.58+f2.r*.42,foam=sat((fh-(1.-cov*1.22))*mix(3.2,5.,cov)); foam*=mix(1.,.8+.2*f2.b,1.-cov); float fd=f1.g*.55+f2.g*.45;
  vec3 col;
  if(gl_FrontFacing){
    float nv=sat(dot(N,V)),sunUp=uSunDir.y;
    // ---- light that goes into the water ----
    vec3 Rr=refract(-V,normalize(mix(N0,N,mix(.42,.2,ss(4.,30.,D)))),.7519); float ty=max(-Rr.y,.0),t=min(d0/max(ty,.02),45.); float deep=ss(4.,18.,dB);
    vec3 ext=vec3(.40,.085,.058)/uTint; vec3 light=uSunCol*(.25+.75*sunUp)*.62+amb*.8;
    vec3 body=mix(vec3(.008,.092,.118),vec3(.003,.024,.058),deep)*uTint; body=mix(body,vec3(.004,.050,.074)*uTint,ss(.15,.5,vB.w*ss(.1,.4,p))*(1.-deep)*.8);
    vec3 refr=body*light*(1.-exp(-t*vec3(.30,.24,.22)))*mix(.45,1.,ao);
    float rf=ss(70.,9.,D)*.92*(1.-.8*ss(.12,.55,vB.w*max(0.,vP.y)*.22)*ss(.1,.3,p)); if(dB<13.&&rf>.01&&ty>.03){
      float lod=.4+log2(max(1.,.15*(D+t)/max(nv,.10))); vec2 h=vP.xz+Rr.xz*t; float hh=textureLod(tReef,h/15.,lod+3.).a; t=max(t-hh*.7/max(ty,.02),.05); h=vP.xz+Rr.xz*t;
      vec4 r=textureLod(tReef,h/15.,lod); r.rgb=mix(vec3(dot(r.rgb,vec3(.3,.5,.2))),r.rgb,.72)*.66; float big=textureLod(tReef,h/171.,3.).a; vec3 rc=mix(r.rgb,vec3(.50,.44,.32)*(.8+.4*textureLod(tN,h/2.,lod).z),ss(.52,.18,big)*ss(1.2,3.5,dB)*.85+ss(150.,260.,h.x)*.7);
      vec2 cu=h/4.6; float ca=min(textureLod(tCau,cu+uT*vec2(.028,.018),max(lod-1.,0.)).r,textureLod(tCau,cu*.83-uT*vec2(.022,-.026),max(lod-1.,0.)).g); ca=ca*ca*5.;
      float dd=max(d0-hh,.0); vec3 li=uSunCol*(.42+1.35*ca*exp(-dd*.12))*sunUp*mix(.3,1.,ao)+amb*.7;
      refr=mix(refr,refr*.9+rc*li*exp(-ext*(t*1.3+dd*1.3+.8)),rf);
    }
    // sun glowing through the thin lip and crest
    float ph=.32+1.5*pow(sat(dot(-V,uSunDir)*.6+.4),3.); vec3 sss=mix(uSunCol,vec3(dot(uSunCol,vec3(.333))),.7)*vec3(.15,.60,.58)*uTint*exp(-vA.w*vec3(1.15,.34,.30))*ph*vB.w*ss(.22,.45,p); refr+=sss*.34*(.35+.9*stk);
    refr+=uSunCol*vec3(.02,.16,.15)*uTint*vB.w*ss(.25,.5,p)*ss(.2,-.25,xi-.25)*exp(-vA.w*.18)*.35;
    // ---- reflection ----
    vec3 R=reflect(-V,normalize(mix(N0,N,.38))); float open=ss(.35,.95,R.z*vC.y),vis=mix(max(ao,open*.8),1.,ss(.5,.95,ao)); float up=ss(-.40,.12,R.y); R.y=sqrt(R.y*R.y+.014); R=normalize(R);
    vec3 sky=skyLod(R,clamp(4.2+D*.03,4.2,6.)); vec3 wat=body*light*1.3+sss*.5; vec3 refl=mix(wat,sky,up*vis);
    float F=.02+.98*pow(1.-nv,5.); F*=mix(1.,.72,ss(20.,220.,D));
    col=mix(refr,refl,F);
    vec3 Hh=normalize(V+uSunDir); float a=clamp(.05+D*.0011,.05,.30),a2=a*a,nh=sat(dot(N,Hh)),q=nh*nh*(a2-1.)+1.; col+=uSunCol*min(a2/(PI*q*q)*(.02+.98*pow(1.-sat(dot(V,Hh)),5.))*.35,9.)*ss(.25,.8,ao)*step(0.,dot(N0,uSunDir)+.25);
    float bmp=0.; if(cov>.3){float fl=clamp(log2(max(1.,D*.16/max(nv,.12))),0.,6.); vec2 so=uSunDir.xz*.016; bmp=(textureLod(tFoam,uv/8.3+so,fl).g-textureLod(tFoam,uv/8.3-so,fl).g)*.9+(textureLod(tFoam,uv/27.+so*.7,fl).g-textureLod(tFoam,uv/27.-so*.7,fl).g)*1.1; bmp*=ss(.3,.8,cov); } float nl=sat(dot(N0,uSunDir)*.7+.3+(fd-.5)*.5); vec3 fc=vec3(.84,.96,1.0)*(uSunCol*nl*.50*mix(.25,1.,ao)+amb*.85*mix(.45,1.,ao))*(.42+.62*fd)*clamp(1.-bmp*1.5,.45,1.35); fc+=sss*.10;
    col=mix(col,mix(col*1.25+fc*.35,fc,ss(.15,.75,foam)),foam);
  } else {
    // looking up from below: the bright circle overhead, mirror-like water around it
    vec3 n=-normalize(mix(N0,N,.45)); vec3 Rf=refract(-V,n,1.333); vec3 teal=vec3(.02,.20,.24)*uTint*(uSunCol*.3+amb); float k=ss(.0,.30,-dot(Rf,N0)*-1.)*step(.001,dot(Rf,Rf)); vec3 s=dot(Rf,Rf)>.001?skyLod(normalize(vec3(Rf.x,abs(Rf.y)+.05,Rf.z)),2.5)*.9+uSunCol*4.*pow(sat(dot(normalize(Rf+1e-5),uSunDir)),220.):teal;
    float Fr=1.-k*(1.-pow(1.-sat(abs(dot(V,n))),4.)); col=mix(s,teal,Fr); col*=.55+.9*n1.z; col=mix(col,teal*1.9,foam*.8);
  }
  if(uUnder>.5){vec3 fc=vec3(.008,.11,.145)*uTint*(uSunCol*.35+amb); col=mix(fc,col,exp(-D*.13));}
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
