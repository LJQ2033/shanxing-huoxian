// Skeleton coordinates in the unwarped elephant's local frame (+Z forward).
window.rigHillElephant=function(T,mesh){
  const g=mesh.geometry, pos=g.attributes.position, bones=[], rest=[], parent=[], anchors=[];
  const points=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i));
  function joint(name,p,x,y,z){
    const bone=new T.Bone(),id=bones.length;
    bone.name=name;
    (p<0?mesh:bones[p]).add(bone);
    bones.push(bone);parent.push(p);
    const center=new T.Vector3(x,y,z);
    rest.push(center);
    // Transfer local displacements to joints using a compact neighborhood.
    const nearest=points.map((v,i)=>[i,v.distanceToSquared(center)]).sort((a,b)=>a[1]-b[1]).slice(0,24);
    const radius=Math.max(.016,nearest.at(-1)[1]-nearest[0][1]);
    anchors.push(nearest.map(([i,d])=>[i,Math.exp(-2*(d-nearest[0][1])/radius)]));
    return id;
  }
  const body=joint('Body',-1,.22,1.86,-1.66),chest=joint('Chest',body,.32,2.03,.03);
  const head=joint('Head',chest,.42,2.2,.74);
  function chain(name,p,coords){
    return coords.map((c,i)=>p=joint(name+i,p,...c));
  }
  const trunk=chain('Trunk',head,[[.58,1.96,1.63],[.59,1.7,1.84],[.59,1.46,2],[.59,1.22,2.13],[.59,.97,2.2],[.55,.72,2.21],[.51,.49,2.15],[.46,.25,2.08],[.43,.07,2.02]]);
  const ears=[chain('EarL',head,[[-.39,2.52,1],[-.79,2.32,.88],[-.83,1.88,.82]]),
    chain('EarR',head,[[.99,2.53,.91],[1.32,2.32,.39],[1.19,1.83,.18]])];
  const tail=chain('Tail',body,[[.12,2.43,-2.8],[.04,1.92,-2.94],[-.08,1.47,-2.97],[-.19,.99,-2.98]]);
  const legs=[[-.41,-.34,-.12],[.98,.67,.26],[-.31,-2.6,-2.04],[1.01,-1.6,-1.89]].map(([x,z,hip],i)=>
    chain(['FrontL','FrontR','RearL','RearR'][i],i<2?chest:body,[[x*.82+.05,1.79,hip],[x,1.04,(z+hip)/2+(i<2?-.08:.1)],[x,.36,z],[x,.11,z+.04]]));
  const closest=(ids,v)=>ids.reduce((a,b)=>rest[a].distanceToSquared(v)<rest[b].distanceToSquared(v)?a:b);
  function segment(v){
    const {x,y,z}=v;
    if(z<-2.81&&y>.73&&y<2.43&&x<.19&&x>-.4)return closest(tail,v);
    if(z>1.48&&y<1.99&&x>.32&&x<.94)return closest(trunk,v);
    if(y<1.58&&z<1.27){
      const leg=legs[(z<-1.04?2:0)+(x>.23?1:0)];
      if(y<1.15||rest[leg[1]].distanceTo(v)<.74)return closest(leg,v);
    }
    if(y>1.48&&y<2.95&&z<1.06&&z>-.2&&(x>1.02||x<-.54))return closest(ears[+(x>0)],v);
    return z>.62?head:z<-.91?body:chest;
  }
  // Weld only for diffusion. UV seams keep their independent texture coordinates.
  const weld=new Map(),nodes=points.map(v=>{
    const k=v.toArray().map(c=>Math.round(c*10000)).join('/');
    if(!weld.has(k)){
      const w=new Float32Array(bones.length);w[segment(v)]=1;
      weld.set(k,{w,n:new Set()});
    }
    return weld.get(k);
  });
  const ix=g.index.array;
  for(let i=0;i<ix.length;i++){
    const a=nodes[ix[i]],b=nodes[ix[i%3===2?i-2:i+1]];
    a.n.add(b);b.n.add(a);
  }
  for(let step=0;step<5;step++){
    for(const a of weld.values()){
      a.next=a.w.map((v,k)=>{
        let sum=0;for(const b of a.n)sum+=b.w[k];
        return a.n.size ? .48*v+.52*sum/a.n.size:v;
      });
    }
    for(const a of weld.values())a.w=a.next;
  }
  // Barycentric iris centers on this topology, measured on the textured mesh.
  const eyes=[[[1413,.451],[1412,.463],[1411,.086]],[[2384,.512],[2312,.189],[2399,.299]]];
  const pupils=read=>eyes.map(tri=>tri.reduce((p,[i,w])=>p.addScaledVector(read(i),w),new T.Vector3()));
  const sockets=pupils(i=>points[i]);
  const face=[];
  points.forEach((p,i)=>sockets.forEach((c,k)=>{
    const d=p.distanceTo(c);
    // The left brow and nasal bridge form the marked ridge in oblique views.
    const smooth=T.MathUtils.smoothstep;
    const interior=k?1:smooth(p.x,.10,.145)*(1-smooth(p.z,1.858,1.9))*(1-smooth(p.y,2.031,2.075));
    if(d<.345&&interior)face.push([i,k,interior*(1-smooth(d,.095,.345))]);
  }));
  function balanceEyes(){
    const read=i=>new T.Vector3().fromBufferAttribute(pos,i);
    const centers=pupils(read),level=T.MathUtils.lerp(centers[0].y,centers[1].y,.34);
    // Use a common scale inside each eyelid, blend back into the fitted cheek.
    const yaw=Math.atan2(centers[0].z-centers[1].z,centers[1].x-centers[0].x)-.332;
    const vertical=new T.Vector3(0,1,0);
    for(const [i,k,w] of face){
      const c=centers[k],p=read(i);
      const local=points[i].clone().sub(sockets[k]).applyAxisAngle(vertical,yaw);
      local.y*=k?1:1.1;
      local.multiplyScalar(k?1.07:.97).add(c);
      local.y+=level-c.y;
      p.lerp(local,w);
      pos.setXYZ(i,p.x,p.y,p.z);
    }
  }
  const ids=[],weights=[];
  for(const [i,{w}] of nodes.entries()){
    // Do not let knee weights bend the contact patch during stance.
    const v=points[i];
    if(sockets.some(c=>c.distanceToSquared(v)<.018)){ids.push(head,0,0,0);weights.push(1,0,0,0);continue;}
    if(v.y<.15&&v.z<1.27){
      const leg=legs[(v.z<-1?2:0)+(v.x>.23?1:0)];
      ids.push(leg[3],0,0,0);weights.push(1,0,0,0);continue;
    }
    // Keep the entire lower trunk cross-section together when it curls up.
    if(v.z>1.49&&v.y<1.09){
      const u=T.MathUtils.clamp(8-(v.y-.045)*4,3,8),k=Math.floor(u);
      ids.push(trunk[k],trunk[Math.min(k+1,8)],0,0);
      weights.push(1-u+k,u-k,0,0);continue;
    }
    const best=bones.map((_,i)=>i).sort((a,b)=>w[b]-w[a]).slice(0,4);
    const sum=best.reduce((s,i)=>s+w[i],0);
    ids.push(...best);weights.push(...best.map(i=>w[i]/sum));
  }
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  const skeleton=new T.Skeleton(bones),base=bones.map(()=>new T.Vector3());
  mesh.bind(skeleton,new T.Matrix4());
  mesh.frustumCulled=false;
  const lines=new T.BufferAttribute(new Float32Array((bones.length-1)*6),3);
  const debug=new T.LineSegments(new T.BufferGeometry().setAttribute('position',lines),
    new T.LineBasicMaterial({color:0x81ffff,depthTest:false,depthWrite:false,transparent:true}));
  debug.renderOrder=99;debug.frustumCulled=false;debug.visible=false;mesh.add(debug);
  const forward=new T.Vector3(),right=new T.Vector3();
  function rebind(){
    const delta=new T.Vector3();
    const centers=anchors.map((samples,k)=>{
      const shift=new T.Vector3();let sum=0;
      for(const [i,w] of samples){
        shift.addScaledVector(delta.fromBufferAttribute(pos,i).sub(points[i]),w);sum+=w;
      }
      return shift.divideScalar(sum).add(rest[k]);
    });
    for(let k=5;k<=8;k++){
      const c=centers[trunk[k]],lo=new T.Vector3(Infinity,Infinity,Infinity),hi=lo.clone().negate();
      points.forEach((v,i)=>{
        if(v.z>1.5&&Math.abs(v.y-(.045+(8-k)*.25))<.145){
          delta.fromBufferAttribute(pos,i);lo.min(delta);hi.max(delta);
        }
      });
      if(isFinite(lo.x))c.copy(lo).lerp(hi,.5);
      if(k===8)c.y=lo.y;
    }
    // The tusks overlap the middle trunk in height. Bridge that region
    // instead of binding a joint to the outer bounds of both tusks.
    for(let k=3;k<=4;k++)centers[trunk[k]].lerpVectors(centers[trunk[2]],centers[trunk[5]],(k-2)/3);
    forward.copy(centers[legs[0][3]]).add(centers[legs[1][3]])
      .sub(centers[legs[2][3]]).sub(centers[legs[3][3]]);
    forward.y=0;forward.normalize();right.set(forward.z,0,-forward.x);
    bones.forEach((b,i)=>{
      base[i].copy(centers[i]);if(i)base[i].sub(centers[parent[i]]);
      b.position.copy(base[i]);b.rotation.set(0,0,0);b.scale.setScalar(1);
    });
    // Store inverse binds in mesh space even when switching views under a live camera.
    const saved=mesh.matrixWorld.clone();
    mesh.matrixWorld.identity();bones[0].updateMatrixWorld(true);
    skeleton.calculateInverses();mesh.matrixWorld.copy(saved);
  }
  // Stabilize the sole relative to this view's bind pose, in mesh coordinates.
  const target=new T.Vector3(), inv=new T.Quaternion();
  function plant(ankle,dz,lift){
    const path=[];
    target.set(0,lift,dz);
    for(let i=ankle;i>=0;i=parent[i]){
      target.add(base[i]);if(i!==ankle)path.push(i);
    }
    for(let k=path.length-1;k>=0;k--){
      const b=bones[path[k]];
      target.sub(b.position).applyQuaternion(inv.copy(b.quaternion).invert());
    }
    bones[ankle].position.copy(target);
  }
  const tau=2*Math.PI, sin=Math.sin;
  function animate(t,action,show,weight=1){
    bones.forEach((b,i)=>{b.position.copy(base[i]);b.rotation.set(0,0,0);b.scale.setScalar(1);});
    const walk=action==='walk', active=action!=='still';
    if(active){
      const phase=t/2.8,breath=sin(tau*t/4.2);
      bones[chest].rotation.x=.012*breath;
      bones[head].rotation.x=.018*sin(tau*t/4.2-.7);
      const flap=Math.pow(.5+.5*sin(tau*t/3.3),4);
      ears.forEach((ear,i)=>ear.forEach((j,k)=>{
        bones[j].rotation.y=(i?1:-1)*(.018+.18*flap)*(1-k*.28);
      }));
      trunk.forEach((j,k)=>{
        bones[j].rotation.x=(walk ? .044:.012)*sin(tau*phase-.33*k);
        bones[j].rotation.z=.009*sin(tau*phase-.25*k);
      });
      tail.forEach((j,k)=>bones[j].rotation.z=.09*sin(tau*phase-.5*k));
      if(walk){
        // Four-beat lateral sequence. Longer stance than swing, level soles.
        const bob=.026*sin(phase*tau*2);
        bones[body].position.y+=bob;
        legs.forEach(([upper,lower,ankle,foot],i)=>{
          const f=(phase+[.77,.27,0,.5][i])%1;
          const u=Math.max(0,(f-.63)/.37),lift=sin(Math.PI*u)**2;
          const stride=f<.63 ? .5-f/.63:-.5+u*u*(3-2*u);
          const bend=(i<2?-1:1)*.21*lift;
          bones[upper].rotation.x=-.28*stride+bend;
          bones[lower].rotation.x=-2*bend;
          bones[ankle].rotation.x=.28*stride+bend-(i<2?bones[chest].rotation.x:0);
          plant(ankle,.41*stride,.113*lift);
          bones[foot].rotation.x=.09*sin(tau*u);
        });
      }
    }
    if(action==='idle')for(const [, ,ankle] of legs){
      plant(ankle,0,0);
      bones[ankle].rotation.x=parent[parent[parent[ankle]]]===chest?-bones[chest].rotation.x:0;
    }
    if(action==='spray'){
      const ramp=(a,b)=>T.MathUtils.smoothstep(t,a,b);
      const drink=ramp(0,.45)*(1-ramp(1.2,1.85));
      const up=ramp(1.15,2.75)*(1-ramp(4.35,6.25));
      bones[head].rotation.x+=.055*drink-.105*up;
      // Specify absolute tangents in the fitted animal's sagittal plane.
      // Convert to relative joint rotations so side errors cannot accumulate.
      const angles=[.54,.46,.62,1.14,1.8,2.47,3.01,3.33];
      const prev=new T.Quaternion(),q=new T.Quaternion(),bend=new T.Quaternion();
      const seg=new T.Vector3(),flat=new T.Vector3();
      trunk.forEach((j,k)=>{
        bones[j].position.y-=.003*drink;
        // Ease the lower trunk toward the body axis while dipping.
        if(k>=4)bones[j].position.addScaledVector(right,-.45*base[j].dot(right)*drink);
        if(k>=3)bones[j].scale.setScalar(1-.088*up);
        if(k===8)return;
        seg.copy(base[trunk[k+1]]).normalize();
        flat.copy(seg).addScaledVector(right,-seg.dot(right)).normalize();
        const initial=Math.atan2(flat.dot(forward),-flat.y);
        q.identity().slerp(bend.setFromUnitVectors(seg,flat),up)
          .premultiply(bend.setFromAxisAngle(right,(initial-angles[k])*up));
        bones[j].quaternion.copy(prev).invert().multiply(q);
        prev.copy(q);
      });
      for(const [, ,ankle] of legs)plant(ankle,0,0);
    }
    if(weight<1)bones.forEach((b,i)=>{
      b.position.lerp(base[i],1-weight);
      b.rotation.set(b.rotation.x*weight,b.rotation.y*weight,b.rotation.z*weight);
    });
    debug.visible=show;
    if(show){
      const local=[];
      bones.forEach((b,i)=>{
        b.updateMatrix();local[i]=i?new T.Matrix4().multiplyMatrices(local[parent[i]],b.matrix):b.matrix;
        if(i)for(let j=0;j<2;j++){
          const a=local[j?i:parent[i]].elements;
          lines.setXYZ(2*i-2+j,a[12],a[13],a[14]);
        }
      });
      lines.needsUpdate=true;
    }
  }
  return {animate,rebind,balanceEyes};
};
