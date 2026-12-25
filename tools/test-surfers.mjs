// Checks both surfers' meshes, and that every suit covers what it should. Run with node tools/test-surfers.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DYES, swim, steamer } from '../js/suits.js';
import { BREAKS } from '../js/breaks.js';
const read = n => fs.readFileSync(new URL('../assets/' + n, import.meta.url));
const load = n => { const b = read(n + '.bin'); return [b.buffer.slice(b.byteOffset, b.byteOffset + b.length), JSON.parse(read(n + '.json'))]; };
const [woman, js] = load('surfer_f'), [man, manJs] = load('surfer'), [manAdd, addJs] = load('surfer_m');
assert.deepEqual(js.bones.map(b => b.name), manJs.bones.map(b => b.name), 'both bodies share one skeleton layout');
for (const [bin, info, names] of [[woman, js, ['skin', 'head', 'hair']], [man, manJs, ['skin', 'shorts']], [manAdd, addJs, ['hips', 'head', 'hair']]]) for (const k of names) {
  const [o, nv, ni] = info.parts[k], p4 = x => x + (-x & 3), start = [12, 3, 4, 4, 4].reduce((p, s) => p4(p + nv * s), o);
  const p = new Float32Array(bin, o, nv * 3), ix = new Uint16Array(bin, start, ni);
  assert.ok(p.every(Number.isFinite) && ix.every(i => i < nv) && ni % 3 === 0, k);
}
const head = n => js.bones.find(b => b.name === n).head, at = n => { const [x, y, z] = head(n); return { x, y, z }; };
const wrist = at('wrist.L'), elbow = at('lowerarm01.L'), d = ['x', 'y', 'z'].map(k => wrist[k] - elbow[k]), l = Math.hypot(...d);
const m = { hip: at('upperleg01.L'), neck: at('neck01'), wrist, fore: { x: d[0] / l, y: d[1] / l, z: d[2] / l }, ankle: at('foot.L'), bust: js.bust, strap: .088 };
const [o, nv] = js.parts.skin, P = new Float32Array(woman, o, nv * 3), [bx, by] = m.bust, hy = m.hip.y, seen = { top: 0, front: 0, seat: 0, suit: 0 };
let covered = 0, torso = 0;
for (let i = 0; i < nv; i++) {
  const x = Math.abs(P[i * 3]), y = P[i * 3 + 1], z = P[i * 3 + 2], s = swim(x, y, z, m);
  const check = (k, yes) => { if (!yes) return; seen[k]++; assert.ok(s > .004, `${k} is bare at ${[x, y, z].map(v => v.toFixed(3))}: ${s.toFixed(3)}`); };
  check('top', z > .05 && Math.hypot(x - bx, y - by) < .045);
  check('front', x < .035 && y < hy + .035 && y > hy - .10);
  check('seat', z < -.03 && x < .075 && y < hy + .035 && y > hy - .06);
  if (y > m.ankle.y + .06 && y < m.neck.y - .05 && x < .2) { seen.suit++; assert.ok(steamer(x, y, z, m) > 0, 'the wetsuit has a hole'); }
  if (x < .2 && y > hy - .1 && y < 1.4) { torso++; covered += s > 0; }
}
assert.ok(Object.values(seen).every(n => n > 8), JSON.stringify(seen));
assert.equal(new Set(DYES.map(q => q.name)).size, DYES.length);
assert.deepEqual(Object.keys(BREAKS).filter(k => BREAKS[k].cold), ['nazare', 'mavericks']);
console.log('Checked both skeletons and meshes, and suit coverage at', seen, `with ${(100 * covered / torso).toFixed(0)}% of the torso under the swimsuit.`);
