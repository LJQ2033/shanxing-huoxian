'use strict';
// A compressed pictorial overview of the Li River, independent of geographic navigation.
Tour.overview=world=>{
  const {v,rgb,mix,tone,tau,smooth,clamp,blend,landscape}=Tour;
  const {sin,cos,abs}=Math;
  const {b,rand,karst,tree,pavilion,boat,village,finish}=landscape(world,4747);
  const channel=z=>-39*sin(.030*z+.27)+12*sin(.048*z-1.2);
  const width=z=>23+6*cos(.033*z)+2.9*sin(.075*z);
  const bank=(z,side)=>channel(z)+side*(width(z)+sin(z*.114+side)*2.4+cos(z*.23-1)*1.5);
  const meadow=rgb(0x97a961),stone=rgb(0xbeb590);
  function height(x,z,s){
    const d=(x-bank(z,s))*s;
    return -1.9+3.42*smooth(-2.6,3.6,d)+smooth(5,36,d)*(4+2.6*cos(x*.079)+2*sin(z*.105)+1.6*sin(.26*x+.18*z));
  }
  for(const s of [-1,1]){
    b.grid(152,23,(t,u)=>{
      const z=mix(-465,398,t),x=bank(z,s)+s*(u*u*530-4);
      const y=height(x,z,s);
      const c=blend(stone,meadow,smooth(.075,.162,u));
      b.point(x,y,z,tone(c,.79+rand()*.25+.11*cos(.08*x+z*.043)),3);
    },false,s<0);
    for(let i=0;i<49;i++){
      const z=rand()*570-300,x=bank(z,s)+s*(26+rand()*161);
      if(Math.hypot(x+45,z-40)<43||Math.hypot(x-42,z+62)<39||z>66&&Math.abs(x)<101)continue;
      const radius=Math.min(Math.abs(x-bank(z,s))*.76,14+rand()*34);
      karst(x,z,radius,20+radius*(.55+rand()*1.34),true);
    }
    for(let i=0;i<460;i++){
      const z=rand()*421-232,x=bank(z,s)+s*(5+Math.pow(rand(),1.45)*81);
      if(Math.hypot(x+64,z-7)<12)continue;
      const y=height(x,z,s);
      tree(x,y-.65,z,1.8+rand()*4.7,i%8===0?2:0);
    }
    for(let i=0;i<19;i++){
      const x=s*(188+rand()*229),z=rand()*657-380;
      karst(x,z,40+rand()*53,58+rand()*99,true);
    }
    for(let i=0;i<17;i++){
      karst(s*(12+rand()*339),-336-rand()*179,54+rand()*41,79+rand()*112,true);
    }
  }
  // Two larger landmark clusters, a river passage and small waterfront settlements.
  const sx=bank(32,-1)-3, hx=bank(-68,1)+8;
  karst(sx,32,17,22);
  karst(sx-18,28,18,18);
  pavilion(sx,20.3,32,.89,2);
  karst(hx+2,-68,20,36);karst(hx+14,-53,17,27);karst(hx-8,-82,11,24);
  for(const [z,s] of [[-12,-1],[62,1],[93,-1],[-112,-1],[-46,-1],[8,1],[-143,1]]){
    const x=bank(z,s)+s*10;
    village(x,height(x,z,s)+.35,z,1.09);
    village(x+11*s,height(x+11*s,z+2,s)+.18,z+2,1.22);
  }
  pavilion(bank(2,-1)-6,1.7,2,1.57,3);
  pavilion(bank(76,1)+8,1.7,76,1.18,2);
  for(const z of [85,36,12,-33,-87,-127]){
    const x=channel(z)+6;
    const a=Math.atan2(-1,channel(z+1)-channel(z));
    boat(x,z,a,.88,6);
  }
  // Fine dashes form a stylised line of travel, following the winding channel.
  const track=new THREE.CatmullRomCurve3(Array.from({length:91},(_,i)=>{
    const z=52-i*1.56;return v(channel(z)-2,.52,z);
  }));
  const samples=track.getSpacedPoints(96);
  for(let i=0;i<samples.length-1;i+=2){
    const p=samples[i],q=samples[i+1];
    b.grid(1,1,(t,u)=>{
      const side=u-.5;
      b.point(mix(p.x,q.x,t)+(q.z-p.z)*side*.43,.35,mix(p.z,q.z,t)-(q.x-p.x)*side*.43,rgb(0xffe497));
    });
  }
  finish();
  world.markers=[
    {label:'象鼻山',pos:v(sx,27,32),spot:'xiangbishan'},
    {label:'九马画山',pos:v(hx,36,-68),spot:'jiumahuashan'}
  ];
  world.center=v(0,5,0);
  world.radius=294;
  world.views=[{label:'山水总览',target:v(0,5,0),yaw:-.12,pitch:.76,distance:282}];
  world.floor=(x,z)=>{
    let floor=Math.max(2,height(x,z,x>channel(z)?1:-1)+3.5);
    for(const peak of world.peaks){
      const d=((x-peak.x)/peak.r)**2+((z-peak.z)/(peak.r*peak.depth))**2;
      if(d<1.34)floor=Math.max(floor,(peak.h+4)*Math.min(1.02,Math.sqrt((1.34-d)*1.26)));
    }
    return floor;
  };
};
