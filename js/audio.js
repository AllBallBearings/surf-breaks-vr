// All sound is synthesised: surf roar, lip thunder, tube resonance, wind, water past the board, and the hush under water.
// One crash of a big wave, as samples: a crack as the lip slaps down, a rolling run of blows behind it and a low swell underneath.
// Small speakers cannot move the lowest notes, so soft clipping adds the overtones that let the ear fill them in.
export function crash(sr, sec = 4.6, rnd = Math.random) {
  const n = Math.floor(sr * sec), d = new Float32Array(n), blows = [[0, 1, .55]];
  for (let t = .12 + rnd() * .1; t < sec * .62; t += (.09 + .30 * rnd()) * (1 + t * .35)) blows.push([t, (.35 + .65 * rnd()) * Math.exp(-t * .62), .16 + .42 * rnd()]);
  const env = new Float32Array(n); for (const [t, a, l] of blows) { const i0 = Math.floor(t * sr), at = .012 * sr * (1 + t * 3); for (let i = i0, m = Math.min(n, i0 + Math.floor(l * 5 * sr)); i < m; i++) { const q = i - i0; env[i] += a * Math.min(1, q / at) * Math.exp(-q / (l * sr)); } }
  let b1 = 0, b2 = 0, dc = 0, hs = 0, ph = 0, peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = rnd() * 2 - 1, fc = 95 + 330 * Math.exp(-t * 1.5), k = 1 - Math.exp(-6.2832 * fc / sr); b1 += k * (w - b1); b2 += k * (b1 - b2); dc += .0022 * (b2 - dc);
    const kh = 1 - Math.exp(-6.2832 * (500 + 2600 * Math.exp(-t * 2.2)) / sr); hs += kh * (w - hs); ph += 6.2832 * (33 + 34 * Math.exp(-t * 2.4)) / sr;
    const low = (b2 - dc) * 9 * env[i], sub = Math.sin(ph) * .75 * Math.min(1, t / .02) * Math.exp(-t * 1.25), hiss = hs * (.30 * Math.exp(-t * 5) + .09 * env[i]);
    const v = Math.tanh(1.7 * (low + sub)) * .8 + hiss; d[i] = v * Math.min(1, (sec - t) / .8); peak = Math.max(peak, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] /= peak; return d;
}
export class Sound {
  start() {
    if (this.c) { this.c.resume(); return; } const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); const sr = c.sampleRate, mk = (sec, f) => { const b = c.createBuffer(2, sr * sec, sr); for (let ch = 0; ch < 2; ch++) f(b.getChannelData(ch)); return b; };
    const pink = mk(9, d => { let a = 0, b = 0, e = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a = .997 * a + w * .0555; b = .963 * b + w * .0750; e = .57 * e + w * .1539; d[i] = (a + b + e + w * .05) * .33; } }), brown = mk(11, d => { let a = 0; for (let i = 0; i < d.length; i++) { a = (a + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = a * 3.4; } });
    this.bufs = { pink, brown }; this.crashes = [0, 1, 2, 3].map(() => { const d = crash(sr), b = c.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); return b; }); this.big = .3; this.next = 0; this.at = [0, 0, 0]; this.dist = 20; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 19000; const cmp = c.createDynamicsCompressor(); cmp.threshold.value = -14; this.master = c.createGain(); this.master.gain.value = .85; this.dry = cmp; this.lp.connect(cmp).connect(this.master).connect(c.destination);
    const loop = (b, type, f, q, spatial) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; let o = s.connect(fl).connect(g); let p = null; if (spatial) { p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 9; p.rolloffFactor = .9; o = o.connect(p); } o.connect(this.lp); s.start(0, Math.random() * 6); return { g: g.gain, f: fl.frequency, p }; };
    this.amb = loop(pink, 'lowpass', 620, .3); this.wind = loop(pink, 'bandpass', 520, .6); this.rush = loop(pink, 'highpass', 1500, .4); this.tube = loop(pink, 'bandpass', 260, 1.1); this.roar = loop(pink, 'lowpass', 2600, .3, true); this.boom = loop(brown, 'lowpass', 150, .5, true); this.deep = loop(brown, 'lowpass', 210, .4); const direct = (b, type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(cmp); s.start(0, Math.random() * 6); return { g: g.gain, f: fl.frequency }; }; this.churn = direct(pink, 'bandpass', 420, .5); this.fizz = direct(pink, 'highpass', 3800, .3);
  }
  hit(vol, freq, dur, type = 'bandpass', q = .7, end = freq * .4) { if (!this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.bufs.pink; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, end), t + dur); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .025); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(f).connect(g).connect(this.lp); s.start(t, Math.random() * 7, dur + .05); }
  // inside the washing machine: a roar that lurches as you turn, hiss of bubbles, blows to the chest
  under(p) { if (!this.c) return; const t = this.c.currentTime, w = .5 + .5 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1); this.churn.g.setTargetAtTime(p * (.55 + 1.1 * w), t, .05); this.churn.f.setTargetAtTime(220 + 620 * w * p, t, .06); this.fizz.g.setTargetAtTime(p > 0 ? .02 + .07 * p * (1 - w) : 0, t, .08); }
  // The lip coming down. Bigger waves are deeper, longer and louder. Distance dulls the crack and delays it.
  thunder(v) {
    if (!this.c) return; const c = this.c, t = c.currentTime + Math.min(.6, this.dist / 343), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createPanner();
    s.buffer = this.crashes[Math.floor(Math.random() * this.crashes.length)]; s.playbackRate.value = (1.28 - .56 * this.big) * (.93 + .14 * Math.random()); f.type = 'lowpass'; f.frequency.value = 700 + 5200 * Math.exp(-this.dist / 45); g.gain.value = v * (.35 + 1.25 * this.big);
    p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 16 + 18 * this.big; p.rolloffFactor = .8; p.positionX.value = this.at[0]; p.positionY.value = this.at[1]; p.positionZ.value = this.at[2];
    s.connect(f).connect(g).connect(p).connect(this.lp); s.start(t); s.onended = () => p.disconnect();
  }
  thud(v) { if (!this.c) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(30, t + .28); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.1 * v, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.connect(g).connect(this.dry); o.start(t); o.stop(t + .55); }
  reef() { this.thud(1.1); if (!this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.bufs.pink; f.type = 'bandpass'; f.frequency.setValueAtTime(1900, t); f.frequency.linearRampToValueAtTime(700, t + .4); f.Q.value = 1.4; g.gain.setValueAtTime(0, t); for (let i = 0; i < 6; i++) { g.gain.linearRampToValueAtTime(.9 - i * .13, t + .02 + i * .065); g.gain.linearRampToValueAtTime(.12, t + .055 + i * .065); } g.gain.linearRampToValueAtTime(0, t + .5); s.connect(f).connect(g).connect(this.dry); s.start(t, Math.random() * 7, .6); }
  gasp() { if (!this.c) return; const c = this.c, t0 = c.currentTime; [[.15, .75, 1500, 1.0], [1.25, .7, 900, .5], [2.2, .8, 1300, .45], [3.2, .8, 850, .35]].forEach(([d, l, fr, v]) => { const t = t0 + d, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.bufs.pink; f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(fr * .7, t); f.frequency.linearRampToValueAtTime(fr * 1.25, t + l); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + l * .55); g.gain.linearRampToValueAtTime(0, t + l); s.connect(f).connect(g).connect(this.dry); s.start(t, Math.random() * 7, l); }); }
  paddle(v) { this.hit(.35 * v + .08, 900 + 500 * Math.random(), .5, 'bandpass', .8, 350); }
  carve(v) { this.hit(.42 * v + .10, 2400 + 900 * Math.random(), .45 + .25 * v, 'bandpass', .55, 700); }
  splash() { this.hit(1.3, 2600, 1.6, 'lowpass', .3, 180); this.hit(1.2, 120, 1.4, 'lowpass', .5, 40); } spit() { this.hit(1.3, 3200, 1.7, 'bandpass', .35, 700); }
  step(o) { // head, forward, breaking point, closeness 0..1, speed, barrel, under, spray
    const c = this.c; if (!c) return; const t = c.currentTime, k = (p, v, s = .12) => p.setTargetAtTime(v, t, s), L = c.listener; if (L.positionX) { k(L.positionX, o.h[0], .03); k(L.positionY, o.h[1], .03); k(L.positionZ, o.h[2], .03); k(L.forwardX, o.f[0], .03); k(L.forwardY, o.f[1], .03); k(L.forwardZ, o.f[2], .03); } else { L.setPosition(...o.h); L.setOrientation(...o.f, 0, 1, 0); }
    for (const s of [this.roar, this.boom]) { k(s.p.positionX, o.b[0], .05); k(s.p.positionY, o.b[1], .05); k(s.p.positionZ, o.b[2], .05); }
    const sp = o.spray || 0, big = this.big = Math.min(1, Math.max(0, ((o.H || 5) - 3) / 11)); this.at = o.b; this.dist = Math.hypot(o.b[0] - o.h[0], o.b[1] - o.h[1], o.b[2] - o.h[2]);
    // While the lip keeps falling down the line, the blows keep rolling.
    if (o.power > .25 && t > this.next) { if (this.next) this.thunder((.45 + .5 * Math.random()) * o.power); this.next = t + (1.9 - 1.15 * big) * (.6 + .8 * Math.random()); }
    const roll = 1 + .30 * big * Math.sin(t * 5.1) * Math.sin(t * 1.7 + 1);
    k(this.lp.frequency, o.under ? 260 : 19000, .06); k(this.amb.g, .10); k(this.wind.g, .035 + o.speed * .010); k(this.wind.f, 420 + o.speed * 45); k(this.rush.g, o.wet * Math.min(.48, o.speed * .021 + sp * .26)); k(this.rush.f, 1500 + sp * 1100); k(this.tube.g, o.barrel ? 1.0 : 0, .3); k(this.tube.f, 210 + 80 * Math.sin(t * .9)); k(this.roar.g, (1.25 + .7 * big) * o.power); k(this.roar.f, 2900 - 1300 * big); k(this.boom.g, (1.7 + 3.4 * big) * o.power * roll); k(this.boom.f, 175 - 45 * big); k(this.deep.g, o.under ? 1.2 : 0);
  }
}
