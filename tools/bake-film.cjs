// Height, pigment and bead mask for a 16 cm periodic patch of wet skin.
// The hair channels follow the forearm, in rest space, through the pose.
const fs=require('node:fs');
const N=512,mask=N-1,height=new Float32Array(N*N),tone=height.slice(),drop=height.slice();
let seed=2367;
const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const at=(x,y)=>(x&mask)+(y&mask)*N;
for(let n=4;n<=N;n*=2) {
  const noise=Float32Array.from({length:n*n},()=>random()-.5);
  const f=(x,y)=>noise[(x&(n-1))+n*(y&(n-1))];
  for(let i=0;i<N*N;i++) {
    const x=(i%N)*n/N,y=(i>>9)*n/N,ix=x|0,iy=y|0;
    const a=x-ix,b=y-iy;
    const v=((1-a)*f(ix,iy)+a*f(ix+1,iy))*(1-b)+((1-a)*f(ix,iy+1)+a*f(ix+1,iy+1))*b;
    height[i]+=v*Math.pow(128/n,.60)*.087;
    tone[i]+=v*.12;
  }
}
for(let j=0;j<690;j++) {
  const px=random()*N,py=random()*N,len=6+random()*38;
  const slope=(random()-.5)*1.1,arc=(random()-.5)*.9;
  for(let k=0;k<len;k++){
    const y=py+k*(slope+arc*k/len), x=Math.floor(px+k);
    for(let m=-1;m<=1;m++){
      const i=at(x,Math.floor(y)+m),w=Math.max(0,1-Math.abs(Math.floor(y)+m-y)/1.25)*(1-k/len);
      height[i]+=.09*w;tone[i]-=.48*w;
    }
  }
}
for(let j=0;j<600;j++){
  const stain=j<140,r=1.7+random()**4*6,x0=random()*N,y0=random()*N;
  for(let y=Math.floor(y0-r);y<y0+r+1;y++)for(let x=Math.floor(x0-r*2);x<x0+r*2;x++){
    const h=1-((x-x0)**2*.58+(y-y0)**2)/(r*r),i=at(x,y);
    if(h>0){
      if(stain)tone[i]-=.28*h;
      else {height[i]+=.29*r*h;drop[i]=Math.min(1,h*2.6)}
    }
  }
}
const out=new Uint8Array(4*N*N);
for(let y=0;y<N;y++)for(let x=0;x<N;x++) {
  const i=at(x,y),pack=f=>Math.round(255*Math.max(0,Math.min(f,1)));
  out[4*i]=pack(.5+(height[at(x+1,y)]-height[at(x-1,y)])*.48);
  out[4*i+1]=pack(.5+(height[at(x,y+1)]-height[at(x,y-1)])*.48);
  out[4*i+2]=pack(.55+tone[i]);out[4*i+3]=pack(drop[i]);
}
fs.writeFileSync(__dirname+'/../assets/film.bin',out);
