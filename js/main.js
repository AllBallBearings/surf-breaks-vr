import { ScreenInput, curve, damp } from './controls.js';
import { menu, soundControls } from './menu.js';
import { BANDS, options } from './conditions.js';
import { Sunlight } from './sun.js';
import { Cast, BOATS, BOIL } from './cast.js';
import * as THREE from 'three';
import { NW, setTable, Waves, Surfer, clamp, ss, mix, splashRise } from './sim.js';
import { face, sizesAt, BREAKS } from './breaks.js';
import { Ocean, waveTextures } from './ocean.js';
import { Splash, simTexture } from './spray.js';
import { Droplets } from './droplets.js';
import { Foam } from './foam.js';
import { Trail } from './trail.js';
import { Wipeout } from './wipeout.js';
import { World } from './world.js';
import { Rider, SKINS } from './rider.js';
import { Sound, prepareAudio } from './audio.js';
import { VOLUMES, levels } from './acoustics.js';
import { Panel } from './hud.js';
import { Replay, ReplayBar, CAMERAS } from './replay.js';
import { LITE } from './device.js';
import { DYES } from './suits.js';
const $ = q => document.querySelector(q), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V3(0, 1, 0), args = new URLSearchParams(location.search);
// ---------- settings ----------
const defaults = { ...levels, spot: 'teahupoo', size: 1, dir: 'natural', assist: 0, stance: 'regular', comfort: true, tumble: false, tips: true, surfer: 'male', skin: 1, dye: 0, sharp: 1,
  time:'day', clouds:'scattered', wind:'offshore', crowd:true, start:'lineup', steer:'blend' };
export const cfg = {...defaults};
const choices = { spot:Object.keys(BREAKS), size:[0,1,2,3],dir:['natural','left','right'],assist:[0,1,2],
  stance:['regular','goofy'],surfer:['male','female'],skin:SKINS.map((_,i)=>i),dye:DYES.map((_,i)=>i),sharp:[0,1],
  ...Object.fromEntries(Object.entries(options).map(([k,v])=>[k,Object.keys(v)])) };
let saved={};
try { saved=JSON.parse(localStorage.getItem('surf-breaks') || '{}') || {}; } catch {}
for (const [k,d] of Object.entries(defaults)) {
  const raw=args.get(k) ?? saved[k];
  const v=typeof d==='number' ? Number(raw) : typeof d==='boolean' && typeof raw==='string' ? !['0','false','off'].includes(raw) : raw;
  if (k in VOLUMES) {
    if (raw!=null && raw!=='' && Number.isInteger(v) && v>=0 && v<=100) cfg[k]=v;
  } else if ((choices[k] || [true,false]).includes(v)) cfg[k]=v;
}
const fitSize = () => { if (!BREAKS[cfg.spot].sizes[cfg.size]) cfg.size = 0; }; fitSize(); // not every break has a small day
const saveCfg = (values=cfg) => { try { localStorage.setItem('surf-breaks', JSON.stringify(values)); } catch { } };
const ENV = { tahiti: { az: -98, el: 36, sun: [3.45, 3.12, 2.48], hor: [.94, 1.05, 1.27], zen: [.15, .30, .64], haze: 0 }, oahu: { az: 80, el: 21, sun: [3.65, 3.02, 2.05], hor: [1.10, 1.13, 1.24], zen: [.15, .29, .60], haze: .04 } };
// The outer coasts share the O'ahu sky: a low winter sun over the surfer's right shoulder, which is south at Nazare and Mavericks and west at Jaws.
Object.assign(ENV, { maui: { ...ENV.oahu, haze: .05 }, nazare: { ...ENV.oahu, haze: .10 }, california: { ...ENV.oahu, haze: .16 } });
// ---------- renderer ----------
// one filmic curve for everything, custom shaders and standard materials alike
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', 'vec3 CustomToneMapping( vec3 c ) { c*=toneMappingExposure*.60; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return clamp(c,0.,1.); }');
const R = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: args.has('test') });
R.toneMapping = THREE.CustomToneMapping; R.setPixelRatio(Math.min(devicePixelRatio, args.has('test') ? 1 : 1.75)); R.xr.enabled = true; R.xr.setReferenceSpaceType('local-floor'); R.info.autoReset = true;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(78, 1, .06, 6500), rig = new THREE.Group(); rig.add(cam); scene.add(rig);
const T = { value: null }, U = { tA: { value: null }, tB: { value: null }, tC: { value: null }, tN: { value: null }, tWW: { value: null }, tLace: { value: null }, uBI: { value: new THREE.Matrix4() }, uBD: { value: new THREE.Vector4(.99, .245, 0, 0) }, tReef: { value: null }, tCau: { value: null }, tSky: T, tSplash: { value: null }, tShred: { value: null }, tSim: { value: null }, tBoil: { value: null }, tFo: { value: null }, tDi: { value: null }, uFo: { value: new THREE.Vector4(0, 0, 1, 0) }, uW3: { value: [] }, uFam: { value: 0 }, uT: { value: 0 }, uUnder: { value: 0 }, uMurk: { value: 0 }, uW0: { value: [] }, uW1: { value: [] }, uW2: { value: [] }, uReef: { value: new THREE.Vector4() }, uTint: { value: V3(1, 1, 1) }, uSilt: { value: new THREE.Vector4() }, uSiltIn: { value: new THREE.Vector2() }, uFroth: { value: 0 }, uSunDir: { value: V3() }, uSunCol: { value: V3() }, uHor: { value: V3() }, uZen: { value: V3() } };
Object.assign(U,{
  uChop:{value:Array.from({length:BANDS},()=>new THREE.Vector4())},
  uWind:{value:new THREE.Vector4()},uWeather:{value:new THREE.Vector4()},uLand:{value:V3()},
  tGrove:{value:null},tRipple:{value:null},tMountain:{value:null},uPeak:{value:0},uShelter:{value:1},uRailSide:{value:0},
  uPaddle:{value:new THREE.Vector4()},tTk:{value:null},uTk:{value:new THREE.Vector4()}
});
for (let i = 0; i < NW; i++) for (const k of ['uW0', 'uW1', 'uW2', 'uW3']) U[k].value.push(new THREE.Vector4());
const sun = new THREE.DirectionalLight('#fff', 3); scene.add(sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.set(LITE ? 512 : 1024, LITE ? 512 : 1024); Object.assign(sun.shadow.camera, { left: -1.35, right: 1.35, top: 1.35, bottom: -1.35, near: .5, far: 9 }); sun.shadow.normalBias = .014; sun.shadow.bias = -.0006; sun.shadow.radius = 2.5; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
const sunlight=new Sunlight(U,scene,sun,R),cast=new Cast(U);
const eyeAt = new THREE.Vector3(), ocean = new Ocean(U), world = new World(U), rider = new Rider(U), air = new Droplets(U, ocean), foam = new Foam(U), trail = new Trail(U), wipe = new Wipeout(U), splash = new Splash(U), snd = new Sound(), panel = new Panel();
let audioBank;
function startSound() {
  snd.setMix(cfg);
  snd.start(audioBank);
  audioBank=null;
}
function changeVolume(k,v) {
  cfg[k]=v;
  snd.setMix(cfg);
  if(initialSettings)initialSettings[k]=v;
  // Paused VR sessions can have unconfirmed break changes.
  saveCfg(initialSettings||cfg);
}
scene.add(ocean.mesh, world.group, air.group, splash.mesh, wipe.group); rig.add(panel.mesh); const boardRoot = new THREE.Group(), bodyRoot = new THREE.Group(); boardRoot.add(rider.board); scene.add(boardRoot, bodyRoot);
// fade + comfort vignette, glued to the eyes
const veil = new THREE.Mesh(new THREE.SphereGeometry(.3, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, uniforms: { f: { value: 1 }, v: { value: 0 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float f,v;varying vec3 p;void main(){float c=-normalize(p).z;float a=max(f,v*smoothstep(.90,.62,c));if(a<.004)discard;gl_FragColor=vec4(.004,.012,.016,a);}' })); veil.renderOrder = 99; veil.frustumCulled = false; cam.add(veil); const veilU = veil.material.uniforms;
// ---------- loading ----------
let loaded = 0; const total = 24, tick = () => { loaded++; const b = $('#bar i'); if (b) b.style.width = Math.min(1,loaded / total) * 100 + '%'; };
const TL = new THREE.TextureLoader(), tex = async (n, o = {}) => { const t = await TL.loadAsync('assets/' + n); t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = o.an || 1; if (o.data) { t.flipY = false; } tick(); return t; };
async function loadRipples() {
  const bytes=new Uint8Array(await (await fetch('assets/ripples.bin')).arrayBuffer());
  if(bytes.length!==160*160*40*4)throw Error('Incomplete ripple field');
  const t=new THREE.DataArrayTexture(bytes,160,160,40);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.generateMipmaps=true;
  t.minFilter=THREE.LinearMipmapLinearFilter;
  t.magFilter=THREE.LinearFilter;
  t.needsUpdate=true;
  U.tRipple.value=t;
  tick();
}
async function loadBoil() { // 32 looping frames of whitewater, unpacked from one sheet into a texture array
  const im = await createImageBitmap(await (await fetch('assets/boil.webp')).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = new Uint8Array(262144 * (BOIL + BOATS));
  for (let f = 0; f < 32; f++) d.set(g.getImageData(f % 8 * 256, (f >> 3) * 256, 256, 256).data, f * 262144); const t = new THREE.DataArrayTexture(d, 256, 256, BOIL + BOATS); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; tick(); return t;
}
const envCache = {}, dayskies = {}; let envKey, revision=0;
// How far up each backdrop picture reaches, in degrees. The same numbers are in tools/bake-land.py.
const LAND = { tahiti: 26, oahu: 13, waimea: 13, sunset: 10, nazare: 9, maui: 17, california: 10 };
async function loadEnv(n, land = n) { const id = n + land; if (envCache[id]) return envCache[id]; const e = { ...ENV[n], top: LAND[land] }, own = n === 'tahiti' || n === 'oahu', [sky, mtn, shore] = await Promise.all([dayskies[own ? n : 'oahu'] ||= tex(`sky_${own ? n : 'oahu'}.webp`, { srgb: 1, clamp: 1 }), tex(`mtn_${land}.webp`, { srgb: 1, clamp: 1, an: 4 }), own ? tex(`shore_${n}.webp`, { srgb: 1, clamp: 1, an: 4 }) : null]); return envCache[id] = { ...e, sky, mtn, shore }; }
const reefCache = {}; const loadReef = async k => reefCache[k] ||= await tex(`reef_${k}.webp`, { srgb: 1 });
const skies = {};
function applyEnv(e, sky) {
  world.mtn.tP.value=e.mtn;
  world.sho.tP.value=e.shore;
  world.mtn.uHaze.value=e.haze;
  U.uPeak.value=Math.tan(e.top*Math.PI/180);
  world.mtnMesh.scale.y=U.uPeak.value*3500+40;
  world.mtnMesh.position.y=-42;
  sunlight.set(e,cfg,sky);
}
// ---------- game ----------
let watching=false;
let W, S, mode = 'menu', auto = true, hero = 0, tm = 0, msg = null, flow = { t: 0 }, yaw = 0, look = { y: 0, p: -.08 }, stats = { rides: 0, barrel: 0, speed: 0, score: 0 }; try { Object.assign(stats, JSON.parse(localStorage.getItem('surf-breaks-best') || '{}')); } catch { }
const eye = { h: .8, x: -.16, over: 0 }, axis = V3(0, 1, 0), pointer = { sx: 0, stand: 1.6, max: 0, cx: 0, cz: 0, low: 9, hy: 1.6, hv: 0 }, input = { paddle: 0, turn: 0, sit: false, duck: false, popup: false, lean: 0, trim: 0, crouch: 0, stall: 0, head: null, keepProne: false }, keys = {}; let coached = false, wantPop = 0, under = 0, shake = 0, carveSndT = 0;
const touch = matchMedia('(pointer:coarse)').matches, K = (k, t) => touch ? t : k;
// Everything said while playing is a tip, a prompt or a description, so all of it goes quiet with the tips off. Results still show.
const say = (big, small = '', dur = 4) => { if (!cfg.tips) return; msg = { big, small, t: dur }; panel.message(big, small); const e = $('#say'); e.innerHTML = ''; const b = document.createElement('b'); b.textContent = big; const s = document.createElement('span'); s.textContent = small; e.append(b, s); e.classList.add('on'); };
const hush = () => { msg = null; panel.clear(); $('#say').classList.remove('on'); };
const dress=()=>rider.wear(cfg.surfer,cfg.skin,cfg.dye,!!BREAKS[cfg.spot].cold);
async function setup() {
  const stamp=++revision, spot=cfg.spot, b=BREAKS[spot];
  const skyName=cfg.clouds==='squall'?'squall':cfg.time==='day'?null:cfg.time;
  const [e,rf,sky]=await Promise.all([loadEnv(b.env,b.land),loadReef(b.floor||spot),
    skyName?(skies[skyName] ||= tex('sky_'+skyName+'.webp',{srgb:1,clamp:1})):null,dress()]);
  if(stamp!==revision)return;
  U.tReef.value=rf;
  const key=[b.env,b.land,cfg.time,cfg.clouds].join('/');
  if(envKey!==key){applyEnv(e,sky||e.sky);envKey=key;}
  rider.look(b,b.long||b.sections==='drop'?1.32:1);
  lineup();
}
function lineup() { snd.reset(); W = new Waves(cfg.spot, cfg.size, cfg.dir, cfg.wind); U.uFam.value = W.fam;
  const b=W.b,worse=[.75,1,1.3,.5][cfg.size];
  U.uTint.value.set(...b.tint);U.uSilt.value.set(...b.mud,Math.min(.6,b.silt[0]*worse));U.uSiltIn.value.set(Math.min(.92,b.silt[1]*worse),b.silt[2]);
  U.uFroth.value=clamp((W.H-4)/13*b.churn,0,1);
  W.chop.forEach((v,i)=>U.uChop.value[i].set(...v));
  U.uWind.value.set(...W.wind.air,W.wind.rough,W.wind.lift);
   S = new Surfer(W, auto ? 0 : cfg.assist); const d = W.dir; S.h = [Math.cos(2.35), 0, -Math.sin(2.35) * d]; yaw = rigYaw(S.h); look.y = 0; look.p = -.06; foam.reset(); trail.reset(); air.reset(); world.setBreak(W.b, d, cfg.crowd); wipe.stop(); U.uMurk.value = 0; U.uReef.value.set(W.b.depth, W.b.lagoon, W.zEnd, d); mode = 'play'; flow = { t:0,told:{},easy: !auto&&cfg.start==='drop' };
  if(flow.easy){
    W.list.forEach((w,i)=>w.x=-W.c*3.8-i*W.spacing);
    S.h=[1,0,0];yaw=rigYaw(S.h);
  }
  if(W.b.both&&cfg.dir==='natural')world.setBreak(W.b,W.list[0].dir,cfg.crowd);
  screenInput.reset();wantPop=0;seat=bank=edge=sway=acc=0;
  Object.assign(input,{keepProne:false,paddle:0,lean:0,turn:0,sit:false,duck:false,trim:0,stall:0,crouch:0,head:null,popup:false}); under = 0; if(auto)W.list.forEach(w=>w.x+=60);
  if(cover()){U.uFo.value.set(0,0,0,0);U.tFo.value=U.tDi.value=null;}
  if(touch){$('#buttons [data-key=KeyW]').textContent='Paddle';$('#buttons [data-key=KeyC]').textContent='Duck';$('#buttons [data-key=KeyS]').textContent='Tuck';} }
const rigYaw = h => Math.atan2(-h[0], -h[2]); // yaw that points the camera's -Z along h
let fade = { v: 1, to: 0, cb: null, sp: 1.2 }; const blink = (cb, sp = 5) => { fade.to = 1; fade.cb = cb; fade.sp = sp; };
const isXR = () => R.xr.isPresenting;
function onEvent(e) {
  const parts = e.split(':'), k = parts[0], a = parts[1], a2 = parts[2], vr = isXR();
  if (k === 'prone') {
    if (auto || flow.easy) {
      S.h = [1, 0, 0]; yaw = rigYaw(S.h); look.y = 0; pointer.low = 9;
    } else {
      pointer.low = 9;
      if (S.h[0] < .4) say('Paddling out', vr ? 'Charge the swell · Push both hands down to duck dive · Sweep opposite hands to spin' : K('Charge the swell · C duck dives under breaking lips · A / D spins around', 'Hold Paddle · Tap Duck under breaking waves · Slide to spin'), 3.4);
      else say('Paddle in', vr ? 'Long strokes, both arms. Pull the water back past your hips.' : K('Keep holding W to match the wave', 'Keep holding Paddle'), 2.5);
    }
  }
  if (k === 'duck') {
    snd.dive(); buzz(.65, 140);
    burst(14); foam.u.uHit.value.set(S.X, S.z, .85, 1.6);
    if (!auto) say('Duck dive!', 'Knife deep under the vortex', 1.5);
  }
  if (k === 'duck_clear') {
    snd.splash(.63); buzz(.5, 120); burst(12);
    foam.u.uHit.value.set(S.X, S.z, .65, 1.4);
    if (!auto) say('Punched through!', 'Clean out the back of the wave', 2.0);
  }
  if (k === 'duck_up') {
    snd.splash(.42); buzz(.3, 80); burst(8);
  }
  if (k === 'crest_over') {
    snd.hit(.6, 1100, .5, 'bandpass', .5, 420); buzz(.35, 90);
    if (!auto) say('Over the crest', 'Made it over before the lip pitched', 2.0);
  }
  if (k === 'caught' && !auto && !flow.easy) { say('Stand up!', vr ? 'Push up and jump to your feet, or press A' : K('Space', 'Tap Stand'), 1.6); buzz(.8, 120); }
  if (k === 'ride') { flow.easy=false;input.trim=0;input.sit=false;input.duck=false;
    if(touch){$('#buttons [data-key=KeyW]').textContent='Drive';$('#buttons [data-key=KeyC]').textContent='Stall';}
    world.setBreak(W.b,S.wave.dir,cfg.crowd);
     keys.KeyW = keys.ArrowUp = 0; /* paddling must not carry over into driving */ snd.plant(rider.len>1); if (!auto) hush(); pointer.cx = pointer.hx; pointer.cz = pointer.hz; if (!auto && !coached) { coached = true; setTimeout(() => { if (!auto && S.state==='ride'&&!panel.menuOn) say('Find your line', isXR()?'Stick to carve · Trigger to tuck · Grip to stall':K('A / D carve & throw tail · W drives · S pumps · C stalls','Slide to carve · Hold Tuck to pump'),2.6); }, 1100); } }
  if (k === 'move') { snd.carve(.85,-Math.sign(bank||1)); buzz(.45, 95); if (!auto) say(a, a2 || '', 1.8); }
  if (k === 'barrel' && !auto) buzz(.5, 300);
  if (k === 'exit') { snd.spit(); buzz(1, 350); if (!auto) say('Spat out', `${a} seconds in the barrel`, 2.4); }
  if (k === 'missed' && !auto) say('Missed it', 'Paddle earlier and harder. Another one is coming.', 3);
  if (k === 'wipe') {
    if (!S.ride && !auto) {
      const w0 = S.wave || W.nearest(S.pos[0]);
      flow.res = [/falls/i.test(a) ? 'Over the falls' : 'Caught inside', [[face(w0.H).m + ' m', 'set wave'], [Math.round(W.c * 3.6) + ' km/h', 'swell speed'], [W.b.depth.toFixed(1) + ' m', 'reef depth'], ['0', 'score']], a];
      flow.shown = false;
    } else result(false);
    S.set('wipe'); flow.t = 0; mode = 'wipe'; flow.why = a;
    const why = /falls/i.test(a) ? 'falls' : /foam/i.test(a) ? 'foam' : 'lip';
    bodyQ.setFromAxisAngle(UP, yaw); wipe.start(S, W, eyeW, bodyQ, why, isXR() ? cfg.tumble : true, auto); wipe.bq.copy(boardRoot.quaternion); wipe.u.uSteps.value.set(isXR() ? 7 : 14, isXR() ? .4 : .5); hush(); buzz(1, 500);
    if (why !== 'falls') { snd.splash(); snd.thud(1); burst(40); } else { snd.splash(); snd.hit(.95, 700, 1.1, 'bandpass', .4, 2600); burst(32); }
  }
  if (k === 'done') { S.set('out'); flow.t = 0; flow.phase = 'glide'; mode = 'out'; W.shelter(Math.max(CALM, S.pos[0]), S.wave); result(true); }
}
function result(made) { const r = S.ride; if (auto || !r) return; const sc = Math.round(r.score * (made ? 1 : .6)), km = Math.round(r.top * 3.6), rec = r.barrel > stats.barrel && r.barrel > .5; stats.rides++; stats.barrel = Math.max(stats.barrel, r.barrel); stats.speed = Math.max(stats.speed, km); stats.score = Math.max(stats.score, sc); try { localStorage.setItem('surf-breaks-best', JSON.stringify(stats)); } catch { } const mvTxt = r.moves?.length ? `${r.moves.join(' · ')} · ` : ''; flow.res = [made ? (rec ? 'Longest barrel yet' : r.barrel > 6 ? 'Wave of the day' : 'Made it') : 'Held down', [[r.H.toFixed(1) + ' m', 'face'], [r.barrel.toFixed(1) + ' s', 'barrel'], [km + ' km/h', 'top speed'], [String(sc), 'score']], made ? `${mvTxt}Best barrel ${stats.barrel.toFixed(1)} s · best score ${stats.score}` : flow.why]; flow.shown = false; }
function showResult() { const [name, rows, note] = flow.res, h = name === 'Held down' && flow.up ? `Held down ${Math.round(flow.up)} s` : name, foot = cfg.tips ? note : ''; const tip = cfg.tips && mode === 'out' && S.pos[0] > CALM ? isXR() ? 'Pull a stick back to stay inside · Paddle to go back out' : K('S stays inside · W paddles back out · V replays the ride', 'Stay rests here · Paddle goes back out') : ''; panel.result(h, rows, foot, tip); const e = $('#say'); e.innerHTML = ''; const b = document.createElement('b'); b.textContent = h; const s = document.createElement('span'); s.textContent = rows.map(r => r[0] + ' ' + r[1]).join('  ·  ') + (foot ? '\n' + foot : '') + (tip ? '\n' + tip : ''); e.append(b, s); e.classList.add('on'); msg = { t: 99 }; flow.shown = true; }
// The ride is over: loose arms, a squat, then sit astride. After a rest the surfer paddles back out alone, unless told to stay.
const CALM = 100, GLIDE = 1.5, SQUAT = .8, SETTLE = .9; // closer to the reef than CALM metres, waves still arrive with size
function wind(dt) {
  flow.t += dt; const go = input.paddle > .3 || wantPop > 0, stay = input.hold && S.pos[0] > CALM, turn = input.turn, t = flow.t;
  Object.assign(input, { paddle: 0, turn: 0, sit: false, duck: false, popup: false, lean: 0, trim: 0, stall: 0, keepProne: true });
  if (t > .8 && !flow.shown && !auto) showResult();
  if (flow.phase === 'glide') {
    for (const k of ['lean', 'trim', 'tailWhip', 'tailSlide', 'sprayPower', 'turnRate']) S[k] = (S[k] || 0) * Math.exp(-dt * 3.2);
    input.crouch = Math.max(isXR() ? input.crouch : 0, ss(GLIDE, GLIDE + SQUAT, t));
    const wv = S.v; for (let i = 0; i < 3; i++) wv[i] *= Math.exp(-dt * .55); S.X += wv[0] * dt * .8; S.z += wv[2] * dt;
    const a = S.s = W.at(S.X, S.z); S.pos = a.P.slice(); S.N = a.N;
    if (t > GLIDE + SQUAT) { S.set('sit'); Object.assign(S, { wave: null, caught: false, barrel: false, spin: 0, duck: 0, duckT: 0, effort: 0, ashore: true }); flow.phase = 'sit'; flow.sat = t;
      if (touch) { $('#buttons [data-key=KeyW]').textContent = 'Paddle'; $('#buttons [data-key=KeyS]').textContent = 'Stay'; } }
    return;
  }
  if (flow.phase === 'sit') {
    if (!go && !input.hold) flow.free = true; // keys still down from the ride do not count
    if (flow.free && stay && !flow.stay) { flow.stay = true; say('Staying inside', isXR() ? 'Paddle when you want to go back out' : K('Drag to look around · A / D turns the board · W paddles back out', 'Drag to look around · Tap Paddle to go back out'), 4); }
    if (flow.stay) input.turn = turn;
    if (t > flow.sat + SETTLE && (flow.free && go || !flow.stay && t > flow.sat + (auto ? 2 : S.pos[0] > CALM ? 8 : 3))) {
      flow.phase = 'back'; flow.off = t; if (!auto) say('Paddling back out', '', 2.2);
      if (isXR()) blink(() => { S.h = [-1, 0, 0]; yaw = rigYaw(S.h); }, 4); // turning the whole view would be sickening in a headset
    }
    return;
  }
  const d = rigYaw([-1, 0, 0]) - rigYaw(S.h), off = Math.atan2(Math.sin(d), Math.cos(d));
  if (!isXR()) input.turn = clamp(off * 1.7, -1, 1);
  if (Math.abs(off) < .45) input.paddle = .8;
  if (t > flow.off + (auto ? 3.5 : 6) && !fade.cb && !flow.gone) { flow.gone = true; blink(() => { hush(); lineup(); }, 1.6); }
}
function burst(n) { const p = S.pos, J = () => Math.random() - .5; for (let i = 0; i < n; i++) splash.emit(p[0] + J() * 2, p[1] + .3, p[2] + J() * 2, S.v[0] + J() * 7, 1 + Math.random() * 5, S.v[2] + J() * 7, .4, 1.6, 1.2, .9, i % 4, 7, J()); }
function autopilot() { const w = W.nearest(S.X), ta = (S.pos[0] - w.x) / W.c; input.paddle = S.state !== 'ride' && ta > 0 && ta < 4.2 ? .8 : S.state === 'prone' ? .8 : 0; input.popup = S.caught && S.state === 'prone' && S.v[0] > W.c * .6; const t = S.ride ? S.ride.t : 0; input.lean = S.ride && !S.barrel && t > 1.5 ? (W.b.hollow > .6 ? .4 : .8) * Math.sin(t * 1.9) : 0; input.crouch = S.barrel ? .75 : .3; input.stall = 0; input.trim = 0; input.turn = 0; input.sit = false; input.duck = false; }
// ---------- headset input ----------
const ctl = [0, 1].map(i => { const c = R.xr.getController(i), g = R.xr.getControllerGrip(i), line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(0, 0, -.05), V3(0, 0, -1.6)]), new THREE.LineBasicMaterial({ color: '#dff6f2', transparent: true, opacity: .55 })); line.visible = false; c.add(line); rig.add(c, g); const o = { c, g, line, src: null, p: null, pv: V3(), stroke: 0, wet: false }; c.addEventListener('connected', e => o.src = e.data); c.addEventListener('disconnected', () => { o.src = null; o.p = null; }); c.addEventListener('selectstart', () => { if (panel.menuOn) panel.click(ray(o)); }); return o; });
const ray = o => { const m = o.c.matrixWorld, r = new THREE.Raycaster(); r.ray.origin.setFromMatrixPosition(m); r.ray.direction.set(0, 0, -1).transformDirection(m); return r; };
function buzz(i, ms) { if (film.on) return; for (const o of ctl) { const h = o.src?.gamepad?.hapticActuators?.[0]; try { h?.pulse?.(i, ms); } catch { } } if (!isXR() && !auto) navigator.vibrate?.(ms * .4); }
// Hand pose for controllers: fingers continue the line of the forearm through the grip, back of the hand outward.
const HANDQ = [-1, 1].map(s => { const f = V3(0, -.77, -.64), b = V3(s, 0, 0), z = f.clone().negate(), x = b.clone().cross(z); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, b, z)); });
const btn = {}; const pressed = (id, v) => { const p = btn[id]; btn[id] = v; return v && !p; };
const headL = V3(0, 1.6, 0), headQ = Q(), hands = { left: null, right: null };
function readXR(frame, dt) {
  const ref = R.xr.getReferenceSpace(), vp = frame.getViewerPose(ref); if (!vp) return; const p = vp.transform.position, o = vp.transform.orientation; const hv = (p.y - pointer.hy) / Math.max(dt, .004); pointer.hv = mix(pointer.hv, hv, .4); headL.set(p.x, p.y, p.z); headQ.set(o.x, o.y, o.z, o.w); pointer.hy = p.y; pointer.hx = p.x; pointer.hz = p.z; pointer.max = Math.max(pointer.max - dt * .004, p.y); if (!pointer.init) { pointer.init = true; pointer.cx = p.x; pointer.cz = p.z; pointer.max = p.y; const e = new THREE.Euler().setFromQuaternion(headQ, 'YXZ'); pointer.yaw0 = e.y; }
  pointer.low = Math.min(pointer.low + dt * .10, p.y); let sx = 0, sy = 0, squeeze = 0, grip = 0, thrust = 0, push = 0, duckPush = 0, wall = 0; const pj = Math.sin(pointer.yaw0), pk = Math.cos(pointer.yaw0), fwd = V3(-pj, 0, -pk), right = V3(pk, 0, -pj); // the surfer's own forward, in room space
  const handBack = { left: 0, right: 0 }, handWet = { left: false, right: false }, handPalm = { left: null, right: null }, handCtl = { left: null, right: null };
    for (const h of ['left', 'right']) { const k = ctl.find(c => c.src?.handedness === h); let pos = null, quat = null, joints = null; if (k) { if (k.src.hand && frame.getJointPose) { joints = {}; for (const j of k.src.hand.values()) { const a = frame.getJointPose(j, ref); if (a) { const t = a.transform; joints[j.jointName] = { p: V3(t.position.x, t.position.y, t.position.z), q: Q().set(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w) }; } } if (joints.wrist) { pos = joints.wrist.p; quat = joints.wrist.q; } else joints = null; } if (!pos && k.src.gripSpace) { const a = frame.getPose(k.src.gripSpace, ref); if (a) { const t = a.transform; quat = Q().set(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w).multiply(HANDQ[h === 'left' ? 0 : 1]); pos = V3(t.position.x, t.position.y, t.position.z).add(V3(0, 0, .085).applyQuaternion(quat)); } } }
    hands[h] = pos ? { p: pos, q: quat, j: joints, grip: [k.src.gamepad?.buttons[0]?.value || 0, k.src.gamepad?.buttons[1]?.value || 0] } : null; if (!k || !pos) { if(k){k.p=null;k.in=false;} continue; }
    const v = k.p ? pos.clone().sub(k.p).divideScalar(Math.max(dt, .004)) : V3(); k.p = pos.clone(); k.pv.lerp(v, .5); const back = -k.pv.dot(fwd), below = headL.y - pos.y;
    const palm = rig.localToWorld(pos.clone().add(V3(0, 0, -.10).applyQuaternion(quat))); let wet = false; if (S.state !== 'ride') wet = palm.y < S.pos[1] + .16; else { k.n = ((k.n || (h === 'left' ? 0 : 2)) + 1) % 4; if (k.n === 0) k.in = W.inside(palm.x, palm.y, palm.z); wet = k.in; }
    handBack[h] = back; handWet[h] = wet || (cfg.assist < 2 && below > .24); handPalm[h] = palm; handCtl[h] = k;
    if (!panel.menuOn && S.state !== 'ride' && back > .45 && handWet[h]) { thrust += clamp(back / 1.5, 0, 1); if (!k.stroke) { k.stroke = 1; if(mode!=='wipe' && S.duck<.06) snd.paddle(back / 2,h==='left'?-1:1,true); buzz1(k, .35, 90); for (let i = 0; i < 5; i++) splash.emit(palm.x, S.pos[1] + .05, palm.z, S.v[0] - S.h[0] * .9 * Math.random(), .6 + Math.random() * 1.3, S.v[2] - S.h[2] * .9 * Math.random() + (Math.random() - .5) * .6, .05, .26, .55, .8, 3); splash.emit(palm.x, S.pos[1] + .30, palm.z, S.v[0] * .5, .1, S.v[2] * .5, .22, .30, .5, .7, 0, .4, 0); } } else if (back < .1) k.stroke = 0;
    if (!panel.menuOn && wet && S.state === 'ride') { if(cfg.steer==='blend')wall += .6; if (Math.random() < .8) splash.emit(palm.x, palm.y, palm.z, S.v[0] * .55 + (Math.random() - .5), S.v[1] + Math.random() * 1.6, S.v[2] * .45 + (Math.random() - .5), .06, .34, .55, .9, Math.random() < .6 ? 3 : 2); buzz1(k, .28, 30); }
    if (k.pv.y < -.95 && back < .6 && below < .75) push++;
    const reachFwd = (pos.x - headL.x) * fwd.x + (pos.z - headL.z) * fwd.z;
    if (k.pv.y < -.55 && reachFwd > .16 && below > .18) duckPush++;
    const gp = k.src.gamepad; if (gp) { const ax = gp.axes; sx+=curve(ax[2]??ax[0]);sy+=curve(ax[3]??ax[1]);
      squeeze=Math.max(squeeze,gp.buttons[0]?.value||0); grip=Math.max(grip,gp.buttons[1]?.value||0);
      const id = h; if (pressed(id + 'a', gp.buttons[4]?.pressed)) wantPop = .5; if (pressed(id + 'b', gp.buttons[5]?.pressed)) toggleMenu(); if (pressed(id+'stick',gp.buttons[3]?.pressed)) recenter();
      if(S.state==='ride')wall+=(gp.buttons[1]?.value||0)*.49; }
    k.line.visible = panel.menuOn; }
  // Opposite-hand board spin in lineup: one hand pulls back while the other pushes forward!
  let handSpin = 0;
  if (!panel.menuOn && S.state !== 'ride' && (handWet.left || handWet.right)) {
    const opp = (handBack.right > .22 && handBack.left < -.18) || (handBack.left > .22 && handBack.right < -.18);
    if (opp) {
      handSpin = clamp((handBack.left - handBack.right) / 1.15, -1, 1);
      // Do not force sit->prone transition while intentionally counter-paddling to spin
      if (S.state === 'sit') thrust = 0;
      else thrust *= .25;
      if (Math.random() < dt * 14) {
        for (const h of ['left', 'right']) if (handPalm[h]) {
          const pm = handPalm[h], dir = Math.sign(handBack[h]);
          splash.emit(pm.x, S.pos[1] + .04, pm.z, S.v[0] - S.h[0] * dir * .9 + (Math.random() - .5) * .6, .45 + Math.random() * .7, S.v[2] - S.h[2] * dir * .9 + (Math.random() - .5) * .6, .05, .24, .45, .75, 3);
        }
        if (Math.random() < .35) { for (const h of ['left', 'right']) if (handCtl[h]) buzz1(handCtl[h], .22, 55); }
      }
    }
  }
  if (S.state === 'prone' && S.caught && ((p.y - pointer.low > .19 && pointer.hv > .22) || push >= 2)) wantPop = .4;
  input.paddle = Math.max(input.paddle - dt * .55, clamp(Math.max(thrust * .75,-sy), 0, 1));
  input.turn = damp(input.turn, clamp(-sx + handSpin, -1, 1), 10, dt);
  input.sit = S.state === 'prone' && !S.caught && !S.duckT && (sy > .48 || (p.y - pointer.low > .24 && pointer.hv > .25));
  input.hold = sy > .48;
  input.duck = !panel.menuOn && S.state !== 'ride' && !S.caught && S.h[0] < .35 && (duckPush >= 2 || squeeze > .65 || grip > .65 || (pointer.hv < -.55 && pointer.max - p.y > .22));
  // Three comfortable ways to steer, all at once: shift your weight, tilt your arms like wings, or use a stick.
  const riding = S.state === 'ride', ex = p.x - pointer.cx, ez = p.z - pointer.cz, off = ex * right.x + ez * right.z, along = ex * fwd.x + ez * fwd.z, settle = riding && S.ride.t > 1.1 ? dt / 16 : Math.min(1, dt * 5); pointer.cx += ex * settle; pointer.cz += ez * settle;
  const dz = (x, d, r) => Math.sign(x) * clamp((Math.abs(x) - d) / r, 0, 1); let tilt = 0; if (riding && hands.left && hands.right && !ctl.some(c => c.in)) tilt = dz(hands.left.p.y - hands.right.p.y, .13, .34);
  const blend=cfg.steer==='blend';
  const body=blend?dz(off,.026,.14)+tilt*.74:0;
  const weight=blend?dz(along,.039,.155):0;
  input.lean=damp(input.lean,clamp(body+sx,-1,1),15,dt);
  input.trim=damp(input.trim,clamp(weight-sy,-1,1),12,dt);
  input.crouch=clamp(Math.max((pointer.max-.08-p.y)/.38,squeeze),0,1);
  input.stall=damp(input.stall,clamp(wall,0,1),12,dt);
  if (panel.menuOn) for (const o of ctl) if (o.src) panel.hover(ray(o));
}
const buzz1 = (k, i, ms) => { try { k.src?.gamepad?.hapticActuators?.[0]?.pulse?.(i, ms); } catch { } };
function recenter() { const e = new THREE.Euler().setFromQuaternion(headQ, 'YXZ'); pointer.yaw0 = e.y; pointer.cx = headL.x; pointer.cz = headL.z; }
let initialSettings;
function toggleMenu(v=!panel.menuOn) {
  if(v){initialSettings={...cfg};hush();}
  else if(panel.menuOn&&initialSettings){Object.assign(cfg,initialSettings);initialSettings=null;buildUI();}
  panel.menu(v,cfg,menuPick,canReplay);
  for(const o of ctl)o.line.visible=v&&!!o.src;
}
function menuPick(k) {
  if(k==='replay'){toggleMenu(false);openFilm();return;}
  if(k==='go'){
    initialSettings=null;toggleMenu(false);saveCfg();buildUI();
    blink(()=>setup().then(intro),5);return;
  }
  const [key,delta]=k.split(':');
  if(key in VOLUMES) changeVolume(key,clamp(cfg[key]+Number(delta),0,100));
  else cycle(k);
  panel.menu(true,cfg,menuPick,canReplay);
}

function cycle(k) {
  const list=k==='size'?sizesAt(BREAKS[cfg.spot]):choices[k];
  cfg[k]=list?list[(list.indexOf(cfg[k])+1)%list.length]:!cfg[k];fitSize();
}
const intro = () => { if(!auto&&flow.easy){say(W.b.name,'Assisted takeoff · Look down the line',2.5);return;}
  if (!auto) say(W.b.name, isXR() ? 'Paddle out toward a set wave · Push down to duck dive, or sweep opposite hands to spin and catch it.' : K('Hold W to paddle toward a wave · C duck dives under breaking lips · A / D spins to catch it.', 'Hold Paddle to charge out · Tap Duck under breaking waves · Slide to spin.'), 6.5); };
// ---------- flat-screen input ----------
const film=new Replay();
const rideKey=()=>[cfg.spot,cfg.size,cfg.dir,cfg.wind].join();
const cover=()=>auto&&!watching&&!film.on&&(!args.has('test')||args.has('cover'));
const filmBar=new ReplayBar(film,{seek:seekFilm,close:()=>closeFilm()});
const screenInput=new ScreenInput($('#c'),keys,look,()=>wantPop=.48,quit,()=>!cover()&&!isXR());
window.addEventListener('keydown',e=>{if(e.code==='KeyV'&&!e.repeat&&canReplay)openFilm();});
// ---------- frame ----------
const m4 = new THREE.Matrix4(), bq = Q(), eyeW = V3(), fwdW = V3(), tmp = V3(); let handsNow = null, standNow = 1.62, canReplay = false, quiet = false; let acc = 0, vig = 0, smoothY = 0, seat = 0, bank = 0, edge = 0, sway = 0, strokeT = 0; const viewQ = Q(), bodyQ = Q(); const bX = V3(), bY = V3(), bZ = V3(), bO = V3(), lookQ = Q();
// Travel with a peeling section, looking back at it from the channel. The menu uses
// the actual water and air shaders, with no camera motion tied to the headset.
function showBreak(dt) {
  { const can=film.ready(rideKey(),false); if(can!==canReplay)document.body.classList.toggle('canReplay',canReplay=can); }
  const w=W.list[0],d=W.dir,H=W.H;
  W.t+=dt;
  Object.assign(w,{x:0,zb:0,dir:d,fade:1,S:1,spit:99,z0:d*W.H*.9});
  // Fix the preview peak across lighting and wind changes so the settings can be compared.
  w.seed=1.32;w.H=W.H;
  const x=W.wob(w,0);
  S.pos=[x+.5*H,0,0];S.X=x+.5*H;S.z=0;
  push();sunlight.step(W.t,{hs:0,ao:1});
  U.uUnder.value=U.uBD.value.z=0;U.uPaddle.value.set(0,0,0,0);
  ocean.mesh.visible=air.group.visible=true;
  boardRoot.visible=bodyRoot.visible=splash.mesh.visible=false;
  const portrait=cam.aspect<1;
  const zoom=1.38+clamp((9-H)*.035,-.14,.18);
  rig.rotation.set(0,0,0);
  rig.position.set(x+zoom*H,H*(.31+.023*Math.sin(tm*.67)),d*H*(zoom+.12*Math.cos(tm*.31)));
  cam.position.set(0,0,0);
  cam.lookAt(x+H*(.49-(portrait?0:.64*d)),H*.41,-.94*H*d);
  ocean.solve(R,rig.position);
  // The wave stands still here, so the air and the drops stream past it instead.
  air.step(R,dt,w,0,null,{frame:[W.c,0,d*w.vp],...thrown(w)});
  world.step(tm,W,x,0,false,dt);
  veilU.f.value=fade.v;veilU.v.value=0;
}
function frameStep(dt, frame) {
  tm += dt; const xr = isXR(); fade.v = clamp(fade.v + Math.sign(fade.to - fade.v) * dt * fade.sp, 0, 1); if (fade.v >= 1 && fade.to === 1) { fade.to = 0; const c = fade.cb; fade.cb = null; c?.(); } if (msg && (msg.t -= dt) < 0) hush();
  if(cover()){showBreak(dt);return;}
  boardRoot.visible=bodyRoot.visible=splash.mesh.visible=true;
  const real = dt, live = xr && !film.on; // live: the headset wearer is the surfer, not someone watching a replay
  if (film.on) { if (xr && frame) watchXR(frame); dt = film.step(dt, { W, S, input, wipe, flow }); mode = film.mode; strokeT = film.stroke; under = film.under && film.cam === 'pov' ? 1 : 0; if (panel.menuOn && xr) { panel.step(real, headL, headQ, true); return; } }
  else {
  if (auto) autopilot(); else if (xr && frame) readXR(frame, dt); else if (!xr) screenInput.read(dt,input,S); if (!auto) { input.popup = wantPop > 0 && S.state === 'prone'; wantPop -= dt; } const paused = panel.menuOn && xr; if (paused) {input.paddle=0;wantPop=0;panel.step(dt,headL,headQ,true);return;}
  if(flow.easy&&mode==='play'){
    input.paddle=.85;input.turn=0;input.sit=false;input.duck=false;input.popup=S.state==='prone'&&S.caught;
  }
  // --- simulate
  input.head = S.state === 'ride' && S.ride.t > .3 ? [eyeW.x - S.pos[0], eyeW.y + .06 - S.pos[1], eyeW.z - S.pos[2]] : null; // where the lip has to miss
  if (mode === 'out') wind(dt);
  acc += dt; const h = 1 / 144; let n = 0; while (acc >= h && n < 8) { acc -= h; n++; if (mode === 'play') { for (const e of S.step(h, input)) { onEvent(e); if (mode !== 'play') break; } } else if (mode === 'out' && flow.phase !== 'glide') S.step(h, input); else W.step(h, S.pos[0], S.z, false); } if (n >= 8) acc = 0;
  if (mode === 'play' && !auto && !flow.easy && S.state !== 'ride') coach();
  if (mode === 'wipe') { flow.t += dt; input.swim = input.paddle;
    for (const e of wipe.step(dt, input)) { const lbl = foam.u.uHit.value;
      if (e === 'impact' || e === 'dunk') { snd.splash(); snd.thud(e === 'impact' ? 1.2 : .8); buzz(1, 450); S.pos = wipe.p.toArray(); burst(26); lbl.set(wipe.p.x, wipe.p.z, 1, 2.6); }
      if (e === 'second') { snd.splash(); snd.thud(1.1); buzz(.9, 600); lbl.set(wipe.p.x, wipe.p.z, 1, 4); }
      if (e === 'air') { snd.hit(.8, 1500, .7, 'bandpass', .4, 500); buzz(.4, 200); }
      if (e === 'reef') { snd.reef(); buzz(1, 300); }
      if (e === 'surface') { snd.gasp(); snd.hit(.8, 1800, .9, 'lowpass', .3, 300); buzz(.6, 160); S.pos = wipe.p.toArray(); burst(16); flow.up = flow.t; lbl.set(wipe.p.x, wipe.p.z, 1, 1.8 + 2.6 * wipe.sev); } }
    S.v = wipe.v.toArray(); S.pos = wipe.p.toArray(); S.X = wipe.p.x; S.z = wipe.p.z; under = wipe.under ? 1 : 0; snd.under(wipe.under ? wipe.power : 0); if (wipe.under && Math.random() < wipe.power * dt * 14) buzz(.3 + .7 * Math.random(), 60 + 90 * Math.random()); if (wipe.under && Math.random() < wipe.power * dt * 2.2) snd.thud(.3 + .5 * Math.random());
    if (flow.up && flow.t > flow.up + .5 && !flow.shown && !auto) showResult(); if ((flow.up && flow.t > flow.up + (auto ? 1.2 : 4.6 + 2.4 * wipe.sev)) || flow.t > 4 + 9 * wipe.k || (!auto && wantPop > 0 && flow.t > 2.5)) { wantPop = 0; flow.t = -99; flow.up = 0; blink(() => { hush(); lineup(); }, 1.8); } }
  if (mode === 'play' && S.state !== 'ride' && (S.pos[0] > 48 || S.pos[0] < -92) && !fade.cb) blink(() => { lineup(); if (!auto) say('Back in the lineup', '', 2); }, 2);
  }
  push();
  sunlight.step(W.t,S.s);
  // --- board
  const N = S.N || [0, 1, 0], hd = S.h, stt = S.state, riding = stt === 'ride', duck = S.duck || 0;
  // During a duck dive, blend the board frame toward horizontal so you knife through the base of the towering wall instead of riding up its vertical face!
  tmp.set(...N).lerp(UP, duck * .86).normalize();
  let X = V3(...hd), tail = [S.X, S.z]; const L = rider.len || 1;
  if (mode !== 'wipe' && W.list.length) { // follow the chord of the surface along the board, so it bridges the curve of the face instead of cutting it
    const w = W.nearest(S.X), rch = .62 * L, step = (sg) => { const a = S.s, t1 = a.TX, t2 = a.TZ, A = t1[0] * t1[0] + t1[1] * t1[1], B = t1[0] * t2[0] + t1[1] * t2[1], C = t2[0] * t2[0] + t2[1] * t2[1] + 1, e = (hd[0] * t1[0] + hd[1] * t1[1]) * sg * rch, f = (hd[0] * t2[0] + hd[1] * t2[1] + hd[2]) * sg * rch, D = A * C - B * B || 1; const lx = S.X + clamp((e * C - f * B) / D, -1.3, 1.3), lz = S.z + clamp((f * A - e * B) / D, -1.3, 1.3); if (sg < 0) tail = [mix(S.X, lx, 1.25), mix(S.z, lz, 1.25)]; return W.at(lx, lz, w).P; };
    const a = step(1), b = step(-1), ch = V3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize();
    if (ch.dot(X) > .6) X.lerp(ch, 1 - duck * .88).normalize();
    const mid = V3((a[0] + b[0]) / 2 - S.pos[0], (a[1] + b[1]) / 2 - S.pos[1], (a[2] + b[2]) / 2 - S.pos[2]).dot(tmp);
    seat += (clamp(mid * (1 - duck), -.02, .16) - seat) * Math.min(1, dt * 14);
  }
  const Z = X.clone().cross(tmp).normalize(), Y = Z.clone().cross(X).normalize(); m4.makeBasis(X, Y, Z);
  const spinMag = Math.abs(S.spin || 0), whipMag = Math.abs(S.tailWhip || 0);
  // Across the face a board runs on its inside rail: the edge nearest the wall is buried and the other one lifts clear. Pointed straight
  // down the wave it lies flat. A turn back down the face lets go of the wall and rolls onto the other rail.
  const steep = Math.acos(clamp(N[1], -1, 1)), wallward = V3(-N[0] * N[1], 1 - N[1] * N[1], -N[2] * N[1]).normalize().dot(Z); // + when the wall is on the surfer's right
  const across = riding ? Math.abs(wallward) ** 1.4 * Math.sign(wallward) * ss(.10, .75, steep) * ss(2.5, 7, S.vr || 0) : 0, against = ss(.08, .5, -(S.lean || 0) * Math.sign(across));
  edge += (across * (1 - against) - edge) * Math.min(1, dt * 7);
  const rollT = riding
    ? clamp(edge * Math.min(.52, steep * .62) + S.lean * .46 + (S.turnRate || 0) * -.065 - (S.tailWhip || 0) * .12, -.86, .86)
    : stt === 'sit'
      ? .03 * Math.sin(tm * 1.1) + (S.spin || 0) * .06
      : (.038 * Math.sin(strokeT * Math.PI * 2) * clamp(input.paddle, 0, 1) + (S.spin || 0) * .04) * (1 - duck * .8);
  bank += (rollT - bank) * Math.min(1, dt * 9);
  // The surfer leans with the board: into the turn that is being steered, and a little toward the wall when running across it. + is right.
  const swayT = riding ? clamp((S.lean || 0) * .50 - (S.turnRate || 0) * .045 + edge * .24, -.66, .66) : 0; sway += (swayT - sway) * Math.min(1, dt * 7);
  const tuck = riding ? Math.max(input.crouch, live ? 0 : S.tuck || 0) : input.crouch;
  // Subtle paddling nose bob in and out of the water (strictly clamped so the nose never pearls!),
  // realistic tail-sink / nose-lift when spinning while sitting, and deep plunge-and-scoop pitch during a duck dive.
  const surfSlope = S.s ? (S.s.TX[1] * hd[0] + S.s.TZ[1] * hd[2]) : 0;
  const paddleSpd = stt === 'prone' ? clamp(Math.hypot(S.v[0], S.v[2]) / 3.4 + input.paddle * .52, 0, 1) * (1 - duck) : 0;
  const proneBob = stt === 'prone'
    ? clamp(.026 - .017 * Math.sin(strokeT * Math.PI * 4) * clamp(input.paddle + .25, 0, 1) + .011 * Math.sin(tm * 2.1) + clamp(surfSlope * .065, -.018, .032), .002, .068)
    : .026;
  const bowDip = stt === 'prone' && duck < .05 ? clamp((.030 - proneBob) / .028, 0, 1) * paddleSpd : 0;
  // Duck-dive pitch arc: knife nose down (-0.44 rad), level off deep under the vortex, then scoop nose up (+0.28 rad) exiting the back
  const duckPhase = S.duckT > 0 ? clamp(S.duckT / 2.2, 0, 1) : 0;
  const duckPitch = duck > 0 ? -Math.sin(duckPhase * Math.PI * 1.85) * .42 * duck : 0;
  const pitch = riding
    ? .036 + clamp(-(S.trim || 0), -.4, 1) * .064 + whipMag * .035
    : stt === 'sit'
      ? .051 + spinMag * .17
      : proneBob * (1 - duck) + duckPitch;
  bq.setFromRotationMatrix(m4)
    .multiply(Q().setFromAxisAngle(V3(0, 1, 0), riding ? -(S.tailSlide || 0) : 0))
    .multiply(Q().setFromAxisAngle(V3(1, 0, 0), bank))
    .multiply(Q().setFromAxisAngle(V3(0, 0, 1), pitch));
  boardRoot.quaternion.slerp(bq, 1 - Math.exp(-dt * 20));
  const maxDive = Math.min(1.65, Math.max(.75, W.b.depth - .45));
  const duckSink = duck * maxDive;
  const lift = seat + (riding ? .009 + Math.abs(bank) * .012 : stt === 'sit' ? -.009 - spinMag * .022 : (.002 - bowDip * .009 + .004 * Math.sin(tm * 2.3)) * (1 - duck));
  boardRoot.position.set(S.pos[0], S.pos[1] - duckSink, S.pos[2]).addScaledVector(Y, lift); boardRoot.visible = true; if (mode === 'wipe') { boardRoot.position.copy(wipe.bp); boardRoot.quaternion.copy(wipe.bq); } rider.cord.visible = rider.cuff.visible = mode !== 'wipe';
  boardRoot.updateMatrixWorld(); U.uBI.value.copy(boardRoot.matrixWorld).invert(); U.uRailSide.value = bank;
  // Disable surface hull cutout while submerged in a duck dive so the wave rolls seamlessly overhead!
  U.uBD.value.set(.99 * L, .245 * (1 + (L - 1) * .25), mode !== 'wipe' && duck < .22 ? 1 : 0, riding ? clamp((S.vr || 0) / 14 + (S.sprayPower || 0) * .45, 0, 1.35) : stt === 'prone' ? .55 * input.paddle * (1 - duck) : .06);
  U.uPaddle.value.set(mode === 'wipe' ? 0 : paddleSpd, strokeT * 6.283, bowDip, mode === 'wipe' || riding ? 0 : spinMag);
  // --- eyes and rig
  const st = S.state, target = st === 'sit' ? .84 : st === 'prone' ? .44 - .16 * duck : st === 'wipe' ? .4 : 0; axis.lerp(tmp.set(0, 1, 0).lerp(Y, st === 'ride' ? live ? .42 : .24 : .15).normalize().addScaledVector(Z, live ? 0 : Math.tan(sway)).normalize(), 1 - Math.exp(-dt * 9)); let ey;
  if (live) { const seated = Math.max(0, 1.52 - pointer.max); ey = st === 'ride' || st === 'out' ? pointer.hy + seated - Math.max(0,.40*input.crouch-(pointer.max-pointer.hy)) : target + (pointer.hy - pointer.max) * (st === 'sit' ? .6 : 1) * 0 + clamp(pointer.hy - (pointer.ref ?? pointer.hy), -.16, .5); if (pointer.st !== st) { pointer.st = st; pointer.ref = pointer.hy; } pointer.ref = mix(pointer.ref, pointer.hy, dt * .35); } else ey = st === 'ride' || st === 'out' ? 1.50 - .42 * tuck : target;
  eye.h += (ey - eye.h) * (1 - Math.exp(-dt * (xr && st === 'ride' ? 9 : 6))); if (xr && st === 'ride' && Math.abs(ey - eye.h) < .12) eye.h = ey;
  let gy; if (st === 'ride') { const down = rigYaw([0, 0, S.wave.dir]), hy = rigYaw([hd[0], 0, hd[2]]), k = S.barrel ? .84 : mix(.58, isXR() ? .45 : .22, S.cut || 0); let d = down - hy; d = Math.atan2(Math.sin(d), Math.cos(d)); gy = hy + d * k; } else gy = rigYaw([hd[0], 0, hd[2]]); if (mode !== 'wipe') { let d = gy - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const yawSp = st === 'ride' ? 1.5 + (isXR() ? 0 : 1.1 * (S.cut || 0)) : 2.8; yaw += clamp(d * (st === 'ride' ? 3.0 : 5.0), -yawSp, yawSp) * dt; }
  eyeW.set(boardRoot.position.x, boardRoot.position.y, boardRoot.position.z).addScaledVector(Y, .03).addScaledVector(axis, eye.h); eye.x += ((st === 'sit' ? -.16 : st === 'prone' ? .12 + .08 * duck : 0) - eye.x) * (1 - Math.exp(-dt * 8)); eyeW.addScaledVector(X, eye.x);
  if (film.on) eyeW.copy(boardRoot.position).add(film.eye);
  // Underwater detection during duck dive: look up through the roaring turquoise wave & whitewater vortex overhead!
  if (mode !== 'wipe') {
    const duckUnder = duck > .32 && eyeW.y < S.pos[1] - .06;
    under = duckUnder ? 1 : 0;
    const duckTurb = duckUnder ? clamp((S.s?.foam || 0) * .55 + ss(.35, .72, S.s?.p || 0) * .45, .04, .68) : 0;
    U.uMurk.value += (duckTurb - U.uMurk.value) * Math.min(1, dt * 10);
    wipe.u.uMurk.value = U.uMurk.value * .75;
    wipe.u.uAir.value = duckUnder ? clamp(.28 + duckTurb * .7, 0, .95) : 0;
    wipe.u.uDim.value = 1;
    wipe.u.uRel.value.set(-hd[0] * 3.5, 1.2, -hd[2] * 3.5);
    wipe.u.uDrift.value.x += dt * 1.4 * duck;
    wipe.group.visible = duckUnder;
    snd.under(duckUnder ? .25 + duckTurb * .55 : 0);
    if (duckUnder && duckTurb > .35 && Math.random() < dt * 8) buzz(.25 + .35 * duckTurb, 45);
  }
  if (mode === 'wipe') { const k = wipe.shake * (wipe.full ? .10 : .03), j = () => (Math.random() - .5) * k; eyeW.copy(wipe.p).add(tmp.set(j(), j(), j())); eye.h = .4; viewQ.copy(wipe.view); bodyQ.slerp(viewQ, 1 - Math.exp(-dt * 7)); fwdW.set(0, 0, -1).applyQuaternion(viewQ); yaw = Math.atan2(-fwdW.x, -fwdW.z);
    if (xr) { rig.quaternion.copy(viewQ).multiply(lookQ.setFromAxisAngle(UP, -(pointer.yaw0 || 0))); rig.position.copy(eyeW).sub(tmp.copy(headL).applyQuaternion(rig.quaternion)); }
    else { rig.quaternion.copy(viewQ); rig.position.copy(eyeW); cam.position.set(0, 0, 0); cam.rotation.set(look.p + j() * .5, look.y + j() * .5, 0, 'YXZ'); } }
  else if (xr) { const y = yaw - (pointer.yaw0 || 0); rig.rotation.set(0, y, 0); tmp.set(pointer.cx, headL.y, pointer.cz).applyAxisAngle(UP, y); if (st !== 'ride') tmp.set(headL.x, headL.y, headL.z).applyAxisAngle(UP, y); rig.position.copy(eyeW).sub(tmp); if (st === 'ride') eyeW.add(tmp.set(headL.x - pointer.cx, 0, headL.z - pointer.cz).applyAxisAngle(UP, y)); fwdW.set(0, 0, -1).applyQuaternion(headQ).applyAxisAngle(UP, y); }
  else { rig.rotation.set(0, 0, 0); rig.position.copy(eyeW); const roll = st === 'ride' ? -S.lean * .10 : 0; { // looking straight down on screen, lean out over the top so your own head and shoulders are in the picture
    const g = yaw + look.y + screenInput.glance; eye.over += (ss(.80, 1.28, -look.p) * (1 - duck) - eye.over) * (1 - Math.exp(-dt * 9)); const k = eye.over; cam.position.set(-Math.sin(g) * .17 * k, .40 * k, -Math.cos(g) * .17 * k); }
    cam.rotation.set(look.p + (st === 'ride' ? -.02 : duck * -.14), yaw + look.y + screenInput.glance, roll, 'YXZ'); fwdW.set(0, 0, -1).applyEuler(cam.rotation);  }
  // --- foam solver: the board carves its own wash into it (wider & brighter on sharp tail whips)
  { const rl = foam.u.uRail.value, rv = foam.u.uRailV.value, wt = S.water || [0, 0, 0], spP = S.sprayPower || 0;
    const foamWash = boardRoot.visible && mode !== 'wipe' && duck < .3 ? (riding ? U.uBD.value.w * .22 + spP * .8 : stt === 'prone' ? .14 * paddleSpd : .05 * spinMag) : 0;
    rl.set(S.X, S.z, foamWash, .30 + .22 * Math.abs(S.lean || 0) + .50 * spP);
    rv.set((S.v[0] - wt[0]) * .10, (S.v[2] - wt[2]) * .10, 1.6 + spP * 1.4, 0);
    if (foam.on && dt > 1e-4) foam.step(R, dt, S.X, S.z, xr);
    const bite = mode === 'wipe' || duck > .2 ? 0 : riding ? ss(1.5, 8, S.vr || 0) * clamp(.50 + .75 * Math.abs(bank) + .3 * spP, 0, 1) : mode === 'out' ? .35 * ss(1, 5, Math.hypot(S.v[0] - wt[0], S.v[2] - wt[2])) : 0;
    if (dt > 1e-4) trail.step(R, dt, tail, S.s, bite, .085 + .05 * Math.abs(bank) + .07 * spP, -Math.sign(bank) * ss(.05, .3, Math.abs(bank)), spP * .75); }
  if (xr || mode === 'wipe') eye.over = 0;
  rider.body.showHead(film.on && film.cam !== 'pov' ? 1 : film.on ? 0 : ss(.25, .75, eye.over));
  // --- body: solved in world axes around the board, so nothing ever twists with the rig
  if (mode === 'wipe') { // limbs go where the water sends them
    bodyRoot.position.copy(eyeW); rig.updateMatrixWorld(); let hs = null; if (film.on) { hs = film.hands; lookQ.copy(film.head); } else if (xr) { hs = {}; for (const h of ['left', 'right']) if (hands[h]) { const a = hands[h]; hs[h] = { p: rig.localToWorld(a.p.clone()).sub(eyeW), q: a.q.clone().premultiply(rig.quaternion), grip: a.grip }; } lookQ.copy(headQ).premultiply(rig.quaternion); } else cam.getWorldQuaternion(lookQ); handsNow = hs;
    bX.set(0, 0, -1).applyQuaternion(bodyQ); bY.set(0, 1, 0).applyQuaternion(bodyQ); bZ.set(1, 0, 0).applyQuaternion(bodyQ); rider.body.bias.value = 0; rider.body.near.value = film.on && film.cam !== 'pov' ? .03 : xr ? .17 : .30; rider.body.pose({ state: 'tumble', X: bX, Y: bY, Z: bZ, O: bO.set(0, 0, 0), eye: V3(), look: lookQ, hands: hs, stand: 1.62, dt, t: tm, power: wipe.up ? .25 : .25 + .75 * wipe.power }); }
  else { bodyRoot.position.copy(boardRoot.position); bX.set(1, 0, 0).applyQuaternion(boardRoot.quaternion); bY.set(0, 1, 0).applyQuaternion(boardRoot.quaternion); bZ.set(0, 0, 1).applyQuaternion(boardRoot.quaternion); const bst = st === 'wipe' ? 'ride' : st, deck = bst === 'ride' || bst === 'out' ? .062 : .055; bO.copy(bY).multiplyScalar(deck); strokeT += dt * (.15 + input.paddle * (1 - duck) * .95); const rel = eyeW.clone().sub(bodyRoot.position); let hs = null;
    if (film.on) { hs = film.hands; lookQ.copy(film.head); } else if (xr) { rig.updateMatrixWorld(); lookQ.copy(headQ).premultiply(rig.quaternion); hs = {}; const cv = v => rig.localToWorld(v.clone()).sub(bodyRoot.position); for (const h of ['left', 'right']) if (hands[h]) { const a = hands[h], o = hs[h] = { p: cv(a.p), q: a.q.clone().premultiply(rig.quaternion), grip: a.grip }; if (a.j) { o.j = {}; for (const n in a.j) o.j[n] = { p: cv(a.j[n].p) }; } } } else lookQ.setFromEuler(cam.rotation); handsNow = hs; standNow = film.on ? film.stand : xr ? clamp(Math.max(pointer.max, 1.5), 1.45, 1.9) : 1.62;
    rider.body.bias.value = .008; rider.body.near.value = .035; rider.pose({ state: bst === 'out' ? 'ride' : bst, X: bX, Y: bY, Z: bZ, O: bO, eye: rel, look: lookQ, hands: hs, goofy: cfg.stance === 'goofy', crouch: Math.min(tuck, 1.2), stand: standNow, dt, t: tm, loose: mode === 'out' ? ss(0, 1.1, flow.t) : 0, settle: mode === 'out' && flow.phase === 'sit' ? clamp((flow.t - flow.sat) / SETTLE, 0, 1) : 1, stroke: strokeT, length: L, trim: S.trim, lean: S.lean || 0, spin: S.spin || 0, paddle: input.paddle, duck, tailWhip: S.tailWhip || 0 }); }
  sun.target.position.copy(boardRoot.position).addScaledVector(UP, .5); sun.position.copy(sun.target.position).addScaledVector(U.uSunDir.value, 4.5); sun.target.updateMatrixWorld();
  // --- tail-whip spray fan, rail spray, and paddling/spinning splashes
  carveSndT = Math.max(0, carveSndT - dt);
  const sp = S.vr || 0;
  if (st === 'ride' && mode === 'play' && dt > 1e-4) {
    const tr = Math.abs(S.turnRate || 0), spP = S.sprayPower || 0, whip = Math.abs(S.tailWhip || 0);
    const q = clamp(Math.max((tr - .42) * .48 + Math.abs(S.slip) * .08, spP) * clamp(sp / 9, 0, 1), 0, 1);
    const side = -Math.sign(bank || (S.tailWhip ? -S.tailWhip : 1)), J = () => Math.random() - .5;
    throwSpray(dt, q, whip, side, sp);
    if (q > .08 && whip > .48 && carveSndT <= 0) { snd.carve(whip,side); carveSndT = .55; }
    if (tr > 1.5 && Math.random() < .28) buzz(clamp(tr / 8 + whip * .3, .1, .55), 45); if (S.foamT > 0) buzz(.6, 50);
  }
  // Subtle paddle hand & opposite-hand spin splashes on screen (thrown backward relative to board heading!)
  if (st !== 'ride' && !xr && duck < .2) {
    if (input.paddle > .3 && Math.random() < dt * 6) {
      const e = Math.random() < .5 ? 1 : -1, o = bX.clone().multiplyScalar(.32).addScaledVector(bZ, .34 * e).add(boardRoot.position);
      splash.emit(o.x, o.y + .18, o.z, S.v[0] * .4 - bX.x * 1.1, .22, S.v[2] * .4 - bX.z * 1.1, .16, .26, .45, .65, 0, .4, 0);
    }
    if (spinMag > .15 && Math.random() < dt * 11 * spinMag) {
      const sgn = Math.sign(S.spin || 1);
      for (const sideS of [-1, 1]) {
        const pushDir = -sideS * sgn;
        const o = bX.clone().multiplyScalar(.16 + pushDir * .16).addScaledVector(bZ, .36 * sideS).add(boardRoot.position);
        splash.emit(o.x, o.y + .06, o.z, S.v[0] * .4 + bX.x * pushDir * .9 + (Math.random() - .5) * .4, .35 + Math.random() * .45, S.v[2] * .4 + bX.z * pushDir * .9 + (Math.random() - .5) * .4, .05, .22, .42, .68, 3, 7.5);
      }
    }
  }
  if (!film.on) film.record({ W, S, input, mode, flow, wipe, stroke: strokeT, eye: tmp.copy(eyeW).sub(boardRoot.position), head: lookQ, hands: handsNow, stand: standNow, under, murk: U.uMurk.value, key: rideKey() });
  else placeCamera(real, xr);
  { const can = film.ready(rideKey(), S.state === 'ride' && mode === 'play') && mode !== 'menu'; if (can !== canReplay) document.body.classList.toggle('canReplay', canReplay = can); }
  ocean.solve(R, eyeW); splash.step(dt); world.step(tm, W, S.pos[0], S.pos[2], !!under, dt); cast.step(rider.body, bodyRoot.position, world.boats, cam.getWorldPosition(eyeAt));
  { const solid = mode === 'wipe' && wipe.u.uMurk.value > .955; ocean.mesh.visible = !solid; air.group.visible = !under; if (!solid && dt > 1e-4) air.step(R, dt, W.list[hero], hero, foam, { half: xr, ...thrown(W.list[hero]) }); } // nothing beyond the foam can be seen, so do not draw it
  // --- sound
  U.uUnder.value = under;
  if(snd.c && !quiet) {
    // The rig carries the wipeout rotation. Include head roll in the listener.
    const orientation=xr ? lookQ.copy(rig.quaternion).multiply(headQ) : cam.getWorldQuaternion(lookQ);
    const up=tmp.copy(UP).applyQuaternion(orientation).toArray();
    fwdW.set(0,0,-1).applyQuaternion(orientation);
    // A long lens brings the sound closer along with the picture.
    const ear=film.on?bO.copy(eyeW).sub(boardRoot.position).clampLength(0,38).add(boardRoot.position):eyeW;
    snd.step({W,S,spot:cfg.spot,h:ear.toArray(),f:fwdW.toArray(),up,under:!!under,
      wipe:mode==='wipe',bank,bow:bowDip,stroke:strokeT,paddle:input.paddle,
      spinPhase:rider.body.spinPhase,drag:riding?Math.max(input.stall,-input.trim):0});
  }
  // --- comfort, fade, panel
  vig += ((cfg.comfort && live && mode === 'wipe' ? .85 * wipe.power : cfg.comfort && live && st === 'ride' ? clamp(Math.abs(yaw - (vig.y || yaw)) * 0 + (R.lastYaw !== undefined ? Math.abs(yaw - R.lastYaw) / dt * .9 : 0) + Math.max(0, -S.v[1] - 3) * .12, 0, .85) : 0) - vig) * Math.min(1, real * 5); R.lastYaw = yaw; veilU.f.value = fade.v; veilU.v.value = vig; panel.step(real, headL, headQ, xr);
}
// Water leaves the rail as a sheet that keeps its shape for a moment: neighbouring drops start with nearly the same velocity, and the
const thrown = w => ({ rise: splashRise(w.hollow, w.H, W.b.depth, W.b.slab), pace: W.c });
// parcels are spread along the path the board covered since the last frame. droplets.js does the rest.
function throwSpray(dt, q, whip, side, sp) {
  const L = rider.len || 1, J = () => Math.random() - .5, B = boardRoot.position, put = (o, v, back, r, size, thick, life) => { const t = Math.random() * dt * back; air.emit(o.x - S.v[0] * t, o.y - S.v[1] * t, o.z - S.v[2] * t, v.x, v.y, v.z, r, size, thick, life); };
  const count = rate => { const n = rate * dt * (LITE ? .4 : 1); return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); }, o = V3(), v = V3();
  // turning: a fan off the tail and the outside rail
  if (q > .08) for (let i = 0, n = count((500 + 1500 * whip) * q); i < n; i++) {
    const u = Math.random(), wave = .72 + .28 * Math.sin(tm * 23 + u * 9), pw = wave * (.55 + .45 * Math.sqrt(Math.random()));
    o.copy(B).addScaledVector(bX, (-.30 - u * .62) * L).addScaledVector(bZ, .23 * (1 - u * .55) * side).addScaledVector(bY, .02);
    v.set(S.v[0], S.v[1], S.v[2]).multiplyScalar(.46).addScaledVector(bZ, side * (2.4 + 6.2 * q + 2.6 * whip * u) * pw).addScaledVector(bX, (-1.2 - 2.6 * q - 1.4 * whip) * pw).addScaledVector(bY, (1.7 + 4.8 * q + 2.6 * whip * (.4 + .6 * u)) * pw);
    v.x += J() * .7; v.y += J() * .6; v.z += J() * .7; const g = Math.random();
    put(o, v, 1, .0009 + .008 * g * g * g, .022 + .05 * Math.random(), .5 + 1.1 * q, 2.4);
  }
  // running on the rail: the buried edge peels a thin curl of water off the face, thrown down and away from the wall
  const run = Math.abs(edge) * ss(4, 12, sp) * (1 - q * .7), low = -Math.sign(edge);
  for (let i = 0, n = count(420 * run); i < n; i++) {
    const u = Math.random(); o.copy(B).addScaledVector(bX, (.18 - u * .98) * L).addScaledVector(bZ, .225 * (1 - .5 * Math.max(0, u - .6)) * -low).addScaledVector(bY, .035);
    const k = (.5 + .5 * Math.random()) * (.5 + .5 * u); v.set(S.v[0], S.v[1], S.v[2]).multiplyScalar(.62).addScaledVector(bY, (1.0 + .17 * sp) * k).addScaledVector(bZ, low * (.4 + .10 * sp) * k).addScaledVector(bX, -.10 * sp * k);
    v.x += J() * .5; v.y += J() * .4; v.z += J() * .5; const g = Math.random(); put(o, v, 1, .0005 + .004 * g * g * g, .012 + .024 * Math.random(), .28 + .5 * Math.random(), 1.3);
  }
}
// ---------- replay ----------
function placeCamera(dt, xr) {
  if (film.cam === 'pov') {
    U.uMurk.value = film.under ? film.murk : 0; wipe.u.uMurk.value = U.uMurk.value; wipe.u.uAir.value = film.under ? .8 : 0; wipe.group.visible = film.under; film.pos.copy(eyeW); film.look.set(0, 0, -1).applyQuaternion(film.head).add(eyeW); film.up = UP; film.lens = 68; film.cutAt = film.fresh; film.fresh = false; film.direct(xr);
  } else {
    U.uMurk.value = 0; wipe.group.visible = false;
    if (!look.held) { look.y = 0; look.p = 0; } if (film.fresh) look.held = false; else if (screenInput.drag) look.held = true;
    film.frame({ W, S, wipe, board: boardRoot.position, X: bX, Y: mode === 'wipe' ? UP : bY, boats: world.boats.children.filter(o => o.visible || !cfg.crowd), aspect: cam.aspect || 1.6, t: tm, dt, xr, drag: look, length: rider.len || 1 });
    under = film.wet ? 2 : 0; snd.under(film.wet ? .4 : 0); // 2: a camera in clear water, 1: the surfer's own eyes
  }
  eyeW.copy(film.pos);
  if (xr) { // no lenses and no turning in a headset: a cut faces the surfer, and after that the head is free
    if (film.cutAt) { const d = film.look.clone().sub(film.pos), e = new THREE.Euler().setFromQuaternion(headQ, 'YXZ'); film.yaw = Math.atan2(-d.x, -d.z) - e.y; }
    rig.rotation.set(0, film.yaw || 0, 0); rig.position.copy(film.pos).sub(tmp.copy(headL).applyAxisAngle(UP, film.yaw || 0)); return;
  }
  rig.rotation.set(0, 0, 0); rig.position.copy(film.pos); cam.position.set(0, 0, 0);
  if (film.cam === 'pov') cam.quaternion.copy(film.head); else { m4.lookAt(film.pos, film.look, film.up); cam.quaternion.setFromRotationMatrix(m4); }
  const f = film.cam === 'pov' ? innerWidth < innerHeight ? 84 : 68 : film.lens; if (Math.abs(cam.fov - f) > .01) { cam.fov = f; cam.updateProjectionMatrix(); }
  if (!quiet) filmBar.sync();
}
// Jump to another moment. The water has a memory, so run up to it for a couple of seconds first.
function seekFilm(t, warm) {
  foam.reset(); trail.reset(); air.reset(); film.fresh = true; const { playing, rate } = film; film.t = warm ? Math.max(0, t - 2.2) : t; if (!warm) return;
  quiet = true; film.playing = true; film.rate = 1; for (let i = 0; i < 90 && film.t < t - 1e-3; i++) frameStep(Math.min(1 / 30, t - film.t)); film.playing = playing; film.rate = rate; film.fresh = true; quiet = false;
}
function openFilm() {
  if (film.on || fade.cb) return; const from = $('#ui').classList.contains('off') ? 'water' : 'menu'; if (from === 'menu') { startSound(); $('#ui').classList.add('off'); }
  hush(); blink(() => {
    film.start(from); lineup(); world.setBreak(W.b, film.last.dir, cfg.crowd); look.y = look.p = 0; look.held = false; eye.over = 0; document.body.classList.remove('canReplay'); canReplay = false; document.body.classList.add('replaying');
    if (isXR()) say('Replay', 'A or X: next camera · Trigger: pause · B or Y: leave', 5);
  }, 5);
}
function closeFilm() {
  if (!film.on || fade.cb) return; blink(() => { film.stop(); hush(); document.body.classList.remove('replaying'); under = 0; lineup(); if (film.from === 'menu') toMenu(); else resize(); }, 5);
}
// In a headset the buttons run the replay. The surfer's own arms and stance come from the recording.
function watchXR(frame) {
  const vp = frame.getViewerPose(R.xr.getReferenceSpace()); if (!vp) return; const { position: p, orientation: o } = vp.transform; headL.set(p.x, p.y, p.z); headQ.set(o.x, o.y, o.z, o.w);
  for (const [i, k] of ctl.entries()) { const b = k.src?.gamepad?.buttons; k.line.visible = false; if (!b) continue;
    if (pressed('ra' + i, b[4]?.pressed)) { let j = CAMERAS.findIndex(q => q[0] === film.pick); do j = (j + 1) % CAMERAS.length; while (['top', 'nose'].includes(CAMERAS[j][0])); film.choose(CAMERAS[j][0]); say(CAMERAS[j][1], CAMERAS[j][2], 2); }
    if (pressed('rt' + i, b[0]?.pressed)) filmBar.toggle(); if (pressed('rg' + i, b[1]?.pressed)) filmBar.slower(); if (pressed('rb' + i, b[5]?.pressed)) closeFilm(); }
}
function push() { // hand the wave field to the GPU
  U.uT.value = W.t; let best = -1; W.list.forEach((w, i) => { U.uW0.value[i].set(w.x, w.zb, w.H, w.dir); U.uW1.value[i].set(w.S, w.hollow, w.zEnd, w.seed); U.uW2.value[i].set(w.fade, w.vp, W.c, w.spit); U.uW3.value[i].set(Math.sqrt(9.81 * w.H) / w.vp, W.t * Math.sqrt(9.81 / w.H) + w.seed, w.z0, W.b.wedge || 0); const q = (S.wave === w && S.state === 'ride' ? 9 : 0) + w.S * w.fade - Math.abs(w.x - S.pos[0]) * .004; if (q > best) { best = q; hero = i; } }); ocean.layout(S.pos[0], S.pos[2], W);
}
function coach() {
  const w = W.list.filter(w => w.x < S.pos[0] + w.H).sort((a, b) => b.x - a.x)[0];
  if (!w || msg) return;
  const ta = (S.pos[0] - w.x - w.H * .5) / W.c, facingShore = S.h[0] > .42, vr = isXR(), pHere = W.phase(w, S.z);
  if (ta < 16 && ta > 9 && !flow.told['s' + w.id]) {
    flow.told['s' + w.id] = 1;
    say(`${face(w.H).m} m (${face(w.H).ft} ft) set on the horizon`, facingShore ? 'Get ready to paddle in' : (vr ? 'Paddle out to meet it, or sweep opposite hands to spin around' : K('Hold W to charge out, or A / D to spin around', 'Paddle out or slide to spin')), 3.2);
  }
  if (ta < 3.0 && ta > .4 && !facingShore && !S.duckT && pHere > .36 && !flow.told['d' + w.id]) {
    flow.told['d' + w.id] = 1;
    say('Lip pitching — Duck dive!', vr ? 'Push both hands forward & down (or squeeze triggers) to dive under!' : K('Press C now to duck dive or get thrown over the falls!', 'Tap Duck now to dive under the lip!'), 2.4);
    buzz(.55, 130);
  } else if (ta < 8.5 && ta > 3.4 && !facingShore && !flow.told['t' + w.id]) {
    flow.told['t' + w.id] = 1;
    say('Spin or charge it!', vr ? 'Sweep opposite hands to catch it, or paddle out & duck dive under' : K('A / D spins to catch · or keep paddling & press C to duck dive', 'Slide to spin · or charge out & tap Duck'), 2.8);
    buzz(.35, 110);
  }
  if (ta < 6 && ta > 1.5 && facingShore && S.state === 'sit' && !flow.told['p' + w.id]) {
    flow.told['p' + w.id] = 1;
    say('Go! Paddle!', vr ? 'Lean down over the board and stroke' : K('Hold W', 'Hold Paddle'), 2.5);
    buzz(.5, 150);
  }
}
// ---------- XR session ----------
let session = null; async function enterVR() {
  try { startSound(); session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'layers'] }); } catch (e) { snd.stop(); $('#note').textContent = 'The headset refused the session: ' + e.message; return; }
  R.xr.setFramebufferScaleFactor(cfg.sharp ? 1.0 : .8); await R.xr.setSession(session); R.xr.setFoveation(.7); try { const r = session.supportedFrameRates; if (r && r.includes(72)) await session.updateTargetFrameRate(72); } catch { }
  pointer.init = false; pointer.st=null;pointer.ref=undefined; perf.n = perf.slow = perf.lvl = 0; thin(0); auto = false; $('#ui').classList.add('off'); await setup(); toggleMenu(false); intro(); session.addEventListener('end', () => { session = null; air.thin(1, 1); toMenu(); });
}
function toMenu() { const filmed=film.on;film.stop();document.body.classList.remove('replaying');auto=true;watching=false;if(filmed)lineup(); // a replay leaves only half a surfer behind
 
  document.body.classList.remove('watching');$('#quit').textContent='Leave the water';
  $('#liveSound').hidePopover?.();snd.stop();
   fade.cb=null;fade.to=0; document.body.classList.remove('playing'); $('#ui').classList.remove('off'); toggleMenu(false); hush(); setup(); resize(); } function quit() { if (session) session.end(); else toMenu(); }
async function playFlat() { startSound(); auto = false;fade.cb=null;fade.to=0;resize(); saveCfg(); $('#ui').classList.add('off'); document.body.classList.add('playing'); await setup(); intro(); }
// Headset headroom: if frames run long, first blur the periphery more, then lower resolution and thin the spray. One second of misses is enough to act.
// Rows are parcels of spray and single drops, as fractions of the full counts.
const LOAD = LITE ? [[1, .8, .6, .4], [.7, .5, .3, .15]] : [[.8, .65, .45, .3], [.6, .45, .3, .15]];
const thin = l => air.thin(LOAD[0][l], LOAD[1][l]);
const perf = { n: 0, slow: 0, lvl: 0 }; function watch(dt, frame) { if (!isXR()) return; if (perf.lvl > 1 && frame) { const p = frame.getViewerPose(R.xr.getReferenceSpace()); for (const v of p?.views || []) try { v.requestViewportScale?.(perf.lvl > 2 ? .72 : .85); } catch { } } perf.n++; if (dt > .0165) perf.slow++; if (perf.n >= 72) { const f = perf.slow / perf.n; if (f > .12 && perf.lvl < 3) { perf.lvl++; R.xr.setFoveation([.7, 1, 1, 1][perf.lvl]); thin(perf.lvl); } perf.n = perf.slow = 0; } }
function resize() { if (isXR()) return; const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = cover()?(w<h?83:55):w<h?84:68;
  if(cover()&&w<h)cam.setViewOffset(w,h,0,h*.29,w,h);
  else cam.clearViewOffset();
  cam.updateProjectionMatrix(); } addEventListener('resize', resize);
let last = 0; function loop(t, frame) { const dt = clamp((t - last) / 1000, .001, .05); last = t; watch(dt, frame); frameStep(dt, frame); R.render(scene, cam); }
// ---------- page UI ----------
function buildUI() {
  soundControls($('#liveSound'),cfg,changeVolume,'live');
  soundControls($('#sound'),cfg,changeVolume,'o');
  menu(cfg,(k,v)=>{
    if(cfg[k]===v)return;
    const active=document.activeElement;
    const id=active?.id||active?.parentElement?.id;
    const index=active?.parentElement?Array.from(active.parentElement.children).indexOf(active):-1;
    cfg[k]=v;fitSize();saveCfg();buildUI();
    const el=document.getElementById(id);
    (el?.matches('select,button')?el:el?.children[index])?.focus({preventScroll:true});
    if(['spot','time','clouds','wind','size','dir','crowd'].includes(k))setup().catch(loadError);
    else if(['surfer','skin','dye'].includes(k))dress().catch(loadError);
  });
}
function loadError(e){
  console.error(e);
  $('#note').textContent='Could not load this break. '+e.message;
}
async function boot() {
  // Adjusting a slider with arrow keys or dismissing the mixer with Esc
  // should not turn the board or leave the current ride.
  $('#liveSound').addEventListener('keydown',e=>{
    if(e.key.startsWith('Arrow')||e.key==='Escape'||e.code==='Space') e.stopPropagation();
  });
  const sounds=prepareAudio();
  resize(); const [buf, water, lace, ww, cau, spl, shr, boil, simB, e] = await Promise.all([fetch('assets/wave.bin').then(r => r.arrayBuffer()).then(b => (tick(), b)), tex('water.png'), tex('lace.webp'), tex('whitewater.webp'), tex('caustic.webp'), tex('splash.webp', { clamp: 1 }), tex('shred.webp', { clamp: 1 }), loadBoil(), fetch('assets/splash.bin').then(r => r.arrayBuffer()).then(a => (tick(), a)), loadEnv(BREAKS[cfg.spot].env,BREAKS[cfg.spot].land), loadReef(BREAKS[cfg.spot].floor || cfg.spot), rider.load(tex, cfg.surfer).then(tick),loadRipples(),tex('grove.webp',{srgb:1,an:4}).then(t=>U.tGrove.value=t)]);
  setTable(buf); [U.tA.value, U.tB.value, U.tC.value] = waveTextures(buf); U.tN.value = water; U.tLace.value = lace; U.tWW.value = ww; U.tCau.value = cau; U.tSplash.value = spl; U.tShred.value = shr; U.tBoil.value = boil; U.tSim.value = simTexture(simB); bodyRoot.add(rider.group, rider.cord, rider.cuff); cast.shoot(R, world.boats.children); buildUI(); await setup(); audioBank=await sounds; $('#load').classList.add('off'); $('#ui').classList.remove('off');
  const vr = $('#vr'), ok = await navigator.xr?.isSessionSupported?.('immersive-vr').catch(() => false); if (ok) vr.onclick = enterVR; else { vr.disabled = true; $('#note').textContent = 'For VR, open this page in the Meta Quest Browser.'; } $('#watch').onclick=async()=>{
    startSound();watching=true;resize();hush();$('#ui').classList.add('off');
    document.body.classList.add('watching');$('#quit').textContent='Back to menu';
    await setup();W.list.forEach(w=>w.x+=90-4*W.c);
  };
  $('#again').onclick = $('#lastRide').onclick = openFilm; $('#flat').onclick = playFlat; $('#quit').onclick = quit;
  if (!args.has('test')) R.setAnimationLoop(loop); else { fade.v = 0; if (LITE) thin(0); window.G = { ocean, snd, world, wipe, frameStep, render: () => R.render(scene, cam), get S() { return S; }, get W() { return W; }, cfg, setAuto: v => auto = v, look, input, R, scene, cam, keys, playFlat, panel, cycle, rider, boardRoot, bodyRoot, splash, air, foam, trail, hands, toggleMenu, get mode() { return mode; }, film, openFilm, closeFilm, seekFilm, enterVR, loop, get msg() { return msg; }, U, lineup, setup, onEvent, rig, pointer }; }
  document.documentElement.dataset.ready = 1;
}
boot().catch(e => { console.error(e); $('#load p').textContent = 'Could not start: ' + e.message; });
