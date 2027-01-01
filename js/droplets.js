// Airborne water. Every parcel of drops is simulated on the GPU: it is torn off the wave with the water's own velocity, falls, is
// slowed by the air, shatters into finer drops, drags the air along with it, lands, and leaves foam where it lands.
//
//   parcels   pos = place, seconds left (-1 for the one frame after landing)   vel = velocity, kind + seed
//             mat = drop radius (m), spread of the parcel (m), water carried (as shaded area x radius), age
//   sea       lowest and highest water surface over each point, from the ocean mesh, so drops land on the wave that is drawn
//   air       velocity on a 3D grid that travels with the break. Drops push it, it pushes the drops, and the water walls it in
//   light     how much sun and sky gets through the spray to each cell of the same grid
//
// A parcel stands for many equal drops, the way spray is solved in engineering codes. Halving the drops doubles the light they catch.
import * as THREE from 'three';
import { COMMON, WAVE } from './glsl.js';
import { LITE } from './device.js';

const W = LITE ? 128 : 224, HT = LITE ? 80 : 160, N = W * HT, OWN = LITE ? 1024 : 3072; // OWN slots belong to the surfer
const GX = LITE ? 32 : 48, GY = LITE ? 16 : 24, GZ = LITE ? 40 : 64, TX = 8, TY = GZ / TX, SWEEPS = LITE ? 4 : 10;
const QUEUE = 256, SEA = LITE ? 160 : 256, DROPS = LITE ? 1 : 3;
const v3 = (x, y, z) => `vec3(${x}.,${y}.,${z}.)`;

const FIELD = `
uniform vec3 uO,uL; // corner and size of the air grid
const vec3 GN=${v3(GX, GY, GZ)}; const vec2 GT=vec2(${TX}.,${TY}.);
ivec2 cell(ivec3 c){c=clamp(c,ivec3(0),ivec3(GN)-1);return ivec2(c.z%${TX},c.z/${TX})*ivec2(GN.xy)+c.xy;}
vec4 vol(sampler2D t,vec3 q){vec3 p=q*GN;p.xy=clamp(p.xy,vec2(.5),GN.xy-.5);float z=clamp(p.z-.5,0.,GN.z-1.),k=floor(z),n=min(k+1.,GN.z-1.);
  vec2 s=1./(GN.xy*GT);return mix(texture(t,(vec2(mod(k,GT.x),floor(k/GT.x))*GN.xy+p.xy)*s),texture(t,(vec2(mod(n,GT.x),floor(n/GT.x))*GN.xy+p.xy)*s),z-k);}
float inside(vec3 q){vec3 e=min(q,1.-q);return ss(0.,.06,min(e.x,min(q.y<.5?1.:e.y,e.z)));}
`;
const SEAMAP = `
uniform sampler2D tSea; uniform vec4 uSea; // corner, 1/size
vec2 sea(vec2 p){vec2 q=(p-uSea.xy)*uSea.zw;if(min(q.x,q.y)<.004||max(q.x,q.y)>.996)return vec2(0.);vec2 h=texture(tSea,q).rg;return vec2(-h.x,h.y);}
`;
const FULL = 'void main(){gl_Position=vec4(position.xy,0.,1.);}';

// ---------- parcels ----------
const STEP = `${COMMON}${WAVE}${FIELD}${SEAMAP}
layout(location=0) out highp vec4 oP; layout(location=1) out highp vec4 oV; layout(location=2) out highp vec4 oM;
uniform highp sampler2D tPos,tVel,tMat; uniform sampler2D tAir; uniform float uDt,uSeed; uniform vec3 uFrame; uniform int uHero,uReset; uniform float uRise; // height of the splash under the lip, in wave heights
uvec4 pcg(uvec4 v){v=v*1664525u+1013904223u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;v^=v>>16u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;return v;}
vec4 rnd(uint k){return vec4(pcg(uvec4(uvec2(gl_FragCoord.xy),uint(uSeed),k))>>8u)/16777216.;}
float hn(vec2 i){return fract(sin(dot(i,vec2(12.9898,78.233)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hn(i),hn(i+vec2(1.,0.)),f.x),mix(hn(i+vec2(0.,1.)),hn(i+1.),f.x),f.y);}
vec3 swirl(vec3 p){return vec3(sin(p.z)+cos(p.y),sin(p.x)+cos(p.z),sin(p.y)+cos(p.x));} // divergence-free
void main(){
  ivec2 at=ivec2(gl_FragCoord.xy); int slot=at.y*${W}+at.x; vec4 a=texelFetch(tPos,at,0),b=texelFetch(tVel,at,0),m=texelFetch(tMat,at,0); float dt=uDt;
  if(uReset>0){a=b=m=vec4(0.);}
  if(a.w<0.)a.w=0.;
  int w=uHero; vec4 Q=uW0[w]; float H=Q.z,dir=Q.w,c=uW2[w].z,vp=uW2[w].y,ho=uW1[w].y,G=sqrt(9.81*H),T=sqrt(H/9.81);
  if(a.w>0.){
    vec3 P=a.xyz,V=b.xyz,q=(P-uO)/uL; float r=max(m.x,2e-5),in0=inside(q);
    vec3 wind=vec3(uWind.x,0.,uWind.y)*(.45+.55*ss(0.,.8*H,P.y)),u=mix(wind,vol(tAir,q).xyz,in0);
    // the wind leaves the wave at its sharp crest and sails on over the hollow behind it, which the grid is too coarse to show
    if(floor(b.w)==3.&&uWind.x<0.){float x=(P.x-Q.x-wobv(w,P.z))/H,over=offshore()*ss(-4.5,-2.,x)*ss(1.75,1.15,P.y/H);u.y=mix(u.y,(c-uWind.x)*(.03+.30*ss(-1.1,.1,x)),over);u.x=mix(u.x,mix(c,uWind.x,mix(.75,.45,ss(-1.5,0.,x))),over*.7);}
    // eddies smaller than a grid cell
    float gust=.05*length(u-V)+.035*length(u)+.02*G; u+=gust*(swirl(P*(5.2/H)+vec3(uT*1.3,uT*.7,-uT))+.6*swirl(P.zxy*(17./H)-vec3(uT*2.7,uT*3.1,uT*2.2)));
    // the splash goes up as sheets and packed clumps. The air gets hold of the drops one by one only as those come apart near the top
    float loose=floor(b.w)==1.?mix(.10,1.,ss(.35,1.7,m.w/T)):1.;
    // drag on a sphere (Schiller-Naumann), solved implicitly so a fine drop simply takes the speed of the air
    vec3 rel=u-V; float s=length(rel)+1e-3,Re=2.*r*s/1.5e-5,Cd=max(24./Re*(1.+.15*pow(Re,.687)),.44),k=.375*Cd*.00117*s/r*loose;
    V=(V+dt*(k*u+vec3(0.,-9.81,0.)))/(1.+dt*k);
    // the air tears a drop apart when its push beats surface tension: Weber number over 12
    float We=1.2*s*s*2.*r/.072; if(We>12.){float rs=.55*12.*.072/(2.4*s*s),tb=2.*r/s*29.6*3.8/loose;r=mix(min(rs,r),r,exp(-dt/tb));}
    // a veil spreads slowly, so it keeps its streaks
    m.y+=dt*(.034*s+.022*G*exp(-m.w*1.5)+.07)*(floor(b.w)==3.?.42:1.); m.x=r; m.w+=dt; P+=(V-uFrame)*dt; a.w=max(a.w-dt,0.);
    // landing
    vec2 h=sea(P.xz); bool roof=h.y-h.x>.22*H; float lip=.07*H;
    bool wet=P.y<h.x||(!roof&&P.y<h.y)||(roof&&P.y<h.y&&P.y>h.y-lip&&m.w>.22);
    if(wet&&floor(b.w)==1.&&V.y>0.&&m.w<T*1.6){wet=false;if(!roof)P.y=max(P.y,h.y+.01);} // on its way up the splash bursts through what is left of the lip and rides over the foam in front of it
    if(wet&&a.w>0.){vec4 e=rnd(9u); float top=P.y<h.x+.05*H||!roof?max(h.x,roof?h.x:h.y):h.y;
      if(m.w>.12&&V.y<-3.&&r>.0009&&e.x<.42&&!roof){ // a heavy drop throws up a smaller crown
        P.y=top+.02;V=vec3(V.x*.45+(e.y-.5)*2.4,-V.y*(.16+.26*e.z),V.z*.45+(e.w-.5)*2.4);m.x=r*.55;m.z*=.25;m.y*=.62;m.w=.13;}
      else if(m.w>.10)a.w=-1.;
      else if(P.y<h.x)P.y=h.x+.01;}
    a.xyz=P;b.xyz=V;
  }
  else if(slot>=${OWN}){
    // ---------- free slot: try to tear a new parcel off the wave
    vec4 e=rnd(1u),f=rnd(2u),g=rnd(3u); float id=fract(float(slot)*.6180339887),spit=uW2[w].w,off=offshore(); int kind=id<.17?0:id<.60-.10*off?1:id<.77-.17*off?2:id<.89?3:4; // an offshore wind needs more of the parcels for the crest
    float live=uW1[w].x*uW2[w].x,big=ss(.42,1.12,uRise); vec3 P=vec3(0.),V=vec3(0.); float r=.001,sp=.1,tau=0.,life=2.,go=0.,zeta;
    zeta=kind==0?mix(.12,-1.0,e.x):kind==1?-.72-mix(2.3,3.6,big)*e.x*e.x:kind==2?mix(-1.7,-6.5,e.x):kind==3?mix(1.5,-2.6,e.x):mix(-.75,-3.3,e.x);
    float z=Q.y+dir*zeta*H,p=phs(w,z),h=hsv(w,z),x0=Q.x+wobv(w,z),tip=edgeXi(p),t=uT/T;
    // jets, not fog: water leaves in fingers that keep their place on the crest for a moment
    float zw=z/H,fing=vn(vec2(zw*7.+3.,t*1.1)),fine=vn(vec2(zw*21.,t*2.3+7.)),jet=ss(.30,.85,fing*.68+fine*.32),comb=ss(.35,.85,vn(vec2(zw*34.,t*.30+2.)));
    float hard=mix(.45,1.,ho);
    if(kind==0){ // rim of the lip, thrown with the speed of the lip itself
      float xi=tip+.05*(e.y-.62); vec4 A=mix(textureLod(tA,tuv(xi,p,1.),0.),textureLod(tA,tuv(xi,p,0.),0.),ho); vec2 B=mix(textureLod(tB,tuv(xi,p,1.),0.),textureLod(tB,tuv(xi,p,0.),0.),ho).zw;
      P=vec3(x0+H*(xi+h*A.x),H*h*A.y,z); float pd=(1.-p)*.273*vp/H; V=vec3(c,0.,0.)+H*h*pd*vec3(clamp(B,vec2(-.5,-6.),vec2(6.,1.)),0.);
      V+=length(V)*.10*(f.xyz-.5)+vec3(.35,.45,0.)*(.3+f.w)*jet*.10*G; P+=vec3(1.,.4,0.)*.012*H;
      go=ss(.44,.50,p)*ss(.605,.57,p)*ss(.2,.5,h)*(.25+.75*jet)*hard*mix(.12,1.,ss(.04,.55,uWind.z)); r=mix(.0012,.011,g.x*g.x); sp=H*mix(.006,.020,g.y); tau=mix(.5,1.6,g.z); life=3.;}
    else if(kind==1){ // the lip lands. The trough is thrown up and forward in a fan.
      vec4 A=mix(textureLod(tA,tuv(tip,.578,1.),0.),textureLod(tA,tuv(tip,.578,0.),0.),ho); float first=exp((zeta+.72)*mix(1.25,.50,big)),vi=G*sqrt(2.*uRise*(.25+.75*h));
      P=vec3(x0+H*(tip+h*A.x+.05+.22*e.y),0.,z+(e.z-.5)*.05*H); P.y=max(sea(P.xz).x,sea(P.xz).y*step(zeta,-1.5))+.02;
      float lean=vn(vec2(zw*4.3+9.,t*.9)),ang=mix(mix(.70,1.02,big),mix(1.45,1.72,big),lean*.7+.3*f.x),spd=vi*mix(.74,1.20,jet)*mix(.30,1.,sqrt(f.y))*mix(.5,1.,first);
      V=vec3(c*mix(1.,1.16,f.w)+cos(ang)*spd*.62,sin(ang)*spd,(vn(vec2(zw*9.,t*1.7+3.))-.5)*.75*spd+(f.z-.5)*.10*spd);
      go=ss(.555,.585,p)*ss(.93,.80,p)*ss(.15,.45,h)*hard*(.22+.78*jet)*mix(.8,1.7,big); r=mix(.0022,.030,g.x*g.x); sp=H*mix(.010,.034,g.y)*mix(.9,1.3,big)*mix(1.,.72,ss(8.,16.,H)); tau=mix(.6,2.2,g.z); life=mix(4.8,6.5,big);}
    else if(kind==2){ // the roller keeps throwing lumps off its front
      P=vec3(x0+H*mix(.25,1.75,e.y),0.,z);P.y=sea(P.xz).y+.02; float kick=pow(jet,1.5);
      V=vec3(c*(.62+.35*f.x)+.10*G*f.y,G*(.10+.52*kick*f.z),(f.w-.5)*.30*G);
      go=ss(.63,.70,p)*ss(.985,.88,p)*ss(.12,.4,h)*(.15+.85*jet)*step(.06*H,P.y); r=mix(.001,.010,g.x*g.x); sp=H*mix(.010,.030,g.y); tau=mix(.5,1.7,g.z); life=2.2;}
    else if(kind==3){ // the wind strips the crest: a veil lifted off the edge and carried back over the wave offshore, next to nothing on a glassy day, none onshore
      float xi=tip-.26*ss(.46,.60,p)-mix(.30,.12,off)*e.y; vec4 A=mix(textureLod(tA,tuv(xi,p,1.),0.),textureLod(tA,tuv(xi,p,0.),0.),ho); P=vec3(x0+H*(xi+h*A.x),H*h*A.y+.03+.012*H*f.w,z);
      float over=max(off,.05*ss(3.,-1.,uWind.x)),lull=.35+.65*vn(vec2(zw*1.3,t*.5+4.));
      V=vec3(c*mix(.92,.80,off*f.x),G*(.05+.16*f.x*jet+off*(.08+.44*f.x*f.x*(.25+.75*jet))),(f.y-.5)*.07*G+uWind.y*.3);
      go=ss(.33,.45,p)*ss(.80,.62,p)*ss(.2,.5,h)*over*lull*mix(1.,comb,off)*(.22+2.*jet*jet)*(1.+2.2*off); r=mix(.00007,mix(.0011,.0020,off),g.x*g.x*g.x); sp=H*mix(mix(.016,.008,off),mix(.050,.024,off),g.y); tau=mix(.08,.34,g.z)*(1.+${LITE ? '3.6' : '1.5'}*off); life=mix(2.4,5.2,off);}
    else if(spit>0.&&spit<1.15){ // drops hanging in the tube. The air jet below does the rest
      float an=e.y*6.283,ra=.17*H*sqrt(e.z); P=vec3(x0+.52*H+cos(an)*ra,.33*H+sin(an)*ra*.9,z); float out_=mix(.9,2.3,f.x)*G*ss(0.,.12,spit);
      V=vec3(c,(f.y-.5)*.12*G,dir*(vp+out_)); go=ho*ss(.55,.60,p)*ss(.88,.80,p)*ss(1.15,.5,spit)*3.; r=mix(.00012,.0024,pow(g.x,4.)); sp=H*mix(.014,.035,g.y); tau=mix(.35,1.0,g.z); life=4.2;}
    go*=ss(.25,.7,live); float rate=kind==1?5.5:kind==0?3.:kind==4?4.:1.9;
    if(go>0.&&g.w<1.-exp(-dt*rate*go)){a=vec4(P+(V-uFrame)*dt*e.w,life*(.75+.5*f.w));b=vec4(V,float(kind)+.98*rnd(4u).x);m=vec4(r,sp,tau*sp*sp*r,0.);}
  }
  oP=a;oV=b;oM=m;
}`;
// Parcels thrown by the surfer arrive from the CPU as points drawn straight into the state.
const PUT_VS = `in vec4 a,b,c; in float slot; out vec4 vA,vB,vC; void main(){vA=a;vB=b;vC=c;gl_Position=vec4((vec2(mod(slot,${W}.),floor(slot/${W}.))+.5)/vec2(${W}.,${HT}.)*2.-1.,0.,1.);gl_PointSize=1.;}`;
const PUT_FS = `in vec4 vA,vB,vC; layout(location=0) out highp vec4 oP; layout(location=1) out highp vec4 oV; layout(location=2) out highp vec4 oM; void main(){oP=vA;oV=vB;oM=vC;}`;

// ---------- sea: min and max blended in one pass over the ocean mesh ----------
const SEA_VS = `uniform highp sampler2D tS0; uniform vec4 uSea; out float vY; void main(){vec3 P=texelFetch(tS0,ivec2(position.xy+.5),0).xyz;vY=P.y;gl_Position=vec4((P.xz-uSea.xy)*uSea.zw*2.-1.,0.,1.);}`;
const SEA_FS = `in float vY; out vec4 o; void main(){o=vec4(-vY,vY,0.,1.);}`;

// ---------- air ----------
// Each parcel falls in one cell. Its position is shaken by half a cell first, which on average spreads it over the neighbours.
const SPLAT_VS = `${COMMON}${FIELD} uniform highp sampler2D tPos,tVel,tMat; uniform float uSeed; out vec4 vD;
void main(){ivec2 at=ivec2(gl_VertexID%${W},gl_VertexID/${W});vec4 a=texelFetch(tPos,at,0),b=texelFetch(tVel,at,0),m=texelFetch(tMat,at,0);gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;vD=vec4(0.);if(a.w<=0.)return;
  vec4 j=h4(float(gl_VertexID)*.137+mod(uSeed,512.)*1.71)-.5;vec3 q=(a.xyz-uO)/uL+j.xyz/GN;if(min(q.x,min(q.y,q.z))<0.||max(q.x,max(q.y,q.z))>=1.)return;
  vec3 c=floor(q*GN);float A=m.z/m.x*ss(0.,.5,a.w);vD=vec4(b.xyz,1.)*min(A,4.);gl_Position=vec4((vec2(mod(c.z,GT.x),floor(c.z/GT.x))*GN.xy+c.xy+.5)/(GN.xy*GT)*2.-1.,0.,1.);}`;
const SPLAT_FS = `in vec4 vD; out vec4 o; void main(){o=vD;}`;
const HERE = `ivec2 px=ivec2(gl_FragCoord.xy),tl=px/ivec2(GN.xy); ivec3 I=ivec3(px-tl*ivec2(GN.xy),tl.y*${TX}+tl.x); vec3 q=(vec3(I)+.5)/GN,P=uO+q*uL;`;
const AIR = `${COMMON}${WAVE}${FIELD}${SEAMAP} uniform sampler2D tAir,tLoad; uniform vec3 uOld,uOldL,uFrame; uniform float uDt; uniform int uHero,uReset; out vec4 o;
void main(){${HERE}
  int w=uHero; vec4 Q=uW0[w]; float H=Q.z,dir=Q.w,c=uW2[w].z,vp=uW2[w].y,G=sqrt(9.81*H); vec3 wind=vec3(uWind.x,0.,uWind.y)*(.45+.55*ss(0.,.8*H,P.y));
  vec3 g=(P-uOld)/uOldL,u=mix(wind,vol(tAir,g).xyz,inside(g)); g=(P-(u-uFrame)*uDt-uOld)/uOldL; u=uReset>0?wind:mix(wind,vol(tAir,g).xyz,inside(g)); u=mix(u,wind,1.-exp(-uDt*.35));
  // the push of the drops on the air: same drag, opposite sign
  vec4 L=texelFetch(tLoad,px,0); if(L.a>1e-4){vec3 v=L.xyz/L.a;float V0=uL.x*uL.y*uL.z/(GN.x*GN.y*GN.z),k=.125*L.a/V0*(length(v-u)+.5);u=(u+uDt*k*v)/(1.+uDt*k);}
  float zeta=(P.z-Q.y)*dir/H,x=(P.x-Q.x-wobv(w,P.z))/H,y=P.y/H;
  // spit: the tube closes further back and squeezes its air out of the open end
  float s=uW2[w].w; if(s<1.05){float free=ss(-.8,1.8,zeta);vec2 d=vec2(x-.52-.12*free,y-.33-.10*free)/(vec2(.27,.25)*(1.+.5*free));float in1=ss(1.1,.6,length(d))*ss(-4.4,-3.6,zeta)*(1.-free)*uW1[w].y*ss(1.05,.55,s)*ss(0.,.10,s);u=mix(u,vec3(c,.02*G,dir*(vp+3.0*G)),in1*(1.-exp(-uDt*26.)));}
  // wind blowing up the face is turned upward by the wave and rides over the crest before it settles behind it
  float off=offshore(); if(off>0.){float pz=phs(w,P.z),face=ss(-1.1,-.1,x)*ss(1.0,.25,x)*ss(.45,.85,y)*ss(1.95,1.25,y)*ss(.22,.42,pz)*ss(.85,.68,pz)*uW2[w].x;u=mix(u,vec3(mix(c,wind.x,.55),.40*(c-wind.x)*ss(-.55,.10,x),wind.z),face*off*(1.-exp(-uDt*9.)));}
  vec2 h=sea(P.xz); bool roof=h.y-h.x>.22*H; float solid=P.y<h.x||(!roof&&P.y<h.y)||(roof&&P.y<h.y&&P.y>h.y-.10*H)?1.:0.;
  if(solid>.5)u=vec3(c*ss(.05,.95,y),0.,0.); // water at the crest travels with the wave, water in the trough hardly moves
  o=vec4(u,solid);}`;
const NEAR = `uniform sampler2D tAir,tPr; uniform vec3 uCell; vec4 A(ivec3 c){return texelFetch(tAir,cell(c),0);} vec2 R(ivec3 c){return texelFetch(tPr,cell(c),0).rg;}`; // tPr: pressure, divergence
const DIV = `${COMMON}${FIELD}${NEAR} out vec4 o; void main(){${HERE} const ivec3 i=ivec3(1,0,0),j=ivec3(0,1,0),k=ivec3(0,0,1);
  float d=.5*((A(I+i).x-A(I-i).x)/uCell.x+(A(I+j).y-A(I-j).y)/uCell.y+(A(I+k).z-A(I-k).z)/uCell.z);o=vec4(texelFetch(tPr,px,0).r*.9,A(I).a>.5?0.:d,0.,1.);}`;
const RELAX = `${COMMON}${FIELD}${NEAR} out vec4 o; vec2 own; float n(ivec3 c){if(c.x<0||c.z<0||c.x>=${GX}||c.z>=${GZ}||c.y>=${GY})return 0.;return c.y<0||A(c).a>.5?own.x:R(c).x;}
  void main(){${HERE} own=R(I);vec3 g=1./(uCell*uCell);const ivec3 i=ivec3(1,0,0),j=ivec3(0,1,0),k=ivec3(0,0,1);
  o=vec4(((n(I+i)+n(I-i))*g.x+(n(I+j)+n(I-j))*g.y+(n(I+k)+n(I-k))*g.z-own.y)/(2.*(g.x+g.y+g.z)),own.y,0.,1.);}`;
const PROJECT = `${COMMON}${FIELD}${NEAR} out vec4 o; float me; float n(ivec3 c){return A(c).a>.5?me:R(c).x;} void main(){${HERE} vec4 a=A(I);me=R(I).x;const ivec3 i=ivec3(1,0,0),j=ivec3(0,1,0),k=ivec3(0,0,1);
  if(a.a<.5)a.xyz-=.5*vec3(n(I+i)-n(I-i),n(I+j)-n(I-j),n(I+k)-n(I-k))/uCell;o=vec4(clamp(a.xyz,-60.,60.),a.a);}`;
// ---------- light: march from every cell toward the sun and toward the sky ----------
const LIGHT = `${COMMON}${FIELD}${SEAMAP} uniform sampler2D tLoad,tLit; uniform vec3 uSunDir,uOld,uOldL; uniform float uKeep,uTall; out vec4 o;
void main(){${HERE} float V0=uL.x*uL.y*uL.z/(GN.x*GN.y*GN.z),s=0.,k=0.,dark=1.,step_=uTall*.07; vec3 S=normalize(uSunDir+vec3(0.,.05,0.));
  for(int i=0;i<${LITE ? 6 : 9};i++){float d=step_*(float(i)+.6)*(1.+.12*float(i));vec3 X=P+S*d,g=(X-uO)/uL;float gap=step_*(1.+.24*float(i));if(max(g.x,max(g.y,g.z))<1.&&min(g.x,min(g.y,g.z))>0.)s+=vol(tLoad,g).a/V0*gap;vec2 h=sea(X.xz);if(X.y<h.y)dark=min(dark,mix(.80,.30,ss(0.,.25*uTall,h.y-X.y)));}
  for(int i=0;i<4;i++){float d=step_*1.3*(float(i)+.7);vec3 g=(P+vec3(0.,d,0.)-uO)/uL;if(g.y<1.)k+=vol(tLoad,g).a/V0*step_*1.3;}
  vec3 was=(P-uOld)/uOldL; vec3 n=vec3(dark*(.38*exp(-.05*s)+.62*exp(-.30*s)),exp(-.13*k),texelFetch(tLoad,px,0).a/V0);
  o=vec4(mix(n,vol(tLit,was).xyz,uKeep*inside(was)),1.);}`;
// ---------- foam: what lands is added to the foam solver, in the water's own coordinates ----------
const LAND_VS = `${COMMON}${WAVE} uniform highp sampler2D tPos,tMat; uniform vec4 uWin; out float vK;
void main(){ivec2 at=ivec2(gl_VertexID%${W},gl_VertexID/${W});vec4 a=texelFetch(tPos,at,0),m=texelFetch(tMat,at,0);gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;vK=0.;if(a.w>=0.)return;
  int w=nearW(a.x);float H=uW0[w].z,x0=uW0[w].x+wobv(w,a.z),p=phs(w,a.z),h=hsv(w,a.z),X=a.x;
  for(int i=0;i<4;i++){float xi=(X-x0)/H;if(abs(xi)>5.9)break;float d=mix(textureLod(tA,tuv(xi,p,1.),0.).x,textureLod(tA,tuv(xi,p,0.),0.).x,uW1[w].y);X=mix(X,a.x-H*h*d,.7);}
  vec2 q=(vec2(X,a.z)-uWin.xy)*uWin.w;if(min(q.x,q.y)<.01||max(q.x,q.y)>.99)return;float size=clamp(m.y*uWin.w*512.*1.1,1.,9.);vK=min(.55,.9*m.z/m.x/pow(size/(uWin.w*512.),2.));gl_PointSize=size;gl_Position=vec4(q*2.-1.,0.,1.);}`;
const LAND_FS = `in float vK; out vec4 o; void main(){vec2 q=gl_PointCoord*2.-1.;o=vec4(vK,vK*.8,vK*.5,0.)*max(0.,1.-dot(q,q));}`;

// ---------- drawing ----------
const LOOK = `
#define gl_FragColor o
uniform vec3 uSunCol,uHor,uZen;
vec3 tone(float sun,float sky,float thin,float ahead){ // spray is white: what it shows is how much light gets in, and the sun coming through from behind
  return vec3(.95,.97,.985)*(uSunCol*sun*(.27+.62*ahead*(.35+.65*thin))+mix(uHor,uZen,.45)*mix(vec3(.62,.72,.80),vec3(.80),sky)*(.5+.5*sky));}`;
const DRAW = `${COMMON}${FIELD} uniform highp sampler2D tPos,tVel,tMat; uniform sampler2D tLit; uniform vec3 uSunDir,uFrame; uniform float uTall,uPace;`;
const PUFF_VS = `${DRAW} in float slot; out vec4 vU,vK,vS; out vec3 vW; out vec2 vQ;
void main(){gl_Position=vec4(2.,2.,2.,1.);vU=vK=vS=vec4(0.);vW=vec3(0.);vQ=position.xy;int n=int(slot);ivec2 at=ivec2(n%${W},n/${W});vec4 a=texelFetch(tPos,at,0);if(a.w<=0.)return;vec4 b=texelFetch(tVel,at,0),m=texelFetch(tMat,at,0);
  bool veil=floor(b.w)==3.;float sp=m.y,seed=fract(b.w),A=m.z/m.x,dist=distance(a.xyz,cameraPosition),tau=A/(sp*sp)*ss(0.,.05,m.w)*ss(0.,.7,a.w);
  float wide=min(sp*1.25,dist*.24);tau=min(tau,veil?1.2:2.6);tau*=ss(.35*sp+.15,1.3*sp+.8,dist);if(tau<.012)return;
  vec4 mv=viewMatrix*vec4(a.xyz,1.);if(mv.z>-.1)return;
  vec2 vs=(viewMatrix*vec4(b.xyz-(veil?vec3(uPace,0.,0.):vec3(0.)),0.)).xy; // spray streaming off the crest is combed along its path as seen from the wave
 float s=length(vs),pull=min(s*.016/wide,1.3)*mix(.75,1.,ss(.0004,.003,m.x));if(veil)pull=min(s*.10/wide,3.2)*ss(0.,.5,m.w);vec2 ax=s>.05?vs/s:vec2(0.,1.);float ra=seed*40.+m.w*(fract(seed*7.)-.5)*.8;ax=normalize(mix(vec2(cos(ra),sin(ra)),ax,ss(.1,.6,pull)));
  vec2 X=vec2(ax.y,-ax.x),e=position.xy;vec2 off=ax*e.y*wide*(1.+pull)+X*e.x*wide;mv.xy+=off;
  vW=a.xyz+vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*off.x+vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*off.y;
  gl_Position=projectionMatrix*mv;float c=floor(fract(seed*13.)*16.);vU.xy=(vec2(mod(c,4.),3.-floor(c/4.))+clamp(e*.5+.5,.01,.99))*.25;
  c=floor(fract(seed*29.)*12.)+3.;vU.zw=(vec2(mod(c,8.),7.-4.-floor(c/8.))+clamp(e*.46+.5,.02,.98))*.125;
  vec3 g=(a.xyz-uO)/uL,l=mix(vec3(.9,.9,0.),vol(tLit,g).xyz,inside(g));vec3 sl=(viewMatrix*vec4(uSunDir,0.)).xyz;
  vS=vec4(dot(sl.xy,ax),dot(sl.xy,X),sl.z,pow(sat(dot(normalize(a.xyz-cameraPosition),uSunDir)),5.));
  vK=vec4(tau,veil?.45:ss(.0016,.0003,m.x)*.85+.08,l.x,l.y);}`;
const PUFF_FS = `${COMMON}${SEAMAP}${LOOK}
uniform sampler2D tShred,tSplash; uniform float uTall; in vec4 vU,vK,vS; in vec3 vW; in vec2 vQ; out vec4 o;
void main(){vec4 t=texture(tShred,vU.xy),f=texture(tSplash,vU.zw);float r=dot(vQ,vQ);
  vec4 fog=vec4(mix(vec3(.62),f.rgb,.55),(.35+.95*f.a)*ss(1.,.1,r)*.75);t.a*=1.25;t=mix(t,fog,vK.y);
  float a=1.-exp(-vK.x*t.a*1.15);
${LITE ? '' : `  vec2 h=sea(vW.xz);float up=vW.y-(vW.y>h.y-.10*uTall?h.y:h.x);a*=ss(-.012*uTall,.05*uTall,up);
`}  if(a<.006)discard;
  float side=max(vS.x,0.)*t.r+max(-vS.x,0.)*(1.-t.r)*.8+max(vS.y,0.)*t.g+max(-vS.y,0.)*t.b,face=max(vS.z,0.)*.62+max(-vS.z,0.)*.45,form=mix(1.45*(side+face),.92,vK.y*.55);
  float occ=.62+.38*(t.r*.5+t.g*.25+t.b*.25);
  o=vec4(tone(vK.z*form,vK.w*occ,1.-a,vS.w),min(a,.97));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// single drops around each parcel, sharp enough to see one by one when they are close
const DROP_VS = `${DRAW} in float slot; out vec2 vQ; out vec3 vC; out vec4 vK;
void main(){gl_Position=vec4(2.,2.,2.,1.);vQ=position.xy;vC=vec3(0.);vK=vec4(0.);int n=int(slot),d=n/${N};n=n%${N};ivec2 at=ivec2(n%${W},n/${W});vec4 a=texelFetch(tPos,at,0);if(a.w<=0.)return;vec4 b=texelFetch(tVel,at,0),m=texelFetch(tMat,at,0);
  vec4 h=h4(fract(b.w)*91.7+float(d)*7.3);if(m.x<.00035)return;vec3 P=a.xyz+(h.xyz-.5)*2.3*m.y;vec4 mv=viewMatrix*vec4(P,1.);if(mv.z>-.25)return;float D=-mv.z*min(1.,1.48/projectionMatrix[1][1]);if(D>90.)return;
  float real=m.x*(.5+1.9*h.w*h.w)*1.5,rad=clamp(real,D*.0008,D*.010),al=min(1.,pow(real/rad,1.5))*ss(0.,.04,m.w)*ss(0.,.3,a.w)*ss(.25,1.,D);if(al<.02)return;
  vec2 v=(viewMatrix*vec4(b.xyz-uFrame,0.)).xy;float s=length(v),blur=min(s*.0055,rad*9.);vec2 ax=s>.05?v/s:vec2(0.,1.);al*=mix(1.,.55,ss(0.,6.,blur/rad));
  mv.xy+=ax*position.y*(rad+blur)+vec2(ax.y,-ax.x)*position.x*rad;gl_Position=projectionMatrix*mv;vec3 g=(P-uO)/uL,l=mix(vec3(.9,.9,0.),vol(tLit,g).xyz,inside(g));vK=vec4(al,l.xy,pow(sat(dot(normalize(P-cameraPosition),uSunDir)),6.));}`;
const DROP_FS = `${COMMON}${LOOK}
in vec2 vQ; in vec4 vK; out vec4 o; void main(){float r=dot(vQ,vQ);if(r>1.)discard;vec2 g=vQ-vec2(.2,.34);
  o=vec4(tone(vK.y,vK.z,.8,vK.w)*(.72+.5*r)+uSunCol*vK.y*1.6*exp(-10.*dot(g,g)),vK.x*(1.-.6*r));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });
export class Droplets {
  constructor(U, ocean) {
    const state = () => target(W, HT, { count: 3, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.s = [state(), state()]; this.air = [target(GX * TX, GY * TY), target(GX * TX, GY * TY)]; this.pr = [target(GX * TX, GY * TY), target(GX * TX, GY * TY)]; this.lit = [target(GX * TX, GY * TY), target(GX * TX, GY * TY)];
    this.load = target(GX * TX, GY * TY); this.sea = target(SEA, SEA);
    const V = () => new THREE.Vector3(), val = value => ({ value });
    const u = this.u = { ...U, tPos: val(null), tVel: val(null), tMat: val(null), tAir: val(null), tPr: val(null), tLoad: val(this.load.texture), tLit: val(null), tSea: val(this.sea.texture), uSea: val(new THREE.Vector4(0, 0, 1, 1)), uO: val(V()), uL: val(V().set(1, 1, 1)), uOld: val(V()), uOldL: val(V().set(1, 1, 1)), uCell: val(V()), uFrame: val(V()), uDt: val(.016), uSeed: val(1), uRise: val(1), uPace: val(0), uHero: val(0), uReset: val(1), uKeep: val(0), uTall: val(10), tS0: val(ocean.rt.textures[0]), uWin: val(null) };
    const mat = (vertexShader, fragmentShader, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, vertexShader, fragmentShader, uniforms: u, ...o });
    const add = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor };
    this.m = { step: mat(FULL, STEP), air: mat(FULL, AIR), div: mat(FULL, DIV), relax: mat(FULL, RELAX), project: mat(FULL, PROJECT), light: mat(FULL, LIGHT) };
    const scene = o => { o.frustumCulled = false; const s = new THREE.Scene(); s.add(o); return s; };
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.tri = new THREE.Mesh(tri, this.m.step); this.full = scene(this.tri); this.cam = new THREE.Camera();
    // min and max of the surface come out of one draw: the target keeps the largest of -y and of y
    this.seaScene = scene(new THREE.Mesh(ocean.mesh.geometry, mat(SEA_VS, SEA_FS, { ...add, blendEquation: THREE.MaxEquation, side: THREE.DoubleSide })));
    const every = new THREE.BufferGeometry(); every.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.splatScene = scene(new THREE.Points(every, mat(SPLAT_VS, SPLAT_FS, add))); this.landScene = scene(new THREE.Points(every, mat(LAND_VS, LAND_FS, add)));
    const put = this.put = new THREE.BufferGeometry(); this.q = {}; for (const [k, n] of [['a', 4], ['b', 4], ['c', 4], ['slot', 1]]) { const t = this.q[k] = new THREE.BufferAttribute(new Float32Array(QUEUE * n), n); t.setUsage(THREE.DynamicDrawUsage); put.setAttribute(k, t); } put.setAttribute('position', new THREE.BufferAttribute(new Float32Array(QUEUE * 3), 3));
    this.putScene = scene(new THREE.Points(put, mat(PUT_VS, PUT_FS))); this.queued = 0; this.next = 0;
    const quads = n => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      const step = 7919, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = i * step % n; g.setAttribute('slot', new THREE.InstancedBufferAttribute(a, 1)); g.instanceCount = n; return g; }; // shuffled, so drawing fewer thins every kind equally
    const seen = (n, vs, fs, order) => { const m = new THREE.Mesh(quads(n), mat(vs, fs, { transparent: true, depthTest: true, toneMapped: true })); m.frustumCulled = false; m.renderOrder = order; m.n = n; return m; };
    this.puffs = seen(N, PUFF_VS, PUFF_FS, 6); this.drops = seen(N * DROPS, DROP_VS, DROP_FS, 7);
    this.group = new THREE.Group(); this.group.add(this.puffs, this.drops); this.cold = true; this.tick = 0;
  }
  reset() { this.cold = true; }
  // Draw a share of the parcels and of the single drops. The simulation itself always runs in full.
  thin(puffs, drops) { this.puffs.geometry.instanceCount = Math.floor(N * puffs); this.drops.geometry.instanceCount = Math.floor(N * DROPS * drops); }
  // Water thrown by the surfer. r = drop radius, size = width of the parcel, thick = optical thickness, all metric
  emit(x, y, z, vx, vy, vz, r = .003, size = .06, thick = .8, life = 2) {
    if (this.queued >= QUEUE) return; const i = this.queued++, { a, b, c, slot } = this.q; this.next = (this.next + 1) % OWN;
    a.array.set([x, y, z, life], i * 4); b.array.set([vx, vy, vz, 5 + Math.random() * .98], i * 4); c.array.set([r, size, thick * size * size * r, 0], i * 4); slot.array[i] = this.next;
  }
  // w: the wave to follow. rise: height of the splash in wave heights. pace: speed of the wave. frame: velocity of the view when the wave is held still in front of the camera. half: share the work between frames (headset)
  step(R, dt, w, hero, foam, { frame = null, half = false, rise = 1, pace = 0 } = {}) {
    const u = this.u, { m } = this, H = w.H; dt = Math.min(dt, .034); this.tick++; const slow = half ? this.tick & 1 : 0;
    if (this.cold) this.acc = 0; this.acc = Math.min((this.acc || 0) + dt, .05);
    u.uRise.value = rise; u.uPace.value = pace; u.uHero.value = hero; u.uTall.value = H; u.uSeed.value = this.tick; u.uReset.value = this.cold ? 1 : 0; frame ? u.uFrame.value.set(...frame) : u.uFrame.value.set(0, 0, 0);
    const old = R.getRenderTarget(), xr = R.xr.enabled, ac = R.autoClear, sh = R.shadowMap.autoUpdate, cc = R.getClearColor(this.cc ||= new THREE.Color()), ca = R.getClearAlpha(); R.xr.enabled = false; R.autoClear = false; R.shadowMap.autoUpdate = false;
    const pass = (mt, dst) => { this.tri.material = mt; R.setRenderTarget(dst); R.render(this.full, this.cam); }, wipe = (t, v) => { R.setRenderTarget(t); R.setClearColor(0x000000, 0); R.clear(true, false, false); };
    const bind = () => { const t = this.s[0].textures; u.tPos.value = t[0]; u.tVel.value = t[1]; u.tMat.value = t[2]; };
    // where the water is
    const sx = 9 * H, sz = 13 * H; u.uSea.value.set(w.x - 2.5 * H, w.zb - sz / 2 - w.dir * 2.2 * H, 1 / sx, 1 / sz);
    this.floor(R); R.render(this.seaScene, this.cam);
    // parcels
    u.uDt.value = dt; u.tAir.value = this.air[0].texture; bind(); pass(m.step, this.s[1]); this.s.reverse();
    if (this.queued) { for (const k in this.q) this.q[k].needsUpdate = true; this.put.setDrawRange(0, this.queued); R.setRenderTarget(this.s[0]); R.render(this.putScene, this.cam); this.queued = 0; }
    bind();
    if (!slow) {
      // move the grid along with the break, weigh the spray in it, then let spray and air push on each other
      u.uOld.value.copy(u.uO.value); u.uOldL.value.copy(u.uL.value); if (this.cold) u.uOldL.value.set(1, 1, 1);
      u.uL.value.set(6 * H, 2.5 * H, 8.6 * H); u.uO.value.set(w.x - 1.6 * H, -.12 * H, w.zb - 4.3 * H - w.dir * 1.7 * H); u.uCell.value.set(6 * H / GX, 2.5 * H / GY, 8.6 * H / GZ);
      if (this.cold) u.uOld.value.copy(u.uO.value);
      wipe(this.load); R.render(this.splatScene, this.cam);
      u.uDt.value = this.acc; this.acc = 0; pass(m.air, this.air[1]); this.air.reverse(); u.tAir.value = this.air[0].texture;
      u.tPr.value = this.pr[0].texture; pass(m.div, this.pr[1]); this.pr.reverse(); for (let i = 0; i < SWEEPS; i++) { u.tPr.value = this.pr[0].texture; pass(m.relax, this.pr[1]); this.pr.reverse(); }
      u.tPr.value = this.pr[0].texture; pass(m.project, this.air[1]); this.air.reverse(); u.tAir.value = this.air[0].texture;
      u.uKeep.value = this.cold ? 0 : .72; u.tLit.value = this.lit[0].texture; pass(m.light, this.lit[1]); this.lit.reverse(); u.tLit.value = this.lit[0].texture; this.cold = false;
    }
    if (foam?.on && foam.o) { u.uWin.value = foam.u.uWin.value; R.setRenderTarget(foam.f[0]); R.render(this.landScene, this.cam); }
    R.setClearColor(cc, ca); R.setRenderTarget(old); R.xr.enabled = xr; R.autoClear = ac; R.shadowMap.autoUpdate = sh;
  }
  // The sea target has to start far below any water. Clear colours are clamped to 0..1, so go through the GL call.
  floor(R) { R.setRenderTarget(this.sea); const gl = R.getContext(); R.state.buffers.color.setMask(true); gl.clearBufferfv(gl.COLOR, 0, [-1e4, -1e4, 0, 0]); }
}
