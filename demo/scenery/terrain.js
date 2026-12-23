'use strict';
// Scene coordinates are local to each landscape. Colours in the art palette are sRGB.
window.Tour = (()=>{
  const {sin,cos,PI,pow,abs,max,min,sqrt}=Math, tau=2*PI;
  const clamp=(x,a=0,b=1)=>max(a,min(x,b)),mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
  function random(seed){
    return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
  }
  const rgb=c=>[(c>>16)/255,((c>>8)&255)/255,(c&255)/255];
  const tone=(c,t)=>c.map(a=>a*t);
  const blend=(c,d,t)=>c.map((v,i)=>mix(v,d[i],t));
  const v=(...xyz)=>new THREE.Vector3(...xyz);
  // One small, tileable noise texture shared by cliffs, water, canopy and sky.
  function noiseTexture(){
    const size=256,rand=random(23514),pixels=new Uint8Array(size*size*4);
    const field=new Float32Array(size*size);
    for(let n=4;n<=256;n*=2){
      const cells=Float32Array.from({length:n*n},rand);
      for(let y=0;y<size;y++){
        const yy=y*n/size,j=Math.floor(yy),f=smooth(0,1,yy-j);
        for(let x=0;x<size;x++){
          const xx=x*n/size,i=Math.floor(xx),u=smooth(0,1,xx-i);
          const k=j*n,l=(j+1)%n*n,b=(i+1)%n;
          const s=mix(mix(cells[k+i],cells[k+b],u),mix(cells[l+i],cells[l+b],u),f);
          const a=y*size+x;
          field[a]+=(s-.5)*pow(4/n,.64);
          if(n===32)pixels[a*4+1]=s*255;
          if(n===128)pixels[a*4+2]=s*255;
        }
      }
    }
    for(let i=0;i<field.length;i++){
      pixels[i*4]=clamp(.5+field[i]*.7)*255;pixels[i*4+3]=rand()*255;
    }
    const texture=new THREE.DataTexture(pixels,size,size);
    texture.wrapT=texture.wrapS=THREE.RepeatWrapping;
    texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;
    texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
    return texture;
  }
  // Collect geometry by region rather than submitting a draw call per tree or roof.
  class Batch {
    constructor(){
      this.position=[];this.colors=[];this.indices=[];this.types=[];
    }
    point(x,y,z,c,kind=2){
      this.position.push(x,y,z);
      this.colors.push(c[0],c[1],c[2]);this.types.push(kind);
    }
    grid(rows,cols,fn,closed=false,reverse=false){
      const base=this.types.length,span=closed?cols:cols+1;
      for(let i=0;i<=rows;i++){
        for(let j=0;j<span;j++){
          fn(i/rows,j/cols,i,j);
          if(i===rows||j===cols)continue;
          const a=base+i*span+j,b=base+i*span+(j+1)%span;
          if(reverse)this.indices.push(a,b,a+span,b,b+span,a+span);
          else this.indices.push(a,a+span,b,b,a+span,b+span);
        }
      }
    }
    // Tapered post, cone or polygon roof. Both caps are included.
    post(x,y,z,r,h,top,c,sides=8,kind=2,rz=1){
      const base=this.types.length;
      this.grid(1,sides,(t,u)=>{
        const a=u*tau+PI/sides,w=mix(r,top,t);
        this.point(x+cos(a)*w,y+h*t,z+sin(a)*w*rz,tone(c,.82+t*.18),kind);
      },true);
      for(let j=1;j<sides-1;j++){
        this.indices.push(base,base+j,base+j+1,base+sides,base+sides+j+1,base+sides+j);
      }
    }
    block(x,y,z,w,h,d,c){
      const b=this.types.length;
      for(const yy of [y,y+h])for(const [i,j] of [[1,1],[-1,1],[-1,-1],[1,-1]])
        this.point(x+i*w*.5,yy,z+j*d*.5,tone(c,yy===y?.8:1));
      for(const n of [0,1,2,3]){
        const a=b+n,q=b+(n+1)%4;
        this.indices.push(a,a+4,q,q,a+4,q+4);
      }
      this.indices.push(b+4,b+6,b+5,b+6,b+4,b+7,b,b+1,b+2,b+2,b+3,b);
    }
    mesh(mat){
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(this.position,3));
      geo.setAttribute('tint',new THREE.Float32BufferAttribute(this.colors,3));
      geo.setAttribute('kind',new THREE.Float32BufferAttribute(this.types,1));
      geo.setIndex(this.indices);geo.computeVertexNormals();geo.computeBoundingSphere();
      return new THREE.Mesh(geo,mat);
    }
  }
  function landscape(world,seed){
    const rand=random(seed);
    const b=new Batch(),cores=new Batch(),leaves=Tour.foliage(world);
    const pick=a=>a[Math.floor(rand()*a.length)];
    const palette=[0x35765b,0x51875d,0x749653,0x407957,0x81a15c,0x376e54,0x286854,0xa1ae5c].map(rgb);
    const gold=[0xedb34c,0xdb8341,0xd49b40].map(rgb);
    const timber=rgb(0x744b36), roof=rgb(0x385453),cream=rgb(0xffe9b9);
    function crown(x,y,z,r,h,c,n=6,kind=1,depth=1){
      const rot=rand()*tau;
      b.grid(3,n,(v,u,i)=>{
        const a=tau*u+rot,rad=(i===0||i===3?.035:1)*r*(.83+rand()*.28);
        b.point(x+cos(a)*rad,y+h*(v-.45+sin(a*2)*.07),z+sin(a)*rad*depth,
          tone(c,(.48+v*.72)*(.93+.16*rand())),kind);
      },true);
    }
    function tree(x,y,z,h,form=0,c){
      c=c||pick(rand()<.054?gold:palette);
      if(form)b.post(x,y-.22,z,h*.038,h*.49,h*.018,timber,5);
      const pine=form===2;
      const h1=h*(form?.68:.42);
      const r=h*(pine?.62:form?.99:1.31);
      // A solid core casts a shadow behind the detailed silhouette.
      cores.post(x,y+h1-.18*h,z,r*.19,h*.38,r*.065,tone(c,.66),5,1);
      leaves.add(x,y+h1,z,r,h*(pine?1.14:form?.94:1.2),c,pine?3:Math.floor(rand()*3));
    }
    // Asymmetric limestone cones. Shaded foot, vertical fluting and a round forested crest.
    function karst(x,z,r,h,far=false){
      const phase=rand()*6,lean=(rand()-.5)*r*.77,depth=.72+rand()*.48;
      (world.peaks??=[]).push({x,z,r,h,depth});
      const stone=rgb(pick([0x758b78,0x789487,0x8a9a83,0x70877e]));
      const green=rgb(pick([0x366f55,0x487b58,0x387663,0x356653]));
      const cap=.37+rand()*.35;
      const surface=(t,a)=>{
        const flute=sin(5*a+t*1.7+phase)+.57*cos(9*a+phase*4-t)+.33*sin(15*a+phase);
        const rad=r*pow(max(.00001,1-pow(t,3.4)),.46)*(1-.37*t+.129*flute+.072*sin(t*13+phase));
        const x1=x+lean*t+rad*cos(a),z1=z+rad*sin(a)*depth;
        const y=h*t-2+(1-t)*r*.064*sin(3*a+phase);
        const leaf=clamp((t-cap)*5+flute*.38+.38+.22*sin(t*11+2*a));
        return [x1,y,z1,leaf];
      };
      b.grid(far?8:13,far?14:24,(t,u)=>{
        const [xx,yy,zz,leaf]=surface(t,u*tau);
        b.point(xx,yy,zz,tone(blend(stone,green,leaf),(.65+t*.37)*(.94+rand()*.12)),far?4:0);
      },true);
      if(far&&Math.hypot(x,z)<310)for(let i=0;i<86;i++){
        const [tx,ty,tz]=surface(.59+.41*rand(),rand()*tau);leaves.add(tx,ty,tz,r*.32,r*.27,pick(palette),i%3);
      }
      if(!far)for(let i=0;i<36;i++){
        const [tx,ty,tz,leaf]=surface(.03+rand()*.96,rand()*tau);
        if(leaf>.45&&ty>0)tree(tx,ty-1.2,tz,r*(.07+.12*rand()));
      }
    }
    function pavilion(x,y,z,s=1,levels=1){
      const clay=rgb(0xb34324),edge=rgb(0xd5a45b);
      b.post(x,y-.24*s,z,3.1*s,.5*s,2.95*s,rgb(0xb0ac8e));
      y+=.26*s;
      for(let i=0;i<levels;i++){
        const w=s*pow(.84,i);
        b.post(x,y,z,2*w,.32*w,2.1*w,cream);
        for(let j=0;j<8;j++){
          const a=tau*(j+.5)/8;
          b.post(x+cos(a)*1.68*w,y,z+sin(a)*1.68*w,.135*w,2.4*w,.13*w,clay,5);
        }
        if(levels>1)b.post(x,y,z,1.37*w,2.34*w,1.37*w,i?cream:timber);
        y+=2.21*w;
        b.post(x,y-.1*w,z,2.56*w,.18*w,2.72*w,edge);
        b.grid(3,16,(t,u,k,j)=>{
          const r=[3.03,2.36,1.25,.14][k]*w;
          const yy=[.13,.28,.92,1.93][k]*w+(j%2?.0:.32)*pow(1-t,2)*w;
          b.point(x+r*cos(u*tau),y+yy,z+r*sin(u*tau),k===0?edge:roof);
        },true);
        y+=1.04*w;
      }
      b.post(x,y,z,.25*s,1.55*s,.04*s,edge,7);
    }
    function village(x,y,z,s){
      for(let i=0;i<4;i++){
        const xx=x+(i%2)*5.3*s,zz=z+(i>>1)*4*s;
        const h=(2+rand()*1.4)*s;
        b.block(xx,y-.6*s,zz,4.45*s,h+.6*s,3.2*s,cream);
        b.post(xx,y+h-.14*s,zz,3.66*s,1.33*s,1.44*s,roof,4,2,.75);
        for(const k of [-1,1])b.block(xx+k*s,y+.54*s,zz+1.62*s,.78*s,1.25*s,.08*s,timber);
      }
    }
    // A narrow wooden pleasure boat with a ribbed canopy and two hanging lanterns.
    function boat(x,z,yaw,size,drift){
      const g=new Batch(),wood=rgb(0xa3592a),black=rgb(0x432e26),linen=rgb(0xfcd48b);
      g.grid(12,4,(t,u,i,j)=>{
        const a=t*2-1,beam=1-a*a*.93;
        g.point(a*5,.18+a**6*.61+[.38,.21,-.34,.21,.38][j],beam*[-.92,-1.02,0,1.02,.92][j],j===0||j===4?wood:black);
      });
      g.block(0,.41,0,7.1,.1,1.39,wood);
      for(let k=-2;k<=2;k++)for(const side of [-1,1])
        g.post(k*1.1,.45,side*.83,.056,1.35,.054,black,5);
      for(let i=0;i<10;i++){
        const xx=-2.55+i*.51;
        g.grid(1,8,(t,u)=>{
          const a=u*PI;
          g.point(xx+t*.512,1.75+sin(a)*.72,cos(a)*1.05,i%2?tone(linen,.83):linen);
        });
      }
      for(const side of [-1,1])g.post(2.38,1.16,side*.9,.18,.41,.18,rgb(0xe05629),7);
      const o=g.mesh(world.material);o.rotation.y=yaw;o.scale.setScalar(size);
      const phase=rand()*tau;
      function move(t){
        const d=drift*sin(t*.053+phase);
        o.position.set(x+cos(yaw)*d,.07+sin(1.4*t+phase)*.065,z-sin(yaw)*d);
        o.rotation.x=.022*sin(t+phase);o.rotation.z=.015*cos(1.2*t);
      }
      move(0);world.animate.push(move);world.scene.add(o);
    }
    function finish(){
      // A small flock over the valley, using a single dynamic strip of wing triangles.
      const birds=new THREE.BufferGeometry(),motion=new Float32Array(7*18);
      const attribute=new THREE.BufferAttribute(motion,3).setUsage(THREE.DynamicDrawUsage);
      birds.setAttribute('position',attribute);
      const flock=new THREE.Mesh(birds,new THREE.MeshBasicMaterial({color:0x43584a,side:THREE.DoubleSide}));
      flock.frustumCulled=false;
      world.animate.push(time=>{
        const overview=world.id==='overview';
        const angle=3.65+time*.053;
        const x=cos(angle)*(overview?123:83),y=overview?64:40,z=sin(angle)*(overview?113:67);
        for(let i=0;i<7;i++){
          const k=i?Math.ceil(i/2)*(i%2?-1:1):0;
          const a=x+k*3.8,h=y+sin(k*2.6)*2.7,q=z+abs(k)*2;
          const flap=.68*sin(time*4.36+2.4*i);
          motion.set([a,h,q,a-1.45,h+flap,q-.4,a,h,q+.44, a,h,q+.44,a+1.45,h+flap,q-.4,a,h,q],i*18);
        }
        attribute.needsUpdate=true;
      });
      world.scene.add(flock);
      world.cores=cores.mesh(world.material);world.cores.visible=false;
      world.scene.add(b.mesh(world.material),world.cores);leaves.finish();
    }
    return {rand,b,pick,tree,karst,pavilion,boat,village,crown,finish};
  }
  return {rgb,v,clamp,mix,smooth,random,blend,tone,noiseTexture,Batch,landscape,tau};
})();
