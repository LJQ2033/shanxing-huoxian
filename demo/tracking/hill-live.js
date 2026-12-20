// Only one analysis frame may be in flight. Rendering always uses the latest video frame.
let trackingWorker=null;
let framePending=false;
let possibleView=null,flowTime=-Infinity;
let workerUnavailable=false;
let recognitionMs=null,verifiedAt=-Infinity;
const analysisCanvas=document.createElement('canvas');
const analysisContext=analysisCanvas.getContext('2d',{willReadFrequently:true,alpha:false});

function stopTracking(){
  hillFlow=null;pendingMotion=null;
  possibleView=null;flowTime=-Infinity;recognitionMs=null;verifiedAt=-Infinity;
  trackingWorker?.terminate();
  trackingWorker=null;
  framePending=false;
}
function startTracking(bank){
  stopTracking();
  if(workerUnavailable||typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined')return;
  try{
    const worker=new Worker('tracking/live-worker.js?v=persp1');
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
      recognitionMs=performance.now()-data.time;
      if(recognitionMs>480){pendingMotion=null;return;}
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
  // A single ambiguous match must not replace a well tracked calibrated view.
  // Give the current view no extra lifetime if recognition really is lost.
  const now=performance.now();
  if(locked&&pose&&hillFlow&&now-flowTime<110&&now-lastSeen<330&&
     result.name!==liveReferenceName&&resolveView(result.name)!==resolveView(liveReferenceName)){
    if(possibleView?.name!==result.name||now-possibleView.time>260){
      possibleView={name:result.name,time:now};
      return;
    }
  }
  possibleView=null;
  const matrix=result.matrix.map(value=>value/result.matrix[8]);
  const weight=locked&&pose&&liveReferenceName===result.name&&poseDistance(matrix,pose)<width*.08 ? .68 : 1;
  pose=hillFlow&&locked&&pose&&liveReferenceName===result.name?fuseHillPose(matrix,pose,width,hillFlow.verified&&now-flowTime<100,result.count):pose?matrix.map((value,i)=>pose[i]*(1-weight)+value*weight):matrix;
  liveReferenceName=result.name;
  lastSeen=performance.now();
  updateLock(true);
  const manual=window.photoPoses?.[resolveView(result.name)?.image?.split('/').pop()]?.manual;
  $('stage-caption').textContent=spot.name+' · '+result.name+(manual?'（手动标定）':'');
}
// A fresh LK result must agree with the original textures, and a separate
// contour check must still support the pose. Never renew from a held frame.
function hillTrackingValid(time){
  return locked&&pose&&mode==='spatial'&&hillHold&&
    time-verifiedAt<240&&time-hillHold.good<380;
}
function requestTracking(source,width,height,time,geometry){
  if(dialog.open)return;
  if((locked||trackingWorker)&&window.createRockOverlay&&typeof jsfeat!=='undefined'&&jsfeat.optical_flow_lk){
    hillFlow??=createHillFlow();
    const motion=hillFlow.sample(source,width,height,time,geometry,locked?pose:null);
    if(motion){
      flowTime=time;
      if(locked&&hillFlow.verified)verifiedAt=time;
      if(locked&&pose)pose=composeHomographies(motion,pose);
      if(framePending&&pendingMotion)pendingMotion=composeHomographies(motion,pendingMotion);
    }
  }else{hillFlow=null;pendingMotion=null;}
  if(framePending)return;
  const interval=trackingWorker?(locked?68:108):180;
  if(time-lastSample<interval)return;
  lastSample=time;
  if(!trackingWorker){
    const hit=tracker.locate(source,width,height);
    recognitionMs=performance.now()-time;
    applyTracking(hit,width,geometry);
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
// One well-textured point per tile, restricted to the projected mountain.
// Estimate a similarity from mutually consistent tracks, not the median
// displacement: points on opposite sides move apart during a zoom.
function createHillFlow(){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const points=new Float32Array(108),next=new Float32Array(108),ok=new Uint8Array(54);
  let prev,curr,last=-Infinity,geometryKey,base,baseCount=0,relative=identityH,baseName,verified=false;
  // Validate a track against the original rock patch. Ignore mean brightness
  // and contrast so phone exposure changes do not look like an obstruction.
  function agrees(a,b,x,y,u,v,w,h){
    if(u<4||v<4||u>=w-5||v>=h-5)return false;
    const X=Math.floor(u),Y=Math.floor(v),fx=u-X,fy=v-Y;
    let sumA=0,sumB=0,aa=0,ab=0,bb=0;
    for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++){
      const i=(Y+j)*w+X+k,p=a[(y+j)*w+x+k];
      const q=(1-fy)*((1-fx)*b[i]+fx*b[i+1])+fy*((1-fx)*b[i+w]+fx*b[i+w+1]);
      sumA+=p;sumB+=q;aa+=p*p;ab+=p*q;bb+=q*q;
    }
    const cov=ab-sumA*sumB/49;
    return cov>0&&cov*cov>.56*(aa-sumA*sumA/49)*(bb-sumB*sumB/49);
  }
  // Recover frame-to-frame motion from two keyframe-relative similarities.
  function difference(current,old){
    const [a,b,x,c,d,y]=old,k=1/(a*d-b*c);
    return composeHomographies(current,[d*k,-b*k,(b*y-d*x)*k,-c*k,a*k,(c*x-a*y)*k,0,0,1]);
  }
  function select(gray,w,h,H,width,height){
    const inside=H?rockRegion(H):null;
    let n=0;
    for(let j=0;j<6;j++)for(let i=0;i<9;i++){
      const left=Math.max(7,Math.floor(w*i/9)),right=Math.min(w-7,w*(i+1)/9);
      const top=Math.max(7,Math.floor(h*j/6)),bottom=Math.min(h-7,h*(j+1)/6);
      let best=160,bx,by;
      for(let y=top;y<bottom;y+=3)for(let x=left;x<right;x+=3){
        if(inside&&!inside(x*width/w,y*height/h))continue;
        let xx=0,xy=0,yy=0;
        for(let k=-1;k<=1;k++)for(let t=-1;t<=1;t++){
          const a=(y+k)*w+x+t,gx=gray[a+1]-gray[a-1],gy=gray[a+w]-gray[a-w];
          xx+=gx*gx;xy+=gx*gy;yy+=gy*gy;
        }
        const score=(xx*yy-xy*xy)/(xx+yy+1);
        if(score>best){best=score;bx=x;by=y;}
      }
      if(bx!==undefined){points[n*2]=bx;points[n*2+1]=by;n++;}
    }
    return n;
  }
  function sample(source,width,height,time,key,H){
    const w=Math.round(width*.48),h=Math.round(height*.48);
    if(key!==geometryKey||canvas.width!==w||canvas.height!==h){
      geometryKey=key;canvas.width=w;canvas.height=h;
      prev=new jsfeat.pyramid_t(3);curr=new jsfeat.pyramid_t(3);
      for(const p of [prev,curr])p.allocate(w,h,jsfeat.U8_t|jsfeat.C1_t);
      base=new jsfeat.pyramid_t(3);base.allocate(w,h,jsfeat.U8_t|jsfeat.C1_t);
      last=-Infinity;baseCount=0;
    }
    if(!H||baseName!==liveReferenceName||time-last>140){baseCount=0;verified=false;}
    ctx.drawImage(source,0,0,w,h);
    jsfeat.imgproc.grayscale(ctx.getImageData(0,0,w,h).data,w,h,curr.data[0]);
    // Display refresh can exceed camera frame rate. Avoid repeating LK on
    // the same pixels, including when the source is a rotated canvas.
    if(time-last<140){
      const a=curr.data[0].data,b=prev.data[0].data;
      let i=0;
      while(i<w*h&&a[i]===b[i])i++;
      if(i===w*h){last=time;return identityH;}
    }
    verified=false;
    curr.build(curr.data[0],true);
    const dt=time-last;last=time;
    [prev,curr]=[curr,prev];
    if(dt>140)return null;
    // Keep the same features during small camera motions, rather than
    // repeatedly selecting corners on a pedestrian entering the frame.
    if(H&&!baseCount){
      baseCount=select(curr.data[0].data,w,h,H,width,height);
      baseName=liveReferenceName;relative=identityH;
      base.build(curr.data[0],false);
    }
    if(!baseCount)return estimate(curr,select(curr.data[0].data,w,h,H,width,height),false);
    const offset=estimate(base,baseCount,true);
    if(!offset){
      baseCount=0;
      return estimate(curr,select(curr.data[0].data,w,h,H,width,height),false);
    }
    verified=true;
    const motion=difference(offset,relative);
    relative=offset;
    const [cx,cy]=projectPoint(offset,width/2,height/2);
    if(Math.hypot(cx-width/2,cy-height/2)>width*.034||Math.hypot(offset[0]-1,offset[3])>.045)
      baseCount=0;
    return motion;
    function estimate(reference,count,verify){
      if(count<6)return null;
      jsfeat.optical_flow_lk.track(reference,prev,points,next,count,9,12,ok,.015,.001);
      const ids=[];
      for(let i=0;i<count;i++){
        const j=2*i;
        if(!ok[i]||!Number.isFinite(next[j]+next[j+1]))continue;
        if(verify&&!agrees(reference.data[0].data,prev.data[0].data,points[j],points[j+1],next[j],next[j+1],w,h))continue;
        ids.push(j);
      }
      if(ids.length<6)return null;
      // Deterministic two-point hypotheses. Truncate large residuals so that
      // a hand crossing the view or an animated water surface cannot dominate.
      let best=0,model;
      for(let l=0;l<ids.length;l++){
        const i=ids[l],j=ids[(l+Math.floor(ids.length*.47))%ids.length];
        const x=points[j]-points[i],y=points[j+1]-points[i+1],n=x*x+y*y;
        if(n<225)continue;
        const u=next[j]-next[i],v=next[j+1]-next[i+1];
        const a=(x*u+y*v)/n,b=(x*v-y*u)/n;
        if(Math.hypot(a-1,b)>.095)continue;
        const tx=next[i]-a*points[i]+b*points[i+1],ty=next[i+1]-b*points[i]-a*points[i+1];
        let score=0;
        for(const k of ids){
          const dx=next[k]-a*points[k]+b*points[k+1]-tx,dy=next[k+1]-b*points[k]-a*points[k+1]-ty;
          score+=Math.max(0,1-(dx*dx+dy*dy)/1.44);
        }
        if(score>best){best=score;model=[a,b,tx,ty];}
      }
      if(best<Math.max(5,ids.length*.48))return null;
      const [ax,bx,tx,ty]=model;
      const good=ids.filter(k=>Math.hypot(next[k]-ax*points[k]+bx*points[k+1]-tx,next[k+1]-bx*points[k]-ax*points[k+1]-ty)<.95);
      if(good.length<6)return null;
      const mean=(arr,k)=>good.reduce((s,i)=>s+arr[i+k],0)/good.length;
      const x=mean(points,0),y=mean(points,1),u=mean(next,0),v=mean(next,1);
      let dot=0,cross=0,n=0;
      for(const i of good){
        const X=points[i]-x,Y=points[i+1]-y,U=next[i]-u,V=next[i+1]-v;
        dot+=X*U+Y*V;cross+=X*V-Y*U;n+=X*X+Y*Y;
      }
      const a=dot/n,b=cross/n,sx=width/w,sy=height/h;
      if(!(n>good.length*200&&Math.hypot(a-1,b)<.085&&Math.hypot(u-x,v-y)<23))return null;
      return [a,-b*sx/sy,sx*(u-a*x+b*y),b*sy/sx,a,sy*(v-b*x-a*y),0,0,1];
    }
  }
  return {sample,get verified(){return verified;}};
}
let hillFlow=null,pendingMotion=null;
function fuseHillPose(matrix,old,width,verified,count=0){
  const error=poseDistance(matrix,old)/width;
  // With independent keyframe support, the flow already accounts for
  // camera motion. Limit one ORB correction, particularly under occlusion.
  // Fall back to rapid recovery after flow loss or a genuine scene change.
  if(verified&&error<.05){
    // Let well-supported absolute matches arrest accumulated flow drift.
    const support=Math.max(0,Math.min(1,(count-16)/22));
    const drift=Math.max(0,Math.min(1,(error-.003)/.012));
    const gain=support*drift;
    const correction=Math.min(.08+.47*gain,(.00035+.012*gain)/Math.max(error,1e-6));
    return matrix.map((v,i)=>old[i]+correction*(v-old[i]));
  }
  const gain=.16+.84*Math.min(1,Math.max(0,(error-.005)/.033));
  return matrix.map((value,i)=>old[i]+gain*(value-old[i]));
}
