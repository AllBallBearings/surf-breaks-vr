// Boiling whitewater: a looping stack of heights and normals. Billows fold over billows, six sizes deep.
// gcc -O3 -march=native -ffast-math -fopenmp bake-boil.c -o bake-boil -lm && ./bake-boil out.raw   (4x8 cells of 256, RGB)
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
#include <string.h>
#define N 256
#define L 32
static inline float cl(float x,float a,float b){return x<a?a:x>b?b:x;}static inline float ss(float a,float b,float x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static uint32_t s=77;static float rn(){s^=s<<13;s^=s>>17;s^=s<<5;return (s>>8)/16777216.f;}static inline int md(int a){return a&(N-1);}
static uint32_t H(uint32_t x){x^=x>>16;x*=0x7feb352d;x^=x>>15;x*=0x846ca68b;x^=x>>16;return x;}static float hs(int x,int y,int z,int P,int Z){x=((x%P)+P)%P;y=((y%P)+P)%P;z=((z%Z)+Z)%Z;return (H(x*73856093u^H(y*19349663u^H(z*83492791u+5)))&0xffffff)/16777216.f;}
static float vn(float x,float y,float z,int P,int Z){int i=floorf(x),j=floorf(y),k=floorf(z);float a=x-i,b=y-j,c=z-k;a=a*a*(3-2*a);b=b*b*(3-2*b);c=c*c*(3-2*c);float r=0;for(int q=0;q<8;q++){int u=q&1,v=q>>1&1,w=q>>2;r+=(u?a:1-a)*(v?b:1-b)*(w?c:1-c)*hs(i+u,j+v,k+w,P,Z);}return r;}
static float h[L][N*N],l[N*N],wx[N*N],wy[N*N],t1[N*N],bl[N*N],ao[N*N];
static void blur(float*a,float*b,int r){memcpy(b,a,sizeof l);for(int it=0;it<2;it++){for(int j=0;j<N;j++){float q=0;for(int i=-r;i<=r;i++)q+=b[j*N+md(i)];for(int i=0;i<N;i++){t1[j*N+i]=q/(2*r+1);q+=b[j*N+md(i+r+1)]-b[j*N+md(i-r)];}}for(int i=0;i<N;i++){float q=0;for(int j=-r;j<=r;j++)q+=t1[md(j)*N+i];for(int j=0;j<N;j++){b[j*N+i]=q/(2*r+1);q+=t1[md(j+r+1)*N+i]-t1[md(j-r)*N+i];}}}}
static float gn(float x,float y,float z,int P,int Z,int sd){int i=floorf(x),j=floorf(y),k=floorf(z);float a=x-i,b=y-j,c=z-k,u=a*a*a*(a*(a*6-15)+10),v=b*b*b*(b*(b*6-15)+10),w=c*c*(3-2*c),r=0;for(int q=0;q<8;q++){int e=q&1,f=q>>1&1,g=q>>2;float t=6.28318f*hs(i+e+sd*37,j+f,k+g+sd*101,1<<20,1<<20),m=0;(void)m;int ii=((i+e)%P+P)%P,jj=((j+f)%P+P)%P,kk=((k+g)%Z+Z)%Z;t=6.28318f*((H(ii*73856093u^H(jj*19349663u^H(kk*83492791u+sd*977u)))&0xffffff)/16777216.f);float ph=cosf(t*3.1f+1.f)*.5f;r+=(e?u:1-u)*(f?v:1-v)*(g?w:1-w)*(cosf(t)*(a-e)+sinf(t)*(b-f)+ph*(c-g));}return r*1.5f;}
int main(int ac,char**av){
 for(int f=0;f<L;f++){float z=f/(float)L;
  #pragma omp parallel for
  for(int j=0;j<N;j++)for(int i=0;i<N;i++){float x=i/(float)N,y=j/(float)N;float X=x,Y=y;
   for(int k=0;k<3;k++){int F=3<<k;float am=.050f/(1<<k);float a=gn(X*F,Y*F,z*(2+k),F,2+k,11+k),b=gn(X*F+.37f,Y*F+.61f,z*(2+k)+.5f,F,2+k,21+k);X+=a*am;Y+=b*am;}
   float v=0,a=.52f,w=1;int F=4;for(int o=0;o<6;o++){int Z=o<1?2:o<2?3:o<4?4:6;float n=gn(X*F,Y*F,z*Z,F,Z,31+o);float bl=sqrtf(n*n+.0016f)*1.75f;bl=cl(bl,0,1.25f);v+=a*w*bl;w=.30f+.95f*cl(bl,0,1);a*=.60f;F*=2;}
   v+=.30f*(gn(X*3,Y*3,z*2,3,2,71)+.35f);v+=.035f*hs(i,j,f/2,256,1<<20);h[f][j*N+i]=v;}}
 {float mn=9,mx=-9;for(int f=0;f<L;f++)for(int i=0;i<N*N;i++){mn=fminf(mn,h[f][i]);mx=fmaxf(mx,h[f][i]);}for(int f=0;f<L;f++)for(int i=0;i<N*N;i++)h[f][i]=(h[f][i]-mn)/(mx-mn)*1.75f;}
 uint8_t*out=malloc(8*N*4*N*3);for(int f=0;f<L;f++){float*q=h[f];memset(ao,0,sizeof ao);int rr[3]={2,6,18};float w[3]={1.5f,1.4f,1.1f};for(int k=0;k<3;k++){blur(q,bl,rr[k]);for(int i=0;i<N*N;i++)ao[i]+=w[k]*fmaxf(0,bl[i]-q[i]);}
  int cx=f%8,cy=f/8;for(int j=0;j<N;j++)for(int i=0;i<N;i++){int k=j*N+i;float g=7.0f,gx=(q[j*N+md(i+1)]-q[j*N+md(i-1)])*g,gy=(q[md(j+1)*N+i]-q[md(j-1)*N+i])*g,m=1/sqrtf(1+gx*gx+gy*gy);uint8_t*p=out+((cy*N+j)*8*N+cx*N+i)*3;p[0]=127.5f-127*gx*m;p[1]=127.5f-127*gy*m;float hh=cl(q[k]/1.75f,0,1);p[2]=255*cl(hh*.55f+.45f*expf(-ao[k]*1.7f),0,1);}}
 FILE*F=fopen(av[1],"wb");fwrite(out,1,8*N*4*N*3,F);fclose(F);return 0;}
