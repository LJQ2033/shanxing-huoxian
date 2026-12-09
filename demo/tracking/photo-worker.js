'use strict';
importScripts('../vendor/opencv.js','kaze-core.js');
const ready=cv.Mat?Promise.resolve():new Promise(resolve=>{cv.onRuntimeInitialized=resolve;});
let bankPromise,bankUrl;
async function loadBank(){
  await ready;
  const response=await fetch(bankUrl);
  if(!response.ok)throw Error('Feature bank unavailable');
  const data=await response.arrayBuffer(),view=new DataView(data);
  const header=view.getUint32(4,true);
  const refs=JSON.parse(new TextDecoder().decode(new Uint8Array(data,8,header)));
  let offset=8+header;
  for(const ref of refs){
    const pts=new Float32Array(data,offset,ref.rows*2);offset+=pts.byteLength;
    ref.coords=Array.from({length:ref.rows},(_,i)=>[pts[2*i],pts[2*i+1]]);
    const values=new Float32Array(data,offset,ref.rows*ref.cols);offset+=values.byteLength;
    ref.desc=new cv.Mat(ref.rows,ref.cols,cv.CV_32F);ref.desc.data32F.set(values);
  }
  return refs;
}
onmessage=async event=>{
  const {id,w,h,gray,marks}=event.data;const resources=[];
  try{
    if(!bankPromise){bankUrl=event.data.bankUrl;bankPromise=loadBank();}
    const bank=await bankPromise;
    const mat=new cv.Mat(h,w,cv.CV_8UC1);resources.push(mat);mat.data.set(new Uint8Array(gray));
    function compare(image){
      const query=kazeFeatures(image);
      resources.push(query.desc);
      return bank.map(ref=>kazeMatch(query,ref,w,h)).filter(Boolean).sort((a,b)=>b.count-a.count);
    }
    let hits=compare(mat);
    if(!hits.length){
      // A washed-out screen or misty rock face can lose most local contrast.
      const enhanced=new cv.Mat();
      resources.push(enhanced);
      cv.equalizeHist(mat,enhanced);
      hits=compare(enhanced);
    }
    const best=hits[0];
    // Near-tied views must agree at the selected landmarks before a pose is adopted.
    if(best&&hits[1]&&hits[1].count>.8*best.count){
      const at=(m,x,y)=>[(m[0]*x+m[1]*y+m[2])/(m[6]*x+m[7]*y+m[8]),(m[3]*x+m[4]*y+m[5])/(m[6]*x+m[7]*y+m[8])];
      for(const p of marks){
        const a=at(best.matrix,...p),b=at(hits[1].matrix,...p);
        if(Math.hypot(a[0]-b[0],a[1]-b[1])>.08){postMessage({id,hit:null});return;}
      }
    }
    postMessage({id,hit:best||null});
  }catch(error){postMessage({id,error:String(error)});}
  finally{resources.forEach(x=>x.delete());}
};
