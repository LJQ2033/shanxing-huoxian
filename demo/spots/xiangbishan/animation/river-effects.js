window.riverEffects=function(T,water){
  let begin=null,elapsed=0,pending=false,lockedAt=null,lastGood=null,played=false;
  let target=null,camera=null;
  const stage=document.getElementById('stage'),ray=new T.Raycaster();
  stage.addEventListener('click',e=>{
    if(!target||begin!==null||pending||e.target.closest('button,details,select,label,input,a'))return;
    // Undo the portrait full-screen rotation before picking the skinned mesh.
    const rect=stage.getBoundingClientRect();
    const x=2*(e.clientX-rect.left)/rect.width-1,y=2*(e.clientY-rect.top)/rect.height-1;
    const css=new DOMMatrix(getComputedStyle(stage).transform==='none'?undefined:getComputedStyle(stage).transform);
    const ndc=new T.Vector2(css.a*x+css.b*y,-css.c*x-css.d*y);
    ray.setFromCamera(ndc,camera);
    target.computeBoundingSphere();
    if(ray.intersectObject(target,false).length)pending=true;
  });
  const fx=new T.Group();water.add(fx);
  const tip=new T.Vector3(),scratch=new T.Vector3(),boneToWater=new T.Matrix4();
  const count=1800,positions=new T.BufferAttribute(new Float32Array(count*3),3);
  const geo=new T.BufferGeometry().setAttribute('position',positions);
  const drops=new T.Points(geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{resolution:{value:540}},
    vertexShader:`uniform float resolution;
      void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(resolution*.048/max(.3,gl_Position.w),1.35,6.);}`,
    fragmentShader:`void main(){float a=1.-smoothstep(.14,.5,length(gl_PointCoord-.5));
      gl_FragColor=vec4(.82,.96,1.,.78*a);}`
  }));
  drops.frustumCulled=false;drops.renderOrder=5;fx.add(drops);
  const rings=Array.from({length:7},()=>{
    const o=new T.Mesh(new T.RingGeometry(.95,1,64).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,color:0xe0ffff}));
    o.renderOrder=4;fx.add(o);return o;
  });
  let seed=123;
  function rand(){seed=(seed*16807)%2147483647;return seed/2147483647;}
  const particles=Array.from({length:count},(_,i)=>({
    start:2.64+1.56*i/count,spread:rand(),angle:rand()*Math.PI*2,
    speed:rand(),origin:new T.Vector3(),direction:new T.Vector3(),sent:false
  }));
  function fountain(mesh,height){
    const t=elapsed;
    const end=mesh.skeleton.getBoneByName('Trunk8');
    boneToWater.copy(water.matrixWorld).invert().multiply(end.matrixWorld);
    tip.setFromMatrixPosition(boneToWater);
    const previous=mesh.skeleton.getBoneByName('Trunk7');
    boneToWater.copy(water.matrixWorld).invert().multiply(previous.matrixWorld);
    const dir=tip.clone().sub(scratch.setFromMatrixPosition(boneToWater)).normalize();
    const side=new T.Vector3(),across=new T.Vector3();
    const size=mesh.scale.x;
    let n=0,hit=0;
    const impact=new T.Vector3();
    for(const p of particles){
      const a=t-p.start;
      if(a<0)break;
      if(!p.sent){p.origin.copy(tip);p.direction.copy(dir);p.sent=true;}
      const fan=p.spread*p.spread,angle=p.angle;
      const speed=4.95+1.45*p.speed+.38*Math.sin(p.start*8);
      side.set(1,0,0).cross(p.direction).normalize();
      across.crossVectors(p.direction,side);
      scratch.copy(p.origin).addScaledVector(p.direction,size*a*speed)
        .addScaledVector(across,size*a*fan*Math.cos(angle)*1.15)
        .addScaledVector(side,size*a*fan*Math.sin(angle)*1.5);
      scratch.y-=size*4.8*a*a;
      if(scratch.y<0){
        if(scratch.y>-.36){impact.add(scratch);hit++;}
        continue;
      }
      positions.setXYZ(n++,scratch.x,scratch.y,scratch.z);
    }
    drops.material.uniforms.resolution.value=height;
    positions.needsUpdate=true;geo.setDrawRange(0,n);
    if(hit)impact.divideScalar(hit);
    rings.forEach((ring,i)=>{
      const drink=i<3;
      const a=drink?t-.15-i*.34:t-4.05-(i-3)*.34;
      ring.visible=a>=0&&a<1.15;
      if(!ring.visible)return;
      if(drink&&t<1.4)ring.position.copy(tip);
      if(!drink&&hit&&a<.21)ring.position.copy(impact);
      ring.position.y=.012;
      ring.scale.setScalar(size*(drink ? 1.14-.65*a:.16+.78*a));
      ring.material.opacity=.78*Math.sin(a*2.73);
    });
  }
  function ripples(ctx,cam){
    const w=ctx.canvas.width,h=ctx.canvas.height;
    const m=new T.Matrix4().copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(water.matrixWorld);
    ctx.save();
    for(const ring of rings){
      if(!ring.visible)continue;
      const p=ring.position.clone().applyMatrix4(m);
      const rx=Math.hypot(m.elements[0],m.elements[8])*w*.5*ring.scale.x/
        Math.max(.1,ring.position.dot(new T.Vector3(m.elements[3],m.elements[7],m.elements[11]))+m.elements[15]);
      ctx.globalAlpha=ring.material.opacity;ctx.lineWidth=Math.max(1.35,w/650);
      ctx.strokeStyle='#daf8f9';ctx.beginPath();
      ctx.ellipse((1+p.x)*w/2,(1-p.y)*h/2,rx,.16*rx,0,.07,Math.PI*1.94);ctx.stroke();
    }
    ctx.restore();
  }


  function hide(){
    fx.visible=false;target=null;pending=false;begin=null;lockedAt=null;
  }
  function step(ready,time,held,mesh,cam){
    if(!ready){hide();return false;}
    if(!held){
      if(lastGood===null||time-lastGood>3000||time<lastGood){
        played=false;lockedAt=time;begin=null;
      }
      lastGood=time;
      lockedAt??=time;
      target=mesh;camera=cam;
    }else{
      target=null;lockedAt=null;pending=false;
    }
    // A tap during the initial delay consumes the automatic spray for this sighting.
    if(!held&&begin===null&&(pending||(!played&&time-lockedAt>=4000))){
      begin=time;played=true;pending=false;
      for(const p of particles)p.sent=false;
    }
    elapsed=begin===null?0:(time-begin)/1000;
    if(elapsed>6.3||elapsed<0)begin=null;
    fx.visible=begin!==null;
    return fx.visible;
  }
  function render(mesh,ctx,cam){
    if(!fx.visible)return;
    water.updateWorldMatrix(true,true);
    fountain(mesh,ctx.canvas.height);
    ripples(ctx,cam);
  }
  return {step,render,hide,get elapsed(){return elapsed;}};
};
