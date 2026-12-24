// Whitewater relief, flow-marbled foam lace, and lit splash flipbooks. gcc -O3 -march=native -ffast-math -fopenmp bake-foam.c -lm
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
static inline float cl(float x,float a,float b){return x<a?a:x>b?b:x;} static inline float ss(float a,float b,float x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);} static inline float mix(float a,float b,float t){return a+(b-a)*t;}
static inline uint32_t H(uint32_t x){x^=x>>16;x*=0x7feb352d;x^=x>>15;x*=0x846ca68b;x^=x>>16;return x;}
static inline float h3(int x,int y,int s){return (H(x*73856093u^H(y*19349663u^s*83492791u))&0xffffff)/16777216.f;}
static inline int md(int a,int m){a%=m;return a<0?a+m:a;}
static float gn(float x,float y,int P,int s){int X=floorf(x),Y=floorf(y);float fx=x-X,fy=y-Y,u=fx*fx*fx*(fx*(fx*6-15)+10),w=fy*fy*fy*(fy*(fy*6-15)+10),r[4];for(int k=0;k<4;k++){int i=k&1,j=k>>1;float a=6.28318f*h3(md(X+i,P),md(Y+j,P),s);r[k]=cosf(a)*(fx-i)+sinf(a)*(fy-j);}return 1.5f*mix(mix(r[0],r[1],u),mix(r[2],r[3],u),w);}
static float fbm(float x,float y,int P,int o,int s){float a=.5,r=0;for(int i=0;i<o;i++){r+=a*gn(x,y,P,s+i);x*=2;y*=2;P*=2;a*=.5;}return r;}
static void wor(float x,float y,int P,int s,float*F1,float*F2){int X=floorf(x),Y=floorf(y);float a=9,b=9;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){int cx=md(X+i,P),cy=md(Y+j,P);float dx=X+i+h3(cx,cy,s)-x,dy=Y+j+h3(cx,cy,s+7)-y,q=dx*dx+dy*dy;if(q<a){b=a;a=q;}else if(q<b)b=q;}*F1=sqrtf(a);*F2=sqrtf(b);}
static void save(const char*n,void*d,size_t s){FILE*f=fopen(n,"wb");fwrite(d,1,s,f);fclose(f);}
static void curl(float*x,float*y,float st,int f0,int oct,int s){float e=.0015f,vx=0,vy=0,a=1;int f=f0;for(int o=0;o<oct;o++){vx+=a*(gn(*x*f,(*y+e)*f,f,s+o)-gn(*x*f,(*y-e)*f,f,s+o))/(2*e*f);vy-=a*(gn((*x+e)*f,*y*f,f,s+o)-gn((*x-e)*f,*y*f,f,s+o))/(2*e*f);a*=.62f;f*=2;}*x+=vx*st;*y+=vy*st;}
#define N 1024
static float ht[N*N],bl[N*N],tp[N*N];
static void blur(float*src,float*dst,int r){static float t[N*N];memcpy(dst,src,sizeof(ht));for(int it=0;it<2;it++){
#pragma omp parallel for
 for(int j=0;j<N;j++){float s=0;for(int i=-r;i<=r;i++)s+=dst[j*N+md(i,N)];for(int i=0;i<N;i++){t[j*N+i]=s/(2*r+1);s+=dst[j*N+md(i+r+1,N)]-dst[j*N+md(i-r,N)];}}
#pragma omp parallel for
 for(int i=0;i<N;i++){float s=0;for(int j=-r;j<=r;j++)s+=t[md(j,N)*N+i];for(int j=0;j<N;j++){dst[j*N+i]=s/(2*r+1);s+=t[md(j+r+1,N)*N+i]-t[md(j-r,N)*N+i];}}}}
static void whitewater(){
#pragma omp parallel for schedule(dynamic,8)
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){float x=(i+.5f)/N,y=(j+.5f)/N,X=x,Y=y;for(int k=0;k<2;k++)curl(&X,&Y,.0026f,4,2,40);float h=0,a=.46f,ca=1;int P=7;
  for(int o=0;o<6;o++){float f1,f2;wor(X*P,Y*P,P,100+o*11,&f1,&f2);float dome=sqrtf(cl(1-f1*f1*1.25f,0,1));float torn=1-fabsf(gn(X*P*1.3f,Y*P*1.3f,P*13/10>0?P*13/10:1,300+o));(void)torn;h+=a*ca*mix(dome,cl(f2-f1,0,1)*1.2f,.12f);ca*=mix(1,.25f+.85f*dome,.6f);a*=.60f;P=P*2+1;X+=.55f/P*gn(x*P,y*P,P,60+o);Y+=.55f/P*gn(x*P,y*P,P,80+o);}
  h+=.20f*fbm(X*4,Y*4,4,4,500);ht[j*N+i]=h;}
 float mn=9,mx=-9;for(int i=0;i<N*N;i++){mn=fminf(mn,ht[i]);mx=fmaxf(mx,ht[i]);}for(int i=0;i<N*N;i++)ht[i]=(ht[i]-mn)/(mx-mn);
 static float ao[N*N];memset(ao,0,sizeof ao);int R[4]={3,8,22,60};float w[4]={1.6f,1.8f,1.8f,1.5f};for(int k=0;k<4;k++){blur(ht,bl,R[k]);for(int i=0;i<N*N;i++)ao[i]+=w[k]*fmaxf(0,bl[i]-ht[i]-.004f);}
 uint8_t*o=malloc(N*N*4);for(int j=0;j<N;j++)for(int i=0;i<N;i++){int q=j*N+i;float s=26,gx=(ht[j*N+md(i+1,N)]-ht[j*N+md(i-1,N)])*s,gy=(ht[md(j+1,N)*N+i]-ht[md(j-1,N)*N+i])*s;float l=1/sqrtf(1+gx*gx+gy*gy);o[4*q]=127.5f-127*gx*l;o[4*q+1]=127.5f+127*gy*l;o[4*q+2]=ht[q]*255;o[4*q+3]=255*expf(-ao[q]*4.2f);}
 save("/tmp/whitewater.raw",o,N*N*4);free(o);}
static void lace(){uint8_t*o=malloc(N*N*3);static float A[N*N],B[N*N];
#pragma omp parallel for schedule(dynamic,8)
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){float x=(i+.5f)/N,y=(j+.5f)/N,X=x,Y=y;for(int k=0;k<34;k++)curl(&X,&Y,.0034f,3,4,10);float a,b;
  wor(X*9,Y*9,9,3,&a,&b);float e1=b-a;wor(X*21,Y*21,21,5,&a,&b);float e2=b-a;wor(X*49,Y*49,49,9,&a,&b);float e3=b-a;wor(X*107,Y*107,107,12,&a,&b);float e4=b-a;
  float d=.40f*powf(cl(e1*1.35f,0,1),.55f)+.28f*powf(cl(e2*1.35f,0,1),.55f)+.20f*powf(cl(e3*1.3f,0,1),.6f)+.12f*powf(cl(e4*1.3f,0,1),.6f);A[j*N+i]=1-d+.62f*fbm(X*4,Y*4,4,5,51);
  X=x;Y=y;for(int k=0;k<20;k++)curl(&X,&Y,.0026f,6,3,210);wor(X*16,Y*16,16,23,&a,&b);e1=b-a;wor(X*38,Y*38,38,25,&a,&b);e2=b-a;wor(X*90,Y*90,90,29,&a,&b);e3=b-a;B[j*N+i]=1-(.48f*powf(cl(e1*1.4f,0,1),.6f)+.32f*powf(cl(e2*1.4f,0,1),.6f)+.20f*powf(cl(e3*1.4f,0,1),.6f))+.45f*fbm(X*7,Y*7,7,4,151);
  wor(x*150,y*150,150,15,&a,&b);float bb=cl(1.15f-a*1.35f,0,1)*(.4f+.6f*h3((int)(x*150),(int)(y*150),2));o[3*(j*N+i)+2]=bb*255;}
 /* equalise so a coverage value c means "c of the surface is foam" */
 for(int ch=0;ch<2;ch++){float*F=ch?B:A;int*hist=calloc(4096,4);float mn=9,mx=-9;for(int i=0;i<N*N;i++){mn=fminf(mn,F[i]);mx=fmaxf(mx,F[i]);}for(int i=0;i<N*N;i++)hist[(int)((F[i]-mn)/(mx-mn)*4095)]++;for(int i=1;i<4096;i++)hist[i]+=hist[i-1];for(int i=0;i<N*N;i++)o[3*i+ch]=255.f*hist[(int)((F[i]-mn)/(mx-mn)*4095)]/(N*N);}
 save("/tmp/lace.raw",o,N*N*3);free(o);}
/* ---- splash flipbooks: droplets thrown as jets, light marched through the cloud ---- */
#define CS 256
#define GD 96
typedef struct{float x,y,z,vx,vy,vz,m,r;}Pt;
static float rn(uint32_t*s){*s=H(*s+0x9e3779b9u);return (*s&0xffffff)/16777216.f;} static float gs(uint32_t*s){return sqrtf(-2*logf(rn(s)+1e-7f))*cosf(6.28318f*rn(s));}
static void book(uint8_t*at,int r0,int type,uint32_t seed){int NP=type==2?26000:type==3?5200:60000;Pt*p=malloc(sizeof(Pt)*NP);int nj=type==0?46:type==1?60:type==2?22:70;float jd[80][6];uint32_t s=seed;
 for(int j=0;j<nj;j++){float a=6.28318f*rn(&s),sp=type==1?.75f:.62f,c=type==1?(rn(&s)-.5f)*1.9f:gs(&s)*.62f;jd[j][0]=type==1?c*.95f+gs(&s)*.25f:sinf(c)*1.15f+gs(&s)*.12f;jd[j][1]=(type==1?.32f+1.05f*rn(&s)*rn(&s)+.15f:fabsf(cosf(c))*(.38f+1.0f*rn(&s)));jd[j][2]=gs(&s)*.30f;jd[j][3]=.03f+.16f*rn(&s)*rn(&s);jd[j][4]=(rn(&s)-.5f)*(type==1?1.25f:.55f);jd[j][5]=rn(&s);(void)a;(void)sp;}
 for(int i=0;i<NP;i++){int j=rn(&s)*nj;float*d=jd[j];Pt*q=p+i;float k=powf(rn(&s),.55f);if(type==2){float sc=.05f+.15f*d[5],a=gs(&s)*sc,b=gs(&s)*sc*.8f,c=gs(&s)*sc;q->x=a+d[0]*.42f;q->y=.46f+b+(d[4])*.85f;q->z=c;q->vx=.16f*d[0]+gs(&s)*.05f;q->vy=.10f+gs(&s)*.05f;q->vz=gs(&s)*.05f;q->m=.8f;q->r=1;}
  else if(type==3){q->x=gs(&s)*.05f+d[4]*.5f;q->y=.36f+gs(&s)*.05f;q->z=gs(&s)*.05f;float w=.55f+.9f*k;q->vx=(d[0]*1.3f+gs(&s)*.05f)*w;q->vy=(d[1]*.95f-.15f+gs(&s)*.05f)*w;q->vz=d[2]*w;q->m=1;q->r=rn(&s);}
  else{q->x=d[4]+gs(&s)*.022f;q->y=.015f+rn(&s)*.03f;q->z=gs(&s)*.05f;float w=k*1.65f*(.6f+.4f*d[5]);int loose=rn(&s)<.34f;if(loose){q->x+=gs(&s)*.12f;w*=.72f;}q->vx=(d[0]+gs(&s)*d[3])*w*.72f;q->vy=(d[1]+gs(&s)*d[3])*w;q->vz=(d[2]+gs(&s)*d[3])*w;if(loose){q->vx+=gs(&s)*.30f*k;q->vy+=(gs(&s)*.22f)*k;q->vz+=gs(&s)*.2f*k;}q->m=1;q->r=rn(&s);}}
 float*D=malloc(4*GD*GD*GD),*LT=malloc(4*GD*GD*GD),*LR=malloc(4*GD*GD*GD),*LL=malloc(4*GD*GD*GD);float*sa=malloc(4*CS*CS),*st=malloc(4*CS*CS),*sr=malloc(4*CS*CS),*sl=malloc(4*CS*CS);
 #define IX(a,b,c) (((c)*GD+(b))*GD+(a))
 for(int f=0;f<16;f++){float t=(f+.6f)/16*(type==2?1.4f:1.0f);memset(D,0,4*GD*GD*GD);float rad=type==2?1.5f+f*.42f:type==3?.55f:.8f+f*.20f;
  static float X[60000],Y[60000],Z[60000];
  for(int i=0;i<NP;i++){Pt*q=p+i;float dr=type==3?.35f:type==2?1.2f:.9f+1.4f*(1-q->r);float e=(1-expf(-dr*t))/dr;float g=type==2?.10f:type==3?1.55f:1.75f;X[i]=q->x+q->vx*e;Y[i]=q->y+q->vy*e-.5f*g*t*t*(type<2?.55f+.45f*q->r:1);Z[i]=q->z+q->vz*e;if(type!=2){float n=.17f*t;X[i]+=n*gn(q->x*9+X[i]*5,Y[i]*5+t*2,4096,900);Y[i]+=n*gn(X[i]*6+9,Y[i]*6,4096,901);}else{for(int h=0;h<3;h++){float fq=3.f*(1<<h),am=(.06f+.12f*t)/(1<<h);X[i]+=am*gn(X[i]*fq,Y[i]*fq+Z[i]*3,4096,910+h);Y[i]+=am*gn(X[i]*fq+7,Y[i]*fq+Z[i]*3,4096,920+h);}}
   int a=(X[i]*.5f+.5f)*GD,b=Y[i]*GD,c=(Z[i]*.5f+.5f)*GD;if(a>=1&&b>=1&&c>=1&&a<GD-1&&b<GD-1&&c<GD-1)D[IX(a,b,c)]+=q->m;}
  /* smooth the grid once */float*T=LT;for(int c=1;c<GD-1;c++)for(int b=1;b<GD-1;b++)for(int a=1;a<GD-1;a++)T[IX(a,b,c)]=.4f*D[IX(a,b,c)]+.1f*(D[IX(a-1,b,c)]+D[IX(a+1,b,c)]+D[IX(a,b-1,c)]+D[IX(a,b+1,c)]+D[IX(a,b,c-1)]+D[IX(a,b,c+1)]);memcpy(D,T,4*GD*GD*GD);if(type==2)for(int it=0;it<5;it++){for(int c=1;c<GD-1;c++)for(int b=1;b<GD-1;b++)for(int a=1;a<GD-1;a++)T[IX(a,b,c)]=.28f*D[IX(a,b,c)]+.12f*(D[IX(a-1,b,c)]+D[IX(a+1,b,c)]+D[IX(a,b-1,c)]+D[IX(a,b+1,c)]+D[IX(a,b,c-1)]+D[IX(a,b,c+1)]);memcpy(D,T,4*GD*GD*GD);}
  float ab=type==2?.030f:type==3?.05f:.019f;
  for(int c=0;c<GD;c++)for(int a=0;a<GD;a++){float o=0;for(int b=GD-1;b>=0;b--){LT[IX(a,b,c)]=expf(-o*ab);o+=D[IX(a,b,c)];}}
  for(int c=0;c<GD;c++)for(int b=0;b<GD;b++){float o=0;for(int a=GD-1;a>=0;a--){LR[IX(a,b,c)]=expf(-o*ab);o+=D[IX(a,b,c)];}o=0;for(int a=0;a<GD;a++){LL[IX(a,b,c)]=expf(-o*ab);o+=D[IX(a,b,c)];}}
  for(int it=0;it<(type==2?6:1);it++)for(int q=0;q<3;q++){float*F=q==0?LT:q==1?LR:LL;static float tmp[GD*GD*GD];for(int c=1;c<GD-1;c++)for(int b=1;b<GD-1;b++)for(int a=1;a<GD-1;a++)tmp[IX(a,b,c)]=.2f*(F[IX(a,b,c)]+F[IX(a-1,b,c)]+F[IX(a+1,b,c)]+(q==0?F[IX(a,b,c-1)]+F[IX(a,b,c+1)]:F[IX(a,b-1,c)]+F[IX(a,b+1,c)]));for(int c=1;c<GD-1;c++)for(int b=1;b<GD-1;b++)memcpy(F+IX(1,b,c),tmp+IX(1,b,c),4*(GD-2));}
  memset(sa,0,4*CS*CS);memset(st,0,4*CS*CS);memset(sr,0,4*CS*CS);memset(sl,0,4*CS*CS);
  for(int i=0;i<NP;i++){float r=rad*(type==3?(.5f+1.9f*powf(p[i].r,5)):(type==2?1:.7f+.9f*p[i].r));float px=(X[i]*.47f+.5f)*CS,py=(1-Y[i]*.94f-.03f)*CS;int a=cl((X[i]*.5f+.5f)*GD,0,GD-1),b=cl(Y[i]*GD,0,GD-1),c=cl((Z[i]*.5f+.5f)*GD,0,GD-1);float dep=.55f+.45f*(Z[i]*.5f+.5f);float w=(type==2?.030f:type==3?.85f:.16f)/(1+(type==3?0:f*.09f))*dep;int R=ceilf(r*2.2f);
   if(Y[i]<0&&type<2)continue;float L1=LT[IX(a,b,c)],L2=LR[IX(a,b,c)],L3=LL[IX(a,b,c)];for(int y=(int)py-R;y<=(int)py+R;y++)for(int x=(int)px-R;x<=(int)px+R;x++){if(x<2||y<2||x>=CS-2||y>=CS-2)continue;float q=((x+.5f-px)*(x+.5f-px)+(y+.5f-py)*(y+.5f-py))/(r*r);if(q>4.8f)continue;float g=w*expf(-q);int k=y*CS+x;sa[k]+=g;st[k]+=g*L1;sr[k]+=g*L2;sl[k]+=g*L3;}}
  float fade=1-ss(.80f,1.f,(f+1)/16.f)*.55f;for(int y=0;y<CS;y++)for(int x=0;x<CS;x++){int k=y*CS+x;float a=1-expf(-sa[k]*1.15f);float e=ss(0,.06f,x/(float)CS)*ss(1,.94f,x/(float)CS)*ss(0,.05f,y/(float)CS);if(type<2){float yb=y/(float)CS,xb=fabsf(x/(float)CS-.5f)*2;a*=ss(.975f,.80f+.10f*gn(x*.05f,f*.3f,4096,950),yb)*ss(1.f,.72f,xb);}a*=e*fade;float iw=sa[k]>1e-5f?1/sa[k]:0;int F=r0*8+f;uint8_t*o=at+4*(((F/8)*CS+y)*2048+(F%8)*CS+x);o[0]=255*(iw>0?st[k]*iw:.8f);o[1]=255*(iw>0?sr[k]*iw:.8f);o[2]=255*(iw>0?sl[k]*iw:.8f);o[3]=255*cl(a,0,1);}}
 free(p);free(D);free(LT);free(LR);free(LL);free(sa);free(st);free(sr);free(sl);}
int main(){whitewater();puts("ww");lace();puts("lace");uint8_t*at=calloc(2048*2048,4);book(at,0,0,11);book(at,2,1,77);book(at,4,2,33);book(at,6,3,55);save("/tmp/splash.raw",at,2048*2048*4);return 0;}
