// Going down. A body with mass and spin, handed to the breaking wave: a rolling vortex that carries it up and over again,
// turbulence that twists it, a reef to hit, then the long quiet part and the way up.
import * as THREE from 'three';
import { COMMON, SKY } from './glsl.js';
import { clamp, ss, mix } from './sim.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), t1 = V(), t2 = V(), q1 = Q();
const n1 = (t, s) => Math.sin(t * 1.31 + s) * .5 + Math.sin(t * 2.17 + s * 1.7) * .32 + Math.sin(t * 3.9 + s * 2.9) * .18;
function volume(n = 48) { // tiling foam: billows over billows, one soft channel and one fine
  const g = (P, seed) => { const a = new Float32Array(P * P * P); let s = seed; for (let i = 0; i < a.length; i++) { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; a[i] = (s >>> 8 & 0xffff) / 65535; } return (x, y, z) => { x *= P; y *= P; z *= P; const i = x | 0, j = y | 0, k = z | 0, f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), q = (a_, b, c) => a[(a_ % P) * P * P + (b % P) * P + c % P], m = (p, r, t) => p + (r - p) * t; return m(m(m(q(i, j, k), q(i + 1, j, k), u), m(q(i, j + 1, k), q(i + 1, j + 1, k), u), v), m(m(q(i, j, k + 1), q(i + 1, j, k + 1), u), m(q(i, j + 1, k + 1), q(i + 1, j + 1, k + 1), u), v), w); }; };
  const N = [g(3, 7), g(6, 19), g(12, 33), g(24, 51)], bil = v => 1 - Math.abs(v * 2 - 1), wr = x => x - Math.floor(x), d = new Uint8Array(n * n * n * 2); let o = 0;
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let x = i / n, y = j / n, z = k / n; const a = N[0](x, y, z), b = N[0](y, z, x), c = N[0](z, x, y); x = wr(x + (a - .5) * .22); y = wr(y + (b - .5) * .22); z = wr(z + (c - .5) * .22); const p = N[0](x, y, z), q = bil(N[1](x, y, z)), r = bil(N[2](x, y, z)), s = bil(N[3](x, y, z)); d[o++] = 255 * (p * .46 + q * .34 + r * .20); d[o++] = 255 * (q * .2 + r * .45 + s * .35); }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const spin = (q, w, dt) => { const a = w.length() * dt; if (a > 1e-6) q.premultiply(q1.setFromAxisAngle(t1.copy(w).normalize(), a)).normalize(); };
export class Wipeout {
  constructor(U) {
    this.U = U; this.p = V(); this.v = V(); this.w = V(); this.q = Q(); this.view = Q(); this.body = Q(); this.bp = V(); this.bv = V(); this.bw = V(); this.bq = Q(); this.flow = V(); this.on = false; this.group = new THREE.Group(); this.group.visible = false;
    const u = this.u = { ...U, uDrift: { value: V() }, uRel: { value: V() }, uAir: { value: 0 }, uDim: { value: 1 }, uSteps: { value: new THREE.Vector2(14, .5) }, tVol: { value: volume() } };
    // clouds of foam wrapped around the head, lit from the surface, so "up" is somewhere even when you have lost it
    this.murk = new THREE.Mesh(new THREE.SphereGeometry(1.05, 40, 28), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}', fragmentShader: `${COMMON}${SKY}
uniform float uMurk,uDim,uT; uniform vec2 uSteps; uniform vec3 uDrift,uTint; uniform vec4 uSilt; varying vec3 vD;
uniform highp sampler3D tVol;
void main(){ // march outward through a block of billowing foam
  vec3 d=normalize(vD),o=uDrift*.30+cameraPosition*0.; float up=d.y*.5+.5; vec3 amb=mix(uHor,uZen,.45),sl=normalize(uSunDir+vec3(0.,1.3,0.));
  float sg=pow(sat(dot(d,sl)),4.),jit=.5+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*uSteps.y,T=1.,E=0.,W=0.,th=mix(.70,.575,uMurk),dens=mix(9.,30.,uMurk),dt=1.9/uSteps.x;
  for(int i=0;i<14;i++){if(float(i)>=uSteps.x)break; float u=(float(i)+jit)*dt/1.9,t=.10+1.9*u*(.35+.65*u); vec3 p=o+d*t*.50; vec2 v=textureLod(tVol,p,0.).rg; float n=v.r*.74+.26*textureLod(tVol,p*2.3+.3,0.).g,q=max(n-th,0.)*dens*dt*(.5+u*2.2);
    float s1=textureLod(tVol,p+sl*.05,0.).r-v.r,l=sat(.42-s1*7.5)*exp(-W*.9); float a=1.-exp(-q); E+=T*a*l; W+=T*a; T*=1.-a; if(T<.03)break; }
  float L=.22+1.5*pow(up,1.5)+1.6*sg; vec3 lit=vec3(.74,.93,.95)*(uSunCol*.52+amb*.40)*E*L+vec3(.022,.135,.155)*(uSunCol*.4+amb)*W*(.35+.75*up);
  vec3 deep=mix(vec3(.007,.088,.118)*uTint,uSilt.rgb*.8,uSilt.w)*(uSunCol*.4+amb)*(.30+1.1*pow(up,2.)+1.6*sg*uDim); float cover=ss(.45,.95,uMurk)*.97; vec3 col=(lit+deep*T*cover)*uDim; float al=1.-T*(1.-cover); gl_FragColor=vec4(col/max(al,.02),al*ss(.0,.10,uMurk));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })); this.murk.renderOrder = 20; this.murk.frustumCulled = false;
    // bubbles: a box of them that travels with you while the water carries them past
    const n = this.n = 1500, g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4); for (let i = 0; i < n; i++) s.set([(i * .754877) % 1, (i * .569840) % 1, (i * .438579) % 1, (i * .618034) % 1], i * 4); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('s', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    this.bub = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `${COMMON} attribute vec4 s; uniform vec3 uDrift,uRel; uniform float uT,uAir; varying vec2 vQ; varying vec4 vK;
void main(){float big=step(1.1,s.w),B=big>.5?3.4:4.6; vec3 o=fract(s.xyz+(uDrift*(big>.5?.8:1.)+vec3(sin(uT*3.+s.w*60.),uT*(.25+.5*s.w)*2.,cos(uT*2.6+s.w*90.))*.12)/B-cameraPosition/B*0.)-.5; vec3 P=cameraPosition+o*B; float r=length(o)*2.;
  float z=fract(s.w*37.7),sz=big>.5?.08+.16*z:.0014+.0095*z*z*z*z; float a=ss(1.,.7,r)*step(fract(s.w*91.3),uAir); vec4 mv=viewMatrix*vec4(P,1.); vec2 e=position.xy; vec3 rv=(viewMatrix*vec4(uRel,0.)).xyz*.007; float st=big>.5?0.:min(length(rv.xy),.10); vec2 ax=st>.002?normalize(rv.xy):vec2(0.,1.); mv.xy+=ax*e.y*(sz+st)+vec2(ax.y,-ax.x)*e.x*sz; float dz=-mv.z; a*=ss(.16,.45,dz); vQ=e; vK=vec4(a,big,floor(z*16.),st/sz); gl_Position=a<.01?vec4(2.,2.,2.,1.):projectionMatrix*mv;}`, fragmentShader: `${COMMON} uniform sampler2D tShred; uniform vec3 uSunCol,uHor,uZen; uniform float uDim; varying vec2 vQ; varying vec4 vK;
void main(){vec3 L=(uSunCol*.34+mix(uHor,uZen,.4)*.45)*uDim; vec4 c; if(vK.y>.5){vec4 t=texture2D(tShred,(vec2(mod(vK.z,4.),3.-floor(vK.z/4.))+clamp(vQ*.5+.5,.01,.99))*.25);c=vec4(vec3(.78,.96,.98)*L*(1.25+.9*t.r),t.a*.30*vK.x);}
  else{float r=length(vQ),m=ss(1.,.86,r),rim=ss(.55,.95,r),hi=ss(.42,.10,distance(vQ,vec2(-.30,.42)));float k=sat(vK.w*.5);c=vec4(vec3(.80,.96,1.)*L*(.7+.9*rim+2.2*hi),m*mix(.18+.62*rim+.8*hi,.24,k)*vK.x);} if(c.a<.01)discard; gl_FragColor=vec4(c.rgb,sat(c.a));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })); this.bub.renderOrder = 21; this.bub.frustumCulled = false; this.group.add(this.murk, this.bub);
  }
  // why: 'falls' pitched with the lip, 'lip' driven under by it, 'foam' swallowed by the whitewater
  start(S, W, eye, viewQ, why, full, brief) {
    const w = this.wave = S.wave || W.nearest(S.pos[0]), g = Math.sqrt(9.81 * w.H); this.W = W; this.t = 0; this.on = true; this.phase = 'air'; this.why = why; this.full = full; this.under = false; this.up = false; this.hits = 0; this.kick = 0; this.air = 0; this.heart = 0; this.wasIn = false; this.g = g; this.power = 1; this.done = false;

    // How bad a hold-down this is, 0 to 1. The size of the wave and the break set it. k stretches every stage of it, so a small day is over in six seconds
    // and Code Red at a heavy break takes about three times as long, much deeper wherever there is depth to be pushed into.
    this.sev = brief ? 0 : clamp((w.H - 5) / 14 * (W.b.hold || 1), 0, 1) * (why === 'foam' ? .8 : 1); this.k = 1 + 1.9 * this.sev; this.deep = 1.7 + 7.3 * this.sev; this.second = false;
    this.p.copy(eye); this.v.set(...S.v); this.dir = w.dir; this.q.copy(viewQ); this.view.copy(viewQ); this.body.copy(viewQ); this.side = Math.random() < .5 ? -1 : 1; this.seed = Math.random() * 60;
    if (why === 'falls') { this.v.set(Math.max(S.v[0], W.c + g * .55), Math.max(S.v[1], 1.6), S.v[2] * .6); this.w.set(this.side * 1.2, .8 * this.side, -3.6); } // thrown out with the lip, heels over head
    else { this.v.x += g * .20; this.v.y -= g * .55; this.v.z *= .5; this.w.set(this.side * 5.5, 2.5 * this.side, -5.5); }
    this.bp.set(...S.pos); this.bv.copy(this.v).multiplyScalar(.8).add(t1.set(0, 3, -this.dir * 2)); this.bw.set(4, 6 * this.side, 5); this.shake = why === 'falls' ? .15 : 1; this.flow.set(0, 0, 0); this.u.uDrift.value.set(this.seed, 0, 0); this.group.visible = true; return this;
  }
  stop() { this.on = false; this.group.visible = false; }
  // velocity of the water: the wave's roll, plus eddies
  field(p, o) {
    const w = this.wave, W = this.W, H = w.H, ph = W.phase(w, p.z), k = ss(.46, .60, ph) * w.fade, rx = (p.x - w.x - W.bend(w, p.z)) / H - .58, ry = p.y / H - .30 + W.b.peak.draw, r2 = rx * rx + ry * ry, a = .40, sp = .95 * this.g / a * Math.exp(.5 * (1 - r2 / (a * a))) * k, ent = Math.exp(-Math.max(0, r2 - .3) * 1.2) * k * mix(1.0, .50, ss(1.6, 3.6, this.t / this.k)), T = this.power, m = this.t;
    o.set(ry * sp + W.c * ent, -rx * sp, w.dir * w.vp * .15 * ent); const s = this.seed, A = 5.2 * T * Math.sqrt(H / 6.5); o.x += A * n1(p.y * 1.1 + m * 3.1, s) * .8; o.y += A * n1(p.z * .9 + m * 3.7, s + 9); o.z += A * n1(p.x * .35 + m * 3.3, s + 21); return o;
  }
  step(dt, input) {
    const W = this.W, w = this.wave, H = w.H, T = this.t += dt, q = T / this.k, sev = this.sev, surf = W.at(this.p.x, this.p.z), top = surf.P[1], inW = this.up ? false : W.inside(this.p.x, this.p.y, this.p.z) || this.p.y < -.05 && T > .25, ev = [];
    const passed = ss(.4, 2.2, Math.max(0, (w.x + W.bend(w, this.p.z) - this.p.x) / H)); this.power = Math.max(0, (q < 2.8 ? 1 : Math.exp(-(q - 2.8) / 1.15)) * (1 - .55 * passed)); const next = ss(.6, .9, sev) * Math.exp(-(((q - 3.95) / .42) ** 2)); this.power = Math.max(this.power, .8 * next); // in the worst of it the next wave of the set goes over you too
    if (next > .5 && !this.second && !this.up) { this.second = true; ev.push('second'); this.shake = 1; }
    if (inW && !this.wasIn) { ev.push(this.hits++ ? 'dunk' : 'impact'); this.shake = 1; this.v.multiplyScalar(.62); if (T < 3) this.w.add(t1.set(n1(T * 9, 1) * 5, n1(T * 7, 2) * 4, -4)); } if (!inW && this.wasIn && !this.up && T < 4) ev.push('air'); this.wasIn = inW;
    const u = this.field(this.p, t2), calm = ss(3.8, 6.0, q) * (1 - next);
    if (!this.up) {
      if (inW) { this.v.lerp(u, 1 - Math.exp(-dt * 3.4)); this.v.y += dt * (q < 3 ? .5 : 1.2 + 2.6 * calm); if (q > 4.6) this.v.y += dt * 2.6 * (input.swim || 0); const deep = Math.max(-W.floor + .55, top - this.deep), k = ss(2.2 / this.k, 3 / this.k, q) * ss(5.4, 4.6, q); if (k > 0) { this.v.y += clamp(deep - this.p.y, -1.8, 1.8) * 9 * k * dt; this.v.y *= 1 - 1.5 * k * dt; } } else this.v.y -= 9.81 * dt;
      this.p.addScaledVector(this.v, dt); const fl = -W.floor + .42; // the reef is right there
      if (this.p.y < fl) { this.p.y = fl; if (this.v.y < -1.6) { ev.push('reef'); this.shake = Math.min(1.3, -this.v.y * .22); this.w.x += this.v.z * 1.6; this.w.z -= this.v.x * .5; } this.v.y = Math.abs(this.v.y) * .35; this.v.x *= .8; this.v.z *= .8; }
      if (q > 5.6 - .5 * sev && inW) this.p.y = Math.min(this.p.y + dt * (.30 + .7 * (input.swim || 0) + sev + 2 * ss(7.5, 9, q)), top); if (q > 5.2 && this.p.y > top - .16) { this.up = true; this.tu = 0; ev.push('surface'); }
      // spin: half the water's own rotation, plus whatever the eddies do to arms and legs
      const e = 7.4 * this.power, s = this.seed; t1.set(n1(T * 2.3, s + 3) * e, n1(T * 1.9, s + 5) * e * .9, n1(T * 2.6, s + 7) * e - (inW ? 3.0 * this.power : 0)); this.w.lerp(t1, 1 - Math.exp(-dt * (inW ? 3.2 : .3)));
      if (calm > 0) { const y = t1.copy(UP).applyQuaternion(this.q), ax = y.clone().cross(UP), an = Math.acos(clamp(y.y, -1, 1)); if (ax.lengthSq() < 1e-4) ax.set(1, 0, 0); this.w.addScaledVector(ax.normalize(), an * 5.0 * calm * dt).multiplyScalar(1 - 1.6 * calm * dt); }
    } else { // floating, breathing
      this.tu += dt; const y = top + .20 + .05 * Math.sin(T * 1.7) - .5 * Math.exp(-this.tu * 3.2); this.p.y += (y - this.p.y) * Math.min(1, dt * 7); this.v.multiplyScalar(Math.exp(-dt * 1.3)); this.p.x += (this.v.x + .4) * dt; this.p.z += this.v.z * dt;
      const yy = t1.copy(UP).applyQuaternion(this.q), ax = yy.clone().cross(UP), an = Math.acos(clamp(yy.y, -1, 1)); this.w.set(0, 0, 0); if (an > .01) this.w.addScaledVector(ax.normalize(), an * 4);
    }
    spin(this.q, this.w, dt); this.body.slerp(this.q, 1 - Math.exp(-dt * 8));
    // the view goes all the way round with you, or only sways while the water does the spinning
    if (this.full) this.view.copy(this.q); else { const y = t1.copy(UP).applyQuaternion(this.view), ax = y.clone().cross(UP), an = Math.acos(clamp(y.y, -1, 1)), sw = this.w.clone().multiplyScalar(.30); sw.y *= .5; if (an > .002) sw.addScaledVector(ax.normalize(), an * 2.6); spin(this.view, sw, dt); }
    this.shake *= Math.exp(-dt * 4.5); this.under = inW; const sub = clamp((top - this.p.y) / 2, 0, 1);
    // bubbles and murk
    const rel = t1.copy(u).sub(this.v); if (!this.full) rel.addScaledVector(V(-this.w.z, this.w.x, this.w.y), .5); this.flow.lerp(rel, 1 - Math.exp(-dt * 6)); this.u.uRel.value.copy(this.flow); this.u.uDrift.value.addScaledVector(this.flow, dt * .55); this.u.uDrift.value.y += dt * .25;
    const m = inW ? clamp(.30 + .75 * this.power + .3 * n1(T * 2.1, this.seed) * this.power, 0, 1) * mix(1, .18 + .5 * sev, ss(3.6, 5.4, q)) : 0; // big surf is still full of foam when you come up through it
    this.u.uMurk.value += (m - this.u.uMurk.value) * Math.min(1, dt * (inW ? 9 : 14)); this.u.uAir.value = inW ? clamp(.22 + this.power, 0, 1) : 0; this.u.uDim.value = mix(1, .62, sub * ss(1, 3, T)) * Math.exp(-.11 * Math.max(0, top - this.p.y - 2)); this.group.visible = inW || this.u.uMurk.value > .02;
    // the board, on its leash
    const bu = this.field(this.bp, V()), bs = W.at(this.bp.x, this.bp.z).P[1], bi = this.bp.y < bs; if (bi) { this.bv.lerp(bu, 1 - Math.exp(-dt * 2.2)); this.bv.y += dt * 9 * clamp(bs - this.bp.y, 0, 1); } else this.bv.y -= 9.81 * dt; this.bp.addScaledVector(this.bv, dt); if (this.bp.y < -W.floor + .2) this.bp.y = -W.floor + .2;
    const lx = t1.copy(this.p).addScaledVector(t2.copy(UP).applyQuaternion(this.body), -1.45), d = this.bp.clone().sub(lx), L = d.length(); if (L > 2.7) { this.bp.copy(lx).addScaledVector(d, 2.7 / L); this.bv.addScaledVector(d, -(L - 2.7) * 9 / L * Math.min(1, dt * 30)); }
    if (this.up || q > 5) { this.bp.y += (bs + .04 - this.bp.y) * Math.min(1, dt * 3); this.bw.multiplyScalar(Math.exp(-dt * 2)); const y = t1.copy(UP).applyQuaternion(this.bq); if (Math.abs(y.y) < .999) this.bw.addScaledVector(y.clone().cross(UP), dt * 22); } else this.bw.lerp(t1.set(n1(T * 2, 31) * 9, n1(T * 1.7, 33) * 7, n1(T * 2.2, 35) * 9), Math.min(1, dt * 2) * this.power); spin(this.bq, this.bw, dt);
    return ev;
  }
}
