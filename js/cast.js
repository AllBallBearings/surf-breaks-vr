// What the surfer and the boats do to the light on the water: soft shadows, reflections, and the surfer's outline seen from below.
// A ray leaves the water toward the sun, along the reflection, or refracted up into the air. It is tested against simple stand-ins:
// capsules for the body, the outline for the board, and two crossed pictures for each boat. This follows the shape of the wave, which a mirrored camera cannot do, and agrees between both eyes.
import * as THREE from 'three';
import { LITE } from './device.js';
export const BOATS = 11, BOIL = 32, SHOWN = LITE ? 4 : 8; // the boats' pictures are extra layers of the boil texture, because the water already uses every texture unit
const CAPS = LITE ? 6 : 10, W = 256, F = 96, H = 96, LONG = 10.4, TALL = 3.9; // pixels and metres of one boat's pictures
export const CAST_VS = `uniform vec4 uBC[${SHOWN}]; uniform int uBoatN; varying float vBoat;
float boatGap(vec3 P){float m=99.;for(int i=0;i<uBoatN;i++)m=min(m,distance(P,uBC[i].xyz));return m;}
`;
// Needs COMMON, HULL, the sun and tBoil.
export const CAST = `uniform float uRSOn; uniform vec4 uCap[${CAPS * 2}]; uniform vec3 uCapC[${CAPS}];
uniform mat4 uBM[${SHOWN}]; uniform vec4 uBC[${SHOWN}]; uniform vec2 uBS[${SHOWN}]; uniform int uBoatN; varying float vBoat;
// The body and board along a ray: colour times coverage, coverage.
vec4 bodyRay(vec3 P,vec3 d,float blur){
  vec4 o=vec4(0.); vec3 c0=uCap[0].xyz-P; float away=dot(c0,c0),near=dot(c0,d); if(away>49.||away-near*max(near,0.)>4.6)return o; // most rays miss the surfer altogether
  vec3 b=hullPt(P);
  if(uBD.z>.5){vec3 s=(uBI*vec4(d,0.)).xyz;float t=(.05-b.y)/(abs(s.y)<1e-4?1e-4:s.y);if(t>0.&&t<3.){vec2 q=b.xz+s.xz*t;float w=.012+blur*t,c=ss(w,-w,max(abs(q.y)-railAt(q.x),abs(q.x)-uBD.x));o=vec4(vec3(.62,.66,.68)*c,c);}}
  if(away-near*max(near,0.)<1.25)for(int i=0;i<${CAPS};i++){vec4 a=uCap[2*i],e=uCap[2*i+1];vec3 u=e.xyz-a.xyz,v=P-a.xyz;float ud=dot(u,d),vd=dot(v,d);
    float s=clamp((dot(u,v)-ud*vd)/max(dot(u,u)-ud*ud,1e-4),0.,1.),t=ud*s-vd;if(t<.02)continue;
    float w=.014+blur*t,c=ss(w,-w,length(v+d*t-u*s)-mix(a.w,e.w,s));o=mix(o,vec4(uCapC[i],1.),c);}
  return o*ss(49.,18.,away);
}
// 1 in the sun, less in the shadow of the surfer or board. The edge gets softer with distance from whatever casts it.
float riderSun(vec3 P){return 1.-uRSOn*bodyRay(P,uSunDir,.045).a;}
vec4 boatPic(vec2 q,float row,float side,float lod){ // side: metres along the boat and up; end on: across and up
  vec2 k=side>.5?vec2(q.x/${LONG}+.5,(q.y+.5)/${TALL}):vec2(.5-q.x/${TALL},(q.y+.5)/${TALL}); if(min(k.x,k.y)<.0||max(k.x,k.y)>1.)return vec4(0.);
  k.y=clamp(k.y,.02,.98); return textureLod(tBoil,vec3(side>.5?vec2(k.x,(16.+k.y*${H}.)/256.):vec2(16.+k.x*${F}.,144.+k.y*${H}.)/256.,${BOIL}.+row),lod);
}
vec4 boatRay(vec3 P,vec3 d,float blur){
  vec4 o=vec4(0.); if(vBoat>15.)return o;
  for(int i=0;i<uBoatN;i++){vec3 r=P-uBC[i].xyz;float row=floor(uBC[i].w*.01),hl=uBC[i].w-row*100.,m=dot(r,r),n=max(-dot(r,d),0.);if(m>196.||m-n*n>(hl+1.5)*(hl+1.5))continue;
    vec3 p=(uBM[i]*vec4(P,1.)).xyz,v=(uBM[i]*vec4(d,0.)).xyz;v.xz+=vec2(abs(v.x)<1e-3?1e-3:0.,abs(v.z)<1e-3?1e-3:0.);
    float hw=uBS[i].y*(1.-.95*ss(.30,1.,p.x/hl)); // the hull narrows to the bow
    float t=(clamp(p.z,-hw,hw)-p.z)/v.z;if(t>=0.){vec4 c=boatPic(p.xy+v.xy*t,row,1.,1.+log2(1.+blur*t*28.));o=c+o*(1.-c.a);}
    t=(clamp(p.x,-uBS[i].x,hl*.45)-p.x)/v.x;if(t>0.){vec4 c=boatPic(p.zy+v.zy*t,row,0.,1.+log2(1.+blur*t*28.));o=c+o*(1.-c.a);}}
  return o;
}
float boatSun(vec3 P){ // cast shadow, and the dark water right around the hull
  if(vBoat>15.)return 1.; float s=${LITE ? '1.' : '1.-uRSOn*min(1.,boatRay(P,uSunDir,.035).a)'};
  for(int i=0;i<uBoatN;i++){vec3 r=P-uBC[i].xyz;float row=floor(uBC[i].w*.01),hl=uBC[i].w-row*100.;if(dot(r,r)>${LITE ? '(hl+3.)*(hl+3.)' : 'hl*hl*2.'})continue;
    vec3 p=(uBM[i]*vec4(P,1.)).xyz;s*=mix(.45,1.,ss(.72,1.35,length(p.xz/vec2(hl,hl*.36))));
    ${LITE ? 'vec3 v=(uBM[i]*vec4(uSunDir,0.)).xyz;p+=v*min(1./max(v.y,.05),4.);s*=1.-.8*uRSOn*ss(1.2,.7,length(p.xz/vec2(hl,uBS[i].y*1.1))); // on a headset the shadow is that of a plain hull' : ''}
  }
  return s;
}
`;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), many = (n, f) => Array.from({ length: n }, f);
const SKIN = [.40, .225, .135], HAIR = [.035, .025, .02], NEOPRENE = [.02, .024, .03];
// How far the stern is behind the middle and how wide the hull is, measured just above the water so that engines, roofs and people do not count.
function hullEnds(g) {
  const p = g.attributes.position; let x = 0, z = 0;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > .0 && p.getY(i) < .75) { x = Math.min(x, p.getX(i)); z = Math.max(z, Math.abs(p.getZ(i))); }
  return new THREE.Vector2(-x, z * .92);
}
export class Cast {
  constructor(U) {
    this.U = U; const V4 = () => new THREE.Vector4();
    Object.assign(U, { uRSOn: { value: 0 }, uCap: { value: many(CAPS * 2, V4) }, uCapC: { value: many(CAPS, () => V()) }, uBM: { value: many(SHOWN, () => new THREE.Matrix4()) }, uBC: { value: many(SHOWN, V4) }, uBS: { value: many(SHOWN, () => new THREE.Vector2()) }, uBoatN: { value: 0 } });
  }
  // Photograph every boat once from the side and once end on.
  shoot(R, boats) {
    const rt = new THREE.WebGLRenderTarget(W + F, H * BOATS, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, TALL / 2, -TALL / 2, 1, 40), mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), mesh = new THREE.Mesh(undefined, mat); sc.add(mesh); mesh.frustumCulled = false;
    const was = R.getRenderTarget(), xr = R.xr.enabled, ac = R.autoClear, sh = R.shadowMap.autoUpdate, col = R.getClearColor(new THREE.Color()).clone(), al = R.getClearAlpha();
    R.xr.enabled = false; R.shadowMap.autoUpdate = false; R.autoClear = false; R.setClearColor(0, 0); rt.scissorTest = false; R.setRenderTarget(rt); R.clear(); this.half = [];
    boats.forEach((b, i) => {
      mesh.geometry = b.geometry; b.geometry.computeBoundingBox(); const q = b.geometry.boundingBox; this.half[i] = Math.max(-q.min.x, q.max.x); this.hull ||= []; this.hull[i] = hullEnds(b.geometry);
      for (const side of [1, 0]) {
        const w = (side ? LONG : TALL) / 2; cam.left = -w; cam.right = w; cam.updateProjectionMatrix(); cam.position.set(side ? 0 : 20, TALL / 2 - .5, side ? 20 : 0); cam.lookAt(0, TALL / 2 - .5, 0);
        rt.viewport.set(side ? 0 : W, i * H, side ? W : F, H); R.setRenderTarget(rt); R.render(sc, cam);
      }
    });
    rt.viewport.set(0, 0, W + F, H * BOATS); R.setRenderTarget(was); R.xr.enabled = xr; R.autoClear = ac; R.shadowMap.autoUpdate = sh; R.setClearColor(col, al); mat.dispose();
    const px = new Uint8Array((W + F) * H * BOATS * 4), out = this.U.tBoil.value, d = out.image.data; R.readRenderTargetPixels(rt, 0, 0, W + F, H * BOATS, px); rt.dispose();
    boats.forEach((b, i) => { for (let y = 0; y < H; y++) { const from = (i * H + y) * (W + F) * 4, to = (BOIL + i) * 262144; d.set(px.subarray(from, from + W * 4), to + (16 + y) * 1024); d.set(px.subarray(from + W * 4, from + (W + F) * 4), to + (144 + y) * 1024 + 64); } });
    out.needsUpdate = true;
  }
  step(body, at, boats, eye) {
    const U = this.U, S = body.group.scale.x, B = body.B, tmp = this.tmp ||= V(); let n = 0;
    U.uRSOn.value = Math.min(.92, .22 + .66 * U.uWeather.value.w);
    const sun3 = U.uSunCol.value, hor = U.uHor.value, wet = body.suit.uSuit.value > 1.5, dye = body.suit.uDye.value, put = (v, r) => U.uCap.value[n++].set(v.x * S + at.x, v.y * S + at.y, v.z * S + at.z, r * S);
    const link = (a, b, r0, r1, c) => { if (n >= CAPS * 2) return; U.uCapC.value[n / 2].set(c[0] * (hor.x * .5 + sun3.x * .28), c[1] * (hor.y * .5 + sun3.y * .28), c[2] * (hor.z * .5 + sun3.z * .28)); put(a.o ? a.o.position : a, r0); put(b.o ? b.o.position : b, r1); };
    const limb = wet ? NEOPRENE : SKIN, hips = wet ? NEOPRENE : [dye.r * .5 + .03, dye.g * .5 + .04, dye.b * .5 + .06];
    link(B.root, B.neck01, .125, .115, limb); for (const s of ['L', 'R']) { link(B['upperleg01.' + s], B['lowerleg01.' + s], .085, .058, hips); link(B['lowerleg01.' + s], B['foot.' + s], .055, .038, limb); }
    { const h = B.head; tmp.copy(h.t).sub(h.h).applyQuaternion(h.o.quaternion).multiplyScalar(.75).add(h.o.position); link(h, tmp, .075, .09, HAIR); }
    for (const s of ['L', 'R']) { link(B['upperarm01.' + s], B['lowerarm01.' + s], .046, .036, limb); link(B['lowerarm01.' + s], B['wrist.' + s], .036, .028, limb); }
    // only the boats nearest the camera
    const far = b => b.position.distanceToSquared(eye); let k = 0; this.order ||= boats.children.map((_, i) => i); this.order.sort((p, q) => far(boats.children[p]) - far(boats.children[q]));
    if (boats.visible) this.order.forEach(i => { const b = boats.children[i]; if (!b.visible || k >= SHOWN) return; b.updateMatrixWorld(); U.uBM.value[k].copy(b.matrixWorld).invert(); U.uBS.value[k].copy(this.hull[i]); U.uBC.value[k++].set(b.position.x, b.position.y, b.position.z, i * 100 + this.half[i]); }); U.uBoatN.value = k;
  }
}
