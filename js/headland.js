// The three outer-coast shores, in metres. Each place is a line of points along the waterline, from the surfer's far left to the far right
// when facing the beach: [x toward land, z to the right, height of the land behind, beach width]. The line may double back, so a headland can
// stand out with a bay behind it, and both ends run on for miles until distance hides them. Everything within 350 m of the break stays open water,
// apart from the lighthouse point at Nazare, which the waves really do run into.
import * as THREE from 'three';
import { kit } from './coast.js';
const { sin, cos, abs, PI, hypot, floor, min, max } = Math, cl = (x, a, b) => min(b, max(a, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
const PLACES = {
  // Praia do Norte comes down from the north and leans out toward the lighthouse. Past the point the coast falls straight back, under the
  // cliff of Sitio, to the bay and the town beach. The canyon lies off to the right, so there is nothing but deep water on that side.
  nazare: { seed: 577, back: 16, step: .6, talus: 1, rock: ['#b99c74', '#a88a66', '#92805f', '#c4ab84'], high: ['#b48c60', '#a57d57', '#bf9c70'], ground: ['#6d6a42', '#7d7550', '#57603a'], sand: '#d3b586', boulder: ['#8d7b62', '#77684f', '#9a8566', '#6b5f4c'], green: .22,
    line: [[760, -2700, 14, 60], [640, -2000, 10, 70], [545, -1350, 11, 75], [482, -800, 10, 80], [438, -430, 10, 76], [408, -170, 11, 66], [384, 20, 13, 56], [362, 118, 22, 34], [334, 168, 36, 10], [303, 198, 34, 6], [281, 222, 27, 4], [292, 243, 31, 4], [336, 256, 48, 6], [402, 276, 76, 8], [476, 312, 97, 9], [540, 368, 98, 10], [588, 436, 66, 18], [612, 510, 17, 52], [618, 640, 8, 84], [604, 860, 8, 88], [580, 1150, 9, 80], [548, 1420, 14, 46], [505, 1640, 34, 12], [560, 1830, 40, 14], [660, 2150, 22, 40], [780, 2700, 14, 50]] },
  // Pe'ahi has no beach. Bays scalloped out of old basalt, points that run down into ledges, and stream gulches between them.
  maui: { seed: 811, back: 26, step: .8, talus: 1.5, rock: ['#443e38', '#4c4239', '#3a3835', '#503f34'], high: ['#513629', '#5b3d2d', '#46352c'], ground: ['#51672f', '#66743a', '#3f5a2b'], sand: '#5d554c', boulder: ['#3a3633', '#2f2d2e', '#4a4038', '#35322f'], green: .74,
    line: [[790, -2700, 16, 9], [600, -2150, 13, 8], [690, -1800, 36, 9], [505, -1420, 14, 8], [610, -1180, 40, 9], [452, -860, 13, 8], [528, -700, 42, 10], [512, -520, 46, 9], [408, -385, 12, 7], [462, -285, 40, 9], [478, -165, 47, 11], [436, -62, 42, 9], [399, -8, 15, 7], [446, 62, 43, 9], [468, 138, 45, 10], [486, 200, 9, 18], [462, 246, 40, 9], [428, 322, 36, 9], [383, 378, 11, 6], [446, 442, 42, 9], [508, 560, 48, 10], [482, 700, 42, 9], [421, 792, 12, 7], [528, 910, 42, 9], [572, 1150, 40, 9], [492, 1370, 13, 8], [640, 1620, 38, 9], [585, 2050, 14, 8], [800, 2700, 14, 9]] },
  // Pillar Point: a bluff of soft grey-brown mudstone that runs down into a reef of rocks. Behind it the harbour, then the low shore of Half Moon Bay.
  california: { seed: 293, back: 12, step: .4, talus: .7, rock: ['#8d7a60', '#9b886b', '#7d6c55', '#887763'], high: ['#927d5e', '#857153', '#796a4f'], ground: ['#6f6c44', '#5e613a', '#837850'], sand: '#b49a72', boulder: ['#5b5145', '#4b453d', '#6a5c4b', '#403c37'], green: .26,
    line: [[860, -2700, 26, 30], [690, -2050, 38, 26], [600, -1450, 48, 20], [560, -1000, 42, 26], [520, -640, 52, 20], [474, -400, 53, 14], [446, -250, 50, 12], [412, -140, 42, 9], [384, -72, 25, 7], [368, -28, 9, 6], [386, 8, 12, 6], [430, 34, 31, 7], [500, 62, 42, 9], [580, 104, 28, 14], [634, 190, 8, 30], [644, 360, 6, 38], [622, 620, 7, 48], [596, 980, 9, 52], [580, 1400, 13, 46], [600, 1900, 22, 34], [760, 2700, 18, 40]] }
};
export const headland = (U, name) => {
  const P = PLACES[name], C = P.line, { r, vertex, quad, crownAt, rock, build } = kit(U, P.seed, 1.6);
  const T = Float32Array.from({ length: 4096 }, r), vn = (x, y) => { const i = floor(x), j = floor(y), f = ss(0, 1, x - i), g = ss(0, 1, y - j), h = (a, b) => T[(a & 63) + (b & 63) * 64]; return mix(mix(h(i, j), h(i + 1, j), f), mix(h(i, j + 1), h(i + 1, j + 1), f), g) * 2 - 1; };
  const curve = new THREE.CatmullRomCurve3(C.map(q => new THREE.Vector3(q[0], 0, q[1])), false, 'centripetal'), fine = curve.getPoints(5200), coarse = fine.filter((_, i) => i % 7 === 0);
  const sea = (x, z) => { let d = 1e9; for (const q of coarse) d = min(d, (q.x - x) ** 2 + (q.z - z) ** 2); return Math.sqrt(d); }; // distance to the water
  // Height of the land itself, the same from whichever side of a point you reach it.
  const top = (x, z) => { let a = 0, b = 0; for (const q of C) { const w = ((q[0] + 8 - x) ** 2 + (q[1] - z) ** 2 + 500) ** -1.6; a += w * q[2]; b += w; } return a / b; };
  const land = (x, z, d) => top(x, z) + P.back * ss(20, 500, d) + (.5 + 2.6 * ss(12, 90, d)) * vn(x * .021 + 7, z * .021) + .6 * vn(x * .09, z * .09);
  // One slice from the sea bed inland: rows of [x, y, z, colour, shade, kind].
  const cuts = []; let s = 0, next = 0;
  for (let i = 1; i < fine.length - 1; i++) {
    const p = fine[i]; s += hypot(p.x - fine[i - 1].x, p.z - fine[i - 1].z); if (s < next) continue; next = s + cl(hypot(p.x, p.z) * .0052, 1.9, 11);
    let tx = fine[i + 1].x - fine[i - 1].x, tz = fine[i + 1].z - fine[i - 1].z; const l = hypot(tx, tz), nx = tz / l, nz = -tx / l, u = i / 5200 * (C.length - 1), c = min(C.length - 2, floor(u)), beach = mix(C[c][3], C[c + 1][3], u - c);
    const H = max(3.4, top(p.x + nx * 14, p.z + nz * 14) + 2.4 * vn(s * .021, 3)), k = ss(12, 25, H) * ss(34, 15, beach); // k: 0 beach, 1 cliff
    const wig = k * (7 * vn(s * .017, 5) + 4.5 * vn(s * .06, 8) + 1.6 * vn(s * .19, 2)) + (1 - k) * (2.2 * sin(s * .19 + 2 * vn(s * .02, 9)) + 3 * vn(s * .03, 14));
    let far = 700; for (let d = 10; d < 700; d *= 1.12) if (sea(p.x + nx * d, p.z + nz * d) < d * .95 - 1.5) { far = d * 1.03; break; } // stop at the ridge where the two sides of a point meet
    const at = d => [p.x + nx * (d + wig), p.z + nz * (d + wig)], rows = [], put = (d, y, color, shade, kind) => { const [x, z] = at(d); rows.push([x, y, z, color, shade, kind, d]); };
    put(-34, -8, P.rock[2], .5, k > .5 ? -1 : 0); put(-7, -1.5, P.rock[2], .55, k > .5 ? -1 : 0);
    // Fallen rock at the foot, then beds of hard and soft rock: each one a steep riser and a ledge, cut back by gullies and bulging into buttresses.
    const foot = P.talus * (5 + 5 * vn(s * .027, 61) + 3 * vn(s * .11, 63)), pile = min(H * .3, P.talus * (3.2 + 3 * vn(s * .031, 67))), run = min(far * .7, H * (.34 + .16 * vn(s * .012, 71))), beds = 4; let off = 0, y = -.3;
    for (let j = 0; j <= 13; j++) {
      // Gullies and beds wander as they climb; straight up and down they would read as stripes.
      const butt = .62 * vn(s * .034 + j * .05, 11 + j * .22) + .38 * vn(s * .083 - j * .16, 23 + j * .45), crack = max(0, vn(s * .055 + j * .11, 41 + j * .13) - .25);
      const t = j / 13, u0 = max(0, (t - .15) / .85), q = cl(u0 + .16 * vn(s * .013, 81) * sin(PI * u0) + .05 * vn(s * .07, 85) * sin(PI * u0), 0, 1) * beds, soft = P.step * (.6 + .4 * vn(s * .023, 88 + j * .1)), b = floor(q), v = q - b, g = mix(q, b + ss(0, .72, v) * .82 + .18 * v, soft), ledge = mix(q, b + .22 * v + .78 * ss(.62, 1, v), soft);
      const jag = vn(s * .13, j * 1.7 + 20), small = vn(s * .31, j * 2.3 + 50), bulge = sin(PI * min(1, t * 1.15));
      const co = t < .15 ? foot * t / .15 : foot + run * (ledge / beds) + min(H * .13, 7) * (-butt * bulge + 1.5 * crack * bulge) + bulge * (1.3 * jag + .7 * small), cy = t < .15 ? -.3 + pile * (t / .15) ** 1.4 + (j ? .9 * small : 0) : mix(pile, H, g / beds) + bulge * (H * .018 * jag + .5 * small);
      const w = beach * (1 + .12 * butt), bo = w * t, by = -.2 + 3 * t ** 1.3 + (H - 2.8) * ss(.66, 1, t) + .35 * jag * ss(.6, .9, t);
      off = max(off + .05, mix(bo, max(0, co), k)); y = max(y + (j ? .02 : 0), mix(by, cy, k));
      const moss = vn(s * .022, y * .07 + 9) + .5 * vn(s * .09, y * .2) + (v > .7 ? .35 : 0) + crack, leafy = k > .5 && t > .24 && moss > 1.05 - P.green * (1 + .5 * t), dune = k <= .5 && t > .8;
      const color = leafy ? P.ground[floor(r() * 3)] : k > .5 ? t < .15 ? P.boulder[floor(r() * 4)] : t > .58 + .2 * butt ? P.high[floor(3 * T[floor(y / 3.5) & 63])] : P.rock[floor(4 * T[floor(y / 4) & 63])] : dune ? P.ground[1] : P.sand;
      put(min(off, far), y, color, k > .5 ? (.86 + .16 * jag + .14 * small + .12 * t) * (1 - .45 * crack * bulge) * (t < .15 ? .85 : 1) * (leafy ? .66 : 1) : .86 + .10 * small, leafy || dune ? -2 : k > .5 ? -1 : 0);
    }
    for (const d of [5, 14, 34, 80, 190, 440]) { const from = min(off, far), e = min(from + d, max(far, from + .01 * d)), [x, z] = at(e), hold = ss(0, 26, d); put(e, mix(y, land(x, z, e), hold) + .4, P.ground[floor(3 * (.5 + .499 * vn(x * .03 + 9, z * .03)))], .84 + .30 * vn(s * .05, d), -2); }
    cuts.push({ rows, s, H, k, far, crest: off, nx, nz, p, wig });
  }
  // Join the slices. A second strip lies on the water in front of them: ragged lines of surf, running in and draining off the rocks.
  let last, surf; for (const q of cuts) {
    const ids = q.rows.map(([x, y, z, c, shade, kind]) => vertex(x, y, z, c, shade, kind)), w = mix(46, 30, q.k), f = [0, .5, 1].map(t => vertex(q.p.x + q.nx * (q.wig + 3 - w * (1 - t)), .34 + .12 * t, q.p.z + q.nz * (q.wig + 3 - w * (1 - t)), '#ffffff', 1, -4, t, q.s * .1));
    if (last) { for (let j = 1; j < ids.length; j++) quad(last[j - 1], ids[j - 1], ids[j], last[j]); for (let j = 1; j < 3; j++) quad(surf[j - 1], f[j - 1], f[j], surf[j]); } last = ids; surf = f;
  }
  const spot = (q, d) => { const R = q.rows; let i = 3; while (i < R.length - 1 && R[i][6] < d) i++; const a = R[i - 1], b = R[i], t = cl((d - a[6]) / (b[6] - a[6] || 1), 0, 1); return [0, 1, 2].map(j => mix(a[j], b[j], t)); };
  const some = (z0, z1, test = () => true) => { for (let i = 0; i < 60; i++) { const q = cuts[floor(r() * cuts.length)]; if (q.p.z > z0 && q.p.z < z1 && test(q)) return q; } return null; };
  const cliffy = q => q.k > .5, low = q => q.k <= .5;
  // Plants past the crest, or hanging on the ledges for a negative distance.
  const scrub = (count, z0, z1, d0, d1, size, test) => { for (let i = 0; i < count; i++) { const q = some(z0, z1, test); if (!q) continue; const d = q.crest + mix(d0, d1, r() ** 1.5), [x, y, z] = spot(q, min(d, q.far)), h = size * (.6 + .8 * r()); crownAt(x, z, Math.atan2(z, x), y - .4, h * (1.3 + .6 * r()), h, (size < 4 ? 12 : 4) + floor(r() * (size < 4 ? 4 : 8)), .55 + .35 * r()); } };
  const boulders = (count, z0, z1, d0, d1, s0, s1, test = cliffy) => { for (let i = 0; i < count; i++) { const q = some(z0, z1, test); if (!q) continue; const d = mix(d0, d1, r()), h = mix(s0, s1, r() ** 3), x = q.p.x + q.nx * (q.wig + d), z = q.p.z + q.nz * (q.wig + d); rock(x, z, h, h * (.5 + .5 * r()) + max(0, d) * .16, P.boulder); } };
  // Low ledges and stacks running out to sea from a point, smaller the farther they go.
  const reef = (x, z, dx, dz, length, count, size) => { for (let i = 0; i < count; i++) { const t = r() ** 1.3, w = (r() - .5) * 26 * (1 - .5 * t), h = size * (1.15 - t) * (.35 + .8 * r()); rock(x + dx * length * t - dz * w, z + dz * length * t + dx * w, h * 1.5, h * (.35 + .6 * r()), P.boulder); } };
  const shade = { n: .96, top: 1.05 };
  // Upright prism with a taper. Four sides make a box of half-widths rx, rz.
  const tower = (x, y, z, turn, sides, rx, rz, h, color, taper = 1, s = shade.n) => { let prev; const c = cos(turn), w = sin(turn), cap = vertex(x, y + h, z, color, shade.top, -3); for (let k = 0; k <= sides; k++) { const t = (k + .5) / sides * 2 * PI, q = sides === 4 ? Math.SQRT2 : 1, u = cos(t) * rx * q, v = sin(t) * rz * q, id = [0, 1].map(j => vertex(x + (u * c - v * w) * (j ? taper : 1), y + h * j, z + (u * w + v * c) * (j ? taper : 1), color, s, -3)); if (prev) { quad(prev[0], id[0], id[1], prev[1]); quad(prev[1], id[1], cap, cap); } prev = id; } };
  const house = (x, z, turn, w, d, h, wall, roof) => { const y = land(x, z, sea(x, z)) - 1.5; tower(x, y, z, turn, 4, w, d, h + 1.5, wall); tower(x, y + h + 1.5, z, turn, 4, w * 1.07, d * 1.09, 2.2, roof, .22); for (const e of [-.5, .1, .6]) for (const f of [-1, 1]) tower(x + cos(turn) * w * e - sin(turn) * d * f, y + 1.5 + h * .45, z + sin(turn) * w * e + cos(turn) * d * f, turn, 4, .45, .12, 1.4, '#3a4146'); };
  if (name === 'nazare') {
    // The fort of Sao Miguel Arcanjo: battered walls on the rock at the very end of the point, a parapet with embrasures, and the red lantern on its seaward corner.
    const x = 325, z = 224, a = .36, ex = cos(a), ez = sin(a), y = land(x, z, 28) - 1, on = (u, v) => [x + ex * u - ez * v, z + ez * u + ex * v], put = (u, v, h0, sides, rx, rz, h, c, t, sh) => { const [px, pz] = on(u, v); tower(px, y + h0, pz, a, sides, rx, rz, h, c, t, sh); };
    put(0, 0, -16, 4, 15.6, 11.6, 18, '#b09a75', .93); put(0, 0, -7, 4, 14.7, 10.7, 17, '#cdb893', .95); put(0, 0, 10, 4, 13.7, 9.8, .5, '#a48f6c'); put(1, 0, 10.4, 4, 11.8, 7.9, .25, '#b9a88a');
    for (const v of [-9.2, 9.2]) for (let u = -12.4; u <= 12.5; u += 3.1) put(u, v, 10.4, 4, 1.05, .5, 1.5, '#c9b48f'); for (const u of [-13, 13]) for (let v = -7.6; v <= 7.7; v += 3.04) put(u, v, 10.4, 4, .5, 1, 1.5, '#c9b48f');
    for (const u of [-13.2, 13.2]) for (const v of [-9.4, 9.4]) { put(u, v, -12, 8, 3.3, 3.3, 23.4, '#bda883', .78); put(u, v, 11.4, 8, 2.8, 2.8, .4, '#a48f6c'); put(u, v, 11.8, 8, 2.2, 2.2, 1.6, '#c9b48f', .15); }
    for (const v of [-10.05, 10.05]) for (const u of [-7, -1, 5]) put(u, v, 5, 4, .5, .16, 1.2, '#2f2b26'); for (const v of [-5, 0, 5]) put(-14.05, v, 5, 4, .16, .5, 1.2, '#2f2b26'); put(14, 0, 1.8, 4, .3, 1.5, 3.6, '#4a2f22');
    put(4, 1, 10.5, 4, 5.4, 3.6, 3.6, '#e4dccb'); put(4, 1, 14.1, 4, 5.8, 4, 1.3, '#b4623f', .3);
    put(-9.6, 0, 10.4, 12, 1.7, 1.7, 4.6, '#e9e4d8', .9); put(-9.6, 0, 15, 12, 2.3, 2.3, .3, '#b3261c'); for (let i = 0; i < 12; i++) put(-9.6 + 2.15 * cos(i * PI / 6), 2.15 * sin(i * PI / 6), 15.3, 4, .05, .05, .95, '#b3261c'); put(-9.6, 0, 16.2, 12, 2.2, 2.2, .07, '#b3261c');
    put(-9.6, 0, 15.3, 12, 1.35, 1.35, 1.9, '#c3271c'); put(-9.6, 0, 16.9, 12, 1.28, 1.28, .7, '#5d6b70'); put(-9.6, 0, 17.6, 12, 1.55, 1.55, 1.1, '#c3271c', .12); put(-9.6, 0, 18.6, 6, .08, .08, 1.2, '#8b8b88');
    // The road down the spine of the headland, with its wall.
    for (let i = 0; i < 26; i++) { const t = i / 26, px = 345 + 130 * t, pz = 232 + 46 * t + 5 * sin(t * 7), q = land(px, pz, sea(px, pz)); tower(px, q - 1.6, pz, .32, 4, 3.4, 2.1, 2.1, '#a79a84'); tower(px, q - 1.6, pz + 2.4, .32, 4, 3.4, .22, 3, '#d8ccb4'); }
    const wall = ['#efeae0', '#e6dccb', '#f3efe8', '#e9e2d6'], roof = ['#b4623f', '#a85a3a', '#bf6e49'];
    for (let i = 0, n = 0; i < 400 && n < 84; i++) { const q = some(275, 440, cliffy); if (!q) break; const [px, , pz] = spot(q, min(q.far, q.crest + 12 + 170 * r())); if (sea(px, pz) < 26 || top(px, pz) < 52) continue; n++; house(px, pz, .3 + .2 * r() + (r() < .4 ? PI / 2 : 0), 4 + 3.5 * r(), 3.4 + 2 * r(), 4.5 + 4.5 * r(), wall[n % 4], roof[n % 3]); }
    for (let i = 0; i < 90; i++) { const q = some(500, 1180, low); if (!q) continue; const d = q.crest + 8 + 120 * r() ** 1.4, [px, , pz] = spot(q, d); house(px, pz, Math.atan2(q.nz, q.nx) + (r() < .5 ? PI / 2 : 0), 6 + 5 * r(), 5 + 3 * r(), 7 + 8 * r(), wall[i % 4], roof[i % 3]); }
    // Pedra do Guilhim, the stack just off the tip.
    rock(262, 214, 10, 15, P.boulder); rock(254, 222, 6, 7, P.boulder); rock(268, 204, 5, 4, P.boulder); reef(279, 222, -.96, -.1, 34, 26, 3.4);
    boulders(170, 130, 480, -9, 7, .9, 5); scrub(250, -1200, 110, 6, 190, 7, low); scrub(260, -1000, 130, -8, 60, 1.9, low); scrub(170, 140, 470, -10, 60, 2);
  } else if (name === 'maui') {
    for (const [x, z, n] of [[399, -8, 40], [383, 378, 46], [408, -385, 34], [421, 792, 24], [452, -860, 20]]) reef(x + 6, z, -.98, .12 * Math.sign(z), 44, n, 4);
    boulders(520, -900, 950, -9, 11, .9, 5.4); scrub(330, -1500, 1500, 10, 170, 7); scrub(420, -900, 950, -20, 30, 2.3); scrub(90, 170, 235, -14, 60, 6, () => true);
  } else {
    reef(372, -28, -.95, .25, 62, 60, 4.2); // the tail of rocks off the point, with Sail Rock the tallest
    for (const [x, z, s, h] of [[338, -52, 8, 12], [343, -57, 7, 8], [334, -47, 6, 7], [350, -30, 6, 6], [330, -20, 7, 6], [352, -74, 8, 7], [322, 6, 5, 4]]) rock(x, z, s, h, P.boulder);
    for (let i = 0; i < 190; i++) { const t = i / 190; rock(438 + 70 * t - 46 * sin(PI * t) + 5 * r(), 44 + 420 * t + 4 * r(), 2.2 + 1.6 * r(), 2.8 + r(), ['#77706a', '#655f59', '#857d74', '#5c5752']); } // the harbour breakwater
    boulders(230, -700, 60, -12, 6, .8, 4.6); scrub(230, -1200, 90, 3, 170, 2.4); scrub(140, 120, 1300, 40, 260, 8, low); scrub(130, 120, 1300, -4, 80, 2, low);
    // Tracking station on the bluff.
    const x = 505, z = -190, a = Math.atan2(z, x), y = land(x, z, 80); tower(x, y - 2, z, a, 12, 3, 3, 13, '#e8e8e4', .7); let prev; for (let j = 0; j <= 4; j++) { const ids = []; for (let k = 0; k <= 20; k++) { const t = k / 20 * 2 * PI, q = 12 * j / 4, up = 13 + .55 * sin(t) * q + .028 * q * q * .8, out = -.028 * q * q * .6 - .1 * sin(t) * q; ids.push(vertex(x + cos(a) * out - sin(a) * cos(t) * q, y + up + 5, z + sin(a) * out + cos(a) * cos(t) * q, '#eeeeea', .8 + .05 * j, -3)); } if (prev) for (let k = 1; k <= 20; k++) quad(prev[k - 1], ids[k - 1], ids[k], prev[k]); prev = ids; }
    for (const [d, w] of [[-26, 7], [24, 9], [40, 5]]) tower(x + 12, land(x + 12, z + d, 80) - 2, z + d, a, 4, w, 5, 7, '#dfdcd2');
  }
  return build();
};
