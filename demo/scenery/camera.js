'use strict';
Tour.controls=function(camera,canvas,ui){
 const {clamp,mix,v,smooth}=Tour;
 const {cos,sin,atan2,PI,hypot}=Math;
 const el=id=>document.getElementById(id);
 const keys=new Set(),pointers=new Map(),target=v(),eye=v(),pos=v(),axis=v();
 const stick={x:0,z:0},held=new Set();
 let fit=1;
 // Keep both ends of the ridge visible on a tall phone. The low shot looks
 // slightly upward from the river; the overview still looks down at the map.
 const fitting=()=>Math.max(1,Math.pow((world?.id==='xiangbishan'?1.74:1.24)/Math.max(1.055,camera.aspect),.7));
 const minPitch=()=>world.id==='xiangbishan'?-.17:.012;
 let mode='orbit',world,near,far,range=130,yaw=0,pitch=.3,anim,dirty=true;
 const angle=a=>atan2(sin(a),cos(a));
 const shortMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function changed(){dirty=true;anim=null;ui.dismiss()}
 function orbitVector(){
   return axis.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch));
 }
 function restrict(p){
   const r=hypot(p.x,p.z),limit=world.radius;
   if(r>limit){p.x*=limit/r;p.z*=limit/r}
   return p;
 }
 function orbitLimit(){
   pitch=clamp(pitch,minPitch(),1.49);
   range=clamp(range,near,far);
   restrict(target);target.y=clamp(target.y,0,world.id==='overview'?62:49);
 }
 function move(x,z,h){
   const p=mode==='fly'?pos:target;
   eye.copy(p);
   p.x+=x*cos(yaw)+z*sin(yaw);p.z+=z*cos(yaw)-x*sin(yaw);p.y+=h;
   restrict(p);
   if(mode==='fly'){
     const floor=world.floor(p.x,p.z,p.y);
     if(p.y<floor-1.35){p.copy(eye);return}
     p.y=clamp(p.y,floor,world.id==='overview'?389:205);
   }else orbitLimit();
   dirty=true;
 }
 function drone(fly){
   const next=fly?'fly':'orbit';
   if(mode===next)return;
   changed();clear();
   if(fly){
     pos.copy(camera.position);
     camera.getWorldDirection(axis);
     yaw=atan2(-axis.x,-axis.z);pitch=Math.asin(-axis.y);
     restrict(pos);pos.y=Math.max(pos.y,world.floor(pos.x,pos.z,pos.y));
   }else{
     const d=clamp(pos.y/Math.max(.01,sin(pitch)),near,range);
     target.copy(pos).addScaledVector(orbitVector(),-d);
     range=d;orbitLimit();
   }
   mode=next;
   document.body.classList.toggle('flying',fly);
   el('flight').hidden=!fly;
   for(const id of ['fly','orbit'])el(id).setAttribute('aria-pressed',id===mode?'true':'false');
   if(fly)ui.tip('左侧摇杆移动 · 拖动画面转向 · 右侧升降');
   else el('tip').hidden=true;
 }
 function go(index,instant=false){
   drone(false);changed();
   const d=world.views[index]||world.views[0];
   fit=fitting();const distance=d.distance*fit;
   if(instant||shortMotion){
     target.copy(d.target);range=distance;pitch=d.pitch;yaw=d.yaw;orbitLimit();return;
   }
   anim={from:target.clone(),to:d.target,fromYaw:yaw,delta:angle(d.yaw-yaw),pitch,toPitch:d.pitch,range,distance,
     started:performance.now(),span:1080,arc:Math.min(1,target.distanceTo(d.target)/30)};
 }
 function swoop(arriving){
   if(shortMotion)return;
   if(arriving){
     yaw-=.39;pitch=.48;range*=1.16;
     go(0);anim.span=1240;
   }else{
     drone(false);
     anim={from:target.clone(),to:world.markers[0].pos,fromYaw:yaw,delta:.15,pitch,toPitch:.55,range,distance:90,
       started:performance.now(),span:940,arc:0};
   }
 }
 function setWorld(w){
   world=w;near=w.id==='overview'?38:14;far=w.id==='overview'?625:339;
   clear();go(0,true);
 }
 function zoom(delta){
   changed();
   if(mode==='orbit'){range*=Math.exp(delta);orbitLimit()}
   else move(0,delta*26,0);
 }
 function look(dx,dy){
   changed();
   const scale=3.1/Math.max(330,Math.min(canvas.clientHeight,canvas.clientWidth));
   yaw-=dx*scale;
   pitch=mode==='fly'?clamp(pitch-dy*scale,-1.42,1.49):clamp(pitch+dy*scale,minPitch(),1.49);
 }
 canvas.addEventListener('pointerdown',e=>{
   canvas.setPointerCapture(e.pointerId);changed();
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 });
 canvas.addEventListener('pointermove',e=>{
   const q=pointers.get(e.pointerId);if(!q)return;
   const dx=e.clientX-q.x,dy=e.clientY-q.y;
   const many=pointers.size>=2;
   if(many){
     const other=[...pointers.values()].find(p=>p!==q);
     const d0=hypot(q.x-other.x,q.y-other.y),d=hypot(e.clientX-other.x,e.clientY-other.y);
     if(d>15&&d0>15)zoom(Math.log(d0/d));
   }
   if(many||e.buttons===2||e.shiftKey){
     const factor=(many?.5:1)*(mode==='fly'?38:range)/canvas.clientHeight;
     move(-dx*factor,-dy*factor,0);
   }else look(dx,dy);
   q.x=e.clientX;q.y=e.clientY;
 });
 const liftPointer=e=>pointers.delete(e.pointerId);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,liftPointer);
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(clamp(e.deltaY*(e.deltaMode?.03:.0011),-.36,.36))},{passive:false});
 for(const id of ['up','down','plus','minus']){
   const btn=el(id);let time=0;
   btn.onpointerdown=e=>{
     changed();btn.setPointerCapture(e.pointerId);held.add(id);time=performance.now();
   };
   btn.onpointerup=btn.onpointercancel=btn.onlostpointercapture=()=>held.delete(id);
   btn.onclick=e=>{
     if(e.detail&&performance.now()-time>180)return;
     if(id==='up'||id==='down')move(0,0,id==='up'?2:-2);
     else zoom(id==='plus'?-.2:.2);
   };
 }
 const pad=el('stick'),knob=el('knob');
 function drag(e){
   if(!pad.hasPointerCapture(e.pointerId))return;
   const r=pad.getBoundingClientRect(),radius=r.width*.29;
   const x=(e.clientX-r.left-r.width/2)/radius,z=(e.clientY-r.top-r.height/2)/radius;
   const length=Math.max(1,hypot(x,z));
   stick.x=x/length;stick.z=z/length;
   knob.style.transform='translate('+stick.x*radius+'px,'+stick.z*radius+'px)';
 }
 function rest(){stick.x=stick.z=0;knob.style.transform=''}
 pad.onpointerdown=e=>{changed();pad.setPointerCapture(e.pointerId);drag(e)};
 pad.onpointermove=drag;pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=rest;
 function clear(){rest();keys.clear();held.clear();pointers.clear()}
 addEventListener('blur',clear);
 addEventListener('keydown',e=>{
   if(el('sheet').open||e.altKey||e.ctrlKey||e.metaKey)return;
   if(!['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))return;
   e.preventDefault();changed();keys.add(e.code);
 });
 addEventListener('keyup',e=>keys.delete(e.code));
 el('fly').onclick=()=>drone(true);el('orbit').onclick=()=>drone(false);
 el('reset').onclick=()=>go(0);el('north').onclick=()=>{changed();yaw=0};
 function tick(dt,now){
   if(anim){
     const t=clamp((now-anim.started)/anim.span),f=smooth(0,1,t),h=sin(f*PI)*anim.arc;
     target.lerpVectors(anim.from,anim.to,f);
     pitch=mix(anim.pitch,anim.toPitch,f)+.15*h;
     yaw=anim.fromYaw+anim.delta*f;
     range=mix(anim.range,anim.distance,f)+10*h;
     orbitLimit();dirty=true;if(t>=1)anim=null;
   }
   if(held.size||keys.size||stick.x||stick.z){
     const k=c=>Number(keys.has(c));
     const speed=dt*(mode==='fly'?(world.id==='overview'?62:clamp(13+pos.y*.57,16,52)):range*.58);
     move((stick.x+k('KeyD')-k('KeyA'))*speed,(stick.z+k('KeyS')-k('KeyW'))*speed,
       (k('KeyE')-k('KeyQ')+Number(held.has('up'))-Number(held.has('down')))*speed*.75);
     if(held.has('plus')||held.has('minus'))zoom((held.has('minus')?1:-1)*dt*.97);
     yaw+=(k('ArrowLeft')-k('ArrowRight'))*dt*1.15;
     pitch=clamp(pitch+(k('ArrowDown')-k('ArrowUp'))*dt,mode==='fly'?-1.42:minPitch(),1.49);
   }
   if(!dirty)return false;
   if(mode==='fly'){
     camera.position.copy(pos);camera.lookAt(eye.copy(pos).sub(orbitVector()));
   }else{
     camera.position.copy(target).addScaledVector(orbitVector(),range);
     const p=camera.position;
     p.y=Math.max(p.y,world.floor(p.x,p.z,p.y));
     if(world.id==='xiangbishan')p.y=Math.max(p.y,154*smooth(153,232,hypot(p.x,p.z)));
     camera.lookAt(target);
   }
   camera.updateMatrixWorld();
   el('north').firstElementChild.style.transform='rotate('+yaw+'rad)';
   dirty=false;return true;
 }
 return {go,setWorld,swoop,tick,clear,get mode(){return mode},resize(){if(world&&mode==='orbit'){const f=fitting();range*=f/fit;fit=f;anim=null;orbitLimit()}dirty=true}};
};
