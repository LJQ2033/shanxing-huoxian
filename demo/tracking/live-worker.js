'use strict';
self.window=self;
importScripts('../vendor/jsfeat.min.js','tracker.js');
let matcher;
const source=new OffscreenCanvas(1,1);
const context=source.getContext('2d',{willReadFrequently:true});
onmessage=({data})=>{
  if(data.entries){
    self.content={landmarks:data.landmarks,hillOutline:data.hillOutline};
    importScripts('view-matcher.js');
    matcher=new ViewMatcher();
    matcher.entries=data.entries.map(({name,transform,levels,session})=>{
      const tracker=new LandscapeTracker(null,null,levels);
      return {name,transform,tracker,session};
    });
    postMessage({ready:true});
    return;
  }
  const {width,height,geometry,time,pixels}=data;
  if(source.width!==width||source.height!==height){
    source.width=width;
    source.height=height;
  }
  context.putImageData(pixels,0,0);
  const match=matcher.locate(source,width,height);
  const result=match?{name:match.name,matrix:match.matrix,count:match.count}:null;
  postMessage({result,width,geometry,time});
};
