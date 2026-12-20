'use strict';
const requested=new URLSearchParams(location.search).get('spot');
const spot=spots.find(item=>item.id===requested)||spots[0];
const spotRoot='spots/'+spot.id+'/';
const primaryReference={name:'标准机位',image:spotRoot+'references/landscape.jpg',video:spotRoot+'samples/scene.mp4'};
function loadScript(url){
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=url;
    script.onload=resolve;
    script.onerror=reject;
    document.head.append(script);
  });
}
function prepareGuide(){
  document.querySelector('#area').textContent=spot.area;
  document.querySelector('h1').prepend(spot.name);
  document.querySelector('.intro p').textContent=spot.description;
  document.querySelector('.edition strong').textContent=spot.title;
  document.querySelector('#base').ariaLabel=spot.name+'取景画面';
  document.querySelector('#guide-title').textContent='从实景里寻找'+content.subject;
  document.querySelector('#stage-caption').textContent='固定视角 · 桂林'+spot.name;
  document.querySelector('#test-photo ~ span').textContent='可使用相册中其他机位的'+spot.name+'照片';
  document.querySelector('.audio-card p').textContent=content.intro;
  document.querySelector('.mini-post b').textContent=spot.title;
  document.querySelector('.mini-post img').src=primaryReference.image;
  document.querySelector('#tracking-ref option').textContent=content.samples.still.title;
  document.querySelector('#tracking-ref option[value="second"]').textContent=content.samples.second.title;
  document.querySelector('nav a[target]').href=spotUrl(spot,'screen');
}
function prepareScreen(){
  document.querySelector('h1').prepend(spot.name);
  const picker=document.getElementById('clip-picker');
  for(const [key,item] of Object.entries(content.samples)){
    const label=document.createElement('label');
    label.innerHTML=`<input type="radio" name="clip" value="${key}" ${key==='still'?'checked':''}><span>${item.title}</span>`;
    picker.append(label);
  }
  const links=document.getElementById('switch-spot');
  for(const entry of spots){
    const a=document.createElement('a');
    a.href=spotUrl(entry,'screen');
    a.textContent=entry.name;
    if(entry===spot)a.setAttribute('aria-current','page');
    links.append(a);
  }
  document.querySelector('#second-link a').href=spotUrl(spot)+'&reference=second';
  document.querySelector('#source-link').href=spotRoot+'sources.txt';
  document.querySelector('footer a').href=spotUrl(spot);
}
async function startPage(){
  if(requested&&requested!==spot.id){location.replace('./');return;}
  const screening=!!document.getElementById('clip');
  document.title=spot.name+(screening?'投屏样片':'')+' · 山形活现';
  await Promise.all([loadScript('shared/icons.js'),loadScript(spotRoot+'content.js?v=body2'),
    loadScript(spotRoot+'recognition/views.js')]);
  if(screening){
    prepareScreen();
    await loadScript('shared/screen.js');
  }else{
    prepareGuide();
    await Promise.all(['vendor/three.min.js','vendor/qrcode.js','vendor/jsfeat.min.js',
      spotRoot+'animation/model.js',spotRoot+'animation/illustration.js','shared/painting.js',
      'tracking/tracker.js','tracking/view-matcher.js',spot.id==='xiangbishan'?'tracking/hill-live.js?v=persp1':'tracking/live.js','tracking/detail-match.js'].map(loadScript));
    if(content.spatial){
      try{
        await Promise.all(content.spatial.scripts.map(n=>loadScript(spotRoot+n)));
      }catch{content.spatial.bind=null;}
    }
    await loadScript('shared/app.js?v=hill4');
    await loadScript('tracking/photo-test.js');
    await loadScript('shared/postcard.js');
  }
  document.body.hidden=false;
}
startPage().catch(error=>{
  console.error(error);
  document.body.innerHTML='<main><p>导览资源加载失败，请刷新重试。</p><a href="./">返回景点首页</a></main>';
  document.body.hidden=false;
});
