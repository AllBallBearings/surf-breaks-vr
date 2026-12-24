# Surfboard skin: resin tint, stringer, pinlines, wax, grip pad. Left half of the sheet is the deck, right half the bottom.
import numpy as np, cairocffi as C, os, math
from PIL import Image
from scipy.ndimage import gaussian_filter as G
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','');W,H=1024,2048;w=W//2;rng=np.random.default_rng(3)
half=lambda s:max(.002,(1-s**2.35)**.78 if s>0 else (1-(-s)**3.4*.93)**.62*(1-.04*s)) # outline half-width, tail -1 .. nose 1 (same curve as rider.js)
def layer(fn):
    s=C.ImageSurface(C.FORMAT_ARGB32,W,H);c=C.Context(s);fn(c);a=np.frombuffer(s.get_data(),np.uint8).reshape(H,W,4).astype(np.float32)/255;al=a[...,3:];return np.where(al>1e-3,a[...,2::-1]/np.maximum(al,1e-3),0),al
yy,xx=np.mgrid[0:H,0:W];s=1-2*(yy+.5)/H;side=xx>=w;u=((xx%w)+.5)/w*2-1 # u across the board -1..1 at full width
hw=np.array([half(1-2*(j+.5)/H) for j in range(H)])[:,None];r=u/hw # 1 at the rail
n=lambda sg,k:(lambda q:q/q.std())(G(np.random.default_rng(k).normal(size=(H,W)),sg))
col=np.ones((H,W,3))*np.array([.90,.885,.835]);col*=(1+.010*n(40,1)+.006*n(9,2))[...,None]
glass=np.sin((xx+yy)*1.25)*np.sin((xx-yy)*1.25);col*=(1+.006*glass)[...,None] # fibreglass weave under the resin
teal=np.array([.030,.235,.255]);deep=np.array([.012,.115,.150])
def over(c,m): 
    global col;m=np.clip(m,0,1)[...,None];col=col*(1-m)+np.asarray(c)*m
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
rail=ss(.80,.835,np.abs(r)+.012*n(60,3)*0);tint=np.where((s>-.93),1,0)
pool=(1+.10*n(26,4)+.05*n(7,5))[...,None]
over(teal*pool,rail*.97);over(deep*pool,ss(.90,1.0,np.abs(r))*.75) # resin-tinted rails, darker where the resin pools
nose=ss(.55,.56,s-.16*(1-np.minimum(1,np.abs(r)))**1.5*0+.10*np.cos(np.clip(r,-1,1)*math.pi)*.5);over(teal*pool,np.where(side,0,nose*.97))
for off,wd,c in((.835,.0065,[.015,.05,.06]),(.79,.0035,[.55,.19,.07])): over(c,ss(wd*1.6,wd*.6,np.abs(np.abs(r)-off)*hw*1.0)*(s<.53)*(s>-.95))
over([.55,.19,.07],np.where(side,0,ss(.0035,.0015,np.abs(s+.10*np.cos(np.clip(r,-1,1)*math.pi)*.5-.535))))
grain=.5+.5*np.sin(xx*3.1+4*n(30,6));over(np.array([.42,.27,.14])[None,None]*(1+.18*grain[...,None]),ss(.0125,.0095,np.abs(u))*.92) # stringer
rough=np.full((H,W),.16)+.02*n(20,7);bump=np.zeros((H,W))
def art(c):
    c.select_font_face('DejaVu Sans',C.FONT_SLANT_NORMAL,C.FONT_WEIGHT_BOLD)
    def word(t,x,y,sz,col,rot):
        c.save();c.translate(x,y);c.rotate(rot);c.set_font_size(sz);e=c.text_extents(t);c.set_source_rgba(*col);c.move_to(-e[2]/2-e[0],sz*.35);c.show_text(t);c.restore()
    def mark(x,y,R,col): # breaking-wave mark
        c.save();c.translate(x,y);c.set_source_rgba(*col);c.set_line_width(R*.16);c.new_path();c.arc(0,0,R,0,7);c.stroke();c.arc(0,0,R*.86,0,7);c.clip();c.move_to(-R,R*.45);c.curve_to(-R*.3,R*.5,-R*.35,-R*.75,R*.35,-R*.45);c.curve_to(R*.75,-R*.25,R*.6,R*.15,R*.38,R*.08);c.curve_to(R*.5,-R*.2,R*.05,-R*.25,0,R*.15);c.curve_to(0,R*.45,R*.6,R*.5,R,R*.35);c.line_to(R,R);c.line_to(-R,R);c.close_path();c.fill();c.restore()
    mark(w*.5,H*.305,46,(.02,.10,.13,.95));word('SURF BREAKS',w*.5,H*.352,30,(.02,.10,.13,.95),0)
    mark(w*1.5,H*.27,105,(.02,.10,.13,.95));word('SURF BREAKS',w*1.5,H*.50,92,(.02,.10,.13,.95),-math.pi/2)
    c.set_font_size(15);c.set_source_rgba(.15,.17,.17,.8);c.select_font_face('DejaVu Sans Mono');c.move_to(w*.5+14,H*.70);c.show_text("6'6\" x 19 1/4 x 2 1/2")
a,al=layer(art);col=col*(1-al)+a**2.2*al
# wax: combed base coat with rubbed-up bumps
S=np.where(side,0,ss(.34,.26,s)*ss(-.50,-.44,s)*ss(.80,.62,np.abs(r)));b=G((rng.uniform(size=(H,W))>.988).astype(float),2.6);b=np.clip(b/b.max()*3.0,0,1);b2=G((rng.uniform(size=(H,W))>.95).astype(float),1.4);b2=np.clip(b2/b2.max()*1.8,0,1);worn=ss(-1.2,.4,n(38,9))*.75+.25;wx=S*worn*np.clip(.28+.85*b+.45*b2,0,1);over([.86,.84,.77],wx*.62);dirt=S*ss(.6,2.2,n(24,10));over([.42,.38,.30],dirt*.22);bump+=S*worn*(b*.0011+b2*.0005);rough=rough*(1-wx)+.72*wx
# grip pad
def pad(c):
    c.set_source_rgba(1,1,1,1)
    for x0,x1 in((-.60,-.215),(-.185,.185),(.215,.60)): 
        y0=H*.755+(18 if abs(x0+x1)>.2 else 0);c.new_path();X0,X1=w*.5+x0*w*.5,w*.5+x1*w*.5;R=14;Y1=H*.905;c.arc(X1-R,y0+R,R,-math.pi/2,0);c.arc(X1-R,Y1-R,R,0,math.pi/2);c.arc(X0+R,Y1-R,R,math.pi/2,math.pi);c.arc(X0+R,y0+R,R,math.pi,1.5*math.pi);c.close_path();c.fill()
_,pm=layer(pad);pm=pm[...,0]*(np.abs(r)<.93);gx=(xx%w)-w/2;dia=np.maximum(0,np.cos(gx*.42)*.5+.5)*np.maximum(0,np.cos(yy*.42)*.5+.5);over(np.array([.020,.023,.026])*(1+.5*dia[...,None])*(1+.06*n(3,11))[...,None],pm);kick=ss(H*.875,H*.903,yy)*pm;bump+=pm*(.0045+.0016*dia)+kick*.016;rough=rough*(1-pm)+(.82-.15*dia)*pm;over([.30,.31,.31],kick*.10)
# leash plug, dings, scuffs, beads of water
q=np.hypot((xx-w*.5),(yy-H*.945));over([.03,.035,.04],np.where(side,0,ss(15,13,q)));over([.30,.32,.33],np.where(side,0,ss(2.5,1.5,np.abs(q-11))));bump-=.004*np.where(side,0,ss(10,8,q))
scr=np.zeros((H,W))
for _ in range(70):
    x,y,l,t=rng.uniform(0,W),rng.uniform(0,H),rng.uniform(20,150),rng.normal(math.pi/2,.5);k=np.arange(int(l));X=np.clip((x+k*math.cos(t)).astype(int),0,W-1);Y=np.clip((y+k*math.sin(t)).astype(int),0,H-1);scr[Y,X]=rng.uniform(.3,1)
rough+=.22*np.clip(G(scr,.8)*2,0,1);dr=np.zeros((H,W));k=900;dr[rng.integers(0,H,k),rng.integers(0,W,k)]=rng.uniform(.4,1,k)
bead=np.zeros((H,W))
for sg,am in((2.2,14),(4.0,42)): m=(rng.uniform(size=(H,W))<(.0011 if sg<3 else .00030)).astype(float);bead=np.maximum(bead,np.clip(G(m,sg)*2*math.pi*sg*sg,0,1))
bd=ss(.32,.62,bead)*(1-pm)*(1-wx*.6);bump+=np.sqrt(np.clip(bead-.30,0,1))*bd*.0028;rough=rough*(1-bd)+.05*bd;col*=(1-.10*bd)[...,None]
px=1.98/H;py=.49/w;gx_=np.gradient(bump,axis=1)/py;gy=np.gradient(bump,axis=0)/px;nz=1/np.sqrt(1+gx_**2+gy**2);e=lambda c:np.where(c<.0031308,12.92*c,1.055*np.clip(c,1e-6,1)**(1/2.4)-.055)
Image.fromarray((np.clip(e(np.clip(col,0,1)),0,1)*255).astype(np.uint8)).save(A+'board.webp',quality=92);Image.fromarray((np.clip(np.stack([-gx_*nz*.5+.5,gy*nz*.5+.5,rough],-1),0,1)*255).astype(np.uint8)).save(A+'board_nr.webp',quality=92)
Image.fromarray((np.clip(e(np.clip(col,0,1)),0,1)*255).astype(np.uint8)).resize((512,1024)).save('/tmp/board.png')
