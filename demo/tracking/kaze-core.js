/* OpenCV KAZE features for occasional, higher-detail camera relocalization.
   This file also runs with the local reference-bank builder. */
function kazeFeatures(gray){
  const detector=new cv.KAZE(),mask=new cv.Mat(),points=new cv.KeyPointVector(),desc=new cv.Mat();
  try{
    detector.setThreshold(.00065);
    detector.detectAndCompute(gray,mask,points,desc);
    const coords=[];
    for(let i=0;i<points.size();i++){const p=points.get(i);coords.push([p.pt.x/gray.cols,p.pt.y/gray.rows]);}
    return {coords,desc};
  }catch(error){desc.delete();throw error;}
  finally{points.delete();detector.delete();mask.delete();}
}
function kazeMatch(query,ref,w,h){
  if(query.desc.rows<8||ref.desc.rows<8)return null;
  const matcher=new cv.BFMatcher(cv.NORM_L2,false),pairs=new cv.DMatchVectorVector();
  const saved=[];
  function keep(mat){saved.push(mat);return mat;}
  try{
    matcher.knnMatch(query.desc,ref.desc,pairs,2);
    const best=new Map();
    for(let i=0;i<pairs.size();i++){
      const pair=pairs.get(i);
      if(pair.size()>=2){
        const a=pair.get(0),b=pair.get(1);
        if(a.distance<.79*b.distance&&(!best.has(a.trainIdx)||a.distance<best.get(a.trainIdx).d)){
          best.set(a.trainIdx,{id:a.queryIdx,d:a.distance});
        }
      }
      pair.delete();
    }
    if(best.size<14)return null;
    const from=[],to=[];
    for(const [j,m] of best){from.push(ref.coords[j]);const p=query.coords[m.id];to.push([p[0]*w,p[1]*h]);}
    const a=keep(cv.matFromArray(from.length,1,cv.CV_32FC2,from.flat()));
    const b=keep(cv.matFromArray(to.length,1,cv.CV_32FC2,to.flat()));
    const mask=keep(new cv.Mat()),H=keep(cv.findHomography(a,b,cv.RANSAC,3.5,mask,2000,.995));
    if(H.empty())return null;
    const raw=Array.from(H.data64F);
    const cells=new Set(),ins=[],errors=[];
    for(let i=0;i<from.length;i++)if(mask.data[i]){
      const [x,y]=from[i],z=raw[6]*x+raw[7]*y+raw[8];
      const e=Math.hypot((raw[0]*x+raw[1]*y+raw[2])/z-to[i][0],(raw[3]*x+raw[4]*y+raw[5])/z-to[i][1]);
      ins.push(from[i]);errors.push(e);cells.add(Math.floor(5*x)+5*Math.floor(4*y));
    }
    if(ins.length<14||ins.length<best.size*.24||cells.size<4)return null;
    const range=k=>Math.max(...ins.map(p=>p[k]))-Math.min(...ins.map(p=>p[k]));
    if(range(0)<.18||range(1)<.12)return null;
    const norm=raw.map((n,i)=>i<3?n/w:i<6?n/h:n);
    const out=[];
    for(let r=0;r<3;r++)for(let c=0;c<3;c++)out.push(norm[3*r]*ref.transform[c]+norm[3*r+1]*ref.transform[c+3]+norm[3*r+2]*ref.transform[c+6]);
    const matrix=out.map(v=>v/out[8]);
    const map=(x,y)=>{const z=matrix[6]*x+matrix[7]*y+1;return [(matrix[0]*x+matrix[1]*y+matrix[2])/z,(matrix[3]*x+matrix[4]*y+matrix[5])/z];};
    const q=[[.06,.17],[.90,.17],[.90,.80],[.06,.80]].map(p=>map(...p));
    // An opposite-bank calibration reverses the model's horizontal direction.
    const view=ref.transform;
    const orientation=Math.sign(view[0]*(view[4]*view[8]-view[5]*view[7])-
      view[1]*(view[3]*view[8]-view[5]*view[6])+view[2]*(view[3]*view[7]-view[4]*view[6]));
    if(!q.every(([x,y],i)=>{
      const b=q[(i+1)%4],c=q[(i+2)%4];
      const cross=(b[0]-x)*(c[1]-y)-(b[1]-y)*(c[0]-x);
      return Math.abs(x)<5&&Math.abs(y)<5&&orientation*cross>0;
    }))return null;
    errors.sort((a,b)=>a-b);
    return {matrix,count:ins.length,error:errors[Math.floor(errors.length*.75)],name:ref.name};
  }finally{for(const m of saved)m.delete();pairs.delete();matcher.delete();}
}
