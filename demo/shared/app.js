'use strict';
const $=id=>document.getElementById(id);
const base=$('base'), sceneCtx=base.getContext('2d',{alpha:false}), stage=$('stage');
const dialog=$('dialog'), panel=$('dialog-body');
let modalObjectUrl=null;
function openPanel(html){
  if(modalObjectUrl){URL.revokeObjectURL(modalObjectUrl);modalObjectUrl=null;}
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
  if(modalObjectUrl){URL.revokeObjectURL(modalObjectUrl);modalObjectUrl=null;}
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
  picker.prepend(new Option('标准机位 · 洞口通透','side'));
  picker.querySelector('[value="primary"]').textContent='原固定机位';
}
const defaultPreview=previewReferences.side?'side':'primary';
const requestedView=new URLSearchParams(location.search).get('reference');
let previewKey=Object.hasOwn(previewReferences,requestedView)&&previewReferences[requestedView]?requestedView:defaultPreview;
let activeReference=previewReferences[previewKey];
function phoneEntry(){
  const url=new URL(spotUrl(spot),config.phoneUrl);
  if(previewKey!==defaultPreview&&!activeReference.upload)url.searchParams.set('reference',previewKey);
  else url.searchParams.delete('reference');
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
  return Object.values(previewReferences).find(v=>v?.name===key&&!v.upload&&!v.replay);
}
function previewMatchedPhoto(frame,matrix,referenceName){
  const ref=resolveView(referenceName);
  if(!ref||!window.photoPoses?.[ref.image.split('/').pop()])return false;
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
let frameWidth=0,frameHeight=0,elephantTrial=null;
try{
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setClearColor(0,0);$('three').append(renderer.domElement);
  world=new THREE.Scene();cam=new THREE.PerspectiveCamera(48,1,.01,100);
  rockOverlay=window.createRockOverlay?.(THREE);
  model=createMountainModel(THREE);model.group.scale.z=.53;

  anchor=new THREE.Group();anchor.matrixAutoUpdate=false;anchor.add(model.group);world.add(anchor);
  if(window.createElephantTrial)elephantTrial=createElephantTrial(THREE,anchor,model.group);
}catch(err){message('当前浏览器未能启动三维渲染。请开启浏览器硬件加速，或用手机 Safari / Chrome 体验显形。');}
function setMode(next){
  if(next!=='original'&&!model){message('此设备未启动三维渲染，请在支持 WebGL 的浏览器中重试。');return;}
  mode=next;start=performance.now();
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  $('stage-mode').textContent={original:'原景',outline:'三维描边',shape:'三维显形'}[mode];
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
function resetCamera(){
  stopTracking();
  if(stream)stream.getTracks().forEach(t=>t.stop());
  feed.srcObject=null;stream=null;live=false;pose=null;locked=false;seenOnce=false;lastSeen=lastSample=lastRecovery=0;
  $('camera').querySelector('span').textContent='开启相机';
  $('view-camera').textContent='开启相机';
  $('align-live').hidden=true;$('ref-control').hidden=!window.secondReference;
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
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
    feed.srcObject=stream;await feed.play();live=true;
    lastSeen=performance.now();
    startTracking(tracker);
    sample.pause();
    stream.getVideoTracks()[0].addEventListener('ended',()=>{if(live){resetCamera();message('相机已断开，可重新开启。');}},{once:true});
    $('camera').querySelector('span').textContent='退出相机';$('view-label').lastElementChild.textContent='寻找山体';$('adjust').hidden=!model;
    $('view-camera').textContent='退出相机';
    $('align-live').hidden=false;$('ref-control').hidden=true;
    setCaption();$('guide-title').textContent='将镜头对准'+spot.name;
    $('guide-text').textContent=content.cameraTip+'相机会自动匹配机位，也可点「比对当前画面」。';
    setMode('shape');
  }catch(e){
    resetCamera();message(({NotAllowedError:'未取得相机权限。请在浏览器中允许相机，也可以继续体验样片。',NotFoundError:'没有找到摄像头。可在本机体验样片，或换用手机。',NotReadableError:'相机正被占用。关闭其他相机应用后重试。'})[e.name]||'未能启动实景相机，请检查相机和本机 HTTPS 连接。');
  }finally{busy=false;$('camera').disabled=$('view-camera').disabled=$('tracking-ref').disabled=false;}
};
addEventListener('pagehide',()=>{if(stream)resetCamera();voice.pause();});
function fit(w,h,sw,sh){const scale=Math.max(w/sw,h/sh);return {scale,x:(w-sw*scale)/2,y:(h-sh*scale)/2};}
function updateLock(ok){
  if(ok===locked)return;
  locked=ok;$('view-label').lastElementChild.textContent=ok?'已对准山体':'寻找山体';
  $('guide-title').textContent=ok?'已对准'+spot.name:'尚未可靠对齐';
  $('guide-text').textContent=ok?'缓慢侧移手机，观察描边和'+content.subject+'随视角变化。':'将山体移回镜头，稍等片刻即可恢复。';
  if(ok&&!seenOnce){start=performance.now();seenOnce=true;}
}
function setCaption(){
  if(live){$('stage-caption').textContent=spot.name+' · 自动比对机位';return;}
  if(window.shotGeometry){
    $('stage-caption').textContent=$('tracking-ref').selectedOptions[0].textContent+' · 象鼻山';
    return;
  }
  if(previewKey==='side'){$('stage-caption').textContent='标准机位 · 侧看水月洞';return;}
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
    img=photo;activeReference=next;previewKey=key;
    if(rockOverlay){start=performance.now();replaySource='';}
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
    if(locked&&t-lastSeen>500){pose=null;updateLock(false);}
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
    const photoKey=activeReference.image.split('/').pop();
    const shot=window.shotGeometry?.shots[photoKey];
    const registered=window.photoPoses?.[photoKey];
    const shotPreview=!live&&!!window.shotGeometry;
    anchor.visible=live?locked:replay?!!detected:!shotPreview||!!shot||!!registered;
    if(window.shotGeometry){
      $('shot-info').hidden=live;
      const format=v=>v.map(n=>(Math.abs(n)<.005?0:n).toFixed(2)).join(', ');
      let info=shot?'相机 XYZ ('+format(shot.center)+')':'此样片未恢复相机位置，无法投放大象';
      const contour=window.rockBank?.[photoKey];
      const entry=contour || registered;
      if(replay)info=detected?'视频跟踪中 · '+$('tracking-ref').selectedOptions[0].textContent:'等待山体重新出现';
      else if(entry&&(mode==='outline'||(mode==='shape'&&$('elephant-enabled').checked))){
        const eye=new THREE.Vector3().applyMatrix4(new THREE.Matrix4().set(...entry.matrix).invert());
        info=(contour?'多视角描边':'参考轮廓')+' · 相机 XYZ ('+format(eye.toArray())+') · 大象基准 (0, 0, 0) · 模型局部坐标';
      }
      if(registered?.manual)info='对岸全景 · 手动标定，未恢复真实机位';
      if(activeReference.upload)info='照片匹配 · '+activeReference.label+' · 参考机位估算'+(registered?.manual?'（手动标定）':'');
      if($('shot-coords').textContent!==info)$('shot-coords').textContent=info;
    }
    stage.classList.toggle('rock-active',!!rockOverlay&&mode!=='original');
    if(anchor.visible){
      const ref=live?resolveView(liveReferenceName):activeReference;
      const showingElephant=mode==='shape'&&$('elephant-enabled')?.checked;
      // A projected 2D outline can use the full homography. A 3D animal cannot.
      if(!(rockOverlay&&showingElephant)){
        const calibrated=!live&&activeReference.transform?composeHomographies(matrix,activeReference.transform):matrix;
        applyPose(calibrated,w,h,16/9);
      }
      const rock=rockOverlay && (mode==='outline'||$('elephant-enabled').checked)
        ?rockOverlay.update(sceneCtx,ref,matrix,live,t,(t-start)/1000,mode,elephantTrial?.mesh):null;
      const showingTrial=elephantTrial?.update(mode,rock);
      if(rock){
        if(!rock.reliable){anchor.visible=false;if(replay)$('shot-coords').textContent='洞口暂不可见';}
        if(showingTrial&&rock.reliable)rock.place(anchor,cam);
      }
      model.update(Math.min(1,(t-start)/2600),showingTrial||rock?'original':mode);

    }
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
$('capture').onclick=()=>{
  if(!hasFrame||busy){message('画面正在加载，请稍后再拍。');return;}
  $('capture').disabled=true;message('');
  const shotLabel=live?'相机取景':'样片预览';
  const card=document.createElement('canvas');card.width=1200;
  const photoWidth=1112,photoHeight=Math.round(photoWidth*base.height/base.width);
  card.height=photoHeight+260;const ctx=card.getContext('2d');
  ctx.fillStyle='#f8f5e8';ctx.fillRect(0,0,card.width,card.height);
  ctx.drawImage(base,44,42,photoWidth,photoHeight);
  if(renderer)ctx.drawImage(renderer.domElement,44,42,photoWidth,photoHeight);
  const y=photoHeight+42;ctx.textBaseline='top';ctx.fillStyle='#274d3d';ctx.font='24px serif';
  ctx.fillText('广 西  ·  桂 林',52,y+23);ctx.font='bold 52px serif';ctx.fillText(spot.title,48,y+62);
  ctx.font='22px sans-serif';ctx.fillText(spot.name+'  /  山形活现',54,y+131);
  ctx.font='16px sans-serif';ctx.fillStyle='#536150';ctx.fillText((live?'相机取景 · 内置样片摄影 ':'样片摄影 ')+content.credit+' · 改编',54,y+169);
  const entry=qr(phoneEntry(),135);ctx.drawImage(entry,1030,y+25,125,125);ctx.font='17px sans-serif';ctx.fillText('扫码体验导览',1041,y+155);
  card.toBlob(blob=>{
    $('capture').disabled=false;
    if(!blob){message('明信片生成失败，请重试。');return;}
    openPanel('<h2>明信片预览</h2><img id="result" alt="刚刚拍下的'+spot.title+'明信片"><div class="review-actions"><a id="save" class="primary" download="山形活现-'+spot.title+'.png">保存明信片</a><button id="retake" class="secondary">重拍</button></div><small>'+shotLabel+' · 可长按图片保存。卡片二维码用于本轮局域网体验。</small>');
    dialog.classList.add('review');
    $('retake').onclick=()=>{dialog.close();$('capture').focus({preventScroll:true});};
    modalObjectUrl=URL.createObjectURL(blob);$('result').src=modalObjectUrl;$('save').href=modalObjectUrl;
  },'image/png');
};
