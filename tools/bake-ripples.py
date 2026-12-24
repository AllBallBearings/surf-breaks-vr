"""Periodic short gravity/capillary field for the skin of overturning waves.
Run from the project root with Python + numpy. Each slice stores two slopes,
compression (1 minus horizontal Jacobian) and vertical displacement.
"""
from pathlib import Path
import numpy as np

N, L, T, FRAMES = 160, 3.2, 2., 40
rng = np.random.default_rng(7432)
kx, kz = np.meshgrid(*[2*np.pi*np.fft.fftfreq(N, L/N)]*2)
k = np.hypot(kx, kz)
k[0, 0] = 1
# Directional k^-4 tail, with a broader cross-sea at short wavelengths.
# The long gravity waves are handled dynamically in the game.
S = np.exp(-(5/k)**2-(k/100)**4) * (.18+.72*np.maximum(0,kx/k)**3+.10*(kz/k)**2) / k**4
S[0,0] = 0
A = (rng.normal(size=k.shape)+1j*rng.normal(size=k.shape))*np.sqrt(S*.5)
omega = np.sqrt(9.81*k+.073/1025*k**3)
cycles = np.rint(omega*T/(2*np.pi))
# Limit the choppiness under horizontal compression, well before a fold.
A *= .16 / np.sqrt(.5*np.sum(abs(A*k)**2))
def sample(t):
    a = A*np.exp(-2j*np.pi*cycles*t)
    def field(op):
        return np.fft.ifft2(a*op).real*N**2
    dx, dz = field(1j*kx), field(1j*kz)
    xx, zz, xz = 1-field(kx*kx/k), 1-field(kz*kz/k), -field(kx*kz/k)
    det = xx*zz-xz*xz
    inv = 1/np.maximum(det,.38)
    gx,gz = (zz*dx-xz*dz)*inv, (xx*dz-xz*dx)*inv
    return np.stack([gx/1.12, gz/1.12, (1-det)/1.22, field(1)/.112],axis=-1)
assert np.allclose(sample(0),sample(1))
data = np.stack([sample(i/FRAMES) for i in range(FRAMES)])
print('RMS, packed units',data.std(axis=(0,1,2)), 'clipped', (abs(data)>.5).mean())
np.rint(255*np.clip(.5+data,0,1)).astype('u1').tofile(Path(__file__).resolve().parents[1]/'assets/ripples.bin')
