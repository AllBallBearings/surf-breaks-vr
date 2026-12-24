// +X is shoreward. Wind is the velocity of the air, in metres per second.
// rough = short-wave energy, lift = change in the blend toward the pitching family.
export const WINDS = {
  glass:    { label: 'Glassy',    air: [-.45, .18], rough: .03, lift: 0 },
  offshore: { label: 'Offshore',  air: [-6.4, 1.4], rough: .64, lift: .06 },
  trade:    { label: 'Crosswind', air: [-2.6, 8.2], rough: 1.08, lift: -.045 },
  onshore:  { label: 'Onshore',   air: [7.3, -1.8], rough: 1.52, lift: -.18 }
};
export const TIMES = {
  dawn: { label:'Dawn', az:67, el:3, sun:[2.85,1.15,.57], hor:[1.22,.56,.40], zen:[.115,.195,.39], tint:[1.03,.65,.68] },
  day: { label:'Daylight', tint:[1,1,1] },
  gold: { label:'Golden hour', az:-104, el:7, sun:[3.65,2.06,.98], hor:[1.45,.84,.49], zen:[.125,.25,.50], tint:[1.13,.83,.65] }
};
export const CLOUDS = { clear:'Clear', scattered:'Scattered', squall:'Overcast' };
export const STARTS = { lineup:'Manual', drop:'Assisted' };
export const STEERING = { blend:'Full body', stick:'Stick only' };
export const options = {wind:WINDS, time:TIMES, clouds:CLOUDS, start:STARTS, steer:STEERING};
export const label = (k,v) => options[k][v].label || options[k][v];

// The same coefficients go to the collision surface, board, boats and vertex shader.
// Preserve the long groundswell. Short gravity waves fan out around the wind.
export function spectrum(wind, depth) {
  const {air:[x,z],rough} = WINDS[wind], a = Math.atan2(z,x);
  // With no wind only the long swell is left. The two shorter trains fade with the breeze.
  const calm = Math.min(1,.2+rough*1.3);
  const field = [[.10,.055,.035,.75],[.07,-.03,.11,1.05],[.045*calm,.19,.12,1.5],[.03*calm,.16,-.27,1.8]];
  for (const [length,amp,angle] of [[10.6,.041,.31],[6.3,.028,-.52],[3.8,.016,.06],[2.15,.009,.66]]) {
    const k=2*Math.PI/length;
    field.push([amp*rough,k*Math.cos(a+angle),k*Math.sin(a+angle),Math.sqrt(9.81*k*Math.tanh(k*depth))]);
  }
  return field;
}
export const BANDS = spectrum('glass',2).length;
