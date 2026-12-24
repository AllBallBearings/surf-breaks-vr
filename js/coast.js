// A near shoreline in front of the distant tree line. Dimensions are in metres.
// One indexed mesh, with per-vertex flex at the tips of the palm fronds.
import * as THREE from 'three';

export function coast(U,tahiti) {
  let seed=tahiti?399:422;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pos=[],rgb=[],flex=[],ix=[],colors=new Map();
  function vertex(x,y,z,color,shade=1,bend=0) {
    if(!colors.has(color))colors.set(color,new THREE.Color(color));
    const c=colors.get(color);
    pos.push(x,y,z);rgb.push(c.r*shade,c.g*shade,c.b*shade);flex.push(bend);
    return flex.length-1;
  }
  const quad=(a,b,c,d)=>ix.push(a,b,c,a,c,d);
  const point=(angle,offset)=>{
    const r=(tahiti?443:372)+26*Math.sin(angle*4)+13*Math.sin(angle*11.4)+
      3*Math.cos(angle*38)+offset;
    return [Math.cos(angle)*r,Math.sin(angle)*r];
  };
  const arc=tahiti?1.52:1.36;
  const sand=tahiti?'#827971':'#f6cf91';
  const width=tahiti?12:28;
  let last;
  for(let i=0;i<=520;i++){
    const a=(i/260-1)*arc, h=1.4+.58*Math.sin(13*a),row=[];
    for(const [offset,y,color,light] of [[-8,-1,sand,.28],[-2,.03,sand,.48],[3,.53,sand,.77],
      [width,1.6+h*.84,sand,1],[width+5,3+h,'#6b8039',.72],[width+16,4+h,'#213921',1],[150,2,'#132f23',1]]){
      const [x,z]=point(a,offset);
      row.push(vertex(x,y,z,color,light*(.86+.16*rand()-.14*Math.sin(a*42))));
    }
    if(last)for(let j=1;j<row.length;j++)quad(last[j-1],row[j-1],row[j],last[j]);
    last=row;
  }
  // A lean through the trunk, a drooping arc for each leaflet fan, and a sunlit ridge.
  function palm(x,z,height){
    const dx=rand()*6-4,dz=rand()*6-3;
    for(let j=0;j<=4;j++){
      const u=j*.25,r=.32-.19*u;
      for(let k=0;k<4;k++){
        const a=k*Math.PI/2;
        const id=vertex(x+dx*u*u+r*Math.sin(a),3+u*height,z+dz*u+r*Math.cos(a),'#73634e',.55+.29*k);
        if(j&&k)quad(id-5,id-4,id,id-1);
        if(j&&k===3)quad(id-4,id-7,id-3,id);
      }
    }
    x+=dx;z+=dz;
    for(let k=0;k<12;k++){
      const a=k*2.4+.5*rand(),sx=Math.cos(a),sz=Math.sin(a),lift=rand()*4.8;
      const radius=(5.4-.43*lift)*(.72+.34*rand());
      const green=['#234925','#355821','#538131','#738435'][k%4];
      for(let j=0;j<=4;j++){
        const u=j*.25, w=.59*Math.sin(Math.PI*u);
        const y=height+3+u*lift+1.6*Math.sin(3.14*u)-2.95*u*u;
        for(const s of [-1,0,1]){
          const id=vertex(x+sx*radius*u+sz*w*s,y-.51*w*Math.abs(s),
            z+sz*radius*u-sx*w*s,green,(s===0?1.6:.58)*(.6+.55*rand()),u*u);
          if(j&&s>-1)quad(id-4,id-3,id,id-1);
        }
      }
    }
  }
  for(let i=0;i<34;i++){
    const a=(i/33-.5)*arc*1.93;
    for(let k=0;k<2+rand()*3;k++){
      const [x,z]=point(a+(rand()-.5)*.067,width+rand()*10);
      palm(x,z,8+14*rand());
    }
  }
  // Undergrowth in irregular clumps and dark volcanic rock at the tide line.
  // Each clump has a shaded base, a bright broken crown and a varied silhouette.
  function mound(x,y,z,r,h,color) {
    const top=vertex(x+.18*r,y+h,z,color,1.34);
    let a,b;
    for(let i=0;i<7;i++){
      const angle=i*Math.PI*2/7;
      const dx=r*Math.cos(angle),dz=r*Math.sin(angle);
      const base=vertex(x+dx,y,z+dz,color,.28);
      const crown=vertex(x+.78*dx,y+(.48+.44*rand())*h,z+.78*dz,color,.53+.68*rand());
      if(i){quad(a,base,crown,b);ix.push(b,crown,top);}
      a=base;b=crown;
    }
    quad(a,top+1,top+2,b);ix.push(b,top+2,top);
  }
  for(let i=0;i<375;i++){
    const a=arc*((i+rand())/375*2-1);
    const [x,z]=point(a,width+4+rand()*9);
    const lush=1+.49*Math.sin(a*31)+.38*Math.cos(a*47);
    mound(x,1,z,3.5+rand()*3,2.6+rand()*5.6*lush,
      ['#162f21','#405e24','#355327','#294327'][i%4]);
    if(tahiti&&rand()<.67||Math.sin(18*a)>.94){
      const [bx,bz]=point(a,rand()*4-2);
      mound(bx,-.5,bz,1.2+rand()*1.9,.85+1.38*rand(),'#393637');
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setIndex(ix);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setAttribute('bend',new THREE.Float32BufferAttribute(flex,1));
  return new THREE.Mesh(geo,new THREE.ShaderMaterial({
    side:THREE.DoubleSide,vertexColors:true,uniforms:U,
    vertexShader:`
      uniform float uT;uniform vec4 uWind;
      attribute float bend;varying vec3 c,p;
      void main(){
        p=position;c=color;
        p.xz+=uWind.xy*bend*(.087+.042*sin(uT*2.15+p.z*.3+p.x*.31));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform vec3 uSunCol,uHor,uZen;uniform sampler2D tN;
      uniform float uT;
      varying vec3 c,p;
      void main(){
        float swash=sin(p.z*.55+p.x*.62+uT*.93)+sin(p.z*.22+p.x*.19-uT);
        float edge=1.-smoothstep(.025,.235,abs(p.y-.29-.095*swash));
        vec3 col=mix(c,vec3(.78,.87,.84),.84*edge);
        vec2 q=p.xz+vec2(p.y*.85,p.y);
        vec3 grain=texture2D(tN,q*.23).xyz;
        float shadows=texture2D(tN,q*.029).z;
        col*=.58+.44*shadows+.47*grain.x;
        col*=uSunCol*.28+uZen*.84;
        gl_FragColor=vec4(mix(col,uHor,.10),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
}
