// Artboard coordinates follow the 620 × 349 preview of the primary view.
window.createMountainModel=function(THREE){
  const group=new THREE.Group();
  const art=new THREE.Group();
  art.position.set(-.5,.28125,0);
  art.scale.set(1/620,-1/620,1/620);
  group.add(art);
  const strokes=[];
  for(const path of content.paths){
    const curve=new THREE.CatmullRomCurve3(path.map(([x,y])=>new THREE.Vector3(x*620,y*349,2)));
    const geometry=new THREE.TubeGeometry(curve,140,1.05,6,false);
    const material=new THREE.MeshBasicMaterial({color:0xffdc88});
    const line=new THREE.Mesh(geometry,material);
    art.add(line);
    strokes.push(line);
  }
  const herd=new THREE.Group();
  art.add(herd);
  herd.add(new THREE.HemisphereLight(0xfff4d5,0xa5c5bf,1.65));
  const sun=new THREE.DirectionalLight(0xffeed1,1.25);
  sun.position.set(-200,-350,440);
  herd.add(sun);
  // A raised relief with a swept tail, running legs, arched neck and ears.
  const profile=new THREE.Shape();
  profile.moveTo(-24,-4);
  profile.bezierCurveTo(-35,-14,-39,3,-52,-4);
  profile.bezierCurveTo(-40,11,-35,-4,-27,2);
  profile.lineTo(-23,8);
  profile.lineTo(-37,18);
  profile.lineTo(-47,19);
  profile.lineTo(-45,22);
  profile.lineTo(-34,22);
  profile.lineTo(-13,13);
  profile.lineTo(-19,23);
  profile.lineTo(-15,25);
  profile.lineTo(-6,13);
  profile.quadraticCurveTo(2,17,13,12);
  profile.lineTo(25,24);
  profile.lineTo(32,24);
  profile.lineTo(29,21);
  profile.lineTo(19,9);
  profile.lineTo(34,5);
  profile.lineTo(41,12);
  profile.lineTo(45,11);
  profile.lineTo(36,0);
  profile.lineTo(22,1);
  profile.quadraticCurveTo(29,-8,28,-19);
  profile.lineTo(38,-15);
  profile.lineTo(41,-20);
  profile.lineTo(32,-31);
  profile.lineTo(31,-39);
  profile.lineTo(27,-34);
  profile.lineTo(23,-38);
  profile.lineTo(23,-32);
  profile.quadraticCurveTo(9,-30,3,-15);
  profile.lineTo(13,-20);
  profile.quadraticCurveTo(8,-7,1,-7);
  profile.bezierCurveTo(-7,-5,-16,-13,-24,-4);
  const relief=new THREE.ExtrudeGeometry(profile,{depth:4,bevelThickness:1,bevelSize:.65,bevelSegments:2});
  const eye=new THREE.SphereGeometry(1.65,8,6);
  const ink=new THREE.MeshBasicMaterial({color:0x203d34});
  const placements=[
    [257,135,.38,1],[313,126,.42,-1],[357,159,.39,1],
    [223,178,.42,-1],[268,182,.57,1],[320,176,.41,1],
    [239,214,.34,1],[288,215,.39,-1],[378,194,.33,-1]
  ];
  const horses=placements.map(([x,y,size,direction],i)=>{
    const finish=new THREE.MeshStandardMaterial({color:i%3===0?0xbce5cf:0xffda87,roughness:.54,emissive:i%3===0?0x428574:0x966322});
    const horse=new THREE.Mesh(relief,finish);
    const pupil=new THREE.Mesh(eye,ink);
    pupil.position.set(31,-26,5.4);
    horse.add(pupil);
    horse.rotation.z=(i%4-1.5)*.095;
    horse.scale.set(direction*size,size,size);
    herd.add(horse);
    return {horse,x,y,direction};
  });
  function update(progress,mode){
    group.visible=mode!=='original';
    if(!group.visible)return;
    strokes.forEach((line,i)=>{
      const fraction=Math.min(1,Math.max(0,(progress-i*.2)*2.3));
      line.geometry.setDrawRange(0,Math.floor(fraction*140)*36);
    });
    herd.visible=mode==='shape';
    horses.forEach(({horse,x,y,direction},i)=>{
      const t=Math.min(1,Math.max(0,(progress-.31-i*.052)/.255));
      horse.visible=t>0;
      horse.position.set(x-direction*16*(1-t),y-5*Math.sin(t*Math.PI),8*t);
      horse.material.transparent=t<1;
      horse.material.opacity=t;
    });
  }
  return {group,update};
};
