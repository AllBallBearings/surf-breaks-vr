// Short, reusable mono voices and stereo textures. Build once, independent of
// the output device and simulation rate. No oscillators per bubble at runtime.
const sr = 32000, tau = 2 * Math.PI;
const random = Math.random;
const between = (a,b) => a + (b-a)*random();
const samples = seconds => new Float32Array(Math.ceil(sr*seconds));

// Impulses with a short noisy excitation. Small air pockets ring higher and
// die faster. Randomise the pitch glide to avoid a bank of identical pings.
function ring(d, start, hz, decay, level, bend = 0) {
  const offset = Math.floor(start*sr), n = Math.min(d.length-offset, Math.ceil(decay*6*sr));
  const loss = Math.exp(-1/(sr*decay)), step = tau*hz/sr;
  let phase = 0, a = 1;
  for (let i=0; i<n; i++) {
    phase += step*(1+bend*(1-a));
    d[offset+i] += level*a*Math.sin(phase)*Math.min(1,i/6);
    a *= loss;
  }
}

// Band-limited spray, short knocks, and the noisy attack of breaking water.
function burst(d, start, rise, decay, hz, level) {
  const offset = Math.floor(start*sr), n = Math.min(d.length-offset, Math.ceil((rise+decay*6)*sr));
  const k = 1-Math.exp(-tau*hz/sr), loss = Math.exp(-1/(sr*decay));
  let a = level/Math.sqrt(k), lo = 0, hi = 0;
  for (let i=0; i<n; i++) {
    lo += k*(2*random()-1-lo);
    hi += k*.18*(lo-hi);
    d[offset+i] += (lo-hi)*a*Math.min(1,i/(rise*sr));
    if (i>rise*sr) a *= loss;
  }
}

function bubbles(d, start, duration, count, low, range, level) {
  for (let i=0; i<count; i++) {
    const u = random(), hz = low*range**random(), t = start+duration*u;
    const a = level*random()**2*Math.sin(Math.PI*u)**.55;
    ring(d,t,hz,between(2,7)/hz,a,between(-.06,.24));
    burst(d,t,.0004,.002,hz*1.6,a*.75);
  }
}

// Wave impact spans a continuum from an exploding slab to a crumbling wall.
// Separate the first pressure front from the ragged, spreading whitewater.
export function crash(hollow) {
  const d = samples(4.2), rise = .012+.24*(1-hollow)**2;
  burst(d,0,rise,.59,126,1.13);
  burst(d,.06,.13,.65,between(74,97),.75);
  burst(d,.08,.22,.81,560,.36);
  burst(d,0,rise*.6,.16,730,.88*hollow);
  burst(d,0,rise*.8,.11,2700,.21*hollow);
  for (let t=0; t<2.9; t+=between(.036,.23)) {
    const level = between(.32,1)*Math.exp(-t*1.1);
    burst(d,t,between(.02,.11),between(.1,.48),between(80,330),level);
    burst(d,t,.036,.35,between(920,5100),level*.31);
  }
  // Saturate the low end gently so some of its weight survives on small speakers.
  for (let i=0; i<d.length; i++) d[i] = Math.tanh(d[i]*.82);
  return d;
}

// A hand slips beneath the surface and draws a pocket of water back.
// Leave the bright aeration to breaking surf, away from the listener.
function stroke() {
  const d = samples(.84);
  burst(d,0,.068,.083,between(540,820),.36);
  burst(d,.04,.105,.103,between(240,380),.82);
  bubbles(d,.05,.34,95,165,3.2,.29);
  burst(d,between(.24,.32),.056,.066,740,.18);
  return d;
}

// Thousands of overlapping eddies form a broad sheet of falling water.
// Larger, slower surges carry the fine spray, without isolated droplet ticks.
function cascade() {
  const d=samples(8.2);
  for(let i=0;i<240;i++) {
    const t=between(0,8.2), hz=240*19**random();
    burst(d,t,between(.045,.15),between(.09,.25),hz,between(.28,1));
  }
  for(let i=0;i<38;i++) bubbles(d,between(0,8),.48,350,240,7,.7);
  return d;
}

// Damped, inharmonic modes of the deck and rails. A pad damps the tail foot.
function deck(pad, water) {
  const d = samples(.36);
  const scale = pad ? .81 : 1, muted = water ? .32 : pad ? .6 : 1;
  for(const [hz,a,decay] of [[116,1,.038],[213,.67,.026],[352,.38,.021],[583,.35,.016],[1070,.19,.01]]) {
    ring(d,0,hz*scale,decay*muted,a,-.095);
  }
  burst(d,0,water?.018:.002,.019,water?640:1650,water?.51:.88);
  burst(d,.008,water?.022:.006,.044,water?1900:550,water?.71:.68);
  if (water) bubbles(d,0,.23,130,300,12,.95);
  else {
    // Heel follows the ball of the foot, then the sole grips the wax.
    burst(d,.032,.004,.023,380,.83);
    for(let i=0;i<21;i++) burst(d,between(.041,.119),.0007,.003,between(810,4800),.19*muted);
  }
  return d;
}

function texture(kind) {
  const d = kind==='cascade' ? cascade() : samples(kind==='pink'?8.7:kind==='brown'?9.9:6.1);
  if (kind==='pink'||kind==='brown') {
    let a=0,b=0,e=0;
    for(let i=0;i<d.length;i++) {
      const w=random()*2-1;
      a=.997*a+w*.0555; b=.963*b+w*.075; e=.57*e+w*.1539;
      d[i]=kind==='pink' ? (a+b+e+w*.05)*.33 : a*.26;
    }
  } else if(kind!=='cascade') {
    for(let i=0;i<160;i++) {
      const t=random()*d.length/sr, a=between(.16,1);
      if(kind==='plume') bubbles(d,t,.18,36,120,10,a);
      if(kind==='rail') {
        burst(d,t,.008,.042,between(320,2200),a);
        burst(d,t,.002,.013,4800,a*.55);
      }
    }
  }
  // Overlap the head with the tail. Playback wraps between adjacent samples.
  const n = Math.floor(.42*sr), end = d.length-n;
  for(let i=0;i<n;i++) {
    const theta=i/n*Math.PI/2;
    d[i]=d[end+i]*Math.cos(theta)+d[i]*Math.sin(theta);
  }
  return d.subarray(0,end);
}

export function soundBank() {
  function buffer(make,loop=false) {
    const data = loop ? [make(),make()] : [make()];
    for(const d of data) {
      let peak=0,energy=0;
      for(let i=0;i<d.length;i++) {
        if(!loop) d[i]*=Math.min(1,(d.length-i)/(.052*sr));
        peak=Math.max(peak,Math.abs(d[i]));
        energy+=d[i]*d[i];
      }
      const scale=loop ? .1/Math.sqrt(energy/d.length) : .94/peak;
      for(let i=0;i<d.length;i++) d[i]*=scale;
    }
    return {data,sr};
  }
  const bank={};
  for(const k of ['pink','brown','plume','rail','cascade']) bank[k]=buffer(()=>texture(k),true);
  bank.front=buffer(()=>deck(false,false));
  bank.tail=buffer(()=>deck(true,false));
  bank.slaps=Array.from({length:4},()=>buffer(()=>deck(false,true)));
  bank.strokes=Array.from({length:5},()=>buffer(stroke));
  bank.crashes=[.09,.22,.41,.56,.72,.84,.96,1].map(h=>buffer(()=>crash(h)));
  return bank;
}
