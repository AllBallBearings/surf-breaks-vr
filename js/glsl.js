import { BANDS } from './conditions.js';
// Shared shader code: tone, sky lookup, and the wave surface (mirrors sim.js exactly).
import { NC, NP, XM, WB, NW } from './sim.js';
const f = x => { const s = String(+x.toFixed(6)); return s.includes('.') || s.includes('e') ? s : s + '.'; };
export const COMMON = `
#define PI 3.14159265
float sat(float x){return clamp(x,0.,1.);} float ss(float a,float b,float x){x=sat((x-a)/(b-a));return x*x*(3.-2.*x);}
vec4 h4(float n){return fract(sin(vec4(n,n+17.3,n+41.7,n+73.1))*vec4(43758.5453,22578.1459,19642.3490,31758.7231));}
`;
export const SKY = `
uniform sampler2D tSky; uniform vec4 uWeather; uniform vec3 uSunDir,uSunCol,uHor,uZen;
vec3 dec(vec3 c){return c*2.;} // sky and scenery are stored at half brightness for headroom
vec2 skyUV(vec3 d){return vec2(atan(d.z,d.x)*.15915494,pow(asin(clamp(d.y,0.,1.))*.63661977,.76923));}
// uWeather = cloud amount, panorama drift (turns), low-sun warmth, solar transmittance
vec3 skyLod(vec3 d,float l){
  vec2 uv=skyUV(d);uv.x+=uWeather.y;
  vec3 sky=dec(textureLod(tSky,uv,l).rgb);
  float h=sat(d.y),mu=sat(dot(d,uSunDir));
  if(uWeather.x<.25){
    vec3 clear=mix(uHor,uZen,1.-exp(-h*4.8));
    sky=mix(clear+uSunCol*(.035*pow(mu,6.)+.07*pow(mu,42.)),sky,.095);
  }else if(uWeather.x>.9){
    float v=dot(sky,vec3(.23,.66,.11));
    sky=mix(vec3(.77,.88,1.06),vec3(1.,.81,.77),uWeather.z*.75)*(.11+v*.72);
  }else{
    sky*=mix(vec3(.86,.93,1.),vec3(1.12,.85,.86),uWeather.z);
    sky+=vec3(.34,.085,.028)*uWeather.z*exp(-h*6.)*(.45+mu);
  }
  return sky;
}
`;
// What the eye sees underwater where there is nothing left to see. The sea bed, the surface and the backdrop all fade to this same colour, so none of them shows an edge.
// Needs uTint, uSilt, uMurk and the sky's light uniforms. d = view direction.
export const ABYSS = `
vec3 abyssClear(){return mix(vec3(.008,.11,.145)*uTint,uSilt.rgb,uSilt.w)*(uSunCol*.35+mix(uHor,uZen,.55));}
vec3 abyssFoam(vec3 d){return vec3(.30,.52,.55)*(uSunCol*.20+mix(uHor,uZen,.55)*.32)*(.6+.8*sat(d.y));}
vec3 submerge(vec3 c,float D,vec3 d){return mix(mix(abyssClear(),c,exp(-D*(.13+.9*uSilt.w))),abyssFoam(d),(1.-exp(-D*uMurk*3.3))*ss(.02,.3,uMurk));}
`;
export const WAVE = `
uniform vec4 uWind,uChop[${BANDS}];
uniform highp sampler2D tA,tB,tC; uniform vec4 uW0[${NW}],uW1[${NW}],uW2[${NW}],uW3[${NW}]; uniform float uT; uniform vec2 uCoat[${NW}]; uniform vec4 uW4[${NW}],uPk;
// uW0 = x, zb, H, dir   uW1 = S, hollow, zEnd, seed   uW2 = fade, vp, c, spit   uW4 = far end of the break, middle of the bend, bend in metres, next peak   uCoat = old foam, width of the next peak   uPk = reach, fall, draw, speed of the far end
struct Srf{vec3 P,N,TX;float p,foam,ao,th,xi,tex,hs,bend,strain;int w;};
float P0(float q){return q>0.?.45*exp(-q/3.):.45+.55*(1.-exp(q/3.667));}
float smx(float a,float b){float h=max(1.2-abs(a-b),0.)/1.2;return max(a,b)+h*h*.3;}
float bendv(int i,float z){float u=(z-uW4[i].y)/(uPk.x*uW0[i].z);u*=u;return uW4[i].z*u/(1.+u);}
float zet(int i,float z){float H=uW0[i].z,d=uW0[i].w;return -smx(-smx((z-uW0[i].y)*d/H,(uW4[i].x-z)*d/H),uCoat[i].y-abs(z-uW4[i].w)/H);}
float lev(int i,float xi,float p){return -uPk.z*ss(.5,1.,uW1[i].x)*ss(-2.6,-.7,xi)*ss(4.6,1.6,xi)*ss(.1,.45,p)*(1.-.7*ss(.75,1.,p));}
float wobv(int i,float z){return bendv(i,z)+1.1*sin(z*.045+uW1[i].w)+.5*sin(z*.11+uW1[i].w*2.);}
float lag(int i,float z,float time){
  float H=uW0[i].z,x=z/H,t=time*sqrt(9.81/H),a=uW1[i].w;
  return uWind.w*.92+(.55+.49*uWind.z)*(.047*sin(x*3.1+a-t*1.76)+.018*sin(x*8.3-a*2.+t*2.88)+.007*sin(x*19.+a*3.-t*4.36));
}
// Along-crest disturbances advect at different speeds. The outer rim
// rolls into ligaments before it touches down. Also sampled at spray birth.
float edgeXi(float p){return -.115+.049*ss(.435,.59,p);}
float ligament(float z,float t,float H){
  float a=z/H,s=t*sqrt(9.81/H);
  return (.027*sin(a*23.+s*2.)+.015*sin(a*46.-s*4.3)+.009*sin(a*76.+s*3.1))*(.54+.56*uWind.z)*(.62+.85*sin(a*5.3+s*.7)*sin(a*2.9-s*.4+1.));
}
// Old foam dragged up into the lip: how much differs from wave to wave (Waves.coat), and in patches along each one. 0 = clean glass, 1 = coated.
float coat(int i,float z){float a=z/uW0[i].z,s=uW1[i].w;return sat(uCoat[i].x+.30*sin(a*1.7+s*3.)*sin(a*.63-s)+.13*sin(a*4.9+s*5.));}
// What is left of the foam on the sheet while it is still in the air. Once it lands (p past .7) it is white whatever it carried.
float lipFoam(int i,float z,float p,float xi){return mix(1.,mix(.10,1.,coat(i,z)),ss(-1.3,-.6,xi)*ss(.14,.02,xi)*ss(.74,.60,p));}
float phs(int i,float z){return P0(zet(i,z)+lag(i,z,uT))*uW1[i].x*(1.-.62*ss(-15.,40.,z*uW0[i].w-uW1[i].z));}
float hsv(int i,float z){return uW2[i].x*(1.-uPk.y*ss(1.5,8.,min((uW4[i].x-z)*uW0[i].w,abs(z-uW4[i].w)-uCoat[i].y*uW0[i].z)/uW0[i].z))*(1.-.5*ss(-15.,60.,z*uW0[i].w-uW1[i].z))*(1.+.05*sin(z*.05+uW1[i].w))*(1.-uW3[i].w*(1.-exp(-pow((z-uW3[i].z)/(uW0[i].z*2.4),2.))));}
vec2 tuv(float xi,float p,float fam){float s=(asinh(xi/${f(XM)}*${f(Math.sinh(WB))})/${f(WB)}+1.)*.5;return vec2((s*${f(NC - 1)}+.5)/${f(NC)},(clamp(p,0.,1.)*${f(NP - 1)}+.5+fam*${f(NP)})/${f(NP * 2)});}
int nearW(float X,float z){int b=0;float d=1e9;for(int i=0;i<${NW};i++){float q=abs(X-uW0[i].x-bendv(i,z));if(q<d){d=q;b=i;}}return b;}
Srf surf(float X,float z,int i){
  Srf s;s.P=vec3(X,0.,z);s.TX=vec3(1.,0.,0.);vec3 TZ=vec3(0.,0.,1.);s.bend=s.strain=0.;s.p=0.;s.foam=0.;s.ao=1.;s.th=2.;s.tex=X;s.hs=0.;s.w=i;
  float H=uW0[i].z,wb=wobv(i,z),xi=(X-uW0[i].x-wb)/H;s.xi=xi;
  if(abs(xi)<${f(XM)}){
    float p=phs(i,z),h=hsv(i,z);float e=.25,pz=(phs(i,z+e)-phs(i,z-e))*2.,hz=(hsv(i,z+e)-hsv(i,z-e))*2.,xz=-(wobv(i,z+e)-wobv(i,z-e))*2./H;
    float ho=uW1[i].y;vec2 u0=tuv(xi,p,0.),u1=tuv(xi,p,1.);
    vec4 A=mix(textureLod(tA,u1,0.),textureLod(tA,u0,0.),ho),B=mix(textureLod(tB,u1,0.),textureLod(tB,u0,0.),ho),C=mix(textureLod(tC,u1,0.),textureLod(tC,u0,0.),ho);
    s.P+=vec3(H*h*A.x,H*h*A.y,0.);s.TX=vec3(1.+h*B.x,h*B.y,0.);
    TZ.x=H*(hz*A.x+h*(B.z*pz+B.x*xz));TZ.y=H*(hz*A.y+h*(B.w*pz+B.y*xz));
    float l=lev(i,xi,p),lx=(lev(i,xi+.02,p)-lev(i,xi-.02,p))*25.,lp=(lev(i,xi,p+.01)-lev(i,xi,p-.01))*50.;s.P.y+=H*h*l;s.TX.y+=h*lx;TZ.y+=H*(hz*l+h*(lp*pz+lx*xz));
    s.bend=C.z;s.strain=C.w;s.p=p;s.foam=C.y*ss(.0,.3,h)*lipFoam(i,z,p,xi);s.ao=C.x;s.th=A.w*H*h+(1.-h)*4.;s.tex=X+H*h*A.z/max(ss(-5.5,-1.2,xi),.5);s.hs=h;}
  for(int j=0;j<${BANDS};j++){
    vec4 b=uChop[j];float q=dot(b.yz,vec2(X,z))-b.w*uT;
    s.P.y+=b.x*sin(q);vec2 d=b.x*cos(q)*b.yz;s.TX.y+=d.x;TZ.y+=d.y;
  }
  s.N=normalize(cross(TZ,s.TX));return s;}
`;
// Suspended matter: thin at the break, thicker toward the shore, in drifting tongues.
export const SILT = `
uniform vec4 uSilt; uniform vec2 uSiltIn; // colour, density at the break; density at the shore, where it starts
float silt(vec2 q){float n=sin(q.y*.021+2.*sin(q.x*.017))*sin(q.y*.0083+q.x*.012+1.7);return min(mix(uSilt.w,uSiltIn.x,ss(uSiltIn.y,uSiltIn.y+190.,q.x+45.*n)),.95);}
`;
// Foam lying on the water: what every wave leaves where it broke, and the wash that never quite clears close to shore. uFroth is how heavy the day is.
export const WAKE = `
uniform float uFroth;
float wash(vec2 q){float n=sin(q.y*.047+1.3*sin(q.x*.031))*sin(q.x*.052+q.y*.019+uT*.05)+.5*sin(q.y*.13+q.x*.09);return (.16+.62*uFroth)*ss(150.,310.,q.x+24.*n)*ss(-.9,.7,n+uFroth*.8);}
float wake(float X,float z){float tr=0.;for(int k=0;k<${NW};k++){float b=uW0[k].x+bendv(k,z)-X-uW0[k].z*(.5+.3*sin(z*.37+uT*.3)*sin(z*.13));float q=phs(k,z);tr=max(tr,ss(.62,.85,q)*uW2[k].x*ss(-.45,.35,b/uW0[k].z)*exp(-max(0.,b)/(uW0[k].z*(8.+12.*uFroth)))*mix(1.,.80,ss(.3,2.5,b/uW0[k].z)));}
  float n=sin(z*.061+1.7*sin(X*.043))*sin(X*.071+z*.023);return max(tr*(.93+.16*n)*ss(-85.,-15.,X),wash(vec2(X,z)));} // solid just behind the wave, then opening into lace; nothing out past the reef where no wave has broken

`;
export const BATHY = `
uniform vec4 uReef; // depth on the reef, lagoon depth, channel z, dir
float bathy(vec2 q){float n=sin(q.x*.05+1.3)*sin(q.y*.043)+.5*sin(q.x*.13+q.y*.09);
  float d=uReef.x+n*.35*min(1.,uReef.x*.5);d=mix(d,uReef.y+n*.5,ss(150.,300.,q.x));d=mix(d,26.,ss(-18.,-75.,q.x+n*5.));
  float ch=q.y*uReef.w-uReef.z;return mix(d,15.,ss(-5.,50.,ch+n*6.)*ss(330.,220.,q.x));}
`;
// Playback of the baked fluid simulation (tools/bake-fluid.c): a lip lands, the water rebounds, and it settles into a rolling bore.
// The first SIM_A slices follow the time since the lip touched down at this z; the rest is a loop of the bore.
export const SIM = { x0: .3, x1: 2.9, w: 1.5, hMax: 1.6, A: 64, N: 124, dt: .0625, t0: .45, hit: .47, lead: .9 };
export const SPLASH = `
uniform highp sampler3D tSim; // uW3 = sim time per wave height travelled, loop clock, peak of the wedge, how far the wall drops away from it
float simAge(int i,float z){return ${f(.47)}-(${f(.9)}+zet(i,z)+lag(i,z,uT))*uW3[i].x;}
float loopL(int i){return 64.+fract(uW3[i].y/3.75)*60.;}
float simV(float x,float zs,float l){return textureLod(tSim,vec3((x-.3)/2.6,zs,(l+.5)/125.),0.).r*1.6;}
// One bake is 1.5 wave heights wide. Two copies at unrelated widths, one of them mirrored, trade places along the crest so it never visibly repeats.
float simV2(int i,float x,float z,float l){float q=z*uW0[i].w/uW0[i].z,s=uW1[i].w,k=ss(.3,.7,.5+.32*sin(q*.93+s)+.22*sin(q*2.17-s*1.7));return mix(simV(x,q/1.5,l),simV(x*.93+.05,.37-q/2.13,l),k);}
float simH(int i,float x,float z){float t=(simAge(i,z)-.45)*16.,b=ss(50.,63.,t),h=0.;if(b<1.)h=simV2(i,x,z,clamp(t,0.,63.))*(1.-b)*step(0.,t+1.);if(b>0.)h+=simV2(i,x,z,loopL(i))*b;return h;}
`;
