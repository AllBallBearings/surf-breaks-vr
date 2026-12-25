// Continuous at the edge of the dead zone. Leave room for fine trim near centre.
export function curve(value=0,dead=.12) {
  const t=Math.min(1,Math.max(0,(Math.abs(value)-dead)/(1-dead)));
  return Math.sign(value)*t*(.39+.61*t*t);
}
export const damp=(a,b,rate,dt)=>a+(b-a)*(1-Math.exp(-rate*dt));
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

export class ScreenInput {
  constructor(canvas,keys,look,stand,quit,playing){
    Object.assign(this,{keys,look,stand,quit,playing});
    this.reset();
    window.addEventListener('keydown',e=>{
      if(!playing()||e.repeat)return;
      keys[e.code]=1;
      if(e.code==='Space'){stand();e.preventDefault();}
      if(e.code==='Escape')quit();
      if(e.code==='KeyF')this.center();
    });
    window.addEventListener('keyup',e=>keys[e.code]=0);
    window.addEventListener('blur',()=>this.reset());
    canvas.addEventListener('pointerdown',e=>{
      if(!playing())return;
      canvas.setPointerCapture(e.pointerId);
      this.drag=e;
    });
    canvas.addEventListener('pointermove',e=>{
      if(e.pointerId!==this.drag?.pointerId)return;
      const rate=Math.max(.0036,Math.PI/innerWidth);
      look.y=wrap(look.y-(e.clientX-this.drag.clientX)*rate);
      look.p=Math.max(-1.51,Math.min(1.45,look.p-(e.clientY-this.drag.clientY)*rate));
      this.drag=e;
    });
    canvas.addEventListener('lostpointercapture',()=>this.drag=null);
    canvas.addEventListener('dblclick',()=>this.center());
    for(const b of document.querySelectorAll('[data-key]')){
      const k=b.dataset.key;
      b.addEventListener('pointerdown',e=>{
        e.preventDefault();b.setPointerCapture(e.pointerId);keys[k]=1;
        b.classList.add('held');if(k==='Space')stand();
      });
      b.addEventListener('lostpointercapture',()=>{keys[k]=0;b.classList.remove('held');});
    }
    const pad=document.querySelector('#rail');
    const move=e=>{
      const r=pad.getBoundingClientRect();
      this.x=Math.min(1,Math.max(-1,(e.clientX-r.left)/r.width*2-1));
      pad.style.setProperty('--rail',this.x*39+'%');
    };
    pad.addEventListener('pointerdown',e=>{pad.setPointerCapture(e.pointerId);move(e);});
    pad.addEventListener('pointermove',e=>{if(pad.hasPointerCapture(e.pointerId))move(e);});
    pad.addEventListener('lostpointercapture',()=>{this.x=0;pad.style.setProperty('--rail','0%');});
  }
  reset(){
    for(const k in this.keys)this.keys[k]=0;
    this.x=this.glance=0;this.drag=null;
  }
  center(){this.look.y=0;this.look.p=-.06;}
  read(dt,input,s){
    const k=this.keys;
    const gp=Array.from(navigator.getGamepads?.()||[]).find(g=>g?.mapping==='standard');
    const button=i=>gp?.buttons[i]?.value||0;
    if(button(0)>.5&&!this.pop)this.stand();
    this.pop=button(0)>.5;
    const right=k.KeyD||k.ArrowRight?1:0,left=k.KeyA||k.ArrowLeft?1:0;
    const fine=k.ShiftLeft||k.ShiftRight;
    const turn=(right-left)*(fine?.32:1)||curve(this.x,.03)||curve(gp?.axes[0]);
    const drive=k.KeyW||k.ArrowUp?1:Math.max(button(7),-curve(gp?.axes[1]));
    const brake=k.KeyC?1:Math.max(button(6),curve(gp?.axes[1]));
    const tuck=k.KeyS||k.ArrowDown||button(1)>.5;
    input.paddle=drive?drive*.88:Math.max(0,input.paddle-dt*1.4);
    input.turn=-turn;
    input.hold=tuck;
    input.sit=s.state==='prone'&&!s.caught&&!s.duckT&&tuck;
    input.duck=s.state!=='ride'&&!s.caught&&(k.KeyC||button(6)>.45);
    input.lean=damp(input.lean,turn,7,dt);
    input.crouch=damp(input.crouch,tuck?1:s.barrel?.58:.14,8,dt);
    input.trim=damp(input.trim,(drive-brake)*(fine?.42:1),6,dt);
    input.stall=0;
    this.glance=damp(this.glance,k.KeyR?Math.PI:k.KeyQ?1.36:k.KeyE?-1.36:0,11,dt);
    this.look.y=wrap(this.look.y-curve(gp?.axes[2])*dt*2.7);
    this.look.p=Math.min(1.45,Math.max(-1.51,this.look.p-curve(gp?.axes[3])*dt*1.8));
  }
}
