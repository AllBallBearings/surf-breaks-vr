// The surfer can leave any wave early, over the back: every break, size, direction and level, by button and by holding a lean up the face.
// The button must always work. Holding a lean may still steer you up into a lip that is already throwing, mostly on the slabs. -v prints every ride; naming breaks runs just those.
import fs from 'fs'; import { setTable, Waves, Surfer } from '../js/sim.js'; import { BREAKS, sizesAt } from '../js/breaks.js';
setTable(fs.readFileSync(new URL('../assets/wave.bin', import.meta.url)).buffer.slice(0)); const V = process.argv.includes('-v'), dt = 1 / 144;
let seed = 7; Math.random = () => { seed = seed * 48271 % 2147483647; return seed / 2147483647; };
function kick(key, size, dir, assist, how, at) {
  const W = new Waves(key, size, dir), S = new Surfer(W, assist); let lean = 0, asked = 0;
  for (let t = 0; t < 90; t += dt) {
    const w = W.nearest(S.X), ta = (S.pos[0] - w.x) / W.c, riding = S.state === 'ride', go = riding && S.ride.t > at; if (go && !asked) asked = S.ride.t;
    lean += ((go && how === 'lean' ? w.dir : 0) - lean) * (1 - Math.exp(-7 * dt));
    const [nx, ny, nz] = S.N || [0, 1, 0], v = [nx * .42, .58 + ny * .42, nz * .42], l = Math.hypot(...v) / (size === 3 ? 1.12 : 1.3);
    const ev = S.step(dt, { paddle: !riding && ta > 0 && ta < 5 || S.state === 'prone' ? .8 : 0, turn: 0, popup: S.caught && S.state === 'prone' && S.v[0] > W.c * .6, lean, trim: 0, crouch: size === 3 ? .9 : .3, stall: 0, kick: go && how === 'button' && S.ride.t < asked + .1, hit: riding && W.inside(S.pos[0] + v[0] / l, S.pos[1] + v[1] / l, S.pos[2] + v[2] / l) });
    for (const e of ev) if (e === 'done' || e === 'missed' || e.startsWith('wipe')) return { ok: e === 'done' && S.ride?.over, took: S.ride ? S.ride.t - asked : 0, asked, out: e, xi: S.s.xi, p: S.s.p };
  }
  return { out: 'timeout' };
}
const only = process.argv.slice(2).filter(k => BREAKS[k]), T = {}; let bad = 0;
for (const k of only.length ? only : Object.keys(BREAKS)) for (const size of sizesAt(BREAKS[k])) for (const dir of ['left', 'right']) for (const a of [0, 1, 2]) for (const how of ['button', 'lean']) for (const at of [2, 5]) {
  const r = kick(k, size, dir, a, how, at), q = T[a + how] ||= { n: 0, ok: 0, slow: 0, before: 0 }; if (!r.ok && !r.asked) { q.before++; continue; } // over before it was asked for
  q.n++; if (r.ok) { q.ok++; q.slow = Math.max(q.slow, r.took); }
  if (V || !r.ok) console.log(r.ok ? 'ok  ' : 'FAIL', k, size, dir, a, how, at, r.out, 'took', r.took?.toFixed(1), 'xi', r.xi?.toFixed(2), 'p', r.p?.toFixed(2));
}
for (const k in T) { const q = T[k]; console.log(['Guided', 'Natural', 'Raw'][k[0]], k.slice(1), `${q.ok} of ${q.n} kicked out, slowest ${q.slow.toFixed(1)}s, ${q.before} over before asking`); if (q.ok < q.n * (k.endsWith('lean') ? .75 : 1)) bad = 1; }
process.exitCode = bad;
