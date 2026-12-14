// Only one analysis frame may be in flight. Rendering always uses the latest video frame.
let trackingWorker=null;
let framePending=false;
let workerUnavailable=false;
const analysisCanvas=document.createElement('canvas');
const analysisContext=analysisCanvas.getContext('2d',{willReadFrequently:true,alpha:false});

function stopTracking(){
  hillFlow=null;pendingMotion=null;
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
      if(pendingMotion&&data.result)
        data.result.matrix=composeHomographies(pendingMotion,data.result.matrix);
      pendingMotion=null;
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
  const weight=locked&&pose&&liveReferenceName===result.name&&poseDistance(matrix,pose)<width*.08 ? .68 : 1;
  pose=hillFlow&&locked&&pose&&liveReferenceName===result.name?fuseHillPose(matrix,pose,width):pose?matrix.map((value,i)=>pose[i]*(1-weight)+value*weight):matrix;
  liveReferenceName=result.name;
  lastSeen=performance.now();
  updateLock(true);
  const manual=window.photoPoses?.[resolveView(result.name)?.image?.split('/').pop()]?.manual;
  $('stage-caption').textContent=spot.name+' · '+result.name+(manual?'（手动标定）':'');
}
function requestTracking(source,width,height,time,geometry){
  if(dialog.open)return;
  if(locked&&pose&&window.createRockOverlay&&typeof jsfeat!=='undefined'&&jsfeat.optical_flow_lk){
    hillFlow??=createHillFlow();
    const motion=hillFlow.sample(source,width,height,time,geometry);
    if(motion){
      pose=composeHomographies(motion,pose);
      if(framePending&&pendingMotion)pendingMotion=composeHomographies(motion,pendingMotion);
    }
  }else{hillFlow=null;pendingMotion=null;}
  if(framePending)return;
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
  pendingMotion=hillFlow?identityH:null;
  framePending=true;
  trackingWorker.postMessage({pixels,width,height,time,geometry},[pixels.data.buffer]);
}
// Between recognition frames, estimate short-range image motion on a small grid.
// Never use optical flow to establish or prolong a recognition lock.
function createHillFlow(){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const grid=new Float32Array(70),next=new Float32Array(70),ok=new Uint8Array(35);
  let prev,curr,last=-Infinity,geometryKey;
  function sample(source,width,height,time,key){
    const w=Math.round(width*.48),h=Math.round(height*.48);
    if(key!==geometryKey||canvas.width!==w||canvas.height!==h){
      geometryKey=key;canvas.width=w;canvas.height=h;
      prev=new jsfeat.pyramid_t(3);curr=new jsfeat.pyramid_t(3);
      for(const p of [prev,curr])p.allocate(w,h,jsfeat.U8_t|jsfeat.C1_t);
      for(let i=0;i<35;i++){
        grid[2*i]=(i%7+1)*w/8;grid[2*i+1]=(Math.floor(i/7)+1)*h/6;
      }
      last=-Infinity;
    }
    ctx.drawImage(source,0,0,w,h);
    jsfeat.imgproc.grayscale(ctx.getImageData(0,0,w,h).data,w,h,curr.data[0]);
    curr.build(curr.data[0],true);
    const dt=time-last;last=time;
    [prev,curr]=[curr,prev];
    if(dt>140)return null;
    jsfeat.optical_flow_lk.track(curr,prev,grid,next,35,9,12,ok,.015,.001);
    const ids=[];
    for(let i=0;i<35;i++)if(ok[i])ids.push(i*2);
    if(ids.length<9)return null;
    const median=a=>a.sort((x,y)=>x-y)[a.length>>1];
    const dx=median(ids.map(i=>next[i]-grid[i])),dy=median(ids.map(i=>next[i+1]-grid[i+1]));
    const good=ids.filter(i=>Math.hypot(next[i]-grid[i]-dx,next[i+1]-grid[i+1]-dy)<2.4);
    if(good.length<Math.max(8,ids.length*.55))return null;
    const mean=(a,k)=>good.reduce((s,i)=>s+a[i+k],0)/good.length;
    const x=mean(grid,0),y=mean(grid,1),u=mean(next,0),v=mean(next,1);
    let dot=0,cross=0,n=0;
    for(const i of good){
      const X=grid[i]-x,Y=grid[i+1]-y,U=next[i]-u,V=next[i+1]-v;
      dot+=X*U+Y*V;cross+=X*V-Y*U;n+=X*X+Y*Y;
    }
    const a=dot/n,b=cross/n,s=width/w;
    if(!(Math.hypot(a-1,b)<.035&&Math.hypot(dx,dy)<18))return null;
    return [a,-b,s*(u-a*x+b*y),b,a,s*(v-b*x-a*y),0,0,1];
  }
  return {sample};
}
let hillFlow=null,pendingMotion=null;
function fuseHillPose(matrix,old,width){
  const error=poseDistance(matrix,old)/width;
  const gain=.16+.84*Math.min(1,Math.max(0,(error-.005)/.033));
  return matrix.map((value,i)=>old[i]+gain*(value-old[i]));
}
