# Tahiti's sky for a swell day, after real footage from Teahupo'o: a heavy grey deck with brighter seams and a few blue breaks low down.
import numpy as np, os
from PIL import Image
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','')
W,H=2048,512
rng=np.random.default_rng(11);N=256;noise=rng.random((N,N)).astype(np.float32)
def vn(x,y):
    xi=np.floor(x).astype(int);yi=np.floor(y).astype(int);fx=x-xi;fy=y-yi;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy)
    g=lambda a,b:noise[b%N,a%N]
    return (g(xi,yi)*(1-fx)+g(xi+1,yi)*fx)*(1-fy)+(g(xi,yi+1)*(1-fx)+g(xi+1,yi+1)*fx)*fy
def fbm(x,y,o=6):
    s=0;a=.5
    for i in range(o): s=s+a*vn(x*2**i+17.3*i,y*2**i+5.1*i);a*=.52
    return s/(1-.52**o)*1.04
u=(np.arange(W)+.5)/W*2*np.pi;v=1-(np.arange(H)+.5)/H          # row 0 is the zenith
el=v**(1/.76923)*np.pi/2
U,E=np.meshgrid(u,el);dx,dz,dy=np.cos(U)*np.cos(E),np.sin(U)*np.cos(E),np.sin(E)
px,pz=dx/(dy+.16),dz/(dy+.16)                                   # clouds lie on a flat deck, so they crowd toward the horizon
wx=fbm(px*.9,pz*.9,4)-.5;wz=fbm(px*.9+40,pz*.9+9,4)-.5
big=fbm(px*.9+wx*.55,pz*.9+wz*.55);mid=fbm(px*2.6+wx*.7,pz*2.6+wz*.7);fine=fbm(px*7,pz*7,4)
d=np.clip((big*.62+mid*.28+fine*.10-.36)*3.0,0,1)
lin=np.array([.74,.79,.86])*(1-d[...,None])+np.array([.36,.39,.45])*d[...,None]
seam=np.exp(-((big-.40)/.075)**2)*mid*.7
lin=lin+seam[...,None]*np.array([.26,.26,.25])
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
gap=ss(.46,.36,big*.7+mid*.3)*ss(.02,.06,dy)*ss(.40,.12,dy)
lin=lin*(1-gap[...,None]*.85)+np.array([.25,.42,.70])*gap[...,None]*.85
low=ss(.14,0.,dy)[...,None];lin=lin*(1-low)+np.array([.56,.62,.70])*low   # haze on the horizon
# keep some of the old cumulus as shape low in the sky
old=np.asarray(Image.open(A+'sky_tahiti.webp').convert('L').resize((W,H),Image.LANCZOS),np.float32)/255
lin*=1+((old-old.mean(1,keepdims=True))*.45*ss(.0,.06,dy)*ss(.55,.25,dy))[...,None]
c=np.clip(lin/2,0,1);c=np.where(c<.0031308,12.92*c,1.055*np.maximum(c,1e-6)**(1/2.4)-.055)
c=np.clip(c*255+rng.random(c.shape)-.5,0,255).astype(np.uint8)
Image.fromarray(c).save(A+'sky_tahiti_grey.webp',quality=90);Image.fromarray(c).resize((1024,512)).save('/tmp/look/sky.jpg')
