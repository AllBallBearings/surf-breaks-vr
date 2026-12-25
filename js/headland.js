// The three outer-coast shores, in metres. Each place is a shoreline radius, a cliff height and a beach width by bearing
// from the break. Bearing 0 is straight in, positive to the right when facing the beach.
import { kit } from './coast.js';
const { sin, cos, abs, PI } = Math, cl = (x, a, b) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
const hill = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
const PLACES = {
  // Praia do Norte runs north from the Sitio headland. The fort of Sao Miguel Arcanjo and its red lantern stand on the point.
  nazare: { seed: 577, rock: ['#b99c74', '#a88a66', '#8f7c62', '#c4ab84'], ground: ['#6d6a42', '#7d7550', '#57603a'], sand: '#d3b586', boulder: ['#8d7b62', '#77684f', '#9a8566', '#6b5f4c'],
    radius: (a, n) => 418 - 66 * ss(.79, .90, a) + 20 * ss(1.06, 1.36, a) + 130 * ss(1.42, 1.80, a) + 9 * sin(a * 7) * ss(.8, .6, a) + 9 * n, cliff: (a, n) => ss(.80, .905, a) * (37 + 58 * ss(1.0, 1.34, a) + 4 * n) * ss(1.80, 1.50, a), beach: 58, dune: 6, back: 13 },
  // Pe'ahi has no beach. Sea cliffs of old basalt drop to boulders, and streams have cut gulches through them.
  maui: { seed: 811, rock: ['#4a443c', '#554a3e', '#3f3d39', '#5a4839'], ground: ['#51672f', '#66743a', '#3f5a2b'], sand: '#5d554c', boulder: ['#3a3633', '#2f2d2e', '#4a4038', '#35322f'],
    radius: (a, n) => 398 + 15 * sin(a * 5.3 + 1) + 11 * sin(a * 12.7) + 15 * n + 34 * hill(a, .46, .05) + 24 * hill(a, -.83, .045), cliff: (a, n) => (37 + 7 * sin(a * 6.1 + .4) + 5 * n) * (1 - .86 * hill(a, .46, .042)) * (1 - .8 * hill(a, -.83, .038)), beach: 15, dune: 0, back: 20 },
  // Pillar Point, a bluff of soft tan mudstone, shelters the harbour behind it. The low shore of Half Moon Bay curves off to the right.
  california: { seed: 293, rock: ['#a78a62', '#b89b72', '#937a58', '#9d8765'], ground: ['#8a7f4b', '#746f41', '#9c8c55'], sand: '#b49a72', boulder: ['#5b5145', '#4b453d', '#6a5c4b', '#403c37'],
    radius: (a, n) => 432 + 64 * ss(-.06, .10, a) + 12 * sin(a * 6.4) + 13 * n - 20 * hill(a, -.10, .07), cliff: (a, n) => 45 * ss(.03, -.13, a) * (1 - .42 * ss(-.85, -1.3, a)) + 5 * n * ss(.03, -.13, a) + 7 * ss(.55, .75, a), beach: 32, dune: 3, back: 9 }
};
export const headland = (U, name) => {
  const P = PLACES[name], arc = 1.82, { r, vertex, quad, crownAt, rock, build } = kit(U, P.seed, arc);
  const T = Float32Array.from({ length: 4096 }, r), vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = ss(0, 1, x - i), g = ss(0, 1, y - j), h = (a, b) => T[(a & 63) + (b & 63) * 64]; return mix(mix(h(i, j), h(i + 1, j), f), mix(h(i, j + 1), h(i + 1, j + 1), f), g) * 2 - 1; };
  // One slice inland: [distance from the waterline, height, colour, shade, kind]
  function slice(a) {
    const n = .6 * vn(a * 19 + 40, 3) + .4 * vn(a * 47 + 40, 9), h = Math.max(0, P.cliff(a, n)), k = ss(5, 17, h), R = P.radius(a, n) - 9 * k * abs(vn(a * 58 + 90, 17)), rows = [[-30, -7, 0, .5, k > .5 ? -1 : 0], [-7, -1.3, 0, .6, k > .5 ? -1 : 0]];
    let off = 0, y = 0;
    for (let j = 0; j <= 11; j++) {
      const t = j / 11, face = vn(a * 88 + 90, t * 5 + 20), fine = vn(a * 230 + 90, t * 11 + 7), bw = P.beach * (1 + .25 * n);
      const bo = bw * t, by = -.15 + 3.4 * t ** 1.35 + P.dune * ss(.72, 1, t) * (1 + .55 * vn(a * 60 + 90, 31));
      const co = h * (.40 * t ** 1.3 + .10 * face * sin(PI * t)) + 1.3 * fine * sin(PI * t), cy = h * (t ** .93 + .035 * face * sin(PI * t));
      off = Math.max(off, mix(bo, co, k)); y = Math.max(mix(by, cy, k), j ? -1 : -.3);
      const grass = t > .86 && k < .5 && P.dune ? 1 : 0, c = k > .5 ? P.rock[Math.floor((T[Math.floor(y / 5.5) & 63] * 4))] : grass ? P.ground[1] : P.sand;
      rows.push([off, y, c, k > .5 ? .80 + .24 * face + .16 * fine + .16 * t : .82 + .14 * fine, k > .5 ? -1 : grass ? -2 : 0]);
    }
    for (const [d, rise] of [[7, .5], [26, .24], [70, .5], [170, .8], [420, 1]]) rows.push([off + d, y + P.back * rise * (d > 20 ? 1 : .2) + (d > 20 ? 2.4 : .7) * vn(a * 30 + 90, d), P.ground[Math.floor(3 * (.5 + .499 * vn(a * 21 + 90, d * .05 + 40)))], .84 + .30 * vn(a * 75 + 90, d), -2]);
    for (const q of rows) q[2] ||= k > .5 ? P.rock[0] : P.sand;
    return { R, h, rows };
  }
  const ground = (a, d) => { const { R, rows } = slice(a); let i = 1; while (i < rows.length - 1 && rows[i][0] < d) i++; const [d0, y0] = rows[i - 1], [d1, y1] = rows[i], t = cl((d - d0) / (d1 - d0 || 1), 0, 1); return [cos(a) * (R + d), mix(y0, y1, t), sin(a) * (R + d)]; };
  let last; const N = 1120;
  for (let i = 0; i <= N; i++) {
    const a = (i / N * 2 - 1) * arc, { R, rows } = slice(a), ids = rows.map(([d, y, c, s, kind]) => vertex(cos(a) * (R + d), y, sin(a) * (R + d), c, s, kind));
    if (last) for (let j = 1; j < ids.length; j++) quad(last[j - 1], ids[j - 1], ids[j], last[j]);
    last = ids;
  }
  const scrub = (count, from, d0, d1, size, test = () => true) => { for (let i = 0; i < count; i++) { const a = mix(from[0], from[1], r()), d = mix(d0, d1, r() ** 1.5); if (!test(a)) continue; const { h, rows } = slice(a), [x, y, z] = ground(a, rows[13][0] + d), s = size * (.6 + .8 * r()); crownAt(x, z, a, y - .5, s * (1.3 + .6 * r()), s, (h > 0 && size < 4 ? 12 : 4) + Math.floor(r() * (size < 4 ? 4 : 8)), .55 + .35 * r()); } };
  const boulders = (count, from, d0, d1, s0, s1, test = () => true) => { for (let i = 0; i < count; i++) { const a = mix(from[0], from[1], r()); if (!test(a)) continue; const { R } = slice(a), d = R + mix(d0, d1, r()), s = mix(s0, s1, r() ** 3); rock(cos(a) * d, sin(a) * d, s, s * (.55 + .5 * r()), P.boulder); } };
  const shade = { n: .96, top: 1.05 };
  // Upright prism with a taper, turned to face the sea.
  const tower = (x, y, z, turn, sides, rx, rz, h, color, taper = 1, s = shade.n) => { let prev; const c = cos(turn), w = sin(turn), first = [], cap = vertex(x, y + h, z, color, shade.top, -3); for (let k = 0; k <= sides; k++) { const t = (k + .5) / sides * 2 * PI, q = sides === 4 ? Math.SQRT2 : 1, u = cos(t) * rx * q, v = sin(t) * rz * q, id = [0, 1].map(j => vertex(x + (u * c - v * w) * (j ? taper : 1), y + h * j, z + (u * w + v * c) * (j ? taper : 1), color, s, -3)); if (prev) { quad(prev[0], id[0], id[1], prev[1]); quad(prev[1], id[1], cap, cap); } prev = id; } return first; };
  if (name === 'nazare') {
    const a = .955, [x, y, z] = ground(a, 34), ex = cos(a), ez = sin(a);
    tower(x, y - 9, z, a, 4, 15, 12, 18, '#c9b48e', .93); tower(x, y + 9, z, a, 4, 13.6, 11, 1.1, '#b8a37e', 1);
    for (const [u, v] of [[-14, -11], [-14, 11], [14, -11], [14, 11]]) tower(x + ex * u - ez * v, y - 9, z + ez * u + ex * v, a, 8, 3.4, 3.4, 19.6, '#c2ad86', .84);
    tower(x - ex * 9, y + 9, z - ez * 9, a, 10, 1.5, 1.5, 5, '#e9e4d8'); tower(x - ex * 9, y + 14, z - ez * 9, a, 10, 1.9, 1.9, 3.1, '#c3271c', .86); tower(x - ex * 9, y + 17.1, z - ez * 9, a, 10, 1.6, 1.6, 1.3, '#a81f17', .1);
    for (let i = 0; i < 60; i++) { const b = 1.12 + .38 * r(), [hx, hy, hz] = ground(b, 70 + 150 * r()), w = 4 + 4 * r(); tower(hx, hy - 2, hz, b + r(), 4, w, w * .8, 7 + 4 * r(), ['#efeae0', '#e6dccb', '#f3efe8'][i % 3]); tower(hx, hy + 7, hz, b, 4, w * 1.05, w * .85, 2.6, '#b4623f', .25); }
    boulders(110, [.80, 1.45], -15, 5, 1.1, 5.5); { const q = .865, d = slice(q).R - 27; rock(cos(q) * d, sin(q) * d, 9, 14, P.boulder); rock(cos(q + .03) * (d - 9), sin(q + .03) * (d - 9), 5, 6, P.boulder); }
    scrub(210, [-1.5, .75], 25, 190, 8); scrub(200, [-1.5, 1.4], 2, 60, 2);
  } else if (name === 'maui') {
    boulders(520, [-1.5, 1.5], -9, 9, .9, 5.2); scrub(330, [-1.5, 1.5], 14, 150, 8); scrub(420, [-1.5, 1.5], 1, 40, 2.4); scrub(110, [.38, .54], -30, 60, 6); scrub(90, [-.90, -.76], -26, 60, 6);
  } else {
    boulders(200, [-1.5, .02], -16, 6, 1, 5); boulders(30, [.05, .5], -4, 2, .8, 2.2);
    // Rocks off the point, with Sail Rock the tallest, then the rubble breakwater of the harbour.
    for (const [q, d, s, h] of [[-.17, 352, 9, 11], [-.135, 361, 6, 5], [-.215, 366, 7, 5], [-.07, 372, 8, 6], [-.02, 384, 6, 4], [-.30, 374, 5, 4], [.03, 392, 5, 3]]) rock(cos(q) * d, sin(q) * d, s, h, P.boulder);
    for (let i = 0; i < 150; i++) { const t = i / 150, q = mix(.05, .52, t), d = 444 - 20 * sin(PI * t) + 5 * r(); rock(cos(q) * d, sin(q) * d, 2.2 + 1.6 * r(), 2.8 + r(), ['#77706a', '#655f59', '#857d74', '#5c5752']); }
    scrub(170, [-1.5, 0], 6, 170, 2.6); scrub(120, [.1, 1.5], 60, 260, 9); scrub(120, [.1, 1.5], 5, 80, 2);
    // Tracking station on the bluff.
    const a = -.34, [x, y, z] = ground(a, 78); tower(x, y - 2, z, a, 12, 3, 3, 13, '#e8e8e4', .7); let prev; for (let j = 0; j <= 4; j++) { const ids = []; for (let k = 0; k <= 20; k++) { const t = k / 20 * 2 * PI, q = 12 * j / 4, up = 13 + .55 * sin(t) * q + .028 * q * q * .8, out = -.028 * q * q * .6 - .1 * sin(t) * q; ids.push(vertex(x + cos(a) * out - sin(a) * cos(t) * q, y + up + 5, z + sin(a) * out + cos(a) * cos(t) * q, '#f1f1ee', .92 + .1 * j / 4, -3)); if (j && k) quad(prev[k - 1], prev[k], ids[k], ids[k - 1]); } prev = ids; }
    for (const [d, w] of [[-26, 7], [24, 9], [40, 5]]) { const [bx, by, bz] = ground(a + d / 480, 92); tower(bx, by - 2, bz, a, 4, w, 5, 7, '#dfdcd2'); }
  }
  return build();
};
