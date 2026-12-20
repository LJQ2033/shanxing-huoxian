window.createElephantTrial = function (THREE, anchor, original) {
  const yaw = document.getElementById('elephant-yaw');
  const size = document.getElementById('elephant-size');
  const horizontal = document.getElementById('elephant-x');
  const vertical = document.getElementById('elephant-y');
  const sliders = [yaw, size, horizontal, vertical];
  const reset = document.getElementById('elephant-reset');
  const degrees = document.getElementById('elephant-degrees');
  const status = document.getElementById('elephant-load');
  const placement = new THREE.Group();
  anchor.add(placement);
  // Keep the lake anchor for spray and projection without installing movement inputs.
  const walkingEnabled=false;
  const walker=walkingEnabled?hillWalker(THREE,document.getElementById('stage')):{
    group:new THREE.Group(),steering:false,enable(){},reset(){},
    tick(time,right,mesh,action,debug,seconds){
      mesh.userData.rig.animate(seconds,action==='still'?'still':'idle',debug);
    }
  };
  const water=new THREE.Group();
  water.matrixAutoUpdate=false;
  placement.add(water);water.add(walker.group);
  const lake=window.lakeSurface(THREE);
  const lakeToggle=document.getElementById('lake-grid');
  const grid=new THREE.GridHelper(14,28,0xdfffea,0x9be9de);
  grid.material.transparent=true;grid.material.opacity=.42;
  grid.material.depthWrite=false;grid.visible=false;
  water.add(grid);
  const river=riverEffects(THREE,water);
  const right=new THREE.Vector3();
  if(walkingEnabled)initHillGround(THREE,()=>loadHill(spotRoot+'animation/'));
  placement.visible = false;
  placement.add(new THREE.HemisphereLight(0xfff4db, 0xaaa9a2, 1.6));
  const sun = new THREE.DirectionalLight(0xffefde, 2);
  sun.position.set(-3, 6, 4);
  placement.add(sun);
  const picker = document.getElementById('elephant-style');
  const motion=document.getElementById('hill-action'),bonesToggle=document.getElementById('hill-bones');
  const query=new URL(location.href).searchParams;
  if(!walkingEnabled)motion.querySelector('option[value="walk"]')?.remove();
  const requestedMotion=query.get('motion');
  motion.value=requestedMotion==='still'||(walkingEnabled&&requestedMotion==='walk')?requestedMotion:'idle';
  bonesToggle.checked=query.get('bones')==='1';
  const choices = new Map();
  let elephant, pending, calibrated=false;
  const requested = new URL(location.href).searchParams.get('elephant');
  picker.value = ['cartoon','real'].includes(requested) ? requested : 'hill';

  // Model-space layered value noise. Keep sampling independent of camera motion.
  function riverMist(geometry,material){
    geometry.computeBoundingBox();
    const box=geometry.boundingBox;
    const progress={value:0};
    material.userData.mist=progress;
    material.onBeforeCompile=shader=>{
      shader.uniforms.uRise=progress;
      shader.uniforms.uBase={value:box.min};
      shader.uniforms.uHeight={value:Math.max(.001,box.max.y-box.min.y)};
      shader.vertexShader='varying vec3 vHill; uniform vec3 uBase; uniform float uHeight;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nvHill=(position-uBase)/uHeight;');
      shader.fragmentShader=`
        varying vec3 vHill;
        uniform float uRise;
        float wetHash(vec2 cell){
          vec3 q=fract(cell.xyx*vec3(.1031,.11369,.13787));
          q+=dot(q,q.yzx+19.19);
          return fract((q.x+q.y)*q.z);
        }
        float wetNoise(vec2 p){
          vec2 c=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(wetHash(c),wetHash(c+vec2(1,0)),f.x),
                     mix(wetHash(c+vec2(0,1)),wetHash(c+1.),f.x),f.y);
        }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(uRise<1.){
          vec2 q=vec2(vHill.z+.47*vHill.x,vHill.y)*vec2(3.,7.);
          q.x-=uRise*.7;
          mat2 turn=mat2(1.6,1.2,-1.2,1.6);
          float fog=.55*wetNoise(q)+.30*wetNoise(turn*q)+.15*wetNoise(turn*turn*q);
          float depth=mix(-.42,1.46,uRise)-vHill.y+.36*(fog-.5);
          float veil=smoothstep(-.2,.24,depth);
          outgoingLight=mix(outgoingLight,vec3(.48,.56,.53),.52*(1.-veil));
          diffuseColor.a*=veil;
        }
        #include <opaque_fragment>
      `);
    };
    return new THREE.Mesh(geometry,material);
  }
  // Offline 3D displacements. Apply once per locked camera, never from a live edge.
  async function loadHill(folder,withLake=false) {
    const [base,buffer]=await Promise.all([
      choices.get('hunyuan')||load('hunyuan'),
      new THREE.FileLoader().setResponseType('arraybuffer').loadAsync(folder+'hill-morphs.bin?v=2')
    ]);
    choices.set('hunyuan',base);
    const mesh=new THREE.SkinnedMesh(base.geometry.clone(),base.material);
    const rig=window.rigHillElephant(THREE,mesh);
    mesh.userData.rig=rig;
    const position=mesh.geometry.attributes.position,original=base.geometry.attributes.position.array;
    const stride=32+original.length*2,decoder=new TextDecoder(),morphs=new Map(),names=new Map();
    if(!buffer.byteLength||buffer.byteLength%stride)throw Error('Invalid hill mesh');
    for(let i=0;i<buffer.byteLength;i+=stride){
      const name=decoder.decode(new Uint8Array(buffer,i,32)).split('\0')[0];
      const pose=window.rockBank[name]||window.photoPoses[name];
      names.set(pose,name);
      if(pose)morphs.set(pose,new Int16Array(buffer,i+32,original.length));
    }
    let last;
    mesh.userData.fitPose=pose=>{
      if(last===pose)return mesh.visible;
      const offsets=morphs.get(pose);
      mesh.visible=!!offsets;
      if(!offsets){last=null;return false;}
      for(let i=0;i<original.length;i++)position.array[i]=original[i]+offsets[i]/4096;
      if(withLake){
        mesh.userData.lake=lake.calibrate(names.get(pose),pose,position,original);
        walker.reset();
      }
      rig.balanceEyes();
      position.needsUpdate=true;
      mesh.geometry.computeBoundingSphere();
      mesh.geometry.computeVertexNormals();
      rig.rebind();last=pose;return true;
    };
    return mesh;
  }

  async function load(style) {
    if(style==="hill")return loadHill(spotRoot+"animation/",true);
    const folder = spotRoot + 'animation/';
    const surface = {transparent:true, blending:THREE.NoBlending, premultipliedAlpha:true, depthWrite:true};
    if (style === 'hunyuan') {
      // User FBX, 20261214001642_dd7ef364. UV convention matches TextureLoader.
      const loader=new THREE.TextureLoader();
      const [geometry,map,normalMap,roughnessMap,metalnessMap]=await Promise.all([
        new THREE.BufferGeometryLoader().loadAsync(folder+'hunyuan.geometry.json'),
        ...['color','normal','roughness','metallic'].map(k=>loader.loadAsync(folder+'hunyuan-'+k+'.jpg'))
      ]);
      map.colorSpace=THREE.SRGBColorSpace;
      return riverMist(geometry,new THREE.MeshStandardMaterial({
        ...surface,map,normalMap,normalScale:new THREE.Vector2(.55,.55),
        roughnessMap,roughness:1,metalnessMap,metalness:1,opacity:0
      }));
    }
    if (style === 'cartoon') {
      // Poly by Google, Elephant (CC BY 3.0). See cartoon-credits.txt.
      const geometry = await new THREE.BufferGeometryLoader().loadAsync(folder+'cartoon.geometry.json?v=1');
      // The palette is already in display space. Use a soft light fixed to the viewer.
      const material = new THREE.ShaderMaterial({
        ...surface, vertexColors:true, uniforms:{fade:{value:0}},
        vertexShader:`
          varying vec3 tint, nView;
          void main(){
            tint=color;
            nView=normalMatrix*normal;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`,
        fragmentShader:`
          uniform float fade;
          varying vec3 tint, nView;
          void main(){
            vec3 n=normalize(nView);
            float light=dot(n,normalize(vec3(-3.,5.,3.)));
            float rim=pow(1.-clamp(n.z,0.,1.),3.);
            vec3 rgb=tint*(.84+.26*light)+.13*rim*vec3(1.,.92,.68);
            gl_FragColor=vec4(min(rgb,vec3(1.))*fade,fade);
          }`
      });
      return new THREE.Mesh(geometry,material);
    }
    // Grab3D Elephant (CC0)
    const [geometry, texture] = await Promise.all([
      new THREE.BufferGeometryLoader().loadAsync(folder + 'elephant.geometry.json?v=4'),
      new THREE.TextureLoader().loadAsync(folder + 'elephant-color.jpg')
    ]);
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      ...surface, map: texture, roughness: 1, opacity: 0.82
    }));
  }
  function applyPlacement() {
    degrees.textContent = (calibrated ? Number(yaw.value)-Number(yaw.defaultValue) : yaw.value) + '°';
    for (const input of [size, horizontal, vertical]) {
      const value=calibrated&&input===size?Math.round(100*Number(input.value)/Number(input.defaultValue)):input.value;
      document.getElementById(input.id + '-value').textContent = value + (input === size ? '%' : '');
    }
    if (!elephant) return;
    if(calibrated){
      elephant.scale.setScalar(Number(size.value)/Number(size.defaultValue));
      elephant.rotation.y=THREE.MathUtils.degToRad(Number(yaw.value)-Number(yaw.defaultValue));
      elephant.position.set(0,-Number(vertical.value)/108,-Number(horizontal.value)/108);
      return;
    }
    elephant.scale.setScalar(108 / 1280 * Number(size.value) / 100);
    elephant.position.set((405 - 640 + Number(horizontal.value)) / 1280,
      (360 - 566 - Number(vertical.value)) / 1280, 0);
    elephant.rotation.y = THREE.MathUtils.degToRad(Number(yaw.value) - 90);
  }
  async function activate() {
    if (pending) return;
    status.textContent = '';
    const style=picker.value;
    if (elephant?.name === style) return;
    for (const control of [...sliders, reset]) control.disabled = false;
    status.textContent = '正在载入模型…';
    picker.disabled = true;
    try {
      pending = choices.get(style) || load(style);
      const next = await pending;
      choices.set(style,next);
      if (elephant) walker.group.remove(elephant);
      elephant=next;
      elephant.name=style;
      motion.disabled=bonesToggle.disabled=style!=='hill';
      walker.reset();walker.group.add(elephant);
      applyPlacement();
      if(mode==='spatial')start=performance.now();
      const url=new URL(location.href);
      if(style!=='hill') url.searchParams.set('elephant',style);
      else url.searchParams.delete('elephant');
      history.replaceState(null,'',url);
      status.textContent = '';
    } catch {
      if(elephant) picker.value=elephant.name;
      else {
        if(mode==='spatial')setMode('shape');
        for(const control of [...sliders,reset]) control.disabled=true;
      }
      status.textContent = '模型加载失败，请重试。';
      if(mode==='shape'||mode==='spatial')message(status.textContent);
    } finally {
      pending=null;
      picker.disabled=false;
    }
  }
  picker.onchange=activate;
  for (const input of sliders) input.oninput = applyPlacement;
  reset.onclick = () => {
    walker.reset();
    for (const input of sliders) input.value = input.defaultValue;
    applyPlacement();
  };
  return {
    requested:!!requested,
    get mesh(){return elephant;},
    get steering(){return walker.steering;},
    get credit(){return elephant?.name==='cartoon'?'Elephant · Poly by Google · CC BY 3.0 · 改编':'';},
    showControls(visible){
      const panel=document.getElementById('elephant-controls');
      panel.hidden=!visible;
      if(!visible)panel.open=false;
    },
    share(url){url.searchParams.set('elephant',picker.value);},
    controls(on){if(!on){walker.enable(false);river.hide();}},
    activate, update(mode,rock,seconds,time,ctx,camera) {
    const ready=mode==='spatial'&&elephant?.name==='hill'&&rock?.reliable&&rock.reveal>.98;
    const spraying=river.step(ready,time,rock?.held,elephant,camera);
    walker.enable(!!ready&&!spraying);
    if(calibrated!==Boolean(rock)){
      calibrated=Boolean(rock);
      applyPlacement();
    }
    if(elephant?.userData.lake)water.matrix.copy(elephant.userData.lake);
    else water.matrix.identity();
    water.matrixWorldNeedsUpdate=true;
    grid.visible=!!elephant?.userData.lake&&lakeToggle.checked;
    if(grid.visible)grid.position.y=elephant.position.y;
    if(elephant?.name === "cartoon"){
      elephant.material.uniforms.fade.value=.88*(rock?.reliable ? rock.reveal : 1);
    }else if(elephant?.name === 'hill'){
      const action=motion;
      const show=bonesToggle.checked;
      if(mode==='spatial'&&rock?.reliable){
        const m=anchor.matrix.elements;
        const w=water.matrix.elements;
        right.set(m[0]+m[4]*w[1],0,m[8]+m[4]*w[9]).normalize();
        if(spraying)elephant.userData.rig.animate(river.elapsed,'spray',show);
        else walker.tick(time,right,elephant,reduceMotion.matches?'still':action.value,show,seconds);
      }
      elephant.material.userData.mist.value=rock?.reveal ?? 0;
      elephant.material.opacity=show ? .55:.81;
      elephant.material.color.setScalar(rock ? 1.65 : 1);
    }else if(elephant){
      elephant.material.opacity=rock?.reliable ? .80*rock.reveal : .82;
      elephant.material.color.setScalar(rock ? 2.35 : 1);
      elephant.material.emissive.setHex(rock ? 0x252322 : 0);
    }
    placement.visible = Boolean(elephant && mode === 'spatial' && rock?.reliable);
    placement.position.copy(original.position);
    placement.scale.setScalar(original.scale.x);
    if(ready)river.render(elephant,ctx,camera);
    return placement.visible;
  }};
};
