// Wave field + surfer physics. No rendering code here, so it also runs headless in Node (tools/test-ride.mjs).
import { WINDS, spectrum } from './conditions.js';
import { BREAKS, SECTIONS } from './breaks.js';
export const NC = 192, NP = 96, XM = 6, WB = 3, G = 9.81, NW = 3;
const SHB = Math.sinh(WB);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const h2f = h => { const s = h & 0x8000 ? -1 : 1, e = h >> 10 & 31, m = h & 1023; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * (m / 1024); };

let T = null; export const setTable = buf => { const u = new Uint16Array(buf); T = new Float32Array(u.length); for (let i = 0; i < u.length; i++) T[i] = h2f(u[i]); };
const row = new Float32Array(12);
function table(xi, p, hollow) { // bilinear in (label, phase), blended between hollow and rolling families
  const s = (Math.asinh(xi / XM * SHB) / WB + 1) * .5 * (NC - 1), r = clamp(p, 0, 1) * (NP - 1);
  const c0 = clamp(Math.floor(s), 0, NC - 2), r0 = clamp(Math.floor(r), 0, NP - 2), a = s - c0, b = r - r0;
  for (let k = 0; k < 12; k++) {
    let v = 0;
    for (let f = 0; f < 2; f++) { const w = f ? 1 - hollow : hollow; if (w <= 0) continue; const o = ((f * NP + r0) * NC + c0) * 12 + k, n = NC * 12; v += w * ((T[o] * (1 - a) + T[o + 12] * a) * (1 - b) + (T[o + n] * (1 - a) + T[o + n + 12] * a) * b); }
    row[k] = v;
  }
  return row;
}
export const P0 = q => q > 0 ? .45 * Math.exp(-q / 3) : .45 + .55 * (1 - Math.exp(q / 3.667));
// One end of the broken stretch against the other, and one peak against the next, without a crease where they meet.
const smax = (a, b) => { const h = Math.max(1.2 - Math.abs(a - b), 0) / 1.2; return Math.max(a, b) + h * h * .3; };
export class Waves {
  constructor(key, size, dirPref, wind = 'offshore') {
    this.wind = WINDS[wind]; this.chop = spectrum(wind, BREAKS[key].depth);
    this.hollow = clamp(BREAKS[key].hollow + this.wind.lift, .08, 1);
    const b = this.b = BREAKS[key]; this.H = b.sizes[size]; this.t = 0;
    this.dir = dirPref === 'left' ? -1 : dirPref === 'right' ? 1 : b.dir; this.both = dirPref === 'natural' && b.both;
    this.tide = Date.now() / 44712e3 * 6.28318; /* 12.42 hours from high water to high water; it only changes how foamy the lips look */ this.c = Math.sqrt(G * 1.75 * this.H) * .98; this.zEnd = 150; this.xEnd = 190 * clamp(Math.sqrt(this.H / 9), 1, 1.2); /* where the reef shelf ends and the wave starts to die; faster giants run further in */ this.list = []; this.spacing = Math.max(140, this.H * 13.5);
    this.reach = Math.max(b.peak.reach, 40 / this.H); /* the reef does not shrink with the swell, so a small wave bends less */ this.floor = b.depth + b.peak.draw * this.H; /* sea bed below mean sea level: with the water drawn off it, what is left over the reef is `depth` */ const x0 = Math.min(-150, -this.c * 13.2);
    for (let i = 0; i < NW; i++) this.list.push(this.make(x0 - i * this.spacing, i));
    this.n = NW;
  }
  make(x, i) {
    const b = this.b, H = this.H * (.92 + .16 * Math.random());
    // How much old foam this wave drags up into its lip. The first wave after a lull finds clean water, and a bigger one breaks out past what the others left.
    const seed = Math.random() * 40, nth = i % 3, coat = .10 + .24 * nth - 2.2 * (H / this.H - 1) - .16 * Math.sin(this.tide + this.t / 7116) + .22 * this.wind.rough + .3 * ((b.churn || 1) - 1) + .5 * (seed * 7.13 % 1 - .5);
    // No two break alike: how wide the peak already is, how much the line bends, and now and then a whole section going at once.
    const r = k => seed * k % 1, k = b.peak, dir = this.both && r(3.77) < b.both ? -this.dir : this.dir;
    const pk = { gap0: k.gap * (.55 + .9 * r(5.31)) + (r(9.17) < .12 ? 4 : 0), bend: k.bend * H * (.75 + .5 * r(2.63)), twin: k.twin * (.85 + .4 * r(6.71)), wide: k.wide * (.4 + 1.2 * r(8.37)), n2: -99, zo: 0, zc: 0, z2: 0, side: dir };
    return { ...pk, coat, x, H, setPeak: H / this.H - 1, dir, zb: 0, S: .42, fade: 0, hollow: this.hollow, seed, vp: b.vp * Math.sqrt(H / b.sizes[1]) * .5 + b.vp * .5, vo: b.vp * b.peak.other, zt: 1.4, locked: false, id: i, zEnd: this.zEnd, spit: 99, z0: 0, xe: this.calmX || this.xEnd };
  }
  step(dt, sx, sz, ready, charging = false, pick = 0) {
    this.t += dt; let minx = 0;
    for (const w of this.list) {
      w.x += this.c * dt; w.S = .42 + .58 * ss(-165, -24, w.x); w.fade = ss(-640, -390, w.x) * (1 - .97 * ss(w.xe, w.xe * 1.58, w.x)); w.spit += dt;
      if (!w.locked) {
        // Reef ledge mechanics: spin toward shore (ready) to line up on the takeoff shoulder (.85);
        // paddle outside the ledge (sx < -22) to scratch over a towering unbroken green wall, or get caught on the ledge where the lip pitches!
        const ta = (sx - (w.x + .72 * w.H)) / this.c;
        const ledgeZt = mix(1.08, -.26, ss(-26, -7, sx)) - (w.setPeak || 0) * 1.3;
        const targetZt = ready ? .85 : ledgeZt;
        w.zt += (targetZt - w.zt) * Math.min(1, dt * 2.8);
        // Where the reef breaks both ways you pick your way before it gets to you, and the peak slides over to your other side.
        if (this.both && ready && Math.abs(pick) > .35 && ta > 1.7 && ta < 11) w.want = pick > 0 ? -1 : 1;
        if (w.want) { w.side = clamp(w.side + w.want * dt * 1.7, -1, 1); w.dir = w.side < 0 ? -1 : 1; if (Math.abs(w.side) === 1) w.want = 0; }
        // The peak stands up, starts to break in the middle, and is this wide by the time it arrives.
        const run = w.vp * Math.max(0, ta), half = .5 * Math.max(-3 * w.H, w.gap0 * w.H - run * (1 + this.b.peak.other)), pc = sz - w.side * (w.zt * w.H + run + half);
        w.zb = pc + w.dir * half; w.zo = pc - w.dir * half; w.zc = pc + w.side * half; w.z0 = w.zb + w.dir * w.H * .9; if (ta < .02) w.locked = true;
        w.z2 = w.zc - w.side * w.twin * w.H;
      } else {
        // the middle of the crescent goes with the pocket, so the line curves away to both sides of you
        w.zo -= w.dir * w.vo * dt; w.zc += w.dir * w.vp * dt; w.zb += w.dir * w.vp * dt; w.z0 += w.dir * w.vp * dt * .85; } // the peak of a wedge runs along with the lip, so the wave keeps its size under you
      if (w.twin) w.n2 = mix(-3, w.wide, ss(-70, 50, w.x));
      minx = Math.min(minx, w.x);
    }
    for (const w of this.list) if (w.x > this.xEnd * 1.58) { this.n++; const lull = this.n % 3 === 0 ? this.spacing * .8 : 0; Object.assign(w, this.make(Math.min(minx - this.spacing, -560) - lull, this.n)); minx = w.x; }
  }
  // 0 = clean, glassy lip, 1 = coated. It picks up more as the wave runs in over water where others have already broken. Drawing only.
  coat(w) { return clamp(w.coat + .38 * ss(10, 130, w.x), 0, 1); }
  // Someone is sitting inside. Waves still behind them run out of size before they get there.
  shelter(x, ridden) { this.calmX = x * .56; for (const w of this.list) if (w !== ridden) w.xe = Math.min(w.xe, this.calmX); }
  nearest(x, z) { let b = this.list[0], d = 1e9; for (const w of this.list) { const q = Math.abs(x - w.x - (z === undefined ? 0 : this.bend(w, z))); if (q < d) { d = q; b = w; } } return b; }
  // The crescent: how far ahead of its middle the crest has run at z.
  bend(w, z) { const u = (z - w.zc) / (this.reach * w.H); return w.bend * u * u / (1 + u * u); }
  // Wave heights ahead of the lip. Negative is broken water, which lies between the two ends running away from the peak, and on the next peak along.
  zet(w, z) { const H = w.H, d = w.dir; return -smax(-smax((z - w.zb) * d / H, (w.zo - z) * d / H), w.n2 - Math.abs(z - w.z2) / H); }
  // The water drawn off the reef, as a share of the wave's size: the trough and the face drop below the sea in front and behind.
  lev(w, xi, p) { return -this.b.peak.draw * ss(.5, 1, w.S) * ss(-2.6, -.7, xi) * ss(4.6, 1.6, xi) * ss(.1, .45, p) * (1 - .7 * ss(.75, 1, p)); }
  wob(w, z) { return this.bend(w, z) + 1.1 * Math.sin(z * .045 + w.seed) + .5 * Math.sin(z * .11 + w.seed * 2); }
  // Short oblique groups crossing the crest advance and retard the peel locally.
  lag(w,z) {
    const x=z/w.H, t=this.t*Math.sqrt(G/w.H), a=w.seed;
    return this.wind.lift*.92 + (.55+.49*this.wind.rough)*
      (.047*Math.sin(x*3.1+a-t*1.76)+.018*Math.sin(x*8.3-a*2+t*2.88)+.007*Math.sin(x*19+a*3-t*4.36));
  }
  phase(w, z) { return P0(this.zet(w, z) + this.lag(w,z)) * w.S * (1 - .62 * ss(-15, 40, z * w.dir - w.zEnd)); }
  hs(w, z) { return w.fade * (1 - this.b.peak.fall * ss(1.5, 8, Math.min((w.zo - z) * w.dir / w.H, Math.abs(z - w.z2) / w.H - w.n2))) * (1 - .5 * ss(-15, 60, z * w.dir - w.zEnd)) * (1 + .05 * Math.sin(z * .05 + w.seed)) * (1 - (this.b.wedge || 0) * (1 - Math.exp(-(((z - w.z0) / (w.H * 2.4)) ** 2)))); }
  // surface point for a water label (X,z)
  at(X, z, w = this.nearest(X, z)) {
    const H = w.H, e = .25, wob = this.wob(w, z), xi = (X - w.x - wob) / H;
    let P = [X, 0, z], TX = [1, 0, 0], TZ = [0, 0, 1], p = 0, inside = Math.abs(xi) < XM, foam = 0, ao = 1, hs = 0, thick = 2;
    if (inside) {
      p = this.phase(w, z); hs = this.hs(w, z); const pz = (this.phase(w, z + e) - this.phase(w, z - e)) / (2 * e), hz = (this.hs(w, z + e) - this.hs(w, z - e)) / (2 * e), xz = -(this.wob(w, z + e) - this.wob(w, z - e)) / (2 * e) / H;
      const r = table(xi, p, w.hollow); P[0] += H * hs * r[0]; P[1] += H * hs * r[1]; TX = [1 + hs * r[4], hs * r[5], 0];
      TZ[0] = H * (hz * r[0] + hs * (r[6] * pz + r[4] * xz)); TZ[1] = H * (hz * r[1] + hs * (r[7] * pz + r[5] * xz)); 
      const l = this.lev(w, xi, p), lx = (this.lev(w, xi + .02, p) - this.lev(w, xi - .02, p)) / .04, lp = (this.lev(w, xi, p + .01) - this.lev(w, xi, p - .01)) / .02;
      P[1] += H * hs * l; TX[1] += hs * lx; TZ[1] += H * (hz * l + hs * (lp * pz + lx * xz)); ao = r[8]; foam = r[9]; thick = r[3];
    }
    for (const [a, kx, kz, om] of this.chop) { const f = kx * X + kz * z - om * this.t; P[1] += a * Math.sin(f); const d = a * Math.cos(f); TX[1] += d * kx; TZ[1] += d * kz; }
    return { P, TX, TZ, N: nrm(cross(TZ, TX)), p, xi, w, foam, ao, thick, hs };
  }
  // is a world point under water / inside the lip? (even-odd test against the cross-section at that z)
  inside(x, y, z) {
    const w = this.nearest(x, z), R = 1.75 * w.H, wx = w.x + this.wob(w, z); if (Math.abs(x - wx) > 5.5 * w.H) return y < this.at(x, z, w).P[1];
    let c = false, a = null; const n = 54;
    for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, X = wx + (u * .35 + u * u * u * .65) * R * (Math.abs(x - wx) > 1.3 * w.H ? 3.2 : 1); const q = this.at(X, z, w).P; if (a && (a[0] > x) !== (q[0] > x)) { const yy = a[1] + (q[1] - a[1]) * (x - a[0]) / (q[0] - a[0]); if (yy > y) c = !c; } a = q; }
    return c;
  }
}

const rot = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), x = cross(k, v), d = dot(k, v) * (1 - c); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
export class Surfer {
  constructor(waves, assist) { this.W = waves; this.assist = [.95, .65, .2][assist]; this.level = assist; this.sit(0, 0); this.best = { barrel: 0, speed: 0 }; }
  sit(X, z) { this.X = X; this.z = z; this.v = [0, 0, 0]; this.h = [1, 0, 0]; this.state = 'sit'; this.time = 0; this.balance = 1; this.lean = 0; this.prevLean = 0; this.pumpE = 0; this.wave = null; this.s = this.W.at(X, z); this.pos = this.s.P.slice(); this.boost = 0; this.air = 0; this.prevCrouch = 0; this.vr = 0; this.slip = 0; this.accelN = 0; this.barrel = false; this.lipT = 0; this.trim = 0; this.foamT = 0; this.tailWhip = 0; this.sprayPower = 0; this.tailSlide = 0; this.spin = 0; this.moveCd = 0; this.duck = 0; this.duckT = 0; this.duckCd = 0; this.duckDeep = false; this.duckPassed = false; this.passedId = -1; }
  set(st) { this.state = st; this.time = 0; }
  // inp: paddle 0..1 (stroke thrust), turn -1..1 (+ = left/CCW, - = right/CW), sit (bool), duck (bool), popup, lean -1..1 (right +), crouch 0..1, stall 0..1
  step(dt, inp) {
    const W = this.W, ev = []; this.time += dt; const st = this.state;
    this.duckCd = Math.max(0, (this.duckCd || 0) - dt);
    if (st === 'sit' && (inp.paddle > .15 || (inp.duck && this.h[0] < .25))) { this.set('prone'); ev.push('prone'); }
    if (st === 'prone' && !this.caught && !this.duckT && ((inp.sit && this.time > .35) || (inp.paddle < .05 && Math.abs(inp.turn || 0) < .1 && this.time > 5 && Math.hypot(this.v[0], this.v[2]) < 1 && !inp.keepProne))) { this.set('sit'); ev.push('sit'); }
    this.effort = (this.effort || 0) + (inp.paddle - (this.effort || 0)) * Math.min(1, dt * 2.2);
    const liningUp = this.state === 'prone' && this.effort > .12 && this.h[0] > .45;
    const chargingOut = this.state === 'prone' && (this.effort > .12 || this.duckT > 0) && this.h[0] < -.25;
    W.step(dt, this.pos[0], this.z, liningUp, chargingOut, inp.pick ?? inp.turn ?? 0);
    if (st === 'wipe') return ev;
    const old = this.s, w = W.nearest(this.X, this.z); if (st !== 'ride' && w.dir !== this.way && this.wayOf === w.id) ev.push('way:' + w.dir); this.way = w.dir; this.wayOf = w.id; let s = W.at(this.X, this.z, w);
    // move with velocity, then solve for the water label underneath
    let tgt = [0, 1, 2].map(i => this.pos[i] + this.v[i] * dt);
    for (let k = 0; k < 3; k++) { const d = [tgt[0] - s.P[0], tgt[1] - s.P[1], tgt[2] - s.P[2]], a = dot(s.TX, s.TX), b = dot(s.TX, s.TZ), c = dot(s.TZ, s.TZ), e = dot(d, s.TX), f = dot(d, s.TZ), D = a * c - b * b || 1; this.X += clamp((e * c - f * b) / D, -.4, .4); this.z += clamp((f * a - e * b) / D, -.4, .4); s = W.at(this.X, this.z, w); }
    const N = s.N, H = w.H, c = W.c, onWave = Math.abs(s.xi) < 3 && s.hs > .3;
    this.pos = s.P.slice(); this.s = s;
    // velocity must match the moving surface along its normal
    const s0 = this.surfVel(w, s), vn = dot(s0, N) - dot(this.v, N); this.accelN = mix(this.accelN, clamp(vn / dt, -40, 60), .1); for (let i = 0; i < 3; i++) this.v[i] += N[i] * vn;
    // water moving past: Bernoulli flow up the face in the wave's frame.
    // On an unbroken swell (p < .44), orbital drift on a paddling-out surfer is mild (~25% of c) so the wave rolls cleanly underneath;
    // once the crest pitches (p > .44), crest velocity reaches c (Stokes breaking) unless duck-diving deep beneath the vortex!
    const tx = nrm(s.TX); let u = [0, 0, 0];
    if (onWave) {
      const q = Math.sqrt(Math.max(c * c - 2 * G * Math.max(0, s.P[1]) * .9, .1 * c * c));
      u = [c - tx[0] * q, -tx[1] * q, 0];
      const catchingOrRiding = st === 'ride' || (st === 'prone' && this.h[0] > .45);
      const orbitalScale = catchingOrRiding ? 1 : mix(.24, 1, ss(.42, .51, s.p)) * (1 - .82 * clamp(this.duck || 0, 0, 1));
      const k = ss(3, 2, Math.abs(s.xi)) * orbitalScale;
      u = u.map(x => x * k);
    }
    this.water = u;
    let h = this.h; const hn = dot(h, N); h = nrm([h[0] - N[0] * hn, h[1] - N[1] * hn, h[2] - N[2] * hn]);
    const vr = [this.v[0] - u[0], this.v[1] - u[1], this.v[2] - u[2]], sp = len(vr); let side = nrm(cross(h, N)); // side = surfer's right
    const vf = dot(vr, h), vl = dot(vr, side); this.vr = sp; this.slip = vl;
    const gt = [N[0] * G * N[1], -G + N[1] * G * N[1], N[2] * G * N[1]]; // gravity along the surface
    let kf, kl, turn = 0;
    if (st === 'sit') {
      kf = .9; kl = 1.2;
      this.duck = 0; this.duckT = 0;
      const tIn = clamp(inp.turn || 0, -1, 1);
      turn = tIn * 2.15;
      this.spin += (clamp(-tIn, -1, 1) - this.spin) * Math.min(1, dt * 10);
      this.tailWhip *= Math.exp(-dt * 8); this.sprayPower = 0; this.tailSlide = 0;
      for (let i = 0; i < 3; i++) this.v[i] += -vr[i] * Math.min(1, dt * 1.6);
      // Gentle lineup hold only far inside or far outside so the surfer can freely paddle toward waves
      if (this.ashore) ; // resting inside after a ride
      else if (this.pos[0] > 14) this.v[0] -= clamp((this.pos[0] - 14) * .04, 0, .4) * dt * 3;
      else if (this.pos[0] < -64) this.v[0] += clamp((-64 - this.pos[0]) * .04, 0, .4) * dt * 3;
      // Sitting right in the impact zone when a heavy wave pitches over you sweeps you over the falls!
      if (onWave && s.hs > .45 && s.p > .46 && s.xi > -.42 && s.xi < .72) {
        this.wave = w;
        ev.push(s.xi < .22 ? 'wipe:Caught sitting on the peak and sucked over the falls!' : 'wipe:Caught inside! Paddle out or duck dive.');
      }
    }
    else if (st === 'prone') {
      const tIn = clamp(inp.turn || 0, -1, 1);
      const facingShore = h[0] > .45, facingSea = h[0] < -.20;
      // --- Duck dive lifecycle: push nose deep, knife under the vortex, scoop out the back
      if (inp.duck && !this.caught && this.duckT <= 0 && this.duckCd <= 0 && !facingShore) {
        this.duckT = .001; this.duckDeep = false; this.duckPassed = false;
        // Forward knife-in lunge as you sink the rails and kick the tail
        for (let i = 0; i < 3; i++) this.v[i] += h[i] * 1.85;
        ev.push('duck');
      }
      if (this.duckT > 0) {
        this.duckT += dt;
        const dur = inp.duck && this.duckT < 1.55 ? 2.65 : 2.15;
        const uD = this.duckT / dur;
        this.duck = uD < .17 ? ss(0, .17, uD) : uD < .76 ? 1 : 1 - ss(.76, 1, uD);
        if (this.duck > .68) this.duckDeep = true;
        if (onWave && s.xi < .25) this.duckPassed = true;
        if (uD >= 1) {
          this.duck = 0; this.duckT = 0; this.duckCd = .38;
          ev.push(this.duckPassed ? 'duck_clear' : 'duck_up');
        }
      } else {
        this.duck = 0;
      }
      const ducking = this.duck > .18;
      kf = this.onFace && facingShore && s.xi < .56 ? .03 : ducking ? .14 : .22; kl = 1.2;
      const spinGain = ducking ? .35 : (inp.paddle < .35 ? 1.85 : 1.15);
      // Only assist alignment toward shore when the surfer is already turned toward shore and not actively spinning
      const autoAlign = facingShore ? -clamp(this.yawErr(h) * 1.15, -.75, .75) * (1 - Math.min(1, Math.abs(tIn) * 1.4)) : 0;
      turn = tIn * spinGain + autoAlign;
      this.spin += (clamp(-tIn, -1, 1) - this.spin) * Math.min(1, dt * 10);
      this.tailWhip *= Math.exp(-dt * 8); this.sprayPower = 0; this.tailSlide = 0;
      if (this.time < .2) this.caught = false;
      // Stronger forward paddle propulsion when charging out to sea so pressing W clearly drives you forward through the water
      const outGain = facingSea ? 3.8 : 2.5;
      this.boost = this.effort * (this.level === 2 ? outGain * .88 : outGain) * (ducking ? .45 : 1);
      let ta = 99; for (const q of W.list) if (q.x < this.pos[0]) ta = Math.min(ta, (this.pos[0] - q.x - q.H * .7) / c);
      // Channel current holds idle surfers in the takeoff zone without ever pushing an actively paddling surfer backward!
      if (facingShore) {
        if (ta > 4 && !this.caught) this.boost *= Math.max(.22 * ss(34, 24, this.pos[0]), ss(24, 10, this.pos[0]));
        if (!this.caught && !onWave && this.effort < .12 && this.pos[0] > 12) this.v[0] -= dt * .45;
      } else if (this.pos[0] < -72) {
        this.boost *= ss(-88, -70, this.pos[0]);
      }
      for (let i = 0; i < 3; i++) this.v[i] += h[i] * this.boost * dt;
      // Also damp world-backward shoreward wash when actively paddling or duck-diving out to sea
      if (facingSea && onWave && !ducking && this.effort > .25 && this.v[0] > 0) {
        this.v[0] -= Math.min(this.v[0], this.effort * 3.8 * dt);
      }
      const face = onWave && s.xi > -.25 && s.xi < .58 && s.TX[1] < -.2; this.onFace = face;
      if (face && facingShore && this.effort > .12) { const a = (c - this.v[0]) * (this.level === 2 ? 1.1 : 3.0) * ss(.12, .4, this.effort) * ss(.57, .3, s.xi); this.v[0] += a * dt; if (!this.caught && this.v[0] > c * .55) { this.caught = true; ev.push('caught'); } }
      if (!face && !onWave) this.caught = false;
      if (inp.popup && !ducking) { if (this.caught || (face && facingShore && this.v[0] > c * .4)) { this.set('ride'); this.wave = w; w.locked = true; this.ride = { t: 0, barrel: 0, top: 0, score: 0, turns: 0, sec: 0, deep: 0, H: w.H, cur: 0, moves: [], didBT: false, up: 0, kick: 0 }; ev.push('ride'); } else ev.push('early'); }
      if (this.caught && s.p > .5 && s.xi < .16) { ev.push('wipe:Over the falls. Pop up sooner.'); }
      if (this.caught && s.xi < -.5) { this.caught = false; ev.push('missed'); }
      // --- Paddling over a wave vs duck-diving: real risk of getting pitched over the falls or blasted by the lip!
      if (!this.caught && !facingShore && onWave && s.hs > .45) {
        const duckDepth = this.duck || 0;
        // 1. Crest / pitching lip zone: if the wave is breaking (s.p > .445) as you try to paddle over the top without duck-diving deep,
        // the drawing lip sucks you back and hurls you over the falls!
        const lipBreak = s.p > (.445 - .015 * w.hollow) && s.p < .80 && s.xi > -.42 && s.xi < .44;
        // 2. Impact / whitewater detonation zone in front of the breaking lip
        const impactZone = s.p > .54 && s.xi >= .44 && s.xi < 1.28;
        const neededDepth = lipBreak ? (.50 + .22 * ss(8, 16, H) * w.hollow) : impactZone ? (.44 + .18 * ss(8, 16, H)) : 0;
        if (neededDepth > 0 && duckDepth < neededDepth) {
          this.wave = w; this.duck = 0; this.duckT = 0;
          if (lipBreak) {
            ev.push(duckDepth > .15
              ? 'wipe:Too shallow! Caught by the pitching lip and thrown over the falls.'
              : 'wipe:Pitched! The lip broke as you paddled over and sucked you over the falls.');
          } else {
            ev.push('wipe:Detonated by the falling lip! Duck dive deeper before impact.');
          }
        } else if (!ducking && s.xi < -.45 && s.xi > -1.3 && s.p <= (.445 - .015 * w.hollow) && this.passedId !== w.id) {
          // Cleanly paddled up the face and punched over the unbroken crest!
          this.passedId = w.id;
          ev.push('crest_over');
        }
      }
    } else if (st === 'ride') {
      const R = this.ride; R.t += dt; this.spin = 0; this.duck = 0; this.duckT = 0; this.moveCd = Math.max(0, (this.moveCd || 0) - dt);
      const dir = w.dir, zeta = (this.z - w.zb) * dir / H; this.zeta = zeta;
      // --- section script: the lip speeds up or slows down so the wave barrels and opens around you
      // A giant reaches the end of the shelf sooner, so its script runs a little faster.
      const SC = SECTIONS[W.b.sections], pace = Math.min(1, W.xEnd / c / 16.4); while (R.t > SC[R.sec][0] * pace) R.sec++; const [, zs, hk] = SC[R.sec];
      const hw = clamp(W.hollow * hk, 0, 1); if (!this.barrel || hw > w.hollow) w.hollow += (hw - w.hollow) * Math.min(1, dt * .7); // the tube never softens onto a head that is still inside it
      // what the surfer is asking for: lean = rail (right +), trim = weight over the nose (+, drive) or the tail (-, stall)
      const lin = clamp(inp.lean, -1, 1), tin = clamp(inp.trim || 0, -1, 1);
      const leanRate = Math.abs(lin - (this.prevLean || 0)) / Math.max(dt, .004);
      this.prevLean = this.lean;
      this.lean += (lin - this.lean) * Math.min(1, dt * 11); this.trim = (this.trim || 0) + (tin - (this.trim || 0)) * Math.min(1, dt * 6);
      const vz = this.v[2] * dir, drive = Math.max(0, this.trim) * ss(2.9, 1.7, zeta), brake = clamp(Math.max(0, -this.trim) + inp.stall, 0, 1), auto = this.level < 2;
      // the lip still finds you, but it gives you room: drive and you race out in front, stall and it comes over you
      const zg = zs + drive * 1.7 - brake * (zs < 0 ? .35 : 1.5), follow = .62 * (1 - .60 * Math.max(drive, brake));
      const want = clamp(vz * (1 - .30 * drive + .12 * brake) + (zeta - zg) * H * follow, W.b.vp * .15, W.b.vp * 1.65);
      w.vp += (mix(W.b.vp, want, this.assist) - w.vp) * Math.min(1, dt * 2.2);
      kf = mix(.030, .024, inp.crouch) + brake * .12 - drive * .010; kl = 1.1;
      if (auto && inp.hit) w.vp = Math.min(w.vp, W.b.vp * .1); // guided: the curtain hesitates rather than guillotining you
      if (auto && !(R.kick && s.p < .48) && s.p > .38 && w.hollow > .5 && s.xi < .25) { this.v[0] += (.25 - s.xi) * H * 12 * dt; if (!this.level) this.X += (.25 - s.xi) * H * dt * 3.5; }
      // --- rails. A held lean carves for as long as you hold it; let go and the board settles back onto a trim line
      let down = -dir * this.lean; const edge = s.p > (auto ? .37 : .44) && w.hollow > .5, near = ss(edge ? .37 : .02, edge ? .20 : -.22, s.xi); if (auto) down = Math.max(down, -1 + 1.9 * near); // guided: never up into the falls
      // Kicking out: asked for, or a full lean up the face held long enough to mean it. In the barrel it waits for daylight. A hard lean to the beach calls it off.
      R.up = dir * lin > .9 && s.xi < .85 && h[2] * dir > .35 && !(this.cut > .15) ? R.up + dt * (this.barrel ? .55 : 1) : 0; // not while still coming round from a cutback
      if (!R.kick && R.t > 1.2 && (inp.kick || R.up > .9)) { R.kick = R.t; ev.push('kick'); }
      if (R.kick || R.up > .35 && auto) down = s.p > .47 ? Math.max(down, .1) : down; // under a throwing lip, stay low until it has been outrun
      if (R.kick && -dir * lin > .6 && s.xi > .15) R.kick = R.up = 0;
      const climb = R.kick && !this.barrel ? ss(.50, .45, s.p) : 0; // clear of the lip first, then up and over
      if (R.kick || R.up > .35) w.vp = Math.min(w.vp, W.b.vp * [.1, .2, .45][this.level]);
      const W1 = ss(.06, .55, Math.abs(down)), tz = nrm(s.TZ), q = Math.max(3, -dot(tx, [u[0] - c, u[1], 0]));
      const low = mix(.12, .06, ss(.7, 1, w.hollow)) * ss(9, 17, H) * (1 - ss(0, .5, down)); // on a giant you ride near the bottom, with the whole wall standing over you. A turn down the face starts from higher up, or it runs out onto the flat. Slabs are steep so low down that half of this is the limit
      const xt = clamp(mix(mix(.40 + low, Math.max(.58, .40 + low), ss(.42, .56, s.p) * ss(.4, .7, w.hollow)), .62, brake * .3) + down * .46 + drive * .10, edge ? .20 : -.12, .98);
      const cx = q + clamp((xt - s.xi) * H * 1.9, -13, 12), cz = dir * mix(Math.max(W.b.vp * 1.05, vz * .9), Math.max(vz, W.b.vp * .4), brake);
      const trimH = nrm([tx[0] * cx + tz[0] * cz, tx[1] * cx + tz[1] * cz, tx[2] * cx + tz[2] * cz]), line = [tz[0] * dir, tz[1] * dir, tz[2] * dir];
      // lean picks an angle on the wave: down points you at the beach, up points you at the lip. Keep the down lean on where the shoulder is open
      // and the turn carries on past the beach until you face the whitewater: a cutback. It closes off as the pocket comes near, so you come off the foam.
      const cutting = down > .55 && R.t > 1.6 && !this.barrel; this.cut = (this.cut || 0) + ((cutting ? 1 : 0) - (this.cut || 0)) * Math.min(1, dt * (cutting ? 2.4 : 4)); const room = ss(.51, .41, s.p);
      const open = ss(.40, .22, s.p), swing = down > 0 ? Math.max(.25, 1.34 - Math.acos(clamp(dot(trimH, line), -1, 1))) + 1.8 * this.cut * room / Math.max(down, .6) : 1.05 + .75 * open, side1 = dot(cross(line, tx), N) > 0 ? 1 : -1; let hd = rot(trimH, N, side1 * down * swing * (this.level === 2 ? 1.15 : 1));
      if (climb > 0) { const o = nrm([line[0] * .75 - tx[0], line[1] * .75 - tx[1], line[2] * .75 - tx[2]]); hd = nrm([0, 1, 2].map(i => mix(hd[i], o[i], climb))); }
      const err = Math.atan2(dot(cross(h, hd), N), dot(h, hd)), auth = ss(1, 7, sp), late = ss(0, .55, R.t);
      turn = clamp(err * (3.6 + 2.2 * W1), -4.4, 4.4) * (this.level === 2 ? .62 + .38 * W1 : 1) * auth * late; this.turnRate = turn;
      // --- tail whip & spray power: sharp turns whip the tail around and throw a fan of spray
      const sharpTurn = clamp((Math.abs(turn) - 1.25) / 2.25, 0, 1) * ss(4.2, 10.5, sp);
      const snapKick = sharpTurn * (1 + .40 * Math.max(0, -this.trim) + .30 * ss(.55, .15, s.xi) + .18 * clamp(leanRate * .15, 0, 1));
      const whipTarget = Math.sign(turn || -this.lean || 1) * clamp(snapKick, 0, 1);
      const whipRate = Math.abs(whipTarget) > Math.abs(this.tailWhip) ? 12 : 4.2;
      this.tailWhip += (whipTarget - this.tailWhip) * Math.min(1, dt * whipRate);
      const whipMag = Math.abs(this.tailWhip);
      this.tailSlide += (this.tailWhip * .22 - this.tailSlide) * Math.min(1, dt * 10);
      this.sprayPower = clamp(Math.max(clamp((Math.abs(turn) - .42) * .45, 0, 1) * ss(3.5, 9.5, sp), whipMag * 1.15), 0, 1);
      // Controlled fin release during peak tail whip so the tail kicks out and re-grips cleanly
      if (whipMag > .32) kl = mix(1.1, .68, ss(.32, .88, whipMag));
      // speed: gravity does the work; pumping, driving and a little help keep it alive
      const ext = clamp((this.prevCrouch - inp.crouch) / dt, 0, 4), al = Math.max(0, dot(h, line)); this.prevCrouch += (inp.crouch - this.prevCrouch) * Math.min(1, dt * 12); this.pumpE = mix(this.pumpE, ext, .05);
      const push = (this.pumpE * 2.6 + drive * 3.4 + this.assist * clamp((W.b.vp * (1.12 + .34 * drive - .45 * brake) - vz) * 1.5, 0, 6) * (1 - brake)) * al; for (let i = 0; i < 3; i++) this.v[i] += line[i] * push * dt * late; if (brake > .05) this.v[2] -= dir * Math.max(0, vz - W.b.vp * .35) * brake * 1.5 * dt;
      if (climb > 0) { // let the wave run on ahead underneath while still sliding along toward the shoulder
        kl *= 1 - .8 * climb; const go = c - (2.5 + .62 * Math.sqrt(G * H)), k = climb * Math.min(1, dt * 5);
        this.v[0] += (go - this.v[0]) * k; this.v[2] += (dir * Math.max(vz, W.b.vp * 1.1) - this.v[2]) * k;
      } else this.v[0] += clamp((c + clamp((W.bend(w, this.z + 1) - W.bend(w, this.z - 1)) * .5, -.5, .5) * this.v[2] - this.v[0]) * 1.2 + (xt - s.xi) * H * 1.3, -11, 11) * this.assist * (1 - .45 * W1) * dt * (s.p > .3 ? 1 : .4);
      // --- barrel, surf maneuvers, balance, danger
      const wasB = this.barrel; this.barrel = s.p > .53 && s.p < .8 && w.hollow > .55 && s.xi > .1 && s.xi < 1.05 && s.hs > .6;
      // Air gets squeezed out as the opening narrows, before the surfer clears it.
      if (this.barrel && R.cur > .55 && zeta > -.83 && vz > w.vp && w.spit > 3) w.spit = 0;
      if (this.barrel) { R.barrel += dt; R.cur += dt; R.deep = Math.max(R.deep, -zeta); R.score += dt * 120 * (1 + Math.max(0, -zeta)); }
      if (wasB && !this.barrel && s.p <= .53) { ev.push('exit:' + R.cur.toFixed(1)); if (w.spit > 3) w.spit = 0; R.cur = 0; } if (!wasB && this.barrel && R.cur === 0) ev.push('barrel');
      // Recognize classic surf maneuvers when carving cleanly outside the barrel
      const back = this.cut > .3 && s.p < .60 && sp > 4 && h[0] > 0 && h[2] * dir < -.42 * Math.hypot(h[0], h[2]), fresh = back && !this.wasBack; this.wasBack = back; // pointing back at the pocket by the compass, however steep the face
      if (!this.barrel && !R.kick && R.t > .9 && (fresh || this.moveCd <= 0 && sp > 6.5)) {
        let mv = null;
        if (fresh) {
          mv = ['Cutback', 'Carving back into the pocket', 160];
        } else if (whipMag > .60 && s.xi < .48) {
          mv = s.xi < .26 && s.p > .30 ? ['Lip snap', 'Throwing buckets off the top', 180] : ['Tail whip', 'Kicking the tail out', 150];
        } else if (!R.didBT && Math.abs(turn) > 1.45 && s.xi > .58 && down < -.32 && R.t < 4.8) {
          R.didBT = true;
          mv = ['Bottom turn', 'Setting the rail up the face', 120];
        } else if (s.p > .54 && s.xi < .24 && s.xi > -.12 && s.foam > .25) {
          mv = ['Floater', 'Gliding across the lip', 170];
        }
        if (mv) {
          this.moveCd = 3.2; R.turns++; R.score += mv[2];
          if (R.moves && !R.moves.includes(mv[0])) R.moves.push(mv[0]);
          ev.push(`move:${mv[0]}:${mv[1]}`);
        }
      }
      R.top = Math.max(R.top, len(this.v)); R.score += dt * (4 + Math.min(3, Math.abs(turn)) * sp * 1.9 + whipMag * 45);
      const foam = s.p > .79 && s.foam > .4; this.foamT = foam ? this.foamT + dt : Math.max(0, this.foamT - dt);
      const hard = Math.max(0, Math.abs(this.accelN) - 26) * (1 - .7 * inp.crouch); const drain = climb > .5 ? 0 : (foam ? .75 - .3 * inp.crouch : 0) + hard * .02 + Math.max(0, Math.abs(vl) - 6.8) * .09;
      this.balance = clamp(this.balance + dt * (.35 - drain * [.7, 1, 1.5][this.level]), 0, 1);
      if (this.balance <= 0) ev.push(foam ? 'wipe:The foam ball got you.' : 'wipe:Lost your balance.');
      if (s.p > .5 && s.p < .8 && w.hollow > .5 && s.xi < .10 && !this.level) this.X += (.18 - s.xi) * H * dt * 10; else if (s.p > .5 && s.p < .8 && w.hollow > .5 && s.xi < .07) ev.push('wipe:Sucked up and over the falls.');
      if (R.t > 1) { this.lipT = inp.hit && climb < .5 ? this.lipT + dt : 0; if (this.lipT > [.45, .22, .12][this.level]) ev.push(s.p > .45 ? 'wipe:Lip to the head. Stay low in there.' : 'wipe:Caught an edge.'); }
      if (s.xi < -.75 && (R.kick || s.p < .47 && dir * lin > .5)) { R.moves.push('Kick-out'); R.score += 90; R.over = true; }
      if (s.xi < -.75 || (R.t > 3 && (zeta > 6 || s.hs * w.H < 1.2)) || (R.t > 5 && s.p < .11) || (R.t > 5 && w.fade < .72)) ev.push('done'); if (this.z * dir > w.zEnd + 45) ev.push('done');
    }
    if (st !== 'sit') { // fins and rails: slippery lengthwise, locked sideways; duck-diving skips face gravity so you punch through
      const gScale = st === 'prone' ? (this.duck > .15 ? .04 : this.onFace ? 1 : .26) : 1;
      const f1 = vf / (1 + kf * Math.abs(vf) * dt), l1 = vl * Math.exp(-kl * Math.max(sp, 1.5) * dt * (st === 'ride' ? .75 : 1));
      for (let i = 0; i < 3; i++) this.v[i] += h[i] * (f1 - vf) + side[i] * (l1 - vl) + gt[i] * dt * gScale;
    }
    this.h = rot(h, N, turn * dt); this.N = N; this.last = { P: s.P.slice(), wx: w.x, X: this.X, z: this.z };
    return ev;
  }
  yawErr(h) { return Math.atan2(-h[2], h[0]); }
  lastP(o, s, i) { return s.P[i]; }
  surfVel(w, s) { // velocity of the surface pattern at a fixed label, by finite difference in time
    const W = this.W, d = .004, sv = [w.x, w.zb, W.t, w.zc]; w.x += W.c * d; if (w.locked) { w.zb += w.dir * w.vp * d; w.zc += w.dir * w.vp * d; } W.t += d; const S = w.S; w.S = .42 + .58 * ss(-165, -24, w.x); const b = W.at(this.X, this.z, w).P; w.S = S; [w.x, w.zb, W.t, w.zc] = sv; const a = s.P; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d];
  }
}
export { clamp, ss, mix, dot, cross, nrm, len, rot };
