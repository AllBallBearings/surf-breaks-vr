# Tileable close-up detail for wet skin: pores and creases, and beads of sea water. usage: python3 bake-skin-detail.py
import numpy as np, os
from PIL import Image
from scipy.spatial import cKDTree
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', '')
N = 512
rng = np.random.default_rng(11)
y, x = np.mgrid[0:N, 0:N] + .5
P = np.stack([x, y], -1).reshape(-1, 2) / N

def cells(n, warp=0.):
    g = int(round(n ** .5))
    c = (np.stack(np.meshgrid(np.arange(g), np.arange(g)), -1).reshape(-1, 2) + rng.uniform(.05, .95, (g * g, 2))) / g
    q = P.copy()
    if warp:
        q[:, 0] += warp * np.sin(2 * np.pi * (3 * P[:, 1] + P[:, 0]))
        q[:, 1] += warp * np.sin(2 * np.pi * (4 * P[:, 0] - P[:, 1]))
    d, _ = cKDTree(c, boxsize=1).query(np.mod(q, 1), 2)
    return (d * g).reshape(N, N, 2)

def normal(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * k
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * k
    n = np.stack([-gx, -gy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)

def save(name, n, b):
    Image.fromarray((np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(b, 0, 1)], -1) * 255 + .5).astype(np.uint8)).save(A + name, lossless=True)

# pores and the fine diamond creases between them
d = cells(1500, .012); e = cells(260, .02)
crease = np.exp(-((d[..., 1] - d[..., 0]) / .11) ** 2)
fold = np.exp(-((e[..., 1] - e[..., 0]) / .06) ** 2)
pore = np.exp(-(d[..., 0] / .17) ** 2)
h = -(.45 * crease + .7 * fold + .8 * pore)
save('skin_pore.webp', normal(h, 2.1), 1 - .45 * pore - .25 * fold - .12 * crease)

# water beads: domes of many sizes, fewer large ones
H = np.zeros((N, N)); M = np.zeros((N, N))
for r, count in ((12, 3), (8, 12), (4.5, 60), (2.4, 210)):
    for _ in range(count):
        c = rng.uniform(0, N, 2); rr = r * rng.uniform(.7, 1.35); el = rng.uniform(1., 1.35)
        k = int(rr * el + 3); xs = np.arange(int(c[0]) - k, int(c[0]) + k + 1); ys = np.arange(int(c[1]) - k, int(c[1]) + k + 1)
        dx = (xs + .5 - c[0])[None, :] / rr; dy = (ys + .5 - c[1])[:, None] / (rr * el)
        q = 1 - dx * dx - dy * dy
        ix = np.ix_(ys % N, xs % N)
        H[ix] = np.maximum(H[ix], np.sqrt(np.clip(q, 0, 1)) * rr * .62)
        M[ix] = np.maximum(M[ix], np.clip(q * rr * .7, 0, 1))
save('skin_bead.webp', normal(H, 1.0), M)
print('ok')
