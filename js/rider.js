// Surfboard, body, hands and wake.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const SKINS = ['#f0c4a2', '#d9a077', '#b97b52', '#8a5636', '#573522'];
function boardGeo(L, W, T) {
  const ns = 72, nr = 28, p = [], u = [], ix = [];
  for (let i = 0; i <= ns; i++) {
    const t = i / ns, s = t * 2 - 1; // tail -1 .. nose 1
    const w = W * .5 * Math.max(.002, s > 0 ? Math.pow(1 - Math.pow(s, 2.35), .78) : Math.pow(1 - Math.pow(-s, 3.4) * .93, .62) * (1 - .04 * s)), rock = s > 0 ? .135 * Math.pow(s, 2.7) : .05 * Math.pow(-s, 2.4), th = T * Math.pow(Math.max(.0, 1 - Math.pow(Math.abs(s), 3.2)), .55) + .006;
    for (let j = 0; j <= nr; j++) { const a = j / nr * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), z = w * Math.sign(c) * Math.pow(Math.abs(c), .62), dome = 1 - .30 * Math.pow(Math.abs(c), 2); const y = d > 0 ? th * .5 * Math.pow(d, .8) * dome * 1.15 : -th * .5 * Math.pow(-d, .55); p.push(s * L / 2, rock + y, z); u.push(.5 + z / W * .98, t); if (d < -.02) { u[u.length - 2] = .02; } }
  }
  for (let i = 0; i < ns; i++) for (let j = 0; j < nr; j++) { const a = i * (nr + 1) + j, b = a + nr + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
function deckArt() {
  const c = document.createElement('canvas'), w = c.width = 256, h = c.height = 1024, x = c.getContext('2d'), r = document.createElement('canvas'); r.width = w; r.height = h; const y = r.getContext('2d');
  x.fillStyle = '#eeece4'; x.fillRect(0, 0, w, h); y.fillStyle = 'rgb(0,96,0)'; y.fillRect(0, 0, w, h);
  let g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(12,74,84,.95)'); g.addColorStop(.16, 'rgba(18,96,104,.8)'); g.addColorStop(.30, 'rgba(18,96,104,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); // nose fade
  x.fillStyle = 'rgba(120,84,50,.75)'; x.fillRect(w / 2 - 1, 0, 2, h); // stringer
  for (let i = 0; i < 5200; i++) { const q = Math.random(), yy = 230 + q * 560, xx = w / 2 + (Math.random() + Math.random() - 1) * 108, s = 1 + Math.random() * 2.6, a = .10 + .3 * Math.random(); x.fillStyle = `rgba(${Math.random() < .3 ? '205,198,180' : '252,250,244'},${a})`; x.beginPath(); x.ellipse(xx, yy, s, s * .8, 0, 0, 7); x.fill(); y.fillStyle = `rgba(0,${150 + Math.random() * 90},0,${a})`; y.beginPath(); y.arc(xx, yy, s + .5, 0, 7); y.fill(); } // wax
  x.fillStyle = '#1b1e20'; for (const [a, b] of [[-62, 38], [-19, 38], [24, 38]]) { x.beginPath(); x.roundRect(w / 2 + a, 842, b, 112, 7); x.fill(); } y.fillStyle = 'rgb(0,225,0)'; y.fillRect(w / 2 - 64, 842, 128, 112);
  x.strokeStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 24; i++) { x.beginPath(); x.moveTo(w / 2 - 62, 846 + i * 4.6); x.lineTo(w / 2 + 62, 846 + i * 4.6); x.stroke(); }
  const t = new THREE.CanvasTexture(c), k = new THREE.CanvasTexture(r); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = k.anisotropy = 4; return [t, k];
}
export class Rider {
  constructor(U) { this.board = new THREE.Group(); this.body = new THREE.Group(); this.arms = new THREE.Group(); this.U = U; this.skin = new THREE.MeshStandardMaterial({ color: SKINS[1], roughness: .42 }); this.shorts = new THREE.MeshStandardMaterial({ color: '#1d3a46', roughness: .72 }); this.trail = []; }
  async load() {
    const [map, rm] = deckArt(); this.bmat = new THREE.MeshPhysicalMaterial({ map, roughnessMap: rm, roughness: 1, metalness: 0, envMapIntensity: .75, clearcoat: .35, clearcoatRoughness: .12 }); this.bmesh = new THREE.Mesh(boardGeo(1.98, .49, .064), this.bmat); this.board.add(this.bmesh);
    const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.quadraticCurveTo(-.02, -.09, -.10, -.115); fin.quadraticCurveTo(-.085, -.05, -.11, 0); const fg = new THREE.ExtrudeGeometry(fin, { depth: .006, bevelEnabled: false }), fm = new THREE.MeshStandardMaterial({ color: '#15282d', roughness: .25 }); for (const [x, z] of [[-.68, -.15], [-.68, .15], [-.80, 0]]) { const f = new THREE.Mesh(fg, fm); f.position.set(x, .0, z); this.board.add(f); }
    const [bin, head] = await Promise.all([fetch('assets/body.bin').then(r => r.arrayBuffer()), fetch('assets/body.json').then(r => r.json())]); this.g = {};
    for (const k in head) { const [o, nv, nf] = head[k], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, o, nv * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, o + nv * 12, nv * 3), 3, true)); let q = o + nv * 15; q += -q & 3; g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, q, nf * 3), 1)); this.g[k] = g; }
    // boardshorts end above the knee: tint by height
    const two = this.thighMat = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .6 }); two.onBeforeCompile = s => { s.uniforms.uSk = { value: this.skin.color }; s.uniforms.uSh = { value: this.shorts.color }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;uniform vec3 uSk,uSh;').replace('#include <color_fragment>', 'float sh=step(.116,vO.y);float r=length(vO.xz);sh*=step(.075,r+vO.y*.05-.006);diffuseColor.rgb=mix(uSk,uSh*(.85+.15*sin(vO.y*900.)*step(.13,vO.y))*mix(1.,1.7,step(.119,vO.y)*step(vO.y,.128)),sh);'); };
    const M = (g, m) => { const x = new THREE.Mesh(this.g[g], m); x.frustumCulled = false; this.body.add(x); return x; };
    this.legs = [-1, 1].map(s => { const f = M('foot', this.skin); f.scale.z = s; return { foot: f, shin: M('shin', this.skin), thigh: M('thigh', two) }; }); this.torso = M('torso', this.shorts);
    this.hands = {}; const L = new GLTFLoader(); await Promise.all(['left', 'right'].map(async (h, i) => { const s = (await L.loadAsync(`assets/${h}.glb`)).scene; s.traverse(o => { if (o.isMesh) { o.material = this.skin; o.frustumCulled = false; } }); s.updateMatrixWorld(true); const bones = {}; s.traverse(o => { if (o.isBone || /wrist|thumb|finger/.test(o.name)) bones[o.name] = o; }); const wr = bones.wrist, wm = wr.matrixWorld.clone().invert(), root = new THREE.Group(), fix = new THREE.Group(); fix.matrixAutoUpdate = false; fix.matrix.copy(wm); fix.add(s); root.add(fix); const rest = {}; for (const k in bones) rest[k] = [bones[k].position.clone(), bones[k].quaternion.clone()]; const fore = new THREE.Mesh(this.g.arm, this.skin), up = new THREE.Mesh(this.g.arm, this.skin); up.scale.set(1.28, 1.28, 1.05); fore.frustumCulled = up.frustumCulled = false; this.arms.add(root, fore, up); this.hands[h] = { root, fix, wm, bones, rest, fore, up, side: i ? 1 : -1, visible: true }; }));
    // foam trail
    const n = this.nt = 44, g = new THREE.BufferGeometry(); this.tp = new Float32Array(n * 6); this.ta = new Float32Array(n * 6); g.setAttribute('position', new THREE.BufferAttribute(this.tp, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('q', new THREE.BufferAttribute(this.ta, 3).setUsage(THREE.DynamicDrawUsage)); const ix = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } g.setIndex(ix);
    this.wake = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: this.U, vertexShader: `attribute vec3 q;varying vec3 vQ;varying vec3 vP;void main(){vQ=q;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragmentShader: `uniform sampler2D tFoam;uniform vec3 uSunCol,uHor,uZen;varying vec3 vQ,vP;void main(){float e=1.-abs(vQ.x);vec3 f=texture2D(tFoam,vec2(vQ.x*.12,vQ.y*.35)).rgb;vec3 f2=texture2D(tFoam,vec2(vQ.x*.3+.4,vQ.y*.9)).rgb;float c=vQ.z*smoothstep(0.,.5,e);float a=clamp((f.r*.55+f2.r*.45-(1.-c*.72))*3.4,0.,.85);gl_FragColor=vec4((uSunCol*.22+mix(uHor,uZen,.5)*.5)*(.6+.5*f2.g),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); this.wake.frustumCulled = false; this.wake.renderOrder = 1;
  }
  look(b, hold) { this.bmesh.scale.set(hold, 1, 1 + (hold - 1) * .25); }
  seg(m, a, b, len0, y0 = 0) { // stretch a +Y limb from a to b
    const d = b.clone().sub(a), l = d.length(); m.position.copy(a); m.quaternion.setFromUnitVectors(UP, d.normalize()); m.scale.y = l / len0; }
  ik(a, c, la, lb, pole) { const d = c.clone().sub(a); let l = d.length(); const m = Math.min(l, la + lb - .004); d.normalize(); const x = (la * la - lb * lb + m * m) / (2 * m), h = Math.sqrt(Math.max(0, la * la - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return a.clone().addScaledVector(d, x).addScaledVector(p, h); }
  // everything here is in board space: x to the nose, y up, z to the right
  pose(state, headL, goofy) {
    const show = state === 'ride' || state === 'out' || state === 'sit'; this.body.visible = show; if (!show) return; const toe = goofy ? -1 : 1;
    if (state === 'sit') { const hip = V(-.16, .20, 0); this.torso.position.copy(hip); this.torso.rotation.set(0, 0, 0); this.legs.forEach((L, i) => { const s = i ? 1 : -1, h = hip.clone().add(V(0, -.02, s * .09)), k = V(.22, .06, s * .34); this.seg(L.thigh, k, h, .44); this.seg(L.shin, V(.17, -.36, s * .36), k, .42); L.foot.position.set(.17, -.46, s * .36); L.foot.quaternion.set(0, 0, 0, 1); L.foot.scale.z = s; }); return; }
    const hy = THREE.MathUtils.clamp(headL.y - .66, .34, .86), hip = V(headL.x * .5 - .05, hy, headL.z * .55 - toe * .13); this.torso.position.copy(hip); this.torso.quaternion.setFromUnitVectors(UP, headL.clone().sub(hip).normalize()); this.torso.rotateY(Math.PI / 2 * toe);
    this.legs.forEach((L, i) => { const front = i === 0, x = front ? .33 : -.45, yaw = toe * (front ? -Math.PI / 2 + .55 : -Math.PI / 2 - .12), dk = front ? .040 : .038; L.foot.position.set(x, dk, 0); L.foot.quaternion.setFromAxisAngle(UP, yaw); L.foot.scale.z = (front ? 1 : -1) * toe; const f = V(Math.cos(yaw), 0, -Math.sin(yaw)), ank = V(x, dk + .10, 0).addScaledVector(f, -.088), h = hip.clone().add(V(front ? .085 : -.085, -.02, 0)), k = this.ik(ank, h, .42, .44, f.clone().multiplyScalar(1.4).add(V(front ? .5 : -.1, .1, 0))); this.seg(L.shin, ank, k, .42); this.seg(L.thigh, k, h, .44); });
  }
  // hands live in the rig (player) space
  hand(h, pos, quat, joints, headPos, yawQ) {
    const H = this.hands[h]; H.root.visible = H.fore.visible = H.up.visible = !!pos; if (!pos) return;
    if (joints) { H.root.position.set(0, 0, 0); H.root.quaternion.identity(); H.fix.matrix.identity(); for (const k in joints) { const b = H.bones[k]; if (b) { b.position.copy(joints[k].p); b.quaternion.copy(joints[k].q); } } }
    else { H.root.position.copy(pos); H.root.quaternion.copy(quat); H.fix.matrix.copy(H.wm); for (const k in H.rest) { H.bones[k].position.copy(H.rest[k][0]); H.bones[k].quaternion.copy(H.rest[k][1]); } }
    const sh = V(H.side * .19, -.24, .06).applyQuaternion(yawQ).add(headPos), el = this.ik(sh, pos, .29, .27, V(H.side * .7, -1, .25).applyQuaternion(yawQ)); const o = (m, a, b) => { m.position.copy(a); m.quaternion.setFromUnitVectors(V(0, 0, -1), b.clone().sub(a).normalize()); }; o(H.fore, pos, el); o(H.up, el, sh);
  }
  wakeStep(W, s, sp, on) {
    const T = this.trail, l = T[T.length - 1]; if (on && (!l || Math.hypot(l.z - s.z, l.P[0] - s.pos[0]) > .42)) { T.push({ X: s.X - s.h[0] * .5, z: s.z - s.h[2] * .5, a: Math.min(1, sp / 9), t: W.t, P: s.pos.slice(), d: (l ? l.d : 0) + .42, w: s.wave }); if (T.length > this.nt) T.shift(); }
    if (!on && T.length && W.t - T[0].t > 0) T.shift(); this.wake.visible = T.length > 2; if (!this.wake.visible) return;
    const n = this.nt; let pr = null; for (let i = 0; i < n; i++) { const q = T[Math.min(i, T.length - 1)], a = W.at(q.X, q.z), age = W.t - q.t, w = .07 + age * .30, x = T[Math.min(i + 1, T.length - 1)], y = T[Math.max(0, Math.min(i, T.length - 1) - 1)]; let dx = x.X - y.X, dz = x.z - y.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; const N = a.N, sx = -dz, sz = dx; for (let k = 0; k < 2; k++) { const u = k ? w : -w; for (let c = 0; c < 3; c++) this.tp[i * 6 + k * 3 + c] = a.P[c] + N[c] * .035 + (a.TX[c] / Math.hypot(...a.TX) * sx + a.TZ[c] / Math.hypot(...a.TZ) * sz) * u; this.ta[i * 6 + k * 3] = k * 2 - 1; this.ta[i * 6 + k * 3 + 1] = q.d; this.ta[i * 6 + k * 3 + 2] = q.a * Math.exp(-age * .55) * (i >= T.length ? 0 : 1) * Math.min(1, i / 4); } }
    this.wake.geometry.attributes.position.needsUpdate = this.wake.geometry.attributes.q.needsUpdate = true;
  }
}
