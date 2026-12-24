// Time of day, weather and wind: the choices, what each one does to the light and sea, and the rain.
import * as THREE from 'three';
export const TIMES = ['dawn', 'midday', 'golden', 'sunset'], TIME_NAMES = ['Dawn', 'Midday', 'Golden hour', 'Sunset'];
export const SKIES = ['sunny', 'overcast', 'storm'], SKY_NAMES = ['Sunny', 'Overcast', 'Storm'];
export const WINDS = ['glassy', 'breeze', 'strong'], WIND_NAMES = ['Glassy', 'Breeze', 'Strong'];
export const BLOWS = ['offshore', 'cross', 'onshore'], BLOW_NAMES = ['Offshore', 'Cross-shore', 'Onshore'];
// each break's clear and grey light
const BASE = {
  tahiti: { az: -98, el: 36, top: 25, sunny: { sky: 'tahiti', sun: [3.45, 3.12, 2.48], hor: [.94, 1.05, 1.27], zen: [.15, .30, .64], haze: 0, dull: 0 } },
  oahu: { az: 80, el: 21, top: 6.6, sunny: { sky: 'oahu', sun: [3.65, 3.02, 2.05], hor: [1.10, 1.13, 1.24], zen: [.15, .29, .60], haze: .04, dull: 0 } } };
const GREY = { sky: 'tahiti_grey', sun: [1.75, 1.72, 1.68], hor: [.56, .62, .70], zen: [.42, .48, .58], haze: .22, dull: 1 };
// sun height, sunlight colour, and the colour laid over the sky at the horizon and overhead
const HOURS = { dawn: { el: 7, sun: [.78, .55, .46], lo: [1.18, .82, .74], hi: [.45, .46, .68] }, midday: { el: null, sun: [1, 1, 1], lo: [1, 1, 1], hi: [1, 1, 1] },
  golden: { el: 14, sun: [1.05, .80, .52], lo: [1.22, .94, .66], hi: [.78, .74, .80] }, sunset: { el: 5, sun: [.95, .46, .23], lo: [1.35, .64, .36], hi: [.40, .30, .52] } };
const mul = (a, b) => a.map((v, i) => v * b[i]);
export function light(place, time, sky) {
  const b = BASE[place], h = HOURS[time], grey = sky !== 'sunny', w = grey ? GREY : b.sunny, storm = sky === 'storm';
  // cloud cover softens the colour of the hour
  const soft = c => grey ? c.map(v => 1 + (v - 1) * .6) : c, dim = storm ? .46 : 1, lo = soft(h.lo).map(v => v * dim), hi = soft(h.hi).map(v => v * dim * (storm ? .85 : 1));
  return { az: b.az, el: h.el ?? b.el, top: b.top, skyTex: w.sky, lo, hi, sun: mul(w.sun, soft(h.sun)).map(v => v * (storm ? .38 : 1)), hor: mul(w.hor, lo), zen: mul(w.zen, hi),
    haze: storm ? .46 : w.haze, dull: w.dull, disk: grey ? 0 : 1, rain: storm ? 1 : 0, lit: lo.map((v, i) => Math.min(1.15, v * .55 + hi[i] * .45)) };
}
// +x is toward the beach, so an offshore wind blows toward -x
export function wind(speed, from) {
  const s = { glassy: .12, breeze: 1, strong: 2.1 }[speed] ?? 1, d = { offshore: [-1, 0], cross: [0, 1], onshore: [1, 0] }[from] || [-1, 0], on = from === 'onshore' ? 1 : from === 'cross' ? .5 : 0, gust = Math.max(0, s - .12);
  return { x: d[0], z: d[1], s, chop: ({ glassy: .34, breeze: 1, strong: 1.6 }[speed] ?? 1) * (1 + .22 * on), bump: gust * (.02 + .11 * on) + (speed === 'strong' ? .10 : 0), cap: speed === 'strong' ? .5 + .2 * on : speed === 'breeze' ? .12 * on : 0,
    // onshore wind flattens the barrel and makes it crumble; a stiff offshore holds it open
    hollow: 1 - gust * (from === 'onshore' ? .17 : from === 'cross' ? .05 : -.03) };
}
export class Rain {
  constructor(U, n = 2600) {
    const p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = Math.random(), b = Math.random(), c = Math.random(); p.set([a, b, c, a, b, c], i * 6); e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(e, 1));
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: U.uT, uWind: U.uWind, uHor: U.uHor, uUnder: U.uUnder },
      vertexShader: `attribute float end; uniform float uT,uUnder; uniform vec4 uWind; varying float vA; void main(){ vec3 box=vec3(22.,12.,22.), v=vec3(uWind.x*uWind.z*3.,-10.,uWind.y*uWind.z*3.); vec3 q=mod(position*box+v*uT-cameraPosition,box)-box*.5; float d=length(q); vA=(1.-end*.85)*smoothstep(.7,2.,d)*smoothstep(11.,6.,d)*(1.-uUnder); gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+q-v*end*.028,1.); }`,
      fragmentShader: `uniform vec3 uHor; varying float vA; void main(){ gl_FragColor=vec4(uHor*1.3,vA*.55);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = false;
  }
}
