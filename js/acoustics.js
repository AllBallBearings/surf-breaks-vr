import { clamp, ss } from './sim.js';

// Artistic tuning. Impact spacing (s), pitch ratio, spray brightness,
// following section [lag, distance along peel in wave heights, level], and
// reflectors [shore x, z, return level] in the coast/headland mesh coordinates.
export const COAST = {
  teahupoo:  { gap:1.56, pitch:.87, spray:.83, follow:[.16,.33,.46], returns:[[443,0,.055]] },
  pipeline:  { gap:1.08, pitch:1.09, spray:1.25, follow:[.29,.85,.31], returns:[[372,-70,.085]] },
  waimea:    { gap:2.08, pitch:.92, spray:.62, follow:[.94,-1.5,.52], returns:[[306,-212,.21],[292,225,.14]] },
  sunset:    { gap:1.34, pitch:1.12, spray:1.09, follow:[.71,1.9,.38], returns:[[372,45,.075]] },
  nazare:    { gap:1.85, pitch:.82, spray:.96, follow:[.52,-1.25,.64], returns:[[281,222,.41],[402,276,.17]] },
  jaws:      { gap:1.62, pitch:.93, spray:1.12, follow:[.41,.95,.57], returns:[[436,-62,.22],[468,138,.19]] },
  mavericks: { gap:1.25, pitch:.98, spray:.78, follow:[.28,-.63,.48], returns:[[384,-72,.24],[430,34,.11]] }
};

export const VOLUMES = { master:'Master', surf:'Waves & foam', windVolume:'Wind', rider:'Board & surfer' };
export const levels = { master:80, surf:90, windVolume:70, rider:90 };

// Approximate the foam shader's wake and wash at the ears without reading
// back GPU textures. Also include the actual aeration under a riding board.
export function whitewater(W,x,z,foam) {
  const froth=clamp((W.H-4)/13*W.b.churn,0,1);
  const n=Math.sin(z*.047+1.3*Math.sin(x*.031))*Math.sin(x*.052+W.t*.21)+.5*Math.sin(z*.13+x*.09);
  const shore=(.16+.62*froth)*ss(150,310,x+24*n)*ss(-.9,.7,n+.8*froth);
  let trail=0;
  for (const w of W.list) {
    const age=(w.x-x)/w.H-.5;
    if(age>=0) trail=Math.max(trail,ss(.62,.85,W.phase(w,z))*w.fade*Math.exp(-age/(8+12*froth)));
  }
  return clamp(Math.max(foam,shore,trail*ss(-85,-15,x)) * W.b.churn,0,1);
}

// Use the loudest nearby breaking section, even when the renderer favours
// another crest. The active lip is offset from the peak in the peel direction.
export function breaker(W,h) {
  let best;
  for(const w of W.list) {
    const z=w.zb-w.dir*clamp((w.zb-h[2])*w.dir,w.H,90);
    const at=[w.x+.8*w.H+W.wob(w,z),.17*w.H,z];
    const distance=range(at,h);
    const power=ss(.42,.75,W.phase(w,z))*W.hs(w,z);
    const weight=power/(1+distance/(12+w.H));
    if(!best||weight>best.weight) best={w,at,distance,power,weight};
  }
  return best;
}

export const range=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
export function reflection(source,head,[x,z,level]) {
  const at=[x,9,z], distance=range(source,at)+range(at,head);
  return { at, delay:distance/343, gain:level/(1+distance/520), cutoff:400+1800*Math.exp(-distance/480) };
}
