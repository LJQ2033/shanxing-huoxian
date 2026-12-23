'use strict';
(()=>{
 const {v,noiseTexture,clamp}=Tour;
 const pass='varying vec3 wp; varying vec3 tintV; varying vec3 n; varying float type;';
 const vertex=pass+
  'attribute vec3 tint; attribute float kind; void main(){vec4 pos=modelMatrix*vec4(position,1.);wp=pos.xyz;n=mat3(modelMatrix)*normal;tintV=tint;type=kind;gl_Position=projectionMatrix*viewMatrix*pos;}';
 const fragment=pass+ `
 uniform sampler2D noiseTex,shadowTex;
 uniform mat4 sunVP;
 uniform float haze, mirror, hasShade;
 uniform vec3 sun;
 void main(){
   if(mirror>.5 && wp.y < -.04) discard;
   vec3 N=normalize(n);
   vec3 dir=wp-cameraPosition;
   float dist=length(dir);
   vec3 col=tintV;
   float lit=dot(N,sun);
   float direct=clamp(lit*.73+.32,0.,1.);
   if(hasShade>.5 && mirror<.5){
     vec3 uv=(sunVP*vec4(wp+N*.33,1.)).xyz*.5+.5;
     if(max(abs(uv.x-.5),abs(uv.y-.5))<.496 && uv.z>0. && uv.z<1.){
       float s=0.; float bias=.00063;
       for(int i=0;i<2;i++) for(int j=0;j<2;j++){
         vec2 q=uv.xy+(vec2(float(i),float(j))-.5)*.00135;
         s+=step(uv.z-bias,texture2D(shadowTex,q).r);
       }
       direct*=.22+.195*s;
     }
   }
   vec3 light=mix(vec3(.55,.76,.83),vec3(1.29,1.18,.86),direct);
   float high=clamp(.5+.5*N.y,0.,1.);
   light*=.76+.28*high;
   if(type<.5 || type>3.5){
     // Strata track height, fissures follow each cliff in world space.
     vec2 rock=vec2(wp.x+wp.z*(type>4.5?.255:.72),wp.y+wp.z*.13);
     vec4 broad=texture2D(noiseTex,rock*vec2(.032,.021));
     vec2 freq=type>4.5?vec2(.066,.024):vec2(.081,.06);
     vec4 small=texture2D(noiseTex,rock*freq+broad.r*.058);
     vec4 grit=texture2D(noiseTex,rock*.146+small.r*.008);
     float grain=texture2D(noiseTex,wp.xz*.056).g;
     float cracks=smoothstep(.14,.4,small.g);
     float bed=fract(wp.y*.132+wp.x*.018+wp.z*.003+broad.r*.69+small.r*.065);
     float fault=smoothstep(.43,.68,broad.r*.51+small.r*.37+small.g*.12);
     float tone=.72+.28*broad.r+.2*small.g+.15*grit.g+.08*small.b;
     tone*=.83+.17*smoothstep(.012,.065,bed)+.06*grain;
     tone*=.72+.28*fault+.09*cracks+.09*grit.a;
     float strata=smoothstep(.55,.67,small.r*.6+broad.g*.24+grit.r*.16);
     col*=mix(vec3(.89,.94,.98),vec3(1.03,.98,.91),strata)*tone;
     col=mix(col,vec3(.17,.39,.27),smoothstep(.67,.91,broad.r)*smoothstep(.18,.83,N.y));
     if(type>4.5){
       // Reuse the same samples for the undercut shelf and runoff stains.
       float h=wp.y+.072*(wp.x+36.)+broad.r*1.22+broad.g*.38+grit.g*.19;
       float shelf=(1.-smoothstep(.04,.35,abs(h-11.34)))*(1.-smoothstep(-40.,-14.,wp.x+small.r*8.));
       float seam=1.-shelf*(.35+.59*grit.g);
       float stain=smoothstep(.45,.69,small.g*.67+grit.r*.21+small.b*.12);
       float weather=.64+.29*smoothstep(.21,.58,small.g)+.23*grit.b;
       col*=weather*(.35+.65*seam)*(1.-.3*stain);
       col*=.69+.31*smoothstep(.26,.48,small.r*.4+broad.g*.36+grit.g*.24);
       col*=.68+.32*smoothstep(.015,.073,bed+grit.g*.025);
       col+=vec3(.145,.141,.143)*(1.-stain)*(1.-smoothstep(6.,12.,h));
       light=mix(light,vec3(dot(light,vec3(.28,.59,.13))),.51);
     }
   }else if(type<1.5){
     vec4 flecks=texture2D(noiseTex,vec2(wp.x+.5*wp.z,wp.y-.38*wp.z)*.092);
     col*=.72+flecks.g*.36+flecks.b*.23;
     col+=vec3(.08,.093,.018)*smoothstep(.45,.83,flecks.g)*high;
   }else if(type>2.5){
     vec4 pat=texture2D(noiseTex,wp.xz*.024);
     col*=.74+pat.r*.36+pat.g*.16;
   }
   col=col*light+vec3(.018,.045,.048);
   col*=.72+.28*smoothstep(-.2,1.55,wp.y);
   float scale=dist*haze;
   float foot=1.-smoothstep(0.,64.,abs(wp.y));
   float fog=1.-exp(-max(scale-.61,0.)*mix(.92,1.29,foot));
   vec3 fogCol=mix(vec3(.32,.62,.63),vec3(.92,.94,.83),smoothstep(.42,3.,scale+foot*.54));
   col=mix(col,fogCol,fog);
   gl_FragColor=vec4(col,1.);
 }`;
 const skyFrag=`
 varying vec3 dir;
 uniform sampler2D noiseTex;
 uniform float time;
 void main(){
   vec3 d=normalize(dir);
   float h=max(d.y,.0);
   float l=length(d-normalize(vec3(-.29,.174,-1.)));
   vec3 c=mix(vec3(1.,.948,.79),vec3(.25,.64,.77),smoothstep(.0,.63,h));
   vec2 uv=d.xz/(h+.09)*vec2(.11,.16);
   vec4 clouds=texture2D(noiseTex,uv+vec2(time*.001,0.));
   float threads=texture2D(noiseTex,uv*2.4+clouds.r*.14).r;
   c=mix(c,vec3(1.,.975,.897),smoothstep(.52,.83,clouds.r*.8+threads*.39)*.84);
   c+=vec3(.23,.097,.013)*exp(-3.9*l);
   c=mix(c,vec3(1.,1.,.93),1.-smoothstep(.043,.045,l));
   gl_FragColor=vec4(c,1.);
 }`;
 const riverFrag=`
 varying vec3 wp;
 uniform sampler2D noiseTex, reflection;
 uniform vec2 size;
 uniform float time,haze,reflectOn;
 void main(){
   vec2 screen=gl_FragCoord.xy/size;
   vec3 toEye=cameraPosition-wp;
   float dist=length(toEye);
   vec3 eye=toEye/dist;
   float f=pow(1.-abs(eye.y),2.);
   vec2 p=wp.xz;
   float t=time;
   vec4 a=texture2D(noiseTex,p*vec2(.009,.025)+vec2(-t*.003,t*.005));
   vec4 b=texture2D(noiseTex,p*vec2(.015,.074)+vec2(t*.006,t*.015)+a.r*.042);
   vec4 ripple=texture2D(noiseTex,p*vec2(.021,.15)-vec2(t*.002,t*.021)+b.g*.003);
   vec2 wave=vec2(a.g+b.g-1.,b.g+ripple.g-1.);
   vec2 uv=vec2(screen.x,1.-screen.y)+wave*vec2(.009,.042)*(1.-.5*abs(eye.y));
   vec3 sky=texture2D(reflection,clamp(uv,.002,.998)).rgb;
   vec3 base=mix(vec3(.045,.33,.35),vec3(.24,.68,.63),a.r*.79+b.r*.21);
   vec3 c=mix(base,sky,(.36+.48*f)*reflectOn);
   c+=vec3(.12,.195,.157)*smoothstep(.66,.96,b.g*.67+ripple.b*.33);
   float shine=pow(max(0.,dot(normalize(vec2(.51,.89)),normalize(eye.xz+.001))),24.);
   float glitter=smoothstep(.76,.91,ripple.g*.54+b.g*.46)*(.15+.96*shine);
   c+=vec3(1.,.91,.61)*glitter+vec3(.17,.115,.053)*shine*(a.r+.03);
   c=mix(c,vec3(.85,.914,.81),smoothstep(.48,3.45,dist*haze)*.84);
   gl_FragColor=vec4(c,1.);
 }`;
 const mat=(uniforms,vertexShader,fragmentShader,opts={})=>new THREE.ShaderMaterial({
   uniforms,vertexShader,fragmentShader,side:THREE.DoubleSide,...opts
 });
 function engine(canvas){
   const renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance'});
   const camera=new THREE.PerspectiveCamera(48,1,.25,2000);
   const texture=noiseTexture(),mirrorCamera=camera.clone();
   const rt=new THREE.WebGLRenderTarget(384,240);
   const sun=v(-.79,1,.43).normalize();
   const available=renderer.capabilities.isWebGL2||renderer.extensions.has('WEBGL_depth_texture');
   const uniforms={
     noiseTex:{value:texture},time:{value:0},size:{value:new THREE.Vector2()},
     reflection:{value:rt.texture},haze:{value:.006},mirror:{value:0},
     reflectOn:{value:1},sun:{value:sun},shadowTex:{value:texture},
     sunVP:{value:new THREE.Matrix4()},hasShade:{value:0}
   };
   const material=mat(uniforms,vertex,fragment);
   const sky=new THREE.Mesh(new THREE.SphereGeometry(1540,28,15),mat(uniforms,
     'varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}',skyFrag,
     {side:THREE.BackSide,depthWrite:false}));
   sky.renderOrder=-2;sky.frustumCulled=false;
   const water=new THREE.Mesh(new THREE.PlaneGeometry(2500,2500),mat(uniforms,
     'varying vec3 wp; void main(){vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',riverFrag));
   water.rotation.x=-Math.PI/2;water.renderOrder=1;
   const worlds={};let active,quality=1,frame=0,updated=true;
   function createWorld(id){
     const w={id,scene:new THREE.Scene(),material,animate:[],markers:[]};
     Tour[id](w);
     if(available){
       const extent=id==='overview'?240:99;
       const light=new THREE.OrthographicCamera(-extent,extent,extent,-extent,1,1100);
       light.position.copy(sun).multiplyScalar(480);light.lookAt(0,0,0);
       const target=new THREE.WebGLRenderTarget(1024,1024);
       target.depthTexture=new THREE.DepthTexture(1024,1024);
       const depth=new THREE.MeshDepthMaterial({side:THREE.DoubleSide});
       w.leaves.visible=false;w.cores.visible=true;w.scene.overrideMaterial=depth;
       renderer.setRenderTarget(target);renderer.render(w.scene,light);renderer.setRenderTarget(null);
       w.scene.overrideMaterial=null;w.leaves.visible=true;w.cores.visible=false;depth.dispose();
       w.shadow=target;w.sunVP=new THREE.Matrix4().multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse);
     }
     worlds[id]=w;return w;
   }
   function select(id){
     active=worlds[id]||createWorld(id);
     active.scene.add(sky,water);
     uniforms.haze.value=id==='overview'?.00295:.00487;
     if(active.shadow){
       uniforms.hasShade.value=1;
       uniforms.shadowTex.value=active.shadow.depthTexture;
       uniforms.sunVP.value.copy(active.sunVP);
     }
     updated=true;
     return active;
   }
   function resize(level=quality){
     quality=level;
     const width=canvas.clientWidth,height=canvas.clientHeight;
     const maxPixels=[440000,940000,2010000][level];
     const scale=Math.min([1,1.55,2][level],devicePixelRatio,Math.sqrt(maxPixels/(width*height)));
     camera.aspect=width/height;
     camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(.39)/Math.min(1,camera.aspect/1.055)));
     camera.updateProjectionMatrix();
     renderer.setSize(Math.round(width*scale),Math.round(height*scale),false);
     renderer.getDrawingBufferSize(uniforms.size.value);
     const w=[200,344,544][level],fit=Math.sqrt(camera.aspect);
     rt.setSize(Math.round(w*fit),Math.round(w/fit));
     updated=true;
   }
   const forward=v();
   function draw(time,moving){
     uniforms.time.value=time;
     for(const fn of active.animate)fn(time);
     frame++;
     uniforms.reflectOn.value=quality===0?.7:1;
     if(updated||frame%(moving?(quality===0?2:1):[8,4,2][quality])===0){
       mirrorCamera.copy(camera);
       mirrorCamera.position.y*=-1;
       camera.getWorldDirection(forward);forward.y*=-1;
       mirrorCamera.lookAt(forward.add(mirrorCamera.position));
       water.visible=false;uniforms.mirror.value=1;
       renderer.setRenderTarget(rt);renderer.render(active.scene,mirrorCamera);renderer.setRenderTarget(null);
       uniforms.mirror.value=0;water.visible=true;updated=false;
     }
     renderer.render(active.scene,camera);
   }
   return {renderer,camera,resize,select,draw};
 }
 Tour.engine=engine;
})();
