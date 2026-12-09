const query=new URLSearchParams(location.search);
if(query.get('reference')==='second')location.replace(spotUrl(spots[0])+'&reference=second');
const list=document.getElementById('spot-list');
for(const spot of spots){
  const card=document.createElement('a');
  card.href=spotUrl(spot);
  card.innerHTML=`<img src="spots/${spot.id}/references/landscape.jpg" alt="">
    <div><small>${spot.area}</small><h3>${spot.name}</h3></div><span aria-hidden="true">→</span>`;
  list.append(card);
}
const locate=document.getElementById('locate');
const note=document.getElementById('location-note');
locate.onclick=()=>{
  if(!navigator.geolocation){
    note.textContent='当前浏览器无法定位，请直接选择景点。';
    return;
  }
  locate.disabled=true;
  note.textContent='正在获取位置…';
  navigator.geolocation.getCurrentPosition(async position=>{
    try{
      const spot=await resolveSpot(position.coords);
      if(!spot){
        note.textContent='当前位置无法确定景点，请从下方选择。';
        return;
      }
      note.textContent='附近景点 · '+spot.name;
      location.assign(spotUrl(spot));
    }catch{
      note.textContent='景点查询失败，请手动选择。';
    }finally{locate.disabled=false;}
  },error=>{
    locate.disabled=false;
    note.textContent=error.code===1?'定位权限已关闭，请手动选择景点。':'暂时无法定位，请重试或手动选择景点。';
  },{enableHighAccuracy:true,timeout:9000,maximumAge:30000});
};
