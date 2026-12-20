window.initHillGround=function(T,load){
  const entry=document.getElementById('ground-entry'),button=entry.querySelector('button'),info=entry.querySelector('small');
  entry.hidden=false;entry.style.padding='10px 18px';
  info.textContent='样片摇杆沿山脚水平面移动 · 真机可扫描水平面';
  let asset;
  button.onclick=async()=>{
    if(!navigator.xr||!isSecureContext){
      info.textContent='地面扫描需要 HTTPS 和支持 WebXR 的手机浏览器。当前可使用样片摇杆。';return;
    }
    button.disabled=true;
    const hud=document.createElement('div');
    hud.className='ground-hud';hud.hidden=true;
    hud.innerHTML='<output>缓慢移动手机，扫描平坦地面</output> <button disabled>放在这里</button> <button>退出</button>';
    document.body.append(hud);
    const [msg,place,exit]=hud.children;
    let session,source,renderer,walker,ring,mesh,ended=false;
    function cleanup(){
      if(ended)return;
      ended=true;source?.cancel();walker?.dispose();
      renderer?.setAnimationLoop(null);renderer?.dispose();
      ring?.geometry.dispose();ring?.material.dispose();
      hud.remove();button.disabled=false;
    }
    try{
      if(live)resetCamera();
      session=await navigator.xr.requestSession('immersive-ar',{
        requiredFeatures:['hit-test','dom-overlay'],domOverlay:{root:hud}
      });
      session.addEventListener('end',cleanup,{once:true});
      exit.onclick=()=>session.end();hud.hidden=false;
      renderer=new T.WebGLRenderer({alpha:true,antialias:true});
      renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');
      await renderer.xr.setSession(session);
      const viewer=await session.requestReferenceSpace('viewer');
      source=await session.requestHitTestSource({space:viewer});
      if(!source)throw Error('hit-test');
      asset??=load().catch(e=>{asset=null;throw e;});
      mesh=await asset;
      if(ended)return;
      if(!mesh.userData.fitPose(window.rockBank['side.jpg']||window.photoPoses['side.jpg']))throw Error('pose');
      mesh.geometry.computeBoundingBox();
      mesh.position.y=-mesh.geometry.boundingBox.min.y;
      mesh.material=mesh.material.clone();
      mesh.material.opacity=1;mesh.material.transparent=false;mesh.material.color.setScalar(1.4);
      const scene=new T.Scene(),cam=new T.PerspectiveCamera(),floor=new T.Group();
      const sun=new T.DirectionalLight(0xfff4e0,2);sun.position.set(2,4,1);
      scene.add(floor,sun,new T.HemisphereLight(0xffffff,0xbac3b2,1.8));
      floor.scale.setScalar(.125);floor.visible=false;
      walker=hillWalker(T,hud);floor.add(walker.group);walker.group.add(mesh);
      ring=new T.Mesh(new T.RingGeometry(.105,.123,48).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xabffde}));
      ring.visible=false;scene.add(ring);
      const right=new T.Vector3(),matrix=new T.Matrix4(),point=new T.Vector3();
      let samples=0;
      place.onclick=()=>{
        if(floor.visible){
          floor.visible=false;walker.reset();walker.enable(false);samples=0;place.disabled=true;
          place.textContent='放在这里';return;
        }
        if(!ring.visible||samples<5)return;
        floor.position.copy(ring.position);floor.visible=true;ring.visible=false;
        walker.enable(true);place.textContent='重新放置';msg.textContent='拖动行走 · 松开待机';
      };
      renderer.setAnimationLoop((t,frame)=>{
        if(!frame||ended)return;
        const space=renderer.xr.getReferenceSpace(),view=frame.getViewerPose(space);
        if(!view){
          walker.pause();samples=0;place.disabled=true;
          msg.textContent='跟踪暂失，已暂停移动';return;
        }
        if(!floor.visible){
          const hit=frame.getHitTestResults(source)[0]?.getPose(space);
          if(hit)matrix.fromArray(hit.transform.matrix);
          const flat=hit&&matrix.elements[5]>.985;
          if(flat){
            point.setFromMatrixPosition(matrix);
            if(!samples||ring.position.distanceTo(point)>.06){ring.position.copy(point);samples=0;}
            ring.position.lerp(point,.28);samples++;
          }else samples=0;
          ring.visible=samples>0;place.disabled=samples<5;
          msg.textContent=samples>=5?'已找到水平面，请确认是地面':'对准地面，缓慢移动手机';
        }else{
          place.disabled=false;walker.enable(true);
          if(msg.textContent!=='拖动行走 · 松开待机')msg.textContent='拖动行走 · 松开待机';
          const m=view.transform.matrix;right.set(m[0],0,m[2]).normalize();
          walker.tick(t,right,mesh,'idle',false,t/1000);
        }
        renderer.render(scene,cam);
      });
    }catch(error){
      console.warn(error);info.textContent='无法启动地面扫描，请检查浏览器 AR 支持和相机权限。';
      if(session&&!ended)await session.end().catch(()=>{});
      cleanup();
    }
  };
};
