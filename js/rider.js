// Surfboard and body. The wake is drawn by the foam solver (foam.js).
import * as THREE from 'three';
import { Body, SKINS } from './body.js';
export { SKINS };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HW = s => Math.max(.002, s > 0 ? Math.pow(1 - Math.pow(s, 2.35), .78) : Math.pow(1 - Math.pow(-s, 3.4) * .93, .62) * (1 - .04 * s));
export const rocker = s => s > 0 ? .135 * Math.pow(s, 2.7) : .05 * Math.pow(-s, 2.4);
function boardGeo(L, W, T) { // foiled deck and concave bottom meeting at a soft rail
  const ns = 112, nr = 24, p = [], u = [], ix = []; const foil = s => T * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 2.7)), .62) + .005;
  for (const top of [1, 0]) for (let i = 0; i <= ns; i++) { const s = -Math.cos(i / ns * Math.PI) * .5 + (i / ns - .5) * 1; const w = W * .5 * HW(s), th = foil(s), rk = rocker(s);
    for (let j = 0; j <= nr; j++) { const a = (j / nr - .5) * Math.PI, c = Math.sin(a), e = Math.abs(c), rl = Math.pow(Math.max(0, 1 - Math.pow(e, 5.5)), .5), z = w * c; // rail apex sits a little below the middle
      const y = top ? th * (.40 + .60 * rl * (1 - .20 * e * e)) - th * .0 : th * .40 - th * .40 * rl + .004 * (1 - e * e) * (s < .5 ? 1 : 0); p.push(s * L / 2, rk + y - .004, z); u.push((top ? .25 : .75) + c * HW(s) * .25 * .995, .5 + s * .5); } }
  const row = nr + 1, off = (ns + 1) * row; for (let i = 0; i < ns; i++) for (let j = 0; j < nr; j++) { const a = i * row + j, b = a + row; ix.push(a, a + 1, b, b, a + 1, b + 1); const c = a + off, d = b + off; ix.push(c, d, c + 1, c + 1, d, d + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal, P = g.attributes.position; for (let i = 0; i <= ns; i++) for (const j of [0, nr]) { const a = i * row + j, b = a + off, m = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, m.x, m.y, m.z); n.setXYZ(b, m.x, m.y, m.z); } void P; return g; // weld the rail
}
export class Rider {
  constructor(U) { this.board = new THREE.Group(); this.group = new THREE.Group(); this.bodies = {}; this.U = U; this.bias = { value: .005 }; this.contacts={value:[new THREE.Vector4(),new THREE.Vector4()]}; }
  async load(tex, sex) {
    this.tex = tex;
    const [map, nr] = await Promise.all([tex('board.webp', { srgb: 1, clamp: 1, an: 8 }), tex('board_nr.webp', { clamp: 1, an: 8 }), this.fetch(sex)]);
    const m = this.bmat = new THREE.MeshPhysicalMaterial({ map, normalMap: nr, roughness: 1, clearcoat: .81, clearcoatRoughness: .06, envMapIntensity: .95 }); m.onBeforeCompile = s => { s.uniforms.uBias = this.bias; // drawn a touch nearer than it is, so ripples cannot slice through the deck
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBias;').replace('#include <project_vertex>', '#include <project_vertex>\n{vec4 b=mvPosition;b.xyz*=1.-uBias/max(length(b.xyz),uBias*2.+.001);vec4 q=projectionMatrix*b;gl_Position.z=q.z/q.w*gl_Position.w;}');
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'vec4 nr=texture2D(normalMap,vNormalMapUv);float roughnessFactor=roughness*nr.b;').replace('#include <normal_fragment_maps>', 'vec3 mapN=vec3((nr.xy*2.-1.)*normalScale,0.);mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy)));normal=normalize(tbn*mapN);').replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal=normalize(mix(nonPerturbedNormal,normal,.6));material_cc=1.-smoothstep(.35,.6,nr.b);').replace('void main() {', 'float material_cc=1.;\nvoid main() {').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=material_cc;');
      s.uniforms.uContacts=this.contacts;
      s.uniforms.uShelter=this.U.uShelter;
      s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
        uniform vec4 uContacts[2];
        uniform float uShelter;`).replace('#include <color_fragment>', `#include <color_fragment>
        if(vMapUv.x<.5){
          vec2 deck=(vMapUv.yx-vec2(.5,.25))*vec2(1.98,.98);
          // Amber resin pinlines and a pair of diagonal competition bands on the nose.
          float d=abs(deck.x-.694-deck.y*.58);
          float aa=max(.0006,fwidth(d)*.6);
          float stripe=1.-smoothstep(.022-aa,.022+aa,d);
          float line=1.-smoothstep(.003-aa,.003+aa,abs(d-.037));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.97,.24,.047),stripe);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.88,.58),line);
          for(int i=0;i<2;i++){
            vec4 c=uContacts[i];
            vec2 ax=vec2(sin(c.z),cos(c.z));
            vec2 gap=deck-c.xy;
            gap-=ax*clamp(dot(gap,ax),-.062,.085);
            diffuseColor.rgb*=1.-.57*exp(-dot(gap,gap)*158.)*c.w;
          }
          diffuseColor.rgb*=mix(vec3(.49,1.04,1.08),vec3(1.),uShelter);
        }`);
    };
    this.bmesh = new THREE.Mesh(boardGeo(1.98, .49, .066), m); this.bmesh.castShadow = this.bmesh.receiveShadow = true; this.board.add(this.bmesh);
    // Three raised pieces of EVA follow the deck crown. The tail kick keeps the back foot planted.
    const pad=new THREE.PlaneGeometry(1,1,14,32), pos=pad.attributes.position;
    const pads=[];
    for(const z0 of [-.10,0,.10]){
      const g=pad.clone(),p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        const t=pos.getY(i)+.5, x=-.798+.303*t;
        const z=z0*(.80+.2*t)+pos.getX(i)*.088*(.77+.21*t);
        const e=Math.abs(z)/(.245*HW(x/.99));
        const foil=.066*(1-Math.abs(x/.99)**2.7)**.62+.005;
        const y=rocker(x/.99)+foil*(.4+.6*Math.sqrt(1-e**5.5)*(1-.20*e*e));
        const grip=.0017*Math.cos(390*x)*Math.cos(325*z);
        p.setXYZ(i,x,y+.022*Math.max(0,1-6*t)**2+grip,z);
      }
      g.computeVertexNormals();
      const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:z0?'#1c2d32':'#253f43',roughness:.75}));
      m.receiveShadow=m.castShadow=true; pads.push(m);this.board.add(m);
    }
    const plug=new THREE.Mesh(new THREE.TorusGeometry(.014,.003,6,24),new THREE.MeshStandardMaterial({color:'#c6d5cd',metalness:.68,roughness:.3}));
    plug.position.set(-.88,.068,0);plug.rotation.x=Math.PI/2;
    this.board.add(plug);
    // thruster fins, foiled, in smoked resin
    const fs = new THREE.Shape(); fs.moveTo(.0, 0); fs.bezierCurveTo(-.015, -.05, -.055, -.10, -.108, -.118); fs.bezierCurveTo(-.112, -.112, -.098, -.06, -.112, 0); const fg = new THREE.ExtrudeGeometry(fs, { depth: .003, bevelEnabled: true, bevelThickness: .003, bevelSize: .004, bevelSegments: 2, curveSegments: 10 }), fm = this.finM = new THREE.MeshPhysicalMaterial({ color: '#0d3f46', roughness: .18, clearcoat: 1, envMapIntensity: 1 }); for (const [x, z, t] of [[-.62, -.155, .10], [-.62, .155, -.10], [-.80, -.002, 0]]) { const f = new THREE.Mesh(fg, fm); f.position.set(x, rocker(x / .99) + .004, z); f.rotation.x = t * 1.2; f.rotation.y = t * .4; this.board.add(f); }
    // leash: cuff on the back ankle, cord to the plug
    this.cord = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#16282c', roughness: .35 })); this.cord.frustumCulled = false; this.cuff = new THREE.Mesh(new THREE.CylinderGeometry(.047, .043, .05, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#14181a', roughness: .85, side: THREE.DoubleSide })); this.cuff.castShadow = true; const ng = 26, nk = 6; this.cordN = [ng, nk]; const ix = []; for (let i = 0; i < ng; i++) for (let j = 0; j < nk; j++) { const a = i * nk + j, b = i * nk + (j + 1) % nk; ix.push(a, b, a + nk, a + nk, b, b + nk); } this.cord.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((ng + 1) * nk * 3), 3).setUsage(THREE.DynamicDrawUsage)); this.cord.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((ng + 1) * nk * 3), 3).setUsage(THREE.DynamicDrawUsage)); this.cord.geometry.setIndex(ix);
  }
  look(b, hold) { this.len = hold; this.board.scale.set(hold, 1, 1 + (hold - 1) * .25); }
  // Each body is fetched the first time it is picked, and both share one set of textures.
  fetch(sex) {
    return this.bodies[sex] ||= (async () => {
      const b = new Body(this.U, sex), done = b.load(this.tex, this.maps); this.maps ||= b.maps;
      try { await done; } catch (e) { delete this.bodies[sex]; throw e; }
      return b;
    })();
  }
  // wet: a wetsuit for cold water. dye: index into DYES. The last call wins, and nobody is shown before they are dressed.
  async wear(sex, skin, dye, wet) {
    const pick = this.pick = {}, b = await this.fetch(sex); if (pick !== this.pick) return;
    b.dress(wet, dye); b.skin.color.setRGB(...SKINS[skin]); b.face.color.copy(b.skin.color);
    if (this.body !== b) { this.group.clear(); this.group.add(b.group); this.body = b; }
  }
  pose(o) { // o.O etc. are relative to the group origin
    if (o.settle < 1) { // from a squat to sitting astride: solve both and move between them
      this.body.pose({ ...o, state: 'ride', crouch: 1, loose: 1, dt: 1e-4 }); const from = this.body.snap(); this.body.pose(o); this.body.blend(from, o.settle, o.Y);
    } else this.body.pose(o);
    const feet=o.state==='ride', swap=o.goofy?-1:1;
    for(const [i,sg] of [[0,-1],[1,1]]){
      const front=i===0;
      this.contacts.value[i].set(...(feet?
        [front?.26:-.50,0,front?.78*swap:.08*swap,1]:
        [.22,sg*.135,Math.PI*.5,o.state==='sit'?.8:0]));
    }
    const s = o.goofy ? 'L' : 'R', B = this.body.B, S = this.body.group.scale.x, k = B['lowerleg02.' + s].o, f = B['foot.' + s].o; const a = f.position.clone().multiplyScalar(S), d = k.position.clone().multiplyScalar(S).sub(a).normalize(); this.cuff.position.copy(a).addScaledVector(d, .055 * S); this.cuff.quaternion.setFromUnitVectors(V(0, 1, 0), d); this.cuff.scale.setScalar(S * .98);
    const p0 = this.cuff.position.clone().addScaledVector(o.X, -.045), p3 = o.O.clone().addScaledVector(o.X, -.88 * this.len).addScaledVector(o.Y, .068-o.O.dot(o.Y)), [ng, nk] = this.cordN, P = this.cord.geometry.attributes.position, N = this.cord.geometry.attributes.normal; const p1 = p0.clone().addScaledVector(o.X, -.22).addScaledVector(o.Z, swap*.20).addScaledVector(o.Y, -.08), p2 = p3.clone().addScaledVector(o.Z, swap*.26).addScaledVector(o.Y, -.01).addScaledVector(o.X, .10); const cv = new THREE.CubicBezierCurve3(p0, p1, p2, p3); for (let i = 0; i <= ng; i++) { const c = cv.getPoint(i / ng), t = cv.getTangent(i / ng), a = t.clone().cross(V(0, 1, .01)).normalize(), b = a.clone().cross(t); for (let j = 0; j < nk; j++) { const q = j / nk * 6.2832, n = a.clone().multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q)); P.setXYZ(i * nk + j, c.x + n.x * .0042, c.y + n.y * .0042, c.z + n.z * .0042); N.setXYZ(i * nk + j, n.x, n.y, n.z); } } P.needsUpdate = N.needsUpdate = true;
  }
}
