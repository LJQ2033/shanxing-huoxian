// Only one analysis frame may be in flight. Rendering always uses the latest video frame.
let trackingWorker=null;
let framePending=false;
let workerUnavailable=false;
const analysisCanvas=document.createElement('canvas');
const analysisContext=analysisCanvas.getContext('2d',{willReadFrequently:true,alpha:false});

function stopTracking(){
  trackingWorker?.terminate();
  trackingWorker=null;
  framePending=false;
}
function startTracking(bank){
  stopTracking();
  if(workerUnavailable||typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined')return;
  try{
    const worker=new Worker('tracking/live-worker.js');
    trackingWorker=worker;
    worker.onerror=event=>{
      console.warn('Tracking worker unavailable',event.message);
      if(worker!==trackingWorker)return;
      workerUnavailable=true;
      stopTracking();
    };
    worker.onmessage=({data})=>{
      if(worker!==trackingWorker)return;
      framePending=false;
      if(data.ready)return;
      if(performance.now()-data.time>480)return;
      applyTracking(data.result,data.width,data.geometry);
    };
    const entries=bank.entries.map(({name,transform,tracker,session})=>({name,transform,session,levels:tracker.levels}));
    framePending=true;
    worker.postMessage({entries,landmarks:content.landmarks,hillOutline});
  }catch{
    workerUnavailable=true;
    stopTracking();
  }
}
function applyTracking(result,width,geometry){
  if(!live||dialog.open||geometry!==previousCameraGeometry||!result)return;
  const matrix=result.matrix.map(value=>value/result.matrix[8]);
  const weight=locked&&pose&&poseDistance(matrix,pose)<width*.08 ? .68 : 1;
  pose=pose?matrix.map((value,i)=>pose[i]*(1-weight)+value*weight):matrix;
  lastSeen=performance.now();
  updateLock(true);
  $('stage-caption').textContent=spot.name+' · '+result.name;
}
function requestTracking(source,width,height,time,geometry){
  if(framePending||dialog.open)return;
  const interval=trackingWorker?(locked?68:108):180;
  if(time-lastSample<interval)return;
  lastSample=time;
  if(!trackingWorker){
    applyTracking(tracker.locate(source,width,height),width,geometry);
    return;
  }
  if(analysisCanvas.width!==width||analysisCanvas.height!==height){
    analysisCanvas.width=width;
    analysisCanvas.height=height;
  }
  analysisContext.drawImage(source,0,0,width,height);
  const pixels=analysisContext.getImageData(0,0,width,height);
  framePending=true;
  trackingWorker.postMessage({pixels,width,height,time,geometry},[pixels.data.buffer]);
}
