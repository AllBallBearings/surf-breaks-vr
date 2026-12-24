# A looping patch of wind-ruffled sea from a directional wave spectrum (deep-water dispersion, sharpened crests).
# 64 frames of 256x256 on one 2048x2048 sheet: R,G = surface slope, B = height. usage: python3 bake-ripple.py
import numpy as np, os
from PIL import Image
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', '')
N, L, T, F = 256, 6.0, 4.0, 64          # samples, patch size (m), loop (s), frames
rng = np.random.default_rng(5)
k1 = 2 * np.pi * np.fft.fftfreq(N, L / N)
kx, ky = np.meshgrid(k1, k1)
k = np.hypot(kx, ky); k[0, 0] = 1
wind = np.array([1.0, .35]); wind /= np.linalg.norm(wind)
cos = (kx * wind[0] + ky * wind[1]) / k
spread = .18 + .82 * cos ** 2; spread[cos < 0] *= .45
# equilibrium-range slope spectrum, rolled off at the long end (the tile) and at the capillaries
S = k ** -3.7 * np.exp(-(2 * np.pi / (L / 3) / k) ** 2) * np.exp(-(k / 150.) ** 2) * spread
S[0, 0] = 0; S[k > k1.max()] = 0
h0 = (rng.normal(size=(N, N)) + 1j * rng.normal(size=(N, N))) * np.sqrt(S / 2)
w0 = 2 * np.pi / T
om = np.round(np.sqrt(9.81 * k + 7.3e-5 * k ** 3) / w0) * w0   # whole number of cycles per loop, so it repeats exactly
m = lambda a: np.roll(a[::-1, ::-1], 1, (0, 1))
frames = []
for f in range(F):
    t = T * f / F
    H = h0 * np.exp(1j * om * t) + np.conj(m(h0)) * np.exp(-1j * om * t)
    fft = lambda X: np.real(np.fft.ifft2(X))
    frames.append([fft(H), fft(1j * kx * H), fft(1j * ky * H), fft(kx * kx / k * H), fft(ky * ky / k * H)])
fr = np.array(frames)
rms = np.sqrt((fr[:, 1] ** 2 + fr[:, 2] ** 2).mean())
g = .26 / rms
chop = .55 / np.abs(fr[:, 3] * g).max() * 2.2
sheet = np.zeros((2048, 2048, 3), np.uint8)
hs = fr[:, 0].std()
for f in range(F):
    h, sx, sy, dx, dy = fr[f]
    sx = sx * g / np.clip(1 - chop * g * dx, .45, 2)
    sy = sy * g / np.clip(1 - chop * g * dy, .45, 2)
    im = np.stack([sx * .625 + .5, sy * .625 + .5, h / hs * .19 + .5], -1)
    sheet[(f // 8) * 256:(f // 8 + 1) * 256, (f % 8) * 256:(f % 8 + 1) * 256] = (np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)
Image.fromarray(sheet).save(A + 'ripple.webp', quality=86, method=6)
Image.fromarray(sheet[:512, :512]).save('/tmp/look/ripple.png')
print('slope rms', round(float(rms * g), 3), os.path.getsize(A + 'ripple.webp'))
