window.createElephantTrial = function (THREE, anchor, original) {
  const panel = document.getElementById('elephant-controls');
  const enabled = document.getElementById('elephant-enabled');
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
  placement.visible = false;
  placement.add(new THREE.HemisphereLight(0xfff4db, 0xaaa9a2, 1.6));
  const sun = new THREE.DirectionalLight(0xffefde, 2);
  sun.position.set(-3, 6, 4);
  placement.add(sun);
  const picker = document.getElementById('elephant-style');
  const choices = new Map();
  let elephant, pending, calibrated=false;
  picker.hidden = false;
  document.querySelector('.view-tools .mode-title').hidden = true;
  const requested = new URL(location.href).searchParams.get('elephant');
  picker.value = ['cartoon','real'].includes(requested) ? requested : 'hunyuan';

  async function load(style) {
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
      return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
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
    for (const control of [...sliders, reset]) control.disabled = !enabled.checked;
    status.textContent = '';
    if (!enabled.checked) return;
    if (mode !== 'shape') setMode('shape');
    const style=picker.value;
    if (elephant?.name === style) return;
    status.textContent = '正在载入模型…';
    picker.disabled = true;
    try {
      pending = choices.get(style) || load(style);
      const next = await pending;
      choices.set(style,next);
      if (elephant) placement.remove(elephant);
      elephant=next;
      elephant.name=style;
      placement.add(elephant);
      applyPlacement();
      const url=new URL(location.href);
      if(style!=='hunyuan') url.searchParams.set('elephant',style);
      else url.searchParams.delete('elephant');
      history.replaceState(null,'',url);
      status.textContent = '';
    } catch {
      if(elephant) picker.value=elephant.name;
      else {
        enabled.checked=false;
        for(const control of [...sliders,reset]) control.disabled=true;
      }
      status.textContent = '模型加载失败，请重试。';
      message(status.textContent);
    } finally {
      pending=null;
      picker.disabled=false;
    }
  }
  picker.onchange=()=>{enabled.checked=true;activate();};
  for (const input of sliders) input.oninput = applyPlacement;
  reset.onclick = () => {
    for (const input of sliders) input.value = input.defaultValue;
    applyPlacement();
  };
  enabled.onchange = activate;
  panel.hidden = false;
  panel.open = false;
  enabled.checked = true;
  queueMicrotask(activate);
  return { get mesh(){return elephant;}, update(mode,rock) {
    if(calibrated!==Boolean(rock)){
      calibrated=Boolean(rock);
      applyPlacement();
    }
    if(elephant?.name === "cartoon"){
      elephant.material.uniforms.fade.value=.88*(rock?.reliable ? rock.reveal : 1);
    }else if(elephant?.name === 'hunyuan'){
      elephant.material.opacity=.94*(rock?.reliable ? rock.reveal : 1);
      elephant.material.color.setScalar(rock ? 1.65 : 1);
    }else if(elephant){
      elephant.material.opacity=rock?.reliable ? .80*rock.reveal : .82;
      elephant.material.color.setScalar(rock ? 2.35 : 1);
      elephant.material.emissive.setHex(rock ? 0x252322 : 0);
    }
    if (mode === 'shape' && enabled.checked && !elephant && !pending) activate();
    placement.visible = Boolean(elephant && enabled.checked && mode === 'shape');
    placement.position.copy(original.position);
    placement.scale.setScalar(original.scale.x);
    return placement.visible;
  }};
};
