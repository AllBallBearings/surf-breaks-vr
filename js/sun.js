import * as THREE from 'three';
import { COMMON, SKY } from './glsl.js';
import { TIMES } from './conditions.js';
import { LITE } from './device.js';

// Use the same light field for the sky, reef, whitewater and glossy surfaces.
// Prefilter only when the user changes the sky. Keep ownership of the render target.
export class Sunlight {
  constructor(U,scene,sun,renderer){
    Object.assign(this,{U,scene,sun,renderer});
    this.dome=new THREE.Scene();
    this.dome.add(new THREE.Mesh(new THREE.SphereGeometry(50,32,24),new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms:U, toneMapped:false,
      vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}',
      fragmentShader:`${COMMON}${SKY}
        varying vec3 d;
        void main(){
          vec3 n=normalize(d);
          vec3 c=skyLod(n,2.);
          c=mix(vec3(.018,.135,.17)*(uHor+uZen),c,ss(-.15,.06,n.y));
          gl_FragColor=vec4(c,1.);
        }`
    })));
    if(LITE){ // sky and land in one cube, so a headset gets the whole reflection from a single read
      this.cube=new THREE.WebGLCubeRenderTarget(256,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
      this.probe=new THREE.CubeCamera(.1,100,this.cube);this.probeDome=new THREE.Scene();
      this.probeDome.add(new THREE.Mesh(new THREE.SphereGeometry(50,48,32),new THREE.ShaderMaterial({
        side:THREE.BackSide,uniforms:U,toneMapped:false,
        vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}',
        fragmentShader:`${COMMON}${SKY} uniform sampler2D tMountain;uniform float uPeak;uniform vec3 uLand; varying vec3 d;
          void main(){vec3 R=normalize(d);R.y=max(R.y,0.);R=normalize(R);vec3 c=skyLod(R,1.5);
            if(R.x>-.20&&R.y<uPeak){vec2 q=vec2(.5+atan(R.z,R.x)/3.66519,R.y/(max(.2,length(R.xz))*uPeak));vec4 m=textureLod(tMountain,clamp(q,.001,.999),2.5);
              c=mix(c,m.rgb*uLand*1.5+uHor*.09,m.a*ss(-.20,.01,R.x)*ss(1.,.97,q.y));}
            c+=uSunCol*.075*pow(sat(dot(R,uSunDir)),56.);gl_FragColor=vec4(c,1.);}`
      })));
      U.tEnv={value:this.cube.texture};
    }
  }

  set(e,cfg,sky) {
    const {scene,sun,U,renderer}=this, preset=TIMES[cfg.time];
    const {az,el,hor,zen,sun:rgb}= {...e,...preset};
    const cover={clear:0,scattered:.54,squall:1}[cfg.clouds];
    const transmission=cover===1?.105:cover===0?1.1:1;
    const warmth={day:0,dawn:1,gold:.77}[cfg.time];
    const a=az*Math.PI/180,l=el*Math.PI/180;
    U.tSky.value=sky; U.tMountain.value=e.mtn;
    U.uWeather.value.set(cover,0,warmth,transmission);
    U.uSunDir.value.set(Math.cos(l)*Math.cos(a),Math.sin(l),Math.cos(l)*Math.sin(a));
    U.uSunCol.value.set(...rgb).multiplyScalar(transmission);
    U.uHor.value.set(...hor); U.uZen.value.set(...zen);
    U.uLand.value.set(...preset.tint);
    if(cover===1){
      U.uHor.value.lerp(new THREE.Vector3(.6,.67,.76),.76);
      U.uZen.value.lerp(new THREE.Vector3(.28,.34,.43),.78);
      U.uLand.value.multiplyScalar(.53);
    }
    this.peak=Math.max(...rgb)*transmission;
    sun.color.setRGB(...rgb.map(v=>v/Math.max(...rgb)));
    sun.intensity=this.peak;
    const p=new THREE.PMREMGenerator(renderer);
    const xr=renderer.xr.enabled;
    renderer.xr.enabled=false;
    try {
      const target=p.fromScene(this.dome,0,.1,100,{size:128});
      scene.environment=target.texture;
      this.target?.dispose();
      this.target=target;
      this.probe?.update(renderer,this.probeDome);
    } finally { p.dispose(); renderer.xr.enabled=xr; }
  }

  step(t,s) {
    const {U,sun,scene}=this;
    U.uWeather.value.y=t*U.uWind.value.y*.000065;
    // Occlusion from the pitching water section, with a little green bounce.
    const exposure=1-Math.min(1,Math.max(0,s.hs))*(1-s.ao);
    sun.intensity=this.peak*(.10+.93*exposure);
    scene.environmentIntensity=.46+.40*exposure;
    U.uShelter.value=exposure;
  }
}
