import { VOLUMES } from './acoustics.js';
import { label } from './conditions.js';
// In-headset text and menu, drawn to a canvas and floated in front of the surfer.
import * as THREE from 'three';
import { DYES } from './suits.js';
import { face, BREAKS, SIZE_NAMES, ASSIST_NAMES } from './breaks.js';
const W = 1024, H = 640, FT = '"Avenir Next","Segoe UI",Roboto,Helvetica,Arial,sans-serif';
export class Panel {
  constructor() { this.c = document.createElement('canvas'); this.c.width = W; this.c.height = H; this.x = this.c.getContext('2d'); this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5 * H / W), new THREE.MeshBasicMaterial({ map: this.t, transparent: true, depthTest: false, toneMapped: false })); this.mesh.renderOrder = 90; this.mesh.visible = false; this.on = 0; this.a = 0; this.menuOn = false; this.hit = []; this.hov = null; this.yaw = null; }
  clear() { if (!this.menuOn) this.on = 0; }
  text(s, x, y, f, col, al = 'center') { const c = this.x; c.font = f; c.textAlign = al; c.fillStyle = col; c.shadowColor = 'rgba(0,20,26,.75)'; c.shadowBlur = 16; c.fillText(s, x, y); c.shadowBlur = 0; }
  wrap(s, y, f, col) { const c = this.x; c.font = f; let l = ''; for (const w of s.split(' ')) { if (c.measureText(l + w).width > 860) { this.text(l.trim(), W / 2, y, f, col); y += 52; l = ''; } l += w + ' '; } this.text(l.trim(), W / 2, y, f, col); }
  message(a, b) { if (this.menuOn) return; this.x.clearRect(0, 0, W, H); this.text(a, W / 2, 300, `600 92px ${FT}`, '#fff'); if (b) this.wrap(b, 370, `400 40px ${FT}`, '#e3f2f0'); this.t.needsUpdate = true; this.on = 1; }
  result(h, rows, foot, tip) { if (this.menuOn) return; this.x.clearRect(0, 0, W, H); this.text(h, W / 2, 200, `600 84px ${FT}`, '#fff'); rows.forEach(([v, l], i) => { const x = 152 + i * 240; this.text(v, x, 330, `600 54px ${FT}`, '#fff'); this.text(l, x, 376, `400 30px ${FT}`, '#cfe6e3'); }); if (foot) this.wrap(foot, 460, `400 36px ${FT}`, '#e3f2f0'); if (tip) this.wrap(tip, 580, `600 32px ${FT}`, '#77f5da'); this.t.needsUpdate = true; this.on = 1; }
  menu(on, cfg, cb, replay = this.replay) {
    this.replay = replay;
    this.menuOn = on; this.on = on ? 1 : 0; if (!on) return; this.cb = cb; this.cfg = cfg; const c = this.x, b = BREAKS[cfg.spot]; c.clearRect(0, 0, W, H); c.fillStyle = 'rgba(6,32,38,.88)'; c.beginPath(); c.roundRect(0, 0, W, H, 34); c.fill(); this.hit = [];
    const rows = [['spot', 'Break', b.name], ['size', 'Swell', `${SIZE_NAMES[cfg.size]}, ${face(b.sizes[cfg.size]).m} m / ${face(b.sizes[cfg.size]).ft} ft`], ['dir', 'Direction', { natural: b.both ? 'Both ways' : 'Natural ' + (b.dir < 0 ? 'left' : 'right'), left: 'Lefts', right: 'Rights' }[cfg.dir]], ['assist', 'Help', ASSIST_NAMES[cfg.assist]], ['stance', 'Stance', cfg.stance === 'goofy' ? 'Goofy' : 'Regular'], ['comfort', 'Comfort vignette', cfg.comfort ? 'On' : 'Off'], ['tumble', 'Wipeouts', cfg.tumble ? 'Full spin' : 'Softer'], ['skin', 'Skin tone', String(cfg.skin + 1)], ['surfer', 'Surfer', cfg.surfer === 'female' ? 'Female' : 'Male'], ['dye', b.cold ? 'Wetsuit' : 'Suit', DYES[cfg.dye].name]];
    const names={time:'Light',clouds:'Clouds',wind:'Wind',start:'Takeoff',steer:'Steering'};
    for(const k of Object.keys(names))rows.push([k,names[k],label(k,cfg[k])]);
    rows.push(['crowd','Boats',cfg.crowd?'On':'Off'],['tips','Tips',cfg.tips?'On':'Off']);
    for(const [key,name] of Object.entries(VOLUMES)) rows.push([key,name,cfg[key]+'%']);
    rows.forEach(([k,l,v],i)=>{
      const x=i<10?16:520,y=12+(i<10?i:i-10)*46;
      const highlight=(id,left,width)=>{
        if(this.hov===id){
          c.fillStyle='rgba(105,255,217,.18)';c.beginPath();c.roundRect(left,y,width,44,12);c.fill();
        }
        this.hit.push([id,y,y+46,left,left+width]);
      };
      const mix=k in VOLUMES;
      if(mix){
        for(const sign of [-1,1]){
          const left=x+(sign<0?238:403);
          highlight(k+':'+sign*10,left,84);
          this.text(sign<0?'−':'+',left+42,y+33,`600 34px ${FT}`,'#77f5da');
        }
      }else highlight(k,x,488);
      if(k==='dye'){c.fillStyle=DYES[cfg.dye].hex;c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.arc(x+190,y+22,13,0,7);c.fill();c.stroke();}
      this.text(l,x+13,y+32,`400 27px ${FT}`,'#b9d6d3','left');
      this.text(v,x+(mix?362:471),y+32,`600 28px ${FT}`,'#fff',mix?'center':'right');
    });
    c.fillStyle = this.hov === 'go' ? '#ffd9a0' : '#77f5da'; c.beginPath(); const goW = replay ? 620 : W - 48; c.roundRect(24, 530, goW, 88, 18); c.fill(); c.font = `600 42px ${FT}`; c.textAlign = 'center'; c.fillStyle = '#10272b'; c.fillText('Paddle out', 24 + goW / 2, 588); this.hit.push(['go', 524, 624, 24, 24 + goW]);
    if (replay) { c.fillStyle = this.hov === 'replay' ? '#ffd9a0' : '#d5f3ee'; c.beginPath(); c.roundRect(660, 530, W - 684, 88, 18); c.fill(); c.fillStyle = '#10272b'; c.fillText('Replay ride', 660 + (W - 684) / 2, 588); this.hit.push(['replay', 524, 624, 660, W - 24]); } this.t.needsUpdate = true;
  }
  pick(r) { const h = r.intersectObject(this.mesh)[0]; if (!h) return null; const y = (1 - h.uv.y) * H; const q = this.hit.find(a => y >= a[1] && y < a[2] && (a.length===3 || (h.uv.x*W>=a[3]&&h.uv.x*W<a[4]))); return q ? q[0] : null; }
  hover(r) { const k = this.pick(r); if (k && k !== this.hov) { this.hov = k; this.menu(true, this.cfg, this.cb); } }
  click(r) { const k = this.pick(r); if (k) this.cb(k); }
  step(dt, hp, hq, xr) { this.a += ((xr ? this.on : 0) - this.a) * Math.min(1, dt * 8); this.mesh.visible = this.a > .01; if (!this.mesh.visible) { this.yaw = null; return; } this.mesh.material.opacity = this.a; const y = new THREE.Euler().setFromQuaternion(hq, 'YXZ').y; if (this.yaw === null) this.yaw = y; let d = Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw)); if (!this.menuOn) this.yaw += d * Math.min(1, dt * 2.5); const r = this.menuOn ? 1.35 : 2.1; this.mesh.position.set(hp.x - Math.sin(this.yaw) * r, hp.y + (this.menuOn ? -.05 : .28), hp.z - Math.cos(this.yaw) * r); this.mesh.rotation.set(0, this.yaw, 0); }
}
