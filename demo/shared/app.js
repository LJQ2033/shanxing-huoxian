'use strict';
const $=id=>document.getElementById(id);
const base=$('base'), sceneCtx=base.getContext('2d',{alpha:false}), stage=$('stage');
const dialog=$('dialog'), panel=$('dialog-body');
function openPanel(html){
  dialog.classList.remove('review');
  panel.innerHTML=html;
  if(!dialog.open) dialog.showModal();
}
$('close').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
dialog.addEventListener('close',()=>{
  if(dialog.open||!dialog.classList.contains('review'))return;
  dialog.classList.remove('review');
  panel.replaceChildren();
});
const config={phoneUrl:location.href};
async function refreshPhoneUrl(){
  try{
    const response=await fetch('preview-config.json',{cache:'no-store'});
    if(response.ok){
      const preview=await response.json();
      if(preview.phoneUrl)config.phoneUrl=preview.phoneUrl;
      return Boolean(preview.phoneUrl);
    }
  }catch{ /* A hosted guide can use its own public address. */ }
  return !['localhost','127.0.0.1','[::1]'].includes(location.hostname);
}
refreshPhoneUrl();
function qr(url,size=160){
  const code=qrcode(0,'M');code.addData(url);code.make();
  const cells=code.getModuleCount(),unit=Math.max(1,Math.floor(size/(cells+8))),canvas=document.createElement('canvas');
  canvas.width=canvas.height=unit*(cells+8);
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#193b30';for(let y=0;y<cells;y++)for(let x=0;x<cells;x++)if(code.isDark(y,x))ctx.fillRect((x+4)*unit,(y+4)*unit,unit,unit);
  return canvas;
}
$('phone').onclick=async()=>{
  const available=await refreshPhoneUrl();
  if(!available){
    openPanel('<h2>手机入口暂不可用</h2><p>请检查电脑上的预览服务是否正在运行，再重新打开「手机体验」。</p>');
    return;
  }
  openPanel('<h2>用手机体验</h2><p>电脑打开样片，手机连接同一 Wi-Fi，用系统浏览器扫码进入导览页。</p><img id="qr" alt="手机导览入口二维码"><a id="phone-link"></a><p>首次通过局域网打开相机，可能需要信任本机的临时测试证书。</p><a id="trust" href="/demo-ca.cer">下载本轮测试证书</a> · <a href="'+spotUrl(spot,'screen')+'"  target="_blank" rel="noopener">打开电脑样片</a>');
  const url=phoneEntry();
  $('qr').src=qr(url,170).toDataURL();$('phone-link').textContent=url;$('phone-link').href=url;
};
$('credits').onclick=()=>openPanel(content.credits);
const voice=$('audio'),cues=content.cues;
voice.src=spotRoot+'audio/story.mp3';
$('transcript').onclick=()=>openPanel('<h2>'+spot.title+'</h2><p>'+cues.slice(0,4).map(c=>c[1]).join('')+'</p><p>'+cues.slice(4).map(c=>c[1]).join('')+'</p>');
const wave=$('wave');
for(let i=0;i<44;i++){const b=document.createElement('b');b.style.height=(5+Math.abs(Math.sin(i*.73)*Math.cos(i*.18))*23)+'px';wave.append(b);}
const clock=s=>Math.floor(s/60).toString().padStart(2,'0')+':'+Math.floor(s%60).toString().padStart(2,'0');
function audioUI(){
  const t=voice.currentTime, dur=voice.duration||48.75;
  $('play').innerHTML=icon(voice.paused?'play':'pause');$('play').setAttribute('aria-label',voice.paused?'播放讲解':'暂停讲解');
  $('view-audio').textContent=voice.paused?'听讲解':'暂停讲解';
  $('elapsed').textContent=clock(t);$('duration').textContent=clock(Math.round(dur));$('seek').value=100*t/dur;
  Array.from(wave.children).forEach((el,i)=>el.classList.toggle('on',i/44<t/dur));
  $('subtitles').hidden=voice.paused;$('subtitles').textContent=cues.filter(c=>c[0]<=t).at(-1)[1];
}
['timeupdate','play','pause','ended','loadedmetadata'].forEach(evt=>voice.addEventListener(evt,audioUI));
$('play').onclick=()=>{if(voice.paused)voice.play().catch(()=>message('讲解播放失败，请重新点击播放。'));else voice.pause();};
$('view-audio').onclick=()=>$('play').click();
$('seek').oninput=e=>{if(Number.isFinite(voice.duration))voice.currentTime=voice.duration*e.target.value/100;};
function message(s){
  $('message').hidden=!s;$('message').textContent=s;
  $('view-note').hidden=!s||!stage.classList.contains('zoomed');$('view-note').textContent=s;
}

const previewReferences={primary:primaryReference,second:window.secondReference};
const sideView=window.extraReferences?.find(ref=>ref.image===spotRoot+'references/side.jpg');
if(spot.id==='xiangbishan'&&sideView){
  previewReferences.side=sideView;
  const picker=$('tracking-ref');
  for(const ref of window.extraReferences){
    if(ref===sideView)continue;
    const key=ref.image.split('/').pop().replace('.jpg','');
    previewReferences[key]=ref;picker.add(new Option(ref.name,key));
  }
  for(const [key,name] of [['extra-03','独立实拍 · CN GUI-ELEF'],['extra-04','独立实拍 · Colina']]){
    previewReferences[key]={name,image:spotRoot+'test-photos/'+key+'.jpg',
      transform:window.photoPoses?.[key+'.jpg']?.regionTransform,cameraOnly:true};
    picker.add(new Option(name,key));
  }
  $('shot-info').hidden=false;
  for(const [id,step] of [['shot-prev',-1],['shot-next',1]]){
    $(id).onclick=()=>{
      if(busy||live)return;
      picker.selectedIndex=(picker.selectedIndex+step+picker.length)%picker.length;
      selectReference(picker.value);
    };
  }
  for(const [key,name] of [['tilt','斜视移动测试'],['cover','遮挡恢复测试'],['zoom','推近测试']]){
    previewReferences[key]={...primaryReference,video:spotRoot+'samples/'+content.samples[key].file,replay:true};
    picker.add(new Option(name,key));
  }
  picker.prepend(new Option('侧看水月洞','side'));
  picker.querySelector('[value="primary"]').textContent='标准机位';
}
const defaultPreview='primary';
const requestedView=new URLSearchParams(location.search).get('reference');
let previewKey=Object.hasOwn(previewReferences,requestedView)&&previewReferences[requestedView]?requestedView:defaultPreview;
let activeReference=previewReferences[previewKey];
function phoneEntry(){
  const url=new URL(spotUrl(spot),config.phoneUrl);
  if(previewKey!==defaultPreview&&!activeReference.upload)url.searchParams.set('reference',previewKey);
  else url.searchParams.delete('reference');
  if(mode!=='original')url.searchParams.set('mode',mode);
  if(mode==='spatial')spatialModel?.share?.(url);
  return url.href;
}
let img=new Image();img.src=activeReference.image;
const sample=document.createElement('video'), feed=document.createElement('video');
for(const v of [sample,feed]){v.playsInline=true;v.muted=true;v.setAttribute('playsinline','');}
sample.loop=true;if(content.animatedSample&&activeReference.video)sample.src=activeReference.video;sample.preload='auto';sample.play().catch(()=>{});
let replayTracker=null, replayTime=-Infinity, lastMatched=-Infinity, replayHit=null, replaySource='';
function motionPose(ref,source,now,matrix){
  if(!replayTracker||replaySource!==ref.video){
    replayTracker=new LandscapeTracker(img,rockRegion(identityH));
    replaySource=ref.video;replayTime=-Infinity;replayHit=null;
  }
  if(now-replayTime>=40){
    const w=500,h=281;
    const hit=replayTracker.locate(source,w,h);
    replayTime=now;
    if(hit&&hit.count>=12){
      lastMatched=now;
      replayHit=composeHomographies([1/w,0,0,0,1/h,0,0,0,1],hit.matrix);
    }else if(now-lastMatched>100)replayHit=null;
  }
  return replayHit?composeHomographies(matrix,replayHit):null;
}
let liveReferenceName='',rockOverlay;
const sessionViews=new Map();
function resolveView(name){
  const key=sessionViews.get(name)||name;
  if(key==='江岸机位')return window.secondReference;
  return [...Object.values(previewReferences),...(window.extraReferences||[])].find(v=>v?.name===key&&!v.upload&&!v.replay);
}
function previewMatchedPhoto(frame,matrix,referenceName){
  const ref=resolveView(referenceName)||primaryReference;
  if(!renderer)return false;
  const inv=new THREE.Matrix3().set(...(ref.transform||identityH)).invert().transpose().toArray();
  const picker=$('tracking-ref');
  if(!previewReferences.upload)picker.add(new Option('本次照片','upload'));
  previewReferences.upload={...ref,video:null,upload:true,frame,
    registration:composeHomographies(matrix,inv),label:referenceName};
  picker.value='upload';
  selectReference('upload');
  return true;
}
let renderer,model,anchor,world,cam,tracker,live=false,stream=null,busy=false,lastSeen=0,lastSample=0,pose=null,locked=false,mode='original',start=0,seenOnce=false;
let frameWidth=0,frameHeight=0,spatialModel=null,painting=null;
try{
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setClearColor(0,0);$('three').append(renderer.domElement);
  world=new THREE.Scene();cam=new THREE.PerspectiveCamera(48,1,.01,100);
  model=createMountainModel(THREE);model.group.scale.z=.53;

  anchor=new THREE.Group();anchor.matrixAutoUpdate=false;anchor.add(model.group);world.add(anchor);
  painting=createPainting(THREE);anchor.add(painting.plane);
  if(content.spatial?.bind){
    try{
      const layer=content.spatial.bind(THREE,anchor,model.group);
      spatialModel=layer.model;rockOverlay=layer.overlay;
    }catch(error){console.warn('无法加载空间模型',error);}
  }
}catch(err){message('当前浏览器未能启动三维渲染。请开启浏览器硬件加速，或用手机 Safari / Chrome 体验显形。');}
// Retain the last confirmed calibration through missed edge probes or
// camera frames. The detector still runs and may relocalize at any time.
let hillHold=null;
function setMode(next){
  hillHold=null;
  if(next!=='original'&&!model){message('此设备未启动三维渲染，请在支持 WebGL 的浏览器中重试。');return;}
  mode=next;start=performance.now();
  if(painting)painting.plane.visible=false;
  spatialModel?.showControls?.(mode==='spatial');
  if(mode==='spatial'&&spatialModel)spatialModel.activate();
  const url=new URL(location.href);
  url.searchParams.set('mode',mode);
  history.replaceState(null,'',url);
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  $('stage-mode').textContent={original:'原景',outline:'山形描边',shape:'2D 绘卷',classic:'经典显形',spatial:spatialModel?'3D 显形':'3D 浮雕'}[mode];
  $('view-mode').value=mode;
}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>setMode(b.dataset.mode);
const portrait=matchMedia('(orientation: portrait)');
let finderFullscreen=false;
function displayFinder(open){
  stage.classList.toggle('zoomed',open);
  document.body.classList.toggle('finder-open',open);
  $('expand').setAttribute('aria-pressed',String(open));
  $('expand').querySelector('span').textContent=open?'返回导览':'横屏取景';
  $('view-note').hidden=true;
}
async function enterFinder(){
  displayFinder(true);
  // The CSS landscape view is available immediately, including in iOS Safari.
  if(!matchMedia('(pointer: coarse)').matches || !screen.orientation?.lock || !document.fullscreenEnabled)return;
  try{
    await document.documentElement.requestFullscreen();
    if(!stage.classList.contains('zoomed')){if(document.fullscreenElement)await document.exitFullscreen();return;}
    finderFullscreen=true;
    await screen.orientation.lock('landscape');
  }catch{ /* Keep the landscape layout if system rotation is unavailable. */ }
}
function leaveFinder(){
  displayFinder(false);
  if(finderFullscreen){
    finderFullscreen=false;
    try{screen.orientation?.unlock?.();}catch{}
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  }
}
document.addEventListener('fullscreenchange',()=>{
  if(finderFullscreen&&!document.fullscreenElement)leaveFinder();
});
$('expand').onclick=()=>stage.classList.contains('zoomed')?leaveFinder():enterFinder();
$('compose').onclick=enterFinder;
$('view-camera').onclick=()=>$('camera').click();
$('view-mode').onchange=e=>setMode(e.target.value);
addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open&&stage.classList.contains('zoomed'))leaveFinder();});
let facing='environment';
$('flip-camera').onclick=()=>{
  if(!live||busy)return;
  facing=facing==='environment'?'user':'environment';
  resetCamera();$('camera').click();
};
function resetCamera(){
  hillHold=null;
  stopTracking();
  if(stream)stream.getTracks().forEach(t=>t.stop());
  feed.srcObject=null;stream=null;live=false;pose=null;locked=false;seenOnce=false;lastSeen=lastSample=lastRecovery=0;
  $('camera').querySelector('span').textContent='开启相机';
  $('view-camera').textContent='开启相机';
  $('flip-camera').hidden=$('align-live').hidden=true;$('ref-control').hidden=!window.secondReference;
  $('view-label').lastElementChild.textContent='样片预览';setCaption();
  $('guide-title').textContent='从实景里寻找'+content.subject;$('guide-text').textContent='切换描边和显形，或打开相机对准电脑样片。';
  $('adjust').hidden=true;
  sample.play().catch(()=>{});
}
function adjustModel(){
  if(!model)return;
  const scale=Number($('model-size').value)/100;
  model.group.position.set(Number($('shift-x').value)/100,-Number($('shift-y').value)/100,0);
  model.group.scale.set(scale,scale,.53*scale);
}
['shift-x','shift-y','model-size'].forEach(id=>$(id).oninput=adjustModel);
$('reset-adjust').onclick=()=>{$('shift-x').value=$('shift-y').value=0;$('model-size').value=100;adjustModel();};
$('camera').onclick=async()=>{
  if(busy)return;
  if(live){resetCamera();message('');return;}
  if(!navigator.mediaDevices?.getUserMedia){message('相机需要安全连接。请用手机 HTTPS 入口或电脑 localhost 打开。');return;}
  busy=true;$('camera').disabled=$('view-camera').disabled=$('tracking-ref').disabled=true;message('');
  try{
    await img.decode();
    tracker=await getMatcher();
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:1280},height:{ideal:720}}});
    feed.srcObject=stream;await feed.play();live=true;
    lastSeen=performance.now();
    startTracking(tracker);
    sample.pause();
    stream.getVideoTracks()[0].addEventListener('ended',()=>{if(live){resetCamera();message('相机已断开，可重新开启。');}},{once:true});
    $('camera').querySelector('span').textContent='退出相机';$('view-label').lastElementChild.textContent='寻找山体';$('adjust').hidden=!model;
    $('view-camera').textContent='退出相机';
    $('flip-camera').hidden=$('align-live').hidden=false;$('ref-control').hidden=true;
    setCaption();$('guide-title').textContent='将镜头对准'+spot.name;
    $('guide-text').textContent=content.cameraTip+'相机会自动匹配机位，也可点「比对当前画面」。';
    setMode(mode==='original'?'shape':mode);
  }catch(e){
    resetCamera();message(({NotAllowedError:'未取得相机权限。请在浏览器中允许相机，也可以继续体验样片。',NotFoundError:'没有找到摄像头。可在本机体验样片，或换用手机。',NotReadableError:'相机正被占用。关闭其他相机应用后重试。'})[e.name]||'未能启动实景相机，请检查相机和本机 HTTPS 连接。');
  }finally{busy=false;$('camera').disabled=$('view-camera').disabled=$('tracking-ref').disabled=false;}
};
addEventListener('pagehide',()=>{if(stream)resetCamera();voice.pause();});
function fit(w,h,sw,sh){const scale=Math.max(w/sw,h/sh);return {scale,x:(w-sw*scale)/2,y:(h-sh*scale)/2};}
function updateLock(ok){
  if(ok===locked)return;
  if(!ok&&typeof verifiedAt!=='undefined')verifiedAt=-Infinity;
  locked=ok;$('view-label').lastElementChild.textContent=ok?'已对准山体':'寻找山体';
  $('guide-title').textContent=ok?'已对准'+spot.name:'尚未可靠对齐';
  $('guide-text').textContent=ok?'缓慢侧移手机，观察描边和'+content.subject+'随视角变化。':'将山体移回镜头，稍等片刻即可恢复。';
  if(ok&&!seenOnce){rockOverlay?.resetLock?.();start=performance.now();seenOnce=true;}
}
function setCaption(){
  if(live){$('stage-caption').textContent=spot.name+' · 自动比对机位';return;}
  if(window.shotGeometry){
    $('stage-caption').textContent=$('tracking-ref').selectedOptions[0].textContent+' · 象鼻山';
    return;
  }
  $('stage-caption').textContent=activeReference===primaryReference
    ? (live?'模拟景点 · 桂林'+spot.name:'固定视角 · 桂林'+spot.name)
    : '实拍对照 · 桂林'+spot.name;
}
async function selectReference(key){
  const next=previewReferences[key];
  if(!next||next===activeReference||busy||live)return;
  busy=true;$('tracking-ref').disabled=$('camera').disabled=$('view-camera').disabled=true;
  try{
    const photo=new Image();photo.src=next.upload?next.frame.toDataURL('image/png'):next.image;await photo.decode();
    img=photo;activeReference=next;previewKey=key;$('tracking-ref').value=key;
    start=performance.now();replaySource='';
    hasFrame=false;pose=null;lastSeen=lastSample=0;seenOnce=false;updateLock(false);
    if(content.animatedSample){if(next.video)sample.src=next.video;else sample.removeAttribute('src');sample.load();}
    if(!live)sample.play().catch(()=>{});
    $('reset-adjust').click();setCaption();message('');
    const url=new URL(location.href);
    if(key!==defaultPreview&&!next.upload)url.searchParams.set('reference',key);else url.searchParams.delete('reference');
    history.replaceState(null,'',url);
  }catch{
    $('tracking-ref').value=previewKey;
    message('样片参考图读取失败，请刷新后重试。');
  }finally{busy=false;$('tracking-ref').disabled=$('camera').disabled=$('view-camera').disabled=false;}
}
// Lift a measured planar homography into the camera coordinate system.
// The two plane axes preserve all four projected corners; their normal supplies depth.
function applyPose(m,w,h,aspect){
  const focal=h/(2*Math.tan(THREE.MathUtils.degToRad(cam.fov/2)));
  const ray=(u,v,z)=>new THREE.Vector3((u-w*.5*z)/focal,(h*.5*z-v)/focal,-z);
  const x=ray(m[0],m[3],m[6]),down=ray(m[1],m[4],m[7]),center=ray(m[2],m[5],m[8]).addScaledVector(x,.5).addScaledVector(down,.5);
  const y=down.multiplyScalar(-aspect),unit=2/(x.length()+y.length());
  x.multiplyScalar(unit);y.multiplyScalar(unit);center.multiplyScalar(unit);
  const z=new THREE.Vector3().crossVectors(x,y).normalize();
  anchor.matrix.makeBasis(x,y,z).setPosition(center);anchor.matrixWorldNeedsUpdate=true;
}
const oriented=document.createElement('canvas');
const orientedCtx=oriented.getContext('2d',{alpha:false});
let previousCameraGeometry='',hasFrame=false;
function cameraSource(){
  const w=feed.videoWidth,h=feed.videoHeight;
  // A portrait-locked physical sensor frame needs the opposite rotation to the
  // page. Track and photograph the same oriented pixels as the viewfinder.
  if(!stage.classList.contains('zoomed')||!portrait.matches||!w||h<=w)return feed;
  if(oriented.width!==h||oriented.height!==w){oriented.width=h;oriented.height=w;}
  orientedCtx.setTransform(0,-1,1,0,0,w);
  orientedCtx.drawImage(feed,0,0);
  return oriented;
}
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
function draw(t){
  requestAnimationFrame(draw);
  if(dialog.open&&(dialog.classList.contains('review')||dialog.classList.contains('photo-check')))return;
  const dpr=Math.min(devicePixelRatio||1,1.6);
  const w=Math.max(1,Math.round(stage.clientWidth*dpr)),h=Math.max(1,Math.round(stage.clientHeight*dpr));
  if(w!==frameWidth||h!==frameHeight){
    frameWidth=base.width=w;frameHeight=base.height=h;
    if(renderer){renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}
  }
  const source=live?cameraSource():content.animatedSample&&activeReference.video&&sample.readyState>=2?sample:img;
  const sw=source.videoWidth||source.naturalWidth||source.width,sh=source.videoHeight||source.naturalHeight||source.height;
  if(!sw||!sh)return;
  const region=fit(w,h,sw,sh);
  sceneCtx.drawImage(source,region.x,region.y,sw*region.scale,sh*region.scale);
  let matrix=[sw*region.scale,0,region.x,0,sh*region.scale,region.y,0,0,1];
  if(live){
    const geometry=[sw,sh,source===oriented].join('/');
    if(geometry!==previousCameraGeometry){pose=null;lastSample=lastSeen=0;updateLock(false);previousCameraGeometry=geometry;}
    const r=500/Math.max(sw,sh),aw=Math.round(sw*r),ah=Math.round(sh*r);
    requestTracking(source,aw,ah,t,geometry);
    if(locked&&t-lastSeen>500&&!(typeof hillTrackingValid==='function'&&hillTrackingValid(t))){
      pose=null;updateLock(false);
    }
    if(pose){
      const sx=sw/aw*region.scale,sy=sh/ah*region.scale;
      matrix=[0,1,2].map(i=>pose[i]*sx+region.x*pose[6+i])
        .concat([0,1,2].map(i=>pose[3+i]*sy+region.y*pose[6+i]),pose.slice(6));
    }
    if(!locked)recoverAcrossPhotos(source,t);
  }
  if(!live&&activeReference.upload)matrix=composeHomographies(matrix,activeReference.registration);
  const replay=!live&&activeReference.replay;
  const detected=replay?(source===sample&&img.complete&&img.naturalWidth?motionPose(activeReference,source,t,matrix):null):matrix;
  if(replay&&detected)matrix=detected;
  if(renderer){
    const ref=live?resolveView(liveReferenceName):activeReference;
    const key=ref?.image?.split('/').pop();
    const entry=content.spatial?.lookup?.(key);
    const spatial=mode==='spatial'&&!!spatialModel;
    const art=mode==='shape';
    const seconds=reduceMotion.matches?5:(t-start)/1000;
    anchor.visible=mode!=='original'&&(live?locked:!replay||!!detected);
    painting.plane.visible=false;
    if(window.shotGeometry){
      $('shot-info').hidden=live;
      if($('shot-coords').parentElement.open){
        const shot=window.shotGeometry.shots[key];
        let info=entry?.manual?'对岸全景 · 手动标定':shot?'相机局部坐标 XYZ ('+shot.center.map(n=>n.toFixed(2)).join(', ')+')':'参考机位估算';
        if(replay)info=detected?'视频跟踪中':'等待山体重新出现';
        if(ref?.upload)info='照片匹配 · '+ref.label+' · '+info;
        if($('shot-coords').textContent!==info)$('shot-coords').textContent=info;
      }
    }
    const hill=spatial&&spatialModel.mesh?.name==='hill';
    const input=live?feed:activeReference;
    if(!hill||hillHold?.input!==input||hillHold?.mesh!==spatialModel?.mesh||
       hillHold?.start!==start||hillHold?.w!==w||hillHold?.h!==h)hillHold=null;
    const canTrack=anchor.visible;
    if(canTrack||hillHold){
      const canonical=!live&&ref?.transform?composeHomographies(matrix,ref.transform):matrix;
      // Edge measurements always use the unpainted frame. The 2D plate and
      // the 3D model own separate transforms, never two simultaneous meshes.
      let trace=canTrack && rockOverlay && entry && (mode==='outline'||spatial||(art&&seconds<3.65))
        ?rockOverlay.update(sceneCtx,ref,matrix,live,t,seconds,mode==='outline'?'outline':'shape',spatial?spatialModel.mesh:null):null;
      if(spatial&&trace?.reliable){
        trace.place(anchor,cam);
        if(hill&&trace.reveal>.98){
          if(!hillHold)hillHold={input,mesh:spatialModel.mesh,start,w,h,matrix:new THREE.Matrix4()};
          hillHold.matrix.copy(anchor.matrix);
          hillHold.good=t;hillHold.release=t;
        }
      }else if(hillHold){
        if(spatialModel.steering)hillHold.release=t;
        // Let the user finish a drag even if recognition drops altogether.
        if((!live&&!replay)||t-hillHold.good<1500||t-hillHold.release<550){
          anchor.matrix.copy(hillHold.matrix);
          anchor.visible=anchor.matrixWorldNeedsUpdate=true;
          trace={reliable:true,reveal:1,held:true};
        }else{
          hillHold=null;
          if(live)rockOverlay?.resetLock?.();
        }
      }
      spatialModel?.update(mode,trace,seconds,t,sceneCtx,cam);
      let legacy='original';
      if(spatial){
        if(!trace?.reliable)anchor.visible=false;
        const caption=!spatialModel.mesh?'模型载入中…':!trace?.reliable?'请对准山体和洞口':
          trace.held&&(live||replay)&&t-hillHold.good>320?'暂用上次定位 · 请对准山体':'3D 显形';
        if($('stage-mode').textContent!==caption)$('stage-mode').textContent=caption;
      }else{
        applyPose(art&&painting.pose?painting.pose(ref,matrix,canonical,live):canonical,w,h,16/9);
        if(art){
          painting.plane.position.copy(model.group.position);
          painting.plane.scale.copy(model.group.scale);
          painting.update(seconds);
          if(!trace?.reliable&&(!rockOverlay||seconds<2.2))legacy='outline';
        }else if(mode==='outline'){
          if(!trace?.reliable)legacy='outline';
        }else legacy='shape';
      }
      model.update(Math.min(1,seconds/2.6),legacy);
    }
    if(!anchor.visible||!spatial)spatialModel?.controls(false);
    renderer.render(world,cam);
  }
  hasFrame=true;
}
requestAnimationFrame(draw);
if(window.secondReference){
  $('ref-control').hidden=false;
  $('tracking-ref').onchange=e=>selectReference(e.target.value);
  $('tracking-ref').value=previewKey;
  setCaption();
}

const initialMode=new URLSearchParams(location.search).get('mode');
if(!content.spatial){
  $('classic').hidden=true;
  $('view-mode').querySelector('[value=classic]').remove();
  document.querySelector('[data-mode=spatial]').lastChild.textContent='3D 浮雕';
  $('view-mode').querySelector('[value=spatial]').textContent='3D 浮雕';
}
if(content.spatial&&!spatialModel){
  document.querySelector('[data-mode=spatial]').disabled=true;
  $('view-mode').querySelector('[value=spatial]').disabled=true;
  message('空间模型未能载入，可继续使用绘卷和经典显形。');
}
const initialOption=Array.from($('view-mode').options).find(o=>o.value===initialMode&&!o.disabled);
if(initialOption)setMode(initialOption.value);
else if(!initialMode&&spatialModel?.requested)setMode('spatial');
