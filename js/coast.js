// Near coast in metres. Irregular strips of wet sand, lava outcrops, coastal
// scrub, broadleaf canopy, and coconut palms with flexible feathered fronds.
import * as THREE from 'three';

// Everything the near coasts share: seeded random numbers, a vertex list, plants, rocks, one material, and nine sectors to cull.
// Kinds: 0 sand, 1 trunk, 2 rock, 3 and up painted foliage. Below zero is land: -1 cliff, -2 ground, -3 masonry.
export function kit(U,seed,arc) {
  const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const {sin,cos,PI}=Math;
  const pos=[],rgb=[],attr=[],ix=[],colors=new Map();
  function vertex(x,y,z,color,shade,kind=0,u=0,v=0,flex=0) {
    if(!colors.has(color))colors.set(color,new THREE.Color(color));
    const c=colors.get(color);
    pos.push(x,y,z);rgb.push(c.r*shade,c.g*shade,c.b*shade);
    attr.push(kind,u,v,flex);
    return pos.length/3-1;
  }
  const quad=(a,b,c,d)=>ix.push(a,b,c,a,c,d);
  // Varying layback and azimuth give the tiers depth, including when viewed
  // from the side. UVs address one of sixteen individually painted crowns.
  function crownAt(x,z,a,y,w,h,tile,exposure){
    const dir=a+r()*.95-.47;
    const skew=r()*.24-.12;
    for(let j=0;j<2;j++)for(let side=0;side<=1;side++){
      const v=w*(side-.5+skew*j);
      const id=vertex(x-v*sin(dir)-j*.12*h,y+j*h,z+v*cos(dir),
        ['#b9d5b8','#b8d8bd','#b9ceb3','#c9d6be'][tile%4],exposure*(.37+.72*j),3+tile,side,j,.32*j);
      if(j&&side)quad(id-3,id-2,id,id-1);
    }
  }
  // Tilted, split basalt ledges. Match the underside into the sand, letting
  // low, wet satellite rocks break through the shore wash.
  function rock(x,z,radius,h,cols=['#494440','#343037','#51483e','#393633']) {
    const az=r()*6.28,tip=r()-.55,slim=.48+.48*r();
    const col=cols[Math.floor(r()*4)];
    const sides=9,shape=Array.from({length:sides},()=>.72+.44*r());
    const top=vertex(x,h*.97,z,col,.95,2);
    for(let j=0;j<4;j++){
      for(let k=0;k<sides;k++){
        const a=2*PI*k/sides;
        const d=radius*shape[k]*[1,.97,.75,.46][j]*(.82+.28*r());
        const v=d*sin(a),u=d*cos(a)*slim;
        const id=vertex(x+v*cos(az)+u*sin(az),h*([-.5,.17,.68,.92][j]+.24*(r()-.5)+tip*v/radius),
          z+u*cos(az)-v*sin(az),col,.41+.18*j+.26*r(),2);
        const last=k===0?id+sides-1:id-1;
        if(j)quad(last-sides,id-sides,id,last);
        if(j===3)ix.push(id,top,last);
      }
    }
  }
  function build() {
  const geo=new THREE.BufferGeometry();

  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setAttribute('info',new THREE.Float32BufferAttribute(attr,4));
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,vertexColors:true,uniforms:U,alphaToCoverage:true, // smooth leaf edges through the multisampled frame
    vertexShader:`
      uniform float uT;uniform vec4 uWind;
      attribute vec4 info;varying vec3 c,p,data;
      void main(){
        p=position;c=color;data=info.xyz;
        p.xz+=uWind.xy*info.w*(.073+.043*sin(uT*2.15+p.z*.3+p.x*.31));
        p.y+=info.w*.09*sin(uT*3.3+p.x+p.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform vec3 uSunCol,uHor,uZen,uSunDir;uniform sampler2D tN,tGrove,tWW,tLace;
      uniform float uT,uFroth;
      varying vec3 c,p,data;
      void main(){
        vec3 V=cameraPosition-p;
        float D=length(V),edge=1.;V/=D;
        vec3 N=normalize(cross(dFdx(p),dFdy(p)));
        vec3 amb=mix(uHor,uZen,.45),col=c;
        float nl=max(0.,dot(N,uSunDir));
        if(data.x>2.5){
          float tile=floor(data.x-2.5);
          vec2 coord=clamp(data.yz,.009,.991);
          vec2 uv=(vec2(mod(tile,4.),3.-floor(tile*.25))+coord)*.25;
          vec4 t=texture2D(tGrove,uv);
          edge=(t.a-(tile<4.?.30:.43))/max(fwidth(t.a),.001)+.5;
          if(edge<=0.)discard;
          float light=tile<4.?.20+.46*abs(dot(N,uSunDir)):.26+.39*coord.y;
          light*=.86+.27*sin(p.z*.47+p.x*.64);
          col*=t.rgb*(.59*amb+light*uSunCol*.60);
        }else if(data.x<-3.5){
          // Surf at the edge: broken lines rolling in over a lace of old foam, thicker against the land and on a heavier day.
          float u=data.y,a=texture2D(tWW,vec2(data.z*.055,uT*.006)).b,b=texture2D(tLace,p.xz*.034+vec2(uT*.006,0.)).r,k=texture2D(tLace,p.xz*.13).g;
          float line=fract(u*1.7-uT*.055+1.9*a),crest=smoothstep(.62,.93,line)*smoothstep(1.,.95,line);
          float cover=crest*(.35+.65*u)+smoothstep(.55,1.,u+.35*(a-.5))*.62+.22*uFroth*u;
          edge=smoothstep(.50,.72,cover*(.72+.45*uFroth)+.62*(b*.6+k*.4)-.06)*smoothstep(0.,.22,u);
          if(edge<.03)discard;
          col=(.60*amb+.30*uSunCol)*(.80+.28*k);
        }else{
          vec2 q=p.xz+vec2(p.y*.85,p.y);
          vec3 grain=texture2D(tN,q*.23).xyz;
          vec4 coarse=texture2D(tWW,q*.053);
          float flecks=texture2D(tLace,q*.31).g;
          if(data.x<-.5){
            vec3 n=normalize(N+vec3(grain.xy-.5,coarse.x-.5)*(data.x>-1.5?.75:.3));
            float facet=max(0.,dot(n,uSunDir)),up=max(n.y,0.);
            if(data.x>-1.5){
              // Beds dip gently along the shore. Runnels and stains fall across them.
              float along=p.x*uSunDir.z-p.z*uSunDir.x,lie=p.y+.05*along+2.6*coarse.b;
              float bed=texture2D(tLace,vec2(lie*.047,along*.0021)).r,stain=texture2D(tLace,vec2(along*.013,p.y*.021)+.31).g,moss=smoothstep(.45,.75,texture2D(tWW,vec2(along*.017,p.y*.03)).b+.4*up);
              col*=(.66+.44*bed+.14*stain)*(.72+.56*grain.x);col=mix(col,vec3(.055,.075,.022),.34*moss*smoothstep(5.,14.,p.y));
              float wet=1.-smoothstep(1.6,6.4,p.y+3.*coarse.b);
              col*=1.-.60*wet;
              col*=amb*(.40+.42*up)+uSunCol*(.13+.25*facet);
              float surge=1.1+.9*sin(p.z*.043+uT*.41)+.5*sin(p.x*.071-uT*.63);
              float white=1.-smoothstep(surge*.4,surge+1.5,p.y-1.8*coarse.b);
              col=mix(col,.62*amb+.24*uSunCol,white*smoothstep(.18,.75,flecks+.5*coarse.b-.12));
            }else if(data.x>-2.5){
              col*=.52+.62*coarse.b+.42*flecks+.30*(grain.x-.5);
              col*=amb*(.24+.36*up)+uSunCol*(.07+.42*facet);
            }else col*=(.90+.20*grain.x)*(amb*(.40+.24*up)+uSunCol*(.04+.44*nl));
          }else if(data.x<.5){
            float swash=sin(p.z*.55+p.x*.62+uT*.93)+sin(p.z*.22+p.x*.19-uT);
            float wet=1.-smoothstep(.26,.71,p.y+.13*coarse.b);
            // Broken canopy shadows and a narrow berm above the last wash.
            vec2 proj=p.xz+uSunDir.xz*(3.-p.y)*2.;
            float cover=texture2D(tLace,proj*.051).r;
            col*=1.-.54*smoothstep(1.39,2.47,p.y+.87*(cover-.5));
            col*=.94+.12*grain.y-.18*(1.-smoothstep(.0,.083,abs(p.y+.085*flecks-.62)));
            float front=p.y-.22-.084*swash-.14*grain.z;
            float foam=1.-smoothstep(.02,.22,abs(front));
            col*=.62+.23*coarse.b+.18*grain.x+.34*flecks;
            col*=amb*.54+uSunCol*(.23+.12*nl);
            col=mix(col,.4*col+.41*uHor,wet*.68);
            col=mix(col,(.74*amb+.34*uSunCol),foam*(.24+.72*flecks));
          }else if(data.x<1.5){
            float ring=smoothstep(.12,.28,fract(p.y*4.+.36*coarse.z));
            col*=amb*.53+uSunCol*(.082+.34*nl);
            col*=.38+.52*ring+.42*grain.x;
          }else{
            float wet=1.-smoothstep(.21,.62,p.y+.22*grain.y);
            vec3 n=normalize(N+vec3(grain.xy-.5,coarse.x-.5)*.65);
            float facet=max(0.,dot(n,uSunDir));
            col*=amb*(.21+.48*max(n.y,0.))+uSunCol*(.08+.45*facet);
            col*=.28+.94*coarse.a+.74*flecks+.37*(grain.x-.5);
            col*=1.-.53*wet;
            col+=wet*uHor*pow(1.-abs(dot(V,n)),4.)*.28;
            col+=uSunCol*wet*.33*pow(max(0.,dot(reflect(-V,n),uSunDir)),36.);
            col+=.34*amb*(1.-smoothstep(.03,.16,abs(p.y-.15*grain.z)))*flecks;
          }
        }
        float fog=1.-exp(-D*.00031);
        gl_FragColor=vec4(mix(col,uHor*.81,fog),min(edge,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  // Share attribute buffers but cull unseen headlands in both eyes.
  const group=new THREE.Group(),groups=Array.from({length:9},()=>[]);
  for(let i=0;i<ix.length;i+=3){
    const k=ix[i]*3,angle=Math.atan2(pos[k+2],pos[k]);
    const bin=THREE.MathUtils.clamp(Math.floor((angle/arc+1)*4.5),0,8);
    groups[bin].push(ix[i],ix[i+1],ix[i+2]);
  }
  const v=new THREE.Vector3();
  for(const ids of groups){
    const g=new THREE.BufferGeometry(), bounds=new THREE.Box3();
    for(const [k,buffer] of Object.entries(geo.attributes))g.setAttribute(k,buffer);
    g.setIndex(ids);
    for(const j of ids)bounds.expandByPoint(v.fromBufferAttribute(geo.attributes.position,j));
    g.boundingSphere=bounds.expandByScalar(2).getBoundingSphere(new THREE.Sphere());
    group.add(new THREE.Mesh(g,material));
  }
  return group;
  }
  return {r,vertex,quad,crownAt,rock,build};
}

export function coast(U,tahiti) {
  const {sin,cos,PI}=Math, arc=tahiti?1.52:1.38, width=tahiti?12:27;
  const {r,vertex,quad,crownAt,rock,build}=kit(U,tahiti?399:422,arc);
  const point=(angle,offset)=>{
    const radius=(tahiti?443:372)+26*sin(angle*4)+13*sin(angle*11.4)+
      3*cos(angle*38)+1.35*sin(angle*76)+offset;
    return [cos(angle)*radius,sin(angle)*radius];
  };
  const sand=tahiti?'#a08672':'#ebc997';
  // Rows bunch toward the wave wash. Shade the slope under overhanging trees.
  let last;
  for(let i=0;i<=720;i++){
    const a=(i/360-1)*arc,h=1.3+.58*sin(13*a),row=[];
    const shade=.5+.24*sin(a*73)+.19*sin(a*232)+.07*r();
    for(const [off,y,col,k] of [[-9,-1,sand,.25],[-2,.024,sand,.44],[1,.27,sand,.74],
      [4,.55,sand,.9],[width*.55,1.27,sand,.98],[width*.81,1.93,sand,.70+.3*shade],
      [width,1.8+h*.78,sand,.25+.64*shade],[width+3,3+h,'#48582b',.31],
      [width+15,5+h,'#1b311f',.7],[width+37,8+1.8*h,'#1d3b22',.8],[160,4,'#132f23',1]]){
      const [x,z]=point(a,off);
      row.push(vertex(x,y+Math.min(.2,Math.max(0,y*.07))*(r()-.5),z,col,k*(.93+.10*r()-.06*sin(a*42))));
    }
    if(last)for(let j=1;j<row.length;j++)quad(last[j-1],row[j-1],row[j],last[j]);
    last=row;
  }

  // Lines of surf on the water in front of the sand, and rock shelves for them to break over.
  let surf;
  for(let i=0;i<=480;i++){
    const a=(i/240-1)*arc,s=a*(tahiti?443:372),w=tahiti?26:44;
    const f=[0,.5,1].map(t=>{const [x,z]=point(a,1.5-w*(1-t));return vertex(x,.30+.10*t,z,'#ffffff',1,-4,t,s*.1);});
    if(surf)for(let j=1;j<3;j++)quad(surf[j-1],f[j-1],f[j],surf[j]);
    surf=f;
  }
  for(let i=0;i<(tahiti?26:34);i++){
    const a=(2*r()-1)*arc*.95,n=4+Math.floor(7*r());
    for(let k=0;k<n;k++){
      const [x,z]=point(a+(r()-.5)*.05,2-13*r()*r()),h=.5+1.7*r()*r();
      rock(x,z,h*1.7,h*(.45+.4*r()));
    }
  }
  const crown=(a,offset,...rest)=>crownAt(...point(a,offset),a,...rest);
  // Anchor the broadleaf tiers with a darker, overlapping band of thicket.
  for(let i=0;i<310;i++){
    const a=(2*i/309-1)*arc;
    crown(a,width+17,1,14+r()*9,8+r()*6,6+i%6,.48);
  }
  for(let k=0;k<3;k++){
    const n=[230,340,540][k];
    for(let j=0;j<n;j++){
      const a=(2*(j+r())/n-1)*arc;
      const size=(.73+.58*r())*(.93+.24*sin(19*a)+.16*cos(47*a));
      const off=width+[26,8,-2][k]+r()*[24,8,5][k];
      const h=size*[17,9,3.6][k];
      const tile=k===2?12+Math.floor(r()*4):4+Math.floor(r()*8);
      crown(a,off,k===2?1.90:1.95,h*(1+r()*.81),h,tile,(.64+.6*r())*(k===0?.62:1));
    }
  }
  function palm(x,z,height){
    const dx=r()*9-6,dz=r()*9-4.5,base=1.95;
    for(let j=0;j<=6;j++){
      const u=j/6,radius=.148+.12*(1-u)**2+.04*u**8;
      for(let k=0;k<=6;k++){
        const a=k*PI/3;
        const id=vertex(x+dx*(u*.6+u*u*.4)+radius*sin(a),base+u*height,
          z+dz*(1.53*u-.53*u*u)+radius*cos(a),'#90755b',.48+u*.50,1);
        if(j&&k)quad(id-8,id-7,id,id-1);
      }
    }
    x+=dx;z+=dz;
    const spin=r()*PI,scale=.76+.31*r()+height*.009;
    for(let k=0;k<17;k++){
      const a=spin+k*2.4+.3*r(),sx=cos(a),sz=sin(a);
      const pitch=(k+r())/17;
      const radius=(2.05+2.79*sin(PI*pitch))*(.88+.31*r())*scale;
      const rise=(pitch-.42)*7.2,tilt=r()*1.28-.64;
      const tile=k<3?3:Math.floor(3*r());
      const w=(.54+.31*r())*scale;
      const col=k<3?'#887140':k<9?'#84a058':'#efed99';
      for(let j=0;j<=5;j++){
        const u=j/5,y=height+base+scale*(u*rise+1.54*sin(PI*u)-.61*u*u);
        for(const side of [-1,0,1]){
          const v=w*side;
          const id=vertex(x+sx*radius*u+sz*v,y-.56*Math.abs(v)+v*tilt,
            z+sz*radius*u-sx*v,col,(.34+pitch*.55+u*.36)*(1+.35*side),
            3+tile,u,side*.5+.5,u*u);
          if(j&&side>-1)quad(id-4,id-3,id,id-1);
        }
      }
    }
  }
  for(let i=0;i<42;i++){
    const a=(i/41-.5)*arc*1.94, n=1+Math.floor(5*r());
    for(let k=0;k<n;k++){
      const offset=width-3+9*r();
      const [x,z]=point(a+(r()-.5)*.084,offset);
      palm(x,z,9+15*r());
    }
  }

  for(let i=0;i<155;i++){
    const a=arc*((i+r())/155*2-1);
    if(!tahiti && sin(18*a)+.62*cos(31*a)<.64)continue;
    const radius=.85+r()*2.5;
    for(let j=0;j<6;j++){
      const [x,z]=point(a+.019*(r()-.5),r()*6-3.8);
      const d=radius*(j===0?1:.11+.57*r());
      rock(x,z,d,d*(.45+.46*r()));
    }
  }

  return build();
}
