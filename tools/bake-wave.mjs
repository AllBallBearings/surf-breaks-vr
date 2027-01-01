// Bakes the breaking-wave cross-section into assets/wave.bin (half floats).
// Three families: 0 = hollow (throws a lip and barrels), 1 = rolling (crest spills and tumbles), 2 = slab (Teahupo'o).
// The slab stands up as a wall with the sea behind it almost as high as the crest and the trough drawn below sea level. It then folds over
// in one piece: the water above the tube is about a third of the wave height deep, and the lip has a blunt edge.
// Rows = breaking phase p 0..1, columns = position through the wave (sinh-warped label xi, units of wave height).
// Channels: A(Dx, y, texOffset, thickness)  B(dDx/dxi, dy/dxi, dDx/dp, dy/dp)  C(skyVisibility, foam, convex curvature, extension rate)
import fs from 'fs';
export const NC=192, NP=96, XM=6, WB=3;
const LAB=[-6,-4,-2.6,-1.6,-.95,-.6,-.42,-.3,-.2,-.12,-.04,.05,.15,.27,.42,.6,.82,1.2,2,3.5,6];
const g=(p,h,c,wb,wf)=>({p,pts:LAB.map(l=>{const d=l-c;return [l,h*Math.exp(-((d/(d<0?wb:wf))**2)),0]})});
const K=(p,s)=>({p,pts:s.trim().split(/\s+/).map(q=>q.split(',').map(Number))});
const HOLLOW=[ g(0,.42,-.1,2.1,2.0), g(.16,.66,-.15,2.0,1.45),
 K(.32,'-6,0,0 -4,.04,0 -2.6,.24,0 -1.6,.58,0 -.93,.87,0 -.56,.975,0 -.38,.995,0 -.26,.99,0 -.16,.97,0 -.08,.935,0 0,.88,0 .09,.79,0 .19,.66,0 .31,.48,0 .47,.27,0 .67,.1,0 .9,.0,0 1.25,-.045,0 2,-.03,0 3.5,0,0 6,0,0'),
 K(.42,'-6,0,0 -4,.04,0 -2.6,.24,0 -1.6,.58,0 -.88,.87,0 -.46,.99,0 -.26,1.02,0 -.13,1.03,0 -.03,1.02,.05 .04,.99,.15 .06,.945,.05 .055,.875,0 .06,.77,0 .11,.57,0 .24,.31,0 .47,.09,0 .8,-.03,0 1.22,-.07,0 2,-.035,0 3.5,0,0 6,0,0'),
 K(.50,'-6,0,0 -4,.04,0 -2.6,.23,0 -1.6,.56,0 -.86,.855,0 -.4,.985,0 -.12,1.025,0 .12,1.0,.05 .33,.92,.25 .5,.79,.75 .475,.765,.35 .37,.835,.05 .2,.875,0 .02,.76,0 -.02,.46,0 .17,.14,0 .6,-.04,0 1.15,-.085,0 2,-.035,0 3.5,0,0 6,0,0'),
 K(.58,'-6,0,0 -4,.04,0 -2.6,.23,0 -1.6,.55,0 -.86,.83,.02 -.4,.955,.05 -.05,.995,.05 .3,.95,.12 .7,.73,.3 1.1,.0,.95 1.02,-.03,.7 .8,.43,.12 .45,.79,.02 .06,.78,0 -.16,.47,0 .05,.12,0 .55,-.06,.02 1.15,-.09,.3 2,-.035,.05 3.5,0,0 6,0,0'),
 K(.68,'-6,0,.1 -4,.04,.2 -2.6,.22,.25 -1.6,.52,.2 -.88,.78,.15 -.42,.9,.12 -.06,.94,.15 .3,.9,.25 .74,.69,.5 1.16,-.02,1 1.06,-.05,.85 .82,.36,.2 .46,.72,.05 .05,.73,0 -.2,.44,0 .0,.1,.03 .5,-.06,.12 1.2,.05,1 2,-.02,.6 3.5,0,0 6,0,0'),
 K(.77,'-6,0,.2 -4,.03,.35 -2.6,.19,.45 -1.6,.46,.4 -.9,.68,.4 -.45,.78,.45 -.1,.82,.5 .26,.8,.6 .7,.63,.85 1.18,.08,1 1.04,.06,1 .8,.3,.75 .47,.55,.55 .15,.58,.5 -.03,.38,.6 .12,.13,.8 .5,.02,.9 1.3,.12,1 2,.0,.9 3.5,0,.1 6,0,0'),
 K(.88,'-6,0,.3 -4,.02,.5 -2.6,.14,.65 -1.6,.34,.75 -.92,.5,.9 -.5,.575,1 -.22,.6,1 .06,.62,1 .34,.61,1 .6,.56,1 .78,.49,1 .92,.42,1 1.04,.35,1 1.14,.28,1 1.24,.22,1 1.34,.16,1 1.46,.09,1 1.7,.03,1 2.2,.0,.7 3.5,0,.1 6,0,0'),
 K(1,'-6,0,.35 -4,.01,.55 -2.6,.1,.7 -1.6,.24,.85 -.92,.35,1 -.5,.4,1 -.24,.42,1 0,.43,1 .24,.42,1 .46,.4,1 .64,.37,1 .8,.33,1 .94,.29,1 1.07,.24,1 1.2,.19,1 1.34,.13,1 1.5,.07,1 1.76,.02,1 2.25,0,.6 3.5,0,.05 6,0,0')];
const ROLL=[ g(0,.42,-.1,2.1,2.0), g(.16,.66,-.15,2.0,1.45),
 HOLLOW[2],
 K(.42,'-6,0,0 -4,.04,0 -2.6,.24,0 -1.6,.58,0 -.9,.87,0 -.5,.98,0 -.32,1.0,.05 -.2,1.0,.25 -.1,.98,.6 -.02,.94,.6 .05,.89,.35 .12,.8,.1 .21,.67,0 .32,.49,0 .47,.28,0 .66,.1,0 .9,.0,0 1.25,-.045,0 2,-.03,0 3.5,0,0 6,0,0'),
 K(.52,'-6,0,0 -4,.04,0 -2.6,.24,.05 -1.6,.56,.1 -.9,.84,.2 -.48,.94,.5 -.26,.96,.85 -.1,.95,1 .04,.91,1 .15,.84,1 .21,.77,1 .25,.69,.85 .3,.6,.4 .38,.45,.12 .5,.27,.03 .68,.1,0 .92,.0,0 1.25,-.045,0 2,-.03,0 3.5,0,0 6,0,0'),
 K(.68,'-6,0,.1 -4,.04,.2 -2.6,.22,.3 -1.6,.5,.4 -.9,.74,.7 -.46,.84,.95 -.2,.86,1 0,.84,1 .2,.79,1 .37,.71,1 .47,.63,1 .54,.55,1 .6,.46,1 .67,.36,1 .76,.25,.9 .88,.13,.5 1.05,.03,.2 1.35,-.03,.05 2,-.02,0 3.5,0,0 6,0,0'),
 HOLLOW[8],HOLLOW[9]];
const SLAB=[ g(0,.46,-.15,2.5,1.9), g(.16,.80,-.2,2.6,1.12),
 K(.32,'-6,0,0 -4,.1,0 -2.6,.42,0 -1.6,.78,0 -.93,.97,0 -.56,1.03,0 -.38,1.045,0 -.26,1.045,0 -.16,1.03,0 -.09,.99,0 -.03,.92,0 .03,.81,0 .09,.66,0 .17,.46,0 .29,.24,0 .47,.07,0 .75,-.04,0 1.25,-.11,0 2,-.06,0 3.5,0,0 6,0,0'),
 K(.42,'-6,0,0 -4,.1,0 -2.6,.42,0 -1.6,.78,0 -.9,.98,0 -.5,1.06,0 -.28,1.085,0 -.13,1.085,0 0,1.06,.04 .09,1.0,.15 .13,.92,.06 .13,.82,0 .10,.70,0 .09,.55,0 .13,.36,0 .27,.16,0 .55,0,0 1.2,-.12,0 2,-.06,0 3.5,0,0 6,0,0'),
 K(.50,'-6,0,0 -4,.1,0 -2.6,.41,0 -1.6,.77,0 -.88,.965,0 -.42,1.05,0 -.12,1.085,0 .2,1.05,.02 .5,.93,.1 .63,.76,.6 .55,.68,.3 .38,.70,.05 .14,.72,0 -.02,.60,0 -.05,.36,0 .14,.11,0 .6,-.07,0 1.2,-.13,0 2,-.06,0 3.5,0,0 6,0,0'),
 K(.58,'-6,0,0 -4,.1,0 -2.6,.4,0 -1.6,.76,0 -.88,.94,0 -.42,1.03,.02 -.05,1.06,.02 .36,1.0,.05 .86,.74,.12 1.28,0,.85 1.08,-.05,.6 .84,.36,.12 .48,.66,.02 .04,.70,0 -.22,.42,0 .02,.09,0 .56,-.09,.02 1.2,-.12,.3 2,-.05,.05 3.5,0,0 6,0,0'),
 K(.68,'-6,0,.1 -4,.09,.2 -2.6,.36,.25 -1.6,.70,.2 -.9,.87,.08 -.44,.97,.05 -.06,1.0,.06 .36,.94,.1 .9,.70,.25 1.36,-.02,1 1.14,-.05,.85 .88,.32,.2 .52,.60,.05 .04,.65,0 -.26,.40,0 -.02,.08,.03 .5,-.08,.12 1.25,.04,1 2,-.03,.6 3.5,0,0 6,0,0'),
 K(.77,'-6,0,.2 -4,.07,.35 -2.6,.3,.45 -1.6,.6,.4 -.9,.75,.3 -.46,.84,.25 -.1,.87,.28 .28,.84,.35 .8,.64,.6 1.34,.08,1 1.14,.06,1 .86,.27,.75 .5,.49,.55 .15,.53,.5 -.06,.36,.6 .1,.11,.8 .5,.02,.9 1.35,.12,1 2,0,.9 3.5,0,.1 6,0,0'),
 K(.88,'-6,0,.3 -4,.05,.5 -2.6,.22,.65 -1.6,.44,.75 -.92,.56,.9 -.5,.61,1 -.22,.625,1 .06,.635,1 .34,.62,1 .6,.57,1 .78,.5,1 .92,.42,1 1.04,.35,1 1.14,.28,1 1.24,.22,1 1.34,.16,1 1.46,.09,1 1.7,.03,1 2.2,0,.7 3.5,0,.1 6,0,0'),
 K(1,'-6,0,.35 -4,.03,.55 -2.6,.14,.7 -1.6,.28,.85 -.92,.37,1 -.5,.41,1 -.24,.425,1 0,.43,1 .24,.42,1 .46,.4,1 .64,.37,1 .8,.33,1 .94,.29,1 1.07,.24,1 1.2,.19,1 1.34,.13,1 1.5,.07,1 1.76,.02,1 2.25,0,.6 3.5,0,.05 6,0,0')];
const ss=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
function hermite(xs,ys,x){ // nonuniform cubic hermite, monotone-limited
  const n=xs.length;let i=0;while(i<n-2&&x>xs[i+1])i++;
  const s=k=>(ys[k+1]-ys[k])/(xs[k+1]-xs[k]);
  const m=k=>{if(k<=0)return s(0);if(k>=n-1)return s(n-2);const a=s(k-1),b=s(k),h0=xs[k]-xs[k-1],h1=xs[k+1]-xs[k];return (a*h1+b*h0)/(h0+h1)};
  const h=xs[i+1]-xs[i],t=(x-xs[i])/h,t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*ys[i]+(t3-2*t2+t)*h*m(i)+(-2*t3+3*t2)*ys[i+1]+(t3-t2)*h*m(i+1);
}
export const xiOf=s=>XM*Math.sinh(WB*(2*s-1))/Math.sinh(WB);
function build(KF){
  const X=[],ps=KF.map(k=>k.p);
  for(let r=0;r<NP;r++){const p=r/(NP-1),cp=[0,1,2].map(c=>LAB.map((_,i)=>hermite(ps,KF.map(k=>k.pts[i][c]),p)));
    const row=[];for(let c=0;c<NC;c++){const xi=xiOf(c/(NC-1));row.push([hermite(LAB,cp[0],xi),hermite(LAB,cp[1],xi),Math.min(1,Math.max(0,hermite(LAB,cp[2],xi)))])}
    X.push(row)}
  // light smoothing: phase then label
  const sm=(get,set,n,m,it)=>{for(let k=0;k<it;k++)for(let a=0;a<m;a++){const o=[];for(let b=0;b<n;b++)o.push(get(a,b));for(let b=1;b<n-1;b++)set(a,b,[0,1,2].map(c=>.25*o[b-1][c]+.5*o[b][c]+.25*o[b+1][c]))}};
  sm((a,b)=>X[b][a],(a,b,v)=>X[b][a]=v,NP,NC,6); sm((a,b)=>X[a][b],(a,b,v)=>X[a][b]=v,NC,NP,3);
  return X;
}
const h2=x=>{const f=new Float32Array([x]),i=new Uint32Array(f.buffer)[0],s=i>>>16&0x8000,e=(i>>>23&255)-112,m=i&0x7fffff;if(e<=0){if(e<-10)return s;const mm=(m|0x800000)>>(1-e);return s|(mm+0x1000>>13)}return s|(e<<10)+(m+0x1000>>13)};
const out=new Uint16Array(NC*NP*12*3);let svg=[];
[HOLLOW,ROLL,SLAB].forEach((KF,f)=>{
  const X=build(KF);if(process.argv[2])svg.push(X);
  for(let r=0;r<NP;r++){const R=X[r];
    const xi=c=>xiOf(c/(NC-1));
    const arc=[0];for(let c=1;c<NC;c++)arc.push(arc[c-1]+Math.hypot(R[c][0]-R[c-1][0],R[c][1]-R[c-1][1]));
    const hit=(ox,oy,dx,dy,skip)=>{let best=1e9;for(let c=0;c<NC-1;c++){if(Math.abs(c+.5-skip)<2)continue;const ax=R[c][0]-ox,ay=R[c][1]-oy,bx=R[c+1][0]-R[c][0],by=R[c+1][1]-R[c][1];const den=dx*by-dy*bx;if(Math.abs(den)<1e-9)continue;const t=(ax*by-ay*bx)/den,u=(ax*dy-ay*dx)/den;if(t>1e-3&&u>=0&&u<=1&&t<best)best=t}return best};
    const Aa=[],Th=[];
    for(let c=0;c<NC;c++){const a=R[Math.max(0,c-1)],b=R[Math.min(NC-1,c+1)];let tx=b[0]-a[0],ty=b[1]-a[1];const l=Math.hypot(tx,ty)||1;tx/=l;ty/=l;const nx=-ty,ny=tx;
      let vis=0,tot=0;for(let k=0;k<14;k++){const an=Math.PI*(k+.5)/14,dx=tx*Math.cos(an)+nx*Math.sin(an),dy=ty*Math.cos(an)+ny*Math.sin(an),w=Math.sin(an);tot+=w;if(dy<-.02)continue;if(hit(R[c][0]+nx*.004,R[c][1]+ny*.004,dx,dy,c)>50)vis+=w}
      Aa.push(vis/tot);Th.push(Math.min(2,hit(R[c][0]-nx*.004,R[c][1]-ny*.004,-nx,-ny,c)))}
    for(let k=0;k<3;k++){for(const q of [Aa,Th]){const o=q.slice();for(let c=1;c<NC-1;c++)q[c]=(o[c-1]+o[c]*2+o[c+1])/4}}
    for(let c=0;c<NC;c++){
      const o=((f*NP+r)*NC+c)*12,x=xi(c),c0=Math.max(0,c-1),c1=Math.min(NC-1,c+1),r0=Math.max(0,r-1),r1=Math.min(NP-1,r+1);
      const dl=xi(c1)-xi(c0),dp=(r1-r0)/(NP-1);
      // texture coordinate = arclength measured from the calm water in front; fades back to label far behind
      const front=x-(arc[NC-1]-arc[c]-(XM-x))*1; let off=(XM-(arc[NC-1]-arc[c]))-x; off*=ss(-5.5,-1.2,x);
      // Signed curvature from the circumcircle of three samples.
      // Clockwise turning is convex on the air side. The logarithmic
      // strain rate follows a material interval through the pitching phase.
      const l=Math.max(0,c-2),h=Math.min(NC-1,c+2);
      const segment=(i,j,row)=>[row[j][0]-row[i][0],row[j][1]-row[i][1]];
      const a=segment(l,c,R),b=segment(c,h,R);
      const span=r=>Math.hypot(...segment(l,h,X[r]));
      const curvature=2*(a[1]*b[0]-a[0]*b[1])/Math.max(1e-7,Math.hypot(...a)*Math.hypot(...b)*span(r));
      const extension=Math.log(Math.max(.001,span(r1))/Math.max(.001,span(r0)))/dp;
      const v=[R[c][0]-x,R[c][1],off,Th[c],(R[c1][0]-R[c0][0])/dl-1,(R[c1][1]-R[c0][1])/dl,(X[r1][c][0]-X[r0][c][0])/dp,(X[r1][c][1]-X[r0][c][1])/dp,Aa[c],R[c][2],ss(1.8,19,curvature),ss(1.5,16,extension)];
      for(let k=0;k<12;k++)out[o+k]=h2(v[k]);
    }}});
fs.writeFileSync(new URL('../assets/wave.bin',import.meta.url),out);
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(svg));
console.log('wave.bin',out.byteLength);
