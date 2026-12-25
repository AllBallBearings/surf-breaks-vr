// Sea floors, each modelled on what is actually there. 0 Teahupo'o, 1 Pipeline, 2 Waimea (also Jaws), 3 Sunset, 4 Nazare sand, 5 Mavericks bedrock. gcc -O3 -march=native -ffast-math -fopenmp bake-reef.c -lm ; ./a.out <0..5>
// 0 Teahupo'o: high-cover fore reef. Cauliflower coral, table and finger Acropora, lobe coral, pink coralline crust on worn pavement.
// 1 Pipeline: flat eroded limestone under dark-brown algal turf, cut by undercut channels and holes full of white sand, sparse coral.
// 2 Waimea: rippled carbonate sand with rounded basalt boulders and rubble.
// 3 Sunset: limestone fingers with lobe and cauliflower coral, sand channels between.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
typedef struct{float x,y,z;}V;static inline V v(float x,float y,float z){return (V){x,y,z};} static inline V mul(V a,float s){return v(a.x*s,a.y*s,a.z*s);} 
static inline float cl(float x,float a,float b){return x<a?a:x>b?b:x;} static inline float ss(float a,float b,float x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);} static inline float mix(float a,float b,float t){return a+(b-a)*t;} static inline V mixv(V a,V b,float t){return v(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t));}
static inline uint32_t H(uint32_t x){x^=x>>16;x*=0x7feb352d;x^=x>>15;x*=0x846ca68b;x^=x>>16;return x;} static inline float h3(int x,int y,int s){return (H(x*73856093u^H(y*19349663u^s*83492791u))&0xffffff)/16777216.f;} static inline int md(int a,int m){a%=m;return a<0?a+m:a;}
static float gn(float x,float y,int P,int s){int X=floorf(x),Y=floorf(y);float fx=x-X,fy=y-Y,u=fx*fx*fx*(fx*(fx*6-15)+10),w=fy*fy*fy*(fy*(fy*6-15)+10),r[4];for(int k=0;k<4;k++){int i=k&1,j=k>>1;float a=6.28318f*h3(md(X+i,P),md(Y+j,P),s);r[k]=cosf(a)*(fx-i)+sinf(a)*(fy-j);}return 1.5f*mix(mix(r[0],r[1],u),mix(r[2],r[3],u),w);}
static float fbm(float x,float y,int P,int o,int s){float a=.5,r=0;for(int i=0;i<o;i++){r+=a*gn(x,y,P,s+i);x*=2;y*=2;P*=2;a*=.5;}return r;}
static float ridg(float x,float y,int P,int o,int s){float a=.5,r=0,w=1;for(int i=0;i<o;i++){float n=1-fabsf(gn(x,y,P,s+i));n*=n;r+=a*n*w;w=cl(n*1.6f,0,1);x*=2;y*=2;P*=2;a*=.5;}return r;}
static void wor(float x,float y,int P,int s,float*F1,float*F2,int*id){int X=floorf(x),Y=floorf(y);float a=9,b=9;int d=0;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){int cx=md(X+i,P),cy=md(Y+j,P);float dx=X+i+h3(cx,cy,s)-x,dy=Y+j+h3(cx,cy,s+7)-y,q=dx*dx+dy*dy;if(q<a){b=a;a=q;d=cx+cy*P;}else if(q<b)b=q;}*F1=sqrtf(a);*F2=sqrtf(b);*id=d;}
static inline uint8_t enc(float x){x=cl(x,0,1);x=x<.0031308f?12.92f*x:1.055f*powf(x,1/2.4f)-.055f;return x*255+.5f;}
#define N 2048
#define S 16.f
int main(int argc,char**argv){int T=atoi(argv[1]);float*ht=malloc(4*N*N),*hb=malloc(4*N*N),*t=malloc(4*N*N);V*al=malloc(sizeof(V)*N*N);
#pragma omp parallel for schedule(dynamic,16)
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){float x=(float)i/N,y=(float)j/N,h;V c;float a,b;int id;float g=fbm(x*96,y*96,96,4,41),m=fbm(x*14,y*14,14,5,61),mm=fbm(x*30,y*30,30,4,71);float wx=x+.02f*fbm(x*6,y*6,6,3,5),wy=y+.02f*fbm(x*6,y*6,6,3,6);
  float rip=sinf(6.28318f*(46*wy+1.2f*fbm(x*5,y*5,5,3,15)))*.5f+.5f;rip=powf(rip,1.4f);V sand=mul(T==2?v(.56,.47,.33):v(.70,.66,.54),.86f+.16f*rip+.16f*g);float sh=.02f+.022f*rip+.05f*(fbm(x*3,y*3,3,3,8)+.3f)+.004f*g;
  if(T==0){h=.20f+.16f*fbm(wx*5,wy*5,5,5,1)+.12f*ridg(wx*3,wy*9,9,4,21)+.02f*g;wor(wx*46,wy*46,46,31,&a,&b,&id);h-=.05f*ss(.42f,.12f,a)*ss(.0,.3,m+.1f);c=mixv(v(.27,.205,.14),v(.40,.33,.235),ss(-.35,.4,m));c=mixv(c,v(.42,.235,.235),ss(.05,.38,mm)*.62f);c=mixv(c,v(.17,.165,.085),ss(.08,.42,fbm(x*19,y*19,19,4,97))*.65f);c=mul(c,.82f+.45f*g);float sd=ss(.055f,.0f,h-.02f);h=mix(h,sh,sd);c=mixv(c,sand,sd);}
  else if(T==1||T==3){float ch=T==1?ridg(wx*3+.3f,wy*3,3,3,121)*1.06f+.22f*fbm(wx*9,wy*9,9,4,131):.42f+.42f*sinf(6.28318f*(3*wy+.55f*fbm(x*2,y*2,2,3,141)))+.30f*fbm(wx*7,wy*7,7,4,131);float cut=T==1?ss(.655f,.70f,ch):ss(.72f,.80f,ch);wor(wx*5,wy*5,5,151,&a,&b,&id);float hole=ss(.30f,.24f,a+.42f*fbm(x*13,y*13,13,3,251))*(h3(id,1,1)<(T==1?.55f:.25f));cut=fmaxf(cut,hole);
   float top=.74f+.07f*fbm(wx*6,wy*6,6,4,161)+.035f*ridg(wx*22,wy*22,22,4,171)+.022f*g;wor(wx*70,wy*70,70,181,&a,&b,&id);float pit=ss(.36f,.10f,a)*(h3(id,2,2)<.6f);wor(wx*24,wy*24,24,191,&a,&b,&id);float pit2=ss(.34f,.16f,a)*(h3(id,3,3)<.35f);top-=.04f*pit+.10f*pit2;float lip=ss(T==1?.60f:.62f,T==1?.655f:.72f,ch);top-=.07f*lip*lip;h=mix(top,sh,cut);
   V turf=T==1?v(.125,.082,.048):v(.15,.115,.062),lime=v(.40,.345,.255);c=mixv(turf,lime,ss(.02,.42,m*.8f+.55f*g+.12f)*(T==1?.62f:.55f));c=mixv(c,v(.36,.21,.20),ss(.18,.45,mm)*.35f);c=mixv(c,v(.10,.115,.045),ss(.12,.45,fbm(x*21,y*21,21,4,97))*.5f);c=mul(c,(.78f+.55f*g)*(1-.55f*pit)*(1-.6f*pit2));c=mixv(c,mul(sand,mix(1.f,.80f,ss(.0,.4,m))),cut);}
  else if(T==4){ /* clean Atlantic sand combed into long ripples, with darker heavy grains in the troughs */
   float big=.5f+.5f*sinf(6.28318f*(15*wy+3*wx+1.5f*fbm(x*4,y*4,4,3,401)));h=.06f+.075f*powf(big,1.5f)+.020f*rip+.05f*(fbm(x*3,y*3,3,3,8)+.3f)+.005f*g;c=mul(mixv(v(.40,.33,.22),v(.60,.51,.36),ss(.1f,.8f,big+.25f*mm)),.86f+.14f*rip+.20f*g);}
  else if(T==5){ /* tilted beds of sandstone and mudstone, worn into ribs, with sand and cobbles caught between them */
   float q=11*wy+4*wx+1.1f*fbm(x*3,y*3,3,4,411)+.16f*m,k=q-floorf(q),bed=h3(md((int)floorf(q),11),4,413);float rib=ss(0,.62f,k)*(1-ss(.80f,.97f,k));wor(wx*18,wy*18,18,421,&a,&b,&id);float joint=ss(.10f,.0f,b-a);
   h=.12f+(.24f+.34f*bed)*rib*(1-.45f*joint)+.10f*m+.05f*ridg(wx*20,wy*20,20,4,423)+.022f*g;c=mixv(v(.125,.115,.085),v(.255,.215,.15),ss(-.3f,.5f,m+.8f*(bed-.5f)));c=mixv(c,v(.27,.125,.13),ss(.02f,.36f,mm)*.55f);c=mixv(c,v(.085,.095,.035),ss(.04f,.40f,fbm(x*19,y*19,19,4,97))*.70f);c=mul(c,(.74f+.5f*g)*(1-.4f*joint));
   float sd=ss(.17f,.08f,h-.05f*m);h=mix(h,sh+.03f,sd);c=mixv(c,mul(sand,.62f),sd);}
  else{h=sh+.03f*fbm(x*8,y*8,8,3,9);c=sand;wor(wx*60,wy*60,60,201,&a,&b,&id);float r=h3(id,1,5),peb=(r<.10f+.22f*ss(.0,.35,m))?ss(.45f*(.4f+r*3),.1f,a):0;if(peb>0){h+=.05f*sqrtf(peb);V k=mixv(v(.12,.11,.10),v(.42,.38,.31),h3(id,4,5));c=mixv(c,k,ss(.05,.3,peb));}}
  ht[j*N+i]=h;al[j*N+i]=c;}
 static const V pocil[6]={{.44,.30,.14},{.40,.26,.13},{.50,.35,.20},{.43,.24,.20},{.34,.25,.13},{.47,.31,.24}},acro[6]={{.40,.29,.16},{.45,.35,.22},{.33,.25,.17},{.38,.30,.28},{.46,.33,.16},{.36,.31,.22}},pori[6]={{.42,.36,.15},{.36,.31,.13},{.46,.39,.22},{.40,.33,.28},{.33,.32,.15},{.48,.38,.18}},mont[4]={{.29,.17,.15},{.33,.20,.19},{.27,.19,.10},{.36,.24,.20}};
 int NC=T==0?3000:T==1?330:T==2?250:T==3?1050:T==4?0:420;
 for(int c=0;c<NC;c++){float cx=h3(c,1,9)*S,cy=h3(c,2,9)*S;int ci=cx/S*N,cj=cy/S*N;float base=ht[(cj%N)*N+ci%N];float cp=fbm(cx/S*4,cy/S*4,4,3,301);float q=h3(c,4,9);int ty;float R;V col;
  if(T==2||T==5){if(cp<.02f&&h3(c,8,9)<.93f)continue;ty=9;R=.16f+1.05f*powf(h3(c,5,9),2.6f);col=mixv(v(.095,.09,.085),v(.20,.18,.155),h3(c,6,9));if(T==2)base=.02f;else{R*=.6f;base*=.8f;}}
  else{if(T!=0&&base<.45f)continue;if(T==0&&cp<-.06f&&h3(c,8,9)<.80f)continue;if(T==3&&cp<-.02f&&h3(c,8,9)<.8f)continue;float p1=T==0?.56f:T==1?.80f:.40f,p2=T==0?.68f:T==1?.82f:.45f,p3=T==0?.86f:T==1?1.f:.95f;ty=q<p1?0:q<p2?1:q<p3?2:3;int k=h3(c,6,9)*6;if(ty==0){R=.09f+.15f*h3(c,5,9);col=pocil[k];}else if(ty==1){R=.10f+.20f*h3(c,5,9);col=acro[k];}else if(ty==2){R=.12f+.60f*powf(h3(c,5,9),2.4f);col=pori[k];}else{R=.16f+.42f*h3(c,5,9);col=mont[k%4];}if(T==1)R*=.75f;col=mul(col,.78f+.4f*h3(c,7,9));if(h3(c,11,9)<(T==0?.10f:.05f))col=mixv(col,v(.30,.27,.19),.75f);if(T==0)base=cl(base,.02f,.45f);}
  int rp=R*1.45f/S*N+2;
#pragma omp parallel for
  for(int dj=-rp;dj<=rp;dj++)for(int di=-rp;di<=rp;di++){float dx=di*S/N,dy=dj*S/N,X=(cx+dx)/S,Y=(cy+dy)/S;float rr=sqrtf(dx*dx+dy*dy)/R*(1+(ty==9?.16f:.34f)*fbm(X*(ty==9?14:26),Y*(ty==9?14:26),4096,ty==9?2:3,c));if(rr>1.2f)continue;float h=-1;V k=col;float a,b;int id;
   if(ty==0){float ang=atan2f(dy,dx);wor(X*300+.6f*cosf(ang)*rr,Y*300+.6f*sinf(ang)*rr,8192,c,&a,&b,&id);float s=cl(1-a*1.25f,0,1);if(rr<1){float d=sqrtf(1-rr*rr);h=R*(.35f+.75f*d)*(.55f+.45f*sqrtf(s))+.0f;k=mul(col,(.30f+.85f*s)*(.62f+.45f*d));k=mixv(k,v(.70,.60,.47),ss(.66,.95,s)*.42f);}}
   else if(ty==1){float ang=atan2f(dy,dx);wor(X*360,Y*360,8192,c,&a,&b,&id);float s=cl(1-a*1.2f,0,1);float sp=.5f+.5f*sinf(ang*(17+c%9)+6*fbm(X*60,Y*60,8192,2,c));float edge=.95f+.05f*sinf(ang*(5+c%4)+c+3*fbm(X*50,Y*50,8192,2,c+3))+.05f*fbm(X*190,Y*190,8192,3,c+5);if(rr<edge){h=.07f+R*.55f*sqrtf(fmaxf(0,1-rr*rr*.72f))+.045f*s;k=mul(col,(.42f+.62f*s)*(.86f+.16f*sp));k=mixv(k,v(.68,.62,.54),ss(.86,.99,rr/edge)*.14f+ss(.7,.95,s)*.26f);}}
   else if(ty==2){wor(X*70+c,Y*70,4096,c,&a,&b,&id);float s=cl(1-a*a*1.2f,0,1);if(rr<1){h=sqrtf(1-rr*rr)*R*.72f*(.62f+.45f*s);float f=fbm(X*1000,Y*1000,65536,2,c);k=mul(col,(.55f+.5f*s)*(.88f+.45f*f));}}
   else if(ty==3){float ang=atan2f(dy,dx);if(rr<1){float f=fbm(X*220,Y*220,8192,3,c),rg=.5f+.5f*sinf(rr*21+7*f+4*fbm(X*50,Y*50,8192,3,c+1));h=.10f+.10f*rr+.007f*rg+.03f*f;k=mul(col,.80f+.13f*rg+.5f*f);k=mixv(k,v(.62,.50,.47),ss(.90,1.f,rr)*.22f);}(void)ang;}
   else{if(rr<1){float f=fbm(X*120,Y*120,8192,4,c),g=fbm(X*700,Y*700,65536,2,c);h=powf(1-rr*rr,.42f)*R*.80f*(1+.16f*f);k=mul(col,.85f+.5f*f+.35f*g);k=mixv(k,v(.36,.33,.24),ss(.12,.45,f+.2f*(1-rr))*.45f);k=mixv(k,v(.17,.19,.08),ss(.1,.5,fbm(X*60,Y*60,8192,3,c+7))*.5f);}}
   if(h<0)continue;h+=base*(ty==9?1:.92f);int qq=md(cj+dj,N)*N+md(ci+di,N);if(h>ht[qq]){ht[qq]=h;al[qq]=k;}}}
 float*ao=calloc(N*N,4);int rad[4]={3,10,30,80};float wt[4]={6.f,3.2f,1.9f,1.3f};for(int k=0;k<4;k++){int r=rad[k];memcpy(hb,ht,4*N*N);for(int it=0;it<2;it++){
#pragma omp parallel for
  for(int j=0;j<N;j++){float s=0;for(int i=-r;i<=r;i++)s+=hb[j*N+md(i,N)];for(int i=0;i<N;i++){t[j*N+i]=s/(2*r+1);s+=hb[j*N+md(i+r+1,N)]-hb[j*N+md(i-r,N)];}}
#pragma omp parallel for
  for(int i=0;i<N;i++){float s=0;for(int j=-r;j<=r;j++)s+=t[md(j,N)*N+i];for(int j=0;j<N;j++){hb[j*N+i]=s/(2*r+1);s+=t[md(j+r+1,N)*N+i]-t[md(j-r,N)*N+i];}}}for(int i=0;i<N*N;i++)ao[i]+=wt[k]*fmaxf(0,hb[i]-ht[i]);}
 uint8_t*o=malloc(N*N*4);float Lx=-.42f,Ly=.80f,Lz=-.43f;
#pragma omp parallel for
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){int q=j*N+i;float e=S/N,gx=(ht[j*N+md(i+1,N)]-ht[j*N+md(i-1,N)])/(2*e),gy=(ht[md(j+1,N)*N+i]-ht[md(j-1,N)*N+i])/(2*e),l=1/sqrtf(1+.8f*(gx*gx+gy*gy)),nl=(-gx*.9f*Lx+Ly-gy*.9f*Lz)*l;float sh=1;for(float s=2;s<150;s*=1.13f){float hh=ht[md(j+(int)(s*Lz/.6f),N)*N+md(i+(int)(s*Lx/.6f),N)]-ht[q]-s*e*1.33f;sh=fminf(sh,1-ss(0,.02f+s*e*.12f,hh));}
  float L=(.36f*l+.95f*fmaxf(0,nl)*(.22f+.78f*sh))*expf(-ao[q]*1.35f);V c=mul(al[q],L*1.18f);o[4*q]=enc(c.x);o[4*q+1]=enc(c.y);o[4*q+2]=enc(c.z);o[4*q+3]=cl(ht[q]/1.2f,0,1)*255;}
 char b[64];sprintf(b,"/tmp/reef%d.raw",T);FILE*f=fopen(b,"wb");fwrite(o,1,N*N*4,f);fclose(f);return 0;}
