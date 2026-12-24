// One continuous mesh for the whole sea. Its columns bunch up around the surfer and around the folding part of each wave.
import * as THREE from 'three';
import { NC, NP, NW } from './sim.js';
import { COMMON, SKY, WAVE, BATHY, SPLASH } from './glsl.js';
const NX = 240, NZ = 188;
export function waveTextures(buf) {
  const u = new Uint16Array(buf), mk = o => { const d = new Uint16Array(NC * NP * 2 * 4); for (let i = 0; i < NC * NP * 2; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = u[i * 12 + o + k]; const t = new THREE.DataTexture(d, NC, NP * 2, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return [mk(0), mk(4), mk(8)];
}
// Board footprint: the sea dips under the hull, darkens around it and foams along the rails, so water never cuts through the deck.
const HULL = `uniform mat4 uBI; uniform vec4 uBD; // world to board; half length, half width, on, wash
float railAt(float x){
  float t=clamp(x/uBD.x,-1.,1.);
  return uBD.y*(t>0.?pow(max(0.,1.-pow(t,2.35)),.78):pow(1.-.93*pow(-t,3.4),.62)*(1.-.04*t));
}
vec3 hullPt(vec3 P){return (uBI*vec4(P,1.)).xyz;}`;
const BOIL = `uniform highp sampler2DArray tBoil;
`;
const VS = `${COMMON}${WAVE}${SPLASH}${BATHY}${HULL}${BOIL}
uniform vec4 uGX[${NX / 4}],uGZ[${NZ / 4}]; uniform sampler2D tWW;
varying vec3 vP,vN,vT; varying vec4 vA,vB; varying vec4 vC;
void main(){
  int i=int(position.x),j=int(position.y); float X=uGX[i>>2][i&3],z=uGZ[j>>2][j&3];
  int w=nearW(X); Srf s=surf(X,z,w); vec3 P=s.P; float H=uW0[w].z;
  // whitewater left behind by every wave that has already broken here
  float tr=0.; for(int k=0;k<${NW};k++){float b=uW0[k].x-X-uW0[k].z*.5;float q=phs(k,z);tr=max(tr,ss(.62,.85,q)*uW2[k].x*step(0.,b)*exp(-max(0.,b)/(uW0[k].z*8.)));}
  float D=distance(cameraPosition,P),nr=ss(1.2,4.5,D);
  // the splash: water thrown up where the lip lands, then the bore it becomes, straight from the fluid simulation
  float up=0.; if(s.p>.555&&s.hs>.05&&s.xi>-.9){float wx=uW0[w].x+wobv(w,z),xs=(P.x-wx)/H,k=max(ss(1.0,1.12,s.xi),ss(.80,.88,s.p)*ss(.35,.8,xs))*ss(2.88,2.5,xs)*s.hs*mix(.55,1.,max(uW1[w].y,ss(.7,.85,s.p)))*ss(.46,.95,simAge(w,z));
    if(k>.01){float e=.05,h=simH(w,xs,z)*k*H,d=h-P.y,m=ss(-.05*H,.06*H,d);if(m>0.){float hx=(simH(w,xs+e,z)-simH(w,xs-e,z))*k/(2.*e),hz=(simH(w,xs,z+e*H)-simH(w,xs,z-e*H))*k/(2.*e);
      up=max(d,0.)*m;P.y+=up;s.N=normalize(mix(s.N,normalize(vec3(-hx,1.,-hz)),m*ss(.01*H,.06*H,d)));s.foam=max(s.foam,ss(.002*H,.035*H,d)*1.1);}}}
  // smaller lumps ride on top of it
  float brk=ss(.60,.80,s.p)*ss(.25,.8,s.foam)*s.hs+ss(.0,.05*H,up)*.5; brk=min(brk,1.);
  if(brk>.01&&D<140.){vec2 q=vec2(s.tex-uW0[w].x*.8,z);float l=uT*13.,a=mix(textureLod(tBoil,vec3(q/9.,mod(floor(l),32.)),3.).b,textureLod(tBoil,vec3(q/9.,mod(floor(l)+1.,32.)),3.).b,fract(l))-.56;float b=textureLod(tBoil,vec3(q.yx/3.4,mod(floor(l*1.4),32.)),3.).b-.56;P+=s.N*(a*.34+b*.10)*H*brk*nr;}
  // the lip tears into fingers as it is thrown
  float tip=exp(-pow(abs(s.xi+.13)/.125,2.))*ss(.45,.53,s.p)*ss(.72,.62,s.p)*s.hs*uW1[w].y;
  if(tip>.01){float n=textureLod(tWW,vec2(z/3.1+uT*.05,uT*.13),2.).b-.5,m=textureLod(tWW,vec2(z/.9,uT*.21),1.).b-.5;P+=vec3(.75,-.66,0.)*(n*.42+m*.26)*H*tip*(.45+.33*uWind.z);}
  float hl=ss(-.42,-.2,s.xi)*ss(.0,-.16,s.xi)*ss(.44,.5,s.p)*ss(.8,.6,s.p)*s.hs; if(hl>.01)P+=s.N*(textureLod(tWW,vec2(s.tex*.09,z/2.6),2.).b-.5)*.11*H*hl;
  if(uBD.z>.5&&D<5.){vec3 b=hullPt(P);if(b.y<.6){float e=max(abs(b.x)-uBD.x,abs(b.z)-railAt(b.x)),m=ss(.17,-.03,e);
    vec3 up=vec3(uBI[0][1],uBI[1][1],uBI[2][1]);
    float target=.008+.032*pow(abs(b.x/uBD.x),2.);
    P-=up*max(b.y-target,0.)*m;
    float crest=ss(-.055,.055,e)*ss(.20,.06,e)*ss(.18,.02,abs(b.y));
    P+=up*crest*(.022+.034*uBD.w)*ss(.8,.16,b.x/uBD.x);}}
  vP=P;vN=s.N;vT=s.TX;vA=vec4(s.p,s.foam,s.ao,s.th);vB=vec4(s.tex,z,s.xi,s.hs);vC=vec4(tr,uW0[w].w,X,uW0[w].x*.8);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const FS = `${COMMON}${SKY}${BATHY}${HULL}${BOIL}
uniform vec4 uWind;uniform float uPeak,uRailSide;uniform vec3 uLand;uniform sampler2D tMountain;
uniform sampler2D tFo,tDi; uniform vec4 uFo; uniform float uT,uUnder,uMurk; uniform vec3 uTint; uniform sampler2D tN,tWW,tLace,tReef,tCau;
varying vec3 vP,vN,vT; varying vec4 vA,vB; varying vec4 vC;
vec4 boil(vec2 q,float l,vec2 dx,vec2 dy){l=mod(l,32.);float a=floor(l);return mix(textureGrad(tBoil,vec3(q,a),dx,dy),textureGrad(tBoil,vec3(q,mod(a+1.,32.)),dx,dy),l-a);}
void main(){
  vec3 V=cameraPosition-vP; float D=length(V); V/=D; vec3 N0=normalize(vN),T=normalize(vT); vec3 B=cross(T,N0);
  float p=vA.x,ao=vA.z,xi=vB.z; vec2 uv=vB.xy; vec3 amb=mix(uHor,uZen,.55);
  float wall=ss(.27,.44,p)*ss(.84,.72,p)*ss(-.35,.0,xi)*ss(1.15,.75,xi);
  float curt=ss(-.52,-.36,xi)*ss(.0,-.10,xi)*ss(.45,.55,p)*ss(.86,.74,p)*vB.w; // outside of the falling lip
  // ripples: wind chop on the flats, glassy ribs drawn up the face
  vec2 air=normalize(uWind.xy);
  mat2 along=mat2(air,vec2(-air.y,air.x));
  vec2 st=uv*along;
  float gust=.84+.32*texture2D(tN,(vP.xz-uT*uWind.xy*.47)/62.).z;
  float rough=uWind.z*gust;
  // Advect at two phase speeds. Break up the ribs with streaks curving up the wall.
  vec3 n1=texture2D(tN,st/12.-uT*vec2(.155,.024)).xyz;
  vec3 n2=texture2D(tN,st.yx*vec2(.30,-.28)+uT*vec2(-.052,.31)).xyz;
  vec2 ribUV=uv+vec2(n1.z*.22,.045*n2.z+.065*sin(uv.x*2.6+uT*1.6+uv.y));
  vec2 rib=texture2D(tN,ribUV*vec2(.041,.22)+vec2(uT*.033,0.)).xy-.5;
  float far=1./(1.+D*.003);
  vec2 sl=along*((n1.xy-.5)*.73+(n2.yx-.5)*vec2(-.35,.35));
  sl=sl*mix(.35+rough,.13+.24*rough,wall)+vec2(rib.x*.24,rib.y*.52)*wall;
  sl*=far;
  vec3 N=normalize(N0-T*sl.x-B*sl.y);
  float dB=bathy(vP.xz),d0=max(dB+vP.y,.15);
  // contact with the board and shade of the surfer
  float shade=1.,wash=0.; if(uBD.z>.5&&D<6.){vec3 b=hullPt(vP);if(abs(b.y)<.7){float alongHull=b.x/uBD.x;
    float rail=railAt(b.x);
    float gap=max(abs(b.z)-rail,abs(b.x)-uBD.x);
    float contact=ss(.26,.04,abs(b.y)) * ss(.85,.3,alongHull);
    shade=mix(.23,1.,ss(-.04,.19,gap));
    float edge=abs(b.z)-rail-max(0.,-.24-b.x)*.26;
    float lace=ss(.14,.008,abs(edge-.03+.064*(n2.z-.5)));
    float load=sat(.7+sign(b.z)*uRailSide*1.3);
    wash=contact*ss(-1.68,-.68,alongHull)*lace*(.24+1.6*uBD.w)*load;
    N=normalize(N+contact*lace*B*sign(b.z)*.30);
  }
    vec3 c=vec3(uBI[0][1],uBI[1][1],uBI[2][1]); vec3 S=(uBI*vec4(uSunDir,0.)).xyz; float t=clamp(dot(-b.xz,S.xz)/max(dot(S.xz,S.xz),.02),0.,4.);vec3 q=b+S*t; shade*=1.-.55*ss(.42,.10,length(q.xz*vec2(.8,1.)))*step(q.y,1.6)*step(.0,t);}
  // ---- foam coverage: how much of the surface is aerated here ----
  // foam lives in the fluid solver (foam.js). The lace is drawn through two overlapping generations of drift, so it stretches and curls with the flow
  vec2 fq=(vec2(vC.z,uv.y)-uFo.xy)*uFo.z,fm=min(fq,1.-fq); float fe=ss(0.,.05,min(fm.x,fm.y)); vec4 F=texture2D(tFo,fq)*fe,di=texture2D(tDi,fq)*fe;
  float g1=1.-abs(uFo.w*2.-1.),g2=1.-g1,gk=1./sqrt(g1*g1+g2*g2); vec2 ua=uv-di.xy,ub=uv-di.zw+vec2(5.3,2.1); float D1=.5-.5*gk;
  vec3 la=(texture2D(tLace,ua/10.5).rgb*g1+texture2D(tLace,ub/10.5).rgb*g2)*gk+D1,lb=(texture2D(tLace,ua.yx/3.3+.37).rgb*g1+texture2D(tLace,ub.yx/3.3+.37).rgb*g2)*gk+D1; float stk=texture2D(tLace,uv*vec2(.040,.30)).r;
  float cov=vA.y*vB.w;
  float froth=ss(.1,.55,p)*ss(.65,.48,p)*ss(.2,-.13,xi)*ss(-.68,-.23,xi);
  cov=max(cov,froth*(.22+.30*rough)*ss(.27,.74,stk));
  float streak=ss(.49,.95,stk*.72+lb.g*.28);
  cov=max(cov,streak*wall*ss(.5,.66,p)*.54); cov=max(cov,mix(vC.x*(.70+.35*(n1.z-.5)),F.r*.98,fe)); cov=max(cov,wall*ss(.55,1.,stk*.7+la.b*.12+lb.g*.25)*.36*ss(.3,.5,p)); cov=max(cov,curt*(.30+.62*stk)); cov=max(cov,wash*(.45+.4*lb.g));
  if(dB<14.)cov=max(cov,.30*ss(.42,.85,textureLod(tLace,uv/67.,2.).r)*ss(14.,5.,dB)*(1.-ss(.2,.36,p)));
  float churn=max(F.b,ss(.62,.80,p)*vB.w*ss(.4,.9,vA.y)),milk=sat(max(F.g,vA.y*vB.w));
  float body=ss(.60,.97,cov),web=la.r*.60+lb.g*.40,foam=0.,ca=1.; vec3 fc=vec3(0.),Hh=normalize(V+uSunDir);
  if(cov>.02){
    // churning water boils in the wave's own frame; what it leaves behind lies on the water
    float mv=step(.5,ss(.60,.74,p)*vB.w*ss(-.9,-.4,xi)+(la.g-.5)*.5);
    vec3 w3p=vec3(vP.x-vC.w,vP.y,vP.z),an=abs(N0)*vec3(1.,1.15,1.)+(la-.5)*.35,px=dFdx(vP),py=dFdy(vP);
    vec2 q=mix(g1>.5?ua:ub,an.y>max(an.x,an.z)?w3p.xz:an.x>an.z?w3p.yz:w3p.xy+17.,mv),dx=mv<.5?dFdx(uv):an.y>max(an.x,an.z)?px.xz:an.x>an.z?px.yz:px.xy,dy=mv<.5?dFdy(uv):an.y>max(an.x,an.z)?py.xz:an.x>an.z?py.yz:py.xy; float lt=uT*mix(3.,15.,sat(churn));
    vec4 w1=boil(q/7.5,lt,dx/7.5,dy/7.5),w2=boil(q.yx/2.6,lt*1.4+9.,dx.yx/2.6,dy.yx/2.6),w3=textureGrad(tWW,q*1.13,dx*1.13,dy*1.13);
    float h=w1.b*.40+w2.b*.34+w3.b*.26; float fld=mix(web,h*.90+.12*la.b,body*.75); foam=1.-exp(-max(fld-(1.-cov*1.16),0.)*mix(9.,14.,body)); foam=max(foam,body*ss(.9,1.,cov)*.97); foam=max(foam,ss(1.0,1.07,vA.y)*.93); foam*=1.-.62*wall*(1.-ss(.35,.7,vA.y))*(1.-ss(.2,.5,wash))*(1.-ss(.25,.6,F.r));
    vec2 g=(w1.xy*2.-1.)*mix(.40,.95,body)*mix(.6,1.,ss(.8,4.,D))+(w2.yx*2.-1.)*mix(.45,.75,body)+(w3.xy*2.-1.)*.55*ss(60.,8.,D);
    vec3 Nf=normalize(N0*mix(1.7,1.0,body)+T*g.x+B*g.y); ca=mix(1.,ss(.08,.66,w1.b),.80*body)*mix(1.,ss(.10,.70,w2.b),.35+.45*body)*mix(1.,w3.a,.45);
    float nl=dot(Nf,uSunDir),dif=sat(nl*.68+.32)*mix(.35,1.,ao)*mix(.45,1.,ca)*mix(1.,shade,.7),thin=1.-body;
    fc=vec3(.95,.97,.98)*(uSunCol*(.46*dif+.16*pow(sat(dot(-V,uSunDir)*.6+.4),4.)*(.35+.65*thin))+amb*mix(.42,1.,ao)*(.45+.55*ca)*(.62+.38*Nf.y)*mix(1.,shade,.5));
    fc*=mix(vec3(.42,.74,.82),vec3(1.),ss(.02,.50,ca+.25*(1.-body)*foam)); fc*=mix(vec3(.60,.93,.93),vec3(1.),ss(.25,.85,ao)); fc*=1.+.30*(la.b-.45)*ss(9.,1.,D); fc*=.88; fc+=uSunCol*pow(sat(dot(Nf,Hh)),48.)*.30*dif;
  }
  vec3 col;
  if(gl_FrontFacing){
    float nv=sat(dot(N,V)),sunUp=uSunDir.y;
    // ---- light that goes into the water ----
    vec3 Rr=refract(-V,normalize(mix(N0,N,mix(.76,.38,ss(4.,30.,D)))),.7519); float ty=max(-Rr.y,.0),t=min(d0/max(ty,.02),45.); float deep=ss(4.,18.,dB);
    vec3 ext=vec3(.51,.155,.106)/uTint; vec3 light=uSunCol*(.25+.75*sunUp)*.62+amb*.8;
    vec3 wb=mix(vec3(.006,.097,.115),vec3(.003,.024,.058),deep)*uTint; wb=mix(wb,vec3(.002,.063,.085)*uTint,ss(.15,.5,vB.w*ss(.1,.4,p))*(1.-deep)*.8);
    wb=mix(wb,vec3(.055,.265,.275)*uTint,max(sat(cov*1.1)*(1.-.6*wall)*.62,milk*.80)); // milky, bubble-filled water around foam
    vec3 refr=wb*light*(1.-exp(-t*vec3(.30,.24,.22)))*mix(.45,1.,ao);
    float rf=ss(48.,4.,D)*.72*(1.-wall*.69)*(1.-.8*ss(.12,.55,vB.w*max(0.,vP.y)*.22)*ss(.1,.3,p))*(1.-.75*ss(.1,.7,cov))*(1.-.85*ss(.08,.7,F.g)); if(dB<13.&&rf>.01&&ty>.03){
      float lod=.2+log2(max(1.,.15*(D+t)/max(nv,.10))); vec2 h=vP.xz+Rr.xz*t; float hh=textureLod(tReef,h/13.,lod+2.5).a*1.2; t=max(t-hh*.8/max(ty,.02),.05); h=vP.xz+Rr.xz*t;
      vec4 r=textureLod(tReef,h/13.,lod); r.rgb*=.66; float big=textureLod(tReef,h/171.,3.).a; vec3 rc=mix(r.rgb,vec3(.50,.44,.32)*(.8+.4*textureLod(tN,h/2.,lod).z),ss(150.,260.,h.x)*.75); rc*=.80+.5*big;
      vec2 cu=h/4.6; float cz=min(textureLod(tCau,cu+uT*vec2(.028,.018),max(lod-1.,0.)).r,textureLod(tCau,cu*.83-uT*vec2(.022,-.026),max(lod-1.,0.)).g); cz=cz*cz*5.;
      float dd=max(d0-hh,.0); vec3 li=uSunCol*(.46+.90*cz*exp(-dd*.12))*sunUp*mix(.3,1.,ao)*shade+amb*.7;
      refr=mix(refr,refr*.9+rc*li*exp(-ext*(t*1.3+dd*1.3+.6)),rf);
    }
    if(cov>.04&&cov<.9&&D<60.){float s=texture2D(tLace,((g1>.5?ua:ub)+uSunDir.xz*.22)/10.5).r*.6+lb.g*.4;refr*=1.-.50*ss(0.,.16,s-(1.-cov*1.16))*(1.-foam);} // foam throws its shadow into the water
    refr*=mix(shade,1.,.25);
    // sun glowing through the thin lip and crest
    float ph=.26+1.5*pow(sat(dot(-V,uSunDir)*.6+.4),3.); vec3 sss=mix(uSunCol,vec3(dot(uSunCol,vec3(.333))),.7)*vec3(.072,.56,.49)*uTint*exp(-vA.w*vec3(1.15,.34,.30))*ph*vB.w*ss(.22,.45,p); float fingers=texture2D(tLace,ribUV*vec2(.13,.85)+uT*vec2(.058,.006)).r;
    float striae=.39+.43*stk+1.04*rib.y+.51*fingers+.47*(n1.x-.5);
    refr+=sss*.32*striae;
    // Green scatter in the shaded core survives when the direct light is lost.
    refr+=amb*vec3(.008,.147,.135)*wall*exp(-.24*vA.w)*striae;
    refr*=mix(vec3(.62,.79,.94),vec3(1.),ss(.04,.56,ao));
    refr+=uSunCol*vec3(.02,.16,.15)*uTint*vB.w*ss(.25,.5,p)*ss(.2,-.25,xi-.25)*exp(-vA.w*.18)*.35;
    // ---- reflection ----
    vec3 R=reflect(-V,normalize(mix(N0,N,.72))); float open=ss(.35,.95,R.z*vC.y),vis=mix(max(ao,open*.8),1.,ss(.5,.95,ao)); float up=ss(-.40,.12,R.y); R.y=abs(R.y); R=normalize(R);
    vec3 sky=skyLod(R,clamp(1.9+rough*1.3+D*.022,2.,6.));
    // The land occupies a large part of the reflection cone in Tahiti.
    if(R.x>-.20&&R.y<uPeak){
      vec2 landUV=vec2(.5+atan(R.z,R.x)/3.66519,R.y/(max(.2,length(R.xz))*uPeak));
      vec4 m=textureLod(tMountain,clamp(landUV,.001,.999),3.4+rough);
      sky=mix(sky,m.rgb*uLand*1.5+uHor*.09,m.a*ss(-.20,.01,R.x)*ss(1.,.97,landUV.y));
    }
    sky+=uSunCol*.075*pow(sat(dot(R,uSunDir)),56.);
     vec3 wat=wb*light*1.3+sss*.5; vec3 refl=mix(wat,sky,up*vis);
    float F=.0204+.9796*pow(1.-nv,5.);
    F+=.115*wall*open*pow(1.-nv,1.6); F*=mix(1.,.72,ss(20.,220.,D))*mix(.5,1.,shade);
    col=mix(refr,refl,F);
    float a=clamp(.018+rough*.021+D*.00085,.022,.26),a2=a*a,nh=sat(dot(N,Hh)),q=nh*nh*(a2-1.)+1.; col+=uSunCol*min(a2/(PI*q*q)*(.02+.98*pow(1.-sat(dot(V,Hh)),5.))*.35,9.)*ss(.25,.8,ao)*step(0.,dot(N0,uSunDir)+.25)*shade;
    col=mix(col,max(fc+sss*.42*(1.-body*.6),col*.76),foam);
    float haze=ss(2.,30.,D)*wall*ss(.45,.67,p);
    col=mix(col,amb*vec3(.20,.48,.51),.17*haze);
  } else {
    // looking up from below: the bright circle overhead, mirror-like water around it
    vec3 n=-normalize(mix(N0,N,.45)); vec3 Rf=refract(-V,n,1.333); vec3 teal=vec3(.02,.20,.24)*uTint*(uSunCol*.3+amb); float k=ss(.0,.30,dot(Rf,N0))*step(.001,dot(Rf,Rf)); vec3 s=dot(Rf,Rf)>.001?skyLod(normalize(vec3(Rf.x,abs(Rf.y)+.05,Rf.z)),2.5)*.9+uSunCol*4.*pow(sat(dot(normalize(Rf+1e-5),uSunDir)),220.):teal;
    float Fr=1.-k*(1.-pow(1.-sat(abs(dot(V,n))),4.)); col=mix(s,teal,Fr); col*=.55+.9*n1.z; col=mix(col,teal*(.42+.75*ca*ca+.25*n1.x),foam*.90);
  }
  if(uUnder>.5){vec3 uc=vec3(.008,.11,.145)*uTint*(uSunCol*.35+amb); col=mix(uc,col,exp(-D*.13)); col=mix(col,vec3(.30,.52,.55)*(uSunCol*.20+amb*.32)*(.6+.8*sat(-V.y)),(1.-exp(-D*uMurk*3.2))*ss(.02,.3,uMurk));}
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
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...U, uGX: { value: this.gx }, uGZ: { value: this.gz } }, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
    this.xs = []; const e = t => Math.sign(t) * (Math.exp(Math.abs(t)) - 1); this.rel = Array.from({ length: 401 }, (_, i) => e((i / 200 - 1) * 7.2) * .28 * 11); // probe offsets
  }
  layout(px, pz, waves) {
    // columns
    const near = waves.list.slice().sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px)).slice(0, 2); const xs = [];
    for (const r of this.rel) xs.push(px + r); for (const w of near) for (let i = -40; i <= 40; i++) xs.push(w.x + i / 40 * 1.6 * w.H); xs.sort((a, b) => a - b); const X = xs.filter(x => x > -4200 && x < 720); X.unshift(-4200); X.push(720);
    const dens = x => { let d = 1 / (.30 + .115 * Math.abs(x - px)); for (const w of near) { const u = (x - w.x) / w.H, b = Math.exp(-(((u - .12) / .62) ** 4)); if (b > .01) d = Math.max(d, b / (.0165 * w.H + .0055 * Math.abs(px - w.x))); } return d; };
    const cum = [0]; for (let i = 1; i < X.length; i++) cum.push(cum[i - 1] + (X[i] - X[i - 1]) * .5 * (dens(X[i]) + dens(X[i - 1]))); let j = 0; const tot = cum[cum.length - 1];
    for (let i = 0; i < NX; i++) { const t = i / (NX - 1) * tot; while (j < X.length - 2 && cum[j + 1] < t) j++; const f = (t - cum[j]) / (cum[j + 1] - cum[j] || 1); this.gx[i >> 2].setComponent(i & 3, X[j] + (X[j + 1] - X[j]) * f); }
    // rows, snapped so the pattern does not swim as you travel
    const h = NZ / 2, snap = Math.round(pz / .5) * .5; for (let i = 0; i < NZ; i++) { const q = i - h + .5, a = Math.abs(q), n = a < 70 ? .19 / .046 * (Math.exp(.046 * a) - 1) : 0, z = a < 70 ? n : .19 / .046 * (Math.exp(.046 * 70) - 1) + 4.75 / .2 * (Math.exp(.2 * (a - 70)) - 1); this.gz[i >> 2].setComponent(i & 3, snap + Math.sign(q) * z); }
  }
}
