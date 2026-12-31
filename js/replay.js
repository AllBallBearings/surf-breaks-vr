// Watch the last ride again, from anywhere. While someone surfs, a snapshot of the wave and the surfer is kept every frame. Playing it back
// feeds those snapshots through the same frame code as the live game, so foam, spray and the trail are simulated afresh and slow motion stays smooth.
import * as THREE from 'three';
import { clamp, ss, mix, nrm } from './sim.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const LEAD = 1.8, TAIL = 2.6, LONGEST = 75; // seconds kept before the takeoff, after the ride, and in all
const WAVE = ['x', 'zb', 'H', 'S', 'fade', 'hollow', 'vp', 'spit', 'z0', 'dir', 'seed', 'zEnd', 'xe', 'zt', 'setPeak'];
const BODY = ['X', 'z', 'lean', 'trim', 'turnRate', 'tailWhip', 'tailSlide', 'sprayPower', 'vr', 'spin', 'slip', 'duck', 'duckT', 'foamT', 'cut', 'effort', 'tuck'];
const VECS = ['pos', 'v', 'h', 'N', 'water'], INPUT = ['paddle', 'crouch', 'stall', 'trim', 'lean', 'turn'];
const WIPE = ['p', 'bp'], TURNS = ['view', 'bq'];
export const CAMERAS = [
  ['auto', 'Director', 'Cuts between the cameras'],
  ['water', 'In the water', 'In front of the wave, from the break zone'],
  ['beach', 'Beach', 'Long lens from the shore'],
  ['boat', 'Boat', 'From the spectator boats'],
  ['under', 'Inside', 'Under water behind the wave, looking out at the surfer on the face'],
  ['drone', 'Drone', 'Circling above the shoulder'],
  ['top', 'Overhead', 'Straight down, to see the line'],
  ['back', 'Behind', 'Over the back of the wave'],
  ['follow', 'Follow', 'Close behind the surfer'],
  ['nose', 'Board', 'Mounted on the nose of the board'],
  ['pov', 'Surfer', 'Through the surfer’s eyes'],
  ['tube', 'Barrel', 'Deep in the tube, looking out along the face']
];
const OPEN = ['drone', 'follow', 'water', 'boat', 'back', 'under', 'beach', 'top', 'nose'], TUBE = ['under', 'water', 'pov', 'boat', 'tube', 'nose'];

export class Replay {
  constructor() { this.ring = []; this.rec = null; this.last = null; this.on = false; this.pick = 'auto'; this.cam = 'beach'; this.rate = 1; this.playing = true; this.pos = V(); this.look = V(); this.lens = 50; this.eye = V(); this.head = new THREE.Quaternion(); this.order = 0; }

  // ---------- recording ----------
  // g: { W, S, input, mode, flow, wipe, stroke, eye, head, hands, stand, key }
  snap(g) {
    const { W, S, input, wipe, flow } = g, n = [];
    for (const w of W.list) for (const k of WAVE) n.push(w[k] || 0);
    for (const k of BODY) n.push(S[k] || 0); for (const k of VECS) n.push(...(S[k] || [0, 0, 0])); for (const k of INPUT) n.push(input[k] || 0);
    for (const k of WIPE) n.push(wipe[k].x, wipe[k].y, wipe[k].z);
    n.push(g.eye.x, g.eye.y, g.eye.z, g.stroke, flow.t, wipe.power, g.murk, g.stand);
    const q = [g.head, ...TURNS.map(k => wipe[k])].map(a => a.toArray());
    return { t: W.t, n: Float32Array.from(n), q, ids: W.list.map(w => w.id), wave: W.list.indexOf(S.wave), state: S.state, mode: g.mode, phase: flow.phase, sat: flow.sat, barrel: !!S.barrel, ride: S.ride?.t || 0, up: wipe.up, under: !!g.under,
      hands: g.hands && Object.fromEntries(Object.entries(g.hands).map(([k, h]) => [k, h && { p: h.p.clone(), q: h.q.clone(), grip: h.grip }])) };
  }
  record(g) {
    const riding = g.mode === 'play' && g.S.state === 'ride', r = this.rec;
    if (r && (r.W !== g.W || !riding && g.W.t > r.end + TAIL)) { this.finish(); return; }
    const list = r ? r.frames : this.ring, last = list[list.length - 1];
    if (!r && this.W !== g.W) { this.W = g.W; this.ring = []; }
    else if (last && g.W.t - last.t < 1 / 80) return;
    if (r) { if (riding) r.end = g.W.t; if (g.W.t - r.frames[0].t < LONGEST) r.frames.push(this.snap(g)); return; }
    this.ring.push(this.snap(g)); while (this.ring.length > 2 && g.W.t - this.ring[0].t > LEAD) this.ring.shift();
    if (riding) { this.rec = { W: g.W, frames: this.ring, key: g.key, dir: g.S.wave.dir, end: g.W.t, stood: g.W.t }; this.ring = []; }
  }
  finish() { const r = this.rec; this.rec = null; this.ring = []; if (r && r.end - r.stood > .5) { r.W = null; this.last = r; } }
  // a ride can be watched as soon as it is over
  ready(key, riding) { return !this.on && !riding && (this.last?.key === key && !this.rec || this.rec?.key === key && this.rec.end - this.rec.stood > .5); }

  // ---------- playback ----------
  start(from) { if (this.rec) this.finish(); this.on = true; this.from = from; this.t = 0; this.playing = true; this.rate = 1; this.order = 0; this.i = 0; this.cutTo(this.pick === 'auto' ? 'beach' : this.pick); }
  stop() { this.on = false; }
  get length() { const f = this.last.frames; return f[f.length - 1].t - f[0].t; }
  choose(k) { this.pick = k; if (k !== 'auto') this.cutTo(k); else this.shotT = 9; }
  cutTo(k) { this.cam = k; this.fresh = true; this.shotT = 0; }
  // Move along the recording and pour it into the live objects. Returns the time that passed on the wave.
  step(dt, g) {
    const f = this.last.frames, end = this.length; let d = this.playing ? dt * this.rate : 0; if (this.t + d >= end) { d = Math.max(0, end - this.t); this.playing = false; }
    this.t += d; this.shotT += this.playing ? dt : 0; const t = f[0].t + this.t; let i = clamp(this.i, 0, f.length - 2); while (i > 0 && f[i].t > t) i--; while (i < f.length - 2 && f[i + 1].t <= t) i++; this.i = i;
    const a = f[i], b = f[i + 1], k = clamp((t - a.t) / (b.t - a.t || 1), 0, 1), c = k < .5 ? a : b, { W, S, input, wipe } = g; let o = 0;
    const num = () => { const v = a.n[o] + (b.n[o] - a.n[o]) * k; o++; return v; }, vec = v => v.set(num(), num(), num());
    W.t = t;
    W.list.forEach((w, j) => { const same = a.ids[j] === b.ids[j]; for (const key of WAVE) { const x = a.n[o], y = b.n[o]; o++; w[key] = !same || key === 'spit' && y < x ? (same ? b : c).n[o - 1] : x + (y - x) * k; } w.id = c.ids[j]; w.locked = true; });
    for (const key of BODY) S[key] = num(); for (const key of VECS) S[key] = [num(), num(), num()]; S.h = nrm(S.h); S.N = nrm(S.N); for (const key of INPUT) input[key] = num();
    for (const key of WIPE) vec(wipe[key]); vec(this.eye); this.stroke = num(); g.flow.t = num(); wipe.power = num(); this.murk = num(); this.stand = num();
    const other = this.other ||= new THREE.Quaternion(), turn = (q, j) => q.fromArray(a.q[j]).slerp(other.fromArray(b.q[j]), k); turn(this.head, 0); TURNS.forEach((key, j) => turn(wipe[key], j + 1)); wipe.shake = 0; wipe.up = c.up;
    S.wave = W.list[c.wave] || null; S.state = c.state; S.barrel = c.barrel; S.ride = { t: c.ride }; S.s = W.at(S.X, S.z); g.flow.phase = c.phase; g.flow.sat = c.sat; this.under = c.under; this.hands = c.hands; this.mode = c.mode; this.rode = c.ride;
    return d;
  }
  direct(xr) { // choose the next shot
    if (this.pick !== 'auto' || !this.playing) return; const tube = this.mode === 'play' && this.state.barrel, was = this.inTube; this.inTube = tube;
    const go = tube && !was && this.shotT > 1.4 && this.cam !== 'tube' ? 'tube' : this.mode === 'wipe' && this.cam !== 'water' && this.cam !== 'beach' ? 'water' : null, dur = tube ? 2.6 : this.cam === 'beach' && this.rode < 1.6 ? 9 : 3.8;
    if (!go && this.shotT < dur && !(this.cam === 'beach' && this.rode > 1.5 && this.rode < 1.7)) return; if (!go && this.mode !== 'play') return;
    const set = tube ? TUBE : OPEN; let k = go; while (!k || k === this.cam || xr && (k === 'top' || k === 'nose')) k = set[this.order++ % set.length]; this.cutTo(k);
  }

  // ---------- cameras ----------
  // c: { W, S, board, X, Y, boats, aspect, t, dt, xr, drag }. Leaves the place, the point to look at, the lens and which way is up.
  frame(c) {
    this.state = c.S; this.direct(c.xr);
    const { W, S, dt, xr } = c, w = S.wave || W.nearest(S.pos[0]), H = w.H, d = w.dir, p = this.mode === 'wipe' ? c.wipe.p : c.board, xw = z => w.x + W.wob(w, z), top = (x, z) => W.at(x, z).P[1], t = c.t;
    const at = V(), look = p.clone().addScaledVector(UP, .75), up = UP.clone(), size = Math.max(H, 4); let fov = 50, ease = 5, turn = 8, shake = 0, rigid = false;
    // A lens that takes in so many metres across at that distance. Tall screens see less to the sides, so they get a wider one.
    const lens = (dist, across) => 2 * Math.atan(across / 2 / dist / Math.max(c.aspect, .8)) * 180 / Math.PI, dry = (gap = .8) => { for (let i = 0; i < 40 && W.inside(at.x, at.y - gap, at.z); i++) at.y += .4; };
    const name = this.cam === 'tube' && w.hollow < .5 ? 'pocket' : this.cam;
    if (name === 'water') { const z = p.z + d * (1.0 * size + 3); at.set(Math.max(xw(z) + 2.5 * size, p.x + 1.6 * size), 0, z); at.y = top(at.x, at.z) + 1.2; dry(); look.set(mix(p.x, xw(p.z), .25), mix(p.y + .6, H * .45, .35), p.z - d * .22 * size); fov = 52; ease = 3; shake = .012; }
    else if (name === 'beach') {
      const s = W.b.shoot || [352, 8, 26 * d]; at.set(...s); if (xr) { at.sub(p).setLength(48).add(p); at.y = Math.max(at.y, 5 + top(at.x, at.z)); } look.set(p.x, mix(p.y + .5, H * .42, .45), p.z - d * .16 * size); fov = lens(at.distanceTo(p), 4.6 * size + 5); rigid = true; shake = .0009 * fov; turn = 4;
    } else if (name === 'boat') {
      // the nearest one that still has the face in view
      let best = null, score = 1e9; for (const o of c.boats) { const q = o.position, s = Math.hypot(q.x - p.x, q.z - p.z) + (q.x < w.x + .2 * H ? 300 : 0) - (o === this.boat ? 14 : 0); if (s < score) { score = s; best = o; } } if (best !== this.boat) { this.boat = best; this.fresh = true; }
      const q = best.position, to = V(p.x - q.x, 0, p.z - q.z), far = to.length(); to.normalize(); at.copy(q).addScaledVector(to, 1.7).add(V(0, 2.05, 0)); if (xr && far > 60) { at.copy(p).addScaledVector(to, -40); at.y = top(at.x, at.z) + 2.4; } dry(.6);
      look.y = mix(p.y + .5, H * .42, .3); fov = clamp(lens(at.distanceTo(p), 3.4 * size + 3), 5, 62); rigid = true; shake = .004; up.set(Math.sin(best.rotation.z) * .35, 1, Math.sin(best.rotation.x) * -.35).normalize();
    } else if (name === 'under') { // inside the body of the wave, seaward of the surfer and a little lower, with the face like a window between
      const R = clamp(.62 * size, 3.6, 7.5), floor = .7 - Math.max(W.b.depth, 1.9); at.set(p.x - R, p.y - .16 * R, p.z + d * .42 * R); at.y = Math.max(at.y, floor);
      for (let i = 0; i < 24 && at.y > floor && !(W.inside(at.x, at.y + .5, at.z) && W.inside(at.x, at.y, at.z)); i++) at.y -= .25;
      look.copy(p).addScaledVector(UP, .35).add(V(0, 0, -d * .10 * R)); fov = 74; ease = 4; shake = .006;
    } else if (name === 'tube' || name === 'pocket') {
      const zeta = (S.z - w.zb) * d / H, behind = 4.6 / H; let done = false;
      if (name === 'tube') { const zc = w.zb + d * H * Math.max(Math.min(zeta - behind, -.9), Math.min(-2.5, zeta - behind * .8));
        for (const [xi, off] of [[.42, .17], [.5, .14], [.36, .11], [.55, .08], [.42, .07]]) { const s = W.at(xw(zc) + xi * H, zc, w); at.set(...s.P).addScaledVector(V(...s.N), off * H).addScaledVector(UP, .02 * H); if (!W.inside(at.x, at.y, at.z) && !W.inside(at.x, at.y - .5, at.z)) { done = true; break; } } }
      if (!done) { const zc = S.z - d * 4.2, s = W.at(S.X + .05 * H, zc, w); at.set(...s.P).addScaledVector(V(...s.N), 1.5); dry(.4); }
      look.copy(p).addScaledVector(UP, .7).add(V(0, 0, d * 1.5)); fov = 78; ease = 6;
    } else if (name === 'drone') { const a = .62 + .5 * Math.sin(t * .19) + c.drag.y, r = 1.35 * size + 7; at.set(p.x + Math.cos(a) * r, Math.max(p.y, 0) + .85 * size + 5 + 14 * Math.max(-.6, -c.drag.p), p.z + d * Math.sin(a) * r); dry(3); look.set(p.x - .1 * H, p.y * .6 + H * .2, p.z - d * .25 * size); fov = 48; ease = 2.2; turn = 3.5; }
    else if (name === 'top') { at.set(p.x + .1, 18 + 1.5 * size, p.z - d * .35 * size); look.set(p.x, 0, p.z - d * .35 * size); up.set(-1, 0, 0); fov = 46; ease = 3; turn = 40; }
    else if (name === 'back') { const z = p.z + d * (.9 * size + 3); at.set(xw(z) - 2.0 * size - 3, 0, z); at.y = Math.max(top(at.x, at.z) + 2, 1.5 * H + 2.5); look.set(xw(p.z) + .35 * H, H * .62, p.z - d * .45 * size); fov = 52; ease = 3; }
    else if (name === 'follow') { const hx = V(c.X.x, c.X.y * .5, c.X.z).normalize(), a = c.drag.y; hx.applyAxisAngle(UP, a); let r = 4.8; const n = c.Y.clone().multiplyScalar(.7).add(UP).normalize(); for (let i = 0; i < 6; i++) { at.copy(p).addScaledVector(hx, -r).addScaledVector(n, .42 * r + .5 + i * .05); if (!W.inside(at.x, at.y, at.z) && !W.inside(at.x, at.y - .35, at.z)) break; r *= .8; } dry(.3); look.addScaledVector(c.X, 1.6); fov = 64; ease = 6; }
    else if (name === 'nose') { const L = c.length; at.copy(c.board).addScaledVector(c.X, .93 * L).addScaledVector(c.Y, .40); look.copy(c.board).addScaledVector(c.Y, .72).addScaledVector(c.X, -.30 * L); up.copy(UP).lerp(c.Y, .75).normalize(); fov = 92; rigid = true; turn = 60; }
    // Follow in the surfer's frame of reference, so that the camera keeps up with the wave without lagging behind it.
    const rel = at.clone().sub(p), aim = look.clone().sub(p); if (this.fresh) { this.rel = rel.clone(); this.aim = aim.clone(); this.lens = fov; this.cutAt = true; } else this.cutAt = false; this.fresh = false;
    this.rel.lerp(rel, rigid ? 1 : 1 - Math.exp(-dt * ease)); this.aim.lerp(aim, 1 - Math.exp(-dt * turn)); this.lens = mix(this.lens, fov, 1 - Math.exp(-dt * 2.5));
    this.pos.copy(p).add(this.rel); this.look.copy(p).add(this.aim); // Smoothing must not leave it under the surface.
    if (name === 'tube' || name === 'pocket') { if (W.inside(this.pos.x, this.pos.y, this.pos.z)) { this.pos.copy(at); this.rel.copy(rel); } if (W.inside(at.x, at.y, at.z)) this.shotT = 9; }
    else if (name === 'under') { if (!W.inside(this.pos.x, this.pos.y + .3, this.pos.z)) { this.pos.copy(at); this.rel.copy(rel); } }
    else if (name === 'follow') { // under a throwing lip there is only room closer in
      const near = p.clone().addScaledVector(c.Y, 1.3), wet = () => W.inside(this.pos.x, this.pos.y, this.pos.z) || W.inside(this.pos.x, this.pos.y - .25, this.pos.z); for (let i = 0; i < 9 && wet(); i++) this.pos.lerp(near, .22); this.rel.copy(this.pos).sub(p);
    } else if (name !== 'top' && name !== 'nose') { at.copy(this.pos); dry(.3); this.pos.copy(at); }
    if (shake) { const j = s => Math.sin(t * 1.7 + s) * .5 + Math.sin(t * 3.1 + s * 2.3) * .3 + Math.sin(t * 7.3 + s * 4.1) * .08, D = this.pos.distanceTo(this.look) * shake; this.look.x += j(1) * D; this.look.y += j(5) * D * .7; this.look.z += j(9) * D; }
    this.wet = name === 'under' && W.inside(this.pos.x, this.pos.y, this.pos.z); this.up = up; return this;
  }
}
// ---------- the bar at the bottom of the screen ----------
export class ReplayBar {
  constructor(film, { seek, close }) {
    this.film = film; const $ = q => document.querySelector(q); this.el = $('#replay'); this.range = $('#scrub'); this.play = $('#rplay'); this.speed = $('#rspeed'); this.time = $('#rtime');
    this.chips = CAMERAS.map(([k, name, tip], i) => { const b = document.createElement('button'); b.textContent = name; b.title = tip + (i < 10 ? ` (${i})` : ''); b.onclick = () => { film.choose(k); b.blur(); }; $('#cams').append(b); return b; });
    this.play.onclick = () => { this.toggle(); this.play.blur(); }; this.speed.onclick = () => { this.slower(); this.speed.blur(); }; $('#rclose').onclick = close;
    let was = true; const go = warm => seek(this.range.valueAsNumber * film.length, warm); this.range.addEventListener('pointerdown', () => { was = film.playing; film.playing = false; }); this.range.addEventListener('input', () => go(false)); this.range.addEventListener('change', () => { go(true); film.playing = was && film.t < film.length - .05; was = film.playing; this.range.blur(); });
    window.addEventListener('keydown', e => {
      if (!film.on || e.metaKey || e.ctrlKey || e.altKey) return; const c = e.code, n = /^Digit(\d)$/.exec(c), step = s => { const i = CAMERAS.findIndex(q => q[0] === film.pick); film.choose(CAMERAS[(i + s + CAMERAS.length) % CAMERAS.length][0]); };
      if (document.querySelector('#liveSound')?.matches(':popover-open')) return;
      if (n) film.choose(CAMERAS[+n[1]][0]); else if (c === 'ArrowRight' || c === 'ArrowLeft') step(c === 'ArrowRight' ? 1 : -1); else if (c === 'Space') this.toggle(); else if (c === 'KeyS') this.slower(); else if (c === 'KeyR') { film.playing = true; seek(0, false); } else if (c === 'Comma' || c === 'Period') { seek(clamp(film.t + (c === 'Comma' ? -2 : 2), 0, film.length), true); } else if (c === 'Escape' || c === 'KeyV') close(); else if (c === 'Tab' || c === 'Enter') return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    this.seek = seek;
  }
  toggle() { const f = this.film; if (!f.playing && f.t > f.length - .05) this.seek(0, false); f.playing = !f.playing; }
  slower() { const r = [1, .5, .25]; this.film.rate = r[(r.indexOf(this.film.rate) + 1) % 3]; }
  sync() {
    const f = this.film, put = (e, k, v) => { if (e[k] !== v) e[k] = v; }, show = f.pick === 'auto' ? f.cam : null;
    if (!this.range.matches(':active')) this.range.value = f.t / f.length; put(this.time, 'textContent', `${f.t.toFixed(1)} s`); put(this.speed, 'textContent', { 1: '1×', .5: '½×', .25: '¼×' }[f.rate]); this.play.classList.toggle('paused', !f.playing); this.play.setAttribute('aria-label', f.playing ? 'Pause' : 'Play');
    this.chips.forEach((b, i) => { const k = CAMERAS[i][0]; b.setAttribute('aria-pressed', k === f.pick); b.classList.toggle('live', k === show); });
  }
}
