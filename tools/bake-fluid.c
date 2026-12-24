// 3D liquid simulation (FLIP on a staggered grid) of a pitching lip landing in the trough and turning into a bore.
// Works in the frame that travels with the wave. Units: wave height = 1, gravity = 1. z (along the crest) is periodic.
//   gcc -O3 -march=native -ffast-math -fopenmp bake-fluid.c -o bake-fluid -lm && ./bake-fluid out.raw [cells per wave height]
// Output is read by bake-fluid.py, which turns it into the splash volume and droplet tracks used by the game.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <omp.h>
#define X0 .30f
#define Y0 -.30f
#define LX 3.0f
#define LY 2.1f
#define LZ 1.5f
#define C 1.296f
static int NX,NY,NZ,NXY; static float dx,idx; static long NC;
typedef struct{float x,y,z,u,v,w;unsigned id;}P;
static P*pt;static long np=0,cap;static unsigned nid=1;
static float*U,*V,*W,*U0,*V0,*W0,*wu,*wv,*ww,*rho;static unsigned char*fl;
#define IX(i,j,k) ((i)+(NX+1)*((j)+(long)(NY+1)*(k)))
static inline int wz(int k){return k<0?k+NZ:k>=NZ?k-NZ:k;}
static unsigned rs=12345;static inline float rnd(){rs^=rs<<13;rs^=rs>>17;rs^=rs<<5;return (rs>>8)*(1.f/16777216.f);}
static float nz(float z,float t,int s){float a=0;for(int k=1;k<=7;k++)a+=sinf(2*(float)M_PI*k*z/LZ+k*k*1.7f+s*2.3f*k+t*(1.1f+.8f*k)*((k&1)?1:-1))/powf(k,.65f);return a*.42f;}
static void add(float x,float y,float z,float u,float v,float w){if(np>=cap)return;z-=LZ*floorf(z/LZ);pt[np++]=(P){x,y,z,u,v,w,nid++};}
static inline float samp(const float*f,float x,float y,float z,int mx,int my){int i=(int)x,j=(int)y;if(x<0){x=0;i=0;}if(y<0){y=0;j=0;}if(i>mx-2){i=mx-2;if(x>mx-1)x=mx-1;}if(j>my-2){j=my-2;if(y>my-1)y=my-1;}float fk=floorf(z);int k=(int)fk;float a=x-i,b=y-j,c=z-fk;k=wz(k);int k1=wz(k+1);
 #define Q(ii,jj,kk) f[IX(ii,jj,kk)]
 return (1-c)*((1-b)*((1-a)*Q(i,j,k)+a*Q(i+1,j,k))+b*((1-a)*Q(i,j+1,k)+a*Q(i+1,j+1,k)))+c*((1-b)*((1-a)*Q(i,j,k1)+a*Q(i+1,j,k1))+b*((1-a)*Q(i,j+1,k1)+a*Q(i+1,j+1,k1)));}
static inline void splat(float*f,float*w,float x,float y,float z,float v,int mx,int my){int i=(int)x,j=(int)y;if(x<0){x=0;i=0;}if(y<0){y=0;j=0;}if(i>mx-2){i=mx-2;if(x>mx-1)x=mx-1;}if(j>my-2){j=my-2;if(y>my-1)y=my-1;}float fk=floorf(z);int k=(int)fk;float a=x-i,b=y-j,c=z-fk;k=wz(k);int k1=wz(k+1);
 #define S(ii,jj,kk,q) {long o=IX(ii,jj,kk);float g=q;f[o]+=g*v;w[o]+=g;}
 S(i,j,k,(1-a)*(1-b)*(1-c)) S(i+1,j,k,a*(1-b)*(1-c)) S(i,j+1,k,(1-a)*b*(1-c)) S(i+1,j+1,k,a*b*(1-c)) S(i,j,k1,(1-a)*(1-b)*c) S(i+1,j,k1,a*(1-b)*c) S(i,j+1,k1,(1-a)*b*c) S(i+1,j+1,k1,a*b*c)}
static inline void vel(const float*u,const float*v,const float*w,float px,float py,float pz,float*o){float x=(px-X0)*idx,y=(py-Y0)*idx,z=pz*idx;o[0]=samp(u,x,y-.5f,z-.5f,NX+1,NY);o[1]=samp(v,x-.5f,y,z-.5f,NX,NY+1);o[2]=samp(w,x-.5f,y-.5f,z,NX,NY);}
static int cmpbuf;static P*tmp;static long*cnt;
static void sortp(){memset(cnt,0,sizeof(long)*(NC+1));
 #define CELL(p) ({int i=(int)(((p).x-X0)*idx),j=(int)(((p).y-Y0)*idx),k=wz((int)((p).z*idx));i=i<0?0:i>NX-1?NX-1:i;j=j<0?0:j>NY-1?NY-1:j;(long)k*NX*NY+(long)j*NX+i;})
 for(long n=0;n<np;n++)cnt[CELL(pt[n])+1]++;for(long c=0;c<NC;c++)cnt[c+1]+=cnt[c];for(long n=0;n<np;n++)tmp[cnt[CELL(pt[n])]++]=pt[n];P*t=pt;pt=tmp;tmp=t;}
static float*pr,*r_,*d_,*q_,*z_,*dg;static int*nb;static long*cl;static int*ci;static long nf;
int main(int ac,char**av){
 int res=ac>2?atoi(av[2]):56;dx=1.f/res;idx=res;NX=(int)(LX*res+.5f);NY=(int)(LY*res+.5f);NZ=(int)(LZ*res+.5f);NC=(long)NX*NY*NZ;long NG=(long)(NX+1)*(NY+1)*NZ;omp_set_num_threads(2);
 cap=(long)(2.6*8*res*res*res);pt=malloc(cap*sizeof(P));tmp=malloc(cap*sizeof(P));cnt=malloc((NC+2)*sizeof(long));
 #define AL(a) a=calloc(NG,4)
 AL(U);AL(V);AL(W);AL(U0);AL(V0);AL(W0);AL(wu);AL(wv);AL(ww);AL(rho);float*U1,*V1,*W1,*wu1,*wv1,*ww1;AL(U1);AL(V1);AL(W1);AL(wu1);AL(wv1);AL(ww1);fl=calloc(NC,1);
 pr=calloc(NC,4);r_=malloc(NC*4);d_=malloc(NC*4);q_=malloc(NC*4);z_=malloc(NC*4);dg=malloc(NC*4);nb=malloc(NC*24);cl=malloc(NC*8);ci=malloc(NC*4);float*xs=malloc(NC*4);
 float h=dx*.5f;for(float x=X0+h/2;x<X0+LX;x+=h)for(float y=Y0+h/2;y<0;y+=h)for(float z=h/2;z<LZ;z+=h)add(x+h*(rnd()-.5f)*.9f,y+h*(rnd()-.5f)*.9f,z+h*(rnd()-.5f)*.9f,-C,0,0);
 FILE*fo=fopen(av[1],"wb");int hd[8]={NX,NY,NZ,res,0,0,0,0};fwrite(hd,4,8,fo);
 float t=0,tend=ac>3?atof(av[3]):8.6f,tf=.45f,fdt=.0625f,infl=0,jetd=0;int frame=0,step=0;double T0=omp_get_wtime();
 while(t<tend){float vm=1.6f;for(long n=0;n<np;n+=7){float a=fabsf(pt[n].u),b=fabsf(pt[n].v);if(a>vm)vm=a;if(b>vm)vm=b;}if(vm>3.2f)vm=3.2f;float dt=1.7f*dx/vm;int rec=0;if(t+dt>=tf){dt=tf-t+1e-5f;rec=1;}
  // --- sources: calm water streaming in from the beach side, and the lip pouring in from above
  infl+=C*dt;while(infl>h){infl-=h;for(float y=Y0+h/2;y<0;y+=h)for(float z=h/2;z<LZ;z+=h)add(X0+LX-h*rnd(),y+h*(rnd()-.5f)*.9f,z+h*(rnd()-.5f)*.9f,-C,0,0);}
  float on=t<1.75f?1:t<2.5f?1-(t-1.75f)/.75f:0;if(on>0){float vj=.92f;jetd+=vj*dt;while(jetd>h){jetd-=h;for(float z=h/2;z<LZ;z+=h){float n1=nz(z,t*1.3f,0),n2=nz(z,t*1.9f,3),th=.125f*(1+.70f*n1)*on+.01f;if(t<.10f+.07f*n2)continue;for(float s=0;s<th;s+=h)add(.70f+.05f*n2+s-.4f*(1-on)*.3f+h*(rnd()-.5f),.56f-jetd+h*(rnd()-.5f)*.9f,z+h*(rnd()-.5f)*.9f,.86f+.10f*n2+.04f*(rnd()-.5f),-vj*(1+.08f*n1)+.04f*(rnd()-.5f),.10f*nz(z,t,5));}}}
  // --- particles to grid
  sortp();
  #define Z(a) memset(a,0,NG*4)
  Z(U);Z(V);Z(W);Z(wu);Z(wv);Z(ww);Z(U1);Z(V1);Z(W1);Z(wu1);Z(wv1);Z(ww1);Z(rho);memset(fl,0,NC);
  #pragma omp parallel sections
  {
  #pragma omp section
  {for(long n=0;n<np/2;n++){P*p=pt+n;float x=(p->x-X0)*idx,y=(p->y-Y0)*idx,z=p->z*idx;splat(U,wu,x,y-.5f,z-.5f,p->u,NX+1,NY);splat(V,wv,x-.5f,y,z-.5f,p->v,NX,NY+1);splat(W,ww,x-.5f,y-.5f,z,p->w,NX,NY);}}
  #pragma omp section
  {for(long n=np/2;n<np;n++){P*p=pt+n;float x=(p->x-X0)*idx,y=(p->y-Y0)*idx,z=p->z*idx;splat(U1,wu1,x,y-.5f,z-.5f,p->u,NX+1,NY);splat(V1,wv1,x-.5f,y,z-.5f,p->v,NX,NY+1);splat(W1,ww1,x-.5f,y-.5f,z,p->w,NX,NY);}}
  }
  #pragma omp parallel for
  for(long n=0;n<NG;n++){float a=wu[n]+wu1[n];U[n]=a>1e-6f?(U[n]+U1[n])/a:0;wu[n]=a;a=wv[n]+wv1[n];V[n]=a>1e-6f?(V[n]+V1[n])/a:0;wv[n]=a;a=ww[n]+ww1[n];W[n]=a>1e-6f?(W[n]+W1[n])/a:0;ww[n]=a;}
  memcpy(U0,U,NG*4);memcpy(V0,V,NG*4);memcpy(W0,W,NG*4);
  for(long n=0;n<np;n++)fl[CELL(pt[n])]<250?fl[CELL(pt[n])]++:0;
  #pragma omp parallel for
  for(long n=0;n<NG;n++)if(wv[n]>1e-6f)V[n]-=dt;
  // walls: floor; beach side feeds at -C; wave side drains up the face early on, then backs up into a bore
  float back=t<1.2f?0:t<2.2f?(t-1.2f):1;
  for(int k=0;k<NZ;k++){for(int i=0;i<=NX;i++){V[IX(i,0,k)]=0;}for(int j=0;j<NY;j++){float y=Y0+(j+.5f)*dx;U[IX(NX,j,k)]=-C;U[IX(0,j,k)]=-C*(1-back)-.45f*back;(void)y;}}
  // --- pressure
  nf=0;for(long c=0;c<NC;c++){ci[c]=-1;if(fl[c]){ci[c]=nf;cl[nf++]=c;}}
  double r2=0;
  #pragma omp parallel for reduction(+:r2)
  for(long m=0;m<nf;m++){long c=cl[m];int i=c%NX,j=(c/NX)%NY,k=c/((long)NX*NY);float dv=(U[IX(i+1,j,k)]-U[IX(i,j,k)]+V[IX(i,j+1,k)]-V[IX(i,j,k)]+W[IX(i,j,wz(k+1))]-W[IX(i,j,k)]);if(fl[c]>9)dv-=.06f*dx/dt*(fl[c]/8.f-1);int*b=nb+m*6;float g=0;
   #define N(q,cond,cc) if(cond){g+=1;b[q]=ci[cc];}else b[q]=-1;
   N(0,i>0,c-1) N(1,i<NX-1,c+1) N(2,j>0,c-NX) N(3,j<NY-1,c+NX) N(4,1,(long)wz(k-1)*NX*NY+(long)j*NX+i) N(5,1,(long)wz(k+1)*NX*NY+(long)j*NX+i) if(j==NY-1)g+=1;
   dg[m]=1/g;xs[m]=pr[c];r_[m]=-dv;r2+=dv*dv;}
  #pragma omp parallel for
  for(long m=0;m<nf;m++){int*b=nb+m*6;float s=xs[m]/dg[m];for(int q=0;q<6;q++)if(b[q]>=0)s-=xs[b[q]];r_[m]-=s;z_[m]=r_[m]*dg[m];d_[m]=z_[m];}
  double rz=0;for(long m=0;m<nf;m++)rz+=r_[m]*z_[m];int it=0;for(;it<140;it++){double dq=0;
   #pragma omp parallel for reduction(+:dq)
   for(long m=0;m<nf;m++){int*b=nb+m*6;float s=d_[m]/dg[m];for(int q=0;q<6;q++)if(b[q]>=0)s-=d_[b[q]];q_[m]=s;dq+=s*d_[m];}
   if(dq<=1e-20)break;float al=rz/dq;double rn=0,rm=0;
   #pragma omp parallel for reduction(+:rn,rm)
   for(long m=0;m<nf;m++){xs[m]+=al*d_[m];r_[m]-=al*q_[m];z_[m]=r_[m]*dg[m];rn+=r_[m]*z_[m];rm+=r_[m]*r_[m];}
   if(rm<1e-5*r2+1e-9)break;float be=rn/rz;rz=rn;
   #pragma omp parallel for
   for(long m=0;m<nf;m++)d_[m]=z_[m]+be*d_[m];}
  memset(pr,0,NC*4);for(long m=0;m<nf;m++)pr[cl[m]]=xs[m];
  #pragma omp parallel for
  for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){long c=(long)k*NX*NY+(long)j*NX+i,ck=(long)wz(k-1)*NX*NY+(long)j*NX+i;if(i>0&&(fl[c]||fl[c-1]))U[IX(i,j,k)]-=pr[c]-pr[c-1];if(j>0&&(fl[c]||fl[c-NX]))V[IX(i,j,k)]-=pr[c]-pr[c-NX];if(fl[c]||fl[ck])W[IX(i,j,k)]-=pr[c]-pr[ck];}
  // --- grid to particles, and move them. Lone droplets fly free of the grid
  long keep=0;int st=step;
  #pragma omp parallel for schedule(static)
  for(long n=0;n<np;n++){P*p=pt+n;float a[3],b[3];vel(U,V,W,p->x,p->y,p->z,a);vel(U0,V0,W0,p->x,p->y,p->z,b);long c=CELL(*p);int j=(c/NX)%NY;int m=fl[c]+(j>0?fl[c-NX]:8)+(j<NY-1?fl[c+NX]:0);const float f=.985f;
   if(m<=5){p->v-=dt;p->u+=dt*-.05f*(p->u+C*.2f);}else{p->u=f*(p->u+a[0]-b[0])+(1-f)*a[0];p->v=f*(p->v+a[1]-b[1])+(1-f)*a[1];p->w=f*(p->w+a[2]-b[2])+(1-f)*a[2];}
   float mu=m<=5?p->u:a[0],mv=m<=5?p->v:a[1],mw=m<=5?p->w:a[2];p->x+=mu*dt;p->y+=mv*dt;p->z+=mw*dt;if(p->y<Y0+.001f){p->y=Y0+.001f+dx*.1f;if(p->v<0)p->v=0;}if(p->x>X0+LX){p->x=X0+LX-1e-3f;}p->z-=LZ*floorf(p->z/LZ);}
  for(long n=0;n<np;n++)if(pt[n].x>X0+1e-4f&&pt[n].y<Y0+LY-1e-3f&&pt[n].y>Y0-1)pt[keep++]=pt[n];np=keep;(void)st;
  t+=dt;step++;
  if(rec){ // density volume, then every fourth droplet that is clear of the solid water
   sortp();float*vol=calloc(NC,4);for(long n=0;n<np;n++)vol[CELL(pt[n])]+=1/8.f;unsigned char*o=malloc(NC);for(long c=0;c<NC;c++){float v=vol[c]*160;o[c]=v>255?255:v;}fwrite(&t,4,1,fo);fwrite(o,1,NC,fo);
   long*ns=calloc(1,8),pos=0;fpos_t fp;(void)pos;fgetpos(fo,&fp);fwrite(ns,8,1,fo);long cn=0;for(long n=0;n<np;n++){if(pt[n].id&3)continue;if(pt[n].y<-.02f)continue;long c=CELL(pt[n]);int i=c%NX,j=(c/NX)%NY,k=c/((long)NX*NY);float s=0;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int d=-1;d<2;d++){int ii=i+a,jj=j+b;if(ii<0||ii>=NX||jj<0||jj>=NY)continue;s+=vol[(long)wz(k+d)*NX*NY+(long)jj*NX+ii];}if(s>27*.52f)continue;float q[6]={pt[n].x,pt[n].y,pt[n].z,s/27,0,0};unsigned id=pt[n].id;fwrite(&id,4,1,fo);fwrite(q,4,4,fo);cn++;}
   fsetpos(fo,&fp);fwrite(&cn,8,1,fo);fseek(fo,0,SEEK_END);free(vol);free(o);free(ns);frame++;tf+=fdt;if(frame%8==1)fprintf(stderr,"frame %d t=%.2f np=%ld fluid=%ld it=%d dt=%.4f spray=%ld %.0fs\n",frame,t,np,nf,it,dt,cn,omp_get_wtime()-T0);}
 }
 fclose(fo);fprintf(stderr,"frames %d\n",frame);return 0;}
