// Project a local reference contour into the current frame. Keep artistic pose
// and tracking independent: live edge measurements never deform the model.
window.createRockOverlay = function(T) {
  const probe=document.createElement('canvas');
  const read=probe.getContext('2d',{alpha:false,willReadFrequently:true});
  const cap=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{ x=cap(x);return x*x*(3-2*x); };
  let previous='', offsets=[], last=-Infinity, reliable=true;
  const inverse=h=>new T.Matrix3().set(...h).invert().transpose().toArray();
  const project=(h,[x,y])=>{
    const z=h[6]*x+h[7]*y+h[8];
    return [(h[0]*x+h[1]*y+h[2])/z,(h[3]*x+h[4]*y+h[5])/z];
  };
  function measure(ctx,points,normals,unit,archStart,rockStart,rockEnd,dir) {
    const {width:w,height:h}=ctx.canvas;
    const k=Math.min(1,480/w);
    const pw=Math.round(w*k),ph=Math.round(h*k);
    if(probe.width!==pw||probe.height!==ph){probe.width=pw;probe.height=ph;}
    read.drawImage(ctx.canvas,0,0,probe.width,probe.height);
    const pixels=read.getImageData(0,0,probe.width,probe.height).data;
    function gray(x,y) {
      const i=4*(Math.round(x)+Math.round(y)*probe.width);
      return .299*pixels[i]+.587*pixels[i+1]+.114*pixels[i+2];
    }
    let valid=0,strong=0, local=0,localStrong=0, pillar=0,pillarStrong=0;
    const candidate=points.map(([x,y],i)=>{
      x*=k;y*=k;
      if(x<10||y<10||x>=probe.width-10||y>=probe.height-10)return 0;
      valid++;
      const [u,v]=normals[i];
      let best=0,shift=0;
      for(let j=-4;j<=4;j++){
        const ax=x+(j+2)*u,ay=y+(j+2)*v,bx=x+(j-2)*u,by=y+(j-2)*v;
        let contrast=Math.abs(gray(ax,ay)-gray(bx,by));
        if(i<rockStart){
          // Stay close to the softened silhouette, including foliage.
          if(Math.abs(j)>2 || j*v < -0.5)continue;
          const delta=t=>gray(ax-t*v,ay+t*u)-gray(bx-t*v,by+t*u);
          contrast=Math.min(contrast,Math.abs((delta(-3)+delta(0)+delta(3))/3));
        }
        const merit=contrast-2*j*j;
        if(merit>best){best=merit;shift=j;}
      }
      if(best>12)strong++;
      if(i>=rockStart&&i<rockEnd){pillar++;if(best>12)pillarStrong++;}
      if(i>=archStart){local++;if(best>12)localStrong++;}
      if(i<rockStart){
        // Sample just inside the skyline. Only broad, bright gaps warrant
        // extra inset. Ignore individual pinholes between branches.
        const sky=(x,y)=>{
          if(x<0||y<0||x>=probe.width-1||y>=probe.height-1)return false;
          const n=4*(Math.round(x)+Math.round(y)*probe.width);
          return pixels[n+2]>145 && pixels[n+2]+12>=pixels[n] && pixels[n+1]>140;
        };
        let gaps=0;
        const depth=Math.min(14,rockStart*.10);
        for(let t=-4;t<=4;t+=2){
          for(let j=0;j<depth;j+=2){
            if(sky(x+j*u*dir-t*v,y+j*v*dir+t*u))gaps++;
          }
        }
        const extra=depth*ease((gaps-2)/(depth*1.25))*ease((rockStart-1-i)/6);
        return dir*extra/(k*unit);
      }
      return best>16?shift/(k*unit):0;
    });
    // Estimate residuals in reference units. No lag on the underlying camera motion.
    for(let i=0;i<points.length;i++){
      let sum=0,weight=0;
      const radius=i<rockStart?9:4;
      for(let j=Math.max(0,i-radius);j<=Math.min(i+radius,points.length-1);j++){
        if((i<rockStart)!==(j<rockStart))continue;
        const q=radius+1-Math.abs(i-j);sum+=candidate[j]*q;weight+=q;
      }
      const target=sum/weight*(i<rockStart?ease((rockStart-1-i)/8):1);
      offsets[i]=.68*(offsets[i]??target)+.32*target;
    }
    return valid>=14 && strong/valid>.09 && (pillar<10 || pillarStrong/pillar>.12) && (local<10 || localStrong/local>.10);
  }
  function place(anchor,cam,entry,H,w,h) {
    // Unit model -> normalized reference photo -> screen -> Three camera rays.
    const {f,width,height}=entry;
    const A=composeHomographies(H,[f/width,0,-.5,0,-f/height,-.5,0,0,-1]);
    const focal=h/(2*Math.tan(T.MathUtils.degToRad(cam.fov/2)));
    const a=[0,1,2].map(i=>(A[i]-w*.5*A[i+6])/focal);
    const b=[0,1,2].map(i=>(h*.5*A[i+6]-A[i+3])/focal);
    const z=H[8]+.5*(H[6]+H[7]);
    const view=new T.Matrix4().set(...a,0,...b,0,-A[6],-A[7],-A[8],0,0,0,0,z);
    view.multiplyScalar(1/z);
    anchor.matrix.copy(view).multiply(new T.Matrix4().set(...entry.matrix));
    anchor.matrixWorldNeedsUpdate=true;
  }
  // Approximate a moving view by a similarity at the cave: keep the
  // screen position, zoom and roll, discard shear and perspective stretch.
  // Smooth at the cave pivot, not the image origin. Preserve the calibrated
  // 3D orientation and keep high-amplitude camera motion responsive.
  let filtered=null,farLock=null,stillPivot=null;
  function resetLock(){
    farLock=null;stillPivot=null;filtered=null;previous='';last=-Infinity;
  }
  // Lock the elephant in reference space. Only camera motion belongs
  // in the screen transform; a new photo has a different roll origin.
  function liveProjection(entry,key,rigid,w,displayScale,H,now){
    const {matrix:m,f,width,height}=entry;
    const z=-(m[10]*1.325+m[11]);
    const pivot=[.5+f*(m[2]*1.325+m[3])/(width*z),
                 .5-f*(m[6]*1.325+m[7])/(height*z)];
    let [u,v]=project(rigid,pivot);
    // Compare against the last displayed position, not the last input:
    // many small steps in a deliberate pan must still add up.
    if(stillPivot&&stillPivot.scale===displayScale&&Math.hypot(u-stillPivot.u,v-stillPivot.v)<w*.00034){
      u=stillPivot.u;v=stillPivot.v;
    }else stillPivot={u,v,scale:displayScale};
    const angle=Math.atan2(rigid[3],rigid[0]);
    if(!farLock)farLock={entry,key,rigid,u,v,displayScale,source:key,zero:angle,roll:0};
    const lock=farLock;
    if(lock.source!==key){
      lock.source=key;
      lock.zero=angle-lock.roll;
    }
    const delta=angle-lock.zero-lock.roll;
    const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
    if(Math.abs(turn)>.0012)lock.roll+=turn;
    const ratio=displayScale/lock.displayScale;
    const c=ratio*Math.cos(lock.roll),s=ratio*Math.sin(lock.roll);
    const move=[c,-s,u-c*lock.u+s*lock.v,s,c,v-s*lock.u-c*lock.v,0,0,1];
    const fallback=composeHomographies(move,lock.rigid);
    // A homography is only meaningful in the photo that produced it.
    // Retain the original model pose across reference switches.
    if(!H||key!==lock.key)return fallback;
    // Separate the fast filtered pivot/roll from the slower perspective
    // residual. Normalize at the cave so filtering cannot move the anchor.
    const raw=follow(entry,H,null);
    const local=composeHomographies(inverse(raw),H);
    const denom=local[6]*pivot[0]+local[7]*pivot[1]+local[8];
    const candidate=local.map(x=>x/denom);
    const probes=[[0,0],[1,0],[1,1],[0,1]];
    const displacement=(a,b)=>Math.max(...probes.map(pt=>{
      const [x,y]=project(a,pt),[r,t]=project(b,pt);
      return Math.hypot(x-r,(y-t)*height/width);
    }));
    const identity=[1,0,0,0,1,0,0,0,1];
    const valid=probes.every(([x,y])=>candidate[6]*x+candidate[7]*y+candidate[8]>.55)
      &&displacement(candidate,identity)<.32;
    const scale=Math.hypot(rigid[0],rigid[3])/(ratio*Math.hypot(lock.rigid[0],lock.rigid[3]));
    if(valid&&scale>.65&&scale<1.55){
      if(!lock.shape){lock.shape=candidate;lock.zoom=scale;}
      const dt=Math.max(0,Math.min(100,now-lock.time||0));
      const diff=displacement(candidate,lock.shape);
      const gain=1-Math.exp(-dt/(110-84*ease(diff/.045)));
      if(diff>.001)lock.shape=lock.shape.map((v,i)=>v+gain*(candidate[i]-v));
      if(Math.abs(scale-lock.zoom)>.004)lock.zoom+=gain*(scale-lock.zoom);
    }
    lock.time=now;
    if(!lock.shape)return fallback;
    const zoom=lock.zoom;
    const centered=[zoom,0,u*(1-zoom),0,zoom,v*(1-zoom),0,0,1];
    return composeHomographies(centered,composeHomographies(fallback,lock.shape));
  }
  function stabilize(id,now,width,u,v,c,s){
    const p=filtered,dt=now-(p?.time??now);
    let roll=Math.atan2(s,c),zoom=Math.log(Math.hypot(c,s));
    if(p&&p.id===id&&dt>0&&dt<160){
      const dx=u-p.u,dy=v-p.v,dz=zoom-p.zoom;
      const dr=Math.atan2(Math.sin(roll-p.roll),Math.cos(roll-p.roll));
      // Time constants in ms. Bypass smoothing on a clear change of pose.
      const gain=(error,threshold,tau)=>1-Math.exp(-dt/tau)*(1-ease(error/threshold));
      const moving=id.includes('/camera/');
      const pan=moving?gain(Math.hypot(dx,dy),width*.002,32):gain(Math.hypot(dx,dy),width*.0045,40);
      u=p.u+pan*dx;v=p.v+pan*dy;
      roll=p.roll+gain(Math.abs(dr),moving ? .005 : .019,moving?48:85)*dr;
      zoom=p.zoom+gain(Math.abs(dz),.021,75)*dz;
    }
    filtered={id,time:now,u,v,roll,zoom};
    const scale=Math.exp(zoom);
    return [u,v,scale*Math.cos(roll),scale*Math.sin(roll)];
  }
  function follow(entry,H,id,now,width){
    const {matrix:m,f,width:w,height:h}=entry;
    const z=-(m[10]*1.325+m[11]);
    const x=.5+f*(m[2]*1.325+m[3])/(w*z);
    const y=.5-f*(m[6]*1.325+m[7])/(h*z);
    const q=H[6]*x+H[7]*y+H[8];
    let u=(H[0]*x+H[1]*y+H[2])/q,v=(H[3]*x+H[4]*y+H[5])/q;
    const xx=(H[0]-u*H[6])/(q*w),xy=(H[1]-u*H[7])/(q*h);
    const yx=(H[3]-v*H[6])/(q*w),yy=(H[4]-v*H[7])/(q*h);
    const det=xx*yy-xy*yx;
    if(!(q>1e-6&&det>1e-10)||xx*xx+xy*xy+yx*yx+yy*yy>4*det)return null;
    let c=(xx+yy)/2,s=(yx-xy)/2;
    if(id)[u,v,c,s]=stabilize(id,now,width,u,v,c,s);
    const M=[c*w,-s*h,u-c*w*x+s*h*y,s*w,c*h,v-s*w*x-c*h*y,0,0,1];
    return M.every(Number.isFinite)?M:null;
  }
  // The rear is an artistic continuation, never evidence for a camera lock.
  // Project the selected mesh once per pose change, not once per video frame.
  let cached;
  function bounds(pose,mesh){
    if(!mesh)return null;
    mesh.updateMatrix();
    if(cached?.pose===pose && cached.mesh===mesh && cached.local.equals(mesh.matrix))return cached;
    const view=new T.Matrix4().set(...pose.matrix).multiply(mesh.matrix);
    const attr=mesh.geometry.attributes.position,p=new T.Vector3();
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(let i=0;i<attr.count;i++){
      p.fromBufferAttribute(attr,i).applyMatrix4(view);
      if(p.z>=-.001)continue;
      const x=pose.width/2-pose.f*p.x/p.z,y=pose.height/2+pose.f*p.y/p.z;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    cached={pose,mesh,local:mesh.matrix.clone(),left,right,top,bottom};
    return cached;
  }
  function rear(ctx,points,entry,mesh,paths,rigid,progress,alpha){
    const b=bounds(entry,mesh);
    if(!b || !(b.right>b.left))return;
    const ridge=paths[0],dir=ridge[0][0]>ridge.at(-1)[0]?1:-1;
    const w=b.right-b.left,h=b.bottom-b.top,edge=dir>0?b.right:b.left;
    const limit=edge-dir*.39*w;
    let cut=0;
    while(cut<ridge.length-2 && dir*(ridge[cut][0]*entry.width-limit)>0)cut++;
    // Join at a nearby crest instead of drawing a notch at the seam.
    const maxJoin=Math.min(ridge.length-2,cut+Math.floor(ridge.length*.1));
    for(let j=cut+1;j<=maxJoin;j++)if(points[j][1]<points[cut][1])cut=j;
    const start=points[cut],back=project(inverse(rigid),start);
    const X=back[0]*entry.width,Y=back[1]*entry.height;
    const span=dir*(edge-X);
    if(!(span>.12*w && span<.85*w && Y<b.bottom-.3*h))return;
    points.splice(0,cut);
    if(!progress)return;
    const at=(x,y)=>project(rigid,[x/entry.width,y/entry.height]);
    const crest=Math.max(Y-.14*h,Math.min(Y-.012*h,b.top-.035*h));
    const end=at(edge-dir*.115*w,b.bottom-.032*h);
    const mid=at(edge+dir*.035*w,b.top+.42*h);
    const segments=[
      [start,at(X+dir*span*.47,crest-.025*h),at(edge+dir*.024*w,crest),mid],
      [mid,at(edge+dir*.05*w,b.top+.70*h),at(edge-dir*.045*w,b.bottom-.16*h),end]
    ];
    const line=new Path2D();line.moveTo(...start);
    for(let i=1;i<=80;i++){
      const t=Math.min(i/80,progress)*2,k=t>1?1:0,u=t-k,v=1-u;
      const [a,b,c,d]=segments[k];
      const coord=j=>v*v*v*a[j]+3*v*v*u*b[j]+3*v*u*u*c[j]+u*u*u*d[j];
      line.lineTo(coord(0),coord(1));
      if(i/80>=progress)break;
    }
    ctx.save();ctx.lineCap=ctx.lineJoin='round';ctx.globalAlpha=alpha;
    const tint=ctx.createLinearGradient(...start,...end);
    tint.addColorStop(0,'#ffdf91');tint.addColorStop(.76,'#ffdf91ed');tint.addColorStop(1,'#ffdf9100');
    ctx.shadowColor='#412607';ctx.shadowBlur=4;ctx.lineWidth=Math.max(1.7,ctx.canvas.width/465);
    ctx.strokeStyle=tint;ctx.stroke(line);
    ctx.restore();
  }

  // Smooth the original skyline in photo space, then inset it a few pixels
  // along its inward normal. Taper to zero at the trunk junction.
  const softened=new WeakMap();
  function silhouette(paths,pose){
    if(softened.has(paths))return softened.get(paths);
    const ridge=paths[0],last=ridge.length-1;
    const aspect=pose.height/pose.width;
    const dir=Math.sign(ridge[0][0]-ridge[last][0]);
    const radius=Math.max(3,Math.round(last*.14));
    const smooth=ridge.map((point,i)=>{
      let x=0,y=0,total=0;
      for(let j=Math.max(0,i-radius);j<=Math.min(last,i+radius);j++){
        const weight=Math.exp(-3*((j-i)/radius)**2);
        x+=weight*ridge[j][0];y+=weight*ridge[j][1];total+=weight;
      }
      const mix=ease(Math.min(i,last-i)/radius);
      return [point[0]+mix*(x/total-point[0]),point[1]+mix*(y/total-point[1])];
    });
    const inset=Math.min(.014,Math.abs(ridge[0][0]-ridge[last][0])*.027);
    const line=smooth.map(([x,y],i)=>{
      const a=smooth[Math.max(0,i-2)],b=smooth[Math.min(last,i+2)];
      const dx=(b[0]-a[0])*dir,dy=(b[1]-a[1])*aspect*dir;
      const move=inset*ease((last-i)/radius)/(Math.hypot(dx,dy)||1);
      return [x+move*dy,y-move*dx/aspect];
    });
    const result=[line,...paths.slice(1)];
    softened.set(paths,result);
    return result;
  }

  function update(ctx,ref,matrix,isLive,now,seconds,mode,mesh,displayScale=1){
    const key=ref?.image?.split('/').pop();
    const pose=window.rockBank[key]||window.photoPoses?.[key];
    const original=pose?.paths||window.outlineGuides?.[key];
    const paths=original&&pose?silhouette(original,pose):original;
    const entry=paths&&pose;
    if(mode==='original'){filtered=null;return null;}

    const lost={reliable:false,reveal:0};
    if(!pose){filtered=null;return mode==='shape'?lost:null;}
    if(mesh?.userData?.fitPose?.(isLive&&farLock?farLock.entry:pose)===false)return lost;
    const H=isLive&&ref.transform?composeHomographies(matrix,inverse(ref.transform)):matrix;
    const motionId=isLive?'camera':ref.replay?ref.video||'replay':null;
    const streamId=motionId&&[key,motionId,ctx.canvas.width,ctx.canvas.height].join('/');
    if(!streamId)filtered=null;
    const rigid=(isLive||ref.replay||ref.upload)?follow(pose,H,streamId,now,ctx.canvas.width):H;
    if(!rigid){filtered=null;return lost;}
    // Use the same locked projection for the art contour and the mesh.
    // Edge evidence still comes exclusively from the independent rock paths.
    let lockedH;
    const projection=()=>isLive
      ?(lockedH??=liveProjection(pose,key,rigid,ctx.canvas.width,displayScale,mesh?.name==='hill'?H:null,now)):rigid;
    const placeModel=(anchor,cam)=>{
      const transform=projection();
      place(anchor,cam,isLive?farLock.entry:pose,transform,ctx.canvas.width,ctx.canvas.height);
    };
    if(!entry)return mode==='shape'?{reliable:true,reveal:ease(seconds/.65),place:placeModel}:null;
    const id=key+'/'+!!ref.upload+'/'+isLive+'/'+ctx.canvas.width+'/'+ctx.canvas.height;
    if(previous!==id||now-last>500){previous=id;offsets=[];last=-Infinity;}
    // Keep the existing visibility checks. Between probes there is no
    // need to project contour points once the reveal has finished.
    if(mode==='shape'&&seconds>=5&&now-last<40){
      const visible=reliable||(!entry.paths&&!isLive&&!ref.upload);
      if(!visible)filtered=null;
      return {reliable:visible,reveal:1,place:placeModel};
    }
    const unit=Math.max(.2,Math.hypot(H[0],H[3])/entry.width);
    const points=paths.flat().map(p=>project(H,p));
    if(points.some(p=>!p.every(Number.isFinite)))return lost;
    const normals=points.map((_,i)=>{
      const a=points[Math.max(0,i-2)],b=points[Math.min(i+2,points.length-1)];
      const x=b[1]-a[1],y=a[0]-b[0],d=Math.hypot(x,y)||1;
      return [x/d,y/d];
    });
    if(now-last>=40){reliable=measure(ctx,points,normals,unit,points.length-paths[3].length,paths[0].length,paths[0].length+paths[1].length,Math.sign(paths[0][0][0]-paths[0].at(-1)[0]));last=now;}
    const visible=reliable||(!entry.paths&&!isLive&&!ref.upload);
    if(!visible)filtered=null;
    const mist=!!mesh?.material.userData.mist;
    const reveal=mist?Math.max(0,Math.min(1,(seconds-1.38)/3.6)):mode==='shape'?ease((seconds-2.1)/1.55):0;
    const alpha=mist ? .68*(1-ease((seconds-1.85)/1.9)):1-ease((seconds-2.4)/1.2);
    if(visible&&(mode==='outline'||alpha>.001)){
      const path=new Path2D(),length=[0];
      const locked=isLive&&farLock;
      const profile=mesh?.name==='hill'&&window.hillProfile?.(locked?locked.key:key,locked?locked.entry:pose);
      if(profile){
        const transform=mode==='shape'||locked?projection():rigid;
        const lines=window.hillBodyLines?.[locked?locked.key:key];
        const front=lines?lines[0].concat(profile[0].slice(lines[0].length)):profile[0];
        const rearPath=lines?lines[1]:profile[1];
        points.length=0;
        for(const pt of front)points.push(project(transform,pt));
        for(let i=rearPath.length-2;i>=0;i--)points.push(project(transform,rearPath[i]));
      }else{
        for(let i=0;i<points.length;i++){
          const p=points[i],d=(offsets[i]||0)*unit;
          p[0]+=d*normals[i][0];p[1]+=d*normals[i][1];
        }
        // Round the join without moving the cave or the waterline.
        const joint=paths[0].length-1;
        const r=Math.min(5,Math.floor(paths[1].length/3),joint);
        const a=points[joint-r],b=points[joint],c=points[joint+r];
        for(let j=1;j<2*r;j++){
          const t=j/(2*r),u=1-t;
          points[joint-r+j]=a.map((v,k)=>u*u*v+2*t*u*b[k]+t*t*c[k]);
        }
        rear(ctx,points,entry,mesh,paths,rigid,ease((seconds-.12)/1.55),mode==='outline'?1:alpha);
      }
      for(let i=0;i<points.length;i++){
        const p=points[i];
        if(!i)path.moveTo(...p);
        else{
          path.lineTo(...p);
          length.push(length[i-1]+Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1]));
        }
      }
      const progress=ease((seconds-.08)/2.02),end=length.at(-1)*progress;
      ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
      ctx.setLineDash([end,length.at(-1)+4]);ctx.globalAlpha=mode==='outline'?1:alpha;
      ctx.lineWidth=Math.max(1.75,ctx.canvas.width/430);
      ctx.shadowColor=mist?'#233932':'#452a0b';ctx.shadowBlur=4;ctx.strokeStyle=mist?'#b6cdc1':'#ffdc81';ctx.stroke(path);
      ctx.lineWidth*=.38;ctx.shadowBlur=7;ctx.shadowColor=mist?'#cbded8':'#ffe296';ctx.strokeStyle=mist?'#edf6ee':'#fff5cb';ctx.stroke(path);
      if(progress>0&&progress<1){
        const k=length.findIndex(d=>d>=end);
        ctx.fillStyle=mist?'#edf6ee':'#fff8da';ctx.beginPath();ctx.arc(...points[k],3.3,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    }
    return {reliable:visible,reveal,place:placeModel};
  }
  return {update,resetLock};
};
