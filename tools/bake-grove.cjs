// Coastal vegetation atlas. Only the offline bake needs @napi-rs/canvas.
// 4 feathered palm leaves, 8 broadleaf crowns and 4 shoreline plants.
const {createCanvas}=require('@napi-rs/canvas'),fs=require('node:fs');
const page=createCanvas(2048,2048),c=page.getContext('2d');
let seed=186;
const r=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const pick=(light,age=0)=>{
  const v=light*(.81+.44*r());
  return 'rgb('+[26+112*v+age*28,38+130*v-age*7,22+37*v].map(Math.round).join(',')+')';
};
function line(x,y,u,v,w,col){
  c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function blade(x,y,dx,dy,w,bend,v,age=0){
  const h=Math.hypot(dx,dy);
  c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));
  for(let s of [-1,1]){
    c.fillStyle=pick(v*(s>0?1:.65),age);
    c.beginPath();c.moveTo(0,0);
    c.quadraticCurveTo(h*.6,bend+s*w,h,0);
    c.quadraticCurveTo(h*.6,bend,0,0);c.fill();
  }
  c.restore();
}
function frond(id){
  for(let s of [-1,1]) {
    const n=43+id*6;
    for(let i=n;i>1;i--){
      const t=i/n,x=8+491*t,y=255+6*Math.sin(t*5);
      const span=(.68+.32*r())*222*Math.sin(Math.PI*t)**.53;
      if(r()<.033*(id+1))continue;
      blade(x,y,Math.min(502-x,span*(.28+t*.3+r()*.11)),s*span,5+10*r(),
        s*(r()-.72)*38,.27+.68*r(),id===3?.84:0);
    }
  }
  for(let i=0;i<56;i++){
    const x=6+8.9*i,y=255+6*Math.sin(i/11);
    line(x,y,x+9,y+.5*Math.cos(i/11),12-10*i/56,'#a08e44');
  }
}
function tree(id){
  const tree=id<12;
  const h=tree?160+r()*116:345,clusters=tree?28:17;
  const twig=(x,y,dx,dy,lvl,thickness)=>{
    const u=x+dx,v=y+dy;
    line(x,y,u,v,thickness,'#332d22');
    line(x+thickness*.23,y,u+thickness*.23,v,thickness*.24,'#725c40');
    if(lvl)for(let i=0;i<3;i++)twig(u,v,dx*.38+(r()-.5)*48,dy*.30-r()*17,lvl-1,thickness*.49);
  };
  twig(256,512,r()*22-11,h-470,1,21);
  const groups=[];
  for(let i=0;i<clusters;i++){
    const a=r()*6.28,t=Math.sqrt(r());
    const x=256+Math.cos(a)*164*t,y=h+Math.sin(a)*t*(tree?Math.min(116,h-92):66);
    groups.push([x,y]);twig(256,tree?h+143:500,x-256,y-(tree?h+143:500),2,6);
  }
  groups.sort((a,b)=>a[1]-b[1]);
  for(let [x,y] of groups){
    for(let i=0;i<68;i++){
      const a=i*2.4,t=Math.sqrt(r()),u=x+Math.cos(a)*52*t,v=y+Math.sin(a)*45*t;
      const light=Math.max(.05,.47+.26*Math.sin(x*.19)-.37*(y-h)/140+.43*(y-v)/45);
      for(let j=0;j<8;j++){
        const ang=r()*6.28,rad=r()*21;
        c.fillStyle=pick(light*(.46+r()*.67),id%4*.19);
        c.beginPath();c.ellipse(u+rad*Math.cos(ang),v+rad*Math.sin(ang),4+r()*8,2+r()*4,ang,0,6.29);c.fill();
      }
    }
  }
}
function pandanus(){
  for(let i=0;i<96;i++){
    const a=(r()-.5)*3.55,h=(.45+.55*r())*Math.min(440,220/(.03+Math.abs(Math.sin(a))));
    blade(256+r()*20-10,432,h*Math.sin(a),-h*Math.cos(a),9+30*r(),(r()-.5)*112,.15+.83*r());
  }
}
for(let i=0;i<16;i++){
  c.save();c.translate((i%4)*512,Math.floor(i/4)*512);
  c.beginPath();c.rect(3,3,506,506);c.clip();
  if(i<4)frond(i);else if(i<14)tree(i);else pandanus();
  c.restore();
}
fs.writeFileSync(__dirname+'/../assets/grove.webp',page.toBuffer('image/webp',94));
