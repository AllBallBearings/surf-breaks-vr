// Splashes: every sprite is a frame from a simulated burst of droplets, lit from the real sun direction.
// Lip feathering, impact explosions, rolling whitewater, droplets and barrel spit are all placed on the GPU from the wave itself.
import * as THREE from 'three';
import { COMMON, WAVE } from './glsl.js';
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
  constructor(U, n = 270) {
    const id = new Float32Array(n); for (let i = 0; i < n; i++) id[i] = (i * 0.6180339887) % 1; this.n = n; // shuffled, so thinning the count thins every kind equally
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uHero: { value: 0 }, uAmt: { value: 1 } }, fragmentShader: FS, vertexShader: `${COMMON}${WAVE}
attribute float id; uniform int uHero; uniform float uAmt; uniform vec3 uSunDir; ${BOOK}
void main(){
  int w=uHero; vec4 W=uW0[w]; float H=W.z,dir=W.w,c=uW2[w].z,vp=uW2[w].y,hol=uW1[w].y; vec4 s0=h4(id*917.13+1.); int ty=id<.27?0:id<.49?1:id<.73?2:id<.90?3:4;
  float life=ty==0?2.4:ty==1?1.55:ty==2?1.25:ty==3?1.15:1.5; float ph=uT/life+s0.x,cy=floor(ph),k=ph-cy,age=k*life; vec4 r=h4(id*413.7+cy*13.1),g=h4(id*735.3+cy*7.7+4.);
  float zeta=ty==0?mix(.60,-3.0,r.x):ty==1?mix(-.90,-3.3,pow(r.x,1.6)):ty==2?mix(-2.7,-14.,r.x*r.x*.6+r.x*.4):ty==3?mix(-.45,-2.6,r.x):0.;
  float zb=W.y-dir*vp*age,z=zb+dir*zeta*H,xb=W.x-c*age+wobv(w,z); float S=uW1[w].x,p=P0(zeta)*S*(1.-.62*ss(-15.,40.,z*dir-uW1[w].z)),hs=hsv(w,z)*ss(.0,.2,uW2[w].x);
  vec3 P=vec3(0.,-60.,0.); vec2 size=vec2(0.); float al=0.,book=2.,rot=0.,base=0.,flip=g.w>.5?1.:-1.,L=sqrt(H),shd=1.;
  if(ty==0){ // offshore wind tearing a veil off the crest
    float on=ss(.35,.45,p)*ss(.86,.72,p),lx=mix(-.40,-.13,r.y); vec4 A=mix(textureLod(tA,tuv(lx,p,1.),0.),textureLod(tA,tuv(lx,p,0.),0.),hol);
    P=vec3(xb+(lx+hs*A.x)*H+c*.84*age-age*age*(2.6+2.2*g.x),H*hs*A.y+age*(1.0+2.4*g.y)*L*.35-1.3*age*age,z+(g.z-.5)*1.8*age); size=H*vec2(.12+.34*k,.09+.24*k)*(.7+.7*r.z); al=on*.50*(1.-k)*ss(0.,.07,k); book=r.w<.36?3.:2.; if(book>2.5){al*=1.8;size*=.9;} rot=(g.x-.5)*.6;}
  else if(ty==1){ // the lip detonating on the water in front, thrown up in towers and sheets
    float on=ss(.55,.60,p)*ss(.90,.76,p)*mix(.30,1.,hol); book=r.w<.55?0.:1.; size=vec2(H*hs*(book<.5?.62+.36*r.y:.80+.35*r.y)); size.y*=.80+.55*r.z; P=vec3(xb+H*hs*(1.10+.12*g.x)+c*1.015*age,-.06*H+.3,z); base=1.; al=on*.88*ss(0.,.03,k); shd=.55+.65*g.y;}
  else if(ty==2){ // rolling whitewater throwing itself forward
    float on=ss(.72,.82,p)*hs,lx=mix(-.2,1.35,r.y); vec4 A=textureLod(tA,tuv(lx,p,0.),0.); book=r.w<.42?1.:r.w<.72?0.:2.; size=vec2(H*(.26+.26*r.z)*(book>1.5?.9:1.)); size.y*=.75; P=vec3(xb+H*(lx+hs*A.x)+c*(.985+.05*g.x)*age,H*hs*A.y-.07*H,z+(g.z-.5)*2.*age); base=book>1.5?.3:1.; al=on*(book>1.5?.42:.90)*ss(0.,.06,k)*ss(1.,.8,k); shd=.6+.6*g.y;}
  else if(ty==3){ // heavy droplets flung off the lip and out of the impact
    float on=ss(.47,.56,p)*ss(.86,.72,p)*mix(.4,1.,hol),lp=step(.5,r.w); vec4 A=mix(textureLod(tA,tuv(-.12,p,1.),0.),textureLod(tA,tuv(-.12,p,0.),0.),hol); P=lp>.5?vec3(xb+H*(-.12+hs*A.x)+c*1.05*age,H*hs*A.y-3.*age*age+age*1.5,z):vec3(xb+H*1.15*hs+c*1.08*age,H*.16*hs+age*L*2.6*(.5+r.y)-4.6*age*age,z); size=H*vec2(.24+.40*k)*(.6+.6*r.z); al=on*1.6*ss(0.,.05,k)*(1.-k*.5); book=3.;}
  else { // spit: the barrel exhales
    float t0=uW2[w].w-r.x*.9;k=t0/1.8;if(t0>0.&&k<1.){float e=1.-exp(-t0*1.7);vec2 q=(g.xy-.5)*H*(.30+.8*k);P=vec3(W.x+H*.38+q.x,H*.42+q.y*.8,W.y+dir*(-1.7*H+e*19.)+(g.z-.5)*2.);size=H*vec2(.12+.40*k);al=.62*(1.-k)*ss(0.,.08,k)*hol;book=r.w<.4?3.:2.;}else k=0.;}
  al*=uAmt; float dist=distance(P,cameraPosition); size=min(size,vec2(max(.6,dist*.30)));
  vec3 rt=normalize(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])),up=normalize(mix(vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),vec3(0.,1.,0.),base)); vec2 q=position.xy; float cr=cos(rot),sr=sin(rot); vec2 e=vec2(q.x*cr-q.y*sr,q.x*sr+q.y*cr)*size; P+=rt*e.x+up*(e.y+size.y*base*.93);
  vec4 mv=viewMatrix*vec4(P,1.); float nf=ss(.6,2.6,-mv.z); al*=nf; if(al<.006||nf<=0.){gl_Position=vec4(2.,2.,2.,1.);vUv=vec4(0.);vK=vec4(0.);vS=vec4(0.);return;} mv.z+=min(size.x*.30,-mv.z*.2); gl_Position=projectionMatrix*mv; frames(book,k,q,flip); vK.x=al;vK.z=shd;vK.w=0.;
}` });
    this.mesh = new THREE.Mesh(quad(n, { id: new THREE.InstancedBufferAttribute(id, 1) }), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
}
// Small pool for water thrown by the surfer: rails, hands, splashes, bubbles.
export class Splash {
  constructor(U, n = 170) {
    this.n = n; this.i = 0; this.d = new Float32Array(n * 4); this.e = new Float32Array(n * 4); this.v = new Float32Array(n * 3); this.p = Array.from({ length: n }, () => ({ life: 0, max: 1, s0: 0, s1: 0, a: 0, g: 0 }));
    const A = this.A = new THREE.InstancedBufferAttribute(this.d, 4), B = this.B = new THREE.InstancedBufferAttribute(this.e, 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, fragmentShader: FS, vertexShader: `${COMMON} attribute vec4 a,b; uniform vec3 uSunDir; ${BOOK} void main(){if(b.x<.004){gl_Position=vec4(2.,2.,2.,1.);vUv=vec4(0.);vK=vec4(0.);vS=vec4(0.);return;} vec2 q=position.xy;float ca=cos(b.y),sa=sin(b.y);vec2 r=vec2(q.x*ca-q.y*sa,q.x*sa+q.y*ca)*a.w;vec4 mv=viewMatrix*vec4(a.xyz,1.);mv.xy+=r;float al=b.x*ss(.10,.45,-mv.z);gl_Position=projectionMatrix*mv;frames(b.w,b.z,q,1.);vK.x=al;vK.z=1.;}` });
    this.mesh = new THREE.Mesh(quad(n, { a: A, b: B }), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
  }
  // book: 0 burst, 1 sheet, 2 mist, 3 droplets
  emit(x, y, z, vx, vy, vz, s0, s1, life, a, book = 3, g = 9.8, rot = Math.random() * 6.3) { const i = this.i = (this.i + 1) % this.n, q = this.p[i]; q.life = q.max = life; q.s0 = s0; q.s1 = s1; q.a = a; q.g = g; this.d.set([x, y, z, s0], i * 4); this.v.set([vx, vy, vz], i * 3); this.e.set([a, rot, 0, book], i * 4); }
  step(dt) { for (let i = 0; i < this.n; i++) { const q = this.p[i]; if (q.life <= 0) { this.e[i * 4] = 0; continue; } q.life -= dt; const k = 1 - q.life / q.max; this.v[i * 3 + 1] -= q.g * dt; for (let c = 0; c < 3; c++) this.d[i * 4 + c] += this.v[i * 3 + c] * dt; this.d[i * 4 + 3] = q.s0 + (q.s1 - q.s0) * k; this.e[i * 4] = q.a * (1 - k * k); this.e[i * 4 + 2] = Math.min(1, .12 + k * .85); } this.A.needsUpdate = this.B.needsUpdate = true; }
}
