// The surfer. A skinned human driven by a small full-body solver: head and hands come from the headset,
// feet stay planted on the board, and everything between is worked out anatomically.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), cl = (x, a, b) => Math.min(b, Math.max(a, x));
const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), Q = () => new THREE.Quaternion();
const basis = (m, dir, x) => { const y = dir.clone().normalize(), z = x.clone().cross(y).normalize(), xx = y.clone().cross(z); return m.makeBasis(xx, y, z); }; // y along the limb, x along the hinge
const aim = (d0, x0, d1, x1) => Q().setFromRotationMatrix(basis(m1, d1, x1).multiply(basis(m0, d0, x0).transpose()));
const twistOf = (q, ax) => { const d = q.x * ax.x + q.y * ax.y + q.z * ax.z; let a = 2 * Math.atan2(d, q.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; };
export const SKINS = [[1.06, 1.20, 1.26], [.90, 1.0, 1.04], [.70, .70, .66], [.46, .42, .37], [.27, .215, .18]];
const POSES = { rest:{c:[.025,.065,.075],th:.15,sp:.15}, paddle: { c: [.10, .16, .12], th: .15, sp: -.5 }, ride: { c: [-.105, -.04, .031], th: .22, sp: -.24 }, fist: { c: [1.15, 1.45, .9], th: .75, sp: -.2 } };
async function loadFilm(){
  const data=await (await fetch('assets/film.bin')).arrayBuffer();
  if(data.byteLength!==512*512*4)throw Error('Incomplete skin field');
  const t=new THREE.DataTexture(new Uint8Array(data),512,512);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;
  t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
  return t;
}

// Work in a mirrored rest frame aligned with the radius, before skinning.
// The two muscle bellies taper independently, with a small ulnar styloid.
function shapeArms(g,bones) {
  const {position,normal}=g.attributes;
  const elbow=bones['lowerarm01.L'].h,wrist=bones['wrist.L'].h;
  const dir=wrist.clone().sub(elbow).normalize(),up=V(.749,.663,-.007);
  const across=up.clone().cross(dir).normalize();
  const bell=(x,w)=>Math.exp(-((x/w)**2));
  for(let i=0;i<position.count;i++){
    const v=V().fromBufferAttribute(position,i),sign=Math.sign(v.x);
    if(Math.abs(v.x)<.26||v.y<.78)continue;
    v.x=Math.abs(v.x);
    const r=v.clone().sub(elbow),t=r.dot(dir),a=r.dot(across),b=r.dot(up);
    if(t<-.04||t>.35)continue;
    const n=V().fromBufferAttribute(normal,i);n.x*=sign;
    const sz=.005*bell(t-.075,.064)*(.88+.70*n.dot(across))
      -.0026*bell(t-.204,.047)+.0048*bell(t-.243,.015)*bell(a+.027,.018)
      +.0021*bell(t-.32,.019)*bell(b-.011,.017);
    v.addScaledVector(n,sz);
    position.setXYZ(i,sign*v.x,v.y,v.z);
  }
}
export class Body {
  constructor(U) { this.U=U;this.group = new THREE.Group(); this.bias = { value: 0 }; this.near = { value: .17 }; this.el = {}; this.pressure={value:new THREE.Vector2()}; this.grips={L:[0,0],R:[0,0]}; }
  async load(tex) {
    const [bin, js, skin, snr, sh, shnr, film] = await Promise.all([fetch('assets/surfer.bin').then(r => r.arrayBuffer()), fetch('assets/surfer.json').then(r => r.json()), tex('skin.webp', { srgb: 1, an: 4 }), tex('skin_nr.webp', { an: 4 }), tex('shorts.webp', { srgb: 1, an: 4 }), tex('shorts_nr.webp', { an: 4 }), loadFilm()]);
    this.B = {}; const bones = js.bones.map((b, i) => { const o = new THREE.Bone(); o.name = b.name; this.group.add(o); this.B[b.name] = { o, h: V(...b.head), t: V(...b.tail), i }; return o; });
    const sk = this.skel = new THREE.Skeleton(bones, js.bones.map(b => new THREE.Matrix4().makeTranslation(-b.head[0], -b.head[1], -b.head[2]))); this.eye0 = V(0, js.eye[1], js.eye[2]);
    const mat = (map, nr, o) => { const m = new THREE.MeshStandardMaterial({ map, normalMap: nr, roughness: 1, envMapIntensity: .8, ...o }); m.onBeforeCompile = s => { s.uniforms.uBias = this.bias; s.uniforms.uNear = this.near; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNear;'); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBias;').replace('#include <project_vertex>', '#include <project_vertex>\n{vec4 b=mvPosition;b.xyz*=1.-uBias/max(length(b.xyz),uBias*2.+.001);vec4 q=projectionMatrix*b;gl_Position.z=q.z/q.w*gl_Position.w;}');
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'if(length(vViewPosition)<uNear)discard;vec4 nr=texture2D(normalMap,vNormalMapUv);float roughnessFactor=roughness*nr.b;').replace('#include <normal_fragment_maps>', 'vec3 mapN=vec3((nr.xy*2.-1.)*normalScale,0.);mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy)));normal=normalize(tbn*mapN);');
    };return m; };
    this.skin = mat(skin,snr,{side:THREE.DoubleSide});
    const sm=this.skin,base=sm.onBeforeCompile;
    sm.normalScale.setScalar(.8);
    sm.onBeforeCompile = shader => {
      base(shader);
      shader.uniforms.uPressure=this.pressure;
      shader.uniforms.tFilm={value:film};
      for(const k of ['uSunCol','uShelter','uHor','uZen'])shader.uniforms[k]=this.U[k];
      // Flex at the balls of the feet, then load the toe pads independently.
      // Rest coordinates in metres on the bundled MakeHuman mesh.
      shader.vertexShader=shader.vertexShader.replace('#include <common>', `#include <common>
        uniform vec2 uPressure;
        varying vec3 vRest;`).replace('#include <begin_vertex>', `#include <begin_vertex>
        vRest=position;
        if(position.y<.085 && position.z>.12){
          float load=position.x>0.?uPressure.x:uPressure.y;
          float u=abs(position.x);
          float toe=u<.188?0.:u<.205?1.:u<.220?2.:u<.235?3.:4.;
          float root=.147-.0045*toe;
          float flex=smoothstep(root,root+.041,position.z)*load;
          transformed.x+=sign(position.x)*(toe-1.55)*.00165*flex;
          transformed.y+=flex*(.0035-.006*smoothstep(root+.023,root+.042,position.z));
          transformed.z-=flex*flex*.003;
        }`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D tFilm;
        uniform vec3 uSunCol,uHor,uZen;
        uniform float uShelter;
        varying vec3 vRest;
        float ridge(float a,float w){return exp(-a*a/(w*w));}
        `).replace('#include <color_fragment>', `#include <color_fragment>
        float contact=1.-smoothstep(.002,.068,vRest.y);
        float digits=smoothstep(.46,.53,abs(vRest.x));
        // A continuous local chart independent of the coarse body UVs.
        vec3 limb=vec3(abs(vRest.x),vRest.yz)-vec3(.3684,1.1911,.0157);
        vec3 along=vec3(.504,-.481,.719),up0=vec3(.749,.663,-.007);
        float t=dot(limb,along),u=dot(limb,cross(up0,along)),b=dot(limb,up0);
        float arm=smoothstep(.21,.31,abs(vRest.x))*smoothstep(.68,.88,vRest.y);
        float dorsal=smoothstep(.0,.016,b)*arm;
        float forearm=arm*(1.-smoothstep(.24,.34,t));
        vec2 uvFilm=vec2(t,u+.43*b);
        vec4 wet=texture2D(tFilm,uvFilm/.16);
        vec4 grain=texture2D(tFilm,(vRest.xy+vRest.z*vec2(.48,-.55))/.157);
        wet=mix(grain,wet,arm*smoothstep(-.036,.039,t));
        float mottling=texture2D(tFilm,uvFilm/.53).b-.55;
        // Paired extensor tendons converge near the wrist and splay toward
        // the knuckles. A subtle branching vein crosses them off centre.
        float line=u+.004*sin(t*51.)-.009*sin(t*17.)-.011;
        float vein=ridge(line,.0035)+ridge(line+.005+.13*(t-.18),.0028)*smoothstep(.13,.25,t);
        float cord=0.;
        for(int i=0;i<4;i++){
          float ray=u-(float(i)-1.5)*(.006+max(0.,t-.254)*.129);
          cord+=ridge(ray,.0038);
        }
        float relief=dorsal*(.0007*vein+.0011*cord*smoothstep(.155,.30,t))*(1.-smoothstep(.34,.37,t));
        diffuseColor.rgb*=vec3(.77,.645,.565)*(1.-.39*contact);
        diffuseColor.rgb*=1.+(wet.b-.55)*(.40+.56*forearm)+mottling*.58;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.70,.93,.95),dorsal*vein*.53);
        diffuseColor.rgb*=mix(vec3(1.),vec3(1.08,.93,.87),digits+.63*contact);
        `).replace('normal=normalize(tbn*mapN);',`
        normal=normalize(tbn*mapN);
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 ex=cross(dy,normal),ey=cross(normal,dx);
        float det=dot(dx,ex);
        vec2 dh=vec2(dFdx(relief),dFdy(relief));
        vec3 grad=(ex*dh.x+ey*dh.y)*sign(det)/max(1e-9,abs(det));
        vec2 slope=(wet.xy-.5)*(.72+.18*forearm);
        normal=normalize(normal-clamp(grad,vec3(-.47),vec3(.47))+tbn*vec3(slope,0.));
        `).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 view=normalize(vViewPosition);
        vec3 light=directionalLights[0].direction;
        float w=dot(normal,light);
        vec3 wrap=diffuseColor.rgb*directionalLights[0].color*vec3(.135,.044,.022);
        reflectedLight.directDiffuse+=wrap*RECIPROCAL_PI*smoothstep(-.56,.08,w)*(1.-smoothstep(.05,.64,w));
        vec3 r=reflect(-view,normal);
        vec3 worldR=inverseTransformDirection(r,viewMatrix);
        float nv=clamp(dot(normal,view),0.,1.);
        float fres=.021+.979*pow(1.-nv,5.);
        float sky=smoothstep(-.12,.25,worldR.y);
        vec3 env=mix(vec3(.012,.135,.156),mix(uHor,uZen,sky*.66),sky);
        float sun=max(0.,dot(light,r));
        float bead=wet.a;
        float sheen=(.55+bead+.65*wet.b)*(.25+.75*uShelter);
        reflectedLight.indirectDiffuse*=.64+.20*sky;
        reflectedLight.indirectSpecular*=.47;
        reflectedLight.indirectSpecular+=sheen*(env*fres*1.55+uSunCol*(
           (.04+.42*fres)*pow(sun,15.)+(.21+bead)*pow(sun,178.)));
        `).replace('roughness*nr.b','clamp(roughness*nr.b*.59-.10*wet.a,.11,.43)');
    };
    sm.customProgramCacheKey=()=> 'salt-skin';
    this.cloth = mat(sh, shnr, { side: THREE.DoubleSide }); this.cloth.customProgramCacheKey = () => 'cloth'; const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    for (const k in js.parts) { const [o, nv, ni] = js.parts[k], g = new THREE.BufferGeometry(), pad = x => x + (-x & 3); let p = o; const at = (n, A, c, norm) => { g.setAttribute(n, new THREE.BufferAttribute(new A(bin, p, nv * c), c, norm)); p = pad(p + nv * c * A.BYTES_PER_ELEMENT); }; at('position', Float32Array, 3); at('normal', Int8Array, 3, true); at('uv', Uint16Array, 2, true); at('skinIndex', Uint8Array, 4); at('skinWeight', Uint8Array, 4, true); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, p, ni), 1)); g.boundingSphere = new THREE.Sphere(V(), 9); const m = new THREE.SkinnedMesh(g, k === 'head' ? ghost : k === 'skin' ? this.skin : this.cloth); m.frustumCulled = false; m.bind(sk, new THREE.Matrix4()); m.castShadow = true; m.receiveShadow = k !== 'head'; this.group.add(m); this[k + 'M'] = m; }
    // The first-person mesh ends at the collar. Flatten the remaining upper
    // neck vertices and keep them bound to the shoulders while the head turns.
    const geom=this.skinM.geometry;
    shapeArms(geom,this.B);
    const {position,skinIndex,skinWeight,normal}=geom.attributes;
    // Find the actual cut edge, welding UV seams by rest position. Older bakes
    // left a 68-edge hole here. Collapse only the open rim onto one skin anchor.
    const ids=[],seams=new Map(),edges=new Map();
    for(let i=0;i<position.count;i++){
      if(position.getY(i)<1.35)continue;
      const key=V().fromBufferAttribute(position,i).toArray().join('/');
      if(!seams.has(key))seams.set(key,i);
      ids[i]=seams.get(key);
    }
    const indices=geom.index.array;
    for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
      const a=ids[indices[i+j]],b=ids[indices[i+(j+1)%3]];
      if(a===undefined||b===undefined)continue;
      const key=Math.min(a,b)*position.count+Math.max(a,b);
      if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);
    }
    const rim=new Set([...edges.values()].flat());
    for(let i=0;i<position.count;i++)if(rim.has(ids[i])){
      position.setXYZ(i,0,1.472,.022);
      normal.setXYZ(i,0,1,0);
      skinIndex.setXYZW(i,this.B.neck01.i,0,0,0);
      skinWeight.setXYZW(i,1,0,0,0);
    }
    for(let i=0;i<position.count;i++){
      const y=position.getY(i);
      if(y>1.445&&Math.abs(position.getX(i))<.13){
        position.setY(i,1.445+(y-1.445)*.22);
        for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===this.B.head.i)
          skinIndex.setComponent(i,j,this.B.neck01.i);
      }
    }
    const R = this.R = {}; for (const s of ['L', 'R']) { const b = n => this.B[n + '.' + s], sg = s === 'L' ? 1 : -1, sh = b('upperarm01').h, el = b('lowerarm01').h, wr = b('wrist').h, k1 = b('finger3-1').h, f0 = k1.clone().sub(wr).normalize(), side = b('finger2-1').h.clone().sub(b('finger5-1').h); let bk = side.clone().cross(f0).normalize().multiplyScalar(-sg); if (bk.y < 0) bk.negate();
      R[s] = { sh, el, wr, sg, la: el.distanceTo(sh), lb: wr.distanceTo(el), n: el.clone().sub(sh).cross(wr.clone().sub(el)).normalize(), f0, bk, hq: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(bk.clone().cross(f0.clone().negate()).normalize(), bk, f0.clone().negate())).invert(), hip: b('upperleg01').h, kn: b('lowerleg01').h, an: b('foot').h, ll: b('upperleg01').h.distanceTo(b('lowerleg01').h), lc: b('lowerleg01').h.distanceTo(b('foot').h), toe: V(b('foot').t.x - b('foot').h.x, 0, b('foot').t.z - b('foot').h.z).normalize() }; }
  }
  set(n, p, q) { const b = this.B[n].o; b.position.copy(p); b.quaternion.copy(q); }
  leg(s, hip, qp, an, toe, up, pole) {
    const r = this.R[s], d = an.clone().sub(hip); let l = d.length(); const mx = (r.ll + r.lc) * .998; if (l > mx) { hip = an.clone().addScaledVector(d, -mx / l); l = mx; } d.normalize(); const x = (r.ll ** 2 - r.lc ** 2 + l * l) / (2 * l), h = Math.sqrt(Math.max(1e-5, r.ll ** 2 - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), k = hip.clone().addScaledVector(d, x).addScaledVector(p, h), hx = V(1, 0, 0), t = p.clone().cross(d);
    const q1 = aim(r.kn.clone().sub(r.hip), hx, k.clone().sub(hip), t), q2 = aim(r.an.clone().sub(r.kn), hx, an.clone().sub(k), t), u2 = this.B['upperleg02.' + s].h, l2 = this.B['lowerleg02.' + s].h; this.set('upperleg01.' + s, hip, q1.clone().slerp(qp, .12)); this.set('upperleg02.' + s, hip.clone().add(u2.clone().sub(r.hip).applyQuaternion(q1)), q1); this.set('lowerleg01.' + s, k, q2);
    const qf = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(toe).normalize(), up, toe).multiply(new THREE.Matrix4().makeBasis(UP.clone().cross(r.toe), UP, r.toe).transpose())); this.set('lowerleg02.' + s, k.clone().add(l2.clone().sub(r.kn).applyQuaternion(q2)), q2.clone().slerp(qf, .10)); this.set('foot.' + s, an, qf); return k;
  }
  arm(s, pc, qc, hand, pole, dt) {
    const r = this.R[s], c0 = this.B['clavicle.' + s].h, s0 = this.B['shoulder01.' + s].h, cw = pc(c0), rest = pc(r.sh), want = hand.p.clone().sub(cw), dir0 = rest.clone().sub(cw), lift = Q().setFromUnitVectors(dir0.clone().normalize(), want.normalize()), a = 2 * Math.acos(cl(Math.abs(lift.w), 0, 1)), qcl = Q().slerp(lift, a > .01 ? Math.min(.20, .42 / a) : 0).multiply(qc), sh = cw.clone().add(r.sh.clone().sub(c0).applyQuaternion(qcl)); this.set('clavicle.' + s, cw, qcl); this.set('shoulder01.' + s, cw.clone().add(s0.clone().sub(c0).applyQuaternion(qcl)), qcl);
    let W = hand.p.clone(); const d = W.clone().sub(sh); let l = d.length(), la = r.la, lb = r.lb; const f = l / (la + lb) / .996; if (f > 1) { const g = Math.min(f, 1.16); la *= g; lb *= g; if (f > 1.16) { W = sh.clone().addScaledVector(d, 1.16 / f); l = (la + lb) * .996; } } l = Math.max(l, .12); d.normalize();
    const E = this.el[s] ||= pole.clone(); E.lerp(pole, 1 - Math.exp(-dt * 9)); const p = E.clone().addScaledVector(d, -E.dot(d)); if (p.lengthSq() < .01) p.copy(pole).add(V(0, -.3, .2)).addScaledVector(d, -p.dot(d)); p.normalize();
    const qh = hand.q.clone().multiply(r.hq), x = (la * la - lb * lb + l * l) / (2 * l), h = Math.sqrt(Math.max(1e-5, la * la - x * x)); let el, q1, q2, tw; const ax0 = r.wr.clone().sub(r.el).normalize();
    for (let i = 0; i < 2; i++) { el = sh.clone().addScaledVector(d, x).addScaledVector(p, h); const n = p.clone().cross(d); q1 = aim(r.el.clone().sub(r.sh), r.n, el.clone().sub(sh), n); q2 = aim(r.wr.clone().sub(r.el), r.n, W.clone().sub(el), n); tw = twistOf(q2.clone().invert().multiply(qh), ax0); if (i) break; const ex = tw - cl(tw, -1.0, 1.0); p.applyAxisAngle(d, cl(ex, -1.1, 1.1) * .55); }
    tw = cl(tw, -1.75, 1.75); const tq = k => q2.clone().multiply(Q().setFromAxisAngle(ax0, tw * k)), u2 = this.B['upperarm02.' + s].h, l2 = this.B['lowerarm02.' + s].h, fk = la / r.la;
    this.set('upperarm01.' + s, sh, q1.clone().slerp(qcl, .10)); this.set('upperarm02.' + s, sh.clone().addScaledVector(u2.clone().sub(r.sh).applyQuaternion(q1), fk), q1); this.set('lowerarm01.' + s, el, tq(.22)); this.set('lowerarm02.' + s, el.clone().addScaledVector(l2.clone().sub(r.el).applyQuaternion(q2), fk), tq(.70)); this.set('wrist.' + s, W, qh); const grip=this.grips[s];
    for(let i=0;i<2;i++) grip[i]+=((hand.grip?.[i]||0)-grip[i])*(1-Math.exp(-22*dt));
    this.fingers(s,W,qh,{...hand,grip}); return el;
  }
  fingers(s, W, qh, hand) {
    const r = this.R[s], at = v => W.clone().add(v.clone().sub(r.wr).applyQuaternion(qh)), J = hand.j, g = hand.grip || [0, 0], P = POSES[hand.pose || 'ride'], F = POSES.fist;
    for (let f = 1; f <= 5; f++) { let q = qh.clone(), pos = null, k0 = null; for (let k = 1; k <= 3; k++) { const b = this.B[`finger${f}-${k}.${s}`], d0 = b.t.clone().sub(b.h).normalize(); pos = k === 1 ? at(b.h) : pos.clone().add(b.h.clone().sub(k0).applyQuaternion(q));
        const jn = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'][f - 1], js = f === 1 ? ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'] : ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'], a = J?.[`${jn}-${js[k - 1]}`], c = J?.[`${jn}-${js[k]}`];
        if (a && c && a.p.distanceToSquared(c.p)>.000004) {
          const delta=Q().setFromUnitVectors(d0.clone().applyQuaternion(q),c.p.clone().sub(a.p).normalize());
          const limit=f===1?1.13:k===2?1.83:1.41;
          q.premultiply(Q().rotateTowards(delta,limit));
        }
        else { const m = f === 1 ? Math.max(g[0], g[1]) * .8 : f === 2 ? g[0] : g[1], ang = f === 1 ? P.th + (F.th - P.th) * m : P.c[k - 1] * (1 + .12 * (f - 2)) + (F.c[k - 1] - P.c[k - 1]) * m; const ax = f === 1 ? r.bk.clone().multiplyScalar(-r.sg).lerp(r.f0, .25).normalize() : d0.clone().cross(r.bk).negate().normalize(); q = q.clone().multiply(Q().setFromAxisAngle(ax, f === 1 ? ang * (k === 1 ? .45 : 1) * .7 : ang)); if (k === 1 && f > 1) q.multiply(Q().setFromAxisAngle(r.bk, (f - 3.4) * (P.sp * (1 - m) - .15 * m) * .13 * r.sg)); }
        this.set(b.o.name, pos, q); k0 = b.h; } }
  }
  // o: state, X Y Z board axes, O deck centre, eye, look (quaternion), hands, goofy, crouch, stand (eye height when upright), dt, stroke, lean
  pose(o) {
    const S = cl((o.stand || 1.62) / 1.622, .86, 1.12), k = 1 / S; this.group.scale.setScalar(S); const { X, Y, Z } = o, w = v => v.clone().multiplyScalar(k), O = w(o.O), E = w(o.eye), B = this.B, side = o.goofy ? -1 : 1, lf = V(0, 0, -1).applyQuaternion(o.look), up = Y.clone().lerp(UP, .5).normalize();
    const trim=o.trim||0, lean=o.lean||0;
    const stance=o.state==='ride';
    const frontLoad=cl(.54+trim*.43+.1*lean*side,.05,1);
    const load=new THREE.Vector2(frontLoad,1-frontLoad);
    if(o.goofy)load.set(load.y,load.x);
    this.pressure.value.lerp(load.multiplyScalar(stance?1:0),1-Math.exp(-13*o.dt));
    // Solve the neck behind the eyes. Rotate the offset as you glance over a
    // shoulder, blending back to the torso direction when looking straight down.
    const neckOffset=(rest)=>{
      const forward=lf.clone().setY(0);
      const weight=cl((forward.length()-.35)*1.85,0,1);
      const lookBack=cl(-forward.dot(X),0,1);
      const behind=forward.normalize().multiplyScalar(-.166);
      return rest.clone().lerp(behind,weight*(.54+.46*lookBack));
    };
    let Pp, qp, Pn, qc; const face = (u, f) => { const y = u.clone().normalize(), z = f.clone().addScaledVector(y, -f.dot(y)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); }, nk = B.neck01.h, s0 = B.spine05.h, spL = nk.distanceTo(s0), toeV = Z.clone().multiplyScalar(side), hipC = B['upperleg01.L'].h.clone().setX(0);
    const hands = {}; for (const h of ['left', 'right']) if (o.hands?.[h]) { const a = o.hands[h]; hands[h] = { ...a, p: w(a.p) }; if (a.j) { hands[h].j = {}; for (const n in a.j) hands[h].j[n] = { p: w(a.j[n].p) }; } }
    if (o.state === 'prone') { const f = X.clone(); Pn = E.clone().add(neckOffset(f.clone().multiplyScalar(-.13))).addScaledVector(Y, -.17); Pp = O.clone().addScaledVector(Y, .115).addScaledVector(X, Pn.clone().sub(O).dot(X) - .47); qp = face(X.clone().addScaledVector(Y, .06), Y.clone().negate().addScaledVector(X, .05)); qc = face(Pn.clone().sub(Pp).addScaledVector(Y, .16), Y.clone().negate().addScaledVector(X, .5)); }
    else if (o.state === 'sit') { const f = X.clone().addScaledVector(Y, -X.y).setY(0).normalize(), hf = lf.clone().setY(0).normalize(), cf = f.clone().multiplyScalar(1.4).add(hf).normalize(); Pn = E.clone().add(neckOffset(cf.clone().multiplyScalar(-.10))).addScaledVector(UP, -.205); Pp = O.clone().addScaledVector(X, -.17).addScaledVector(Y, .135); const u = Pn.clone().sub(Pp); if (u.length() > spL * 1.02) Pn = Pp.clone().addScaledVector(u.normalize(), spL * 1.02); qp = face(UP.clone().addScaledVector(f, -.12), f); qc = face(Pn.clone().sub(Pp), cf); }
    else if (o.state === 'tumble') { const c = .5 + .5 * Math.sin(o.t * 2.1); Pn = E.clone().addScaledVector(Y, -.205).addScaledVector(X, -.115); Pp = Pn.clone().addScaledVector(Y, -spL * .95).addScaledVector(X, .05 + .17 * c * o.power).addScaledVector(Z, .10 * Math.sin(o.t * 2.9) * o.power); qp = face(Y.clone().addScaledVector(X, -.35 * c * o.power), X); qc = face(Pn.clone().sub(Pp), X); }
    else { const c = o.crouch || 0, hm = V(); let n = 0; for (const h in hands) { hm.add(hands[h].p); n++; } const lead = X.clone().multiplyScalar(.76+.22*trim).add(toeV).addScaledVector(lf,.28); if (n) { hm.divideScalar(n).sub(E).setY(0); if (hm.length() > .12) lead.add(hm.normalize().multiplyScalar(.7)); } const cf = lead.setY(lead.y * .4).normalize(); Pn = E.clone().add(neckOffset(cf.clone().multiplyScalar(-.18).addScaledVector(X,-.08))).addScaledVector(UP, -.219);
      const ft = O.clone().addScaledVector(X, -.105+.19*trim).addScaledVector(Z,.082*lean), dn = ft.clone().sub(Pn), H = dn.length(), back = toeV.clone().multiplyScalar(-1); Pp = Pn.clone().addScaledVector(dn.normalize(), Math.min(spL * .99, H - .24)).addScaledVector(back, .034 + .145 * cl((1.36 - H) / .5, 0, 1)); qp = face(Pn.clone().sub(Pp).addScaledVector(up, .4), toeV.clone().addScaledVector(X, .55)); qc = face(Pn.clone().sub(Pp).addScaledVector(up, .15), cf.clone().addScaledVector(UP, -.15 * c)); }
    // spine as a curve from hips to neck
    const l = Pn.distanceTo(Pp), y0 = UP.clone().applyQuaternion(qp).multiplyScalar(l * .95), y1 = UP.clone().applyQuaternion(qc).multiplyScalar(l * .95), pt = t => { const a = t * t, b = a * t; return Pp.clone().multiplyScalar(2 * b - 3 * a + 1).addScaledVector(y0, b - 2 * a + t).addScaledVector(Pn, 3 * a - 2 * b).addScaledVector(y1, b - a); };
    this.set('root', Pp.clone().add(B.root.h.clone().sub(s0).applyQuaternion(qp)), qp); let ps, qs; for (let i = 5; i >= 1; i--) { const b = B['spine0' + i], t = cl((b.h.y - s0.y) / (nk.y - s0.y), 0, 1), z = b.h.z - s0.z - (nk.z - s0.z) * t; qs = qp.clone().slerp(qc, t * t * (3 - 2 * t) * .6 + t * .4); ps = pt(t).add(V(0, 0, z).applyQuaternion(qs)); this.set('spine0' + i, ps, qs); }
    const s1 = B.spine01.h, pc = v => ps.clone().add(v.clone().sub(s1).applyQuaternion(qs)); // Keep the neck within its anatomical range when the camera looks back.
    // The headset's own direction is never constrained.
    const gaze=o.look.clone().multiply(Q().setFromAxisAngle(UP, Math.PI));
    const hq=qs.clone().rotateTowards(gaze,1.32); this.set('neck01', pc(nk).lerp(Pn, .5), qs.clone().slerp(hq, .45)); this.set('head',Pn.clone().add(B.head.h.clone().sub(nk).applyQuaternion(qs.clone().slerp(hq,.46))),hq);
    // legs
    const hj = s => Pp.clone().add(B['upperleg01.' + s].h.clone().sub(s0).applyQuaternion(qp));
    for (const s of ['L', 'R']) { const sg = s === 'L' ? -1 : 1, zs = Z.clone().multiplyScalar(sg); if (o.state === 'sit') { const an = O.clone().addScaledVector(X, .06 + .03 * Math.sin(o.t * 1.3 + sg)).addScaledVector(zs, .34).addScaledVector(UP, -.44), toe = X.clone().addScaledVector(UP, -.45).addScaledVector(zs, .25).normalize(), tu = UP.clone().addScaledVector(toe, -toe.dot(UP)).normalize(); this.leg(s, hj(s), qp, an, toe, tu, X.clone().addScaledVector(zs, 1.04).addScaledVector(UP, .42)); }
      else if (o.state === 'tumble') { const h = hj(s), a = o.t * (3.1 + .5 * sg) + sg * 1.4, k = o.power, d = Y.clone().multiplyScalar(-1).addScaledVector(X, .25 + .75 * k * Math.sin(a)).addScaledVector(zs, .16 + .35 * k * (.5 + .5 * Math.sin(a * .8 + 1))).normalize(), an = h.clone().addScaledVector(d, .72 - .26 * k * (.5 + .5 * Math.cos(a * 1.1))), toe = X.clone().addScaledVector(Y, -.8).normalize(), tu = X.clone().addScaledVector(toe, -toe.dot(X)).addScaledVector(Y, .3).addScaledVector(toe, 0).normalize(); tu.addScaledVector(toe, -tu.dot(toe)).normalize(); this.leg(s, h, qp, an, toe, tu, X.clone().addScaledVector(zs, .35)); }
      else if (o.state === 'prone') { const h = hj(s), an = h.clone().addScaledVector(X, -.80).addScaledVector(Y, .05 + .03 * Math.sin(o.t * 2 + sg)).addScaledVector(zs, .0); const toe = X.clone().negate().addScaledVector(Y, -.45).normalize(), tu = Y.clone().negate().addScaledVector(toe, toe.dot(Y)).normalize(); this.leg(s, h, qp, an, toe, tu, Y.clone().negate()); }
      else { const front = (s === 'L') !== !!o.goofy, x = (front ? .31 : -.53)*(o.length||1)*k, yaw = front ? .84 : .05, toe = toeV.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(X, Math.sin(yaw)), an = O.clone().addScaledVector(X, x).addScaledVector(Y, this.R[s].an.y + (front?.004:.012)).addScaledVector(toe, -.06); this.leg(s, hj(s), qp, an, toe, Y, toe.clone().addScaledVector(X, front ? -.06 : .68+.13*trim).addScaledVector(Y, .12)); } }
    // arms
    const cF = V(0, 0, 1).applyQuaternion(qs), cU = V(0, 1, 0).applyQuaternion(qs); for (const [h, s, sg] of [['left', 'L', 1], ['right', 'R', -1]]) { const out = V(sg, 0, 0).applyQuaternion(qs); let H = hands[h]; if (!H) H = this.idleHand(o, s, sg, pc, cF, cU, out, E); H.pose ||= o.state === 'prone' ? 'paddle' : 'ride'; const pole = o.state === 'prone' ? out.clone().multiplyScalar(1).addScaledVector(Y, .75).addScaledVector(X, -.35) : cU.clone().multiplyScalar(-.85).addScaledVector(out, .55).addScaledVector(cF, -.45); this.arm(s, pc, qs, H, pole.normalize(), o.dt || .016); }
  }
  idleHand(o, s, sg, pc, cF, cU, out, E) { // no controllers: paddle, sit or balance
    const { X, Y, Z } = o, sh = pc(this.R[s].sh), hq = (f, b) => { const z = f.clone().negate().normalize(), y = b.clone().addScaledVector(z, -b.dot(z)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); }, zr = Z.clone().multiplyScalar(-sg);
    if (o.state === 'prone') { const a = o.stroke * 6.283 + (sg > 0 ? 0 : Math.PI), c = Math.cos(a), si = Math.sin(a); const p = sh.clone().addScaledVector(X, .06 + .40 * c).addScaledVector(zr, .13 + .05 * si).addScaledVector(Y, -.20 + (si > 0 ? .26 * si : .22 * si)); return { p, q: hq(X.clone().multiplyScalar(si > 0 ? 1 : .55).addScaledVector(Y, si > 0 ? -.35 : -1), zr.clone().multiplyScalar(.3).addScaledVector(Y, .6).addScaledVector(X, si > 0 ? 0 : .9)), pose: 'paddle' }; }
    if (o.state === 'tumble') { const a = o.t * (3.7 + .6 * sg) + sg * 2, k = o.power, d = X.clone().multiplyScalar(.62 + .30 * Math.sin(a * .9)).addScaledVector(Y, -.22 + .50 * k * Math.sin(a)).addScaledVector(out, .45 + .40 * k * Math.cos(a * .7)).normalize(); return { p: sh.clone().addScaledVector(d, .50 - .10 * k * Math.cos(a * 1.3)), q: hq(d.clone().addScaledVector(Y, .25 * Math.sin(a * 1.6)), Y.clone().addScaledVector(out, .5)), pose: 'ride' }; }
    if(o.state==='sit') {
      const breath=Math.sin(1.62*o.t+sg*.32);
      const p=o.O.clone().divideScalar(this.group.scale.x).addScaledVector(X,.189+.006*breath)
        .addScaledVector(zr,.128).addScaledVector(Y,.048+.003*breath);
      return {p,q:hq(X.clone().addScaledVector(zr,-.20).addScaledVector(Y,-.045),Y),pose:'rest'};
    }
    const front=(s==='L')!==!!o.goofy, side=o.goofy?-1:1, load=side*o.lean;
    const bob=.018*Math.sin(2.3*o.t+sg), tw=Z.clone().multiplyScalar(side);
    const reach=.393+.046*(o.trim||0)+.024*o.crouch;
    const drop=.076-.119*o.crouch;
    const p=sh.clone().addScaledVector(X,front?reach:-.29)
      .addScaledVector(tw,front?-.367-.137*load:.32-.12*load)
      .addScaledVector(UP,-drop+(front?1:-1)*(bob+.135*load));
    const d=X.clone().multiplyScalar(front?1:-.71).addScaledVector(tw,front?.025+.13*load+.065*Math.sin(o.t*1.34):.54)
      .addScaledVector(UP,(front?.74+.06*Math.sin(o.t*1.67):-.14)+.14*load);
    return {p,q:hq(d,UP.clone().addScaledVector(tw,front?.38+.21*load:.16+.36*load)),
      grip:[.017+.02*o.crouch,.034+.02*o.crouch+.061*Math.abs(load)]};
  }
}
