'use strict';
// A flat painted plate shares the same projective anchor as the original relief.
// Cache the artwork between animation ticks. Tracking still runs at camera speed.
function createPainting(T){
  const sheet=document.createElement('canvas');
  sheet.width=1280;sheet.height=720;
  const c=sheet.getContext('2d');
  const map=new T.CanvasTexture(sheet);
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=false;map.minFilter=T.LinearFilter;
  const plane=new T.Mesh(new T.PlaneGeometry(1,9/16),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false
  }));
  plane.visible=false;
  const paths=new Map();
  const clamp=v=>Math.min(1,Math.max(0,v));
  const ease=v=>{v=clamp(v);return v*v*(3-2*v);};
  function path(d,fill,stroke,width=2){
    if(!paths.has(d))paths.set(d,new Path2D(d));
    const p=paths.get(d);
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p);}
    return p;
  }
  function oval(x,y,rx,ry,color,angle=0){
    c.beginPath();c.ellipse(x,y,rx,ry,angle,0,2*Math.PI);c.fillStyle=color;c.fill();
  }
  function gradient(x,y,u,v,...colors){
    const g=c.createLinearGradient(x,y,u,v);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function glint(x,y,r){
    c.save();c.translate(x,y);c.scale(r,r);
    path('M0 -1 Q.09 -.12 .76 0 Q.09 .1 0 1 Q-.1 .1 -.76 0 Q-.09 -.12 0 -1','#fff9c7');
    c.restore();
  }
  const paint=createIllustration({c,path,oval,gradient,ease,glint});
  const quiet=matchMedia('(prefers-reduced-motion: reduce)');
  let last=-Infinity;
  function update(seconds){
    const time=quiet.matches?5:seconds;
    plane.visible=time>(paint.ridge ? .12 : .85);
    if(!plane.visible){last=-Infinity;return;}
    if(time>=last&&time-last<1/(time<3.7?24:14))return;
    last=time;
    c.clearRect(0,0,1280,720);c.save();
    c.lineCap=c.lineJoin='round';
    paint(time);
    c.restore();
    if(time<3.1){
      // Gilded contour first, then a soft-edged wash from the river upwards.
      const y=880-1080*ease((time-.85)/2.25);
      c.save();c.globalCompositeOperation='destination-in';
      c.fillStyle=gradient(0,y-130,0,y+130,'#0000','#000');
      c.fillRect(0,0,1280,720);c.restore();
    }
    if(time<3)paint.ridge?.(time);
    map.needsUpdate=true;
  }
  return {plane,update,pose:paint.pose};
}
