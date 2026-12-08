// A reference's calibration maps the canonical model image to that photograph.
const identityH=[1,0,0,0,1,0,0,0,1];
function projectPoint(h,x,y){
  const z=h[6]*x+h[7]*y+h[8];
  return [(h[0]*x+h[1]*y+h[2])/z,(h[3]*x+h[4]*y+h[5])/z];
}
const hillOutline=[[.052,.545],[.18,.40],[.32,.31],[.43,.16],[.56,.16],[.69,.19],[.82,.28],[.93,.50],[.91,.62],[.66,.71],[.55,.79],[.05,.80]];
function rockRegion(matrix){
  const polygon=hillOutline.map(p=>projectPoint(matrix,...p));
  return (x,y)=>{
    let inside=false;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[i],b=polygon[j];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
    }
    return inside;
  };
}
function poseDistance(a,b){
  return Math.max(...[[.07,.76],[.24,.66],[.54,.24]].map(p=>{
    const u=projectPoint(a,...p),v=projectPoint(b,...p);
    return Math.hypot(u[0]-v[0],u[1]-v[1]);
  }));
}
class ViewMatcher{
  constructor(){this.entries=[];this.previous=null;this.tentative=null;this.nextScale=1;}
  add(reference,photo,session=false){
    const transform=reference.transform||identityH;
    const entry={name:reference.name,transform,session,tracker:new LandscapeTracker(photo,rockRegion(transform))};
    if(this.entries.length)entry.tracker.points=[];
    if(session)this.entries=this.entries.filter(r=>r.session!==session);
    this.entries.push(entry);this.previous=this.tentative=null;
  }
  forgetSession(){this.entries=this.entries.filter(r=>!r.session);this.previous=this.tentative=null;}
  locate(source,w,h){
    // On loss, alternate analysis scales so a closer crop can still match the
    // reference texture. Once located, stay at its successful scale.
    const scale=this.previous?.scale||this.tentative?.scale||this.nextScale;
    this.nextScale=scale===1?.7:1;
    const sw=Math.max(1,Math.round(w*scale)),sh=Math.max(1,Math.round(h*scale));
    const features=this.entries[0].tracker.extract(source,sw,sh,this.previous?430:620);
    if(features.points.length<10){this.tentative=null;this.previous=null;return null;}
    const match=entry=>{
      const hit=entry.tracker.matchFeatures(features,sw,sh);
      if(!hit||hit.count<12)return null;
      const m=composeHomographies([w/sw,0,0,0,h/sh,0,0,0,1],composeHomographies(hit.matrix,entry.transform));
      if(!Number.isFinite(m[8])||Math.abs(m[8])<1e-8)return null;
      const matrix=m.map(v=>v/m[8]);
      return {entry,name:entry.name,count:hit.count,matrix,scale};
    };
    const last=this.previous, tracked=last&&match(last.entry);
    if(tracked&&tracked.count>=22&&poseDistance(tracked.matrix,last.matrix)<Math.max(w,h)*.14){
      this.previous=tracked;this.tentative=null;return tracked;
    }
    const hits=this.entries.filter(e=>!last||e!==last.entry).map(match).filter(Boolean);
    if(tracked)hits.push(tracked);
    hits.sort((a,b)=>b.count-a.count);
    const best=hits[0],runnerUp=hits[1];
    if(!best||(runnerUp&&runnerUp.count>.82*best.count&&poseDistance(best.matrix,runnerUp.matrix)>Math.max(w,h)*.075)){
      this.previous=this.tentative=null;return null;
    }
    const prior=last||this.tentative;
    if(best.count<22&&(!prior||poseDistance(best.matrix,prior.matrix)>Math.max(w,h)*.05)){
      this.previous=null;this.tentative=best;return null;
    }
    this.previous=best;this.tentative=null;return best;
  }
}
