// Offline data and motion regressions. Run with node tools/test-water.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NC, NP, G, Waves, setTable, splashRise } from '../js/sim.js';
import { BREAKS } from '../js/breaks.js';
import { WINDS } from '../js/conditions.js';
const asset=name=>fs.readFileSync(new URL('../assets/'+name,import.meta.url));
const wave=asset('wave.bin'), ripple=asset('ripples.bin');
assert.equal(wave.length, 3*NC*NP*12*2);
assert.equal(ripple.length, 160*160*4*40);
assert.equal(asset('film.bin').length, 512*512*4);
setTable(wave.buffer.slice(wave.byteOffset,wave.byteOffset+wave.length));
// Curvature and strain are positive half floats, limited to the range 0..1.
// A smooth unbroken swell shouldn't produce the same amount as a pitching lip.
const one=0x3c00;
let crest=0,calm=0;
for(let row=0;row<3*NP;row++)for(let i=0;i<NC;i++){
  const offset=((row*NC+i)*12+10)*2;
  const curl=wave.readUInt16LE(offset),strain=wave.readUInt16LE(offset+2);
  assert.ok(curl<=one&&strain<=one);
  if(curl>0x3800 && strain>0x3400){
    if(row<NP*.25)calm++;
    if(row>NP*.42&&row<NP*.60)crest++;
  }
}
assert.ok(crest>8&&calm===0);
const stride=160*160*4;
let delta=0,loop=0;
// Compare the temporal seam with an ordinary time step.
for(let i=0;i<stride;i+=4){
  delta+=Math.abs(ripple[i]-ripple[i+stride]);
  loop+=Math.abs(ripple[i]-ripple[i+39*stride]);
}
assert.ok(delta>stride && Math.abs(loop/delta-1)<.14);
let peels=0;
for(const spot in BREAKS)for(const wind in WINDS)for(const dir of ['left','right']){
  const W=new Waves(spot,1,dir,wind);
  const w=W.list[0];peels++;
  Object.assign(w,{seed:1.32,fade:1,zb:0,x:0,H:W.H,S:1});
  // Bound the slope of the along-crest delay. The direction of the peel
  // must remain consistent even on rough days.
  for(let k=0;k<200;k++){
    W.t=k*.12;
    const z=w.H*(k/50-2);
    const dx=(W.lag(w,z+.01)-W.lag(w,z-.01))/.02;
    assert.ok(Math.abs(dx*w.H)<.62);
    const s=W.at(w.x+W.wob(w,z)-.1*w.H,z,w);
    assert.ok([...s.P,...s.N,s.p].every(Number.isFinite));
  }
  for(const [amp,x,z,omega] of W.chop.slice(4)){
    const k=Math.hypot(x,z);
    assert.ok(amp>0&&Math.abs(omega**2-G*k*Math.tanh(k*W.b.depth))<1e-6);
  }
}
// Once a surfer sits down inside, no wave behind the one they rode may lift the water around them much.
for(const spot in BREAKS)for(const x of [100,130,210]){
  const W=new Waves(spot,2,'natural');
  W.list[0].x=x+5;
  W.shelter(x,W.list[0]);
  for(let t=0;t<90;t+=1/30){
    W.step(1/30,x,0,false);
    if(t<8)continue;
    const y=W.at(x,0).P[1];
    assert.ok(y<1.5,`${spot}: ${y.toFixed(1)} m of water at ${x} m`);
  }
}
// A lip pitched onto a shallow reef throws water higher than the wave. One that rolls over in deep water does not.
{
  const rise=(spot,size)=>{const b=BREAKS[spot];return splashRise(b.hollow,b.sizes[size],b.depth,b.slab);};
  for(const size of [0,1,2])assert.ok(rise('teahupoo',size)>1.15,'the splash at Teahupo\'o clears the wave');
  for(const spot of ['waimea','nazare','sunset'])for(const size of [0,1,2])assert.ok(rise(spot,size)<.85,`${spot} rolls`);
  for(const spot in BREAKS)for(let i=1;i<3;i++)assert.ok(rise(spot,i)>=rise(spot,i-1),`${spot}: a bigger day splashes at least as high for its size`);
}
console.log(`Checked the wave table, ripple loop, ${peels} peel configurations, gravity-wave dispersion, calm water inside and splash heights.`);
