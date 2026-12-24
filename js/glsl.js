// Shared shader code: tone, sky lookup, and the wave surface (mirrors sim.js exactly).
import { NC, NP, XM, WB, NW, CHOP } from './sim.js';
const f = x => { const s = String(+x.toFixed(6)); return s.includes('.') || s.includes('e') ? s : s + '.'; };
export const COMMON = `
#define PI 3.14159265
float sat(float x){return clamp(x,0.,1.);} float ss(float a,float b,float x){x=sat((x-a)/(b-a));return x*x*(3.-2.*x);}
vec4 h4(float n){return fract(sin(vec4(n,n+17.3,n+41.7,n+73.1))*vec4(43758.5453,22578.1459,19642.3490,31758.7231));}
`;
export const SKY = `
uniform sampler2D tSky; uniform vec3 uSunDir,uSunCol,uHor,uZen,uSkyLo,uSkyHi;
vec3 dec(vec3 c){return c*2.;} // sky and scenery are stored at half brightness for headroom
vec2 skyUV(vec3 d){return vec2(atan(d.z,d.x)*.15915494,pow(asin(clamp(d.y,0.,1.))*.63661977,.76923));}
vec3 skyLod(vec3 d,float l){return dec(textureLod(tSky,skyUV(d),l).rgb)*mix(uSkyLo,uSkyHi,smoothstep(0.,.45,d.y));}
`;
export const WAVE = `
uniform highp sampler2D tA,tB,tC; uniform vec4 uW0[${NW}],uW1[${NW}],uW2[${NW}]; uniform float uT;
// uW0 = x, zb, H, dir   uW1 = S, hollow, zEnd, seed   uW2 = fade, vp, c, spit
struct Srf{vec3 P,N,TX;float p,foam,ao,th,xi,tex,hs;int w;};
float P0(float q){return q>0.?.45*exp(-q/3.):.45+.55*(1.-exp(q/3.667));}
float wobv(int i,float z){return 1.1*sin(z*.045+uW1[i].w)+.5*sin(z*.11+uW1[i].w*2.);}
float phs(int i,float z){return P0((z-uW0[i].y)*uW0[i].w/uW0[i].z)*uW1[i].x*(1.-.62*ss(-15.,40.,z*uW0[i].w-uW1[i].z));}
float hsv(int i,float z){return uW2[i].x*(1.-.5*ss(-15.,60.,z*uW0[i].w-uW1[i].z))*(1.+.05*sin(z*.05+uW1[i].w));}
vec2 tuv(float xi,float p,float fam){float s=(asinh(xi/${f(XM)}*${f(Math.sinh(WB))})/${f(WB)}+1.)*.5;return vec2((s*${f(NC - 1)}+.5)/${f(NC)},(clamp(p,0.,1.)*${f(NP - 1)}+.5+fam*${f(NP)})/${f(NP * 2)});}
int nearW(float X){int b=0;float d=1e9;for(int i=0;i<${NW};i++){float q=abs(X-uW0[i].x);if(q<d){d=q;b=i;}}return b;}
Srf surf(float X,float z,int i){
  Srf s;s.P=vec3(X,0.,z);s.TX=vec3(1.,0.,0.);vec3 TZ=vec3(0.,0.,1.);s.p=0.;s.foam=0.;s.ao=1.;s.th=2.;s.tex=X;s.hs=0.;s.w=i;
  float H=uW0[i].z,wb=wobv(i,z),xi=(X-uW0[i].x-wb)/H;s.xi=xi;
  if(abs(xi)<${f(XM)}){
    float p=phs(i,z),h=hsv(i,z);float e=.25,pz=(phs(i,z+e)-phs(i,z-e))*2.,hz=(hsv(i,z+e)-hsv(i,z-e))*2.,xz=-(wobv(i,z+e)-wobv(i,z-e))*2./H;
    float ho=uW1[i].y;vec2 u0=tuv(xi,p,0.),u1=tuv(xi,p,1.);
    vec4 A=mix(textureLod(tA,u1,0.),textureLod(tA,u0,0.),ho),B=mix(textureLod(tB,u1,0.),textureLod(tB,u0,0.),ho),C=mix(textureLod(tC,u1,0.),textureLod(tC,u0,0.),ho);
    s.P+=vec3(H*h*A.x,H*h*A.y,0.);s.TX=vec3(1.+h*B.x,h*B.y,0.);
    TZ.x=H*(hz*A.x+h*(B.z*pz+B.x*xz));TZ.y=H*(hz*A.y+h*(B.w*pz+B.y*xz));
    s.p=p;s.foam=C.y*ss(.0,.3,h);s.ao=C.x;s.th=A.w*H*h+(1.-h)*4.;s.tex=X+H*h*A.z;s.hs=h;}
  ${CHOP.map(([a, kx, kz, om]) => `{float q=${f(kx)}*X+${f(kz)}*z-${f(om)}*uT;s.P.y+=${f(a)}*sin(q);float d=${f(a)}*cos(q);s.TX.y+=d*${f(kx)};TZ.y+=d*${f(kz)};}`).join('\n  ')}
  s.N=normalize(cross(TZ,s.TX));return s;}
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
uniform highp sampler3D tSim; uniform vec4 uW3[${NW}]; // sim time per wave height travelled, loop clock, 0, 0
float simAge(int i,float z){return ${f(.47)}-(${f(.9)}+(z-uW0[i].y)*uW0[i].w/uW0[i].z)*uW3[i].x;}
float loopL(int i){return 64.+fract(uW3[i].y/3.75)*60.;}
float simV(float x,float zs,float l){return textureLod(tSim,vec3((x-.3)/2.6,zs,(l+.5)/125.),0.).r*1.6;}
float simH(int i,float x,float z){float zs=z*uW0[i].w/(uW0[i].z*1.5),t=(simAge(i,z)-.45)*16.,b=ss(50.,63.,t),h=0.;if(b<1.)h=simV(x,zs,clamp(t,0.,63.))*(1.-b)*step(0.,t+1.);if(b>0.)h+=simV(x,zs,loopL(i))*b;return h;}
`;
