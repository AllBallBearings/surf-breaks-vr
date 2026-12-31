import { clamp, ss } from './sim.js';
import { COAST, levels, range, breaker, reflection, whitewater } from './acoustics.js';

const unit = x => clamp(x,0,1);
const vary = amount => 1+amount*(2*Math.random()-1);
const volume = percent => (percent/100)**1.65;

export async function prepareAudio() {
  // Work while the textures load. Keep autoplay permission on the actual click.
  try {
    return await new Promise((resolve,reject)=>{
      const worker=new Worker(new URL('./foley-worker.js',import.meta.url),{type:'module'});
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=()=>{worker.terminate(); reject();};
    });
  } catch {
    return (await import('./foley.js')).soundBank();
  }
}

export class Sound {
  constructor() {
    this.active=new Set();
    this.mix=levels;
    this.reset();
  }

  start(bank,context) {
    if(this.c) { this.c.resume(); return; }
    const Audio=window.AudioContext || window.webkitAudioContext;
    if(!context&&!Audio)return;
    const c=this.c=context||new Audio({latencyHint:'interactive'});
    const unpack=({sr,data})=>{
      const buffer=c.createBuffer(data.length,data[0].length,sr);
      data.forEach((d,i)=>buffer.copyToChannel(d,i));
      return buffer;
    };
    this.bank={};
    for(const [k,v] of Object.entries(bank)) this.bank[k]=Array.isArray(v)?v.map(unpack):unpack(v);

    // High-pass before compression so inaudible rumble can't pump the mix.
    // Master is last so its attenuation is independent of the compressor.
    const high=this.filter('highpass',33), comp=c.createDynamicsCompressor();
    comp.threshold.value=-11; comp.knee.value=8; comp.ratio.value=12;
    comp.attack.value=.003; comp.release.value=.24;
    this.master=c.createGain();
    const ceiling=c.createWaveShaper();
    ceiling.curve=Float32Array.from({length:2049},(_,i)=>{
      const x=i/1024-1;
      return Math.abs(x)<.72 ? x : Math.sign(x)*(.72+.22*Math.tanh((Math.abs(x)-.72)/.22));
    });
    high.connect(comp).connect(ceiling).connect(this.master).connect(c.destination);
    this.surface=this.filter('lowpass',16000);
    this.surface.connect(high);
    this.bus={};
    for(const key of ['surf','rider','windVolume','submerged','body']) {
      const gain=this.bus[key]=c.createGain();
      gain.connect(key==='submerged'||key==='body'?high:this.surface);
    }
    this.setMix(this.mix,true);

    this.loops=[];
    const loop=(name,key,type,hz,position='stereo',q=-2)=>{
      const s=c.createBufferSource(), g=c.createGain(), f=this.filter(type,hz,q);
      s.buffer=this.bank[name]; s.loop=true; g.gain.value=0;
      s.connect(f).connect(g);
      let pan;
      if(position==='world') pan=this.spatial([1,0,0],true);
      if(position==='pan') pan=c.createStereoPanner();
      (pan?g.connect(pan):g).connect(this.bus[key]);
      s.start(0,Math.random()*s.buffer.duration);
      this.loops.push(g.gain);
      return {gain:g.gain,hz:f.frequency,rate:s.playbackRate,pan,output:g};
    };
    this.ambient=loop('pink','surf','lowpass',1300);
    this.wind=loop('pink','windVolume','bandpass',560,'pan',.54);
    this.gust=loop('brown','windVolume','bandpass',180,'stereo',.65);
    this.lip=loop('pink','surf','lowpass',3500,'world');
    this.boom=loop('brown','surf','lowpass',140);
    this.foam=loop('pink','surf','bandpass',4200,'stereo',.68);
    this.curtain=loop('cascade','surf','lowpass',2550);
    this.bubbles=loop('plume','surf','lowpass',960);
    this.wash=loop('cascade','surf','lowpass',2400);
    this.hull=loop('rail','rider','lowpass',510,'pan');
    this.edge=loop('pink','rider','bandpass',1550,'pan',.6);
    this.trail=loop('cascade','rider','bandpass',2300,'pan',.83);
    this.depth=loop('brown','submerged','lowpass',180);
    this.churn=loop('plume','submerged','lowpass',1300);
    this.tube=loop('pink','surf','bandpass',290,'stereo',1.5);
    // Short asymmetric wall returns inside the tube, separate from the long
    // trip to land. Feed the moving lip before spatialisation, never the wind.
    this.cavity=c.createGain(); this.cavity.gain.value=0;
    this.lip.output.connect(this.cavity);
    for(const side of [-1,1]) {
      const delay=c.createDelay(.1), p=c.createStereoPanner();
      delay.delayTime.value=side<0?.019:.032; p.pan.value=side*.84;
      this.cavity.connect(delay).connect(this.filter('lowpass',2200)).connect(p).connect(this.bus.surf);
    }
  }

  setMix(cfg,instant=false) {
    this.mix=cfg;
    if(!this.c)return;
    const set=(node,key)=>{
      const gain=volume(cfg[key]);
      if(instant)node.gain.value=gain;
      else node.gain.setTargetAtTime(gain,this.c.currentTime,.014);
    };
    set(this.master,'master');
    for(const [k,node] of Object.entries(this.bus)) set(node,k==='submerged'?'surf':k==='body'?'rider':k);
  }

  stop() {
    if(!this.c)return;
    this.reset();
    this.c.suspend();
    // Never resume an old wipeout, even if the next beach is still loading.
    for(const gain of this.loops) {
      gain.cancelScheduledValues(this.c.currentTime);
      gain.setValueAtTime(0,this.c.currentTime);
    }
  }

  reset() {
    for(const source of this.active) source.stop();
    this.active.clear();
    this.nextCrash=this.nextRipple=this.nextSlap=this.nextCarve=this.nextSpit=this.nextUpdate=0;
    this.nextSet=0; this.catching=false; this.breaking=0; this.exitTime=-Infinity;
    this.manualUntil=this.lastCrash=0; this.lastWave=null; this.lastHands=[-1,-1];
    this.side=1; this.pressure=0; this.residue=0; this.turbulence=0;
    this.lastStroke=this.lastSpin=null;
  }

  filter(type,hz,q=-2) {
    const f=this.c.createBiquadFilter();
    f.type=type; f.frequency.value=hz; f.Q.value=q;
    return f;
  }

  spatial(at,hrtf=false) {
    const p=this.c.createPanner();
    p.panningModel=hrtf?'HRTF':'equalpower';
    p.rolloffFactor=0; // attenuation applied once in the source envelope
    p.positionX.value=at[0]; p.positionY.value=at[1]; p.positionZ.value=at[2];
    return p;
  }

  play(buffer,channel,level,{delay=0,rate=1,at,pan,cutoff,sweep}={}) {
    if(!this.c||level<.0001)return;
    const c=this.c, t=c.currentTime+delay, s=c.createBufferSource(), g=c.createGain();
    s.buffer=buffer; s.playbackRate.value=rate;
    g.gain.value=level;
    let out=s;
    if(sweep) {
      const [from,to,dur,type,q,rise]=sweep;
      const f=this.filter(type,from,q);
      f.frequency.setValueAtTime(from,t);
      f.frequency.exponentialRampToValueAtTime(to,t+dur);
      g.gain.setValueAtTime(0,t);
      g.gain.linearRampToValueAtTime(level,t+rise);
      g.gain.exponentialRampToValueAtTime(.00001,t+dur);
      out=s.connect(f);
    } else if(cutoff) out=s.connect(this.filter('lowpass',cutoff));
    out=out.connect(g);
    if(at) out=out.connect(this.spatial(at));
    else if(pan!==undefined) {
      const p=c.createStereoPanner(); p.pan.value=clamp(pan,-1,1); out=out.connect(p);
    }
    out.connect(this.bus[channel]);
    this.active.add(s);
    s.onended=()=>{out.disconnect(); this.active.delete(s);};
    if(sweep) s.start(t,Math.random()*(buffer.duration-sweep[2]),sweep[2]);
    else s.start(t);
  }

  hit(v,freq,dur,type='bandpass',q=.7,end=freq*.4,pan=0,delay=0,channel='rider',rise=.021) {
    if(!this.c)return;
    this.play(this.bank.pink,channel,v,{delay,pan,sweep:[freq,end,dur,type,q,rise]});
  }

  // Unseen sets breaking to either side of the lineup. Keep only the
  // distant low roll. The visible wave takes over as it approaches.
  distant(head,profile,big,level) {
    const side=Math.random()<.5?-1:1;
    const at=[head[0]+65,2,head[2]+side*115*vary(.45)];
    const rate=profile.pitch*(.92-.23*big)*vary(.12);
    const buffer=this.bank.crashes[Math.floor(Math.random()*4)];
    const gain=(.21+.22*big)*level;
    this.play(buffer,'surf',gain,{at,rate,cutoff:315});
    this.play(this.bank.crashes[4],'surf',gain*.51,{
      at:[at[0]+38,2,at[2]*.7],rate:rate*.87,delay:.41*vary(.4),cutoff:220
    });
  }

  thunder(b,profile,big,head,first) {
    const {w,at,distance,power}=b;
    // The first lip lands as a unit. Later sections spill into water
    // that is already moving, with a softer and less uniform attack.
    const shape=w.hollow*(first?1:.35+.53*Math.random());
    const index=clamp(Math.round(7*shape+Math.random()*2.6-1.3),0,7);
    const buffer=this.bank.crashes[index], rate=profile.pitch*(1.29-.53*big)*vary(.082);
    const level=(first?1:.61*vary(.4))*(.58+.67*big)*Math.sqrt(power);
    const gain=level/(1+distance/(20+24*big));
    const cutoff=360+profile.spray*3500*Math.exp(-distance/32);
    this.play(buffer,'surf',gain,{at,delay:distance/343,rate,cutoff});
    // A second section hits up/down the line. A crossing wedge fans
    // backwards, while a tight reef lip unloads close to the first strike.
    const [lag,offset,amount]=profile.follow;
    const point=[at[0]+lag*w.vp,at[1],at[2]+w.dir*w.H*offset*vary(.24)];
    const d=range(point,head), follow=this.bank.crashes[Math.max(0,index-2)];
    this.play(follow,'surf',level*amount/(1+d/(20+24*big)),{
      at:point,delay:lag*vary(.29)+d/343,rate:rate*vary(.15),cutoff:cutoff*.73
    });
    // Return from a fixed piece of land, not from the lip or the listener.
    for(const point of profile.returns) {
      const echo=reflection(at,head,point);
      this.play(buffer,'surf',level*echo.gain,{...echo,rate});
    }
  }

  paddle(force,side,tracked=false) {
    if(!this.c)return;
    const t=this.c.currentTime, i=side>0?1:0;
    if(tracked)this.manualUntil=t+.79;
    if(t-this.lastHands[i]<.19)return;
    this.lastHands[i]=t;
    const v=unit(force), strokes=this.bank.strokes;
    this.strokeIndex=((this.strokeIndex||0)+1+Math.floor(Math.random()*(strokes.length-1)))%strokes.length;
    this.play(strokes[this.strokeIndex],'rider',.019+.048*v,{cutoff:780,pan:side*this.side*.43,rate:(.83+.17*v)*vary(.09)});
  }

  plant(long) {
    if(!this.c)return;
    const rate=long?.86:1;
    this.play(this.bank.tail,'rider',.135,{cutoff:850,rate:rate*vary(.04)});
    this.play(this.bank.front,'rider',.16,{cutoff:1040,rate:rate*vary(.04),delay:.082*vary(.2)});
    this.play(this.bank.slaps[0],'rider',.037,{cutoff:820,rate:.82,delay:.108});
  }

  carve(v,side=1) {
    if(!this.c||this.c.currentTime<this.nextCarve)return;
    this.nextCarve=this.c.currentTime+.36;
    this.hit(.21+.42*v,1600,.66,'bandpass',.5,590,side*this.side*.74);
    this.hit(.34*v,2400,.85,'bandpass',.68,950,side*this.side*.44,.065);
  }

  splash(v=1) {
    this.hit(1.55*v,4600,1.55,'lowpass',-2,260);
    this.hit(1.2*v,480,.88,'lowpass',-1,70);
    this.residue=Math.max(this.residue,v);
  }

  spit() {
    if(!this.c||this.c.currentTime<this.nextSpit)return;
    this.nextSpit=this.c.currentTime+1.4;
    this.exitTime=this.c.currentTime;
    this.play(this.bank.cascade,'surf',.89,{sweep:[2650,950,2.1,'lowpass',-2,.21]});
  }

  dive() {
    if(!this.c)return;
    this.play(this.bank.slaps[1],'rider',.25,{rate:.75});
    this.play(this.bank.plume,'rider',.84,{sweep:[2100,190,.87,'lowpass',-2,.16]});
    this.thud(.47);
    this.residue=.42;
  }

  under(power) { this.turbulence=unit(power); }

  thud(v) {
    if(!this.c)return;
    this.play(this.bank.brown,'body',2.5*v,{sweep:[155,46,.53,'lowpass',2,.018]});
  }

  reef() {
    this.thud(1.1);
    for(let i=0;i<7;i++) this.hit(.82-i*.094,1850*vary(.4),.148,'bandpass',1.1,410,0,i*.054,'body',.006);
  }

  gasp() {
    for(const [delay,dur,v] of [[.065,.68,1.25],[1.02,.97,.61],[2.3,.73,.42]]) {
      const inhale=delay!==1.02;
      for(const f of [560,1470,2980]) {
        this.hit(v*(f===1470?1:.48),f*(inhale?.76:1.2),dur,'bandpass',2.1,
          f*(inhale?1.35:.59),0,delay,'body',dur*(inhale?.27:.12));
      }
    }
  }

  // Contact sounds follow the same half-cycles as Body.pose. Physical hands
  // take priority over controller/assisted crawl until the last stroke clears.
  contact(o,speed,rough,t) {
    const stroke=Math.floor(o.stroke*2), spin=Math.floor(o.spinPhase/Math.PI);
    if(!o.wipe&&!o.under&&o.S.duck<.06&&t>=this.manualUntil) {
      if(o.S.state==='prone'&&o.paddle>.13) {
        if(stroke!==this.lastStroke) this.paddle(o.paddle,stroke%2?1:-1);
      } else if(Math.abs(o.S.spin)>.14&&spin!==this.lastSpin) this.paddle(.42,spin%2?1:-1);
    }
    this.lastStroke=stroke; this.lastSpin=spin;
    if(o.wipe||o.under)return;
    // A sudden increase in normal acceleration is a landing. Quiet water
    // still works against the rails, but without a periodic full hull slap.
    const load=unit(Math.max(0,o.S.accelN)/17+o.bow*.35+Math.abs(o.bank)*.26);
    const landing=unit((load-this.pressure)*2.5);
    if(t>this.nextSlap && (landing>.43 || speed<.25 && t>this.nextRipple)) {
      const force=.013+.047*landing+.014*load+.011*rough;
      // On plane the nose skims instead of scooping a pocket of air.
      const skim=ss(.27,.74,speed);
      const slap=this.bank.slaps[Math.floor(Math.random()*this.bank.slaps.length)];
      const pan=this.side*.52*vary(.4)*(Math.random()<.5?1:-1);
      this.play(slap,'rider',force*vary(.32)*(1-.78*skim),{
        rate:(.72+.48*speed)*vary(.24),cutoff:580+520*landing+220*speed,pan
      });
      if(skim>.1) this.play(this.bank.rail,'rider',force*skim*1.4,{
        pan,sweep:[1150,380,.34,'lowpass',-1,.044]
      });
      this.nextSlap=t+.18;
      this.nextRipple=t+vary(.64)*(.52+1.73*(1-speed)/(1+rough));
    }
    this.pressure=load;
  }

  step(o) {
    const c=this.c;
    if(!c)return;
    const t=c.currentTime, {W,S,h,f,up,wipe,under}=o;
    const k=(param,value,ramp=.085)=>param.setTargetAtTime(value,t,ramp);
    const L=c.listener;
    if(L.positionX) {
      for(const [i,axis] of ['X','Y','Z'].entries()) {
        k(L['position'+axis],h[i],.018); k(L['forward'+axis],f[i],.018); k(L['up'+axis],up[i],.018);
      }
    } else { L.setPosition(...h); L.setOrientation(...f,...up); }
    // Keep head tracking at frame rate. Smooth slower control signals at 40 Hz.
    if(t<this.nextUpdate)return;
    const elapsed=clamp(t-(this.nextUpdate-.025),0,.1);
    this.nextUpdate=t+.025;
    const b=breaker(W,h), {w,at,distance,power}=b, profile=COAST[o.spot];
    const big=unit((w.H-2)/17), rough=W.wind.rough;
    const tube=S.state==='ride'&&!wipe&&S.barrel ? .66+.34*ss(.53,.64,S.s.p) : 0;
    const speed=wipe?0:unit((S.state==='out'?Math.hypot(...S.v):S.vr)/17), spray=wipe?0:unit(S.sprayPower);
    const rightX=f[1]*up[2]-f[2]*up[1], rightZ=f[0]*up[1]-f[1]*up[0];
    this.side=clamp(rightZ*S.h[0]-rightX*S.h[2],-1,1);
    this.contact(o,speed,rough,t);
    this.residue*=Math.exp(-elapsed/(.72+big*1.37));
    const froth=Math.max(this.residue,whitewater(W,h[0],h[2],wipe?0:S.s.foam));
    const proximity=ss(78+2*w.H,1.6*w.H,distance);
    if(t>=this.nextSet) {
      this.distant(h,profile,big,(1-.88*proximity)*(1-.86*tube));
      this.nextSet=t+(3.6+profile.gap)*vary(.32);
    }
    // Catching and popping up can occur in one physics tick.
    const caught=!wipe && (S.state==='ride'||S.state==='prone'&&S.caught);
    const catchWave=caught&&!this.catching;
    this.catching=caught;
    this.breaking*=Math.exp(-elapsed/1.26);
    if(catchWave) this.breaking=1;
    const first=w.id!==this.lastWave;
    if(catchWave || power>.26&&(t>this.nextCrash||first&&t-this.lastCrash>.55)) {
      this.lastCrash=t;
      this.thunder(catchWave?{...b,power:Math.max(.8,power)}:b,profile,big,h,first||catchWave);
      this.lastWave=w.id;
      this.nextCrash=t+profile.gap*(1.24-.48*big)*vary(.38);
    }

    const gust=1+.24*Math.sin(t*1.46+.6*Math.sin(t*2.7))+.16*Math.sin(t*.56);
    const wx=W.wind.air[0]-S.v[0], wz=W.wind.air[1]-S.v[2];
    const air=Math.hypot(wx,wz), breeze=unit(air/18)*gust*(1-tube*.84);
    k(this.wind.pan.pan,-.64*(wx*rightX+wz*rightZ)/Math.max(air,1));
    k(this.wind.gain,breeze*.51); k(this.wind.hz,330+air*36);
    k(this.gust.gain,breeze*(.15+rough*.35));
    k(this.ambient.gain,(.12+.19*big+.045*rough)*(1-.73*tube),.3);
    k(this.ambient.hz,890-570*tube,.11);

    const surge=1+.17*Math.sin(t*3.7+w.seed)*Math.sin(t*1.73);
    const near=power/(1+distance/(14+16*big));
    const roll=near*surge;
    for(const [i,axis] of ['X','Y','Z'].entries()) k(this.lip.pan['position'+axis],at[i],.045);
    k(this.lip.hz,530+profile.spray*(4800-1700*big)*Math.exp(-distance/75)*(1-tube*.75));
    k(this.lip.gain,roll*(.82+.58*big)*(1+.32*tube));
    k(this.boom.gain,roll*(.69+1.12*big));
    k(this.boom.hz,185-74*big);
    k(this.cavity.gain,.61*tube,.13);
    k(this.tube.gain,tube*(1.34+.86*big)*surge,.13);
    k(this.tube.hz,(390-185*big)*(1-.27*tube)*surge,.19);

    // The falling curtain fills the tube. After the exit the larger
    // pockets drain first, leaving a softer, longer tail of fine foam.
    const age=t-this.exitTime;
    const fizz=ss(.08,.81,age)*Math.exp(-age/2.04)*(1-tube);
    const churn=tube*(.9+.28*big)+.62*this.breaking;
    k(this.curtain.gain,churn*surge,.18);
    k(this.curtain.hz,1350+1250*tube+650*this.breaking);
    k(this.curtain.rate,.76+.18*surge-.13*big);
    k(this.bubbles.gain,.24*tube*surge+.1*froth,.18);
    k(this.bubbles.rate,.82+.25*tube);
    k(this.foam.gain,.5*froth+.82*fizz,.13);
    k(this.foam.hz,3100+880*fizz);
    k(this.wash.gain,.26*froth+.35*near*profile.spray+.3*fizz);
    k(this.wash.hz,930+1250*froth+490*rough);
    const edge=unit(speed*.77+spray*.54+o.drag*.34);
    k(this.hull.gain,wipe?0:.029+.079*Math.sqrt(speed)+.053*this.pressure);
    k(this.hull.rate,.62+.78*speed);
    k(this.hull.hz,320+speed*500+rough*90);
    k(this.hull.pan.pan,this.side*o.bank*.87);
    k(this.edge.gain,wipe?0:edge*(.25-.16*tube));
    k(this.edge.hz,730+470*speed+280*spray);
    k(this.edge.pan.pan,clamp(-this.side*o.bank*1.2,-1,1));

    // Soft spray follows the loaded rail, or a hand braking in the face.
    k(this.trail.gain,wipe?0:.036*speed**2+.084*spray+.12*o.drag);
    k(this.trail.rate,.72+.55*speed);
    k(this.trail.hz,920+560*speed);
    k(this.trail.pan.pan,clamp(this.side*o.bank*1.25,-1,1));

    const turbulence=this.turbulence, deep=unit(-h[1]/7);
    k(this.surface.frequency,under?340-190*deep:16000,under?.023:.055);
    k(this.depth.gain,under?.38+.54*turbulence+.18*deep:0,.063);
    k(this.churn.gain,under?.11+turbulence*surge*.56:0,.044);
    k(this.churn.hz,530+turbulence*1450-290*deep);
    k(this.churn.rate,.76+.35*turbulence*surge);
  }
}
