// The line a board draws on the wave. The fins and the buried rail cut a groove with a raised lip on either side, and leave white water
// along it. It is kept in the water's own coordinates (label X, crest position z), so the face carries it up and back, the way a real wake goes.
//   r = white water on the surface, g = height of the groove and its lips (m), b = bubbles underneath
import * as THREE from 'three';
import { COMMON } from './glsl.js';
import { LITE } from './device.js';
const N = LITE ? 512 : 1024, SPAN = LITE ? 38.4 : 51.2;
export const TRAIL = `uniform sampler2D tTk; uniform vec4 uTk;
vec4 track(vec2 q,out vec2 slope){vec2 k=(q-uTk.xy)*uTk.z;slope=vec2(0.);if(uTk.w<.5||min(k.x,k.y)<.004||max(k.x,k.y)>.996)return vec4(0.);
  const float e=1.2/${N}.;vec4 t=texture2D(tTk,k);slope=vec2(texture2D(tTk,k+vec2(e,0.)).g-texture2D(tTk,k-vec2(e,0.)).g,texture2D(tTk,k+vec2(0.,e)).g-texture2D(tTk,k-vec2(0.,e)).g)*uTk.z/(2.*e);
  float edge=ss(0.,.04,min(min(k.x,k.y),min(1.-k.x,1.-k.y)));slope*=edge;return t*edge;}
`;
export class Trail {
  constructor(U) {
    const rt = () => new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.U = U; this.t = [rt(), rt()]; const V2 = () => new THREE.Vector2(), V4 = () => new THREE.Vector4();
    this.u = { tOld: { value: null }, uWin: { value: V4() }, uShift: { value: V2() }, uSeg: { value: V4() }, uMet: { value: new THREE.Vector3(1, 0, 1) }, uCut: { value: V4() }, uKeep: { value: 1 }, uDt: { value: 0 }, uT: U.uT };
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: this.u, vertexShader: 'varying vec2 vQ;void main(){vQ=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `${COMMON}
      varying vec2 vQ; uniform sampler2D tOld; uniform vec4 uWin,uSeg,uCut; uniform vec2 uShift; uniform vec3 uMet; uniform float uKeep,uDt,uT; // uCut: strength, half width, side of the buried rail (-1..1), spray
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float soft(vec2 p){vec2 i=floor(p),f=p-i;f*=f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
      float M(vec2 a,vec2 b){return a.x*b.x*uMet.x+(a.x*b.y+a.y*b.x)*uMet.y+a.y*b.y*uMet.z;} // lengths on the tilted, stretched face
      void main(){vec2 s=vQ+uShift;vec4 o=vec4(0.);const float e=1./${N}.;
        if(min(s.x,s.y)>0.&&max(s.x,s.y)<1.){o=texture2D(tOld,s);vec4 b=(texture2D(tOld,s+vec2(e,0.))+texture2D(tOld,s-vec2(e,0.))+texture2D(tOld,s+vec2(0.,e))+texture2D(tOld,s-vec2(0.,e)))*.25;
          o=mix(o,b,vec4(.6,1.6,1.4,0.)*min(uDt,.034));o*=exp(-uDt*vec4(.30,.62,.42,0.));o.r=max(0.,o.r-uDt*.035);} // it spreads, sinks and thins out
        o*=uKeep;
        if(uCut.x>.001){vec2 q=uWin.xy+vQ*uWin.z,a=uSeg.xy,ba=uSeg.zw-a,pa=q-a;float L=M(ba,ba),h=L>1e-8?clamp(M(pa,ba)/L,0.,1.):0.;vec2 r=pa-ba*h;float d=sqrt(max(M(r,r),0.)),w=uCut.y;
          if(d<w*5.){float sd=sign(ba.x*r.y-ba.y*r.x)*d/w,k=uCut.x,rag=.62+.48*soft(q*3.1)+.30*soft(q.yx*7.3+4.);
            float cut=exp(-sd*sd*1.7),lipA=exp(-pow((sd-1.75)/.55,2.)),lipB=exp(-pow((sd+1.75)/.55,2.)),in_=.5+.5*uCut.z,out_=1.-in_;
            float g=w*k*(-.42*cut+.30*lipA*(.6+.8*out_)+.30*lipB*(.6+.8*in_)),near=exp(-sd*sd*.16);
            o.g=mix(o.g,g,near*ss(0.,.25,k));
            o.r=max(o.r,k*rag*(.62*cut+.95*lipA*(.45+out_*.75)+.95*lipB*(.45+in_*.75)));o.r=max(o.r,uCut.w*rag*exp(-sd*sd*.22));
            o.b=max(o.b,k*.55*exp(-sd*sd*.35));}}
        gl_FragColor=min(o,vec4(1.05,1.,1.,1.));}` });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(m); this.cam = new THREE.Camera();
  }
  reset() { this.o = null; this.last = null; this.U.uTk.value.w = 0; }
  // at: the tail in water coordinates. s: surface point, for its stretch. cut: how hard the board is biting, 0..1. side: which rail is buried. spray: extra white water in a hard turn
  step(R, dt, at, s, cut, width, side, spray) {
    const u = this.u, cell = SPAN / N, ox = Math.round((at[0] - SPAN / 2) / cell) * cell, oz = Math.round((at[1] - SPAN / 2) / cell) * cell, fresh = !this.o; if (fresh) this.o = [ox, oz];
    u.uWin.value.set(ox, oz, SPAN, 1 / SPAN); u.uShift.value.set((ox - this.o[0]) / SPAN, (oz - this.o[1]) / SPAN); this.o = [ox, oz]; u.uKeep.value = fresh ? 0 : 1; u.uDt.value = dt;
    const l = this.last, jump = !l || Math.hypot(at[0] - l[0], at[1] - l[1]) > 3; u.uSeg.value.set(...(jump ? at : l), ...at); this.last = cut > .001 ? [...at] : null;
    const a = s.TX, b = s.TZ; u.uMet.value.set(a[0] * a[0] + a[1] * a[1], a[0] * b[0] + a[1] * b[1], b[0] * b[0] + b[1] * b[1] + 1); u.uCut.value.set(jump ? 0 : cut, width, side, jump ? 0 : spray);
    const tgt = R.getRenderTarget(), xr = R.xr.enabled, ac = R.autoClear, sh = R.shadowMap.autoUpdate; R.xr.enabled = false; R.autoClear = false; R.shadowMap.autoUpdate = false;
    u.tOld.value = this.t[0].texture; R.setRenderTarget(this.t[1]); R.render(this.sc, this.cam); this.t.reverse(); R.setRenderTarget(tgt); R.xr.enabled = xr; R.autoClear = ac; R.shadowMap.autoUpdate = sh;
    this.U.tTk.value = this.t[0].texture; this.U.uTk.value.set(ox, oz, 1 / SPAN, 1);
  }
}
