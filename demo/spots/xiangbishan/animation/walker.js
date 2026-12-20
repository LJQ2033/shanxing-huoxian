window.hillWalker=function(T,host){
  const pad=document.createElement('div');
  pad.className='hill-pad';pad.hidden=true;
  pad.innerHTML='<button type="button" class="home">归位</button><button type="button" class="stick" aria-label="拖动控制行走"><i></i></button>';
  host.append(pad);
  const stick=pad.lastChild,knob=stick.firstChild,keys=new Set();
  let pointer=null,x=0,y=0,phase=0,last=0,amount=0;
  const group=new T.Group();
  function stop(){
    pointer=null;x=y=0;keys.clear();knob.style.transform='';
  }
  function reset(){
    stop();group.position.set(0,0,0);group.rotation.y=phase=amount=0;
  }
  pad.firstChild.onclick=reset;
  function move(e){
    if(pointer!==e.pointerId)return;
    const r=stick.getBoundingClientRect(),radius=r.width*.32;
    const u=e.clientX-r.left-r.width/2,v=e.clientY-r.top-r.height/2;
    const rot=new DOMMatrix(getComputedStyle(host).transform==='none'?undefined:getComputedStyle(host).transform);
    const d=Math.max(radius,Math.hypot(u,v));
    x=(rot.a*u+rot.b*v)/d;y=-(rot.c*u+rot.d*v)/d;
    knob.style.transform='translate('+x*radius+'px,'+(-y*radius)+'px)';
  }
  stick.onpointerdown=e=>{
    if(pointer!==null)return;
    pointer=e.pointerId;stick.setPointerCapture(pointer);move(e);
  };
  stick.onpointermove=move;
  stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{if(pointer===e.pointerId)stop();};
  const events=new AbortController(),opts={signal:events.signal};
  window.addEventListener('blur',stop,opts);
  document.addEventListener('visibilitychange',stop,opts);
  window.addEventListener('keydown',e=>{
    if(pad.hidden||e.ctrlKey||e.altKey||e.metaKey||e.target.matches('select,input,textarea'))return;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(e.code)){
      e.preventDefault();keys.add(e.code);
    }
  },opts);
  window.addEventListener('keyup',e=>keys.delete(e.code),opts);
  function enable(on){
    if(!on){stop();last=0;}
    pad.hidden=!on;
  }
  const key=(a,b)=>Number(keys.has(a)||keys.has(b));
  // right is the camera's right axis projected into the local XZ plane.
  function tick(time,right,mesh,action,debug,seconds){
    const dt=last?Math.min(.08,Math.max(0,(time-last)/1000)):0;last=time;
    const u=x+key('ArrowRight','KeyD')-key('ArrowLeft','KeyA');
    const v=y+key('ArrowUp','KeyW')-key('ArrowDown','KeyS');
    const force=Math.min(1,Math.hypot(u,v));
    let speed=0;
    if(force>.12&&!pad.hidden){
      const target=Math.atan2(right.x*u+right.z*v,right.z*u-right.x*v);
      const delta=target-group.rotation.y-mesh.rotation.y;
      const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
      group.rotation.y+=T.MathUtils.clamp(turn,-4*dt,4*dt);
      const angle=group.rotation.y+mesh.rotation.y;
      speed=(force-.12)/.88*Math.max(0,Math.cos(turn));
      const step=dt*speed*.72*mesh.scale.x;
      group.position.x+=Math.sin(angle)*step;
      group.position.z+=Math.cos(angle)*step;
      group.position.clampLength(0,6);
      phase+=dt*2.8*(.55+.55*speed);
    }
    amount=T.MathUtils.damp(amount,force>.12?1:0,17,dt);
    if(amount>.005)mesh.userData.rig.animate(phase,'walk',debug,amount);
    else mesh.userData.rig.animate(seconds,action,debug);
  }
  return {group,enable,tick,reset,
    get steering(){return pointer!==null||keys.size>0;},
    pause(){stop();last=0;},
    dispose(){events.abort();pad.remove();}};
};
