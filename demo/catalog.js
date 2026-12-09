// WGS84 test areas. Replace resolveSpot with a service returning a catalog entry.
const spots = [
  {id:'xiangbishan', name:'象鼻山', area:'桂林市区 · 象山景区', title:'象山水月',
   description:'顺着山脊找到象背，再看象鼻如何伸入漓江。', lat:25.27045, lon:110.29216, radius:800},
  {id:'jiumahuashan', name:'九马画山', area:'阳朔 · 兴坪漓江段', title:'画山九马',
   description:'沿着岩壁的深浅纹理，找一找藏在山间的马群。', lat:24.92225, lon:110.50203, radius:1600}
];
function spotUrl(spot,page='guide'){
  return page+'.html?spot='+spot.id;
}
async function resolveSpot({latitude,longitude,accuracy}){
  if(![latitude,longitude,accuracy].every(Number.isFinite)||accuracy>300)return null;
  const rad=Math.PI/180;
  const nearby=spots.filter(spot=>{
    const dy=(spot.lat-latitude)*rad;
    const dx=(spot.lon-longitude)*rad*Math.cos(latitude*rad);
    return Math.hypot(dx,dy)*6371000+accuracy<=spot.radius;
  });
  return nearby.length===1?nearby[0]:null;
}
