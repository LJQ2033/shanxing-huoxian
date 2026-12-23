'use strict';
// Local art model inferred from the reference views. x follows the skyline, z crosses the cave.
Tour.xiangbishan=world=>{
  const {tau,rgb,tone,blend,smooth,clamp,mix,v,landscape}=Tour;
  const {sin,cos,abs,sqrt,pow,max,min}=Math;
  const {b,rand,tree,karst,boat,crown,village,finish}=landscape(world,60311);
  // Map the 1280 × 720 standard view to 108 local units at its 562 px waterline.
  // The top is the stone surface; reserve the last few units for the canopy.
  const rock=rgb(0xc8bdaa),shade=rgb(0x555454),moss=rgb(0x414f32);
  const ridge=[[-54,13.7],[-50,17.4],[-39,23.1],[-30,26.6],[-17,30.5],[-6,34.4],
    [6,36.4],[18,37.6],[25,36.8],[34,34.4],[40,31.6],[47,27.6],[52,22.6],[54,18]];
  const cave=[[-54,-3],[-43,-3],[-41.9,.2],[-41,2.8],[-40.7,5.7],[-40,7.8],
    [-38.9,8.85],[-36.2,9.63],[-34.2,9.5],[-32.4,8.85],[-29.85,7.3],[-29.1,5.1],
    [-28.85,2.6],[-28.6,0],[-27.2,-3],[54,-3]];
  function profile(points,x){
    for(let i=1;i<points.length;i++){
      const [x1,y1]=points[i];
      if(x<=x1){
        const [x0,y0]=points[i-1];
        return mix(y0,y1,clamp((x-x0)/(x1-x0)));
      }
    }
    return points.at(-1)[1];
  }
  function shape(x,a,noise=true){
    const u=clamp((x+54)/108),q=sin(a),k=cos(a);
    const edge=sqrt(smooth(0,4.6,54-abs(x)));
    const apex=profile(ridge,x)+.54*sin(x*.66)+.3*cos(x*.95);
    const opening=profile(cave,x);
    const h=opening+(apex-opening)*(q>0?pow(q,.88):q*.04);
    const wide=smooth(-28,13,x);
    const depth=edge*(9.2+wide*13.5+1.18*sin(x*.23)+.48*cos(x*.535));
    const cap=smooth(.34,1.,h/apex);
    const bank=k<0?1.04+.092*cos(x*.35):1.;
    // Eroded base, near-vertical jointed limestone, then a gentler wooded roof.
    const lip=.74*smooth(.35,1.5,h)-.92*smooth(2.55,4.9,h)+1.08*smooth(9.8,11.5,h);
    const bands=.52*sin(x*.54+h*.062)+.32*sin(x*1.34-h*.06)+.13*cos(h*1.78-x*.17);
    const wear=noise?bands+.1*sin(3.7*x+h*2.1)+.72*sin(x*.34)*smooth(10,24,h):0;
    const z=(2.3+1.5*cos(4*u))+(depth*bank*(1-.16*cap)+edge*(lip+wear))*k;
    const chips=noise?.13*sin(x*2.2+z*1.3)+.2*cos(z*.74+x)+.09*sin(x*4.3-z*1.53):0;
    const ledge=.42*sin(h*.7)+.33*sin(h*.31)+.28*cos(z*.58);
    const toe=(1-smooth(-53,-47,x))*(.68*smooth(.1,1.8,h)-.86*smooth(3,6,h)+1.37*smooth(8,10,h)+ledge);
    const archShift=(1-smooth(6,11,abs(x+36)))*(.46*sin(h*.56)-.04*z);
    return [x-toe+archShift+chips*.43,h+chips,z];
  }
  b.grid(184,52,(u,t)=>{
    const x=108*u-54,a=t*tau;
    const [xx,y,z]=shape(x,a);
    const jungle=clamp(.15+.41*sin(x*.33+y*.48)+.24*cos(x+y)+smooth(9,21,y)+.42*smooth(-9,20,x))*smooth(9-7*smooth(-9,20,x),15,y);
    const mineral=clamp(.58+.24*sin(x*.89+y*.058)+.18*cos(x*.45-y*.18)+.21*cos(y*.9)+.11*sin(z));
    const c=blend(blend(shade,rock,mineral),moss,jungle);
    const wet=.56+.44*smooth(-.1,1.9,y);
    b.point(xx,y,z,tone(c,(.9+rand()*.15)*wet*(sin(a)<-.001?.47:1)),5);
  },true);
  // Low continuous stands of broadleaf trees follow the ridge. Keep the cave face clear.
  const greens=[0x274938,0x3c5034,0x36563a,0x4d612e,0x67763b,0x797b41,0x435230].map(rgb);
  const leaf=()=>greens[Math.floor(rand()*greens.length)];
  for(let i=0;i<1430;i++){
    const x=-53.7+rand()*107.4,a=Math.PI*rand(),[tx,y,z]=shape(x,a);
    const line=13.1+1.38*sin(tx*.42)+1.2*cos(tx*.17)-10*smooth(-6,23,tx);
    if(y<line||Math.hypot(tx-6,z-1)<3.25)continue;
    const h=1.68+rand()*3.69;
    tree(tx,y-h*.21,z+cos(a)*.23*h,h,0,leaf());
  }
  for(let i=0;i<54;i++){
    const [x,y,z]=shape(-51+rand()*100,1.18+rand()*.82);
    if(abs(x-6)>3)tree(x,y-.94,z,2.35+rand()*3.58,1,leaf());
  }
  // Small dense shrubs on the forested right flank. The low left cliff
  // stays uncovered, as seen across the river from the viewing steps.
  for(let i=0;i<290;i++){
    const x=3+rand()*47,a=(i%2?0:Math.PI)+(i%2?1:-1)*(.14+.7*rand());
    const [tx,y,z]=shape(x,a);
    if(y<3.9+2.2*cos(x*.31))continue;
    const h=1.9+rand()*3.34;
    tree(tx,y-.3*h,z+cos(a)*.25*h,h,0,leaf());
  }
  // Scalloped foot and ledges either side of the opening.
  for(let i=0;i<53;i++){
    const x=-53+rand()*68;
    if(x>-44&&x<-28.5)continue;
    const [xx,,z]=shape(x,0);
    crown(xx,.12+rand()*.28,z+.05,rand()*1.58+.64,rand()*.68+.68,tone(rock,.41+.26*rand()),5,0,.62);
  }
  // Puxian pagoda: warm stone body, shallow dark eaves and a tapering finial.
  const stone=rgb(0xc7b9a0),tiles=rgb(0x4e493e),gold=rgb(0xa08961);
  const summit=shape(6,Math.PI/2)[1];
  function tower(){
    const x=6,z=1;
    const ring=(y,lo,h,hi,c)=>b.post(x,summit+y,z,lo,h,hi,c,14);
    ring(-1.68,2.75,2.42,2.52,stone);
    ring(.72,2.57,.31,2.54,tiles);
    ring(1.01,2.09,3.93,1.75,rgb(0xac8d6d));
    for(let i=0;i<4;i++)ring(1.3+i*.82,2.15-i*.075,.08,2.12-i*.075,rgb(0x917860));
    ring(4.82,1.9,.45,2.22,tiles);
    ring(5.25,2.24,.7,.91,tiles);
    for(let i=0;i<4;i++)ring(5.9+i*.31,.96-i*.13,.34,.69-i*.12,i%2?tiles:stone);
    ring(7.14,.25,.66,.03,gold);
    for(let i=0;i<6;i++){
      const a=tau*i/6;
      b.post(x+cos(a)*1.92,summit+3.3,z+sin(a)*1.92,.14,.69,.13,tiles,5);
    }
  }
  tower();
  // A stepped sloping quay enters the reference view from the right. A lower
  // stone-railed boardwalk continues below the eastern shoulder of the hill.
  const field=rgb(0x748045),shore=rgb(0xb0a185);
  const coast=z=>z<25?54+4*cos(z*.108):z<52?mix(50.38,12,(z-25)/27):12+(z-52)*.62;
  b.grid(116,11,(t,u)=>{
    const z=mix(-155,161,t),d=u*u*154,x=coast(z)+d;
    const ramp=smooth(47,52,z)*(1-smooth(81,86,z));
    const y=-1.5+3.13*smooth(.1,3.7+6.8*ramp,d)+max(0,u-.26)*(6+sin(z*.16)*2);
    b.point(x,y,z,d<3.7?rock:d<13?shore:tone(field,.79+rand()*.28),3);
  });
  // Inclined pale stone panels with darker joints and two stair flights.
  const bankX=z=>12+(z-52)*.62;
  // Follow the bank on both edges so the steps and copings meet at the corners.
  function slab(d,y,z,w,h,l,c){
    const start=b.position.length;
    b.block(d,y,z,w,h,l,c);
    for(let k=start;k<b.position.length;k+=3)b.position[k]+=bankX(b.position[k+2]);
  }
  for(let j=0;j<32;j++){
    const z=52+(j+.5)*.97;
    const stair=(j>=4&&j<=7)||(j>=22&&j<=25);
    const c=stair?rgb(0xb89155):tone(stone,.82+rand()*.11);
    if(stair){
      for(let i=0;i<10;i++)slab(-.48+i*1.04,-.6,z,1.04,.99+.225*i,.97,c);
    }else{
      b.grid(1,5,(t,u)=>{
        const zz=z+(t-.5)*.97;
        b.point(bankX(zz)-1+u*10.4,.36+u*2.07,zz,tone(c,.89+.11*u),3);
      });
    }
    slab(-1.12,-1,z,.44,1.4,.97,tone(shore,.69+rand()*.14));
    slab(10.56,.7,z,2.35,1.74,.97,shore);
  }
  for(const z of [52,52+32*.97]){
    b.grid(1,1,(t,u)=>b.point(bankX(z)-1+10.4*u,mix(-1,.36+u*2.07,t),z,shore));
  }
  b.block(32.9,-.9,26.6,54,2.14,2.47,rgb(0x6d665a));
  b.block(32.9,1.24,26.6,54,.42,2.6,rgb(0x968770));
  for(let i=0;i<37;i++){
    const x=5.64+i*1.48;
    b.post(x,1.52,27.58,.125,1.21,.133,stone,5);
  }
  for(const y of [1.9,2.48])b.block(32.28,y,27.58,53.28,.11,.16,stone);
  for(let i=0;i<=24;i++){
    const z=52+i*(32*.97/24),x=bankX(z)+9.98;
    b.post(x,2.4,z,.11,1.27,.105,stone,5);
    if(i<24)for(const y of [2.92,3.43])slab(9.98,y,z+.647,.15,.1,1.295,stone);
  }
  for(let i=0;i<195;i++){
    const z=rand()*202-96,x=coast(z)+13+rand()*36;
    tree(x,1.45+max(0,x-coast(z)-18)*.024,z,4+rand()*6.7,i%5===0?1:0,leaf());
  }
  for(let i=0;i<85;i++){
    const x=7+rand()*59;
    tree(x,1.1,19+rand()*6,4.8+rand()*7.8,0,leaf());
  }
  for(let i=0;i<31;i++){
    const z=-40+rand()*65;
    crown(coast(z)+rand()*2.3-1,.03,z,.64+rand()*1.9,1+rand()*1.3,tone(rock,.76+rand()*.3),6,0);
  }
  village(55,2.2,41,1.66);village(74,2.3,-19,1.24);
  // Low distant banks leave the arch open to the opposite channel.
  for(let k=0;k<3;k++){
    const count=[12,19,24][k];
    for(let i=0;i<count;i++){
      const a=(i+rand()*.38)*tau/count,r=267+rand()*62+k*123;
      const x=r*cos(a),z=r*sin(a);
      const height=(23+rand()**1.5*61+k*22)*(z<0?.55:1);
      karst(x,z,40+rand()*41,height,true);
    }
  }
  for(let i=0;i<41;i++){
    const angle=i*tau/41;
    crown(161*cos(angle),-1.4,(sin(angle)>.62?211:161)*sin(angle),31+rand()*18,7+rand()*5,rgb(0x526c46),7,3);
  }
  for(let i=0;i<102;i++){
    const x=-142+i*2.7;
    tree(x,1.2,-130+rand()*5,6+rand()*6,0,leaf());
  }
  // Low bridge visible upriver beyond the elephant's trunk.
  b.block(-107,3.88,-80,76,.84,5,stone);
  for(let i=0;i<5;i++){
    const z=-84-i*10.5, x=-64+i*1.7;
    crown(x,.6,z,10+rand()*5,7+rand()*3,rgb(0x576744),10,3,1.4);
    for(let j=0;j<9;j++)tree(x+rand()*13-6,3.6,z+rand()*12-6,3+rand()*6,0,leaf());
  }
  for(let j=0;j<7;j++)b.block(-141+j*11.5,-.1,-80,1.28,4.12,3.2,stone);
  for(let i=0;i<5;i++)village(-104+i*19,1.95,-136,1.44);
  boat(-41,29,.19,.58,4);
  boat(-75,-22,-.31,.66,4);
  boat(14,-51,.12,.91,15);
  finish();
  world.markers=[
    {label:'水月洞',pos:v(-36.5,10.1,12),view:1},
    {label:'普贤塔',pos:v(6,summit+8,1),view:2}
  ];
  world.center=v(-2,17,0);
  world.radius=163;
  world.views=[
    {label:'象山全景',target:v(.36,19.9,0),yaw:-.138,pitch:-.083,distance:106},
    {label:'水月洞',target:v(-36.6,5,3),yaw:-.096,pitch:.022,distance:39},
    {label:'山巅宝塔',target:v(6,summit+3,1),yaw:.88,pitch:.19,distance:32},
    {label:'江上俯瞰',target:v(0,8,0),yaw:-.79,pitch:.94,distance:121}
  ];
  world.floor=(x,z,y)=>{
    if(x>-54&&x<54){
      const [,,front]=shape(x,0,false),[,,back]=shape(x,Math.PI,false);
      if(z<front+1.35&&z>back-1.35){
        if(y<profile(cave,x+.04*z)-1.18)return 1.7;
        const a=Math.acos(clamp(2*(z-back)/Math.max(.01,front-back)-1,-1,1));
        return shape(x,a,false)[1]+4.2;
      }
    }
    return x>coast(z)?5.5:1.7;
  };
};
