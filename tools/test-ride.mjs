// Headless surfer: checks that every break, size and direction can be caught and ridden.
import fs from 'fs'; import { setTable, Waves, Surfer } from '../js/sim.js'; import { BREAKS, sizesAt } from '../js/breaks.js';
setTable(fs.readFileSync(new URL('../assets/wave.bin', import.meta.url)).buffer.slice(0)); let TRIM = () => 0; const HOLD = process.argv.includes('-hold'), V = process.argv.includes('-v');
export function ride(key, size, dir, assist, leanF = () => 0, dt = 1 / 144, log = V) {
  const W = new Waves(key, size, dir), S = new Surfer(W, assist); let out = 'timeout', t = 0, seen = '', res = {};
  for (; t < 90; t += dt) {
    const w = W.nearest(S.X), ta = (S.pos[0] - w.x) / W.c; const inp = { paddle: S.state !== 'ride' && ((ta > 0 && ta < 5) || HOLD) ? .8 : S.state === 'prone' ? .8 : 0, turn: 0, popup: S.caught && S.state === 'prone' && S.v[0] > W.c * .6, lean: S.ride ? leanF(S.ride.t) : 0, trim: S.ride ? TRIM(S.ride.t) : 0, crouch: .6, stall: 0 };
    const ev = S.step(dt, inp); for (const e of ev) { seen += e.split(':')[0] + ' '; if (e === 'done' || e.startsWith('wipe') || (e === 'missed')) { out = e; } }
    if (S.state === 'ride' && S.ride.t > 1.5) { const f = Math.atan2(S.h[0], S.h[2] * w.dir) * 57.3; res.y0 = Math.min(res.y0 ?? 9, S.s.xi); res.y1 = Math.max(res.y1 ?? -9, S.s.xi); res.h0 = Math.min(res.h0 ?? 999, f); res.h1 = Math.max(res.h1 ?? -999, f); res.v0 = Math.min(res.v0 ?? 99, S.v[2] * w.dir); res.v1 = Math.max(res.v1 ?? 0, S.v[2] * w.dir); res.z0 = Math.min(res.z0 ?? 99, S.zeta); res.z1 = Math.max(res.z1 ?? -99, S.zeta); }
    if (log && S.state !== 'sit' && Math.floor(t / .5) !== Math.floor((t - dt) / .5)) console.log(t.toFixed(1), S.state, 'xi', S.s.xi.toFixed(2), 'p', S.s.p.toFixed(2), 'z', S.z.toFixed(0), 'zeta', (S.zeta || 0).toFixed(2), 'v', S.v.map(x => x.toFixed(1)).join(','), 'y', S.pos[1].toFixed(1), 'vp', w.vp.toFixed(1), 'bal', S.balance.toFixed(2), S.barrel ? 'BARREL' : '', 'turn', (S.turnRate || 0).toFixed(1));
    if (out !== 'timeout') break;
  }
  return { out, seen, range: `face ${res.y0?.toFixed(2)}..${res.y1?.toFixed(2)} heading ${res.h0?.toFixed(0)}..${res.h1?.toFixed(0)}deg along ${res.v0?.toFixed(1)}..${res.v1?.toFixed(1)}m/s lip ${res.z0?.toFixed(1)}..${res.z1?.toFixed(1)}`, ...(S.ride ? { t: S.ride.t.toFixed(1), barrel: S.ride.barrel.toFixed(1), kmh: (S.ride.top * 3.6).toFixed(0), z: S.z.toFixed(0) } : {}) };
}
if (V) console.log(ride(process.argv[3] || 'teahupoo', +(process.argv[4] || 1), 'natural', 0));
else if (process.argv.includes('-lean')) for (const k in BREAKS) for (const a of [0, 1, 2]) { const o = { carve: t => Math.sin(t * 1.6), beach: t => (t > 1 ? 1 : 0), lip: t => (t > 1 ? -1 : 0), snaps: t => (t % 3 < .8 ? 1 : t % 3 < 1.7 ? -1 : 0) }, T = { drive: t => (t > 2 ? 1 : 0), stall: t => (t > 3 && t < 7 ? -1 : 0) }; for (const n in T) { TRIM = T[n]; const r = ride(k, 1, 'left', a); console.log(k, a, n, r.out, r.t, 'barrel', r.barrel, r.kmh, r.range); } TRIM = () => 0; for (const n in o) { const r = ride(k, 1, 'left', a, o[n]); console.log(k, a, n, r.out, r.t, 'barrel', r.barrel, r.kmh, r.range); } }
else for (const k in BREAKS) for (const s of sizesAt(BREAKS[k])) for (const d of ['left', 'right']) for (const a of [0, 1, 2]) { const r = ride(k, s, d, a); console.log(k, s, d, a, r.out, r.t, 'barrel', r.barrel, r.kmh + 'km/h', 'z', r.z); }
