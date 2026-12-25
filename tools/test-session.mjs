// Run in Node. Reproduce a seated takeoff followed by a short trim and check
// the wave field used to place the board and the boats, including crosswind.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Waves, Surfer, setTable } from '../js/sim.js';
import { BANDS, WINDS } from '../js/conditions.js';
import {BREAKS,sizesAt} from '../js/breaks.js';
import { curve, damp, wrap } from '../js/controls.js';
let seed=809;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
setTable(fs.readFileSync(new URL('../assets/wave.bin',import.meta.url)).buffer);
assert.equal(curve(.09),0);
assert.equal(curve(-1),-1);
assert.equal(curve(1),1);
assert.ok(curve(.32)<.15);
assert.ok(Math.abs(damp(damp(0,1,5,.016),1,5,.016)-damp(0,1,5,.032))<1e-6);
assert.ok(Math.abs(wrap(2*Math.PI+.41)-.41)<1e-6);

let runs=0;
for(const spot of Object.keys(BREAKS)){
  for(const wind of Object.keys(WINDS)){
    for(const size of sizesAt(BREAKS[spot])){
      for(const dir of ['left','right']){
        const W=new Waves(spot,size,dir,wind),S=new Surfer(W,0);
        assert.equal(W.chop.length,BANDS);
        W.list.forEach((w,i)=>w.x=-W.c*3.8-i*W.spacing);
        for(let step=0;step<144*12;step++){
          const riding=S.state==='ride';
          const ev=S.step(1/144,{paddle:riding?0:.85,turn:0,popup:!riding&&S.caught,
            lean:riding?.15*Math.sin(S.ride.t):0,trim:0,crouch:S.barrel?.6:.15,stall:0,hit:false});
          assert.ok(S.pos.every(Number.isFinite));
          assert.ok(S.s.N.every(Number.isFinite));
          assert.ok(Math.abs(Math.hypot(...S.s.N)-1)<1e-5);
          if(ev.includes('done')||ev.some(e=>e.startsWith('wipe')))break;
        }
        assert.ok(S.ride?.t>2,[spot,wind,size,dir,S.state,S.ride?.t].join(' '));
        runs++;
      }
    }
  }
}
console.log(runs,'assisted drops and control checks passed');
