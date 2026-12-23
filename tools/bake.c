// Offline asset baker. gcc -O3 -march=native -ffast-math -fopenmp bake.c -lm
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
typedef struct{float x,y,z;}V;
static inline V v(float x,float y,float z){return (V){x,y,z};}
static inline V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static inline V mul(V a,float s){return v(a.x*s,a.y*s,a.z*s);}
static inline V mulv(V a,V b){return v(a.x*b.x,a.y*b.y,a.z*b.z);} static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V norm(V a){return mul(a,1/sqrtf(dot(a,a)+1e-20f));} static inline V mixv(V a,V b,float t){return add(mul(a,1-t),mul(b,t));}
static inline float cl(float x,float a,float b){return x<a?a:x>b?b:x;} static inline float ss(float a,float b,float x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static inline float mix(float a,float b,float t){return a+(b-a)*t;}
static inline uint32_t H(uint32_t x){x^=x>>16;x*=0x7feb352d;x^=x>>15;x*=0x846ca68b;x^=x>>16;return x;}
static inline float h3(int x,int y,int s){return (H(x*73856093u^H(y*19349663u^s*83492791u))&0xffffff)/16777216.f;}
static inline int md(int a,int m){a%=m;return a<0?a+m:a;}
static float gn(float x,float y,int P,int s){int X=floorf(x),Y=floorf(y);float fx=x-X,fy=y-Y,u=fx*fx*fx*(fx*(fx*6-15)+10),w=fy*fy*fy*(fy*(fy*6-15)+10),r[4];
 for(int k=0;k<4;k++){int i=k&1,j=k>>1;float a=6.28318f*h3(md(X+i,P),md(Y+j,P),s);r[k]=cosf(a)*(fx-i)+sinf(a)*(fy-j);}
 return 1.5f*mix(mix(r[0],r[1],u),mix(r[2],r[3],u),w);}
static float fbm(float x,float y,int P,int o,int s){float a=.5,r=0;for(int i=0;i<o;i++){r+=a*gn(x,y,P,s+i);x*=2;y*=2;P*=2;a*=.5;}return r;}
static float ridg(float x,float y,int P,int o,int s){float a=.5,r=0,w=1;for(int i=0;i<o;i++){float n=1-fabsf(gn(x,y,P,s+i));n*=n;r+=a*n*w;w=cl(n*1.6f,0,1);x*=2;y*=2;P*=2;a*=.5;}return r;}
static void wor(float x,float y,int P,int s,float*F1,float*F2,int*id){int X=floorf(x),Y=floorf(y);float a=9,b=9;int d=0;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){int cx=md(X+i,P),cy=md(Y+j,P);float dx=X+i+h3(cx,cy,s)-x,dy=Y+j+h3(cx,cy,s+7)-y,q=dx*dx+dy*dy;if(q<a){b=a;a=q;d=cx+cy*P;}else if(q<b)b=q;}*F1=sqrtf(a);*F2=sqrtf(b);*id=d;}
static void save(const char*n,void*d,size_t s){FILE*f=fopen(n,"wb");fwrite(d,1,s,f);fclose(f);}
static inline uint8_t enc(float x){x=cl(x,0,1);x=x<.0031308f?12.92f*x:1.055f*powf(x,1/2.4f)-.055f;return x*255+.5f;}

/* ---------- foam ---------- */
static void foam(){int N=1024;uint8_t*o=malloc(N*N*3);
#pragma omp parallel for
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){float x=(float)i/N,y=(float)j/N;float a,b;int id;
  float wx=fbm(x*6,y*6,6,4,11)*.09f+fbm(x*24,y*24,24,2,71)*.012f,wy=fbm(x*6,y*6,6,4,31)*.09f+fbm(x*24,y*24,24,2,91)*.012f;
  wor((x+wx)*7,(y+wy)*7,7,3,&a,&b,&id);float e1=b-a;wor((x+wx)*18,(y+wy)*18,18,5,&a,&b,&id);float e2=b-a;wor((x+wx*.7f)*47,(y+wy*.7f)*47,47,9,&a,&b,&id);float e3=b-a;
  float lace=1-(.5f*powf(cl(e1*1.5f,0,1),.6f)+.32f*powf(cl(e2*1.5f,0,1),.6f)+.18f*powf(cl(e3*1.5f,0,1),.6f));
  lace=cl(lace*1.05f+.55f*fbm(x*5,y*5,5,4,51),0,1);
  float bil=0,am=.5;for(int k=0;k<6;k++){float f=5<<k;bil+=am*fabsf(gn((x+wx*.5f)*f,(y+wy*.5f)*f,f,200+k));am*=.55f;}
  float dense=cl(1.15f-1.5f*bil,0,1);
  wor(x*110,y*110,110,15,&a,&b,&id);float bub=cl(1.1f-a*1.3f,0,1)*(.5f+.5f*h3(id,2,2));
  uint8_t*q=o+3*(j*N+i);q[0]=lace*255;q[1]=dense*255;q[2]=bub*255;}
 save("foam.raw",o,N*N*3);free(o);}

/* ---------- reef ---------- */
static void reef(){int N=2048;float S=20;float*ht=malloc(4*N*N),*hb=malloc(4*N*N);V*al=malloc(sizeof(V)*N*N);
#pragma omp parallel for
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){float x=(float)i/N,y=(float)j/N;float n=fbm(x*4,y*4,4,6,1),r=ridg(x*9,y*9,9,5,21),f=fbm(x*64,y*64,64,4,41);
  float h=.12f+.35f*n+.25f*r+.03f*f;float sand=ss(.12f,-.02f,h+.02f*f);h=mix(h,.02f+.012f*sinf(90*(y+.03f*fbm(x*8,y*8,8,3,5)))*0.6f,sand);
  float t=fbm(x*22,y*22,22,5,61);V rock=mixv(v(.17,.13,.085),v(.30,.25,.16),ss(-.4,.5,t));rock=mixv(rock,v(.24,.15,.17),ss(.15,.5,fbm(x*13,y*13,13,4,77))*.6f);rock=mixv(rock,v(.12,.14,.06),ss(.1,.5,fbm(x*17,y*17,17,4,97))*.7f);
  V sa=mul(v(.62,.56,.44),.85f+.3f*f);ht[j*N+i]=h;al[j*N+i]=mixv(rock,sa,sand);}
 int NC=2100;
 V pal[10]={{.34,.24,.10},{.27,.20,.10},{.42,.30,.13},{.30,.17,.24},{.20,.22,.34},{.46,.22,.22},{.36,.33,.13},{.22,.27,.14},{.50,.38,.20},{.33,.22,.32}};
 for(int c=0;c<NC;c++){float cx=h3(c,1,9)*S,cy=h3(c,2,9)*S;int ci=cx/S*N,cj=cy/S*N;float base=ht[(cj%N)*N+ci%N];float clump=fbm(cx/S*5,cy/S*5,5,3,301);if(clump<-.12f&&h3(c,8,9)<.8f)continue;if(base<.05f&&h3(c,3,9)<.85f)continue;
  int ty=h3(c,4,9)*5;float R=.12f+.75f*powf(h3(c,5,9),3.f);if(ty==1)R=.3f+.55f*h3(c,5,9);V col=pal[(int)(h3(c,6,9)*10)];col=mul(col,.75f+.5f*h3(c,7,9));base=cl(base,.02,.5);
  int rp=R*1.35f/S*N+2;
#pragma omp parallel for
  for(int dj=-rp;dj<=rp;dj++)for(int di=-rp;di<=rp;di++){float dx=di*S/N,dy=dj*S/N;float X=(cx+dx)/S,Y=(cy+dy)/S;float rr=sqrtf(dx*dx+dy*dy)/R*(1+.35f*fbm(X*40,Y*40,4096,3,c));if(rr>1.15f)continue;float h=-1;V k=col;float a,b;int id;
   if(ty==0){float w1=fbm(X*150,Y*150,4096,3,c+9);float g=sinf(26*w1+ (dx+dy)*20);if(rr<1){h=sqrtf(1-rr*rr)*R*.75f+.012f*g;k=mul(col,.75f+.35f*ss(-.6,.6,g));}}
   else if(ty==1){float th=atan2f(dy,dx);wor(X*330,Y*330,8192,c,&a,&b,&id);float br=1-a;float edge=.92f+.1f*sinf(th*17+c)*h3((int)(th*8+30),c,4);if(rr<edge){h=.22f+.12f*rr+.03f*br;k=mixv(mul(col,.55f+.7f*br),v(.62,.55,.46),ss(.8,.98,rr/edge)*.7f);}}
   else if(ty==2){wor(X*170,Y*170,4096,c,&a,&b,&id);float s=cl(1-a*1.7f,0,1);if(rr<1&&s>.0f){h=(.1f+.3f*s)*(1-.5f*rr*rr)*cl(R*2.5f,.5,1.2);k=mixv(mul(col,.35f+.8f*s),v(.72,.66,.60),ss(.68,.95,s)*.75f);}}
   else if(ty==3){wor(X*90,Y*90,4096,c,&a,&b,&id);float s=cl(1-a*1.1f,0,1);if(rr<1){h=sqrtf(1-rr*rr)*R*.8f*(.8f+.3f*s);float f=fbm(X*900,Y*900,65536,2,c);k=mul(col,.85f+.35f*f+.2f*s);}}
   else{wor(X*260,Y*260,8192,c,&a,&b,&id);float s=cl(1-a*1.35f,0,1);if(rr<1){h=(.4f+.6f*sqrtf(1-rr*rr))*R*.7f*(.35f+.65f*sqrtf(s));k=mul(col,.4f+.85f*s);k=mixv(k,v(.65,.5,.48),ss(.7,1,s)*.35f);}}
   if(h<0)continue;h+=base*.8f;int q=md(cj+dj,N)*N+md(ci+di,N);if(h>ht[q]){ht[q]=h;al[q]=k;}}}
 /* AO via multi-scale blur difference, and light */
 float*ao=malloc(4*N*N);for(int i=0;i<N*N;i++)ao[i]=0;int rad[3]={4,14,44};float wt[3]={5.f,2.6f,1.3f};float*t=malloc(4*N*N);
 for(int k=0;k<3;k++){int r=rad[k];memcpy(hb,ht,4*N*N);for(int it=0;it<2;it++){
#pragma omp parallel for
  for(int j=0;j<N;j++){float s=0;for(int i=-r;i<=r;i++)s+=hb[j*N+md(i,N)];for(int i=0;i<N;i++){t[j*N+i]=s/(2*r+1);s+=hb[j*N+md(i+r+1,N)]-hb[j*N+md(i-r,N)];}}
#pragma omp parallel for
  for(int i=0;i<N;i++){float s=0;for(int j=-r;j<=r;j++)s+=t[md(j,N)*N+i];for(int j=0;j<N;j++){hb[j*N+i]=s/(2*r+1);s+=t[md(j+r+1,N)*N+i]-t[md(j-r,N)*N+i];}}}
  for(int i=0;i<N*N;i++)ao[i]+=wt[k]*fmaxf(0,hb[i]-ht[i]);}
 uint8_t*o=malloc(N*N*4);V L=norm(v(.45,.8,.35));
#pragma omp parallel for
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){int q=j*N+i;float e=S/N;float gx=(ht[j*N+md(i+1,N)]-ht[j*N+md(i-1,N)])/(2*e),gy=(ht[md(j+1,N)*N+i]-ht[md(j-1,N)*N+i])/(2*e);V n=norm(v(-gx*.8f,1,-gy*.8f));
  float sh=1;for(int s=2;s<40;s+=3){float hh=ht[md(j+(int)(s*.45f),N)*N+md(i+(int)(s*.55f),N)]-ht[q]-s*e*1.25f;sh=fminf(sh,1-ss(0,.05,hh));}
  float l=(.35f+.85f*fmaxf(0,dot(n,L))*(.35f+.65f*sh))*expf(-ao[q]*1.6f);V c=mul(mixv(al[q],mul(v(.95,.75,.5),dot(al[q],v(.33,.4,.27))),.38f),l*1.1f);o[4*q]=enc(c.x);o[4*q+1]=enc(c.y);o[4*q+2]=enc(c.z);o[4*q+3]=cl(ht[q]/.9f,0,1)*255;}
 save("reef.raw",o,N*N*4);}

/* ---------- atmosphere + clouds ---------- */
#define ER 6360e3f
static V BR={5.8e-6,13.5e-6,33.1e-6};static float BM=6e-6f;
static float sph(V o,V d,float R){float b=dot(o,d),c=dot(o,o)-R*R,q=b*b-c;return q<0?-1:-b+sqrtf(q);}
static V SUN;static float SUNI=20;
static V atm(V d,float maxt){V o=v(0,ER+20,0);float t=fminf(sph(o,d,ER+60e3f),maxt);int n=28;float dr=0,dm=0;V R=v(0,0,0),M=v(0,0,0);float mu=dot(d,SUN);float prev=0;
 for(int i=0;i<n;i++){float a=(i+1.f)/n;float tt=t*a*a,ds=tt-prev,tm=.5f*(tt+prev);prev=tt;V p=add(o,mul(d,tm));float h=sqrtf(dot(p,p))-ER;if(h<0)h=0;float hr=expf(-h/8000)*ds,hm=expf(-h/1200)*ds;dr+=hr;dm+=hm;
  float tl=sph(p,SUN,ER+60e3f);float lr=0,lm=0;for(int j=0;j<8;j++){V q=add(p,mul(SUN,tl*(j+.5f)/8));float hh=sqrtf(dot(q,q))-ER;if(hh<0)hh=0;lr+=expf(-hh/8000)*tl/8;lm+=expf(-hh/1200)*tl/8;}
  float oz=(dr+lr)*.9f;V T=v(expf(-(BR.x*(dr+lr)+.65e-6f*oz+BM*1.1f*(dm+lm))),expf(-(BR.y*(dr+lr)+1.88e-6f*oz+BM*1.1f*(dm+lm))),expf(-(BR.z*(dr+lr)*.8f+BM*1.1f*(dm+lm))));R=add(R,mul(T,hr));M=add(M,mul(T,hm));}
 float g=.76f,pr=3/(16*M_PI)*(1+mu*mu),pm=3/(8*M_PI)*((1-g*g)*(1+mu*mu))/((2+g*g)*powf(1+g*g-2*g*mu,1.5f));pm=fminf(pm,1.2f);
 V c=mul(add(mulv(mul(R,pr*2.1f),BR),mul(M,pm*BM*.8f)),SUNI);float lu=.3f*c.x+.5f*c.y+.2f*c.z;return mul(c,1/(1+.45f*lu));}
static V sunT(){V o=v(0,ER+500,0);float tl=sph(o,SUN,ER+60e3f),lr=0,lm=0;for(int j=0;j<64;j++){V q=add(o,mul(SUN,tl*(j+.5f)/64));float h=fmaxf(0,sqrtf(dot(q,q))-ER);lr+=expf(-h/8000)*tl/64;lm+=expf(-h/1200)*tl/64;}return v(expf(-BR.x*lr-BM*lm),expf(-BR.y*lr-BM*lm),expf(-BR.z*lr-BM*lm));}
#define NV 128
static float *vol;
static float w3(float x,float y,float z,int P,int s){int X=floorf(x),Y=floorf(y),Z=floorf(z);float a=9;for(int k=-1;k<2;k++)for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){int cx=md(X+i,P),cy=md(Y+j,P),cz=md(Z+k,P);uint32_t h=H(cx+cy*131+cz*17161+s*7919);float dx=X+i+(h&1023)/1023.f-x,dy=Y+j+((h>>10)&1023)/1023.f-y,dz=Z+k+((h>>20)&1023)/1023.f-z;float q=dx*dx+dy*dy+dz*dz;if(q<a)a=q;}return cl(1-sqrtf(a),0,1);}
static void mkvol(){vol=malloc(4*NV*NV*NV);
#pragma omp parallel for
 for(int k=0;k<NV;k++)for(int j=0;j<NV;j++)for(int i=0;i<NV;i++){float x=(float)i/NV,y=(float)j/NV,z=(float)k/NV;vol[(k*NV+j)*NV+i]=.55f*w3(x*5,y*5,z*5,5,1)+.27f*w3(x*11,y*11,z*11,11,2)+.13f*w3(x*23,y*23,z*23,23,3)+.07f*w3(x*46,y*46,z*46,46,4);}}
static float sv(float x,float y,float z){x*=NV;y*=NV;z*=NV;int X=floorf(x),Y=floorf(y),Z=floorf(z);float a=x-X,b=y-Y,c=z-Z;int m=NV-1;X&=m;Y&=m;Z&=m;int X1=(X+1)&m,Y1=(Y+1)&m,Z1=(Z+1)&m;
#define Q(i,j,k) vol[((k)*NV+(j))*NV+(i)]
 return mix(mix(mix(Q(X,Y,Z),Q(X1,Y,Z),a),mix(Q(X,Y1,Z),Q(X1,Y1,Z),a),b),mix(mix(Q(X,Y,Z1),Q(X1,Y,Z1),a),mix(Q(X,Y1,Z1),Q(X1,Y1,Z1),a),b),c);}
static float COV=.5,CB=750,CT=2100;
static float dens(V p,int fine){float h=(p.y-CB)/(CT-CB);if(h<0||h>1)return 0;float c=fbm(p.x/5200+3.3f,p.z/5200+1.7f,256,3,500)*1.1f+.5f*fbm(p.x/19000,p.z/19000,64,2,700);c=ss(.62f-COV,1.1f-COV,c+.35f);if(c<=0)return 0;
 float prof=ss(0,.08,h)*(1-ss(.25f+.6f*c,.5f+.6f*c,h));float n=sv(p.x/2600,p.y/2600,p.z/2600);if(fine)n=n*.78f+.22f*sv(p.x/620+.3f,p.y/620,p.z/620);
 float d=n*1.25f-(1-c*prof*.86f);return d>0?cl(d*3.2f,0,1):0;}
static void sky(const char*nm,float saz,float sel,float cov,float expo){int W=4096,Hh=1024;COV=cov;saz*=M_PI/180;sel*=M_PI/180;SUN=v(cosf(sel)*cosf(saz),sinf(sel),cosf(sel)*sinf(saz));V st=mul(sunT(),SUNI*.17f);V amb=mul(atm(norm(v(-.3,1,.2)),1e9),1.f);uint8_t*o=malloc(W*Hh*3);
 V hz[256];
#pragma omp parallel for schedule(dynamic,4)
 for(int j=0;j<Hh;j++)for(int i=0;i<W;i++){float el=90*powf((j+.5f)/Hh,1.3f)*M_PI/180,az=2*M_PI*(i+.5f)/W;V d=v(cosf(el)*cosf(az),sinf(el),cosf(el)*sinf(az));V c=atm(d,1e9);float mu=dot(d,SUN);
  {float t=8000/(d.y+.08f);float x=d.x*t/9000,y=d.z*t/9000;float ci=fbm(x*1.f+.4f*y,y*.35f,512,6,800)+.35f*fbm(x*6+y*2,y*1.1f,512,4,850);ci=ss(.08,.75,ci)*.38f*ss(.02,.2,d.y);c=add(mul(c,1-ci*.6f),mul(st,ci*(.45f+.6f*powf(fmaxf(mu,0),8))));}
  if(d.y>.012f){float t0=CB/d.y,t1=fminf(CT/d.y,t0+22000);/*curvature ignored*/float T=1;V L=v(0,0,0);int n=110;float dt=(t1-t0)/n;float jit=h3(i,j,77);float tw=0,ww=0;
   for(int s=0;s<n&&T>.02f;s++){float t=t0+(s+jit)*dt;V p=mul(d,t);float de=dens(p,1);if(de<=0)continue;float od=0;float ls=55;for(int l=0;l<6;l++){V q=add(p,mul(SUN,ls*(l+.6f)*(1+.35f*l)));od+=dens(q,l<3)*ls*(1+.7f*l);}
    float sg=.022f;float ex=expf(-de*sg*dt);float be=.72f*expf(-od*sg)+.28f*expf(-od*sg*.22f);float hg=.55f+1.6f*powf(fmaxf(0,.5f+.5f*mu),12)*.8f;float pow_=1-.55f*expf(-de*sg*160);float hh=(p.y-CB)/(CT-CB);
    V S=add(mul(st,be*hg*pow_),mul(amb,.55f+.9f*hh));float a=T*(1-ex);L=add(L,mul(S,a));tw+=t*a;ww+=a;T*=ex;}
   if(ww>0){float t=tw/ww;float fo=1-expf(-t/26000);V hc=c;V cc=mul(L,1/(ww));cc=mixv(cc,hc,fo);c=add(mul(c,1-ww),mul(cc,ww));}}
  c=mul(c,expo);float dn=(h3(i,j,5)-.5f)/255;uint8_t*q=o+3*((Hh-1-j)*W+i);q[0]=enc(c.x/2)+0;q[1]=enc(c.y/2);q[2]=enc(c.z/2);(void)dn;}
 char b[99];sprintf(b,"%s.raw",nm);save(b,o,W*Hh*3);free(o);
 V hc=v(0,0,0);for(int k=0;k<32;k++){float a=k*M_PI/16;hc=add(hc,mul(atm(norm(v(cosf(a),.012,sinf(a))),1e9),expo/32));}V z=mul(atm(norm(v(.1,1,.1)),1e9),expo);V s2=mul(st,expo);
 printf("%s horizon %.3f %.3f %.3f zenith %.3f %.3f %.3f sun %.3f %.3f %.3f\n",nm,hc.x,hc.y,hc.z,z.x,z.y,z.z,s2.x,s2.y,s2.z);}

/* ---------- mountains ---------- */
#define MN 1024
static float KE=.05f;static float*hf;static float CELL=11;
static void erode(float maxU,int style){int n=MN*MN;hf=malloc(4*n);int*rec=malloc(4*n),*cnt=malloc(4*n),*st=malloc(4*n),*dl=malloc(4*(n+1)),*D=malloc(4*n);float*A=malloc(4*n),*U=malloc(4*n);
 for(int j=0;j<MN;j++)for(int i=0;i<MN;i++){float x=(float)i/MN,y=(float)j/MN;/*x inland,y along coast*/float coast=.05f+.035f*gn(y*7,.5,64,3)+.012f*gn(y*23,.5,64,4);float inl=x-coast;float ax=style?.75f:.42f;
  float bump=expf(-powf((x-ax-.08f*gn(y*3,2.5,64,9))/(style?.4f:.24f),2));float al=.55f+.6f*fbm(y*4,x*2,64,3,13);U[j*MN+i]=inl<0.02f?0:ss(0.02,.13,inl)*ss(.01,.12,y)*ss(.99,.88,y)*bump*cl(al,.15,1.3)*maxU*(.85f+.3f*h3(i/3,j/3,55))*mix(.22f,1.35f,ss(.12f,.75f,ridg(y*(style?9:7)+.5f*gn(x*4,y*4,64,71),x*2.2f,64,3,61)));hf[j*MN+i]=inl<.02f?0:(3+8*h3(i,j,1)+60*bump);}
 for(int it=0;it<130;it++){
  for(int i=0;i<n;i++){rec[i]=i;cnt[i]=0;}
  for(int j=1;j<MN-1;j++)for(int i=1;i<MN-1;i++){int q=j*MN+i;if(U[q]<=0){continue;}float bs=0;for(int b=-1;b<2;b++)for(int a=-1;a<2;a++){if(!a&&!b)continue;int r=(j+b)*MN+i+a;float s=(hf[q]-hf[r])/((a&&b)?1.414f:1);if(s>bs){bs=s;rec[q]=r;}}}
  for(int i=0;i<n;i++)if(rec[i]!=i)cnt[rec[i]]++;int p=0;dl[0]=0;for(int i=0;i<n;i++)dl[i+1]=dl[i]+cnt[i];for(int i=0;i<n;i++)cnt[i]=0;for(int i=0;i<n;i++)if(rec[i]!=i)D[dl[rec[i]]+cnt[rec[i]]++]=i;
  for(int i=0;i<n;i++)if(rec[i]==i){int s0=p;st[p++]=i;for(int k=s0;k<p;k++)for(int m=dl[st[k]];m<dl[st[k]+1];m++)st[p++]=D[m];}
  for(int i=0;i<n;i++)A[i]=CELL*CELL;for(int k=n-1;k>=0;k--){int i=st[k];if(rec[i]!=i)A[rec[i]]+=A[i];}
  float dt=1;for(int k=0;k<n;k++){int i=st[k];if(U[i]<=0)continue;hf[i]+=U[i]*dt;if(rec[i]!=i){int dx=abs(i%MN-rec[i]%MN)+abs(i/MN-rec[i]/MN);float L=CELL*(dx==2?1.414f:1);float F=KE*dt*powf(A[i],.47f)/L;hf[i]=(hf[i]+F*hf[rec[i]])/(1+F);}}
  /*hillslope diffusion*/{static float*T=0;if(!T)T=malloc(4*n);for(int j=1;j<MN-1;j++)for(int i=1;i<MN-1;i++){int q=j*MN+i;T[q]=U[q]<=0?hf[q]:hf[q]+(style?.12f:.085f)*(hf[q-1]+hf[q+1]+hf[q-MN]+hf[q+MN]-4*hf[q]);}for(int j=1;j<MN-1;j++)memcpy(hf+j*MN+1,T+j*MN+1,4*(MN-2));}/*thermal limit*/for(int k=0;k<n;k++){int i=st[k];if(rec[i]!=i){float mx=CELL*(style?1.1f:2.3f);if(hf[i]>hf[rec[i]]+mx)hf[i]=hf[rec[i]]+mx;}}}
 float*t=malloc(4*n);for(int k=0;k<1;k++){for(int j=1;j<MN-1;j++)for(int i=1;i<MN-1;i++){int q=j*MN+i;t[q]=.5f*hf[q]+.125f*(hf[q-1]+hf[q+1]+hf[q-MN]+hf[q+MN]);}for(int j=1;j<MN-1;j++)for(int i=1;i<MN-1;i++)hf[j*MN+i]=t[j*MN+i];}
 float m=0;for(int i=0;i<n;i++){if(i%MN<3||i%MN>MN-4||i/MN<3||i/MN>MN-4)hf[i]=0;m=fmaxf(m,hf[i]);}printf("peak %.0f m\n",m);}
static float hs(float x,float z){float u=x/CELL,w=z/CELL+MN/2;if(u<0||w<0||u>=MN-2||w>=MN-2)return 0;int i=u,j=w;float a=u-i,b=w-j;float*q=hf+j*MN+i;return mix(mix(q[0],q[1],a),mix(q[MN],q[MN+1],a),b);}
static void pano(const char*nm,float saz,float sel,V hor,V sun,V amb,int style,float d0){int W=4096,Hh=640,SS=3;float A0=-105*M_PI/180,A1=105*M_PI/180,E1=(style?13:25)*M_PI/180;saz*=M_PI/180;sel*=M_PI/180;V L=v(cosf(sel)*cosf(saz),sinf(sel),cosf(sel)*sinf(saz));
 float*shd=malloc(4*MN*MN),*aoM=malloc(4*MN*MN);
#pragma omp parallel for
 for(int j=0;j<MN;j++)for(int i=0;i<MN;i++){float h=hf[j*MN+i],x=i*CELL,z=(j-MN/2)*CELL,s=1;for(float t=15;t<4000;t*=1.09f){float dh=hs(x+L.x*t,z+L.z*t)-(h+3+L.y*t);s=fminf(s,1-ss(0,t*.03f+4,dh));if(s<=0)break;}shd[j*MN+i]=s;float a=0;for(int k=0;k<8;k++){float an=k*.785f,m=0;for(float t=20;t<500;t*=1.5f)m=fmaxf(m,(hs(x+cosf(an)*t,z+sinf(an)*t)-h)/t);a+=1-m/sqrtf(1+m*m);}aoM[j*MN+i]=a/8;}
 float*acc=calloc(W*Hh*4,4);
#pragma omp parallel for schedule(dynamic,8)
 for(int i=0;i<W;i++)for(int k=0;k<SS;k++){float az=A0+(A1-A0)*(i+(k+.5f)/SS)/W;float ca=cosf(az),sa=sinf(az);float top=-.002f;int pj=0;
  for(float t=d0+30;t<d0+11000;t+=2.0f+t*.0009f){float x=ca*t-d0,z=sa*t;if(x<0)continue;float h=hs(x,z);if(h<=.5f)continue;
   float can=fbm(x/14,z/14,1<<20,4,900);float hh=h+can*9*ss(2,40,h);float e=atanf((hh-2)/t);if(e<=top)continue;int j1=e/E1*Hh;if(j1>=Hh)j1=Hh-1;if(j1<pj){top=e;continue;}
   float dd=CELL*.8f;float gx=(hs(x+dd,z)-hs(x-dd,z))/(2*dd),gz=(hs(x,z+dd)-hs(x,z-dd))/(2*dd);float slope=sqrtf(gx*gx+gz*gz);
   float c2=fbm((x+4)/14,z/14,1<<20,4,900),c3=fbm(x/14,(z+4)/14,1<<20,4,900);V n=norm(v(-gx-(c2-can)*2.f,1,-gz-(c3-can)*2.f));
   int mi=cl(x/CELL,0,MN-1),mj=cl(z/CELL+MN/2,0,MN-1);float s=shd[mj*MN+mi],ao=aoM[mj*MN+mi];
   float va=fbm(x/160,z/160,4096,4,950);V g1=style?v(.045,.068,.024):v(.036,.070,.018),g2=style?v(.09,.108,.038):v(.075,.115,.03);V alb=mixv(g1,g2,ss(-.35,.45,va+can*.5f));alb=mul(alb,.75f+.7f*cl(can+.4f,0,1));
   float rk=ss(style?1.2:2.0,style?2.0:3.3,slope+va*.7f+can*.4f);alb=mixv(alb,style?v(.13,.08,.05):v(.055,.048,.038),rk*.8f);
   float nl=fmaxf(0,dot(n,L));V c=mulv(alb,add(mul(sun,nl*s*1.25f),mul(amb,(.45f+.55f*n.y)*ao*1.15f)));
   float fo=1-expf(-t/(style?12000.f:10500.f));c=mixv(c,mul(hor,.86f),fo);
   float cw=0;if(0){cw=ss(850,1500,h+280*fbm(x/900,z/900,4096,4,33))*ss(-.15,.45,fbm(x/500+h/300,z/500,4096,5,44)+.05f);c=mixv(c,mul(add(mul(sun,.5f),mul(amb,.9f)),1.f),cw*.85f);}
   for(int j=pj;j<=j1;j++){float*q=acc+4*(j*W+i);q[0]+=c.x;q[1]+=c.y;q[2]+=c.z;q[3]+=1;}pj=j1+1;top=e;if(pj>=Hh)break;}}
 uint8_t*o=malloc(W*Hh*4);
#pragma omp parallel for
 for(int j=0;j<Hh;j++)for(int i=0;i<W;i++){float*q=acc+4*(j*W+i);uint8_t*r=o+4*((Hh-1-j)*W+i);float a=q[3]/SS;float s=a>0?1/q[3]:0;V c=v(q[0]*s,q[1]*s,q[2]*s);if(a==0)c=mul(hor,.6f);
  if(!style){ /* cloud caught on the summits, drawn in front of ridge and sky */ float x=i/210.f,y=j/95.f;float wx=.5f*fbm(x*1.3f+7,y*1.3f,4096,3,610);float n=fbm(x+wx,y*1.1f,4096,6,620),n2=fbm(x+wx+.10f*L.z,y*1.1f+.16f,4096,6,620);float band=ss(215,330,j+70*gn(x*.7f,3,4096,630))*ss(560,400,j)*ss(250,900,i)*ss(3850,3200,i);float d=ss(.02,.42,n+.52f*band-.30f)*band;float li=cl(.62f+1.1f*(n-n2),.25,1.15);V k=mixv(add(mul(sun,.40f*li),mul(amb,.8f)),mul(hor,.9f),.25f);float A2=d*.93f;float na=A2+a*(1-A2);if(na>0)c=mul(add(mul(k,A2),mul(c,a*(1-A2))),1/na);a=na;}
  r[0]=enc(c.x/2);r[1]=enc(c.y/2);r[2]=enc(c.z/2);r[3]=a*255;}
 char b[99];sprintf(b,"%s.raw",nm);save(b,o,W*Hh*4);}
int main(int c,char**a){int only=c>1?atoi(a[1]):0;if(!only||only==3){foam();reef();}mkvol();
 // azimuth: 0 = toward shore (+x), 90 = +z (surfer's right), 180 = out to sea
 if(!only||only==1){sky("sky_tahiti",-128,41,.40,1.12);sky("sky_oahu",150,17,.38,1.3);}
 if(!only||only==2){erode(24,0);pano("mtn_tahiti",-128,41,v(.55,.66,.80),v(2.4,2.2,1.9),v(.22,.36,.62),0,900);free(hf);
 erode(6,1);pano("mtn_oahu",150,17,v(.85,.72,.62),v(2.2,1.6,1.05),v(.34,.42,.56),1,900);}return 0;}
