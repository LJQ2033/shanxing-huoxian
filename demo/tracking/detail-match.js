let detailWorker,requestId=0,lastRecovery=0,recovering=false;
const pendingMatches=new Map();
function stopWorker(){
  if(detailWorker)detailWorker.terminate();detailWorker=null;
  for(const pending of pendingMatches.values()){clearTimeout(pending.timeout);pending.reject(Error('Feature worker stopped'));}
  pendingMatches.clear();
}
addEventListener('pagehide',stopWorker);
async function detailMatch(frame, stillRelevant=()=>true){
  const result=await matchRegion(snapshot(frame,900));
  if(result||!stillRelevant())return result;
  // Enlarge the centre of wide scenic views, then undo the crop on the pose.
  const zoom=1.45;
  const crop=document.createElement('canvas');
  const scale=900/Math.max(frame.width,frame.height);
  crop.width=Math.max(1,Math.round(frame.width*scale));
  crop.height=Math.max(1,Math.round(frame.height*scale));
  crop.getContext('2d').drawImage(frame,crop.width*(1-zoom)/2,crop.height*(1-zoom)/2,
    crop.width*zoom,crop.height*zoom);
  const hit=await matchRegion(crop);
  if(!hit)return null;
  const offset=(1-1/zoom)/2;
  hit.matrix=composeHomographies([1/zoom,0,offset,0,1/zoom,offset,0,0,1],hit.matrix);
  return hit;
}
function matchRegion(small){
  if(!detailWorker){
    detailWorker=new Worker('tracking/photo-worker.js');
    detailWorker.onmessage=({data})=>{
      const req=pendingMatches.get(data.id);if(!req)return;
      clearTimeout(req.timeout);pendingMatches.delete(data.id);
      if(data.error)req.reject(Error(data.error));else req.resolve(data.hit);
    };
    detailWorker.onerror=stopWorker;
  }
  const w=small.width,h=small.height;
  const rgba=small.getContext('2d').getImageData(0,0,w,h).data;
  const gray=new Uint8Array(w*h);
  for(let j=0;j<gray.length;j++){
    const i=j*4;gray[j]=(77*rgba[i]+150*rgba[i+1]+29*rgba[i+2]+128)>>8;
  }
  return new Promise((resolve,reject)=>{
    const id=++requestId,timeout=setTimeout(stopWorker,45000);
    pendingMatches.set(id,{resolve,reject,timeout});
    const bankUrl=new URL(spotRoot+'recognition/kaze-bank.bin',location.href).href;
    const marks=content.landmarks.map(mark=>mark.xy);
    detailWorker.postMessage({id,w,h,gray:gray.buffer,bankUrl,marks},[gray.buffer]);
  });
}
async function recoverAcrossPhotos(source,time){
  if(recovering||locked||!live||busy||dialog.open||time-lastSeen<650||(lastRecovery&&time-lastRecovery<4200))return;
  recovering=true;lastRecovery=time;
  const ownStream=stream,geometry=previousCameraGeometry;
  $('view-label').lastElementChild.textContent='正在比对其他机位';
  try{
    const frame=snapshot(source,1280);
    const hit=await detailMatch(frame,()=>live&&!locked&&!dialog.open&&ownStream===stream&&geometry===previousCameraGeometry);
    if(hit&&hit.count>=22&&live&&!locked&&!dialog.open&&ownStream===stream&&geometry===previousCameraGeometry){
      // Install a reference for this snapshot, then require a fresh client-side
      // detection before rendering anything over the current camera frame.
      addSessionFrame(tracker,frame,hit.matrix,'跨照片匹配 · '+hit.name,'recovery',hit.name);
    }
  }catch{/* Lightweight local tracking remains available on low-memory devices. */}
  finally{
    recovering=false;lastRecovery=performance.now();
    if(live&&!locked)$('view-label').lastElementChild.textContent='尚未可靠对齐';
  }
}
