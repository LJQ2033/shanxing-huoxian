'use strict';
// Seeded canopy atlas, shared by both regions. Each clump is drawn once at load time.
Tour.foliage=(()=>{
  let atlas;
  function paint(){
    const rand=Tour.random(7247),size=256;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size*2;
    const brush=canvas.getContext('2d');
    function dot(x,y,rx,ry,shade){
      brush.fillStyle='rgb('+shade+','+shade+','+shade+')';
      brush.beginPath();brush.ellipse(x,y,rx,ry,0,0,Math.PI*2);brush.fill();
    }
    for(let type=0;type<4;type++){
      brush.setTransform(1,0,0,1,(type%2)*size,(type>>1)*size);
      const layers=[];
      for(let i=0;i<64;i++){
        let a=rand()*Math.PI*2,d=Math.sqrt(rand()),x=d*Math.cos(a),y=d*Math.sin(a);
        if(type===3){y=rand()*1.98-.99;x*=.48+.44*y}
        const r=type===3?12+8*rand():14+rand()*14;
        layers.push([128+x*87,128+y*84,r,Math.round(128-36*y-32*x+rand()*24)]);
      }
      for(const [x,y,r] of layers)dot(x,y,r,r*.84,70);
      for(const [x,y,r,s] of layers.sort((a,b)=>b[1]-a[1])){
        dot(x,y,r*.95,r*.77,s-32);
        for(let j=0;j<44;j++){
          const a=rand()*Math.PI*2,d=Math.sqrt(rand()),u=Math.cos(a)*d,k=Math.sin(a)*d;
          const w=1+rand()*r*.27;
          dot(x+r*u,y+r*.9*k,w,w*.8,Math.round(s-rand()*45-26*u-35*k));
        }
        for(let j=0;j<29;j++){
          const a=rand()*Math.PI*2,d=Math.sqrt(rand()),u=Math.cos(a)*d,k=Math.sin(a)*d;
          dot(x+r*u,y+r*.8*k,1+rand()*2.5,1+rand()*1.6,Math.round(s+rand()*49-29*u-27*k));
        }
      }
    }
    atlas=new THREE.CanvasTexture(canvas);
  }
  return function(world){
    if(!atlas)paint();
    const pos=[],uv=[],side=[],colour=[],indices=[];
    function add(x,y,z,r,h,c,type){
      const n=pos.length/3;
      for(const [u,t] of [[0,0],[1,0],[1,1],[0,1]]){
        pos.push(x,y,z);
        uv.push((type%2+u)/2,(1-(type>>1)+t)/2);
        side.push((u-.5)*r,(t-.5)*h);
        colour.push(c[0],c[1],c[2]);
      }
      indices.push(n,n+1,n+2,n,n+2,n+3);
    }
    function finish(){
      const g=new THREE.BufferGeometry();
      for(const [key,data,num] of [['position',pos,3],['uv',uv,2],['offsets',side,2],['tint',colour,3]])
        g.setAttribute(key,new THREE.Float32BufferAttribute(data,num));
      g.setIndex(indices);
      const mat=new THREE.ShaderMaterial({
        uniforms:{canopy:{value:atlas},haze:world.material.uniforms.haze},
        vertexShader:`
          varying vec2 st; varying vec3 base; varying vec3 fog; varying float power;
          attribute vec2 offsets; attribute vec3 tint;
          uniform float haze;
          void main(){
            vec4 p=viewMatrix*vec4(position,1.);
            p.xy+=offsets;
            st=uv;
            base=tint*(.8+.36*fract(uv.y*2.));
            float scale=length(p.xyz)*haze;
            float foot=1.-smoothstep(0.,64.,abs(position.y));
            power=1.-exp(-max(scale-.61,0.)*mix(.92,1.29,foot));
            fog=mix(vec3(.32,.62,.63),vec3(.92,.94,.83),smoothstep(.42,3.,scale+foot*.54));
            gl_Position=projectionMatrix*p;
          }`,
        fragmentShader:`
          uniform sampler2D canopy;
          varying vec2 st; varying vec3 base; varying vec3 fog; varying float power;
          void main(){
            vec4 c=texture2D(canopy,st);
            if(c.a<.48)discard;
            vec3 color=base*vec3(1.08,1.04,.88)*(.2+1.68*c.r);
            color+=vec3(.17,.14,.04)*smoothstep(.59,.85,c.r);
            gl_FragColor=vec4(mix(color,fog,power),1.);
          }`
      });
      const layer=new THREE.Mesh(g,mat);layer.renderOrder=.5;
      world.scene.add(layer);world.leaves=layer;
    }
    return {add,finish};
  };
})();
