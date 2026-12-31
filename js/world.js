// Sky, mountains, shoreline, boats and the reef you see when you are held under.
import { coast } from './coast.js';
import { headland } from './headland.js';
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { COMMON, SKY, BATHY } from './glsl.js';
const END = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const arc = (R, a0, a1, y0, y1, n) => { const p = [], u = [], ix = []; for (let i = 0; i <= n; i++) { const t = i / n, a = (a0 + (a1 - a0) * t) * Math.PI / 180; p.push(Math.cos(a) * R, y0, Math.sin(a) * R, Math.cos(a) * R, y1, Math.sin(a) * R); u.push(t, 0, t, 1); if (i < n) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; };
const LAGOON=new Set(['tahiti','oahu']);
export class World {
  constructor(U) {
    this.group = new THREE.Group(); const add = (g, m, o = 0) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = o; this.group.add(x); return x; };
    this.sky = add(new THREE.SphereGeometry(5200, 48, 40), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);gl_Position=p.xyww;}`, fragmentShader: `${COMMON}${SKY} uniform float uUnder,uMurk; uniform vec3 uTint; uniform vec4 uSilt; varying vec3 vD; void main(){vec3 d=normalize(vD);vec3 c=skyLod(d,0.); if(d.y<0.)c=uHor*.93; float s=dot(d,uSunDir); float disk=ss(.99993,.99998,s);
  c+=uSunCol*uWeather.w*(disk*16.+pow(sat(s),1100.)*1.55+pow(sat(s),48.)*.125);
  c=mix(c,uHor,.25*ss(.05,0.,d.y)); if(uUnder>.5){vec3 amb=mix(uHor,uZen,.55);c=mix(mix(vec3(.008,.11,.145)*uTint,uSilt.rgb,uSilt.w)*(uSunCol*.35+amb),vec3(.30,.52,.55)*(uSunCol*.20+amb*.32)*.55,ss(.02,.3,uMurk));} gl_FragColor=vec4(c,1.);${END}` }), 3);
    const pano = (uni) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, ...uni }, vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`, fragmentShader: `uniform sampler2D tP;uniform vec3 uHor,uLand;uniform vec4 uWeather;uniform float uHaze,uUnder;varying vec2 vUv;void main(){vec4 t=texture2D(tP,vUv);float a=t.a*smoothstep(0.,.03,vUv.x)*(1.-smoothstep(.97,1.,vUv.x));if(a<.01||uUnder>.5)discard;gl_FragColor=vec4(mix(t.rgb*1.60*uLand,mix(uHor,vec3(.4,.37,.57),.76*uWeather.z)*.79,uHaze+.08*(1.-uWeather.w)+.10*uWeather.z+.07*(1.-vUv.y)),a);${END}` });
    this.mtn = { tP: { value: null }, uHaze: { value: .0 } }; this.sho = { tP: { value: null }, uHaze: { value: .10 } };
    this.mtnMesh = add(arc(3500, -105, 105, 0, 1, 72), pano(this.mtn), 4); this.shoreMesh = add(arc(600, -105, 105, -1.2, 33.2, 72), pano(this.sho), 5);
    // under water only
    this.reef = add(new THREE.PlaneGeometry(90, 90, 150, 150).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...U, uC: { value: new THREE.Vector3() } }, vertexShader: `${COMMON}${BATHY} uniform vec3 uC;uniform sampler2D tReef;varying vec3 vP;void main(){vec3 p=position+uC;float h=textureLod(tReef,p.xz/13.,3.5).a;p.y=-bathy(p.xz)+h*.85;vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, fragmentShader: `${COMMON}${SKY} uniform sampler2D tReef,tCau;uniform float uT,uMurk;uniform vec3 uTint;uniform vec4 uSilt;varying vec3 vP;void main(){float D=distance(cameraPosition,vP);vec3 r=texture2D(tReef,vP.xz/13.).rgb;vec2 u=vP.xz/4.6;float c=min(texture2D(tCau,u+uT*vec2(.028,.018)).r,texture2D(tCau,u*.83-uT*vec2(.022,-.026)).g);c=c*c*5.;vec3 amb=mix(uHor,uZen,.55);vec3 l=(uSunCol*(.3+1.5*c)+amb*.6)*vec3(.4,.85,.9);vec3 col=mix(mix(vec3(.008,.11,.145)*uTint,uSilt.rgb,uSilt.w)*(uSunCol*.35+amb),r*l,exp(-D*(.13+.9*uSilt.w)));col=mix(col,vec3(.30,.52,.55)*(uSunCol*.20+amb*.32)*.75,(1.-exp(-D*uMurk*3.4))*ss(.02,.3,uMurk));gl_FragColor=vec4(col,1.);${END}` })); this.reef.visible = false;
    this.U=U;this.shores={};this.boats = this.makeBoats(); this.group.add(this.boats);
  }
  makeBoats() { // photographers and water safety idling in the channel
    const grp = new THREE.Group(), M = (c, r = .5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const hullG = (L, W, H) => { const p = [], ix = [], ns = 22, nr = 8; for (let i = 0; i <= ns; i++) { const t = i / ns, taper = Math.pow(1 - Math.pow(t, 3.2), .55), sheer = .28 * t * t; for (let j = 0; j <= nr; j++) { const u = j / nr * 2 - 1, a = Math.abs(u), w = W * .5 * taper * Math.sin(Math.min(1, a * 1.15) * Math.PI / 2), y = -H * .45 * (1 - t * .55) + (H * (1 + sheer) * a ** 2.6) * (1 - .1 * (1 - t)); p.push((t - .45) * L + (t > .8 ? a * .5 * (t - .8) * 5 : 0), y, Math.sign(u) * w); } } for (let i = 0; i < ns; i++) for (let j = 0; j < nr; j++) { const a = i * (nr + 1) + j, b = a + nr + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } const o = p.length / 3; for (let j = 0; j <= nr; j++) p.push(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]); for (let j = 1; j < nr; j++) ix.push(o, o + j, o + j + 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 8); const box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
    const at = (g, m, x, y, z, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.z = rz; return o; };
    const skin=['#ae6d42','#c08556','#8f4a27','#64351d','#e6a977'];
    const shirts=['#eee9d5','#164665','#de4524','#263335','#ebad21','#33a4a4'];
    const carbon=M('#192126'), white=M('#ece8dd'), vest=M('#f2551c');
    // pose: photo, wave, sit, stand or ride (astride a jet ski, hands forward)
    const person=(a,pose,safety)=>{
      const pr=new THREE.Group(),photo=pose==='photo', wave=pose==='wave', ride=pose==='ride';
      const sitting=pose==='sit'||ride, hip=sitting?.52:.89, head=hip+.68;
      const tan=M(skin[(a*13)%skin.length]),jersey=safety?vest:M(shirts[(a*5)%shirts.length]);
      const limb=(p,q,r,m)=>{
        const u=new THREE.Vector3(...p),v=new THREE.Vector3(...q);
        const o=new THREE.Mesh(new THREE.CylinderGeometry(r*.83,r,u.distanceTo(v),6,1,true),m);
        o.position.lerpVectors(u,v,.5);
        o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.sub(u).normalize());
        pr.add(o);
      };
      const oval=(x,y,z,w,h,l,m)=>{
        const o=at(new THREE.SphereGeometry(1,9,6),m,x,y,z);
        o.scale.set(w,h,l);pr.add(o);
      };
      oval(0,hip+.27,0,.158,.34,.216,jersey);
      oval(.042,head,0,.114,.148,.102,tan);
      oval(.022,head+.077,0,.135,.085,.117,a%3?carbon:white);
      if(a%3!==1)pr.add(at(box(.19,.018,.21),a%3?carbon:white,.143,head+.065,0));
      if(photo){
        pr.add(at(box(.141,.131,.196),carbon,.233,head,.008));
        limb([.30,head,0],[.63,head+.024,0],.083,white);
        limb([.58,head+.02,0],[.69,head+.028,0],.086,carbon);
      }
      for(const s of [-1,1]){
        const knee=sitting?.37:.073, out=ride?.30:.126;
        limb([0,hip,s*.086],[knee,.48,s*out],.105,carbon);
        limb([knee,.48,s*out],[knee-.04,.035,s*(out+.014)],.072,tan);
        const high=wave&&s===1;
        const elbow=[photo||ride?.23:.09,hip+(photo?.234:high?.62:.17),s*.27];
        limb([0,hip+.43,s*.186],elbow,.067,jersey);
        const hand=photo?[s===1?.26:.43,head-.06,s*.085]:high?[.16,hip+.96,s*.35]:ride?[.52,hip+.24,s*.24]:[.31,hip+.1,s*.14];
        limb(elbow,hand,.046,tan);oval(...hand,.049,.066,.044,tan);
      }
      return pr;
    };
    // one draw call per craft: bake every part into a single vertex-coloured mesh
    const bake=b=>{
      b.updateMatrixWorld(true);const parts=[];
      b.traverse(o=>{
        if(!o.isMesh)return;
        const g=(o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()).applyMatrix4(o.matrixWorld);g.deleteAttribute('uv');
        const c=o.material.color,n=g.attributes.position.count,a=new Float32Array(n*3);
        for(let q=0;q<n;q++)a.set([c.r,c.g,c.b],q*3);
        g.setAttribute('color',new THREE.BufferAttribute(a,3));parts.push(g);
      });
      grp.add(new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55,side:THREE.DoubleSide})));
    };
    [[7.4, 2.3, '#e9ecec', '#2a5f86'], [8.6, 2.5, '#dfe6e4', '#c9ccc8'], [6.2, 2.0, '#e8e2d2', '#8b2f22'],
      [6.9,2.3,'#8bb7bf','#184962'],[7.5,2.4,'#e0e5e0','#ec9a21'],[8.2,2.5,'#e2dfcc','#1a5d5d']].forEach(([L, W, hc, tc], i) => {
      const b = new THREE.Group(), hull = M(hc, .3); hull.side = THREE.DoubleSide; b.add(new THREE.Mesh(hullG(L, W, 1), hull), at(box(L * .72, .06, W * .8), M('#b9b2a2', .8), -L * .05, .12, 0));
      const alu = M('#aab0b4', .35, .8); for (const x of [-L * .2, L * .12]) for (const z of [-1, 1]) b.add(at(new THREE.CylinderGeometry(.025, .025, 1.75, 6), alu, x, 1.2, z * W * .36)); b.add(at(box(L * .4, .05, W * .84), M(tc, .75), -L * .04, 2.08, 0)); b.add(at(box(.6, .85, .8), M('#d8dad8', .4), 0, .55, 0)); for (const z of i === 1 ? [-.35, .35] : [0]) b.add(at(box(.35, .62, .32), M('#1b1e22', .35), -L * .47, .78, z), at(box(.18, .8, .14), M('#2a2d31', .4), -L * .48, .1, z));
      const crew=[8,12,7,6,8,9][i];
      for(let k=0;k<crew;k++){
        const row=k%2, a=k+i*7, side=row?1:-1;
        const pr=person(a,a%4===0?'photo':a%5===1?'wave':a%4===2?'sit':'stand',a%4===1);
        pr.position.set(L*(-.315+.64*Math.floor(k/2)/(Math.ceil(crew/2)-1)),.17,side*W*.26);
        pr.rotation.y=(row?-1:1)*1.08+.37*Math.sin(5*a);
        pr.scale.setScalar(.92+.085*Math.sin(13*a));b.add(pr);
      }
      // Gunwales, VHF aerial, signal pennant and a pair of fenders.
      b.add(at(new THREE.CylinderGeometry(.017,.027,2.78,5),alu,-.6,1.91,0),
        at(box(.48,.242,.029),M(i%2?'#ed472b':'#ffb51e'),-.84,3.07,0));
      for(const s of [-1,1]){
        b.add(at(box(.61*L,.085,.066),M(tc),-.133*L,.49,s*.47*W));
        for(const x of [-.26,.06])b.add(at(cap(.088,.32),white,x*L,.385,s*W*.5,-.1));
      }
      bake(b);
    });
    // Jet skis: a driver, one or two passengers and a rescue sled behind.
    [['#d8dde0','#c3271f',2],['#1d2327','#e7a31c',3],['#e9ece9','#1f6fae',2],['#20313a','#58c2b4',2],['#e6e2d6','#e05a1b',3]].forEach(([hc,tc,n],i)=>{
      const b=new THREE.Group(),hull=M(hc,.25),trim=M(tc,.3);hull.side=THREE.DoubleSide;
      b.add(new THREE.Mesh(hullG(3.3,1.18,.62),hull),at(box(1.9,.20,.50),trim,-.42,.36,0),at(box(1.75,.13,.36),carbon,-.45,.50,0));
      const nose=at(new THREE.SphereGeometry(1,12,8),trim,.62,.34,0);nose.scale.set(.80,.27,.44);b.add(nose);
      b.add(at(box(.13,.50,.20),carbon,.42,.62,0,.45),at(box(.06,.06,.74),carbon,.30,.86,0),at(box(1.7,.12,1.05),carbon,-2.35,.10,0),at(box(1.4,.05,.12),trim,-2.35,.18,.36),at(box(1.4,.05,.12),trim,-2.35,.18,-.36));
      for(let k=0;k<n;k++){const pr=person(k*3+i*5+2,k===2?'photo':'ride',k<2);pr.position.set(-.18-k*.52,k===2?.30:.06,0);if(k===2)pr.rotation.y=1.2;b.add(pr);}
      bake(b);
    });
    return grp;
  }
  setBreak(b,dir,enabled=true) {
    if(!this.shores[b.env]) {
      this.shores[b.env]=LAGOON.has(b.env)?coast(this.U,b.env==='tahiti'):headland(this.U,b.env);
      this.group.add(this.shores[b.env]);
    }
    this.beach=this.shores[b.env];
    this.shoreMesh.visible=LAGOON.has(b.env); // the painted tree line belongs behind a palm beach
    for(const [k,shore] of Object.entries(this.shores)) shore.visible=k===b.env;
    this.boats.visible=enabled;
    // At Teahupo'o the reef ends in a deep channel, so everybody watches from the shoulder, a few boat lengths from the lip. Elsewhere there
    // is no safe water that close, and the patrol idles beyond the end of the reef.
    this.close=!!b.lineup;this.dir=dir;this.b=b;
    this.boats.children.forEach((o,i)=>{
      const ski=i>=6;
      o.visible=this.close||!ski&&(b.boats||i<(b.sections==='drop'?3:2));
      if(this.close)o.userData={x:[52,28,76,162,102,130, 40,65,90,118,16][i],gap:[3,9,0,4,8,2, -4,-6,-3,-5,2][i],z:null,v:0,
        r:-dir*[2.0,1.75,2.2,1.9,2.3,2.0, 1.2,2.4,1.5,1.9,1.3][i]};
      else o.userData={x:[165,182,144,201,154,219][i%6],z:dir*[185,196,179,207,204,213][i%6],r:-dir*[2.87,2.63,2.28,2.39,2.12,2.07][i%6]};
    });
  }
  // Where a boat on the shoulder wants to be: just wide of the spot where the next lip will pass it.
  station(u,W) {
    const H=W.H,gap=Math.max(16,1.95*H)+u.gap;let z=u.x*W.b.vp/W.c;
    for(const w of W.list){
      const ta=(u.x-w.x)/W.c;
      if(ta>-1.5&&ta<11&&w.fade>.2)z=Math.max(z,w.zb*this.dir+Math.max(0,ta)*w.vp);
    }
    return z+gap;
  }
  step(t,waves,px,pz,under,dt=1/60) {
    this.beach.visible=!under;
    for(const o of this.boats.children){
      if(!o.visible)continue;
      const u=o.userData;let z,tilt=.21;
      if(this.close){
        const want=this.station(u,waves);if(u.z===null)u.z=want*this.dir;
        const d=want-u.z*this.dir,top=d>0?7.5:2.5; // hurry out of the way, drift back in
        u.v+=(Math.max(-top,Math.min(top,d*.7))-u.v)*Math.min(1,dt*1.6);u.z+=u.v*this.dir*dt;
        const away=Math.hypot(px-u.x,pz-u.z);z=u.z+this.dir*Math.max(0,15-away);tilt=.62; // never on top of the surfer
      } else {
        const clearance=THREE.MathUtils.smoothstep(px,u.x-70,u.x-12);
        z=u.z+Math.sign(u.z)*Math.max(0,Math.abs(pz)+21-Math.abs(u.z))*clearance;
      }
      const a=waves.at(u.x-1.6,z),b=waves.at(u.x+1.6,z),lim=THREE.MathUtils.clamp;
      o.position.set((a.P[0]+b.P[0])/2,(a.P[1]+b.P[1])/2+.1,(a.P[2]+b.P[2])/2);
      const run=Math.max(.5,b.P[0]-a.P[0]);
      o.rotation.set(lim((a.N[2]+b.N[2])/2,-tilt,tilt)+.025*Math.sin(t*1.1+u.x),
        u.r+.042*Math.cos(.6*t+u.x),lim(Math.atan2(b.P[1]-a.P[1],run),-tilt,tilt)+.03*Math.sin(t*.9+u.x*1.7),'ZXY');
    }
    this.reef.visible=under;
    if(under)this.reef.material.uniforms.uC.value.set(Math.round(px/.6)*.6,0,Math.round(pz/.6)*.6);
  }
}
