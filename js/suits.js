// Swimwear and wetsuits. Each is a signed distance in metres over the resting body, positive under the cloth, stored
// per vertex and cut to a clean edge in the skin shader. The boardshorts are the one garment with a mesh of its own.
const cl = (x, a, b) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const interp = (x, xs, ys) => { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x < xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys.at(-1); };
const seg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = cl(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
export const DYES = [
  { name: 'Classic', hex: '#17718a', trim: '#f4e6c4' }, { name: 'Black', hex: '#1c2023', trim: '#59646a' }, { name: 'Navy', hex: '#1d3a78', trim: '#f0f4f6' },
  { name: 'Red', hex: '#c62a2b', trim: '#f7efe2' }, { name: 'Coral', hex: '#ff6f52', trim: '#fff1dc' }, { name: 'Yellow', hex: '#f6b81f', trim: '#23353b' },
  { name: 'Green', hex: '#1f8f63', trim: '#eaf6e6' }, { name: 'Purple', hex: '#7a49b8', trim: '#f3e8ff' }];
// Two-piece surf suit: a banded top with wide straps, and bottoms cut to stay on.
export function swim(x, y, z, m) {
  x = Math.abs(x); if (x > .205 && y > .95) return -.1;
  const [bx, by] = m.bust, hy = m.hip.y, back = ss(.02, -.03, z);
  const top = interp(x, [0, .10, .17], [.050, .060, .072]) * (1 - back) + interp(x, [0, .10, .17], [.052, .058, .070]) * back;
  const leg = interp(x, [0, .03, .06, .10, .14, .18], [-.16, -.112, -.066, -.020, .008, .022]) * (1 - back) + interp(x, [0, .04, .08, .12, .15, .18], [-.16, -.122, -.096, -.052, -.006, .020]) * back;
  const low = Math.min(hy + top - y, (y - hy - leg) * .75);
  if (y < hy + .12) return cl(low, -.1, .1);
  const band = .024 - Math.abs(y - (by - .066)), cup = (1 - Math.hypot((x - bx * .86) / .096, (y - by - .004) / .076)) * .076;
  const front = Math.max(cup, Math.min(by + .016 - y, y - by + .088, .05 - x + .03), .0125 - seg(x, y, [bx * .80, by + .05], [m.strap, 1.46]));
  const rear = Math.max(.0125 - seg(x, y, [m.strap, 1.46], [.035, by + .02]), .017 - seg(x, y, [.035, by + .02], [.018, by - .05]));
  return cl(Math.max(band, z > .0 ? front : rear), -.1, .1);
}
// Full suit, open at the neck, wrists and ankles.
export function steamer(x, y, z, m) {
  x = Math.abs(x); let d = m.neck.y + .030 - .30 * z - y;
  if (x > .22 && y > .80) d = Math.min(d, (m.wrist.x - x) * m.fore.x + (m.wrist.y - y) * m.fore.y + (m.wrist.z - z) * m.fore.z - .004);
  return cl(Math.min(d, y - m.ankle.y - .035), -.1, .1);
}
