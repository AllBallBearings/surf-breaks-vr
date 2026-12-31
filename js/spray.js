// Small splashes around the surfer: hands, paddling, bubbles. Water thrown by the wave and by the board's rail is simulated in droplets.js.
import * as THREE from 'three';
import { COMMON, SIM } from './glsl.js';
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
// The baked rebound under the lip (splash.bin): the low broken apron that the ocean mesh rises to.
export function simTexture(h) {
  const a = new THREE.Data3DTexture(new Uint8Array(h), 64, 48, SIM.N + 1); a.format = THREE.RedFormat; a.minFilter = a.magFilter = THREE.LinearFilter; a.wrapS = a.wrapR = THREE.ClampToEdgeWrapping; a.wrapT = THREE.RepeatWrapping; a.unpackAlignment = 1; a.needsUpdate = true; return a;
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
