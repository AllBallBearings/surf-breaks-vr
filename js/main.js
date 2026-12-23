import * as THREE from 'three';
import { NW, setTable, Waves, Surfer, clamp, ss, mix } from './sim.js';
import { BREAKS, SIZE_NAMES, ASSIST_NAMES } from './breaks.js';
import { Ocean, waveTextures } from './ocean.js';
import { WaveSpray, Splash } from './spray.js';
import { World } from './world.js';
import { Rider, SKINS } from './rider.js';
import { Sound } from './audio.js';
import { Panel } from './hud.js';
const $ = q => document.querySelector(q), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V3(0, 1, 0), args = new URLSearchParams(location.search);
// ---------- settings ----------
export const cfg = { spot: 'teahupoo', size: 1, dir: 'natural', assist: 0, stance: 'regular', comfort: true, skin: 1, sharp: 1 };
try { Object.assign(cfg, JSON.parse(localStorage.getItem('havae') || '{}')); } catch { } if (!BREAKS[cfg.spot]) cfg.spot = 'teahupoo';
for (const k in cfg) if (args.has(k)) cfg[k] = typeof cfg[k] === 'number' ? +args.get(k) : args.get(k);
const saveCfg = () => { try { localStorage.setItem('havae', JSON.stringify(cfg)); } catch { } };
const ENV = { tahiti: { az: -128, el: 41, sun: [3.35, 3.10, 2.55], hor: [.90, 1.02, 1.22], zen: [.16, .32, .68], top: 25, haze: 0 }, oahu: { az: 150, el: 17, sun: [3.7, 2.75, 1.65], hor: [1.18, 1.10, 1.10], zen: [.15, .28, .54], top: 6.6, haze: .06 } };
// ---------- renderer ----------
// one filmic curve for everything, custom shaders and standard materials alike
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', 'vec3 CustomToneMapping( vec3 c ) { c*=toneMappingExposure*.60; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return clamp(c,0.,1.); }');
const R = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: args.has('test') });
R.toneMapping = THREE.CustomToneMapping; R.setPixelRatio(Math.min(devicePixelRatio, args.has('test') ? 1 : 1.75)); R.xr.enabled = true; R.xr.setReferenceSpaceType('local-floor'); R.info.autoReset = true;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(78, 1, .06, 6500), rig = new THREE.Group(); rig.add(cam); scene.add(rig);
const T = { value: null }, U = { tA: { value: null }, tB: { value: null }, tC: { value: null }, tN: { value: null }, tFoam: { value: null }, tReef: { value: null }, tCau: { value: null }, tSky: T, tSpray: { value: null }, uT: { value: 0 }, uUnder: { value: 0 }, uW0: { value: [] }, uW1: { value: [] }, uW2: { value: [] }, uReef: { value: new THREE.Vector4() }, uTint: { value: V3(1, 1, 1) }, uSunDir: { value: V3() }, uSunCol: { value: V3() }, uHor: { value: V3() }, uZen: { value: V3() } };
for (let i = 0; i < NW; i++) for (const k of ['uW0', 'uW1', 'uW2']) U[k].value.push(new THREE.Vector4());
const sun = new THREE.DirectionalLight('#fff', 3); scene.add(sun, sun.target);
const ocean = new Ocean(U), world = new World(U), rider = new Rider(U), spray = new WaveSpray(U), splash = new Splash(U), snd = new Sound(), panel = new Panel();
scene.add(ocean.mesh, world.group, spray.mesh, splash.mesh); rig.add(rider.arms, panel.mesh); const boardRoot = new THREE.Group(); boardRoot.add(rider.board, rider.body); scene.add(boardRoot);
// fade + comfort vignette, glued to the eyes
const veil = new THREE.Mesh(new THREE.SphereGeometry(.3, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, uniforms: { f: { value: 1 }, v: { value: 0 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float f,v;varying vec3 p;void main(){float c=-normalize(p).z;float a=max(f,v*smoothstep(.90,.62,c));if(a<.004)discard;gl_FragColor=vec4(.004,.012,.016,a);}' })); veil.renderOrder = 99; veil.frustumCulled = false; cam.add(veil); const veilU = veil.material.uniforms;
// ---------- loading ----------
let loaded = 0; const total = 11, tick = () => { loaded++; const b = $('#bar i'); if (b) b.style.width = loaded / total * 100 + '%'; };
const TL = new THREE.TextureLoader(), tex = async (n, o = {}) => { const t = await TL.loadAsync('assets/' + n); t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = o.an || 1; if (o.data) { t.flipY = false; } tick(); return t; };
const envCache = {}; let env = null;
async function loadEnv(n) { if (envCache[n]) return envCache[n]; const e = ENV[n], [sky, mtn, shore] = await Promise.all([tex(`sky_${n}.webp`, { srgb: 1, clamp: 1 }), tex(`mtn_${n}.webp`, { srgb: 1, clamp: 1, an: 4 }), tex(`shore_${n}.webp`, { srgb: 1, clamp: 1, an: 4 })]); return envCache[n] = { ...e, sky, mtn, shore }; }
function applyEnv(e) {
  env = e; T.value = e.sky; world.mtn.tP.value = e.mtn; world.sho.tP.value = e.shore; world.mtn.uHaze.value = e.haze; const top = Math.tan(e.top * Math.PI / 180) * 3500; world.mtnMesh.scale.y = top * (e.top < 10 ? 1 : 1); world.mtnMesh.position.y = -2;
  const a = e.az * Math.PI / 180, l = e.el * Math.PI / 180; U.uSunDir.value.set(Math.cos(l) * Math.cos(a), Math.sin(l), Math.cos(l) * Math.sin(a)); U.uSunCol.value.set(...e.sun); U.uHor.value.set(...e.hor); U.uZen.value.set(...e.zen); const m = Math.max(...e.sun); sun.color.setRGB(e.sun[0] / m, e.sun[1] / m, e.sun[2] / m); sun.intensity = m * 1.05;
  // image-based light for board and body: this sky above, deep water below
  const P = new THREE.PMREMGenerator(R), s = new THREE.Scene(), b = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: U, toneMapped: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}', fragmentShader: `uniform sampler2D tSky;uniform vec3 uHor,uZen;varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=textureLod(tSky,vec2(atan(n.z,n.x)*.15915494,pow(asin(clamp(n.y,0.,1.))*.63661977,.76923)),3.).rgb*2.;c=mix(vec3(.02,.13,.17)*2.,c,smoothstep(-.12,.02,n.y));gl_FragColor=vec4(c,1.);}` })); s.add(b); scene.environment?.dispose?.(); scene.environment = P.fromScene(s, 0, .1, 100).texture; scene.environmentIntensity = .85; P.dispose();
}
// ---------- game ----------
let W, S, mode = 'menu', auto = true, hero = 0, tm = 0, msg = null, flow = { t: 0 }, yaw = 0, look = { y: 0, p: -.08 }, stats = { rides: 0, barrel: 0, speed: 0, score: 0 }; try { Object.assign(stats, JSON.parse(localStorage.getItem('havae-best') || '{}')); } catch { }
const eye = { h: .8 }, axis = V3(0, 1, 0), pointer = { sx: 0, stand: 1.6, max: 0, cx: 0, cz: 0, low: 9, hy: 1.6, hv: 0 }, input = { paddle: 0, turn: 0, popup: false, lean: 0, crouch: 0, stall: 0, hit: false, keepProne: false }, keys = {}; let wantPop = 0, hitT = 0, under = 0, shake = 0;
const touch = matchMedia('(pointer:coarse)').matches, K = (k, t) => touch ? t : k;
const say = (big, small = '', dur = 4) => { msg = { big, small, t: dur }; panel.message(big, small); const e = $('#say'); e.innerHTML = ''; const b = document.createElement('b'); b.textContent = big; const s = document.createElement('span'); s.textContent = small; e.append(b, s); e.classList.add('on'); };
const hush = () => { msg = null; panel.clear(); $('#say').classList.remove('on'); };
async function setup(fresh = true) { const b = BREAKS[cfg.spot]; const e = await loadEnv(b.env); if (env !== e) applyEnv(e); lineup(); rider.look(b, b.sections === 'drop' ? 1.32 : 1); rider.skin.color.set(SKINS[cfg.skin]); U.uTint.value.set(...b.tint); }
function lineup() { W = new Waves(cfg.spot, cfg.size, cfg.dir); S = new Surfer(W, auto ? 0 : cfg.assist); const d = W.dir; S.h = [Math.cos(2.35), 0, -Math.sin(2.35) * d]; yaw = rigYaw(S.h); look.y = 0; look.p = -.06; world.setBreak(W.b, d); U.uReef.value.set(W.b.depth, W.b.lagoon, W.zEnd, d); rider.trail.length = 0; mode = 'play'; flow = { t: 0, told: {} }; input.paddle = 0; under = 0; if (auto) W.list.forEach((w, i) => w.x += 60); }
const rigYaw = h => Math.atan2(-h[0], -h[2]); // yaw that points the camera's -Z along h
let fade = { v: 1, to: 0, cb: null, sp: 1.2 }; const blink = (cb, sp = 5) => { fade.to = 1; fade.cb = cb; fade.sp = sp; };
const isXR = () => R.xr.isPresenting;
function onEvent(e) {
  const [k, a] = e.split(':'), vr = isXR();
  if (k === 'prone') { const go = () => { S.h = [1, 0, 0]; yaw = rigYaw(S.h); look.y = 0; pointer.low = 9; }; vr ? blink(go, 7) : go(); if (!auto) say('Paddle', vr ? 'Long strokes, both arms. Pull the water back past your hips.' : K('Keep holding W', 'Keep holding Paddle'), 2.5); }
  if (k === 'caught' && !auto) { say('Stand up!', vr ? 'Push up and jump to your feet, or press A' : K('Space', 'Tap Stand'), 1.6); buzz(.8, 120); }
  if (k === 'ride') { snd.hit(.8, 900, .5); if (!auto) hush(); pointer.cx = pointer.hx; pointer.cz = pointer.hz; }
  if (k === 'barrel' && !auto) buzz(.5, 300);
  if (k === 'exit') { snd.spit(); buzz(1, 350); if (!auto) say('Spat out', `${a} seconds in the barrel`, 2.4); }
  if (k === 'missed' && !auto) say('Missed it', 'Paddle earlier and harder. Another one is coming.', 3);
  if (k === 'wipe') { S.set('wipe'); flow.t = 0; mode = 'wipe'; snd.splash(); buzz(1, 700); burst(60); flow.why = a; result(false); }
  if (k === 'done') { S.set('out'); flow.t = 0; mode = 'out'; result(true); }
}
function result(made) { const r = S.ride; if (auto || !r) return; const sc = Math.round(r.score * (made ? 1 : .6)), km = Math.round(r.top * 3.6), rec = r.barrel > stats.barrel && r.barrel > .5; stats.rides++; stats.barrel = Math.max(stats.barrel, r.barrel); stats.speed = Math.max(stats.speed, km); stats.score = Math.max(stats.score, sc); try { localStorage.setItem('havae-best', JSON.stringify(stats)); } catch { } flow.res = [made ? (rec ? 'Longest barrel yet' : r.barrel > 6 ? 'Wave of the day' : 'Made it') : 'Held down', [[r.H.toFixed(1) + ' m', 'face'], [r.barrel.toFixed(1) + ' s', 'barrel'], [km + ' km/h', 'top speed'], [String(sc), 'score']], made ? `Best barrel ${stats.barrel.toFixed(1)} s · best score ${stats.score}` : flow.why]; flow.shown = false; }
function showResult() { const [h, rows, foot] = flow.res; panel.result(h, rows, foot); const e = $('#say'); e.innerHTML = ''; const b = document.createElement('b'); b.textContent = h; const s = document.createElement('span'); s.textContent = rows.map(r => r[0] + ' ' + r[1]).join('  ·  ') + (foot ? '\n' + foot : ''); e.append(b, s); e.classList.add('on'); msg = { t: 99 }; flow.shown = true; }
function burst(n) { const p = S.pos; for (let i = 0; i < n; i++) splash.emit(p[0] + (Math.random() - .5) * 2, p[1] + .3, p[2] + (Math.random() - .5) * 2, S.v[0] + (Math.random() - .5) * 7, 2 + Math.random() * 6, S.v[2] + (Math.random() - .5) * 7, .15, .7, 1.1, .6, i % 2); }
function autopilot() { const w = W.nearest(S.X), ta = (S.pos[0] - w.x) / W.c; input.paddle = S.state !== 'ride' && ta > 0 && ta < 4.2 ? .8 : S.state === 'prone' ? .8 : 0; input.popup = S.caught && S.state === 'prone' && S.v[0] > W.c * .6; const t = S.ride ? S.ride.t : 0; input.lean = S.ride && !S.barrel ? .5 * Math.sin(t * 1.3) : 0; input.crouch = S.barrel ? .9 : .4; input.stall = 0; input.turn = 0; }
// ---------- headset input ----------
const ctl = [0, 1].map(i => { const c = R.xr.getController(i), g = R.xr.getControllerGrip(i), line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(0, 0, -.05), V3(0, 0, -1.6)]), new THREE.LineBasicMaterial({ color: '#dff6f2', transparent: true, opacity: .55 })); line.visible = false; c.add(line); rig.add(c, g); const o = { c, g, line, src: null, p: null, pv: V3(), stroke: 0, wet: false }; c.addEventListener('connected', e => o.src = e.data); c.addEventListener('disconnected', () => { o.src = null; o.p = null; }); c.addEventListener('selectstart', () => { if (panel.menuOn) panel.click(ray(o)); }); return o; });
const ray = o => { const m = o.c.matrixWorld, r = new THREE.Raycaster(); r.ray.origin.setFromMatrixPosition(m); r.ray.direction.set(0, 0, -1).transformDirection(m); return r; };
function buzz(i, ms) { for (const o of ctl) { const h = o.src?.gamepad?.hapticActuators?.[0]; try { h?.pulse?.(i, ms); } catch { } } if (!isXR() && !auto) navigator.vibrate?.(ms * .4); }
// Hand pose for controllers: fingers continue the line of the forearm through the grip, back of the hand outward.
const HANDQ = [-1, 1].map(s => { const f = V3(0, -.77, -.64), b = V3(s, 0, 0), z = f.clone().negate(), x = b.clone().cross(z); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, b, z)); });
const btn = {}; const pressed = (id, v) => { const p = btn[id]; btn[id] = v; return v && !p; };
const headL = V3(0, 1.6, 0), headQ = Q();
function readXR(frame, dt) {
  const ref = R.xr.getReferenceSpace(), vp = frame.getViewerPose(ref); if (!vp) return; const p = vp.transform.position, o = vp.transform.orientation; const hv = (p.y - pointer.hy) / Math.max(dt, .004); pointer.hv = mix(pointer.hv, hv, .4); headL.set(p.x, p.y, p.z); headQ.set(o.x, o.y, o.z, o.w); pointer.hy = p.y; pointer.hx = p.x; pointer.hz = p.z; pointer.max = Math.max(pointer.max - dt * .004, p.y); if (!pointer.init) { pointer.init = true; pointer.cx = p.x; pointer.cz = p.z; pointer.max = p.y; const e = new THREE.Euler().setFromQuaternion(headQ, 'YXZ'); pointer.yaw0 = e.y; }
  pointer.low = Math.min(pointer.low + dt * .10, p.y); let sx = 0, sy = 0, thrust = 0, push = 0, wall = 0; const pj = Math.sin(pointer.yaw0), pk = Math.cos(pointer.yaw0), fwd = V3(-pj, 0, -pk), right = V3(pk, 0, -pj); // the surfer's own forward, in room space
  const yq = Q().setFromAxisAngle(UP, pointer.yaw0);
  for (const h of ['left', 'right']) { const k = ctl.find(c => c.src?.handedness === h); let pos = null, quat = null, joints = null; if (k) { if (k.src.hand && frame.getJointPose) { joints = {}; for (const j of k.src.hand.values()) { const a = frame.getJointPose(j, ref); if (a) { const t = a.transform; joints[j.jointName] = { p: V3(t.position.x, t.position.y, t.position.z), q: Q().set(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w) }; } } if (joints.wrist) { pos = joints.wrist.p; quat = joints.wrist.q; } else joints = null; } if (!pos && k.src.gripSpace) { const a = frame.getPose(k.src.gripSpace, ref); if (a) { const t = a.transform; quat = Q().set(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w).multiply(HANDQ[h === 'left' ? 0 : 1]); pos = V3(t.position.x, t.position.y, t.position.z).add(V3(0, 0, .085).applyQuaternion(quat)); } } }
    rider.hand(h, pos, quat, joints, headL, yq); if (!k || !pos) continue;
    const v = k.p ? pos.clone().sub(k.p).divideScalar(Math.max(dt, .004)) : V3(); k.p = pos.clone(); k.pv.lerp(v, .5); const back = -k.pv.dot(fwd), below = headL.y - pos.y, wp = rig.localToWorld(pos.clone());
    const palm = rig.localToWorld(pos.clone().add(V3(0, 0, -.10).applyQuaternion(quat))); let wet = false; if (S.state !== 'ride') wet = palm.y < S.pos[1] + .10; else { k.n = ((k.n || (h === 'left' ? 0 : 2)) + 1) % 4; if (k.n === 0) k.in = W.inside(palm.x, palm.y, palm.z); wet = k.in; }
    if (S.state !== 'ride' && back > .45 && (wet || (cfg.assist < 2 && below > .28))) { thrust += clamp(back / 1.5, 0, 1); if (!k.stroke) { k.stroke = 1; snd.paddle(back / 2); buzz1(k, .35, 90); for (let i = 0; i < 5; i++) splash.emit(palm.x, S.pos[1] + .05, palm.z, S.v[0] - .8 * Math.random(), .6 + Math.random() * 1.3, S.v[2] + (Math.random() - .5), .03, .14, .45, .5); } } else if (back < .1) k.stroke = 0;
    if (wet && S.state === 'ride') { wall += .6; if (Math.random() < .7) splash.emit(palm.x, palm.y, palm.z, S.v[0] * .55 + (Math.random() - .5), S.v[1] + Math.random() * 1.6, S.v[2] * .45 + (Math.random() - .5), .03, .16, .5, .6); buzz1(k, .28, 30); }
    if (k.pv.y < -.95 && back < .6 && below < .75) push++;
    const gp = k.src.gamepad; if (gp) { const ax = gp.axes; if (Math.abs(ax[2] || 0) > .15) sx += ax[2]; if (Math.abs(ax[3] || 0) > .15) sy += ax[3]; const id = h; if (pressed(id + 'a', gp.buttons[4]?.pressed)) wantPop = .5; if (pressed(id + 'b', gp.buttons[5]?.pressed)) toggleMenu(); if (gp.buttons[3]?.pressed) recenter(); if (gp.buttons[1]?.pressed && S.state === 'ride') wall += .4; }
    k.line.visible = panel.menuOn; }
  if (S.state === 'prone' && S.caught && ((p.y - pointer.low > .19 && pointer.hv > .22) || push >= 2)) wantPop = .4;
  input.paddle = Math.max(input.paddle - dt * .55, clamp(thrust * .75, 0, 1)); input.turn = -clamp(sx, -1, 1);
  const off = (p.x - pointer.cx) * right.x + (p.z - pointer.cz) * right.z; const settle = S.state === 'ride' && S.ride.t > 1.3 ? dt / 9 : Math.min(1, dt * 5); pointer.cx = mix(pointer.cx, p.x, settle); pointer.cz = mix(pointer.cz, p.z, settle); const l = Math.sign(off) * Math.max(0, Math.abs(off) - .025) / .20; input.lean = clamp(l + sx, -1, 1);
  input.crouch = clamp((pointer.max - .10 - p.y) / .42, 0, 1); input.stall = clamp(wall + Math.max(0, sy), 0, 1); if (panel.menuOn) for (const o of ctl) if (o.src) panel.hover(ray(o));
}
const buzz1 = (k, i, ms) => { try { k.src?.gamepad?.hapticActuators?.[0]?.pulse?.(i, ms); } catch { } };
function recenter() { const e = new THREE.Euler().setFromQuaternion(headQ, 'YXZ'); pointer.yaw0 = e.y; pointer.cx = headL.x; pointer.cz = headL.z; }
function toggleMenu(v = !panel.menuOn) { panel.menu(v, cfg, menuPick); if (v) hush(); }
function menuPick(k) { if (k === 'go') { toggleMenu(false); saveCfg(); blink(() => setup().then(intro), 4); return; } cycle(k); panel.menu(true, cfg, menuPick); }
const spots = Object.keys(BREAKS); function cycle(k) { if (k === 'spot') cfg.spot = spots[(spots.indexOf(cfg.spot) + 1) % spots.length]; if (k === 'size') cfg.size = (cfg.size + 1) % 3; if (k === 'dir') cfg.dir = { natural: 'left', left: 'right', right: 'natural' }[cfg.dir]; if (k === 'assist') cfg.assist = (cfg.assist + 1) % 3; if (k === 'stance') cfg.stance = cfg.stance === 'regular' ? 'goofy' : 'regular'; if (k === 'comfort') cfg.comfort = !cfg.comfort; if (k === 'skin') { cfg.skin = (cfg.skin + 1) % SKINS.length; rider.skin.color.set(SKINS[cfg.skin]); } saveCfg(); }
const intro = () => { if (!auto) say(W.b.name, isXR() ? 'Look out to sea. When a set wave stands up, start paddling.' : K('Watch the horizon. Hold W to paddle when a wave comes.', 'Watch the horizon. Hold Paddle when a wave comes.'), 6); };
// ---------- flat-screen input ----------
addEventListener('keydown', e => { if (e.repeat) return; keys[e.code] = 1; if (e.code === 'Space') { wantPop = .4; e.preventDefault(); } if (e.code === 'Escape') quit(); }); addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
let drag = null; $('#c').addEventListener('pointerdown', e => drag = [e.clientX, e.clientY]); addEventListener('pointerup', () => drag = null); addEventListener('pointermove', e => { if (drag) { look.y -= (e.clientX - drag[0]) * .004; look.p = clamp(look.p - (e.clientY - drag[1]) * .004, -1.4, 1.2); drag = [e.clientX, e.clientY]; } });
for (const b of document.querySelectorAll('[data-key]')) { const k = b.dataset.key; b.addEventListener('pointerdown', e => { e.preventDefault(); keys[k] = 1; if (k === 'Space') wantPop = .4; }); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => keys[k] = 0); }
function readKeys(dt) { const a = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0); input.paddle = keys.KeyW || keys.ArrowUp ? .85 : Math.max(0, input.paddle - dt * 1.4); input.turn = a; input.lean += (-a - input.lean) * Math.min(1, dt * 6); input.crouch += ((keys.ShiftLeft || keys.KeyS || keys.ArrowDown ? 1 : S.barrel ? .6 : .15) - input.crouch) * Math.min(1, dt * 7); input.stall = keys.KeyC ? 1 : 0; }
// ---------- frame ----------
const m4 = new THREE.Matrix4(), bq = Q(), eyeW = V3(), fwdW = V3(), tmp = V3(); let acc = 0, vig = 0, smoothY = 0;
function frameStep(dt, frame) {
  tm += dt; const xr = isXR(); fade.v = clamp(fade.v + Math.sign(fade.to - fade.v) * dt * fade.sp, 0, 1); if (fade.v >= 1 && fade.to === 1) { fade.to = 0; const c = fade.cb; fade.cb = null; c?.(); } if (msg && (msg.t -= dt) < 0) hush();
  if (auto) autopilot(); else if (xr && frame) readXR(frame, dt); else if (!xr) readKeys(dt); if (!auto) { input.popup = wantPop > 0 && S.state === 'prone'; wantPop -= dt; } const paused = panel.menuOn && xr; if (paused) { input.paddle = 0; }
  // --- simulate
  if (S.state === 'ride') { hitT -= dt; if (hitT <= 0) { hitT = .04; input.hit = S.ride.t > 1 && W.inside(eyeW.x, eyeW.y, eyeW.z); } } else input.hit = false;
  if (mode === 'out') { input.paddle = 0; }
  acc += dt; const h = 1 / 144; let n = 0; while (acc >= h && n < 8) { acc -= h; n++; if (mode === 'play') { for (const e of S.step(h, input)) { onEvent(e); if (mode !== 'play') break; } } else W.step(h, S.pos[0], S.z, false); } if (n >= 8) acc = 0;
  const s = S.s; if (mode === 'play' && !auto && S.state !== 'ride') coach();
  if (mode === 'wipe') { flow.t += dt; under = flow.t > .22 ? 1 : 0; const k = Math.min(1, dt * 1.5); for (let i = 0; i < 3; i++) S.v[i] *= 1 - k; S.pos[0] += S.v[0] * dt; S.pos[2] += S.v[2] * dt; if (flow.t > 1.4 && !flow.shown && !auto) showResult(); if (flow.t < 3.5) for (let i = 0; i < 2; i++) splash.emit(eyeW.x + (Math.random() - .5) * 2.4, eyeW.y - .7 + Math.random() * 1.2, eyeW.z + (Math.random() - .5) * 2.4, (Math.random() - .5) * 1.2, .6 + Math.random(), (Math.random() - .5) * 1.2, .02, .10, 1.2, .55, 1, -1.2); if (flow.t > (auto ? 3 : 6)) { flow.t = -99; blink(() => { hush(); lineup(); }, 1.6); } }
  if (mode === 'out') { flow.t += dt; const a = W.at(S.X, S.z), wv = S.v; for (let i = 0; i < 3; i++) wv[i] *= Math.exp(-dt * .55); S.X += wv[0] * dt * .8; S.z += wv[2] * dt; S.s = a; S.pos = a.P.slice(); S.N = a.N; if (flow.t > .8 && !flow.shown && !auto) showResult(); if (flow.t > (auto ? 3.5 : 6.5)) { flow.t = -99; blink(() => { hush(); lineup(); }, 1.6); } }
  if (mode === 'play' && S.state !== 'ride' && Math.abs(S.pos[0]) > 45 && !fade.cb) blink(() => { lineup(); if (!auto) say('Back in the lineup', '', 2); }, 2);
  push();
  // --- board
  const N = S.N || [0, 1, 0], hd = S.h; const lean = S.state === 'ride' ? S.lean * .30 : 0; tmp.set(...N); const X = V3(...hd), Z = X.clone().cross(tmp).normalize(), Y = Z.clone().cross(X).normalize(); m4.makeBasis(X, Y, Z); bq.setFromRotationMatrix(m4).multiply(Q().setFromAxisAngle(V3(1, 0, 0), lean)); if (S.state === 'sit') bq.multiply(Q().setFromAxisAngle(V3(0, 0, 1), .05)); if (S.state === 'prone') bq.multiply(Q().setFromAxisAngle(V3(0, 0, 1), .045));
  boardRoot.quaternion.slerp(bq, 1 - Math.exp(-dt * 18)); const lift = S.state === 'ride' ? .075 : S.state === 'sit' ? .055 : .035; boardRoot.position.set(S.pos[0], S.pos[1], S.pos[2]).addScaledVector(Y, lift); boardRoot.visible = mode !== 'wipe';
  // --- eyes and rig
  const st = S.state, target = st === 'sit' ? .84 : st === 'prone' ? .44 : st === 'wipe' ? .4 : 0; axis.lerp(tmp.set(0, 1, 0).lerp(Y, st === 'ride' ? .42 : .15).normalize(), 1 - Math.exp(-dt * 7)); let ey;
  if (xr) { const seated = Math.max(0, 1.52 - pointer.max); ey = st === 'ride' || st === 'out' ? pointer.hy + seated : target + (pointer.hy - pointer.max) * (st === 'sit' ? .6 : 1) * 0 + clamp(pointer.hy - (pointer.ref ?? pointer.hy), -.16, .5); if (pointer.st !== st) { pointer.st = st; pointer.ref = pointer.hy; } pointer.ref = mix(pointer.ref, pointer.hy, dt * .35); } else ey = st === 'ride' || st === 'out' ? 1.55 - .45 * input.crouch : target;
  eye.h += (ey - eye.h) * (1 - Math.exp(-dt * (xr && st === 'ride' ? 9 : 6))); if (xr && st === 'ride' && Math.abs(ey - eye.h) < .12) eye.h = ey;
  let gy; if (st === 'ride') { const down = rigYaw([0, 0, S.wave.dir]), hy = rigYaw([hd[0], 0, hd[2]]), k = S.barrel ? .82 : .52; let d = down - hy; d = Math.atan2(Math.sin(d), Math.cos(d)); gy = hy + d * k; } else gy = rigYaw([hd[0], 0, hd[2]]); if (mode !== 'wipe') { let d = gy - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += clamp(d * 2.6, -1.25, 1.25) * dt; }
  eyeW.set(S.pos[0], S.pos[1], S.pos[2]).addScaledVector(Y, lift + .03).addScaledVector(axis, eye.h); if (st === 'sit') eyeW.addScaledVector(X, -.16); if (st === 'prone') eyeW.addScaledVector(X, .12);
  if (mode === 'wipe' && under) { const sf = W.at(S.pos[0], S.pos[2]).P[1], u = W.b; eyeW.y = Math.max(-u.depth + .55, Math.min(-.9, sf - .8 - .5 * Math.sin(flow.t * 1.3))); smoothY = eyeW.y; }
  if (xr) { const y = yaw - (pointer.yaw0 || 0); rig.rotation.set(0, y, 0); tmp.set(pointer.cx, headL.y, pointer.cz).applyAxisAngle(UP, y); if (st !== 'ride') tmp.set(headL.x, headL.y, headL.z).applyAxisAngle(UP, y); rig.position.copy(eyeW).sub(tmp); if (st === 'ride') eyeW.add(tmp.set(headL.x - pointer.cx, 0, headL.z - pointer.cz).applyAxisAngle(UP, y)); fwdW.set(0, 0, -1).applyQuaternion(headQ).applyAxisAngle(UP, y); }
  else { rig.rotation.set(0, 0, 0); rig.position.copy(eyeW); const roll = st === 'ride' ? -input.lean * .06 : 0; cam.position.set(0, 0, 0); cam.rotation.set(look.p + (st === 'ride' ? -.02 : 0), yaw + look.y, roll, 'YXZ'); fwdW.set(0, 0, -1).applyEuler(cam.rotation); if (!drag && st === 'ride') { look.y *= Math.exp(-dt * .8); } }
  rider.arms.visible = xr && (st !== 'wipe'); boardRoot.updateMatrixWorld(); const hb = boardRoot.worldToLocal(eyeW.clone()); rider.pose(mode === 'wipe' ? 'none' : st, hb, cfg.stance === 'goofy');
  // --- spray and foam from the board
  const sp = S.vr || 0; if (st === 'ride' && mode === 'play') { const tr = Math.abs(S.turnRate || 0), q = clamp((tr - .25) * 1.2 + Math.abs(S.slip) * .10, 0, 1) * clamp(sp / 10, 0, 1); const side = Math.sign(S.lean || S.turnRate || 1), c = Math.floor(q * 4 + Math.random()); for (let i = 0; i < c; i++) splash.emit(S.pos[0] - X.x * .5 + Z.x * .18 * side, S.pos[1] - X.y * .5 + .05, S.pos[2] - X.z * .5 + Z.z * .18 * side, S.v[0] * .45 - X.x * 2 + Z.x * side * 2.6 + (Math.random() - .5) * 2 + Y.x * 3 * q, S.v[1] * .5 + 1.4 + Y.y * 3.6 * q * Math.random() * 1.6, S.v[2] * .45 - X.z * 2 + Z.z * side * 2.6 + (Math.random() - .5) * 2, .06, .30 + .4 * q, .75, .55 * q + .2, Math.random() < .6); if (tr > 1.3 && Math.random() < .2) buzz(.25, 40); if (S.foamT > 0) buzz(.6, 50); if (Math.random() < .5) splash.emit(S.pos[0] + X.x * .35 + Z.x * .2, S.pos[1] + X.y * .35 + .03, S.pos[2] + X.z * .35 + Z.z * .2, S.v[0] * .7 + Z.x, S.v[1] * .6 + .6, S.v[2] * .7 + Z.z, .02, .09, .35, .4); }
  rider.wakeStep(W, S, sp, st === 'ride' && mode === 'play'); splash.step(dt); world.step(tm, W, eyeW.x, eyeW.z, !!under);
  // --- sound
  const w = W.list[hero], bz = clamp(eyeW.z, ...[w.zb - w.dir * w.H, w.zb - w.dir * 90].sort((a, b) => a - b)), bx = w.x + w.H * .8, pw = ss(.42, .75, W.phase(w, bz)) * w.fade; U.uUnder.value = under ? 1 : 0; snd.step({ h: eyeW.toArray(), f: fwdW.toArray(), b: [bx, 1, bz], power: pw, speed: st === 'ride' ? sp : Math.hypot(...S.v), barrel: S.barrel && mode === 'play', under: !!under, wet: st === 'ride' || st === 'prone' ? 1 : .15 }); const q = Math.hypot(bx - eyeW.x, bz - eyeW.z); if (w.lastP < .3 && pw > .3) { snd.hit(1.1, 160, 2.2, 'lowpass', .5, 45); } w.lastP = pw;
  // --- comfort, fade, panel
  vig += ((cfg.comfort && xr && st === 'ride' ? clamp(Math.abs(yaw - (vig.y || yaw)) * 0 + (R.lastYaw !== undefined ? Math.abs(yaw - R.lastYaw) / dt * .9 : 0) + Math.max(0, -S.v[1] - 3) * .12, 0, .85) : 0) - vig) * Math.min(1, dt * 5); R.lastYaw = yaw; veilU.f.value = fade.v; veilU.v.value = vig; panel.step(dt, headL, headQ, xr);
}
function push() { // hand the wave field to the GPU
  U.uT.value = W.t; let best = -1; W.list.forEach((w, i) => { U.uW0.value[i].set(w.x, w.zb, w.H, w.dir); U.uW1.value[i].set(w.S, w.hollow, w.zEnd, w.seed); U.uW2.value[i].set(w.fade, w.vp, W.c, w.spit); const q = (S.wave === w && S.state === 'ride' ? 9 : 0) + w.S * w.fade - Math.abs(w.x - S.pos[0]) * .004; if (q > best) { best = q; hero = i; } }); spray.mat.uniforms.uHero.value = hero; ocean.layout(S.pos[0], S.pos[2], W);
}
function coach() { const w = W.list.filter(w => w.x < S.pos[0]).sort((a, b) => b.x - a.x)[0]; if (!w || msg) return; const ta = (S.pos[0] - w.x - w.H * .5) / W.c; if (ta < 15 && ta > 8 && !flow.told['s' + w.id]) { flow.told['s' + w.id] = 1; say('Set on the horizon', 'Get ready', 2.5); } if (ta < 6 && ta > 1.5 && S.state === 'sit' && !flow.told['p' + w.id]) { flow.told['p' + w.id] = 1; say('Go! Paddle!', isXR() ? 'Lean down over the board and stroke' : K('Hold W', 'Hold Paddle'), 2.5); buzz(.5, 150); } }
// ---------- XR session ----------
let session = null; async function enterVR() {
  try { snd.start(); session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'layers'] }); } catch (e) { $('#note').textContent = 'The headset refused the session: ' + e.message; return; }
  R.xr.setFramebufferScaleFactor(cfg.sharp ? 1.0 : .8); await R.xr.setSession(session); R.xr.setFoveation(.7); try { const r = session.supportedFrameRates; if (r && r.includes(72)) await session.updateTargetFrameRate(72); } catch { }
  pointer.init = false; perf.n = 0; auto = false; $('#ui').classList.add('off'); await setup(); toggleMenu(false); intro(); session.addEventListener('end', () => { session = null; toMenu(); });
}
function toMenu() { auto = true; document.body.classList.remove('playing'); $('#ui').classList.remove('off'); panel.menu(false); hush(); lineup(); resize(); } function quit() { if (session) session.end(); else toMenu(); }
async function playFlat() { snd.start(); auto = false; saveCfg(); $('#ui').classList.add('off'); document.body.classList.add('playing'); await setup(); intro(); }
// Quest 2 headroom: if frames run long, first blur the periphery more, then lower resolution and thin the spray.
const perf = { n: 0, slow: 0, lvl: 0 }; function watch(dt, frame) { if (!isXR()) return; if (perf.lvl > 1 && frame) { const p = frame.getViewerPose(R.xr.getReferenceSpace()); for (const v of p?.views || []) try { v.requestViewportScale?.(perf.lvl > 2 ? .72 : .85); } catch { } } perf.n++; if (dt > .0165) perf.slow++; if (perf.n >= 216) { const f = perf.slow / perf.n; if (f > .12 && perf.lvl < 3) { perf.lvl++; R.xr.setFoveation([.7, 1, 1, 1][perf.lvl]); spray.mesh.geometry.instanceCount = Math.floor(spray.n * [1, 1, .7, .45][perf.lvl]); } perf.n = perf.slow = 0; } }
function resize() { if (isXR()) return; const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 92 : 78; cam.updateProjectionMatrix(); } addEventListener('resize', resize);
let last = 0; function loop(t, frame) { const dt = clamp((t - last) / 1000, .001, .05); last = t; watch(dt, frame); frameStep(dt, frame); R.render(scene, cam); }
// ---------- page UI ----------
function buildUI() {
  const row = (id, opts, cur, set) => { const el = $(id); el.innerHTML = ''; opts.forEach(([v, label, sub]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); } b.setAttribute('aria-pressed', String(v === cur())); b.onclick = () => { set(v); saveCfg(); buildUI(); }; el.append(b); }); };
  row('#o-spot', spots.map(k => [k, BREAKS[k].name, BREAKS[k].sub]), () => cfg.spot, v => { cfg.spot = v; blink(() => setup(), 3); }); const b = BREAKS[cfg.spot];
  row('#o-size', SIZE_NAMES.map((n, i) => [i, n, b.sizes[i] + ' m face']), () => cfg.size, v => { cfg.size = v; blink(() => lineup(), 3); });
  row('#o-dir', [['natural', b.both ? 'Both ways' : 'Natural ' + (b.dir < 0 ? 'left' : 'right')], ['left', 'Lefts'], ['right', 'Rights']], () => cfg.dir, v => { cfg.dir = v; blink(() => lineup(), 3); });
  row('#o-assist', [[0, 'Guided', 'holds your line'], [1, 'Natural', 'some help'], [2, 'Raw', 'you are on your own']], () => cfg.assist, v => cfg.assist = v);
  row('#o-stance', [['regular', 'Regular'], ['goofy', 'Goofy']], () => cfg.stance, v => cfg.stance = v); row('#o-comfort', [[true, 'On'], [false, 'Off']], () => cfg.comfort, v => cfg.comfort = v);
  row('#o-sharp', [[1, 'Sharp'], [0, 'Smoother']], () => cfg.sharp, v => cfg.sharp = v); row('#o-skin', SKINS.map((c, i) => [i, '']), () => cfg.skin, v => { cfg.skin = v; rider.skin.color.set(SKINS[v]); }); document.querySelectorAll('#o-skin button').forEach((e, i) => { e.style.background = SKINS[i]; e.setAttribute('aria-label', 'Skin tone ' + (i + 1)); });
}
async function boot() {
  resize(); const [buf, water, foam, reef, cau, spr, e] = await Promise.all([fetch('assets/wave.bin').then(r => r.arrayBuffer()).then(b => (tick(), b)), tex('water.png'), tex('foam.webp'), tex('reef.webp', { srgb: 1 }), tex('caustic.webp'), tex('spray.png', { clamp: 1 }), loadEnv(BREAKS[cfg.spot].env), rider.load().then(tick)]);
  setTable(buf); [U.tA.value, U.tB.value, U.tC.value] = waveTextures(buf); U.tN.value = water; U.tFoam.value = foam; U.tReef.value = reef; U.tCau.value = cau; U.tSpray.value = spr; scene.add(rider.wake); buildUI(); await setup(); $('#load').classList.add('off'); $('#ui').classList.remove('off');
  const vr = $('#vr'), ok = await navigator.xr?.isSessionSupported?.('immersive-vr').catch(() => false); if (ok) vr.onclick = enterVR; else { vr.disabled = true; $('#note').textContent = 'Open this page in the Meta Quest Browser to surf in VR.'; } $('#flat').onclick = playFlat; $('#quit').onclick = quit;
  if (!args.has('test')) R.setAnimationLoop(loop); else { fade.v = 0; window.G = { frameStep, render: () => R.render(scene, cam), get S() { return S; }, get W() { return W; }, cfg, setAuto: v => auto = v, look, input, R, scene, cam, keys, playFlat, panel, cycle, rider, toggleMenu, get mode() { return mode; }, enterVR, loop, get msg() { return msg; }, U, lineup, setup, onEvent, rig, pointer }; }
  document.documentElement.dataset.ready = 1;
}
boot().catch(e => { console.error(e); $('#load p').textContent = 'Could not start: ' + e.message; });
