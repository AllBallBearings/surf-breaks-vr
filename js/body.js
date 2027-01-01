// The surfer. A skinned human driven by a small full-body solver: head and hands come from the headset,
// feet stay planted on the board, and everything between is worked out anatomically.
import * as THREE from 'three';
import { DYES, swim, steamer } from './suits.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), cl = (x, a, b) => Math.min(b, Math.max(a, x));
const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), Q = () => new THREE.Quaternion();
const basis = (m, dir, x) => { const y = dir.clone().normalize(), z = x.clone().cross(y).normalize(), xx = y.clone().cross(z); return m.makeBasis(xx, y, z); }; // y along the limb, x along the hinge
const aim = (d0, x0, d1, x1) => Q().setFromRotationMatrix(basis(m1, d1, x1).multiply(basis(m0, d0, x0).transpose()));
const twistOf = (q, ax) => { const d = q.x * ax.x + q.y * ax.y + q.z * ax.z; let a = 2 * Math.atan2(d, q.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; };
export const SKINS = [[1.06, 1.20, 1.26], [.90, 1.0, 1.04], [.70, .70, .66], [.46, .42, .37], [.27, .215, .18]];
const POSES = {
  rest:   { c: [.16, .24, .16], th: .28, thAd: .22, sp: -.88 },
  paddle: { c: [.11, .15, .11], th: .22, thAd: .26, sp: -1.18 },
  spin:   { c: [.15, .20, .14], th: .24, thAd: .24, sp: -1.05 },
  ride:   { c: [.15, .23, .17], th: .26, thAd: .22, sp: -.86 },
  fist:   { c: [1.15, 1.45, .90], th: .78, thAd: .36, sp: -.70 }
};
async function loadFilm(){
  const data=await (await fetch('assets/film.bin')).arrayBuffer();
  if(data.byteLength!==512*512*4)throw Error('Incomplete skin field');
  const t=new THREE.DataTexture(new Uint8Array(data),512,512);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.minFilter=t.magFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;
  t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
  return t;
}

// Build UV-seam weld map by rest position so smoothing and normal recomputation never split seams.
function buildWeld(pos) {
  const map = new Map(), groups = [], vid = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i)*1e4)},${Math.round(pos.getY(i)*1e4)},${Math.round(pos.getZ(i)*1e4)}`;
    let g = map.get(k);
    if (g === undefined) { g = groups.length; map.set(k, g); groups.push([]); }
    groups[g].push(i);
    vid[i] = g;
  }
  return { groups, vid };
}

// Recompute smooth area-weighted vertex normals across welded seams into a crisp Float32Array attribute.
function recomputeWeldedNormals(geom, weld) {
  const pos = geom.attributes.position, idx = geom.index.array;
  const ng = weld.groups.length, nx = new Float32Array(ng), ny = new Float32Array(ng), nz = new Float32Array(ng);
  const a = V(), b = V(), c = V(), e1 = V(), e2 = V(), fn = V();
  for (let i = 0; i < idx.length; i += 3) {
    const i0 = idx[i], i1 = idx[i + 1], i2 = idx[i + 2];
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
    e1.subVectors(b, a); e2.subVectors(c, a); fn.crossVectors(e1, e2);
    for (const vi of [i0, i1, i2]) { const g = weld.vid[vi]; nx[g] += fn.x; ny[g] += fn.y; nz[g] += fn.z; }
  }
  const out = new Float32Array(pos.count * 3);
  for (let g = 0; g < ng; g++) {
    const l = Math.hypot(nx[g], ny[g], nz[g]) || 1;
    const x = nx[g] / l, y = ny[g] / l, z = nz[g] / l;
    for (const vi of weld.groups[g]) { out[vi * 3] = x; out[vi * 3 + 1] = y; out[vi * 3 + 2] = z; }
  }
  geom.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}

// Sculpt natural athletic surfer proportions and subtle muscle definition in rest pose.
function reshapeBody(g, bones, weld) {
  const { position, normal } = g.attributes;
  const sh = bones['upperarm01.L'].h, el = bones['lowerarm01.L'].h, wr = bones['wrist.L'].h;
  const hip = bones['upperleg01.L'].h, kn = bones['lowerleg01.L'].h, an = bones['foot.L'].h;
  const udir = el.clone().sub(sh).normalize(), la = el.distanceTo(sh);
  const fdir = wr.clone().sub(el).normalize(), lb = wr.distanceTo(el);
  const fup = V(.749, .663, -.007).normalize();
  const facross = fup.clone().cross(fdir).normalize();
  const uout = V(.55, .83, 0).normalize();
  const ufront = uout.clone().cross(udir).normalize();
  const bell = (x, w) => Math.exp(-((x / w) ** 2));
  const ss = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  for (let i = 0; i < position.count; i++) {
    const v = V().fromBufferAttribute(position, i);
    const sign = v.x >= 0 ? 1 : -1, ax = Math.abs(v.x);
    const n = V().fromBufferAttribute(normal, i);
    const vm = V(ax, v.y, v.z), nm = V(n.x * sign, n.y, n.z);
    let d = 0;

    // 1. Shoulders & deltoids (athletic cap blending cleanly into upper arm)
    if (ax > .13 && v.y > 1.24 && v.y < 1.48) {
      const ds = vm.distanceTo(sh);
      const lat = cl(nm.x * .7 + nm.y * .45 + .25, 0, 1);
      d += .0048 * bell(ds - .042, .052) * lat;
    }

    // 2. Upper arm: balanced bicep (front) + tricep (back/lateral) fullness
    if (ax > .17 && v.y > 1.05 && v.y < 1.45) {
      const ru = vm.clone().sub(sh), tu = ru.dot(udir);
      const rad = ru.clone().addScaledVector(udir, -tu).length();
      if (tu > -.02 && tu < la + .03 && rad < .105) {
        const front = cl(nm.dot(ufront), -1, 1);
        const out = cl(nm.dot(uout), -1, 1);
        // General athletic volume along upper arm
        d += .0042 * bell(tu - la * .48, la * .44);
        // Bicep belly (anterior/medial)
        d += .0040 * bell(tu - la * .52, la * .24) * ss(-.1, .85, front);
        // Tricep long/lateral head (posterior/outer)
        d += .0038 * bell(tu - la * .42, la * .26) * ss(-.1, .85, -front * .8 + out * .4);
        // Subtle deltoid-bicep separation
        d -= .0010 * bell(tu - la * .22, .022) * ss(.1, .8, out);
      }
    }

    // 3. Forearm & wrist: fuller brachioradialis tapering cleanly into a strong, natural wrist (no pinch!)
    if (ax > .28 && v.y > .86 && v.y < 1.32) {
      const rf = vm.clone().sub(el), tf = rf.dot(fdir);
      const rad = rf.clone().addScaledVector(fdir, -tf).length();
      if (tf > -.035 && tf < lb + .13 && rad < .095) {
        const na = nm.dot(facross), nb = nm.dot(fup);
        // Proximal forearm fullness (brachioradialis + flexor/extensor bellies)
        d += .0056 * bell(tf - .068, .062) * (.85 + .30 * Math.abs(na));
        // Mid-to-distal forearm taper — keep sturdy, never pinched!
        d += .0044 * bell(tf - .175, .065);
        // Strong oval wrist (wider side-to-side, slightly flatter front-to-back)
        const wristEnv = bell(tf - lb, .048);
        d += wristEnv * (.0046 * (0.45 + 0.55 * na * na) + .0024 * nb * nb);
        // Smooth base of palm/hand transition (no alien lump on back of hand)
        d += .0016 * bell(tf - (lb + .042), .038) * (1 - .3 * ss(.2, .8, nb));
        // Very subtle finger fullness so digits don't look bony
        if (tf > lb + .055) d += .0007 * ss(lb + .055, lb + .085, tf) * ss(lb + .155, lb + .105, tf);
      }
    }

    // 4. Torso: subtle lean-surfer pectorals, lats, and abdominal contour
    if (ax < .22 && v.y > .95 && v.y < 1.43) {
      const chestFront = ss(.02, .10, v.z) * ss(.1, .7, nm.z);
      // Pectorals
      const pec = bell(v.y - 1.275, .052) * bell(ax - .088, .058) * chestFront;
      const pecUnder = bell(v.y - 1.212, .016) * bell(ax - .085, .055) * chestFront;
      const sternum = bell(ax, .018) * bell(v.y - 1.275, .055) * chestFront;
      d += .0048 * pec - .0015 * pecUnder - .0012 * sternum;
      // Subtle abs & obliques
      const abZone = ss(.97, 1.02, v.y) * ss(1.21, 1.16, v.y) * chestFront;
      const rectus = bell(ax - .038, .024) * (.65 + .35 * Math.cos((v.y - 1.07) * 58));
      const linea = bell(ax, .013) + .7 * bell(ax - .078, .015);
      d += (.0020 * rectus - .0010 * linea) * abZone;
      // Subtle lat V-taper on back/sides
      const backLat = ss(-.01, -.06, v.z) * bell(v.y - 1.24, .095) * bell(ax - .135, .062);
      const spineDip = ss(-.02, -.06, v.z) * bell(ax, .020) * ss(1.02, 1.12, v.y) * ss(1.40, 1.30, v.y);
      d += .0038 * backLat - .0014 * spineDip;
    }

    // 5. Legs: subtle quad and calf athletic shape
    if (ax > .04 && ax < .28 && v.y > .14 && v.y < .78) {
      const thighT = cl((hip.y - v.y) / (hip.y - kn.y), 0, 1);
      if (v.y > kn.y - .02) {
        const quad = bell(thighT - .58, .28) * ss(-.1, .8, nm.z * .7 + nm.x * .5);
        d += .0034 * quad;
      }
      const calfT = cl((kn.y - v.y) / (kn.y - an.y), 0, 1);
      if (v.y < kn.y + .02 && v.y > an.y + .06) {
        const gastro = bell(calfT - .34, .20) * ss(-.1, .85, -nm.z * .8 + nm.x * .35);
        d += .0042 * gastro;
      }
    }

    if (d !== 0) {
      v.addScaledVector(n, d);
      position.setXYZ(i, v.x, v.y, v.z);
    }
  }
  for (const group of weld.groups) for (const i of group) position.setXYZ(i, position.getX(group[0]), position.getY(group[0]), position.getZ(group[0])); // parts baked separately meet exactly
  position.needsUpdate = true;
  recomputeWeldedNormals(g, weld);
}

// Neoprene pulls the seat and thighs into one smooth form.
function smoothBody(g, weld, weight, rounds) {
  const p = g.attributes.position, ix = g.index.array, n = weld.groups.length, next = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = weld.vid[ix[i + k]], b = weld.vid[ix[i + (k + 1) % 3]]; next[a].add(b); next[b].add(a); }
  const at = weld.groups.map(q => V().fromBufferAttribute(p, q[0])), w = at.map(weight), on = w.flatMap((v, i) => v > .01 ? [i] : []);
  while (rounds--) { const to = on.map(i => { const c = V(); for (const j of next[i]) c.add(at[j]); return c.divideScalar(next[i].size); }); on.forEach((i, k) => at[i].lerp(to[k], .6 * w[i])); }
  for (const i of on) for (const j of weld.groups[i]) p.setXYZ(j, at[i].x, at[i].y, at[i].z);
  p.needsUpdate = true; recomputeWeldedNormals(g, weld);
}

// Fix the boardshorts mesh: remove jagged hem ruffles, tailor the leg silhouette, smooth hip skin weights.
function reshapeShorts(g, bones, skinGeom, count) {
  const { position, skinIndex, skinWeight } = g.attributes;
  const idx = g.index.array;
  const weld = buildWeld(position);
  const ng = weld.groups.length;

  // Build welded adjacency for clean smoothing across UV seams
  const adj = Array.from({ length: ng }, () => new Set());
  for (let i = 0; i < idx.length; i += 3) {
    const a = weld.vid[idx[i]], b = weld.vid[idx[i + 1]], c = weld.vid[idx[i + 2]];
    adj[a].add(b); adj[a].add(c); adj[b].add(a); adj[b].add(c); adj[c].add(a); adj[c].add(b);
  }
  const adjArr = adj.map(s => [...s]);

  // Representative coordinates per welded vertex
  const px = new Float32Array(ng), py = new Float32Array(ng), pz = new Float32Array(ng);
  for (let gi = 0; gi < ng; gi++) {
    const vi = weld.groups[gi][0];
    px[gi] = position.getX(vi); py[gi] = position.getY(vi); pz[gi] = position.getZ(vi);
  }

  const hip = bones['upperleg01.L'].h, kn = bones['lowerleg01.L'].h;
  const waistY = hip.y + .085, hemY = kn.y + .108, crotchY = hip.y - .078;

  // Measure actual thigh skin radius along each leg so tailored shorts never clip the leg
  const sPos = skinGeom.attributes.position;
  const bins = 12, skinMaxR = new Float32Array(bins).fill(.068);
  for (let i = 0; i < count; i++) {
    const sy = sPos.getY(i), sx = Math.abs(sPos.getX(i)), sz = sPos.getZ(i);
    if (sy < kn.y || sy > hip.y + .04 || sx < .005) continue;
    const t = cl((hip.y - sy) / (hip.y - kn.y), 0, .999);
    const cx = hip.x + (kn.x - hip.x) * t, cz = hip.z + (kn.z - hip.z) * t;
    const r = Math.hypot(sx - cx, sz - cz);
    const bi = Math.floor(t * bins);
    if (r < .135 && r > skinMaxR[bi]) skinMaxR[bi] = r;
  }

  // 1. Horizontal Laplacian smoothing to erase high-frequency sawtooth ruffles
  const nx = new Float32Array(ng), nz = new Float32Array(ng), ny = new Float32Array(ng);
  for (let it = 0; it < 10; it++) {
    for (let gi = 0; gi < ng; gi++) {
      const nb = adjArr[gi]; if (!nb.length) { nx[gi] = px[gi]; ny[gi] = py[gi]; nz[gi] = pz[gi]; continue; }
      let sx = 0, sy = 0, sz = 0;
      for (const j of nb) { sx += px[j]; sy += py[j]; sz += pz[j]; }
      const inv = 1 / nb.length;
      const w = py[gi] > waistY - .025 ? .22 : .58;
      nx[gi] = px[gi] + (sx * inv - px[gi]) * w;
      nz[gi] = pz[gi] + (sz * inv - pz[gi]) * w;
      // Gently smooth vertical waviness near the hem
      const wy = py[gi] < hemY + .045 ? .45 : .08;
      ny[gi] = py[gi] + (sy * inv - py[gi]) * wy;
    }
    px.set(nx); py.set(ny); pz.set(nz);
  }

  // 2. Tailor leg sleeves: straight athletic surf-trunk cut, clean flat hem, gentle natural ease
  for (let gi = 0; gi < ng; gi++) {
    let x = px[gi], y = py[gi], z = pz[gi];
    const s = x >= 0 ? 1 : -1;
    // Level the bottom hem cleanly (remove wavy sin(60*x) edge)
    if (y < hemY + .035) {
      const f = cl((hemY + .035 - y) / .045, 0, 1);
      y = y * (1 - f * .65) + Math.max(hemY, y) * (f * .65);
    }
    if (y < crotchY + .03) {
      const legBlend = cl((crotchY + .03 - y) / .08, 0, 1);
      const t = cl((hip.y - y) / (hip.y - kn.y), 0, 1);
      const cx = (hip.x + (kn.x - hip.x) * t) * s;
      const cz = hip.z + (kn.z - hip.z) * t + .004;
      const dx = x - cx, dz = z - cz;
      const r = Math.hypot(dx, dz) || 1e-5;
      const a = Math.atan2(dz, dx * s);
      const bi = Math.min(bins - 1, Math.floor(t * bins));
      // Tailored modern boardshort radius: clean athletic clearance over thigh, slight natural drape
      const ease = .012 + .004 * t;
      const targetR = Math.max(skinMaxR[bi] + ease, .084 + .003 * t) + .0014 * Math.cos(a * 2 + .4);
      const newR = r * (1 - legBlend * .86) + targetR * (legBlend * .86);
      x = cx + (dx / r) * newR;
      z = cz + (dz / r) * newR;
      // Keep inner seams cleanly separated
      if (x * s < .006 * legBlend) x = .006 * s * legBlend + x * (1 - legBlend);
    }
    px[gi] = x; py[gi] = y; pz[gi] = z;
  }

  // 3. Final light smoothing pass for silky continuity
  for (let it = 0; it < 2; it++) {
    for (let gi = 0; gi < ng; gi++) {
      const nb = adjArr[gi]; if (!nb.length) continue;
      let sx = 0, sz = 0;
      for (const j of nb) { sx += px[j]; sz += pz[j]; }
      nx[gi] = px[gi] * .65 + (sx / nb.length) * .35;
      nz[gi] = pz[gi] * .65 + (sz / nb.length) * .35;
    }
    px.set(nx); pz.set(nz);
  }

  for (let gi = 0; gi < ng; gi++) {
    for (const vi of weld.groups[gi]) position.setXYZ(vi, px[gi], py[gi], pz[gi]);
  }
  position.needsUpdate = true;

  // 4. Smooth skinning weights across hip/crotch/thigh so wide stance & sitting deform cleanly
  const nbones = Object.keys(bones).length;
  let wMap = Array.from({ length: ng }, (_, gi) => {
    const vi = weld.groups[gi][0], m = new Map();
    for (let k = 0; k < 4; k++) {
      const w = skinWeight.getComponent(vi, k);
      if (w > 1e-4) { const bi = skinIndex.getComponent(vi, k); m.set(bi, (m.get(bi) || 0) + w); }
    }
    return m;
  });
  for (let it = 0; it < 4; it++) {
    wMap = wMap.map((m, gi) => {
      if (py[gi] > waistY - .015) return m;
      const nb = adjArr[gi]; if (!nb.length) return m;
      const out = new Map();
      const add = (src, f) => { for (const [k, v] of src) out.set(k, (out.get(k) || 0) + v * f); };
      add(m, .55);
      const nf = .45 / nb.length;
      for (const j of nb) add(wMap[j], nf);
      return out;
    });
  }
  for (let gi = 0; gi < ng; gi++) {
    const top = [...wMap[gi].entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, [, v]) => s + v, 0) || 1;
    const bi = [0, 0, 0, 0], bw = [0, 0, 0, 0];
    let acc = 0;
    for (let k = 0; k < top.length; k++) { bi[k] = cl(top[k][0], 0, nbones - 1); bw[k] = Math.floor(top[k][1] / sum * 255); acc += bw[k]; }
    bw[0] += 255 - acc;
    for (const vi of weld.groups[gi]) {
      skinIndex.setXYZW(vi, bi[0], bi[1], bi[2], bi[3]);
      skinWeight.setXYZW(vi, bw[0] / 255, bw[1] / 255, bw[2] / 255, bw[3] / 255);
    }
  }
  skinIndex.needsUpdate = true;
  skinWeight.needsUpdate = true;
  recomputeWeldedNormals(g, weld);
}

export class Body {
  constructor(U, sex = 'male') { this.U=U;this.sex=sex;this.group = new THREE.Group(); this.bias = { value: 0 }; this.near = { value: .17 }; this.el = {}; this.pressure={value:new THREE.Vector2()}; this.grips={L:[0,0],R:[0,0]}; this.spinPhase = 0; this.plain = { value: 1 }; }
  // The woman shares every texture with the man, so she only costs her mesh.
  async load(tex, shared) {
    const male = this.sex === 'male', bytes = n => fetch(`assets/${n}.bin`).then(r => r.arrayBuffer()), info = n => fetch(`assets/${n}.json`).then(r => r.json());
    this.maps = shared || Promise.all([tex('skin.webp', { srgb: 1, an: 4 }), tex('skin_nr.webp', { an: 4 }), tex('shorts.webp', { srgb: 1, an: 4 }), tex('shorts_nr.webp', { an: 4 }), loadFilm()]);
    const [main, js, addOn, addJs, [skin, snr, sh, shnr, film]] = await Promise.all([bytes(male ? 'surfer' : 'surfer_f'), info(male ? 'surfer' : 'surfer_f'), male ? bytes('surfer_m') : null, male ? info('surfer_m') : null, this.maps]);
    this.B = {}; const bones = js.bones.map((b, i) => { const o = new THREE.Bone(); o.name = b.name; this.group.add(o); this.B[b.name] = { o, h: V(...b.head), t: V(...b.tail), i }; return o; });
    const sk = this.skel = new THREE.Skeleton(bones, js.bones.map(b => new THREE.Matrix4().makeTranslation(-b.head[0], -b.head[1], -b.head[2]))); this.eye0 = V(0, js.eye[1], js.eye[2]);
    const look = { uSuit: { value: 0 }, uFem: { value: male ? 0 : 1 }, uDye: { value: new THREE.Color() }, uTrim: { value: new THREE.Color() }, uFade: { value: 0 } }; this.suit = look;
    const mat = (map, nr, o) => { const m = new THREE.MeshStandardMaterial({ map, normalMap: nr, roughness: 1, envMapIntensity: .8, ...o }); m.onBeforeCompile = s => { s.uniforms.uBias = this.bias; s.uniforms.uNear = this.near; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNear;'); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBias;').replace('#include <project_vertex>', '#include <project_vertex>\n{vec4 b=mvPosition;b.xyz*=1.-uBias/max(length(b.xyz),uBias*2.+.001);vec4 q=projectionMatrix*b;gl_Position.z=q.z/q.w*gl_Position.w;}');
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'if(length(vViewPosition)<uNear)discard;vec4 nr=texture2D(normalMap,vNormalMapUv);float roughnessFactor=roughness*nr.b;').replace('#include <normal_fragment_maps>', 'vec3 mapN=vec3((nr.xy*2.-1.)*normalScale,0.);mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy)));normal=normalize(tbn*mapN);');
    };return m; };
    const makeSkin = head => {
    const sm=mat(skin,snr,head?{transparent:true}:{side:THREE.DoubleSide}),base=sm.onBeforeCompile;
    sm.normalScale.setScalar(.28);
    sm.onBeforeCompile = shader => {
      base(shader);
      shader.uniforms.uPressure=this.pressure;
      for(const k of ['uSuit','uFem','uDye','uTrim'])shader.uniforms[k]=look[k];
      shader.uniforms.uFade=head?look.uFade:{value:1};
      shader.uniforms.tFilm={value:film};
      for(const k of ['uSunCol','uShelter','uHor','uZen'])shader.uniforms[k]=this.U[k];
      // Flex at the balls of the feet, then load the toe pads independently.
      // Rest coordinates in metres on the bundled MakeHuman mesh.
      shader.vertexShader=shader.vertexShader.replace('#include <common>', `#include <common>
        uniform vec2 uPressure;uniform float uSuit;
        attribute vec3 twin;attribute vec2 suit;varying vec2 vSuit;
        varying vec3 vRest,vOwn;`).replace('#include <begin_vertex>', `#include <begin_vertex>
        vRest=twin;vOwn=position;vSuit=suit; // twin: the same spot on the male body, where the skin detail is laid out
        float cloth=uSuit<.5?-1.:uSuit<1.5?suit.x:suit.y;
        transformed+=objectNormal*(uSuit<1.5?.0020:.0034)*smoothstep(-.002,.005,cloth);
        if(twin.y<.085 && twin.z>.12){
          float load=twin.x>0.?uPressure.x:uPressure.y;
          float u=abs(twin.x);
          float toe=u<.188?0.:u<.205?1.:u<.220?2.:u<.235?3.:4.;
          float root=.147-.0045*toe;
          float flex=smoothstep(root,root+.041,twin.z)*load;
          transformed.x+=sign(twin.x)*(toe-1.55)*.00165*flex;
          transformed.y+=flex*(.0035-.006*smoothstep(root+.023,root+.042,twin.z));
          transformed.z-=flex*flex*.003;
        }`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D tFilm;
        uniform vec3 uSunCol,uHor,uZen;
        uniform float uShelter,uSuit,uFem,uFade;uniform vec3 uDye,uTrim;varying vec2 vSuit;
        varying vec3 vRest,vOwn;
        float ridge(float a,float w){return exp(-a*a/(w*w));}
        `).replace('#include <color_fragment>', `#include <color_fragment>
        float cut=uSuit<.5?-1.:uSuit<1.5?vSuit.x:vSuit.y,cutW=max(.0004,fwidth(cut)*.7),cloth=smoothstep(-cutW,cutW,cut);
        float contact=1.-smoothstep(.002,.068,vRest.y);
        float digits=smoothstep(.47,.54,abs(vRest.x));
        // A continuous local chart independent of the coarse body UVs.
        vec3 limb=vec3(abs(vRest.x),vRest.yz)-vec3(.3684,1.1911,.0157);
        vec3 along=vec3(.504,-.481,.719),up0=vec3(.749,.663,-.007);
        float t=dot(limb,along),u=dot(limb,cross(up0,along)),b=dot(limb,up0);
        float arm=smoothstep(.21,.31,abs(vRest.x))*smoothstep(.68,.88,vRest.y);
        float dorsal=smoothstep(.0,.018,b)*arm;
        float forearm=arm*(1.-smoothstep(.24,.34,t));
        vec2 uvFilm=vec2(t,u+.43*b);
        vec4 wet=texture2D(tFilm,uvFilm/.14);
        vec4 grain=texture2D(tFilm,(vRest.xy+vRest.z*vec2(.48,-.55))/.14);
        wet=mix(grain,wet,arm*smoothstep(-.036,.039,t));
        float mottling=texture2D(tFilm,uvFilm/.53).b-.55;
        // Subtle extensor tendons near the wrist/knuckles and a faint forearm vein.
        float line=u+.004*sin(t*46.)-.008*sin(t*15.)-.011;
        float vein=ridge(line,.0038)+ridge(line+.005+.12*(t-.18),.0030)*smoothstep(.13,.25,t);
        float cord=0.;
        for(int i=0;i<4;i++){
          float ray=u-(float(i)-1.5)*(.006+max(0.,t-.254)*.115);
          cord+=ridge(ray,.0042);
        }
        float relief=(1.-cloth)*(1.-.75*uFem)*dorsal*(.00038*vein+.00065*cord*smoothstep(.165,.30,t))*(1.-smoothstep(.33,.365,t));
        // Subtle natural anatomical cavity shading on pecs/abs/deltoids
        float torsoF=smoothstep(.02,.09,vRest.z)*(1.-smoothstep(.16,.24,abs(vRest.x)));
        float pecLine=ridge(vRest.y-1.215,.020)*ridge(abs(vRest.x)-.082,.058)*torsoF;
        float abLine=(ridge(abs(vRest.x),.016)+.55*ridge(abs(vRest.x)-.078,.018))*smoothstep(.97,1.04,vRest.y)*(1.-smoothstep(1.17,1.23,vRest.y))*torsoF;
        float muscAO=1.-(1.-.7*uFem)*(.065*pecLine+.045*abLine);
        diffuseColor.rgb*=vec3(.82,.695,.615)*(1.-.34*contact)*muscAO;
        diffuseColor.rgb*=1.+(wet.b-.55)*(.10+.08*forearm)+mottling*.12;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.82,.94,.96),dorsal*vein*.24*(1.-.7*uFem));
        diffuseColor.rgb*=mix(vec3(1.),vec3(1.04,.96,.92),digits*.6+.55*contact);
        diffuseColor.rgb*=1.-.42*(1.-cloth)*exp(min(cut,0.)*260.)*step(.5,uSuit); // shadow line under the edge
        if(cloth>0.){
          float weave=.94+.10*(wet.b-.55),side=atan(abs(vOwn.x),vOwn.z);
          vec3 dyed=uDye*weave;
          if(uSuit<1.5)dyed=mix(dyed,uTrim*weave,smoothstep(.0062+cutW,.0062-cutW,cut));
          else{ // black neoprene with dyed shoulders, sleeves and side panels, joined by flat seams
            float sleeve=vOwn.y-1.235-.35*smoothstep(.06,.19,abs(vOwn.x))+.12*smoothstep(0.,.10,-vOwn.z);
            float arms=max(-sleeve*0.+vOwn.y-1.315+.42*max(0.,abs(vOwn.x)-.10),abs(vOwn.x)-.215)*step(.80,vOwn.y);
            float flank=(.060-abs(vOwn.z-.012+.05*(1.05-vOwn.y)))*step(vOwn.y,1.20);
            flank=min(flank,min(abs(vOwn.x)-.085,min(1.17-vOwn.y,vOwn.y-.42)));
            float panel=max(arms,flank),pw=max(.0005,fwidth(panel));
            vec3 black=vec3(.017,.020,.023);
            dyed=mix(black*(.9+.35*wet.b),uDye*.82*weave,smoothstep(-pw,pw,panel));
            dyed*=1.-.55*exp(-panel*panel/(.0016*.0016))-.35*exp(-pow(cut-.012,2.)/(.0012*.0012));
          }
          diffuseColor.rgb=mix(diffuseColor.rgb,dyed,cloth);
        }
        diffuseColor.a*=uFade;
        `).replace('normal=normalize(tbn*mapN);',`
        normal=normalize(tbn*mapN);
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 ex=cross(dy,normal),ey=cross(normal,dx);
        float det=dot(dx,ex);
        vec2 dh=vec2(dFdx(relief),dFdy(relief));
        vec3 grad=(ex*dh.x+ey*dh.y)*sign(det)/max(1e-9,abs(det));
        vec2 slope=(wet.xy-.5)*(.12+.06*forearm)*(1.-.6*cloth);
        normal=normalize(normal-clamp(grad,vec3(-.28),vec3(.28))+tbn*vec3(slope,0.));
        `).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 view=normalize(vViewPosition);
        vec3 light=directionalLights[0].direction;
        float w=dot(normal,light);
        vec3 wrap=(1.-cloth)*diffuseColor.rgb*directionalLights[0].color*vec3(.16,.058,.030);
        reflectedLight.directDiffuse+=wrap*RECIPROCAL_PI*smoothstep(-.58,.12,w)*(1.-smoothstep(.08,.68,w));
        vec3 r=reflect(-view,normal);
        vec3 worldR=inverseTransformDirection(r,viewMatrix);
        float nv=clamp(dot(normal,view),0.,1.);
        float fres=.021+.979*pow(1.-nv,5.);
        float sky=smoothstep(-.12,.25,worldR.y);
        vec3 env=mix(vec3(.014,.14,.16),mix(uHor,uZen,sky*.66),sky);
        float sun=max(0.,dot(light,r));
        float bead=wet.a*(1.-.7*cloth);
        float sheen=(.48+.75*bead+.35*wet.b)*(.28+.72*uShelter)*(1.-(uSuit<1.5?.72:.45)*cloth);
        reflectedLight.indirectDiffuse*=.70+.20*sky;
        reflectedLight.indirectSpecular*=.45;
        reflectedLight.indirectSpecular+=sheen*(env*fres*1.35+uSunCol*(
           (.035+.36*fres)*pow(sun,18.)+(.16+.7*bead)*pow(sun,160.)));
        `).replace('roughness*nr.b','mix(clamp(roughness*nr.b*.64-.08*wet.a,.14,.48),uSuit<1.5?.58:.44,cloth)');
    };
    sm.customProgramCacheKey=()=> 'salt-skin'; return sm; };
    this.skin = makeSkin(false); this.face = makeSkin(true);
    this.cloth = mat(sh, shnr, { side: THREE.DoubleSide }); this.cloth.normalScale.setScalar(.55); this.cloth.customProgramCacheKey = () => 'cloth';
    const plain = this.cloth.onBeforeCompile; this.cloth.onBeforeCompile = s => { plain(s); s.uniforms.uDye = look.uDye; s.uniforms.uTrim = look.uTrim; s.uniforms.uPlain = this.plain;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uDye,uTrim;uniform float uPlain;').replace('#include <color_fragment>', `#include <color_fragment>
        float lum=dot(diffuseColor.rgb,vec3(.25,.6,.15)),print=smoothstep(.075,.16,lum);
        vec3 dyed=mix(uDye*clamp(.55+lum*7.,.6,1.15),mix(uDye*1.5+.05,uTrim,smoothstep(.20,.42,lum)),print);
        diffuseColor.rgb=mix(dyed,diffuseColor.rgb,uPlain);`); };
    this.hair = mat(film, film, { transparent: true, color: '#ffffff' }); this.hair.normalMap = null; this.hair.map = null; this.hair.roughness = .42; this.hair.customProgramCacheKey = () => 'hair';
    this.hair.onBeforeCompile = s => { s.uniforms.uBias = this.bias; s.uniforms.uNear = this.near; s.uniforms.uFade = look.uFade; s.uniforms.tFilm = { value: film };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vStrand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStrand=uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFade,uNear;uniform sampler2D tFilm;varying vec2 vStrand;').replace('#include <color_fragment>', `#include <color_fragment>
        if(length(vViewPosition)<uNear)discard;
        vec4 fine=texture2D(tFilm,vStrand*vec2(5.,.22)),lock=texture2D(tFilm,vStrand*vec2(1.3,.12)+.37);
        float strand=.5*fine.b+.5*lock.b;
        diffuseColor=vec4(mix(vec3(.018,.010,.006),vec3(.115,.062,.030),smoothstep(.25,.85,strand)),uFade);`).replace('#include <normal_fragment_maps>', 'normal=normalize(normal+.34*(fine.x+lock.x-1.)*normalize(cross(normal,vec3(.2,.9,.3))));'); };
    const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const part = (bin, info, k) => {
      const [o, nv, ni, twin] = info.parts[k], g = new THREE.BufferGeometry(), pad = x => x + (-x & 3); let p = o;
      const at = (n, A, c, norm) => { g.setAttribute(n, new THREE.BufferAttribute(new A(bin, p, nv * c), c, norm)); p = pad(p + nv * c * A.BYTES_PER_ELEMENT); };
      at('position', Float32Array, 3); at('normal', Int8Array, 3, true); at('uv', Uint16Array, 2, true); at('skinIndex', Uint8Array, 4); at('skinWeight', Uint8Array, 4, true);
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, p, ni), 1)); if (twin) { p = pad(p + ni * 2); at('twin', Float32Array, 3); } return g; };
    const mesh = (g, m) => { g.boundingSphere = new THREE.Sphere(V(), 9); const o = new THREE.SkinnedMesh(g, m); o.frustumCulled = false; o.bind(sk, new THREE.Matrix4()); o.castShadow = m !== this.face && m !== this.hair; o.receiveShadow = m !== ghost; this.group.add(o); return o; };
    const B = n => this.B[n].h, marks = { hip: B('upperleg01.L'), neck: B('neck01'), wrist: B('wrist.L'), fore: B('wrist.L').clone().sub(B('lowerarm01.L')).normalize(), ankle: B('foot.L'), bust: js.bust || [.1, 1.26], strap: .088 };
    const outfit = g => { const p = g.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i), marks]; a[i * 2] = male ? -.1 : swim(...q); a[i * 2 + 1] = steamer(...q); } g.setAttribute('suit', new THREE.BufferAttribute(a, 2)); if (!g.attributes.twin) g.setAttribute('twin', new THREE.BufferAttribute(p.array.slice(), 3)); };
    let geom = part(main, js, 'skin'); this.bare = Infinity;
    if (male) {
      // The skin under the boardshorts is a separate piece, drawn only inside a wetsuit.
      const n = geom.attributes.position.count, hips = part(addOn, addJs, 'hips'), all = new THREE.BufferGeometry(); this.bare = geom.index.count;
      for (const [k, a] of Object.entries(geom.attributes)) { const c = hips.attributes[k], v = new a.array.constructor(a.array.length + c.array.length); v.set(a.array); v.set(c.array, a.array.length); all.setAttribute(k, new THREE.BufferAttribute(v, a.itemSize, a.normalized)); }
      all.setIndex([...geom.index.array, ...Array.from(hips.index.array, i => i + n)]); geom = all;
      reshapeBody(geom, this.B, buildWeld(geom.attributes.position));
      this.shortsM = mesh(part(main, js, 'shorts'), this.cloth); reshapeShorts(this.shortsM.geometry, this.B, geom, n);
    } else recomputeWeldedNormals(geom, buildWeld(geom.attributes.position));
    const faceG = part(male ? addOn : main, male ? addJs : js, 'head'), hairG = part(male ? addOn : main, male ? addJs : js, 'hair');
    // On screen the head only shows when you look down at yourself. It always casts a shadow.
    for (const g of [faceG, hairG]) mesh(g, ghost);
    outfit(faceG); this.headM = [mesh(faceG, this.face), mesh(hairG, this.hair)]; this.headM.forEach(m => m.visible = false);
    // The first-person mesh ends at the collar. Flatten the remaining upper
    // neck vertices and keep them bound to the shoulders while the head turns.
    const { position, skinIndex, skinWeight, normal } = geom.attributes; const twins = geom.attributes.twin || position.clone(); geom.setAttribute('twin', twins);
    // Find the actual cut edge, welding UV seams by rest position. Older bakes
    // left a 68-edge hole here. Collapse only the open rim onto one skin anchor.
    const ids = [], seams = new Map(), edges = new Map();
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < 1.35) continue;
      const key = `${Math.round(position.getX(i)*1e4)}/${Math.round(position.getY(i)*1e4)}/${Math.round(position.getZ(i)*1e4)}`;
      if (!seams.has(key)) seams.set(key, i);
      ids[i] = seams.get(key);
    }
    const indices = geom.index.array;
    for (let i = 0; i < indices.length; i += 3) for (let j = 0; j < 3; j++) {
      const a = ids[indices[i + j]], b = ids[indices[i + (j + 1) % 3]];
      if (a === undefined || b === undefined) continue;
      const key = Math.min(a, b) * position.count + Math.max(a, b);
      if (edges.has(key)) edges.delete(key); else edges.set(key, [a, b]);
    }
    const rim = new Set([...edges.values()].flat());
    for (let i = 0; i < position.count; i++) if (rim.has(ids[i])) {
      position.setXYZ(i, 0, 1.472, .022);
      normal.setXYZ(i, 0, 1, 0);
      skinIndex.setXYZW(i, this.B.neck01.i, 0, 0, 0);
      skinWeight.setXYZW(i, 1, 0, 0, 0);
    }
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      if (y > 1.445 && Math.abs(position.getX(i)) < .13) {
        position.setY(i, 1.445 + (y - 1.445) * .22);
        for (let j = 0; j < 4; j++) if (skinIndex.getComponent(i, j) === this.B.head.i)
          skinIndex.setComponent(i, j, this.B.neck01.i);
      }
    }
    position.needsUpdate = true; normal.needsUpdate = true; outfit(geom);
    this.trunksG = this.suitG = geom; this.skinM = mesh(geom, this.skin);
    if (male) { const g = this.suitG = geom.clone(), hy = marks.hip.y; g.boundingSphere = geom.boundingSphere; smoothBody(g, buildWeld(g.attributes.position), p => Math.abs(p.x) > .25 ? 0 : cl((p.y - .62) * 12, 0, 1) * cl((hy + .22 - p.y) * 12, 0, 1), 14); outfit(g); }
    const R = this.R = {}; for (const s of ['L', 'R']) { const b = n => this.B[n + '.' + s], sg = s === 'L' ? 1 : -1, sh = b('upperarm01').h, el = b('lowerarm01').h, wr = b('wrist').h, k1 = b('finger3-1').h, f0 = k1.clone().sub(wr).normalize(), side = b('finger2-1').h.clone().sub(b('finger5-1').h); let bk = side.clone().cross(f0).normalize().multiplyScalar(-sg); if (bk.y < 0) bk.negate();
      R[s] = { sh, el, wr, sg, la: el.distanceTo(sh), lb: wr.distanceTo(el), n: el.clone().sub(sh).cross(wr.clone().sub(el)).normalize(), f0, bk, hq: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(bk.clone().cross(f0.clone().negate()).normalize(), bk, f0.clone().negate())).invert(), hip: b('upperleg01').h, kn: b('lowerleg01').h, an: b('foot').h, ll: b('upperleg01').h.distanceTo(b('lowerleg01').h), lc: b('lowerleg01').h.distanceTo(b('foot').h), toe: V(b('foot').t.x - b('foot').h.x, 0, b('foot').t.z - b('foot').h.z).normalize() }; }
  }
  // wet: a wetsuit for cold water. dye: index into DYES.
  dress(wet, dye) {
    const male = this.sex === 'male', d = DYES[dye]; this.suit.uSuit.value = wet ? 2 : male ? 0 : 1; this.suit.uDye.value.set(d.hex); this.suit.uTrim.value.set(d.trim); this.plain.value = dye ? 0 : 1;
    this.skinM.geometry = wet ? this.suitG : this.trunksG; this.skinM.geometry.setDrawRange(0, wet ? Infinity : this.bare); if (this.shortsM) this.shortsM.visible = !wet;
  }
  showHead(k) { this.suit.uFade.value = k; for (const m of this.headM) { m.visible = k > .01; m.material.transparent = k < .99; } }
  set(n, p, q) { const b = this.B[n].o; b.position.copy(p); b.quaternion.copy(q); }
  snap() { return Object.values(this.B).map(({ o }) => [o, o.position.clone(), o.quaternion.clone()]); }
  blend(from, t, up) { // t = 0 is the earlier pose. Shins lift on the way so the feet clear the rails.
    const k = 1 - t * t * (3 - 2 * t), lift = .24 * Math.sin(Math.PI * k);
    for (const [o, p, q] of from) { o.position.lerp(p, k); o.quaternion.slerp(q, k); if (/^(lowerleg|foot)/.test(o.name)) o.position.addScaledVector(up, lift * (o.name.startsWith('lowerleg01') ? .6 : 1)); }
  }
  leg(s, hip, qp, an, toe, up, pole) {
    const r = this.R[s], d = an.clone().sub(hip); let l = d.length(); const mx = (r.ll + r.lc) * .992; if (l > mx) { hip = an.clone().addScaledVector(d, -mx / l); l = mx; } d.normalize(); const x = (r.ll ** 2 - r.lc ** 2 + l * l) / (2 * l), h = Math.sqrt(Math.max(1e-5, r.ll ** 2 - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), k = hip.clone().addScaledVector(d, x).addScaledVector(p, h), hx = V(1, 0, 0), t = p.clone().cross(d);
    const q1 = aim(r.kn.clone().sub(r.hip), hx, k.clone().sub(hip), t), q2 = aim(r.an.clone().sub(r.kn), hx, an.clone().sub(k), t), u2 = this.B['upperleg02.' + s].h, l2 = this.B['lowerleg02.' + s].h; this.set('upperleg01.' + s, hip, q1.clone().slerp(qp, .16)); this.set('upperleg02.' + s, hip.clone().add(u2.clone().sub(r.hip).applyQuaternion(q1)), q1); this.set('lowerleg01.' + s, k, q2);
    const qf = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(toe).normalize(), up, toe).multiply(new THREE.Matrix4().makeBasis(UP.clone().cross(r.toe), UP, r.toe).transpose())); this.set('lowerleg02.' + s, k.clone().add(l2.clone().sub(r.kn).applyQuaternion(q2)), q2.clone().slerp(qf, .10)); this.set('foot.' + s, an, qf); return k;
  }
  arm(s, pc, qc, hand, pole, dt) {
    const r = this.R[s], c0 = this.B['clavicle.' + s].h, s0 = this.B['shoulder01.' + s].h, cw = pc(c0), rest = pc(r.sh), want = hand.p.clone().sub(cw), dir0 = rest.clone().sub(cw), lift = Q().setFromUnitVectors(dir0.clone().normalize(), want.normalize()), a = 2 * Math.acos(cl(Math.abs(lift.w), 0, 1)), qcl = Q().slerp(lift, a > .01 ? Math.min(.22, .40 / a) : 0).multiply(qc), sh = cw.clone().add(r.sh.clone().sub(c0).applyQuaternion(qcl)); this.set('clavicle.' + s, cw, qcl); this.set('shoulder01.' + s, cw.clone().add(s0.clone().sub(c0).applyQuaternion(qcl)), qcl);
    // Prevent gangly hyper-extension: keep a natural elbow bend on procedural poses and minimal stretch in VR.
    let W = hand.p.clone(); const d = W.clone().sub(sh); let l = d.length(), la = r.la, lb = r.lb;
    const maxRatio = hand.tracked ? 1.035 : .968;
    const maxLen = (la + lb) * maxRatio;
    if (l > maxLen) {
      if (hand.tracked) {
        const stretch = Math.min(l / ((la + lb) * .995), 1.035);
        la *= stretch; lb *= stretch;
        const cap = (la + lb) * .994;
        if (l > cap) { W = sh.clone().addScaledVector(d, cap / l); l = cap; }
      } else {
        W = sh.clone().addScaledVector(d, maxLen / l);
        l = maxLen;
      }
    }
    l = Math.max(l, .14); d.normalize();
    const E = this.el[s] ||= pole.clone(); E.lerp(pole, 1 - Math.exp(-dt * 9)); const p = E.clone().addScaledVector(d, -E.dot(d)); if (p.lengthSq() < .01) p.copy(pole).add(V(0, -.3, .2)).addScaledVector(d, -p.dot(d)); p.normalize();
    const qhRaw = hand.q.clone().multiply(r.hq), x = (la * la - lb * lb + l * l) / (2 * l), h = Math.sqrt(Math.max(1e-5, la * la - x * x)); let el, q1, q2, tw; const ax0 = r.wr.clone().sub(r.el).normalize();
    for (let i = 0; i < 2; i++) { el = sh.clone().addScaledVector(d, x).addScaledVector(p, h); const n = p.clone().cross(d); q1 = aim(r.el.clone().sub(r.sh), r.n, el.clone().sub(sh), n); q2 = aim(r.wr.clone().sub(r.el), r.n, W.clone().sub(el), n); tw = twistOf(q2.clone().invert().multiply(qhRaw), ax0); if (i) break; const ex = tw - cl(tw, -.75, .75); p.applyAxisAngle(d, cl(ex, -1.0, 1.0) * .60); }
    // Keep forearm pronation/supination and wrist bend within realistic human limits so the wrist never pinches.
    tw = cl(tw, -1.22, 1.22);
    const tq = k => q2.clone().multiply(Q().setFromAxisAngle(ax0, tw * k));
    const qFore = tq(1);
    const qh = hand.tracked ? qhRaw : qFore.clone().rotateTowards(qhRaw, .42);
    const u2 = this.B['upperarm02.' + s].h, l2 = this.B['lowerarm02.' + s].h, fk = la / r.la;
    this.set('upperarm01.' + s, sh, q1.clone().slerp(qcl, .14));
    this.set('upperarm02.' + s, sh.clone().addScaledVector(u2.clone().sub(r.sh).applyQuaternion(q1), fk), q1);
    this.set('lowerarm01.' + s, el, tq(.20));
    this.set('lowerarm02.' + s, el.clone().addScaledVector(l2.clone().sub(r.el).applyQuaternion(q2), fk), tq(.62));
    this.set('wrist.' + s, W, qh);
    const grip = this.grips[s];
    for (let i = 0; i < 2; i++) grip[i] += ((hand.grip?.[i] || 0) - grip[i]) * (1 - Math.exp(-22 * dt));
    this.fingers(s, W, qh, { ...hand, grip }); return el;
  }
  fingers(s, W, qh, hand) {
    const r = this.R[s], at = v => W.clone().add(v.clone().sub(r.wr).applyQuaternion(qh)), J = hand.j, g = hand.grip || [0, 0], P = POSES[hand.pose || 'ride'], F = POSES.fist;
    for (let f = 1; f <= 5; f++) { let q = qh.clone(), pos = null, k0 = null; for (let k = 1; k <= 3; k++) { const b = this.B[`finger${f}-${k}.${s}`], d0 = b.t.clone().sub(b.h).normalize(); pos = k === 1 ? at(b.h) : pos.clone().add(b.h.clone().sub(k0).applyQuaternion(q));
        const jn = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'][f - 1], js = f === 1 ? ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'] : ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'], a = J?.[`${jn}-${js[k - 1]}`], c = J?.[`${jn}-${js[k]}`];
        if (a && c && a.p.distanceToSquared(c.p) > .000004) {
          const delta = Q().setFromUnitVectors(d0.clone().applyQuaternion(q), c.p.clone().sub(a.p).normalize());
          const limit = f === 1 ? 1.13 : k === 2 ? 1.83 : 1.41;
          q.premultiply(Q().rotateTowards(delta, limit));
        }
        else {
          const m = f === 1 ? Math.max(g[0], g[1]) * .8 : f === 2 ? g[0] : g[1];
          if (f === 1) {
            // Adduct the thumb naturally inward toward the index/palm instead of splaying sideways.
            const ad = (P.thAd || .34) * (1 - m) + F.thAd * m;
            if (k === 1) q = q.clone().multiply(Q().setFromAxisAngle(r.bk, ad * r.sg));
            const ang = P.th + (F.th - P.th) * m;
            const ax = r.bk.clone().multiplyScalar(-r.sg).lerp(r.f0, .35).normalize();
            q = q.clone().multiply(Q().setFromAxisAngle(ax, ang * (k === 1 ? .35 : k === 2 ? .65 : .75)));
          } else {
            // Natural cascade: pinky curls slightly more than index, fingers softly close together.
            const cascade = 1 + .16 * (f - 2.5);
            const ang = P.c[k - 1] * cascade + (F.c[k - 1] - P.c[k - 1]) * m;
            const ax = d0.clone().cross(r.bk).negate().normalize();
            q = q.clone().multiply(Q().setFromAxisAngle(ax, ang));
            if (k === 1) q.multiply(Q().setFromAxisAngle(r.bk, (f - 3.25) * (P.sp * (1 - m) + F.sp * m) * .15 * r.sg));
          }
        }
        this.set(b.o.name, pos, q); k0 = b.h; } }
  }
  // o: state, X Y Z board axes, O deck centre, eye, look (quaternion), hands, goofy, crouch, stand (eye height when upright), dt, stroke, lean, spin, tailWhip
  pose(o) {
    const S = cl((o.stand || 1.62) / 1.622, .86, 1.12), k = 1 / S; this.group.scale.setScalar(S); const { X, Y, Z } = o, w = v => v.clone().multiplyScalar(k), O = w(o.O), E = w(o.eye), B = this.B, side = o.goofy ? -1 : 1, lf = V(0, 0, -1).applyQuaternion(o.look), up = Y.clone().lerp(UP, .5).normalize();
    const trim = o.trim || 0, lean = o.lean || 0, spin = o.spin || 0, whip = o.tailWhip || 0;
    if (Math.abs(spin) > .05) this.spinPhase += (o.dt || .016) * (2.6 + 2.8 * Math.abs(spin));
    const stance = o.state === 'ride';
    const frontLoad = cl(.54 + trim * .43 + .1 * lean * side, .05, 1);
    const load = new THREE.Vector2(frontLoad, 1 - frontLoad);
    if (o.goofy) load.set(load.y, load.x);
    this.pressure.value.lerp(load.multiplyScalar(stance ? 1 : 0), 1 - Math.exp(-13 * o.dt));
    // Solve the neck behind the eyes. Rotate the offset as you glance over a
    // shoulder, blending back to the torso direction when looking straight down.
    const neckOffset = (rest) => {
      const forward = lf.clone().setY(0);
      const weight = cl((forward.length() - .35) * 1.85, 0, 1);
      const lookBack = cl(-forward.dot(X), 0, 1);
      const behind = forward.normalize().multiplyScalar(-.166);
      return rest.clone().lerp(behind, weight * (.54 + .46 * lookBack));
    };
    let Pp, qp, Pn, qc; const face = (u, f) => { const y = u.clone().normalize(), z = f.clone().addScaledVector(y, -f.dot(y)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); }, nk = B.neck01.h, s0 = B.spine05.h, spL = nk.distanceTo(s0), toeV = Z.clone().multiplyScalar(side);
    const hands = {}; for (const h of ['left', 'right']) if (o.hands?.[h]) { const a = o.hands[h]; hands[h] = { ...a, tracked: true, p: w(a.p) }; if (a.j) { hands[h].j = {}; for (const n in a.j) hands[h].j[n] = { p: w(a.j[n].p) }; } }
    if (o.state === 'prone') {
      const f = X.clone();
      Pn = E.clone().add(neckOffset(f.clone().multiplyScalar(-.13))).addScaledVector(Y, -.17);
      Pp = O.clone().addScaledVector(Y, .115).addScaledVector(X, Pn.clone().sub(O).dot(X) - .47);
      qp = face(X.clone().addScaledVector(Y, .06), Y.clone().negate().addScaledVector(X, .05));
      qc = face(Pn.clone().sub(Pp).addScaledVector(Y, .16), Y.clone().negate().addScaledVector(X, .5).addScaledVector(Z, spin * .22));
    }
    else if (o.state === 'sit') {
      const f = X.clone().addScaledVector(Y, -X.y).setY(0).normalize(), hf = lf.clone().setY(0).normalize();
      const cf = f.clone().multiplyScalar(1.4).add(hf).addScaledVector(Z, spin * .35).normalize();
      Pn = E.clone().add(neckOffset(cf.clone().multiplyScalar(-.10))).addScaledVector(UP, -.205);
      Pp = O.clone().addScaledVector(X, -.17 - Math.abs(spin) * .05).addScaledVector(Y, .135);
      const u = Pn.clone().sub(Pp); if (u.length() > spL * 1.02) Pn = Pp.clone().addScaledVector(u.normalize(), spL * 1.02);
      qp = face(UP.clone().addScaledVector(f, -.12 - Math.abs(spin) * .08), f);
      qc = face(Pn.clone().sub(Pp), cf);
    }
    else if (o.state === 'tumble') { const c = .5 + .5 * Math.sin(o.t * 2.1); Pn = E.clone().addScaledVector(Y, -.205).addScaledVector(X, -.115); Pp = Pn.clone().addScaledVector(Y, -spL * .95).addScaledVector(X, .05 + .17 * c * o.power).addScaledVector(Z, .10 * Math.sin(o.t * 2.9) * o.power); qp = face(Y.clone().addScaledVector(X, -.35 * c * o.power), X); qc = face(Pn.clone().sub(Pp), X); }
    else {
      const c = o.crouch || 0, hm = V(); let n = 0; for (const h in hands) { hm.add(hands[h].p); n++; }
      const lead = X.clone().multiplyScalar(.76 + .22 * trim).add(toeV).addScaledVector(lf, .28).addScaledVector(Z, whip * .35 + lean * .45); // the shoulders open into the turn
      if (n) { hm.divideScalar(n).sub(E).setY(0); if (hm.length() > .12) lead.add(hm.normalize().multiplyScalar(.7)); }
      const cf = lead.setY(lead.y * .4).normalize();
      Pn = E.clone().add(neckOffset(cf.clone().multiplyScalar(-.18).addScaledVector(X, -.08))).addScaledVector(UP, -.219);
      const ft = O.clone().addScaledVector(X, -.105 + .19 * trim).addScaledVector(Z, .082 * lean), dn = ft.clone().sub(Pn), H = dn.length(), back = toeV.clone().multiplyScalar(-1);
      Pp = Pn.clone().addScaledVector(dn.normalize(), Math.min(spL * .99, H - .24)).addScaledVector(back, .034 + .145 * cl((1.36 - H) / .5, 0, 1));
      qp = face(Pn.clone().sub(Pp).addScaledVector(up, .4), toeV.clone().addScaledVector(X, .55));
      qc = face(Pn.clone().sub(Pp).addScaledVector(up, .15), cf.clone().addScaledVector(UP, -.15 * c));
    }
    // spine as a curve from hips to neck
    const l = Pn.distanceTo(Pp), y0 = UP.clone().applyQuaternion(qp).multiplyScalar(l * .95), y1 = UP.clone().applyQuaternion(qc).multiplyScalar(l * .95), pt = t => { const a = t * t, b = a * t; return Pp.clone().multiplyScalar(2 * b - 3 * a + 1).addScaledVector(y0, b - 2 * a + t).addScaledVector(Pn, 3 * a - 2 * b).addScaledVector(y1, b - a); };
    this.set('root', Pp.clone().add(B.root.h.clone().sub(s0).applyQuaternion(qp)), qp); let ps, qs; for (let i = 5; i >= 1; i--) { const b = B['spine0' + i], t = cl((b.h.y - s0.y) / (nk.y - s0.y), 0, 1), z = b.h.z - s0.z - (nk.z - s0.z) * t; qs = qp.clone().slerp(qc, t * t * (3 - 2 * t) * .6 + t * .4); ps = pt(t).add(V(0, 0, z).applyQuaternion(qs)); this.set('spine0' + i, ps, qs); }
    const s1 = B.spine01.h, pc = v => ps.clone().add(v.clone().sub(s1).applyQuaternion(qs));
    // Keep the neck within its anatomical range when the camera looks back.
    // The headset's own direction is never constrained.
    const gaze = o.look.clone().multiply(Q().setFromAxisAngle(UP, Math.PI));
    const hq = qs.clone().rotateTowards(gaze, 1.32); this.set('neck01', pc(nk).lerp(Pn, .5), qs.clone().slerp(hq, .45)); this.set('head', Pn.clone().add(B.head.h.clone().sub(nk).applyQuaternion(qs.clone().slerp(hq, .46))), hq);
    // legs
    const hj = s => Pp.clone().add(B['upperleg01.' + s].h.clone().sub(s0).applyQuaternion(qp));
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? -1 : 1, zs = Z.clone().multiplyScalar(sg);
      if (o.state === 'sit') {
        const spKick = Math.abs(spin) > .08 ? .09 * Math.sin(this.spinPhase * 2.2 + sg * 1.57) : 0;
        const spLat = Math.abs(spin) > .08 ? .04 * Math.cos(this.spinPhase * 2.2 + sg * 1.57) : 0;
        const an = O.clone().addScaledVector(X, .06 + .03 * Math.sin(o.t * 1.3 + sg) + spKick * Math.sign(spin || 1) * sg).addScaledVector(zs, .33 + spLat).addScaledVector(UP, -.44);
        const toe = X.clone().addScaledVector(UP, -.45).addScaledVector(zs, .25).normalize(), tu = UP.clone().addScaledVector(toe, -toe.dot(UP)).normalize();
        this.leg(s, hj(s), qp, an, toe, tu, X.clone().addScaledVector(zs, 1.04).addScaledVector(UP, .42));
      }
      else if (o.state === 'tumble') { const h = hj(s), a = o.t * (3.1 + .5 * sg) + sg * 1.4, k = o.power, d = Y.clone().multiplyScalar(-1).addScaledVector(X, .25 + .75 * k * Math.sin(a)).addScaledVector(zs, .16 + .35 * k * (.5 + .5 * Math.sin(a * .8 + 1))).normalize(), an = h.clone().addScaledVector(d, .72 - .26 * k * (.5 + .5 * Math.cos(a * 1.1))), toe = X.clone().addScaledVector(Y, -.8).normalize(), tu = X.clone().addScaledVector(toe, -toe.dot(X)).addScaledVector(Y, .3).normalize(); tu.addScaledVector(toe, -tu.dot(toe)).normalize(); this.leg(s, h, qp, an, toe, tu, X.clone().addScaledVector(zs, .35)); }
      else if (o.state === 'prone') {
        const h = hj(s), dk = o.duck || 0;
        const backFoot = (s === 'R') !== !!o.goofy;
        const ax = dk > .05 ? (backFoot ? -.58 - .10 * dk : -.76) : -.80;
        const ay = dk > .05 ? (backFoot ? .03 : .08 + .18 * dk) : .05 + .03 * Math.sin(o.t * 2 + sg);
        const an = h.clone().addScaledVector(X, ax).addScaledVector(Y, ay).addScaledVector(zs, .0);
        const toe = X.clone().negate().addScaledVector(Y, -.45).normalize(), tu = Y.clone().negate().addScaledVector(toe, toe.dot(Y)).normalize();
        this.leg(s, h, qp, an, toe, tu, Y.clone().negate());
      }
      else {
        const front = (s === 'L') !== !!o.goofy;
        const x = (front ? .26 : -.50) * (o.length || 1) * k, yaw = front ? .78 : .08;
        const toe = toeV.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(X, Math.sin(yaw));
        const an = O.clone().addScaledVector(X, x).addScaledVector(Y, this.R[s].an.y + (front ? .004 : .010)).addScaledVector(toe, -.05);
        this.leg(s, hj(s), qp, an, toe, Y, toe.clone().addScaledVector(X, front ? .06 : .55 + .12 * trim).addScaledVector(Y, .14));
      }
    }
    // arms
    const cF = V(0, 0, 1).applyQuaternion(qs), cU = V(0, 1, 0).applyQuaternion(qs);
    for (const [h, s, sg] of [['left', 'L', 1], ['right', 'R', -1]]) {
      const out = V(sg, 0, 0).applyQuaternion(qs);
      let H = hands[h];
      if (!H) H = this.idleHand(o, s, sg, pc, cF, cU, out, E);
      H.pose ||= o.state === 'prone' ? 'paddle' : 'ride';
      const pole = o.state === 'prone'
        ? out.clone().multiplyScalar(.95).addScaledVector(Y, .82).addScaledVector(X, -.18)
        : o.state === 'sit'
          ? out.clone().multiplyScalar(.72).addScaledVector(cU, -.78).addScaledVector(cF, -.48)
          : cU.clone().multiplyScalar(-.88).addScaledVector(out, .62).addScaledVector(cF, -.42);
      this.arm(s, pc, qs, H, pole.normalize(), o.dt || .016);
    }
  }
  idleHand(o, s, sg, pc, cF, cU, out, E) { // no controllers: paddle, sit/spin, or natural athletic surf balance
    const { X, Y, Z } = o, sh = pc(this.R[s].sh), hq = (f, b) => { const z = f.clone().negate().normalize(), y = b.clone().addScaledVector(z, -b.dot(z)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); }, zr = Z.clone().multiplyScalar(-sg);
    const spin = o.spin || 0, spMag = Math.abs(spin);
    if (o.state === 'prone') {
      if ((o.duck || 0) > .06) {
        // Duck dive: hands planted forward on the rails pushing the nose deep underwater
        const dk = o.duck;
        const p = sh.clone()
          .addScaledVector(X, .20 + .16 * dk)
          .addScaledVector(zr, .175)
          .addScaledVector(Y, -.13 - .07 * dk);
        const aimD = X.clone().multiplyScalar(.78).addScaledVector(Y, -.42).normalize();
        return { p, q: hq(aimD, Y.clone().addScaledVector(zr, .32)), pose: 'rest', grip: [.22 + .35 * dk, .28 + .42 * dk] };
      }
      if (spMag > .12 && (o.paddle || 0) < .4) {
        // Opposite-hand counter-paddling while prone: right pulls back & left pushes forward (or vice versa)
        const dir = Math.sign(spin) * (-sg); // +1 = pull back, -1 = push forward
        const ph = this.spinPhase + (sg > 0 ? 0 : Math.PI * .35);
        const sweep = Math.sin(ph) * dir;
        const dip = Math.cos(ph);
        const p = sh.clone().addScaledVector(X, .06 - .24 * sweep).addScaledVector(zr, .18 + .06 * Math.abs(dip)).addScaledVector(Y, -.18 + .10 * Math.max(0, -dip));
        const aimD = X.clone().multiplyScalar(.55 - .25 * sweep).addScaledVector(Y, -.65).addScaledVector(zr, .22);
        return { p, q: hq(aimD, zr.clone().multiplyScalar(.5).addScaledVector(Y, .6)), pose: 'spin' };
      }
      // Forward crawl paddle stroke:
      // As theta increases, fwd = -cos(theta) has dfwd/dt = +sin(theta)*dtheta/dt.
      // When air = sin(theta) > 0 (hand high above water), dfwd/dt > 0 -> hand swings FORWARD (+X toward nose)!
      // When air = sin(theta) < 0 (hand deep underwater), dfwd/dt < 0 -> hand pulls BACKWARD (-X toward hips)!
      const theta = o.stroke * Math.PI * 2 + (sg > 0 ? 0 : Math.PI);
      const fwd = -Math.cos(theta), air = Math.sin(theta);
      const recover = air > 0;
      const liftY = recover ? -.11 + .22 * air : -.11 + .23 * air;
      const latZ = .16 + (recover ? .045 * air : .02 * air);
      const p = sh.clone().addScaledVector(X, .06 + .35 * fwd).addScaledVector(zr, latZ).addScaledVector(Y, liftY);
      const handFwd = recover
        ? X.clone().multiplyScalar(.95).addScaledVector(Y, -.24 - .24 * fwd)
        : X.clone().multiplyScalar(.24).addScaledVector(Y, -.96);
      const handBack = recover
        ? Y.clone().multiplyScalar(.86).addScaledVector(zr, .34)
        : X.clone().multiplyScalar(.90).addScaledVector(Y, .24).addScaledVector(zr, .26);
      return { p, q: hq(handFwd, handBack), pose: 'paddle' };
    }
    if (o.state === 'tumble') { const a = o.t * (3.7 + .6 * sg) + sg * 2, k = o.power, d = X.clone().multiplyScalar(.62 + .30 * Math.sin(a * .9)).addScaledVector(Y, -.22 + .50 * k * Math.sin(a)).addScaledVector(out, .45 + .40 * k * Math.cos(a * .7)).normalize(); return { p: sh.clone().addScaledVector(d, .44 - .08 * k * Math.cos(a * 1.3)), q: hq(d.clone().addScaledVector(Y, .25 * Math.sin(a * 1.6)), Y.clone().addScaledVector(out, .5)), pose: 'ride' }; }
    if (o.state === 'sit') {
      if (spMag > .08) {
        // Sitting board spin: opposite hands sweeping water (one pushes forward, the other pulls back)
        const spDir = Math.sign(spin);
        // Right turn (spDir > 0): right hand (sg=-1) pulls back (-X), left hand (sg=+1) pushes forward (+X)
        const handDir = spDir * sg; // +1 = pushes forward, -1 = pulls back
        const ph = this.spinPhase;
        const sw = Math.sin(ph) * handDir;
        const arc = Math.cos(ph);
        const p = sh.clone()
          .addScaledVector(X, .14 + .22 * sw)
          .addScaledVector(zr, .22 + .07 * Math.max(0, arc))
          .addScaledVector(Y, -.34 - .06 * Math.max(0, -arc));
        const fDir = p.clone().sub(sh).setY(-.22).normalize();
        const bkDir = zr.clone().multiplyScalar(.45).addScaledVector(Y, .80).addScaledVector(X, -.12 * handDir);
        return { p, q: hq(fDir, bkDir), pose: 'spin' };
      }
      const breath = Math.sin(1.62 * o.t + sg * .32);
      const p = o.O.clone().divideScalar(this.group.scale.x).addScaledVector(X, .165 + .005 * breath)
        .addScaledVector(zr, .155).addScaledVector(Y, .052 + .003 * breath);
      // Align wrist naturally along forearm to eliminate wrist twist while resting on rails
      const armDir = p.clone().sub(sh).normalize();
      const handDir = armDir.clone().lerp(X.clone().addScaledVector(Y, -.22).normalize(), .45).normalize();
      return { p, q: hq(handDir, Y.clone().addScaledVector(zr, .32)), pose: 'rest' };
    }
    // Natural athletic surfer stance: relaxed bent elbows, lead hand guiding down the line, trailing hand counterbalancing
    const front = (s === 'L') !== !!o.goofy, side = o.goofy ? -1 : 1, load = side * o.lean, whip = o.tailWhip || 0;
    const bob = .015 * Math.sin(2.3 * o.t + sg), tw = Z.clone().multiplyScalar(side);
    const reach = .315 + .038 * (o.trim || 0) + .018 * o.crouch;
    const drop = .155 - .085 * o.crouch;
    const p = sh.clone()
      .addScaledVector(X, front ? reach : -.215 - .04 * Math.abs(whip))
      .addScaledVector(tw, front ? -.245 - .085 * load + .04 * whip : .245 - .08 * load - .05 * whip)
      .addScaledVector(Z, .11 * o.lean)
      .addScaledVector(UP, -drop + (front ? 1 : -1) * (bob + .095 * load) - .07 * Math.abs(o.lean));
    // Orient hand naturally in continuation of the forearm — no alien upward wrist hyper-extension!
    const foreLine = p.clone().sub(sh).normalize();
    const d = foreLine.clone()
      .addScaledVector(X, front ? .42 : -.25)
      .addScaledVector(tw, front ? .08 * load + .04 * Math.sin(o.t * 1.34) : .18)
      .addScaledVector(UP, front ? -.06 + .04 * Math.sin(o.t * 1.67) + .08 * load : -.22 + .06 * load)
      .normalize();
    const backH = UP.clone().addScaledVector(tw, front ? -.24 + .18 * load : .26 + .22 * load).addScaledVector(out, .38);
    if (o.loose) { // ride over: arms drop to the sides, then reach for the rails on the way down
      const low = cl(o.crouch * 1.15 - .15, 0, 1), k = o.loose, hang = sh.clone().addScaledVector(UP, -.47).addScaledVector(out, .085).addScaledVector(cF, .075 + bob);
      const rail = o.O.clone().divideScalar(this.group.scale.x).addScaledVector(X, front ? .24 : -.10).addScaledVector(tw, .17).addScaledVector(Y, .10);
      p.lerp(hang.lerp(rail, low * .8), k); d.lerp(p.clone().sub(sh).normalize().addScaledVector(cF, .18), k).normalize();
      backH.lerp(out.clone().addScaledVector(UP, .9 * low), k);
      return { p, q: hq(d, backH), pose: 'rest', grip: [.10 * k, .14 * k] };
    }
    return {
      p, q: hq(d, backH), pose: 'ride',
      grip: [.04 + .03 * o.crouch, .07 + .04 * o.crouch + .08 * Math.abs(load)]
    };
  }
}
