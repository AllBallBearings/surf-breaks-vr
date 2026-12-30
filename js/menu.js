import { face, sizesAt, BREAKS, ASSIST_NAMES, SIZE_NAMES } from './breaks.js';
import { options, label } from './conditions.js';
import { VOLUMES, levels } from './acoustics.js';
import { DYES } from './suits.js';
const $=q=>document.querySelector(q);

function button(text,fn,pressed,sub){
  const b=document.createElement('button');
  b.textContent=text;
  if(sub){const s=document.createElement('small');s.textContent=sub;b.append(s);}
  b.setAttribute('aria-pressed',pressed);b.onclick=fn;
  return b;
}

export function menu(cfg,change){
  const spots=Object.keys(BREAKS), spot=spots.indexOf(cfg.spot), b=BREAKS[cfg.spot];
  const natural=b.both?'Both ways':b.dir<0?'Natural left':'Natural right';
  $('#name').textContent=b.name;
  $('#name').classList.toggle('long',b.name.length>9);
  $('#region').textContent=b.place;
  $('#breakType').textContent=b.sub.split(' · ')[1];
  $('#direction').textContent=cfg.dir==='natural'?natural:cfg.dir+'s';
  $('#next').onclick=()=>change('spot',spots[(spot+1)%spots.length]);
  $('#prev').onclick=()=>change('spot',spots[(spot+spots.length-1)%spots.length]);
  $('#dots').replaceChildren(...spots.map(k=>{
    const v=button('',()=>change('spot',k),cfg.spot===k);
    v.title=BREAKS[k].name;v.setAttribute('aria-label',v.title);return v;
  }));
  for(const tab of document.querySelectorAll('[data-tab]')){
    tab.onclick=()=>{
      for(const other of document.querySelectorAll('[data-tab]')){
        other.setAttribute('aria-pressed',tab===other);
        $('#'+other.dataset.tab).hidden=tab!==other;
      }
    };
  }
  function row(key,values){
    $('#o-'+key).replaceChildren(...values.map(([v,t,sub])=>button(t,()=>change(key,v),cfg[key]===v,sub)));
  }
  row('size',sizesAt(b).map(i=>[i,SIZE_NAMES[i],face(b.sizes[i]).m+' m · '+face(b.sizes[i]).ft+' ft']));
  row('start',Object.entries(options.start));
  function swatches(key,colors,names){
    row(key,colors.map((c,i)=>[i,'']));
    document.querySelectorAll('#o-'+key+' button').forEach((v,i)=>{
      v.style.background=colors[i];v.title=names[i];
      v.setAttribute('aria-label',names[i]);
    });
  }
  row('surfer',[['male','Male'],['female','Female']]);
  const tones=['#f3d3b8','#dbad8a','#ad7c5c','#764c38','#4b2f22'];
  swatches('skin',tones,tones.map((c,i)=>'Skin tone '+(i+1)));
  $('#suitName').textContent=(b.cold?'Wetsuit':cfg.surfer==='female'?'Swimsuit':'Boardshorts')+' color';
  $('#cold').hidden=!b.cold;
  swatches('dye',DYES.map(d=>d.hex),DYES.map(d=>d.name));
  function setting(k,title,icon,choices) {
    const r=document.createElement('div');r.className='setting';
    if(icon)r.innerHTML='<svg aria-hidden="true"><use href="#'+icon+'"/></svg>';
    const l=document.createElement('label');l.htmlFor='o-'+k;l.textContent=title;r.append(l);
    if(k==='crowd'){
      const toggle=document.createElement('button');toggle.id=l.htmlFor;
      toggle.setAttribute('role','switch');toggle.setAttribute('aria-checked',cfg[k]);
      toggle.onclick=()=>change(k,!cfg[k]);r.append(toggle);
    }else{
      const select=document.createElement('select');select.id=l.htmlFor;
      const pairs=choices||Object.keys(options[k]).map(v=>[v,label(k,v)]);
      for(const [v,t] of pairs)select.add(new Option(t,v,false,cfg[k]===v));
      select.onchange=()=>change(k,pairs[select.selectedIndex][0]);r.append(select);
    }
    return r;
  }
  $('#weather').replaceChildren(setting('time','Time of day','sun'),setting('clouds','Cloud cover','cloud'),
    setting('wind','Wind','wind'),setting('crowd','Spectator boats','crowd'));
  $('#settings').replaceChildren(
    setting('dir','Wave direction',null,[['natural',natural],['left','Lefts'],['right','Rights']]),
    setting('assist','Assistance',null,ASSIST_NAMES.map((v,i)=>[i,v])),
    setting('tips','On-screen tips',null,[[true,'On'],[false,'Off']]),
    setting('stance','Stance',null,[['regular','Regular'],['goofy','Goofy']]),
    setting('steer','VR steering'),
    setting('comfort','Comfort vignette',null,[[true,'On'],[false,'Off']]),
    setting('sharp','Headset picture',null,[[1,'Sharp'],[0,'Smoother']]),
    setting('tumble','VR wipeouts',null,[[false,'Softer'],[true,'Full spin']]));
}

export function soundControls(container,cfg,change,prefix) {
  container.replaceChildren();
  const group=document.createElement('fieldset');
  const legend=document.createElement('legend');
  legend.textContent='Volume';
  group.append(legend);
  for(const [key,name] of Object.entries(VOLUMES)) {
    const row=document.createElement('div'), label=document.createElement('label');
    const input=document.createElement('input'), output=document.createElement('output');
    row.className='setting';
    label.textContent=name;
    label.htmlFor=input.id=prefix+'-'+key;
    input.type='range'; input.min=0; input.max=100;
    input.oninput=()=>{
      change(key,input.valueAsNumber);
      sync(key);
    };
    row.append(label,input,output);
    group.append(row);
  }
  function sync(key) {
    for(const id of ['o','live']) {
      const input=$('#'+id+'-'+key);
      if(!input)continue;
      input.value=cfg[key];
      input.nextElementSibling.value=cfg[key]+'%';
      input.setAttribute('aria-valuetext',cfg[key]+'%');
    }
  }
  const reset=document.createElement('button');
  reset.className='resetMix'; reset.textContent='Reset sound';
  reset.onclick=()=>{
    for(const [key,value] of Object.entries(levels)) { change(key,value); sync(key); }
  };
  container.append(group,reset);
  for(const key of Object.keys(VOLUMES))sync(key);
}
