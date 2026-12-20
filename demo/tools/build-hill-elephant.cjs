// Run with node demo/tools/build-hill-elephant.cjs. No external packages.
const fs=require('node:fs'),path=require('node:path'),T=require('../vendor/three.min.js');
const dir=path.resolve(__dirname,'../spots/xiangbishan/animation');
global.window={};
for(const f of ['rock-bank','photo-poses','hill-profiles'])require(path.join(dir,f+'.js'));
const source=new T.BufferGeometryLoader().parse(require(path.join(dir,'hunyuan.geometry.json')));
const data=source.attributes.position.array, chunks=[];
for(const [name,p] of Object.entries({...window.photoPoses,...window.rockBank})){
  const target=fit(T,source,p,window.hillProfile(name,p));
  const xyz=target.attributes.position.array;
  const record=Buffer.alloc(32+2*data.length);
  if(Buffer.byteLength(name)>=32)throw Error(name);
  record.write(name);
  for(let i=0;i<data.length;i++){
    const delta=Math.round((xyz[i]-data[i])*4096);
    if(!Number.isFinite(delta)||Math.abs(delta)>32767)throw Error(name+' invalid morph');
    record.writeInt16LE(delta,32+i*2);
  }
  chunks.push(record);
}
fs.writeFileSync(path.join(dir,'hill-morphs.bin'),Buffer.concat(chunks));
console.log(chunks.length,'views,',source.attributes.position.count,'vertices each');

// Build camera-specific morphs for the existing Hunyuan mesh. Coordinates
// for the fitting cage are in projected elephant heights, nose on the left.
function fit(T,base,p,profile) {
  const geo=base.clone(),pos=geo.attributes.position,idx=geo.index.array;
  const view=new T.Matrix4().set(...p.matrix),inv=view.clone().invert();
  const [outline,body,[turn,tip,inner,leg]]=profile;
  const dir=Math.sign(outline[0][0]-outline[turn][0]);
  const vertices=Array.from({length:pos.count},(_,i)=>{
    const v=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(view);
    return [dir*(p.width/2-p.f*v.x/v.z),p.height/2+p.f*v.y/v.z,v.z];
  });
  const x0=Math.min(...vertices.map(v=>v[0])),y0=Math.max(...vertices.map(v=>v[1]));
  const h=y0-Math.min(...vertices.map(v=>v[1]));
  const pts=vertices.map(([x,y])=>[(x-x0)/h,(y0-y)/h]), w=Math.max(...pts.map(v=>v[0]));
  const [front,rear]=[outline,body].map(line=>line.map(([x,y])=>[(dir*x*p.width-x0)/h,(y0-y*p.height)/h]));
  const outer=front.slice(0,tip+1),arch=front.slice(inner,leg+1);
  const floor=(front[tip][1]+front.at(-1)[1]+arch.at(-1)[1])/3;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), mix=(a,b,t)=>a+(b-a)*t;
  // Intersect a line with the projected triangles and merge overlapping spans.
  function cut(x,y,c,s) {
    const uv=pts.map(([a,b])=>[(a-x)*c+(b-y)*s,(b-y)*c-(a-x)*s]);
    const spans=[];
    for(let i=0;i<idx.length;i+=3) {
      let lo=Infinity,hi=-Infinity;
      for(let j=0;j<3;j++) {
        const [a,b]=uv[idx[i+j]], [d,e]=uv[idx[i+(j+1)%3]];
        if((b>0)===(e>0))continue;
        const t=a+(d-a)*b/(b-e);
        lo=Math.min(lo,t);hi=Math.max(hi,t);
      }
      if(hi>=lo)spans.push([lo,hi]);
    }
    const result=[];
    for(const span of spans.sort((a,b)=>a[0]-b[0])){
      const last=result.at(-1);
      if(last&&span[0]<last[1]+.004)last[1]=Math.max(last[1],span[1]);
      else result.push(span);
    }
    return result;
  }
  function sample(path,axis,x){
    let best=Infinity,v;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],t=clamp((x-a[axis])/(b[axis]-a[axis]||1e-9),0,1);
      const d=Math.abs(mix(a[axis],b[axis],t)-x);
      if(d<best){best=d;v=mix(a[1-axis],b[1-axis],t);}
    }
    return v;
  }
  const row=cut(0,.115,1,0),cx=(row[0][1]+row[1][0])/2;
  const ax=(arch[0][0]+arch.at(-1)[0])/2, ah=Math.max(...arch.map(v=>v[1]))-floor;
  const handles=[];
  const pin=(x,y,u,v)=>handles.push([x,y,u-x,v-y]);
  const cy=.125,ay=floor+.29*ah;
  for(let i=0;i<=16;i++){
    const angle=Math.PI*(1-i/16)+.45*(1-i/8),c=Math.cos(angle),s=Math.sin(angle);
    const r=cut(cx,cy,c,s).find(a=>a[0]>0)?.[0];
    if(!r||r>.73)continue;
    const target=arch.map(([a,b])=>[(a-ax)*c+(b-ay)*s,(b-ay)*c-(a-ax)*s]);
    let q=Infinity;
    for(let j=1;j<target.length;j++){
      const [a,b]=target[j-1],[d,e]=target[j];
      if((b>0)===(e>0))continue;
      const t=a+(d-a)*b/(b-e);
      if(t>0)q=Math.min(q,t+.009);
    }
    if(!Number.isFinite(q))continue;
    pin(cx+r*c,cy+r*s,ax+q*c,ay+q*s);
  }
  for(const i of [0,1]){
    const x=row[i][1-i],y=cut(x+(i?.023:-.023),0,0,1)[0]?.[0];
    if(y!==undefined&&y<.16)pin(x+(i?.023:-.023),y,arch.at(-i)[0]+(i?.018:-.018),floor+.01);
  }
  // Form a cage around the visible outline. Work from the hand-drawn
  // profile in the reference camera, not from individual tree tops.
  const left=Math.min(...front.map(v=>v[0])),right=Math.max(...rear.map(v=>v[0]));
  const crest=Math.max(...rear.map(v=>v[1]))-floor;
  const backFloor=Math.min(...rear.map(v=>v[1]));
  const toe=arch.at(-1)[0], foot=front.at(-1)[0];
  const hip=rear.filter(v=>v[1]<backFloor+.06*crest && v[0]>left+.69*(right-left));
  const backFoot=Math.min(...hip.map(v=>v[0]));
  const heel=Math.max(...hip.map(v=>v[0]));
  // Use the body width at the waterline to preserve the leg spacing.
  const rearX=(x)=>ax+(right-ax)*(x-cx)/(w-cx);
  for(const y of [.075,.14,.23,.32,.40,.47]){
    const x=cut(0,y,1,0)[0][0];
    if(x>cx)continue;
    const v=floor+crest*(y-.054)/.946;
    const u=sample(outer,1,v);
    pin(x,y,u+.004+(y<.12?.015:0),v);
  }
  // Diagonal correspondence from brow into back. The crown of the head
  // moves inward with the ridge, without changing the animal's depth.
  const rim=[...outer.slice().reverse(),...rear.slice(1)];
  const X=w*.51,Y=.43,U=left+.51*(right-left),V=floor+.43*crest;
  for(let i=0;i<=36;i++){
    const a=Math.PI*(1-i/36),c=Math.cos(a),s=Math.sin(a);
    const r=cut(X,Y,c,s).at(-1)?.[1];
    if(!(r>0))continue;
    const C=c*(right-left)/w,S=s*crest;
    const ray=rim.map(([x,y])=>[((x-U)*C+(y-V)*S)/(C*C+S*S),(y-V)*C-(x-U)*S]);
    let q=0;
    for(let j=1;j<ray.length;j++){
      const [a,b]=ray[j-1],[d,e]=ray[j];
      if((b>0)!==(e>0))q=Math.max(q,a+(d-a)*b/(b-e));
    }
    if(q>0)pin(X+c*r,Y+s*r,U+C*q,V+S*q);
  }
  const footRow=row;
  const near=footRow[1],back=footRow.at(-1);
  if(near!==back){
    pin(near[1],.115,mix(rearX(near[1]),foot,.65),floor+.105*crest);
    pin(back[0],.115,mix(rearX(back[0]),backFoot,.50),backFloor+.113*crest);
    pin(back[1],.115,mix(rearX(back[1]),heel,.7),backFloor+.113*crest);
  }
  pin((near[0]+near[1])/2,.02,(toe+foot)/2,floor+.015*crest);
  pin((back[0]+back[1])/2,.018,(backFoot+heel)/2,backFloor+.013*crest);
  for(const [t,y] of [[.54,.40],[.75,.33],[.96,.23]]){
    pin(w*t,y,rearX(w*t),mix(floor,backFloor,t)+y*crest);
  }
  // A foreshortened view can put the tip above the lowest foot.
  // Attach the lowest projected point of the trunk to its own waterline.
  const end=pts.filter(([x])=>x<cx).sort((a,b)=>a[1]-b[1])[0];
  pin(...end,(front[tip][0]+arch[0][0])*.5,Math.min(...front.slice(tip,inner+1).map(v=>v[1])));
  const transform=spline(handles);
  // The four soles can overlap in projection. Use the undeformed mesh's
  // local height and longitudinal axis to seat each foot independently.
  // Blend out at the ankles, keeping the arch and upper legs unchanged.
  const noseFloor=Math.min(...front.slice(tip,inner+1).map(v=>v[1]));
  const soleFloor=front.at(-1)[1];
  for(let i=0;i<pts.length;i++){
    const [u,raw]=transform(...pts[i]),z=vertices[i][2];
    const height=pos.getY(i),along=pos.getZ(i);
    const level=along>1.3?noseFloor:along<-.95?backFloor:soleFloor;
    const ankle=clamp((height-.06)/.83,0,1);
    const contact=level+Math.max(0,height-.025)*crest*.25;
    const v=mix(contact,raw,ankle*ankle*(3-2*ankle));
    const x=dir*(x0+u*h),y=y0-v*h;
    const a=new T.Vector3((p.width/2-x)*z/p.f,(y-p.height/2)*z/p.f,z).applyMatrix4(inv);
    pos.setXYZ(i,a.x,a.y,a.z);
  }
  return geo;
}

// Regularized thin-plate spline with affine tail. Solve both displacement
// components together. UV splits get identical displacements.
function spline(handles){
  const n=handles.length,k=n+3;
  const radial=r=>r*Math.log(r+1e-12);
  const basis=(x,y)=>[...handles.map(([a,b])=>radial((x-a)**2+(y-b)**2)),1,x,y];
  const m=handles.map(([x,y,u,v],i)=>{
    const row=basis(x,y);row[i]+=.009;return [...row,u,v];
  });
  for(let j=0;j<3;j++)m.push([...handles.map((a,i)=>m[i][n+j]),0,0,0,0,0]);
  for(let i=0;i<k;i++){
    let r=i;
    for(let j=i+1;j<k;j++)if(Math.abs(m[j][i])>Math.abs(m[r][i]))r=j;
    [m[i],m[r]]=[m[r],m[i]];
    const scale=m[i][i];
    if(Math.abs(scale)<1e-10)throw Error('Degenerate cage');
    for(let j=i;j<k+2;j++)m[i][j]/=scale;
    for(let a=0;a<k;a++)if(a!==i){
      const f=m[a][i];
      for(let j=i;j<k+2;j++)m[a][j]-=f*m[i][j];
    }
  }
  return (x,y)=>{
    const weights=basis(x,y);
    for(let i=0;i<k;i++){x+=m[i][k]*weights[i];y+=m[i][k+1]*weights[i];}
    return [x,y];
  };
}
