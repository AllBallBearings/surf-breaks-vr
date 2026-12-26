// Live foam. A small fluid solver on the GPU, in the water's own coordinates (label X, crest position z), so foam rides up the
// face with the water, is torn apart where the wave breaks, and is left behind swirling in lace that keeps moving.
//   velocity (256): xy = stirred by the breaking wave and the board, carried by itself, kept divergence-free
//   drift (256):    how far each patch of water has travelled, in two overlapping generations; the lace texture is drawn through it
//   foam (512):     r = surface foam, g = bubbles in the water below, b = fresh churn
import * as THREE from 'three';
import { NW } from './sim.js';
import { COMMON, WAVE, WAKE } from './glsl.js';
import { LITE } from './device.js';
export const SPAN = 102.4, GEN = 2.6;
const rt = (n, f = THREE.LinearFilter) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: f, magFilter: f, generateMipmaps: false });
const HEAD = `${COMMON}
varying vec2 vQ; uniform sampler2D tV,tP,tF,tD; uniform vec4 uWin; uniform vec2 uShift; uniform float uDt; // uWin: origin x,z, span, 1/span
vec2 lab(){return uWin.xy+vQ*uWin.z;}`;
const NOISE = `float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);vec4 h=fract(sin(vec4(dot(i,vec2(12.99,78.23)),dot(i+vec2(1.,0.),vec2(12.99,78.23)),dot(i+vec2(0.,1.),vec2(12.99,78.23)),dot(i+1.,vec2(12.99,78.23))))*43758.5453);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
vec2 curlN(vec2 p){float e=.12;return vec2(vn(p+vec2(0.,e))-vn(p-vec2(0.,e)),vn(p-vec2(e,0.))-vn(p+vec2(e,0.)))/(2.*e);}`;
const CHURN = `${WAVE}
// where the wave is tearing the water up right now, and how much foam the surface carries there
vec3 churn(vec2 q){int w=nearW(q.x,q.y);float H=uW0[w].z,xi=(q.x-uW0[w].x-wobv(w,q.y))/H;if(abs(xi)>5.8)return vec3(0.,0.,xi);float p=phs(w,q.y),hs=hsv(w,q.y);
  vec4 sheet=mix(textureLod(tC,tuv(xi,p,1.),0.),textureLod(tC,tuv(xi,p,0.),0.),uW1[w].y);
  // The outer fold stretches and sheds air before the impact. Inject bubbles
  // there and let the existing velocity projection spread them down the face.
  float tear=sheet.z*(.30+.70*sheet.w)*ss(.33,.49,p)*ss(.1,.54,hs)*mix(.15,1.,coat(w,q.y));
  float f=sheet.y*lipFoam(w,q.y,p,xi);
  float en=ss(.56,.64,p)*ss(-1.1,-.2,xi)*ss(2.1,1.35,xi)*ss(.15,.5,hs); return vec3(max(tear*.69,en*(.45+.55*ss(.2,.8,f))),max(.73*tear,f*ss(.0,.3,hs)*ss(.5,.62,p)),xi);}`;
// How the wave itself moves the water, with the same flow the surfer feels in sim.js: drawn back into the trough, up the face and over.
// Grid labels do not follow the water, so foam left on a label slides over the sea like a sheet of glass. x = speed through the labels, y = through the lace's coordinate.
// Worked out once a step and kept in zw of the velocity texture for the passes that follow.
const CARRY = `vec2 carry(vec2 q){int w=nearW(q.x,q.y);float H=uW0[w].z,c=uW2[w].z,xi=(q.x-uW0[w].x-wobv(w,q.y))/H;if(abs(xi)>5.8)return vec2(0.);
  float p=phs(w,q.y),h=hsv(w,q.y),ho=uW1[w].y,e=.03;vec2 a=tuv(xi,p,1.),b=tuv(xi,p,0.);
  vec4 B=mix(textureLod(tB,a,0.),textureLod(tB,b,0.),ho);float y=H*h*mix(textureLod(tA,a,0.).y,textureLod(tA,b,0.).y,ho)+H*h*lev(w,xi,p);
  vec2 T=vec2(1.+h*B.x,h*B.y);float L=max(length(T),.25),tx=T.x/L,qv=sqrt(max(c*c-17.66*max(y,0.),.1*c*c));
  float flow=ss(3.,2.,abs(xi))*mix(.24,1.,ss(.42,.51,p))*(c*tx-qv),lab=clamp((flow+c*(L-tx))/L,-.8*c,.8*c),lace=lab;
  if(xi>-.95){float z1=mix(textureLod(tA,tuv(xi+e,p,1.),0.).z,textureLod(tA,tuv(xi+e,p,0.),0.).z,ho),z0=mix(textureLod(tA,tuv(xi-e,p,1.),0.).z,textureLod(tA,tuv(xi-e,p,0.),0.).z,ho),g=h*(z1-z0)/(2.*e);lace=clamp(lab*(1.+g)-c*g,-6.,6.);}
  return vec2(lab,lace)*ss(5.8,4.5,abs(xi));}`;
const pass = (body, uni) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: uni, vertexShader: 'varying vec2 vQ;void main(){vQ=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HEAD + body });
export class Foam {
  constructor(U) {
    this.U = U; this.v = [rt(256), rt(256)]; this.p = [rt(256), rt(256)]; this.d = [rt(256), rt(256)]; this.f = [rt(512), rt(512)]; this.t = 0; this.odd = 0; this.o = null; this.on = true;
    const u = this.u = { ...U, tV: { value: null }, tP: { value: null }, tF: { value: null }, tD: { value: null }, uWin: { value: new THREE.Vector4(0, 0, SPAN, 1 / SPAN) }, uShift: { value: new THREE.Vector2() }, uDt: { value: .014 }, uRail: { value: new THREE.Vector4() }, uRailV: { value: new THREE.Vector4() }, uHit: { value: new THREE.Vector4() }, uGen: { value: new THREE.Vector2(1, 1) } };
    this.mV = pass(`${NOISE}${CHURN}${CARRY} uniform vec4 uRail,uRailV,uHit; // rail: label x,z, wash, radius
      void main(){vec2 q=lab(),s=vQ+uShift;vec2 v=texture2D(tV,s).xy;vec2 k0=carry(q);v=texture2D(tV,s-(v+vec2(k0.x,0.))*uDt*uWin.w).xy;v*=exp(-uDt*.16)*(1.-.5*uDt*length(v)*.12);
      vec3 c=churn(q);if(c.x>.01){vec2 g=curlN(q/4.6+vec2(uT*.55,uT*.21))*2.3+curlN(q.yx/1.9+vec2(uT*.9,-uT*.7)).yx*vec2(1.,-1.)*1.25;v+=(g*(1.1+.12*uW0[nearW(q.x,q.y)].z)+vec2(1.1,0.)-v)*sat(c.x*uDt*3.6);}
      v+=(curlN(q/9.+uT*.05)*.045+uWind.xy*.013)*uDt;
      vec2 r=q-uRail.xy;float k=exp(-dot(r,r)/(uRail.w*uRail.w));v+=(uRailV.xy+r*uRailV.z)*k*sat(uRail.z*uDt*7.);
      r=q-uHit.xy;float l=length(r);v+=r/max(l,.2)*uHit.z*exp(-l*l/(uHit.w*uHit.w))*uDt*22.;
      float e=ss(0.,.04,vQ.x)*ss(1.,.96,vQ.x)*ss(0.,.04,vQ.y)*ss(1.,.96,vQ.y);gl_FragColor=vec4(clamp(v,-7.,7.)*e,k0);}`, u);
    this.mP = pass(`uniform float uFirst;void main(){float e=1./256.;vec2 a=vec2(e,0.),b=vec2(0.,e),s=vQ+uShift*uFirst;float d=texture2D(tV,vQ+a).x-texture2D(tV,vQ-a).x+texture2D(tV,vQ+b).y-texture2D(tV,vQ-b).y;
      float p=texture2D(tP,s+a*2.).x+texture2D(tP,s-a*2.).x+texture2D(tP,s+b*2.).x+texture2D(tP,s-b*2.).x;gl_FragColor=vec4((p-d*2.)*.25,0.,0.,1.);}`, { ...u, uFirst: this.first = { value: 0 } });
    this.mG = pass(`void main(){float e=1./256.;vec4 k=texture2D(tV,vQ);vec2 v=k.xy;v-=.5*vec2(texture2D(tP,vQ+vec2(e,0.)).x-texture2D(tP,vQ-vec2(e,0.)).x,texture2D(tP,vQ+vec2(0.,e)).x-texture2D(tP,vQ-vec2(0.,e)).x);gl_FragColor=vec4(v,k.zw);}`, u);
    this.mD = pass(`uniform vec2 uGen;void main(){vec4 a=texture2D(tV,vQ);vec2 v=a.xy,k=a.zw;vec2 w=v/(1.+length(v)*.75);v.x+=k.x;w.x+=k.y;vec4 d=texture2D(tD,vQ+uShift-v*uDt*uWin.w);gl_FragColor=(d+vec4(w,w)*uDt)*uGen.xxyy;}`, u);
    this.mF = pass(`${CHURN}${WAKE} uniform vec4 uRail,uHit;
      vec3 cr(vec2 u){const float N=512.;vec2 p=u*N-.5,i=floor(p),f=p-i;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,c=(i+.5+w2/w)/N,a=(i-.5)/N,b=(i+2.5)/N;
        vec3 m=texture2D(tF,c).rgb;vec3 r=m*w.x*w.y+texture2D(tF,vec2(c.x,a.y)).rgb*w.x*w0.y+texture2D(tF,vec2(a.x,c.y)).rgb*w0.x*w.y+texture2D(tF,vec2(b.x,c.y)).rgb*w3.x*w.y+texture2D(tF,vec2(c.x,b.y)).rgb*w.x*w3.y;float k=w.x*w.y+w.x*w0.y+w0.x*w.y+w3.x*w.y+w.x*w3.y;return max(r/k,0.);}
      void main(){vec4 k0=texture2D(tV,vQ);vec2 q=lab(),v=k0.xy;v.x+=k0.z;vec3 f=cr(vQ+uShift-v*uDt*uWin.w);vec3 c=churn(q);
      f.r-=uDt*(f.r*mix(.075,.026,uFroth)+mix(1.25,.45,uFroth)*max(f.r-mix(.50,.72,uFroth),0.));f.g*=exp(-uDt*mix(.30,.12,uFroth));f.b*=exp(-uDt*1.5);
      f.r=max(f.r,max(c.y*1.02,wash(q)));f.g=max(f.g,max(c.x,c.y*.8));f.b=max(f.b,c.x);
      vec2 r=q-uRail.xy;float k=exp(-dot(r,r)/(uRail.w*uRail.w));f.r+=k*uRail.z*uDt*7.;f.g+=k*uRail.z*uDt*5.; r=q-uHit.xy;k=exp(-dot(r,r)/(uHit.w*uHit.w))*uHit.z*uDt*6.;f+=vec3(k,k,k);
      f=min(f,vec3(1.05,1.,1.));vec2 s=vQ+uShift;if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)f=vec3(max(c.y,wake(q.x,q.y)),c.x,c.x);gl_FragColor=vec4(f,1.);}`, u);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.tri = new THREE.Mesh(g, this.mV); this.tri.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.tri); this.cam = new THREE.Camera();
  }
  reset() { this.wipe = true; }
  draw(R, m, dst) { this.tri.material = m; R.setRenderTarget(dst); R.render(this.sc, this.cam); }
  // x,z: the surfer in water coordinates. half: move the water on one frame and the foam on the next, so no frame carries it all (headset)
  step(R, dt, x, z, half) {
    const U = this.U, u = this.u, S = SPAN, cell = S / 256; this.acc = (this.acc || 0) + dt; const second = half && (this.odd ^= 1) && this.o && !this.wipe, first = !second; if (!half) this.odd = 0; let ph = this.ph?.[0] || 0;
    if (first) { if (half) this.odd = 0; dt = Math.min(this.acc, .034); this.acc = 0;
    const ox = Math.round((x - S * .5) / cell) * cell, oz = Math.round((z - S * .5) / cell) * cell; if (!this.o || this.wipe) { this.o = [ox + 9 * S, oz]; this.wipe = false; }
    u.uWin.value.set(ox, oz, S, 1 / S); u.uShift.value.set((ox - this.o[0]) / S, (oz - this.o[1]) / S); this.o = [ox, oz]; u.uDt.value = dt; this.t += dt;
    ph = (this.t / GEN) % 1; const ph2 = (ph + .5) % 1, l = this.ph || [0, 0]; u.uGen.value.set(ph < l[0] ? 0 : 1, ph2 < l[1] ? 0 : 1); this.ph = [ph, ph2]; }
    const xr = R.xr.enabled, tgt = R.getRenderTarget(), ac = R.autoClear, sh = R.shadowMap.autoUpdate; R.xr.enabled = false; R.autoClear = false; R.shadowMap.autoUpdate = false;
    const { v, p, d, f } = this, sw = a => a.reverse();
    if (first) { u.tV.value = v[0].texture; this.draw(R, this.mV, v[1]); sw(v); u.tV.value = v[0].texture;
    for (let i = 0; i < (LITE ? 3 : 4); i++) { this.first.value = i ? 0 : 1; u.tP.value = p[0].texture; this.draw(R, this.mP, p[1]); sw(p); } u.tP.value = p[0].texture; this.draw(R, this.mG, v[1]); sw(v); u.tV.value = v[0].texture; }
    if (second || !half) { u.tD.value = d[0].texture; this.draw(R, this.mD, d[1]); sw(d); u.tF.value = f[0].texture; this.draw(R, this.mF, f[1]); sw(f); }
    R.setRenderTarget(tgt); R.xr.enabled = xr; R.autoClear = ac; R.shadowMap.autoUpdate = sh; if (first && half) return; u.uHit.value.z = 0;
    U.tFo.value = f[0].texture; U.tDi.value = d[0].texture; U.uFo.value.set(this.o[0], this.o[1], 1 / S, ph); // weight of each drift generation is a triangle in its age
  }
}
