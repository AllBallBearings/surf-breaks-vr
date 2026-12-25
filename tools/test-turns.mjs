// Every break, size and level must allow a full cutback and the turn back out of it, using nothing but lean.
// From the open shoulder: hold the lean toward the beach until the board points back at the whitewater, hold the other way until it runs
// down the line again, then trim. Run once with the smoothing of the keys and once with that of a headset. -v prints every ride; naming breaks runs just those.
import fs from 'fs'; import { setTable, Waves, Surfer } from '../js/sim.js'; import { BREAKS, sizesAt } from '../js/breaks.js';
setTable(fs.readFileSync(new URL('../assets/wave.bin', import.meta.url)).buffer.slice(0)); const V = process.argv.includes('-v'), dt = 1 / 144;
let seed = 7; Math.random = () => { seed = seed * 48271 % 2147483647; return seed / 2147483647; }; // the sea is random; a test should not be
function cutback(key, size, dir, assist, full, rate) {
  const W = new Waves(key, size, dir), S = new Surfer(W, assist); let lean = 0, phase = 0, since = 0, max = 0, back = 0, turns = 0, named = false, sat = 0;
  for (let t = 0; t < 90; t += dt) {
    const w = W.nearest(S.X), ta = (S.pos[0] - w.x) / W.c, riding = S.state === 'ride', d = w.dir, at = riding ? S.ride.t : 0;
    const f = Math.atan2(S.h[0], S.h[2] * d) * 57.3, ang = f < -90 ? f + 360 : f; let down = 0, trim = 0; since += dt;
    if (riding) {
      if (phase === 0) { trim = at > 2 ? 1 : 0; if (at > 2.5 && S.zeta > .85 || at > 6) { phase = 1; since = 0; } }
      else if (phase === 1) { down = 1; max = Math.max(max, ang); if (ang > 125 || since > 3.5) { back = since; phase = 2; since = 0; } }
      else if (phase === 2) { down = -1; max = Math.max(max, ang); if (ang < 50 || since > 3) { turns = since; phase = 3; since = 0; sat = ang; } }
      else { trim = 1; if (since > 1.5) return { ok: max > 120 && sat < 60, max, back, turns, named, out: 'rode on' }; }
    }
    lean += (-d * down * full - lean) * (1 - Math.exp(-rate * dt));
    const [nx, ny, nz] = S.N || [0, 1, 0], v = [nx * .42, .58 + ny * .42, nz * .42], l = Math.hypot(...v) / (size === 3 ? 1.12 : 1.3);
    const ev = S.step(dt, { paddle: !riding && ta > 0 && ta < 5 || S.state === 'prone' ? .8 : 0, turn: 0, popup: S.caught && S.state === 'prone' && S.v[0] > W.c * .6, lean, trim, crouch: size === 3 ? .9 : .3, /* a small barrel has no room to stand: the game puts the eyes 1.12 m above the board in this crouch */ stall: 0, hit: riding && W.inside(S.pos[0] + v[0] / l, S.pos[1] + v[1] / l, S.pos[2] + v[2] / l) });
    for (const e of ev) { if (e.startsWith('move:Cutback')) named = true; if (e === 'done' || e === 'missed' || e.startsWith('wipe')) return { ok: phase === 3 && assist === 2 && max > 120 && sat < 60, late: true, // Raw: the lip may still find you once you are back in the pocket
         max, back, turns, named, out: `${e} in phase ${phase} after ${at.toFixed(1)}s` }; }
  }
  return { ok: false, max, back, turns, named, out: 'timeout' };
}
let bad = 0, n = 0, quiet = 0, late = 0; const slow = [];
const only = process.argv.slice(2).filter(k => BREAKS[k]);
for (const k of only.length ? only : Object.keys(BREAKS)) for (const size of sizesAt(BREAKS[k])) for (const dir of ['left', 'right']) for (const a of [0, 1, 2]) for (const [how, full, rate] of [['keys', 1, 7], ['headset', .74, 15]]) {
  const r = cutback(k, size, dir, a, full, rate); n++; if (!r.ok) bad++; else { slow.push(r.back); if (!r.named) quiet++; if (r.late) late++; }
  if (V || !r.ok) console.log(r.ok ? 'ok  ' : 'FAIL', k, size, dir, a, how, `came round to ${r.max.toFixed(0)}deg in ${r.back.toFixed(1)}s, back in ${r.turns.toFixed(1)}s`, r.named ? '' : 'not named', r.out);
}
console.log(`${n - bad} of ${n} cutbacks completed` + (slow.length ? `, slowest ${Math.max(...slow).toFixed(1)}s to come round, ${quiet} not named on screen, ${late} caught by the lip afterwards on Raw` : '')); if (bad) process.exitCode = 1;
