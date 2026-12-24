#!/usr/bin/env python3
"""Turns the raw fluid simulation (bake-fluid.c) into what the game plays back:
   assets/splash.bin  height of the solid water over (x, z, time), 64 x 48 x 125, uint8
   assets/spray.bin   flight paths of droplets, 1536 slots x 124 frames, half floats: x, y, z, light + alpha
   assets/shred.webp  4x4 sprites of torn water cut out of the same simulation, lit from above / right / left
usage: bake-fluid.py raw outdir"""
import sys, os, numpy as np
from scipy.ndimage import gaussian_filter, zoom, uniform_filter
from PIL import Image
raw, out = sys.argv[1], sys.argv[2]; f = open(raw, 'rb'); NX, NY, NZ, res = np.fromfile(f, np.int32, 8)[:4]; dt = np.dtype([('id', 'u4'), ('p', 'f4', 4)])
A, N, SL = 64, 124, 1536; X0, Y0, LZ = .30, -.30, 1.5; rng = np.random.default_rng(4)
H = np.zeros((N, 48, 64), np.float32); S = []; TOP = []; xs = (X0 + 2.6 * (np.arange(64) + .5) / 64 - X0) * res - .5
yc = Y0 + (np.arange(NY) + .5) / res; xc = X0 + (np.arange(NX) + .5) / res; V = {}
for fr in range(N):
    t = np.fromfile(f, np.float32, 1); assert len(t), f'only {fr} frames'
    v = np.fromfile(f, np.uint8, NX * NY * NZ).reshape(NZ, NY, NX).astype(np.float32) / 160; n = np.fromfile(f, np.int64, 1)[0]; d = np.fromfile(f, dt, n)
    if t < 2.6:  # leave out the incoming lip itself: the game already draws it
        lip = (xc[None, :] < 1.13 - np.maximum(yc, 0)[:, None] * .62) & (yc[:, None] > .02); w = np.where(lip, 0, v)
    else: w = v
    g = gaussian_filter(np.minimum(w, 1.1), (1.1, .8, 1.1), mode=('wrap', 'nearest', 'nearest'))
    cum = np.cumsum(g[:, ::-1], 1)[:, ::-1] / res; solid = (cum > .055) & (g > .30); top = np.where(solid.any(1), yc[NY - 1 - np.argmax(solid[:, ::-1], 1)], Y0)  # skip thin veils: droplets draw those
    top = gaussian_filter(np.clip(top, 0, 1.6), (1.4, 1.0), mode=('wrap', 'nearest')); zi = (np.arange(48) + .5) / 48 * NZ - .5; k = np.floor(zi).astype(int); a = a_ = (zi - k)[:, None]
    TOP.append(top.astype(np.float32)); row = top[k % NZ] * (1 - a) + top[(k + 1) % NZ] * a; i = np.clip(np.floor(xs).astype(int), 0, NX - 2); b = np.clip(xs - i, 0, 1); H[fr] = row[:, i] * (1 - b) + row[:, i + 1] * b
    # how much light from above reaches each droplet
    sh = np.exp(-np.cumsum(np.minimum(v, 1)[:, ::-1], 1)[:, ::-1] / res * 7); cx = np.clip(((d['p'][:, 0] - X0) * res).astype(int), 0, NX - 1); cy = np.clip(((d['p'][:, 1] - Y0) * res).astype(int), 0, NY - 1); cz = (d['p'][:, 2] * res).astype(int) % NZ
    p = d['p']; keep = (p[:, 0] < 2.9) & ~((p[:, 0] < 1.10 - np.maximum(p[:, 1], 0) * .70) & (p[:, 1] < .62) & (t[0] < 2.3)); S.append((d['id'][keep], p[keep], sh[cz, cy, cx][keep]))
    if fr in (9, 12, 15, 19, 24): V[fr] = p[keep].copy()
fr_ = np.array([xc[np.flatnonzero(q.mean(0) > .22).max()] if (q.mean(0) > .22).any() else 1.2 for q in TOP]); sm = np.convolve(np.pad(fr_, 6, 'edge'), np.ones(13) / 13, 'valid'); u = np.clip((np.arange(N) - 34) / 22, 0, 1); u = u * u * (3 - 2 * u); sh = (sm - 1.80) * u; print('front', fr_[::8].round(2), 'shift', sh[::8].round(2))
YS = .80 + .12 * u  # the rebound is a little shorter than the simulation's: some of that energy goes into air we do not model
for q in range(N):
    top = TOP[q] * YS[q]; top = np.where(top > .34, .34 + (top - .34) * (.42 + .58 * u[q]), top); top = gaussian_filter(top, (2.2 - 1.0 * u[q], 1.8 - .9 * u[q]), mode=('wrap', 'nearest')); row = top[k % NZ] * (1 - a_) + top[(k + 1) % NZ] * a_; x2 = xs + sh[q] * res; i = np.clip(np.floor(x2).astype(int), 0, NX - 2); b = np.clip(x2 - i, 0, 1); H[q] = row[:, i] * (1 - b) + row[:, i + 1] * b
    S[q][1][:, 0] -= sh[q]; S[q][1][:, 1] *= YS[q]
for i in range(8): a = (i + 1) / 9; H[N - 8 + i] = H[N - 8 + i] * (1 - a) + H[A - 8 + i] * a  # close the loop
H = np.concatenate([H, H[A:A + 1]]); (np.clip(H / 1.6, 0, 1) * 255 + .5).astype(np.uint8).tofile(os.path.join(out, 'splash.bin'))
# ---- flights: runs of frames in which one droplet is clear of the solid water
ids = np.concatenate([s[0] for s in S]); fr = np.concatenate([np.full(len(s[0]), i, np.int32) for i, s in enumerate(S)]); P = np.concatenate([s[1] for s in S]); L = np.concatenate([s[2] for s in S])
o = np.lexsort((fr, ids)); ids, fr, P, L = ids[o], fr[o], P[o], L[o]; br = np.flatnonzero((np.diff(ids) != 0) | (np.diff(fr) != 1)) + 1; st = np.r_[0, br]; en = np.r_[br, len(ids)]; ln = en - st; ok = ln >= 4; st, en, ln = st[ok], en[ok], ln[ok]; print('flights', len(st))
top = np.array([P[a:b, 1].max() for a, b in zip(st, en)]); w = (.25 + np.clip(top, 0, 1.4)) * np.minimum(ln, 14); w[top < .06] = 0
order = np.argsort(-(np.log(rng.random(len(st))) / np.maximum(w, 1e-9))); order = order[w[order] > 0]  # weighted shuffle
T = np.zeros((N, SL, 4), np.float32); T[..., 1] = -9; free = np.zeros((SL, N), bool); free[:] = True; used = 0
cand = order[:60000]; byst = {}
for q in cand: byst.setdefault(int(fr[st[q]]), []).append(q)
nxt = np.zeros(SL, int)
for a in range(N):
    for q in byst.get(a, []):
        s0, e0 = st[q], en[q]; e1 = min(e0, s0 + (A - a if a < A else N - a)); 
        if e1 - s0 < 4: continue
        fs = np.flatnonzero(nxt <= a)
        if not len(fs): break
        k = fs[rng.integers(len(fs))]; m = e1 - s0; p = P[s0:e1].copy(); z = np.unwrap(p[:, 2], period=LZ); u = np.arange(m) / (m - 1); al = np.minimum(1, np.minimum(u * 5, (1 - u) * 3.2)); lit = np.clip(L[s0:e1], 0, 1); lit = np.convolve(np.pad(lit, 1, 'edge'), [.25, .5, .25], 'valid')
        T[a:a + m, k, 0] = p[:, 0]; T[a:a + m, k, 1] = p[:, 1]; T[a:a + m, k, 2] = z; T[a:a + m, k, 3] = np.floor(lit * 15) + np.clip(al, 0, .98); nxt[k] = a + m; used += 1
print('flights used', used, 'filled', (T[..., 3] % 1 > 0).mean()); T.astype(np.float16).tofile(os.path.join(out, 'spray.bin'))
# ---- shreds of torn water
C = 128; G = 48; at = np.zeros((C * 4, C * 4, 4), np.float32); n = 0; keys = list(V); tries = 0
while n < 16:
    p = V[keys[n % len(keys)]]; c = p[rng.integers(len(p)), :3]; tries += 1; r = .085 + .05 * (n % 3)
    if c[1] < .30: continue
    q = p[:, :3] - c; q[:, 2] -= LZ * np.round(q[:, 2] / LZ); R = np.sqrt((q ** 2).sum(1)); m = R < r
    if m.sum() < 260 and tries < 4000: continue
    q = q[m] / r; e = np.clip((1 - R[m] / r) * 2.6, 0, 1); q = np.concatenate([q + rng.normal(0, .012 + .02 * (k > 5), q.shape) for k in range(9)]); e = np.tile(e, 9); an = rng.random() * 6.28; q[:, [0, 2]] = np.stack([q[:, 0] * np.cos(an) - q[:, 2] * np.sin(an), q[:, 0] * np.sin(an) + q[:, 2] * np.cos(an)], 1)
    D = np.histogramdd(q, G, [(-1, 1)] * 3, weights=e)[0].astype(np.float32); D = gaussian_filter(D, .8); D /= np.percentile(D[D > .02], 80); lt = [np.exp(-np.cumsum(D[:, ::-1], 1)[:, ::-1] * .13), np.exp(-np.cumsum(D[::-1], 0)[::-1] * .13), np.exp(-np.cumsum(D, 0) * .13)]
    gi = np.clip(((q + 1) * .5 * G).astype(int), 0, G - 1); ix = np.clip(((q[:, 0] + 1) * .5 * C), 1, C - 2); iy = np.clip(((q[:, 1] + 1) * .5 * C), 1, C - 2); den = np.zeros((C, C)); lit = np.zeros((C, C, 3)); jx, jy = ix.astype(int), iy.astype(int); np.add.at(den, (jy, jx), e)
    for k in range(3): np.add.at(lit[..., k], (jy, jx), e * lt[k][gi[:, 0], gi[:, 1], gi[:, 2]])
    a0 = gaussian_filter(den, .75); a1 = gaussian_filter(den, 2.6); d0 = a0 * .75 + a1 * .45; al = 1 - np.exp(-d0 * 1.9); L3 = np.stack([gaussian_filter(lit[..., k], 1.6) for k in range(3)], -1) / np.maximum(gaussian_filter(den, 1.6), 1e-3)[..., None]; edge = np.clip(1.06 - np.hypot(*np.meshgrid(np.linspace(-1, 1, C), np.linspace(-1, 1, C))), 0, .25) / .25
    y, x = n // 4, n % 4; at[y * C:y * C + C, x * C:x * C + C, :3] = L3[::-1]; at[y * C:y * C + C, x * C:x * C + C, 3] = (al * edge)[::-1]; n += 1
at[..., :3] /= np.percentile(at[..., :3][at[..., 3] > .3], 92)
Image.fromarray((np.clip(at, 0, 1) * 255).astype(np.uint8), 'RGBA').save(os.path.join(out, 'shred.webp'), quality=88, method=6, exact=True)
