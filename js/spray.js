// Lip feathering, impact explosions, tumbling whitewater and barrel spit: thousands of births a second, all computed on the GPU.
import * as THREE from 'three';
import { COMMON, WAVE } from './glsl.js';
const quad = (n, extra) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const k in extra) g.setAttribute(k, extra[k]); g.instanceCount = n; return g; };
const FS = `uniform sampler2D tSpray; uniform vec3 uSunCol,uHor,uZen; varying vec2 vUv; varying float vA,vL;
void main(){float a=min(.92,texture2D(tSpray,vUv).r*vA*2.1); if(a<.004)discard; vec3 c=vec3(.93,.95,.97)*(uSunCol*.56*vL+mix(uHor,uZen,.5)*.80); gl_FragColor=vec4(c,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const BILL = `vec2 q=position.xy; float ca=cos(rot),sa=sin(rot); vec2 bo=vec2(q.x*ca-q.y*sa,q.x*sa+q.y*ca)*size; vec4 mv=viewMatrix*vec4(P,1.); float nearF=ss(.5,2.2,-mv.z-size*.3); mv.xy+=bo; mv.z+=size*.35; vA=al*nearF; gl_Position=nearF>0.?projectionMatrix*mv:vec4(2.,2.,2.,1.); vUv=(q*.5+.5+cell)*.5;`;
export class WaveSpray {
  constructor(U, n = 460) {
    const id = new Float32Array(n); for (let i = 0; i < n; i++) id[i] = i; this.n = n;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uHero: { value: 0 }, uAmt: { value: 1 } }, fragmentShader: FS, vertexShader: `${COMMON}${WAVE}
attribute float id; uniform int uHero; uniform float uAmt; varying vec2 vUv; varying float vA,vL;
void main(){
  int w=uHero; vec4 W=uW0[w]; float H=W.z,dir=W.w,c=uW2[w].z,vp=uW2[w].y,hol=uW1[w].y; vec4 s0=h4(id*7.13+1.); int ty=id<${(n * .22).toFixed(1)}?0:id<${(n * .62).toFixed(1)}?1:id<${(n * .87).toFixed(1)}?2:3;
  float life=ty==0?2.3:ty==1?2.0:ty==2?1.5:1.4; float ph=uT/life+s0.x,cy=floor(ph),age=(ph-cy)*life,k=age/life; vec4 r=h4(id*3.7+cy*13.1),g=h4(id*5.3+cy*7.7+4.);
  float zeta=ty==0?mix(.55,-2.6,r.x):ty==1?mix(-.92,-3.4,r.x*r.x):ty==2?mix(-2.8,-15.,r.x):0.;
  float zb=W.y-dir*vp*age,z=zb+dir*zeta*H,xb=W.x-c*age+wobv(w,z); float S=uW1[w].x,p=P0(zeta)*S*(1.-.62*ss(-15.,40.,z*dir-uW1[w].z)),hs=hsv(w,z)*ss(.0,.2,uW2[w].x);
  vec3 P=vec3(0.,-50.,0.); float size=0.,al=0.,rot=r.w*6.3+age*(g.x-.5)*1.5; vec2 cell=vec2(floor(g.y*2.),floor(g.z*2.)); float L=sqrt(H);
  if(ty==0){ // offshore wind tearing spray off the crest
    float on=ss(.36,.46,p)*ss(.82,.7,p); vec2 u=tuv(mix(-.34,-.12,r.y),p,hol>.5?0.:1.); vec4 A=textureLod(tA,u,0.); vec2 b=vec2(mix(-.34,-.12,r.y)+A.x,A.y)*H; b.y=H*hs*A.y;
    P=vec3(xb+b.x+c*.86*age-age*age*(3.+2.*g.x),b.y+age*(1.2+2.6*g.y)*L*.35-1.6*age*age,z+(g.z-.5)*1.4*age); size=H*(.04+.17*k*(.6+g.w)); al=on*.46*(1.-k)*(1.-k)*ss(0.,.06,k); cell.y=step(.30,g.z);}
  else if(ty==1){ // the lip detonating on the water in front
    float on=ss(.55,.61,p)*ss(.92,.74,p)*mix(.35,1.,hol); float vy=(2.3+3.5*r.y)*L*.92; P=vec3(xb+H*hs*(1.08+.16*r.z)+c*(1.02+.12*g.x)*age+g.w*1.6*age,hs*vy*age-4.6*age*age,z+(g.z-.5)*3.*age); size=H*hs*(.07+.34*k*(.5+g.w)); al=on*.85*(1.-k)*(1.-k*.6)*ss(0.,.05,k); cell.y=step(.28,g.z);}
  else if(ty==2){ // rolling whitewater
    float on=ss(.74,.84,p)*hs; vec2 u=tuv(mix(.1,1.5,r.y),p,0.); vec4 A=textureLod(tA,u,0.); P=vec3(xb+H*(mix(.1,1.5,r.y)+hs*A.x)+c*(.97+.1*g.x)*age,H*hs*A.y+age*(1.1+2.2*r.z)*L*.55-2.6*age*age,z); size=H*(.08+.22*k*(.5+g.w)); al=on*.55*(1.-k)*ss(0.,.1,k); cell.y=1.;}
  else { // spit: the barrel exhales
    float t0=uW2[w].w-r.x*.9; age=t0; k=t0/1.7; if(t0>0.&&k<1.){float e=1.-exp(-t0*1.7); vec2 q=(g.xy-.5)*H*(.35+.9*k); P=vec3(W.x+H*.38+q.x,H*.40+q.y*.8,W.y+dir*(-1.5*H+e*17.+uW2[w].w*vp*0.)+(g.z-.5)*2.); size=H*(.06+.26*k); al=.42*(1.-k)*ss(0.,.1,k)*hol; cell.y=1.;}}
  al*=uAmt; vL=mix(.45,1.15,g.w)*mix(1.,.6,ss(.5,.0,P.y/H)); size=min(size,max(.5,distance(P,cameraPosition)*.22));
  if(al<.004){gl_Position=vec4(2.,2.,2.,1.);vUv=vec2(0.);vA=0.;return;} ${BILL}
}` });
    this.mesh = new THREE.Mesh(quad(n, { id: new THREE.InstancedBufferAttribute(id, 1) }), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
}
// Small CPU pool for spray thrown by the surfer: rails, hands, splashes, bubbles.
export class Splash {
  constructor(U, n = 150) {
    this.n = n; this.i = 0; this.d = new Float32Array(n * 4); this.e = new Float32Array(n * 4); this.v = new Float32Array(n * 3); this.p = Array.from({ length: n }, () => ({ life: 0, max: 1, s0: 0, s1: 0, a: 0, g: 0, k: 0 }));
    const A = this.A = new THREE.InstancedBufferAttribute(this.d, 4), B = this.B = new THREE.InstancedBufferAttribute(this.e, 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, fragmentShader: FS, vertexShader: `${COMMON} attribute vec4 a,b; varying vec2 vUv; varying float vA,vL; void main(){vec3 P=a.xyz;float size=a.w,al=b.x,rot=b.y;vec2 cell=vec2(b.z>.5?1.:0.,b.w);vL=1.;if(al<.004){gl_Position=vec4(2.,2.,2.,1.);vUv=vec2(0.);vA=0.;return;} vec2 q=position.xy;float ca=cos(rot),sa=sin(rot);vec2 r=vec2(q.x*ca-q.y*sa,q.x*sa+q.y*ca)*size;vec4 mv=viewMatrix*vec4(P,1.);mv.xy+=r;vA=al*ss(.12,.5,-mv.z);gl_Position=projectionMatrix*mv;vUv=(q*.5+.5+cell)*.5;}` });
    this.mesh = new THREE.Mesh(quad(n, { a: A, b: B }), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
  }
  emit(x, y, z, vx, vy, vz, s0, s1, life, a, fine = 1, g = 9.8) { const i = this.i = (this.i + 1) % this.n, q = this.p[i]; q.life = q.max = life; q.s0 = s0; q.s1 = s1; q.a = a; q.g = g; this.d.set([x, y, z, s0], i * 4); this.v.set([vx, vy, vz], i * 3); this.e.set([a, Math.random() * 6.3, Math.random(), fine ? 0 : 1], i * 4); }
  step(dt) { for (let i = 0; i < this.n; i++) { const q = this.p[i]; if (q.life <= 0) { this.e[i * 4] = 0; continue; } q.life -= dt; const k = 1 - q.life / q.max; this.v[i * 3 + 1] -= q.g * dt; for (let c = 0; c < 3; c++) this.d[i * 4 + c] += this.v[i * 3 + c] * dt; this.d[i * 4 + 3] = q.s0 + (q.s1 - q.s0) * k; this.e[i * 4] = q.a * (1 - k); } this.A.needsUpdate = this.B.needsUpdate = true; }
}
