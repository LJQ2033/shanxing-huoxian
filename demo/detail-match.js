let detailWorker,requestId=0,lastRecovery=0,recovering=false;
const pendingMatches=new Map();
function stopWorker(){
  if(detailWorker)detailWorker.terminate();detailWorker=null;
  for(const pending of pendingMatches.values()){clearTimeout(pending.timeout);pending.reject(Error('Feature worker stopped'));}
  pendingMatches.clear();
}
addEventListener('pagehide',stopWorker);
function detailMatch(frame){
  if(!detailWorker){
    detailWorker=new Worker('photo-worker.js');
    detailWorker.onmessage=({data})=>{
      const req=pendingMatches.get(data.id);if(!req)return;
      clearTimeout(req.timeout);pendingMatches.delete(data.id);
      if(data.error)req.reject(Error(data.error));else req.resolve(data.hit);
    };
    detailWorker.onerror=stopWorker;
  }
  const small=snapshot(frame,900),w=small.width,h=small.height;
  const rgba=small.getContext('2d').getImageData(0,0,w,h).data;
  const gray=new Uint8Array(w*h);
  for(let j=0;j<gray.length;j++){
    const i=j*4;gray[j]=(77*rgba[i]+150*rgba[i+1]+29*rgba[i+2]+128)>>8;
  }
  return new Promise((resolve,reject)=>{
    const id=++requestId,timeout=setTimeout(stopWorker,45000);
    pendingMatches.set(id,{resolve,reject,timeout});
    detailWorker.postMessage({id,w,h,gray:gray.buffer},[gray.buffer]);
  });
}
async function recoverAcrossPhotos(source,time){
  if(recovering||locked||!live||busy||dialog.open||time-lastSeen<1100||time-lastRecovery<4200)return;
  recovering=true;lastRecovery=time;
  const ownStream=stream,geometry=previousCameraGeometry;
  $('view-label').lastElementChild.textContent='正在比对其他机位';
  try{
    const frame=snapshot(source,1000);
    const hit=await detailMatch(frame);
    if(hit&&hit.count>=22&&live&&!locked&&!dialog.open&&ownStream===stream&&geometry===previousCameraGeometry){
      // Install a reference for this snapshot, then require a fresh client-side
      // detection before rendering anything over the current camera frame.
      addSessionFrame(tracker,frame,hit.matrix,'跨照片匹配 · '+hit.name,'recovery');
    }
  }catch{/* Lightweight local tracking remains available on low-memory devices. */}
  finally{
    recovering=false;lastRecovery=performance.now();
    if(live&&!locked)$('view-label').lastElementChild.textContent='尚未可靠对齐';
  }
}
