// Run with node tools/test-audio.mjs. Use a seeded bank for reproducibility.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BREAKS, sizesAt } from '../js/breaks.js';
import { WINDS } from '../js/conditions.js';
import { Waves, Surfer, setTable } from '../js/sim.js';
import { soundBank } from '../js/foley.js';
import { Sound } from '../js/audio.js';
import { COAST, breaker, reflection, whitewater, VOLUMES, levels } from '../js/acoustics.js';

let seed=654;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
setTable(fs.readFileSync(new URL('../assets/wave.bin',import.meta.url)).buffer);
assert.deepEqual(Object.keys(VOLUMES),Object.keys(levels));
assert.deepEqual(Object.keys(BREAKS).sort(),Object.keys(COAST).sort());
const bank=soundBank();
for(const voice of Object.values(bank).flat()) {
  for(const d of voice.data) {
    let energy=0,peak=0;
    for(const v of d) {energy+=v*v;peak=Math.max(peak,Math.abs(v));}
    assert.ok(energy>0 && Number.isFinite(energy));
    if(voice.data.length===1) {
      assert.ok(peak<1 && Math.abs(d.at(-1))<.002);
    } else {
      assert.ok(Math.abs(Math.sqrt(energy/d.length)-.1)<1e-5);
    }
  }
}

const snd=new Sound(), events=[];
snd.bank=bank;
snd.c={currentTime:0};
snd.play=(buffer,channel,level,opts)=>events.push({buffer,channel,level,...opts});
let cases=0;
for(const [spot,place] of Object.entries(BREAKS)) {
  for(const size of sizesAt(place)) for(const wind of Object.keys(WINDS)) for(const dir of ['left','right']) {
    const W=new Waves(spot,size,dir,wind), S=new Surfer(W,0);
    const w=W.list[0], head=[0,1,0], profile=COAST[spot];
    Object.assign(w,{fade:1,S:1,x:-.8*w.H,zb:0});
    const b=breaker(W,head);
    assert.equal(b.w,w);
    assert.ok(b.power>0 && b.at[2]*w.dir<0);
    events.length=0;
    snd.thunder(b,profile,Math.min(1,(w.H-2)/17),head,true);
    assert.equal(events.length,2+profile.returns.length);
    for(const e of events) {
      assert.ok(e.buffer && e.level>0 && e.rate>0 && e.cutoff>0);
      assert.ok(e.channel==='surf');
    }
    for(const point of profile.returns) {
      const e=reflection(b.at,head,point);
      assert.ok(e.delay>events[0].delay && e.gain<point[2]);
    }
    assert.equal(whitewater(W,0,0,0),0);
    assert.ok(whitewater(W,0,0,.8)>.6);
    Object.assign(w,{x:W.H,zb:w.dir*w.H*4});
    assert.ok(whitewater(W,0,0,0)>.5);
    S.state='prone';
    snd.reset();events.length=0;
    for(let i=0;i<40;i++) {
      const t=snd.c.currentTime=i/20;
      snd.contact({S,stroke:t,paddle:1,spinPhase:0,bow:0,bank:0},.2,W.wind.rough,t);
    }
    assert.deepEqual(events.filter(e=>bank.strokes.includes(e.buffer)).map(e=>Math.sign(e.pan)),[-1,1,-1,1]);
    events.length=0;snd.plant(place.long);
    assert.equal(events[0].buffer,bank.tail);
    assert.equal(events[1].buffer,bank.front);
    assert.ok(events[1].delay>0 && events[1].delay<.1);
    cases++;
  }
}
console.log('Audio bank, contacts and',cases,'break, swell, wind and direction combinations passed');

// All bypass routes (underwater noise, chest impacts and breathing) must
// obey the same category settings as their above-water counterparts.
const gainNode=()=>({gain:{setTargetAtTime(value){this.value=value;}}});
snd.bus=Object.fromEntries(['rider','body','surf','submerged','windVolume'].map(name=>[name,gainNode()]));
snd.master=gainNode();
for(const key of Object.keys(levels)){
  snd.setMix({...levels,[key]:0});
  assert.equal(snd.master.gain.value===0,key==='master');
  for(const [name,bus] of Object.entries(snd.bus)){
    const category=({body:'rider',submerged:'surf'})[name]||name;
    assert.equal(bus.gain.value===0,category===key);
    assert.ok(bus.gain.value>=0 && bus.gain.value<=1);
  }
}
events.length=0;snd.dive();
assert.ok(events.some(e=>e.buffer===bank.plume));
snd.reset();events.length=0;
snd.paddle(.8,-1,true);
snd.paddle(.8,-1,true);
snd.paddle(.8,1,true);
assert.equal(events.length,2);
assert.ok(events[0].pan<0 && events[1].pan>0);
console.log('Mute routing, duck dive and tracked hand checks passed');

// Keep even maximum-effort hand entries soft at full rider volume.
assert.ok(events.every(e=>e.cutoff<=900 && e.level<.08));
snd.distant([0,1,0],COAST.pipeline,.6,1);
assert.ok(events.slice(2).every(e=>e.channel==='surf' && e.cutoff<=350 && e.level>.1));
snd.c.currentTime=10;
snd.spit();
assert.equal(snd.exitTime,10);
snd.reset();
assert.equal(snd.exitTime,-Infinity);
assert.equal(snd.breaking,0);
console.log('Soft stroke, distant surf and foam reset checks passed');
