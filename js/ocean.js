// One continuous mesh for the whole sea. Its columns bunch up around the surfer and around the folding part of each wave.
import * as THREE from 'three';
import { NC, NP, NW } from './sim.js';
import { ABYSS, COMMON, SKY, WAVE, BATHY, SPLASH, SILT, WAKE } from './glsl.js';
import { LITE, defines } from './device.js';
const NX = LITE ? 216 : 288, NZ = LITE ? 208 : 224;
export function waveTextures(buf) {
  const u = new Uint16Array(buf), mk = o => { const d = new Uint16Array(NC * NP * 2 * 4); for (let i = 0; i < NC * NP * 2; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = u[i * 12 + o + k]; const t = new THREE.DataTexture(d, NC, NP * 2, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return [mk(0), mk(4), mk(8)];
}
// Board footprint: the sea dips under the hull, darkens around it, ripples cleanly off the nose when paddling, and foams along the rails.
const HULL = `uniform mat4 uBI; uniform vec4 uBD; uniform vec4 uPaddle; // uBD: half length, half width, on, wash; uPaddle: speed, phase, bowDip, spin
float railAt(float x){
  float t=clamp(x/uBD.x,-1.,1.);
  return uBD.y*(t>0.?pow(max(0.,1.-pow(t,2.35)),.78):pow(1.-.93*pow(-t,3.4),.62)*(1.-.04*t));
}
vec3 hullPt(vec3 P){return (uBI*vec4(P,1.)).xyz;}`;
const BOIL = `uniform highp sampler2DArray tBoil;
`;
const GRID = `uniform vec4 uGX[${NX / 4}],uGZ[${NZ / 4}];
float gX(int i){return uGX[i>>2][i&3];} float gZ(int j){return uGZ[j>>2][j&3];}
// The columns bend with the crest, or the fine ones would miss the lip wherever the line curves.
float gXb(int i,float z){float x=gX(i),b=0.;for(int k=0;k<${NW};k++)b+=bendv(k,z)*ss(6.6,2.2,abs(x-uW0[k].x)/uW0[k].z);return x+b;}`;
// The surface is worked out once per frame, one texel per grid vertex, and both eyes read the result.
// o0 = position, wave index + old whitewater   o1 = normal (octahedral), foam, fold + stretch
// o2 = tangent, phase, sky visibility          o3 = thickness, arclength, label, height scale
const SURF = `${COMMON}${WAVE}${WAKE}${SPLASH}${HULL}${BOIL}${GRID}
uniform sampler2D tWW; uniform vec3 uEye;
layout(location=0) out highp vec4 o0; layout(location=1) out highp vec4 o1; layout(location=2) out highp vec4 o2; layout(location=3) out highp vec4 o3;
float rowGap;
// Fade detail out before the rows get too far apart to draw it. Without this the lip turns into a saw blade in the distance.
float fits(float wavelength){return ss(1.6,4.,wavelength/rowGap);}
// Lumps in the whitewater. The loop runs at a different moment in each patch, which hides the tiling.
float lumps(vec2 q,float l){float a=l+7.*sin(q.x*.13+1.3*sin(q.y*.071))+6.*sin(q.y*.097),b=a*1.4;
  return (mix(textureLod(tBoil,vec3(q/9.,mod(floor(a),32.)),3.).b,textureLod(tBoil,vec3(q/9.,mod(floor(a)+1.,32.)),3.).b,fract(a))-.56)*.13*fits(3.)+(textureLod(tBoil,vec3(q.yx/3.4,mod(floor(b),32.)),3.).b-.56)*.05*fits(1.1);}
vec2 oct(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);return n.y>=0.?n.xz:(1.-abs(n.zx))*vec2(n.x<0.?-1.:1.,n.z<0.?-1.:1.);}
void main(){
  int i=int(gl_FragCoord.x),j=int(gl_FragCoord.y); float z=gZ(j),X=gXb(i,z);
  rowGap=j<${NZ - 1}?gZ(j+1)-z:z-gZ(j-1);
  int w=nearW(X,z); Srf s=surf(X,z,w); vec3 P=s.P; float H=uW0[w].z;
  // whitewater left behind by every wave that has already broken here
  float tr=wake(X,z);
  float D=distance(uEye,P),nr=ss(1.2,4.5,D);
  // The board and the eye ride the wave itself (sim.js knows nothing of the apron), so the apron opens around them instead of burying them.
  float part=ss(.9,4.5,length(uEye.xz-P.xz)); if(uBD.z>.5)part=min(part,ss(1.2,5.5,length(hullPt(P).xz)));
  // Where the lip lands. The simulated rebound is squashed into a low broken apron and leans shoreward, the way the lip was
  // travelling. Everything above that is airborne water, which spray.js draws as haze.
  float up=0.; if(s.p>.555&&s.hs>.05&&s.xi>-.9){float wx=uW0[w].x+wobv(w,z),xs=(P.x-wx)/H,k=max(ss(1.0,1.12,s.xi),ss(.80,.88,s.p)*ss(.35,.8,xs))*ss(2.88,2.5,xs)*s.hs*mix(.55,1.,max(uW1[w].y,ss(.7,.85,s.p)))*ss(.46,.95,simAge(w,z))*part;
    if(k>.01){float n=textureLod(tWW,vec2(z/(1.9*H)+uT*.021,xs*.21-uT*.05),4.).b,rag=.45+1.1*n,e=.05,soft=mix(.07,.17,uW1[w].y);
      float za=simH(w,xs,z+.07*H),zc=simH(w,xs,z-.07*H),h0=(.5*simH(w,xs,z)+.25*(za+zc))*k,h=soft*h0/(1.+1.15*h0)*rag*H,d=h+H*s.hs*lev(w,min(xs,s.xi),s.p)-P.y,
        thin=ss(.03,.42,h0*rag),m=ss(-.05*H,.06*H,d)*thin; // the trough lies below sea level, so without this the first drops would fill it to the brim along a straight line
      if(m>0.){float g=soft/((1.+1.15*h0)*(1.+1.15*h0))*rag,hx=(simH(w,xs+e,z)-simH(w,xs-e,z))*k*g/(2.*e),hz=(za-zc)*k*g/.14;
        up=max(d,0.)*m;P+=vec3(.95,1.,0.)*up;s.N=normalize(mix(s.N,normalize(vec3(-hx,1.,-hz)),m*ss(.01*H,.06*H,d)));s.foam=max(s.foam,ss(-.004*H,.075*H,d)*1.06*thin);}}}
  s.foam=max(s.foam,ss(mix(.52,.68,uW1[w].y),mix(.62,.78,uW1[w].y),s.p)*ss(-.75,-.25,s.xi)*ss(2.3,1.5,s.xi)*s.hs); // the collapsed tube is white all the way through
  s.ao=max(s.ao,.72*ss(.66,.78,s.p)*s.hs); // the collapsed tube is full of froth, not an empty dark hollow
  // smaller lumps ride on top of it
  float brk=ss(.60,.80,s.p)*ss(.25,.8,s.foam)*s.hs+ss(.0,.05*H,up)*.5; brk=min(brk,1.);
  brk*=mix(.2,1.,part);
  if(brk>.01&&D<140.){ // the light has to know about the lumps, or they read as flat white
    vec2 q=vec2(P.x+.7*P.y-uW0[w].x*.8,z);float l=uT*13.,e=.55,a=lumps(q,l),amp=H*brk*nr; vec2 g=vec2(lumps(q+vec2(e,0.),l)-a,lumps(q+vec2(0.,e),l)-a)*min(amp,6.)/e;
    vec3 T=normalize(s.TX),B=normalize(cross(T,s.N)); if(B.z<0.)B=-B; P+=s.N*a*amp; s.N=normalize(s.N-T*g.x*1.3-B*g.y*1.3); s.ao*=mix(1.,ss(-.045,.03,a),.55*brk*nr);}
  // the lip tears into fingers as it is thrown
  float tip=exp(-pow(abs(s.xi-edgeXi(s.p))/.094,2.))*ss(.45,.53,s.p)*ss(.72,.62,s.p)*s.hs*uW1[w].y;
  if(tip>.01){float n=(textureLod(tWW,vec2(z/3.1+uT*.05,uT*.13),2.).b-.5)*fits(1.6),m=(textureLod(tWW,vec2(z/.9,uT*.21),1.).b-.5)*fits(.7);P+=vec3(.75,-.66,0.)*(n*.24+m*.10)*H*tip*(.42+.29*uWind.z);
    P+=vec3(.69,-.85,0.)*ligament(z,uT,H)*fits(.16*H)*H*tip*.5; // the rest of the raggedness is drops (spray.js); as solid sheet it reads as saw teeth
    P+=s.N*H*tip*(.009+.024*s.strain)*sin(z*7.6+uT*5.4+s.xi*71.)*fits(.83);
    s.foam=max(s.foam,tip*(.88+1.24*m+.84*n)*mix(.30,1.,coat(w,z)));}
  float hl=ss(-.42,-.2,s.xi)*ss(.0,-.16,s.xi)*ss(.44,.5,s.p)*ss(.8,.6,s.p)*s.hs; if(hl>.01)P+=s.N*(textureLod(tWW,vec2(s.tex*.09,z/2.6),2.).b-.5)*.07*fits(1.4)*H*hl;
  if(uBD.z>.5&&D<6.){vec3 b=hullPt(P);if(b.y<.6){float e=max(abs(b.x)-uBD.x,abs(b.z)-railAt(b.x)),m=ss(.17,-.03,e);
    vec3 up=vec3(uBI[0][1],uBI[1][1],uBI[2][1]);
    float along=b.x/uBD.x;
    float target=.008+.032*pow(abs(along),2.)+.014*uPaddle.z*ss(.78,.98,along);
    P-=up*max(b.y-target,0.)*m;
    float crest=ss(-.055,.055,e)*ss(.20,.06,e)*ss(.18,.02,abs(b.y));
    P+=up*crest*(.022+.034*uBD.w)*ss(.8,.16,along);
    if(uPaddle.x>.02){
      float dx=uBD.x*.92-b.x, sideGap=abs(b.z)-railAt(clamp(b.x,-uBD.x,uBD.x));
      float vDist=sideGap-max(0.,dx)*.32;
      float vPhase=sideGap*20.+max(0.,dx)*11.-uT*9.5;
      float vEnv=ss(-.04,.06,sideGap)*exp(-abs(vDist)*2.1)*exp(-max(0.,dx)*.75)*ss(-.25,.05,dx)*ss(.25,.02,abs(b.y));
      P+=up*(.008+.006*uPaddle.z)*uPaddle.x*vEnv*sin(vPhase);
    }}}
  o0=vec4(P,float(w)+.99*sat(tr));
  o1=vec4(oct(s.N),s.foam,floor(sat(s.bend)*255.)+.99*sat(s.strain));
  o2=vec4(s.TX.xy,s.p,s.ao);
  o3=vec4(s.th,s.tex,s.xi,s.hs);
}`;
const VS = `${COMMON}${WAVE}${GRID}${SILT}
#ifdef LITE
${BATHY}
varying vec4 vM,vE;
#endif
uniform highp sampler2D tS0,tS1,tS2,tS3;
varying vec3 vP,vN,vT,vTube; varying vec3 vFold; varying vec4 vA,vB; varying vec4 vC; varying float vSilt;
void main(){
  ivec2 q=ivec2(position.xy+.5); vec4 a=texelFetch(tS0,q,0),b=texelFetch(tS1,q,0),c=texelFetch(tS2,q,0),d=texelFetch(tS3,q,0);
  float z=gZ(q.y),X=gXb(q.x,z),H; int w=int(a.w); H=uW0[w].z; vP=a.xyz;
  vSilt=silt(vP.xz);
  vN=vec3(b.x,1.-abs(b.x)-abs(b.y),b.y); if(vN.y<0.)vN.xz=(1.-abs(vN.zx))*vec2(vN.x<0.?-1.:1.,vN.z<0.?-1.:1.); vN=normalize(vN);
  vT=vec3(c.xy,0.); vFold=vec3(floor(b.w)/255.,fract(b.w)/.99,lipFoam(w,z,c.z,d.z));
  // Local transverse coordinates and distance down the tube to daylight, in wave heights.
  vTube=vec3((vP.x-uW0[w].x-wobv(w,z))/H,vP.y/H-d.w*lev(w,d.z,c.z),-zet(w,z)-lag(w,z,uT));
  vA=vec4(c.zw,b.z,d.x).xzyw; vB=vec4(d.y,z,d.zw); vC=vec4(fract(a.w)/.99,uW0[w].w,X,uW0[w].x*.8);
#ifdef LITE
  // Everything broad enough to be drawn by the grid is settled here instead of once per pixel.
  float p=vA.x,xi=vB.z;
  vM=vec4(ss(.27,.44,p)*ss(.84,.72,p)*ss(-.35,.0,xi)*ss(1.15,.75,xi), ss(-.52,-.36,xi)*ss(.0,-.10,xi)*ss(.45,.55,p)*ss(.86,.74,p)*vB.w,
    ss(.36,.51,p)*ss(.78,.67,p)*ss(-.20,-.035,xi)*ss(1.4,.61,xi)*sat(vB.w), ss(.41,.49,p)*ss(.81,.67,p)*ss(.116,.016,abs(xi+.108-.039*ss(.44,.59,p)))*vB.w);
  vE=vec4(bathy(vP.xz), ss(.60,.74,p)*vB.w*ss(-.9,-.4,xi), ss(.1,.55,p)*ss(.65,.48,p)*ss(.2,-.13,xi)*ss(-.68,-.23,xi), vB.w*ss(.22,.45,p));
#endif
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
const CONTACT = `  // contact with the board, paddling bow V-ripples, and shade of the surfer
  float shade=1.,wash=0.; if(uBD.z>.5&&D<7.){vec3 b=hullPt(vP);if(abs(b.y)<.7){float alongHull=b.x/uBD.x;
    float rail=railAt(b.x);
    float gap=max(abs(b.z)-rail,abs(b.x)-uBD.x);
    float contact=ss(.26,.04,abs(b.y)) * ss(.85,.3,alongHull);
    shade=mix(.23,1.,ss(-.04,.19,gap));
    float edge=abs(b.z)-rail-max(0.,-.24-b.x)*.26;
    float lace=ss(.14,.008,abs(edge-.03+.064*(n2.z-.5)));
    float load=sat(.7+sign(b.z)*uRailSide*1.3);
    wash=contact*ss(-1.68,-.68,alongHull)*lace*(.24+1.6*uBD.w)*load;
    N=normalize(N+contact*lace*B*sign(b.z)*.30);
    // Subtle bow V-ripples and nose meniscus when paddling or spinning in the lineup
    if(uPaddle.x>.02||uPaddle.w>.05){
      vec3 bFwd=normalize(vec3(uBI[0][0],uBI[1][0],uBI[2][0]));
      vec3 bSide=normalize(vec3(uBI[0][2],uBI[1][2],uBI[2][2]));
      float bowX=uBD.x*.90, dx=bowX-b.x;
      float sideGap=abs(b.z)-railAt(clamp(b.x,-uBD.x,uBD.x));
      float hFade=ss(.34,.04,abs(b.y));
      if(uPaddle.x>.02&&dx>-.48&&dx<3.2&&abs(b.z)<2.4){
        float vDist=sideGap-max(0.,dx)*.32;
        float vPhase=sideGap*30.+max(0.,dx)*16.-uT*10.5;
        float vEnv=ss(-.05,.04,sideGap)*exp(-abs(vDist)*1.85)*exp(-max(0.,dx)*.70)*ss(-.32,.04,dx)*hFade;
        float vSlope=(cos(vPhase)*.62+cos(vPhase*1.82-uT*3.5)*.38)*vEnv*uPaddle.x*(.28+.16*uPaddle.z);
        // Subtle push ripple right in front of the nose as it cuts/bobs through the surface
        float rBow=length(vec2(dx*1.45,b.z));
        float bowEnv=exp(-rBow*4.4)*ss(.10,-.04,dx)*hFade*uPaddle.x*(.24+.26*uPaddle.z);
        float bowSlope=cos(rBow*40.-uT*10.5)*bowEnv;
        N=normalize(N-(bSide*sign(b.z)+bFwd*.32)*vSlope-bFwd*bowSlope);
        // Delicate frothy meniscus right where the nose rails kiss the water
        float bowKiss=ss(.085,.006,abs(sideGap-.012))*ss(.28,.96,alongHull)*ss(1.06,.95,alongHull)*hFade*uPaddle.x*(.22+.32*uPaddle.z);
        wash=max(wash,bowKiss*(.55+.45*n2.z));
      }
      if(uPaddle.w>.05&&length(b.xz)<2.2){
        float sr=length(b.xz*vec2(.7,1.25));
        float sEnv=ss(.18,.38,sr)*exp(-sr*1.55)*hFade*uPaddle.w;
        float sSlope=cos(sr*28.-uT*8.5)*sEnv*.16;
        vec2 sd=normalize(b.xz+1e-4);
        N=normalize(N-(bFwd*sd.x+bSide*sd.y)*sSlope);
      }
    }
  }
    vec3 c=vec3(uBI[0][1],uBI[1][1],uBI[2][1]); vec3 S=(uBI*vec4(uSunDir,0.)).xyz; float t=clamp(dot(-b.xz,S.xz)/max(dot(S.xz,S.xz),.02),0.,4.);vec3 q=b+S*t; shade*=1.-.55*ss(.42,.10,length(q.xz*vec2(.8,1.)))*step(q.y,1.6)*step(.0,t);}
`;
// Light inside whitewater. It is a cloud of air and water, so hollows and the side away from the sun fall to blue-grey instead of clipping to white.
// On a desktop one extra read, a step toward the sun, tells whether a taller billow stands in the way. A headset goes by the height of this one.
const FOAMLIGHT = `vec3 foamLight(vec2 q,vec2 dx,vec2 dy,float h,float nl,vec3 N0,vec3 T,vec3 B){
  vec2 to=vec2(dot(T,uSunDir),dot(B,uSunDir)); to/=length(to)+.25;
#ifdef LITE
  float sh=ss(.28,.66,h),
#else
  float up=textureGrad(tWW,q*.21+to*.035,dx*.45,dy*.45).b, sh=ss(-.10,.22,h-up+.06),
#endif
   side=ss(-.45,.75,dot(N0,uSunDir)*.6+nl*.4), patchy=.5+.28*sin(q.x*.31+2.*sin(q.y*.17))+.22*sin(q.y*.43+q.x*.12);
  float lit=mix(.30,1.,side)*mix(.50,1.,sh)*mix(.86,1.,patchy);
  return mix(vec3(.54,.76,.88),vec3(1.),lit)*mix(.52,.96,lit);
}
`;
// The face is textured by distance along the fold, measured from the calm water in front. A barrel adds about four wave heights to that, which has nowhere
// to go behind the crest: squeezed in there it stretches, then runs backwards. So the back is textured by the water's own label, and the two trade places in ragged patches just behind the crest.
const BACKUV = `if(xi<-.55){float n=.5+.27*sin(vP.z*1.9+1.7*sin(vP.z*.7+vC.z*.5))+.23*sin(vP.z*4.3+vC.z*2.1); uv.x=ss(-.55,-1.35,xi)>clamp(n,.03,.97)?vC.z:uv.x;}`;
const FS = `
#define SHADOWED 60.
${COMMON}${SKY}${BATHY}${HULL}${BOIL}
uniform highp sampler2DArray tRipple;
// Interpolate in time separately, so mip levels filter in space only.
vec4 swell(vec2 q,float t){
  float i=mod(t*20.,40.);
  return mix(texture(tRipple,vec3(q,floor(i))),texture(tRipple,vec3(q,mod(floor(i)+1.,40.))),fract(i))-.5;
}
uniform vec4 uWind;uniform float uPeak,uRailSide;uniform vec3 uLand;uniform sampler2D tMountain;
uniform sampler2D tFo,tDi; uniform vec4 uFo; uniform float uT,uUnder,uMurk; uniform vec3 uTint; uniform sampler2D tN,tWW,tLace,tReef,tCau;
varying vec3 vP,vN,vT,vTube; varying vec3 vFold; varying vec4 vA,vB; varying vec4 vC; varying float vSilt; uniform vec4 uSilt;
vec4 boil(vec2 q,float l,vec2 dx,vec2 dy){l=mod(l,32.);float a=floor(l);return mix(textureGrad(tBoil,vec3(q,a),dx,dy),textureGrad(tBoil,vec3(q,mod(a+1.,32.)),dx,dy),l-a);}
${ABYSS}${FOAMLIGHT}void main(){
  vec3 V=cameraPosition-vP; float D=length(V); V/=D; vec3 N0=normalize(vN),T=normalize(vT); vec3 B=cross(T,N0);
  float p=vA.x,ao=vA.z,xi=vB.z; vec2 uv=vB.xy,uF=dFdx(vB.xy),uG=dFdy(vB.xy),uH=dFdx(vC.zz),uI=dFdy(vC.zz); ${BACKUV} if(uv.x==vC.z){uF.x=uH.x;uG.x=uI.x;} vec3 amb=mix(uHor,uZen,.55);
  float wall=ss(.27,.44,p)*ss(.84,.72,p)*ss(-.35,.0,xi)*ss(1.15,.75,xi);
  float curt=ss(-.52,-.36,xi)*ss(.0,-.10,xi)*ss(.45,.55,p)*ss(.86,.74,p)*vB.w; // outside of the falling lip
  // The metric here is arclength around the *folded* surface. Projecting
  // onto the horizontal plane would iron the detail off the vertical face.
  vec2 air=normalize(uWind.xy);
  mat2 along=mat2(air,vec2(-air.y,air.x));
  vec2 st=uv*along;
  float gust=.68+.64*texture2D(tN,(vP.xz-uT*uWind.xy*.47)/62.).z;
  float rough=uWind.z*gust;
  // 0 on a glassy day, 1 once there is a real breeze. Glass keeps only the long, slow undulations.
  float live=ss(.04,.60,uWind.z);
  float pitch=max(wall,curt);
  float tube=ss(.36,.51,p)*ss(.78,.67,p)*ss(-.20,-.035,xi)*ss(1.4,.61,xi)*sat(vB.w);
  vec3 n1=texture2D(tN,st/12.-uT*vec2(.155,.024)).xyz;
  vec3 n2=texture2D(tN,st.yx*vec2(.30,-.28)+uT*vec2(-.052,.31)).xyz;
  vec2 ribUV=uv+vec2(n1.z*.22,.045*n2.z+.065*sin(uv.x*2.6+uT*1.6+uv.y));
  vec2 rib=texture2D(tN,ribUV*vec2(.041,.22)+vec2(uT*.033,0.)).xy-.5;
  // Two crossing seas. Local shear stretches the waves, then generation
  // two sees orbital displacement from the first, breaking up the glints.
  vec2 flow=(uv+(.13*n1.xy+.19*rib)*(pitch+.25))*along;
  vec4 longR=swell(flow*vec2(.25,.365),uT);
  mat2 crossSea=mat2(.60,.80,-.80,.60);
  vec2 sub=(flow+.094*longR.xy+.04*(n2.xy-.5))*crossSea;
  vec4 shortR=vec4(0.);
  if(live>.01)shortR=swell(sub*1.43+vec2(.3,.17),uT*2.14+.47);
  float energy=((.16+.38*rough)+pitch*(.70+.20*rough)*(.61+.78*n1.z))*mix(.045,1.,live);
  float focus=(longR.z+.54*shortR.z)*mix(.10,1.,live);
  vec2 sl=along*((n1.xy-.5)*.52+(n2.yx-.5)*vec2(-.31,.31));
  sl*=mix(.41+rough,.43+.43*rough,pitch)*mix(.07,1.,live);
  sl+=along*(longR.xy*vec2(.83,1.12)+.56*crossSea*shortR.xy)*energy;
  sl+=vec2(rib.x*.24,rib.y*.48)*pitch*mix(.16,1.,live);
  // Ripples too small to resolve become roughness instead of speckle.
  float far=ss(6.,120.,D),sigma=(.03+.10*rough*live)*far+.02*live; sl*=(1.-.72*far)/(1.+D*.0045);
  vec3 N=normalize(N0-T*sl.x-B*sl.y);
  if(gl_FrontFacing){float over=.55*min(max(dot(N0,V),0.),.22)+.012-dot(N,V);N=normalize(N+V*.5*(over+sqrt(over*over+.012)));} // a facet that faces away is hidden by its neighbours
  float dB=bathy(vP.xz),d0=max(dB+vP.y,.15);
${CONTACT}  // ---- foam coverage: how much of the surface is aerated here ----
  // foam lives in the fluid solver (foam.js). The lace is drawn through two overlapping generations of drift, so it stretches and curls with the flow
  vec2 fq=(vec2(vC.z,uv.y)-uFo.xy)*uFo.z,fm=min(fq,1.-fq); float fe=ss(0.,.05,min(fm.x,fm.y)); vec4 F=texture2D(tFo,fq)*fe,di=texture2D(tDi,fq)*fe;
  float g1=1.-abs(uFo.w*2.-1.),g2=1.-g1,gk=1./sqrt(g1*g1+g2*g2); vec2 ua=uv-di.xy,ub=uv-di.zw+vec2(5.3,2.1); float D1=.5-.5*gk;
  vec3 la=(textureGrad(tLace,ua/10.5,uF/10.5,uG/10.5).rgb*g1+textureGrad(tLace,ub/10.5,uF/10.5,uG/10.5).rgb*g2)*gk+D1,
    lb=(textureGrad(tLace,ua.yx/3.3+.37,uF.yx/3.3,uG.yx/3.3).rgb*g1+textureGrad(tLace,ub.yx/3.3+.37,uF.yx/3.3,uG.yx/3.3).rgb*g2)*gk+D1;
  float stk=texture2D(tLace,uv*vec2(.040,.30)).r;
  float cov=vA.y*vB.w;
  // Compressed ripples and folding edges trap air. Keep a translucent
  // scattering fringe on the falling sheet before it turns opaque.
  float rim=ss(.41,.49,p)*ss(.81,.67,p)*ss(.116,.016,abs(xi+.108-.039*ss(.44,.59,p)))*vB.w;
  float aerate=vFold.x*(.37+.63*vFold.y)*sat(vB.w);
  vec3 plume=texture2D(tLace,(uv+.17*longR.xy)*vec2(.71,1.64)).rgb;
  float sprayLine=ss(.14,.77,aerate+.35*rim)*ss(.36,.77,plume.g+.57*focus);
  float lace=ss(.4,.77,la.g*.42+lb.r*.58+focus*.55);
  cov=max(cov*(1.-.31*rim),(rim*(.51+.50*lace)+sprayLine*.39*mix(.45,1.,live))*mix(.45,1.,vFold.z));
  cov=max(cov,ss(.20,.55,focus+.21*(lb.g-.5))*pitch*.56*live);
  float froth=ss(.1,.55,p)*ss(.65,.48,p)*ss(.2,-.13,xi)*ss(-.68,-.23,xi);
  cov=max(cov,froth*(.22+.30*rough)*ss(.27,.74,stk)*mix(.3,1.,live));
  float streak=ss(.49,.95,stk*.72+lb.g*.28);
  float drawn=mix(.12,1.,live); cov=max(cov,streak*wall*ss(.5,.66,p)*.54*drawn); cov=max(cov,mix(vC.x*(.70+.35*(n1.z-.5)),F.r*.98,fe)*mix(.35,1.,vFold.z)); cov=max(cov,wall*ss(.55,1.,stk*.7+la.b*.12+lb.g*.25)*.36*ss(.3,.5,p)*drawn); cov=max(cov,curt*(.26+.56*stk+.30*lace)*vFold.z); cov=max(cov,wash*(.45+.4*lb.g));
  if(dB<14.&&live>.02)cov=max(cov,live*.30*ss(.42,.85,textureLod(tLace,uv/67.,2.).r)*ss(14.,5.,dB)*(1.-ss(.2,.36,p)));
  float churn=max(F.b,ss(.62,.80,p)*vB.w*ss(.4,.9,vA.y)),milk=sat(max(F.g,vA.y*vB.w));
  float body=ss(.60,.97,cov),web=la.r*.60+lb.g*.40,foam=0.,ca=1.; vec3 fc=vec3(0.),Hh=normalize(V+uSunDir);
  if(cov>.02){
    // churning water boils in the wave's own frame; what it leaves behind lies on the water
    float mv=step(.5,ss(.60,.74,p)*vB.w*ss(-.9,-.4,xi)+(la.g-.5)*.5);
    vec3 w3p=vec3(vP.x-vC.w,vP.y,vP.z),an=abs(N0)*vec3(1.,1.15,1.)+(la-.5)*.35,px=dFdx(vP),py=dFdy(vP);
    vec2 q=mix(g1>.5?ua:ub,an.y>max(an.x,an.z)?w3p.xz:an.x>an.z?w3p.yz:w3p.xy+17.,mv),dx=mv<.5?uF:an.y>max(an.x,an.z)?px.xz:an.x>an.z?px.yz:px.xy,dy=mv<.5?uG:an.y>max(an.x,an.z)?py.xz:an.x>an.z?py.yz:py.xy; float lt=uT*mix(3.,15.,sat(churn))+7.*sin(q.x*.13+1.3*sin(q.y*.071))+6.*sin(q.y*.097);
    vec4 w1=boil(q/7.5,lt,dx/3.,dy/3.),w3=textureGrad(tWW,q*1.13,dx*1.13,dy*1.13);
    vec4 w2=boil(q.yx/2.6,lt*1.4+9.,dx.yx/1.1,dy.yx/1.1);
    float h=w1.b*.40+w2.b*.34+w3.b*.26; float fld=mix(web,h*.90+.12*la.b,body*.75); foam=1.-exp(-max(fld-(1.-cov*1.16),0.)*mix(4.5,8.,body)); foam=max(foam,body*ss(.9,1.,cov)*.97); foam=max(foam,ss(1.0,1.07,vA.y)*.93); foam*=1.-.62*wall*(1.-ss(.35,.7,vA.y))*(1.-ss(.2,.5,wash))*(1.-ss(.25,.6,F.r));
    vec2 g=(w1.xy*2.-1.)*mix(.40,.95,body)*mix(.6,1.,ss(.8,4.,D))+(w2.yx*2.-1.)*mix(.45,.75,body)+(w3.xy*2.-1.)*.55*ss(60.,8.,D);
    vec3 Nf=normalize(N0*mix(1.7,1.0,body)+T*g.x+B*g.y); ca=mix(1.,ss(.08,.66,w1.b),.80*body)*mix(1.,ss(.10,.70,w2.b),.35+.45*body)*mix(1.,w3.a,.45);
    float nl=dot(Nf,uSunDir),dif=sat(nl*.68+.32)*mix(.35,1.,ao)*mix(.45,1.,ca)*mix(1.,shade,.7),thin=1.-body;
    fc=vec3(.95,.97,.98)*(uSunCol*(.46*dif+.16*pow(sat(dot(-V,uSunDir)*.6+.4),4.)*(.35+.65*thin))+amb*mix(.42,1.,ao)*(.45+.55*ca)*(.62+.38*Nf.y)*mix(1.,shade,.5));
    // Broad billows raked along the direction the water was thrown, thinner and bluer between them.
    float crash=mv*ss(.56,.68,p); if(crash>.01){vec2 rk=vec2(w3p.x*.75-w3p.y*.65,w3p.z+.35*w3p.y); float bl=textureGrad(tWW,rk/13.,px.xz/13.,py.xz/13.).b*.6+textureGrad(tWW,rk.yx*vec2(.055,.16)+uT*.03,px.zx*.1,py.zx*.1).b*.4;
      float thick=ss(.30,.62,bl+.10*(w1.b-.5)); fc*=mix(1.,mix(.44,.96,thick),crash); fc=mix(fc,fc*vec3(.80,.94,1.),crash*(1.-thick)); foam*=1.-.30*crash*(1.-thick);}
    fc*=mix(vec3(.42,.74,.82),vec3(1.),ss(.02,.50,ca+.25*(1.-body)*foam)); fc*=mix(vec3(.60,.93,.93),vec3(1.),ss(.25,.85,ao)); fc*=1.+.30*(la.b-.45)*ss(9.,1.,D); fc*=foamLight(q,dx,dy,w3.b,nl,N0,T,B); fc+=uSunCol*pow(sat(dot(Nf,Hh)),48.)*.30*dif;
  }
  vec3 col;
  if(gl_FrontFacing){
    float nv=sat(dot(N,V)),sunUp=uSunDir.y;
    // ---- light that goes into the water ----
    vec3 Rr=refract(-V,normalize(mix(N0,N,mix(.76,.38,ss(4.,30.,D)))),.7519); float ty=max(-Rr.y,.0),t=min(d0/max(ty,.02),45.); float deep=ss(4.,18.,dB);
    vec3 ext=vec3(.51,.155,.106)/uTint+vSilt*vec3(1.1,1.2,1.5); vec3 light=uSunCol*(.25+.75*sunUp)*.62+amb*.8;
    vec3 wb=mix(vec3(.006,.097,.115),vec3(.003,.024,.058),deep)*uTint; wb=mix(wb,vec3(.002,.063,.085)*uTint,ss(.15,.5,vB.w*ss(.1,.4,p))*(1.-deep)*.8);
    wb=mix(wb,uSilt.rgb,vSilt); wb=mix(wb,mix(vec3(.055,.265,.275)*uTint,uSilt.rgb*1.9+.03,vSilt),max(sat(cov*1.1)*(1.-.6*wall)*.62,milk*.80)); // milky, bubble-filled water around foam
    vec3 refr=wb*light*(1.-exp(-t*vec3(.30,.24,.22)))*mix(.45,1.,ao);
    float rf=ss(48.,4.,D)*.72*(1.-wall*.69)*(1.-.8*ss(.12,.55,vB.w*max(0.,vP.y)*.22)*ss(.1,.3,p))*(1.-.75*ss(.1,.7,cov))*(1.-.85*ss(.08,.7,F.g))*(1.-vSilt)*(1.-vSilt); if(dB<13.&&rf>.01&&ty>.03){
      float lod=.2+log2(max(1.,.15*(D+t)/max(nv,.10))); vec2 h=vP.xz+Rr.xz*t; float hh=textureLod(tReef,h/13.,lod+2.5).a*1.2; t=max(t-hh*.8/max(ty,.02),.05); h=vP.xz+Rr.xz*t;
      vec4 r=textureLod(tReef,h/13.,lod); r.rgb*=.66; float big=textureLod(tReef,h/171.,3.).a; vec3 rc=mix(r.rgb,vec3(.50,.44,.32)*(.8+.4*textureLod(tN,h/2.,lod).z),ss(150.,260.,h.x)*.75); rc*=.80+.5*big;
      vec2 cu=h/4.6; float cz=min(textureLod(tCau,cu+uT*vec2(.028,.018),max(lod-1.,0.)).r,textureLod(tCau,cu*.83-uT*vec2(.022,-.026),max(lod-1.,0.)).g); cz=cz*cz*5.;
      float dd=max(d0-hh,.0); vec3 li=uSunCol*(.46+.90*cz*exp(-dd*.12))*sunUp*mix(.3,1.,ao)*shade+amb*.7;
      refr=mix(refr,refr*.9+rc*li*exp(-ext*(t*1.3+dd*1.3+.6)),rf);
    }
    if(cov>.04&&cov<.9&&D<60.){float s=texture2D(tLace,((g1>.5?ua:ub)+uSunDir.xz*.22)/10.5).r*.6+lb.g*.4;refr*=1.-.50*ss(0.,.16,s-(1.-cov*1.16))*(1.-foam);} // foam throws its shadow into the water
    refr*=mix(shade,1.,.25);
    // sun glowing through the thin lip and crest
    float ph=.26+1.5*pow(sat(dot(-V,uSunDir)*.6+.4),3.); vec3 sss=mix(uSunCol,vec3(dot(uSunCol,vec3(.333))),.7)*mix(vec3(.072,.56,.49)*uTint,uSilt.rgb*2.6,vSilt*.75)*exp(-vA.w*vec3(1.15,.34,.30))*ph*vB.w*ss(.22,.45,p);
    float fingers=texture2D(tLace,ribUV*vec2(.13,.85)+uT*vec2(.058,.006)).r;

    float striae=max(.15,mix(.62,.24+.41*stk+.64*rib.y+.44*fingers+.32*(n1.x-.5),mix(.22,1.,live))+1.27*focus+.75*longR.w*live);
    // Shadow of the roof. Attenuate long paths, brighten compressed lenses.
    float film=exp(-max(.0,vA.w)*.46);
    float lens=sat(1.65*(.36+focus)+.46*shortR.w*live);
    refr*=1.-.48*tube;
    sss*=vec3(.72,.85,.93)*(.81+.52*lens);
    refr+=sss*.31*striae;
    vec3 trans=exp(-vec3(2.85,.54,.23)*max(.05,vA.w*(.96-.94*focus)));
    float incidence=sat(dot(-V,uSunDir)*.50+.50);
    refr+=tube*trans*(amb*.56+uSunCol*(.056+.28*pow(incidence,6.)))*(.076+.95*lens*lens);
    // Green scatter in the shaded core survives when the direct light is lost.
    refr+=amb*vec3(.008,.147,.135)*wall*exp(-.24*vA.w)*striae;
    refr*=mix(vec3(.62,.79,.94),vec3(1.),ss(.04,.56,ao));
    refr+=uSunCol*vec3(.02,.16,.15)*uTint*vB.w*ss(.25,.5,p)*ss(.2,-.25,xi-.25)*exp(-vA.w*.18)*.35;
    // ---- reflection ----
    vec3 R=reflect(-V,normalize(mix(N0,N,.86+.14*pitch)));vec3 bounce=R; float open=ss(.35,.95,R.z*vC.y),vis=mix(max(ao,open*.8),1.,ss(.5,.95,ao)); float up=ss(-.40,.12,R.y); R.y=abs(R.y); R=normalize(R);
    vec3 sky=skyLod(R,clamp(1.9+rough*1.3+D*.022,2.,6.));
    // The land occupies a large part of the reflection cone in Tahiti.
    if(R.x>-.20&&R.y<uPeak){
      vec2 landUV=vec2(.5+atan(R.z,R.x)/3.66519,R.y/(max(.2,length(R.xz))*uPeak));
      vec4 m=textureLod(tMountain,clamp(landUV,.001,.999),3.4+rough);
      sky=mix(sky,m.rgb*uLand*1.5+uHor*.09,m.a*ss(-.20,.01,R.x)*ss(1.,.97,landUV.y));
    }
    sky+=uSunCol*.075*pow(sat(dot(R,uSunDir)),56.);
     vec3 wat=wb*light*1.3+sss*.5; vec3 refl=mix(wat,sky,up*vis);
    // Intersect the reflected ray with an elliptical opening along the
    // peel axis. A wall ray can see the bright sky reflected in the floor
    // even when looking directly into shade. Keep the signed elevation.
    float axis=bounce.z*vC.y;
    vec2 qExit=vTube.xy+max(.32,vTube.z+.28)*bounce.xy/max(.15,axis);
    vec2 ellipse=(qExit-vec2(.54,.41))*vec2(1.42,2.12);
    float aperture=ss(1.19,.56,length(ellipse))*ss(.24,.84,axis);
    float caustic=ss(.03,.86,1.7*focus+longR.w*live+.25);
    vec3 daylight=sky*1.19+uSunCol*(.10+.62*pow(sat(dot(bounce,uSunDir)),18.));
    vec3 otherSide=(amb+.35*uSunCol)*vec3(.017,.31,.31)*(.34+caustic);
    refl=mix(refl,mix(otherSide,daylight,aperture),tube*.93);
    float F=.0204+.9796*pow(1.-nv,5.*exp(-2.69*sigma))/(1.+22.7*pow(sigma,1.5));
    F+=.115*wall*open*pow(1.-nv,1.6); F*=mix(1.,.72,ss(20.,220.,D))*mix(.5,1.,shade);
    col=mix(refr,refl,F);
    // Grazing light returned by the other surface of the lip, including
    // warm light near the critical angle between water and the air pocket.
    float grazing=pow(1.-nv,2.);
    float spark=ss(.66,.99,lens)*ss(.36,.89,la.g+.44*focus);
    vec3 white=amb*.73+uSunCol*.68;
    col+=tube*(.06+.94*grazing)*(aperture*daylight*(.071+.33*caustic)+
             film*white*(.09+2.2*spark)*(.3+.7*incidence));
    vec3 roof=white*vec3(.94,1.,1.04)*pow(sat(.37+focus*1.5+longR.w*live+rib.y*mix(.4,1.,live)),5.);
    col+=roof*tube*film*(.99+.49*incidence);
    col.g+=.16*col.b*tube*(1.-lens);
    col.b*=1.-.078*tube;
    // Mist and entrained bubbles scatter light out of the mouth.
    col+=tube*vec3(.013,.05,.052)*amb*(.45+lens);
    col+=tube*pow(sat(-V.z*vC.y),9.)*ss(.4,7.,D)*(.16*amb+.09*uSunCol);
    float a=clamp(.018+rough*.021+D*.00085,.022,.26);{vec3 nx=dFdx(N),ny=dFdy(N);a=min(sqrt(a*a+min(.35*(dot(nx,nx)+dot(ny,ny)),.05)),.3);} float a2=a*a,nh=sat(dot(N,Hh)),q=nh*nh*(a2-1.)+1.; col+=uSunCol*min(a2/(PI*q*q)*(.02+.98*pow(1.-sat(dot(V,Hh)),5.))*.35,9.)*ss(.25,.8,ao)*step(0.,dot(N0,uSunDir)+.25)*shade;
    col=mix(col,max(fc+sss*.42*(1.-body*.6),col*.47),foam);
    col=mix(col,white*(.29+.36*lace),sat(.40*rim*lace+.70*sprayLine)*mix(.4,1.,vFold.z));
    float haze=ss(2.,30.,D)*wall*ss(.45,.67,p);
    col=mix(col,amb*vec3(.20,.48,.51),.17*haze);
  } else {
    // looking up from below: the bright circle overhead, mirror-like water around it
    vec3 n=-normalize(mix(N0,N,.45)); vec3 Rf=refract(-V,n,1.333); vec3 teal=mix(vec3(.02,.20,.24)*uTint,uSilt.rgb*1.6,uSilt.w)*(uSunCol*.3+amb); float k=ss(.0,.30,dot(Rf,N0))*step(.001,dot(Rf,Rf)); vec3 s=dot(Rf,Rf)>.001?skyLod(normalize(vec3(Rf.x,abs(Rf.y)+.05,Rf.z)),2.5)*.9+uSunCol*4.*pow(sat(dot(normalize(Rf+1e-5),uSunDir)),220.):teal;
    float Fr=1.-k*(1.-pow(1.-sat(abs(dot(V,n))),4.)); col=mix(s,teal,Fr); col*=.55+.9*n1.z; col=mix(col,uUnder>.5?teal*(.42+.75*ca*ca+.25*n1.x):max(fc,vec3(.86,.90,.92)*(uSunCol*.20+amb*.62)*mix(.72+.28*ca,.45+.55*la.g,ss(.62,.72,p))),max(foam,ss(.64,.74,p)*sat(vB.w*2.))*.92);
  }
  if(uUnder>.5)col=submerge(col,D,-V);
  else {float fo=1.-exp(-D/3800.); col=mix(col,uHor*.93,fo*fo*.96+fo*.04);}
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// The same water for a standalone headset, at well under half the cost. Reflections come from one prefiltered cube of sky and land (sun.js),
// broad terms arrive from the grid, and small ripples and foam use one or two reads where the full shader blends several.
const FS_LITE = `${COMMON}${HULL}
uniform highp sampler2DArray tRipple,tBoil; uniform samplerCube tEnv; uniform vec4 uWind,uFo; uniform float uRailSide,uT,uUnder,uMurk;
uniform vec3 uTint,uSunDir,uSunCol,uHor,uZen; uniform sampler2D tFo,tDi,tN,tWW,tLace,tReef,tCau;
varying vec3 vP,vN,vT,vTube; varying vec3 vFold; varying vec4 vA,vB,vC,vM,vE; varying float vSilt; uniform vec4 uSilt;
${ABYSS}${FOAMLIGHT}void main(){
  vec3 V=cameraPosition-vP; float D=length(V); V/=D; vec3 N0=normalize(vN),T=normalize(vT),B=cross(T,N0),amb=mix(uHor,uZen,.55);
  float p=vA.x,ao=vA.z,xi=vB.z,wall=vM.x,curt=vM.y,tube=vM.z,rim=vM.w,pitch=max(wall,curt),dB=vE.x; vec2 uv=vB.xy,uF=dFdx(vB.xy),uG=dFdy(vB.xy),uH=dFdx(vC.zz),uI=dFdy(vC.zz); ${BACKUV} if(uv.x==vC.z){uF.x=uH.x;uG.x=uI.x;}
  vec2 air=normalize(uWind.xy); mat2 along=mat2(air,vec2(-air.y,air.x)); vec2 st=uv*along; float rough=uWind.z,live=ss(.04,.60,uWind.z);
  vec3 n1=texture2D(tN,st/12.-uT*vec2(.155,.024)).xyz,n2=n1.yzx;
  vec2 rib=texture2D(tN,(uv+vec2(n1.z*.22,.065*sin(uv.x*2.6+uT*1.6+uv.y)))*vec2(.041,.22)+vec2(uT*.033,0.)).xy-.5;
  vec2 flow=(uv+(.13*n1.xy+.19*rib)*(pitch+.25))*along; float tk=mod(uT*20.,40.),fk=floor(tk);
  vec4 longR=mix(texture(tRipple,vec3(flow*vec2(.25,.365),fk)),texture(tRipple,vec3(flow*vec2(.25,.365),mod(fk+1.,40.))),tk-fk)-.5;
  float breeze=mix(.045,1.,live),energy=((.16+.38*rough)+pitch*(.70+.20*rough)*(.61+.78*n1.z))*breeze,focus=longR.z*1.25*mix(.10,1.,live);
  vec2 sl=along*(n1.xy-.5)*.62*mix(.41+rough,.43+.43*rough,pitch)*mix(.07,1.,live)+along*(longR.xy*vec2(.95,1.25))*energy+vec2(rib.x*.24,rib.y*.48)*pitch*mix(.16,1.,live);
  float far=ss(6.,90.,D),sigma=(.03+.10*rough*live)*far+.02*live; sl*=(1.-.78*far)/(1.+D*.0045);
  vec3 N=normalize(N0-T*sl.x-B*sl.y);
  if(gl_FrontFacing){float over=.55*min(max(dot(N0,V),0.),.22)+.012-dot(N,V);N=normalize(N+V*.5*(over+sqrt(over*over+.012)));}
${CONTACT}
  // ---- foam
  vec2 fq=(vec2(vC.z,uv.y)-uFo.xy)*uFo.z,fm=min(fq,1.-fq); float fe=ss(0.,.05,min(fm.x,fm.y)); vec4 F=texture2D(tFo,fq)*fe,di=texture2D(tDi,fq)*fe;
  float g1=1.-abs(uFo.w*2.-1.),g2=1.-g1,gk=1./sqrt(g1*g1+g2*g2); vec2 ua=uv-di.xy,ub=uv-di.zw+vec2(5.3,2.1);
  // explicit footprints only where the patches meet: they cost more
  vec3 la=(xi<-.5&&xi>-1.4?textureGrad(tLace,ua/8.,uF/8.,uG/8.).rgb*g1+textureGrad(tLace,ub/8.,uF/8.,uG/8.).rgb*g2:texture2D(tLace,ua/8.).rgb*g1+texture2D(tLace,ub/8.).rgb*g2)*gk+.5-.5*gk; float stk=texture2D(tLace,uv*vec2(.040,.30)).r;
  float drawn=mix(.12,1.,live),lace=ss(.4,.77,la.g*.5+la.r*.5+focus*.55),cov=vA.y*vB.w;
  float torn=ss(.14,.77,vFold.x*(.37+.63*vFold.y)*sat(vB.w)+.35*rim)*ss(.36,.77,stk+.57*focus);
  cov=max(cov*(1.-.31*rim),(rim*(.51+.50*lace)+torn*.39*mix(.45,1.,live))*mix(.45,1.,vFold.z));
  cov=max(cov,max(ss(.20,.55,focus+.21*(la.b-.5))*pitch*.56*live,vE.z*(.22+.30*rough)*ss(.27,.74,stk)*mix(.3,1.,live)));
  cov=max(cov,max(mix(vC.x*(.70+.35*(n1.z-.5)),F.r*.98,fe)*mix(.35,1.,vFold.z),wall*ss(.55,1.,stk*.7+la.b*.36)*.36*drawn));
  cov=max(cov,max(curt*(.26+.56*stk+.30*lace)*vFold.z,wash*(.45+.4*la.g)));
  float body=ss(.60,.97,cov),foam=0.; vec3 fc=vec3(0.),Hh=normalize(V+uSunDir);
  if(cov>.03){
    float churn=sat(max(F.b,vE.y)),mv=step(.5,vE.y+(la.g-.5)*.5); vec3 w3p=vec3(vP.x-vC.w,vP.y,vP.z),an=abs(N0),px=dFdx(vP),py=dFdy(vP);
    vec2 q=uv-(g1>.5?di.xy:di.zw),dx=uF,dy=uG;
    if(mv>.5){bool top=an.y>max(an.x,an.z),side=an.x>an.z;q=top?w3p.xz:side?w3p.yz:w3p.xy+17.;dx=top?px.xz:side?px.yz:px.xy;dy=top?py.xz:side?py.yz:py.xy;}
    float l=mod(uT*mix(3.,15.,churn)+7.*sin(q.x*.13+1.3*sin(q.y*.071))+6.*sin(q.y*.097),32.),a=floor(l); vec4 w1=mix(textureGrad(tBoil,vec3(q/6.,a),dx/2.4,dy/2.4),textureGrad(tBoil,vec3(q/6.,mod(a+1.,32.)),dx/2.4,dy/2.4),l-a),w3=textureGrad(tWW,q*.62,dx*.62,dy*.62);
    float fld=mix(la.r*.6+la.g*.4,w1.b*.62+w3.b*.38,body*.75); foam=max(1.-exp(-max(fld-(1.-cov*1.16),0.)*mix(4.5,8.,body)),max(body*ss(.9,1.,cov)*.97,ss(1.0,1.07,vA.y)*.93));
    foam*=1.-.62*wall*(1.-ss(.35,.7,vA.y))*(1.-ss(.2,.5,wash))*(1.-ss(.25,.6,F.r));
    vec2 g=(w1.xy*2.-1.)*mix(.55,1.2,body)+(w3.xy*2.-1.)*.55*(1.-far); vec3 Nf=normalize(N0*mix(1.7,1.,body)+T*g.x+B*g.y);
    float ca=mix(1.,ss(.08,.68,w1.b)*mix(1.,w3.a,.45),.45+.40*body),dif=sat(dot(Nf,uSunDir)*.68+.32)*mix(.35,1.,ao)*mix(.45,1.,ca)*mix(1.,shade,.7),back=sat(dot(-V,uSunDir)*.6+.4);
    fc=vec3(.84,.855,.86)*(uSunCol*(.46*dif+.16*back*back*back*back*(1.-.65*body))+amb*mix(.42,1.,ao)*(.45+.55*ca)*(.62+.38*Nf.y)*mix(1.,shade,.5));
    // broad billows raked along the throw of the lip, thinner and bluer between them
    float crash=mv*ss(.56,.68,p); if(crash>.01){vec2 rk=vec2(w3p.x*.75-w3p.y*.65,w3p.z+.35*w3p.y); float thick=ss(.30,.62,textureGrad(tWW,rk/13.,px.xz/13.,py.xz/13.).b+.10*(w1.b-.5)); fc*=mix(vec3(1.),mix(vec3(.36,.42,.45),vec3(.96),thick),crash); foam*=1.-.30*crash*(1.-thick);}
    fc*=mix(vec3(.42,.74,.82),vec3(1.),ss(.02,.50,ca+.25*(1.-body)*foam))*mix(vec3(.60,.93,.93),vec3(1.),ss(.25,.85,ao))*foamLight(q,dx,dy,w3.b,dot(Nf,uSunDir),N0,T,B);
  }
  vec3 col;
  if(gl_FrontFacing){
    float nv=sat(dot(N,V)),d0=max(dB+vP.y,.15),deep=ss(4.,18.,dB); vec3 light=uSunCol*(.25+.75*uSunDir.y)*.62+amb*.8;
    // ---- light coming up out of the water
    vec3 Rr=refract(-V,normalize(mix(N0,N,mix(.76,.38,far))),.7519); float ty=max(-Rr.y,0.),t=min(d0/max(ty,.02),45.);
    vec3 wb=mix(vec3(.006,.097,.115),vec3(.003,.024,.058),deep); wb=mix(wb,vec3(.002,.063,.085),ss(.15,.5,vB.w*ss(.1,.4,p))*(1.-deep)*.8)*uTint;
    wb=mix(wb,uSilt.rgb,vSilt); wb=mix(wb,mix(vec3(.055,.265,.275)*uTint,uSilt.rgb*1.9+.03,vSilt),max(sat(cov*1.1)*(1.-.6*wall)*.62,sat(max(F.g,vA.y*vB.w))*.80));
    vec3 refr=wb*light*(1.-exp(-t*.25))*mix(.45,1.,ao);
    float rf=ss(34.,4.,D)*.72*(1.-wall*.69)*(1.-.8*ss(.12,.55,vB.w*max(0.,vP.y)*.22)*ss(.1,.3,p))*(1.-.75*ss(.1,.7,cov))*(1.-.85*ss(.08,.7,F.g))*(1.-vSilt)*(1.-vSilt);
    if(dB<13.&&rf>.02&&ty>.03){ // the reef
      float lod=.2+log2(max(1.,.15*(D+t)/max(nv,.10))); vec2 h=vP.xz+Rr.xz*t; vec4 r=textureLod(tReef,h/13.,lod); r.rgb=mix(r.rgb*.66,vec3(.40,.35,.26),ss(150.,260.,h.x)*.75);
      float cz=textureLod(tCau,h/4.6+uT*vec2(.028,.018),lod).r; cz*=cz*3.2; vec3 li=uSunCol*(.46+.90*cz)*uSunDir.y*mix(.3,1.,ao)*shade+amb*.7;
      refr=mix(refr,refr*.9+r.rgb*li*exp(-(vec3(.51,.155,.106)/uTint+vSilt*vec3(1.1,1.2,1.5))*(t*1.3+d0*1.3+.6)),rf);
    }
    refr*=mix(shade,1.,.25);
    // sun glowing through the thin lip and crest
    float fwd=sat(dot(-V,uSunDir)*.6+.4),lens=sat(1.65*(.36+focus)+.3*longR.w*live); vec3 sss=mix(uSunCol,vec3(dot(uSunCol,vec3(.333))),.7)*mix(vec3(.052,.476,.456)*uTint,uSilt.rgb*2.4,vSilt*.75)*exp(-vA.w*vec3(1.15,.34,.30))*(.26+1.5*fwd*fwd*fwd)*vE.w*(.81+.52*lens);
    float striae=max(.15,mix(.62,.24+.85*stk+.64*rib.y+.32*(n1.x-.5),mix(.22,1.,live))+1.27*focus+.75*longR.w*live);
    refr*=1.-.48*tube; refr+=sss*.31*striae+amb*vec3(.008,.147,.135)*wall*exp(-.24*vA.w)*striae;
    float inc=sat(dot(-V,uSunDir)*.50+.50); if(tube>.01)refr+=tube*exp(-vec3(2.85,.54,.23)*max(.05,vA.w*(.96-.94*focus)))*(amb*.56+uSunCol*(.056+.28*pow(inc,6.)))*(.076+.95*lens*lens);
    refr*=mix(vec3(.62,.79,.94),vec3(1.),ss(.04,.56,ao));
    // ---- reflection
    vec3 R=reflect(-V,normalize(mix(N0,N,.86+.14*pitch))); float open=ss(.35,.95,R.z*vC.y),vis=mix(max(ao,open*.8),1.,ss(.5,.95,ao)),up=ss(-.40,.12,R.y);
    vec3 sky=textureLod(tEnv,vec3(R.x,abs(R.y),R.z),clamp(.3+rough*1.6+D*.018,0.,4.)).rgb; vec3 refl=mix(wb*light*1.3+sss*.5,sky,up*vis);
    float F0=.0204+.9796*pow(1.-nv,5.*exp(-2.69*sigma))/(1.+22.7*sigma*sqrt(sigma))+.115*wall*open*(1.-nv); F0*=mix(1.,.72,ss(20.,220.,D))*mix(.5,1.,shade);
    if(tube>.01){ // daylight from the mouth, seen in the far wall and the roof
      float axis=R.z*vC.y; vec2 qe=(vTube.xy+max(.32,vTube.z+.28)*R.xy/max(.15,axis)-vec2(.54,.41))*vec2(1.42,2.12); float ap=ss(1.19,.56,length(qe))*ss(.24,.84,axis),ca2=ss(.03,.86,1.7*focus+longR.w*live+.25);
      vec3 day=sky*1.19+uSunCol*(.10+.62*pow(sat(dot(R,uSunDir)),18.)),white=amb*.73+uSunCol*.68; refl=mix(refl,mix((amb+.35*uSunCol)*vec3(.017,.31,.31)*(.34+ca2),day,ap),tube*.93);
      col=mix(refr,refl,F0); float gz=(1.-nv)*(1.-nv),film=exp(-max(0.,vA.w)*.46),rf5=sat(.37+focus*1.5+longR.w*live+rib.y*mix(.4,1.,live)),rf2=rf5*rf5;
      col+=tube*(.06+.94*gz)*(ap*day*(.071+.33*ca2)+film*white*.09)*(.3+.7*inc)+white*tube*film*rf2*rf2*rf5*(.99+.49*inc)+tube*vec3(.013,.05,.052)*amb*(.45+lens);
      col+=tube*pow(sat(-V.z*vC.y),9.)*ss(.4,7.,D)*(.16*amb+.09*uSunCol);
    }else col=mix(refr,refl,F0);
    // sun glitter, widened where the normal changes faster than the pixels can follow
    float a=clamp(.018+rough*.021+D*.00085,.022,.26); vec3 nx=dFdx(N),ny=dFdy(N); float a2=min(a*a+min(.35*(dot(nx,nx)+dot(ny,ny)),.05),.09),nh=sat(dot(N,Hh)),qq=nh*nh*(a2-1.)+1.,vh=1.-sat(dot(V,Hh));
    col+=uSunCol*min(a2/(PI*qq*qq)*(.02+.98*vh*vh*vh*vh*vh)*.35,9.)*ss(.25,.8,ao)*step(0.,dot(N0,uSunDir)+.25)*shade;
    col=mix(col,max(fc+sss*.42*(1.-body*.6),col*.47),foam); col=mix(col,(amb*.73+uSunCol*.68)*(.29+.36*lace),sat(.40*rim*lace+.70*torn*ss(.36,.77,la.g))*mix(.4,1.,vFold.z));
    col=mix(col,amb*vec3(.20,.48,.51),.17*ss(2.,30.,D)*wall*ss(.45,.67,p));
  } else { // looking up from below
    vec3 n=-normalize(mix(N0,N,.45)),Rf=refract(-V,n,1.333),teal=mix(vec3(.02,.20,.24)*uTint,uSilt.rgb*1.6,uSilt.w)*(uSunCol*.3+amb); float in2=dot(Rf,Rf),k=ss(.0,.30,dot(Rf,N0))*step(.001,in2);
    vec3 s=in2>.001?textureLod(tEnv,vec3(Rf.x,abs(Rf.y)+.05,Rf.z),1.).rgb*.9+uSunCol*4.*pow(sat(dot(normalize(Rf+1e-5),uSunDir)),220.):teal; float Fr=1.-k*(1.-pow(1.-sat(abs(dot(V,n))),4.));
    col=mix(mix(s,teal,Fr)*(.55+.9*n1.z),uUnder>.5?teal*(.92+.25*n1.x):max(fc,vec3(.80,.84,.86)*(uSunCol*.20+amb*.62)*mix(1.,.45+.55*la.g,ss(.62,.72,p))),max(foam,ss(.64,.74,p)*sat(vB.w*2.))*.92);
  }
  if(uUnder>.5)col=submerge(col,D,-V);
  else {float fo=1.-exp(-D/3800.); col=mix(col,uHor*.93,fo*fo*.96+fo*.04);}
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Ocean {
  constructor(U) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(NX * NZ * 3), idx = new Uint16Array((NX - 1) * (NZ - 1) * 6); let k = 0;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { pos[(j * NX + i) * 3] = i; pos[(j * NX + i) * 3 + 1] = j; }
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1; idx.set([a, c, b, b, c, d], k); k += 6; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.gx = Array.from({ length: NX / 4 }, () => new THREE.Vector4()); this.gz = Array.from({ length: NZ / 4 }, () => new THREE.Vector4());
    const rt = this.rt = new THREE.WebGLRenderTarget(NX, NZ, { count: 4, type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    const grid = { uGX: { value: this.gx }, uGZ: { value: this.gz } }, t = rt.textures; this.eye = new THREE.Vector3();
    this.pre = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: SURF, uniforms: { ...U, ...grid, uEye: { value: this.eye } } });
    this.mat = new THREE.ShaderMaterial({ defines, vertexShader: VS, fragmentShader: LITE ? FS_LITE : FS, uniforms: { ...U, ...grid, tS0: { value: t[0] }, tS1: { value: t[1] }, tS2: { value: t[2] }, tS3: { value: t[3] } }, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const tri = new THREE.Mesh(q, this.pre); tri.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(tri); this.cam = new THREE.Camera();
    const e = t => Math.sign(t) * (Math.exp(Math.abs(t)) - 1); this.rel = Float64Array.from({ length: 401 }, (_, i) => e((i / 200 - 1) * 7.2) * .28 * 11); // probe offsets
    this.probe = new Float64Array(640); this.line = new Float64Array(642); this.cum = new Float64Array(642);
  }
  // Work the surface out for this frame. Call after layout(), before drawing either eye.
  solve(R, eye) {
    this.eye.copy(eye); const xr = R.xr.enabled, tgt = R.getRenderTarget(), ac = R.autoClear, sh = R.shadowMap.autoUpdate; R.xr.enabled = false; R.autoClear = false; R.shadowMap.autoUpdate = false;
    R.setRenderTarget(this.rt); R.render(this.sc, this.cam); R.setRenderTarget(tgt); R.xr.enabled = xr; R.autoClear = ac; R.shadowMap.autoUpdate = sh;
  }
  // Spread n grid lines so that their spacing follows 1/dens.
  spread(out, n, lo, hi, m, dens) {
    const s = this.probe.subarray(0, m).sort(), X = this.line, C = this.cum; let c = 0; X[c++] = lo; for (let i = 0; i < m; i++) if (s[i] > lo && s[i] < hi) X[c++] = s[i]; X[c++] = hi;
    C[0] = 0; let last = dens(X[0]); for (let i = 1; i < c; i++) { const d = dens(X[i]); C[i] = C[i - 1] + (X[i] - X[i - 1]) * .5 * (d + last); last = d; }
    const tot = C[c - 1]; for (let i = 0, j = 0; i < n; i++) { const t = i / (n - 1) * tot; while (j < c - 2 && C[j + 1] < t) j++; const f = (t - C[j]) / (C[j + 1] - C[j] || 1); out[i >> 2].setComponent(i & 3, X[j] + (X[j + 1] - X[j]) * f); }
  }
  layout(px, pz, waves) {
    { const at = g => { let b = 0; for (const w of waves.list) { const t = Math.min(1, Math.max(0, (6.6 - Math.abs(g - w.x) / w.H) / 4.4)); b += waves.bend(w, pz) * t * t * (3 - 2 * t); } return g + b; }; // undo the bend of the columns, so the finest ones still sit under the board
      let lo = px - 80, hi = px; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; at(m) < px ? lo = m : hi = m; } px = hi; }
    // columns bunch up through the folding part of the two nearest waves
    let a = null, b = null; for (const w of waves.list) { const d = Math.abs(w.x - px); if (!a || d < Math.abs(a.x - px)) { b = a; a = w; } else if (!b || d < Math.abs(b.x - px)) b = w; } const near = b ? [a, b] : [a];
    let m = 0; const P = this.probe; for (const r of this.rel) P[m++] = px + r; for (const w of near) for (let i = -40; i <= 40; i++) P[m++] = w.x + i / 40 * 1.6 * w.H;
    this.spread(this.gx, NX, -4200, 720, m, x => { let d = 1 / (.30 + .115 * Math.abs(x - px)); for (const w of near) { const u = (x - w.x) / w.H, b = Math.exp(-(((u - .12) / .62) ** 4)); if (b > .01) d = Math.max(d, b / (.0125 * w.H + .0048 * Math.abs(px - w.x))); if (u > .4 && u < 3) d = Math.max(d, 1 / (.045 * w.H + .006 * Math.abs(px - w.x))); } return d; });
    // rows bunch up around the surfer, and along the stretch of crest where the lip is folding over
    m = 0; for (const r of this.rel) P[m++] = pz + r; for (let i = 0; i <= 60; i++) P[m++] = a.zb + a.dir * a.H * (1.4 - i / 60 * 5.4); for (let i = 0; i <= 30; i++) P[m++] = a.zo - a.dir * a.H * (1.4 - i / 30 * 4);
    const dx = Math.abs(a.x - px) * .5, live = a.fade * a.S;
    this.spread(this.gz, NZ, -3300 + pz, 3300 + pz, m, z => { const D = Math.abs(z - pz), n = 1 / (D < 110 ? .13 + .036 * D : 4.1 + .3 * (D - 110)), q = (z - a.zb) * a.dir / a.H, q2 = (a.zo - z) * a.dir / a.H, k = Math.max(Math.exp(-(((q + 1.1) / 2.1) ** 4)), .35 * Math.exp(-(((q2 + .8) / 1.5) ** 4))) * live; return k > .01 ? Math.max(n, k / (.013 * a.H + .011 * Math.hypot(D, dx))) : n; });
  }
}
