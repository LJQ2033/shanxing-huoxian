'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const icons={
   back:'<path d="m13 5-7 7 7 7M6 12h14"/>',arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
   phone:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18.5h4"/>',
   help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2.3c-1.5 1.1-2 1.2-2 2.7m0 3h.01"/>',
   full:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
   close:'<path d="m6 6 12 12M18 6 6 18"/>',plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
   center:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
   orbit:'<circle cx="12" cy="12" r="3.3"/><ellipse cx="12" cy="12" rx="11" ry="6" transform="rotate(-32 12 12)"/><path d="m4 8-1 5 5-1"/>',
   fly:'<path d="m21 3-6 18-4-8-8-4Z M11 13 21 3"/>',mountain:'<path d="m2 19 8-15 4 8 3-4 5 11Zm5-9 3 2 2-2"/>',
   scan:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M2 12h20"/>',
   up:'<path d="m6 15 6-6 6 6"/>',down:'<path d="m6 9 6 6 6-6"/>'
 };
 const icon=id=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+icons[id]+'</svg>';
 document.querySelectorAll('[data-icon]').forEach(el=>{
   el.innerHTML=icon(el.dataset.icon);if(el.ariaLabel)el.title=el.ariaLabel;
 });
 const sheet=$('sheet'),panel=$('info'),canvas=$('view'),cover=$('cover');
 let engine,cam,w,going=false,tipTimer,level=1,auto=true,slow=0,first=0,fps=0,loadTime=0;
 let nextFrame=0,last=0,sample=0,frames=0,runTime=0,raf=0,reposition=true;
 const lowMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const urlId=()=>new URLSearchParams(location.search).get('spot')==='xiangbishan'?'xiangbishan':'overview';
 const urlFor=id=>'scenery.html'+(id==='xiangbishan'?'?spot=xiangbishan':'');
 function dismiss(){
   $('picker').hidden=true;$('views').setAttribute('aria-expanded','false');
 }
 function tip(message){
   clearTimeout(tipTimer);$('tip').textContent=message;$('tip').hidden=false;
   tipTimer=setTimeout(()=>$('tip').hidden=true,3600);
 }
 function modal(html){
   cam?.clear();dismiss();panel.innerHTML=html;
   if(!sheet.open)sheet.showModal();
 }
 $('close').onclick=()=>sheet.close();
 sheet.onclick=e=>{if(e.target===sheet)sheet.close()};
 $('help').onclick=()=>modal('<h2>怎样游览</h2><p><b>环绕</b>　单指拖动转动视角，双指捏合缩放、同向拖动平移。电脑用滚轮和鼠标右键。</p><p><b>飞行</b>　左手推摇杆前后左右移动，右手拖动画面转向，用上下箭头升降。电脑可用 WASD 移动，Q / E 升降。</p><p><b>找回视角</b>　点击右侧准星回到全景。点地图上的地标或下方观景点切换机位。</p><p>点 FPS 查看加载时间和画质。场景依据景区照片艺术化建模，地形、距离和方向仅供游览体验。</p>');
 $('full').hidden=!document.fullscreenEnabled;
 $('full').onclick=async()=>{
   try{if(document.fullscreenElement)await document.exitFullscreen();else await $('map').requestFullscreen()}
   catch{tip('当前浏览器未允许全屏，可转动手机横屏查看')}
 };
 $('perf').onclick=()=>{
   if(!engine)return;
   const lib=performance.getEntriesByType('resource').filter(x=>/scenery|three.min.js/.test(x.name));
   const kb=Math.round(lib.reduce((n,r)=>n+r.encodedBodySize,0)/1024);
   modal('<h2>运行表现</h2><dl><dt>当前帧率</dt><dd id="live-fps"></dd><dt>首次进入到首帧</dt><dd>'+first+' 秒</dd><dt>当前场景构建</dt><dd>'+loadTime+' ms</dd><dt>画面分辨率</dt><dd id="resolution"></dd><dt>主画面三角面</dt><dd>'+engine.renderer.info.render.triangles.toLocaleString()+'</dd><dt>脚本、样式与预览</dt><dd>'+kb+' KB</dd></dl><label>画质<select id="quality"><option value="auto">自动</option><option value="0">流畅</option><option value="1">均衡</option><option value="2">精细</option></select></label><p>测试时可以转动视角十几秒，再看右上角帧率。自动模式会在持续掉帧时降低分辨率。</p>');
   $('quality').value=auto?'auto':String(level);
   $('quality').onchange=e=>{
     auto=e.target.value==='auto';slow=0;level=auto?1:Number(e.target.value);resize();
   };
   liveStats();
 };
 function liveStats(){
   if(!$('live-fps'))return;
   $('live-fps').textContent=(fps||'--')+' FPS';
   $('resolution').textContent=canvas.width+' × '+canvas.height+' · '+['流畅','均衡','精细'][level];
 }
 $('share').onclick=async()=>{
   modal('<h2>手机体验</h2><p>正在获取同一 Wi-Fi 下的手机地址…</p>');
   try{
     let link=location.href;
     if(['127.0.0.1','localhost'].includes(location.hostname)){
       const response=await fetch('preview-config.json',{cache:'no-store'});
       const options=await response.json();
       link=new URL(urlFor(w.id),options.phoneUrl).href;
       // Prefer the read-only LAN preview when the map service is running.
       const guest=new URL(link);guest.protocol='http:';guest.port='8184';
       const timer=new AbortController();const stop=setTimeout(()=>timer.abort(),850);
       try{
         const check=await fetch(new URL('/scenery-ready',guest),{method:'HEAD',cache:'no-store',signal:timer.signal});
         if(check.status===204)link=guest.href;
       }catch{}finally{clearTimeout(stop)}
     }
     if(!window.qrcode)await new Promise((resolve,reject)=>{
       const s=document.createElement('script');s.onload=resolve;s.onerror=reject;s.src='vendor/qrcode.js';document.head.append(s);
     });
     if(!sheet.open)return;
     const qr=qrcode(0,'M');qr.addData(link);qr.make();
     panel.innerHTML='<h2>手机体验</h2>'+qr.createImgTag(6,24,'手机扫码打开当前景区')+'<p>手机与电脑连接同一 Wi-Fi，使用手机浏览器打开。</p><p id="url"></p>';
     $('url').textContent=link;$('url').style.overflowWrap='anywhere';
   }catch{panel.innerHTML='<h2>手机体验</h2><p>请确认本机预览服务正在运行，并让手机与电脑连接同一 Wi-Fi。</p>'}
 };
 function pins(){
   $('labels').replaceChildren();
   for(const marker of w.markers){
     const el=document.createElement('button');
     const xi=marker.spot==='xiangbishan';
     el.className='pin'+(xi?' main':'');
     el.innerHTML='<span>'+marker.label+(xi?icon('arrow'):marker.spot?'<small>筹备中</small>':'')+'</span>';
     el.onclick=()=>{
       if(xi)change('xiangbishan',true);
       else if(marker.spot)modal('<h2>九马画山</h2><p>三维场景还在筹备中。可以先到实景导览，在岩壁上找出奔跑的马群。</p><a href="guide.html?spot=jiumahuashan">进入九马画山导览</a>');
       else cam.go(marker.view);
     };
     marker.el=el;$('labels').append(el);
   }
   $('picker').replaceChildren();
   w.views.forEach((item,index)=>{
     const btn=document.createElement('button');
     btn.innerHTML='<small>0'+(index+1)+'</small>'+item.label+icon('arrow');
     btn.onclick=()=>cam.go(index);$('picker').append(btn);
   });
 }
 function placePins(){
   const width=canvas.clientWidth,height=canvas.clientHeight;
   const rects=[];
   for(const pin of w.markers){
     const node=pin.el,p=pin.pos.clone().project(engine.camera);
     const x=Math.round((.5+p.x*.5)*width),y=Math.round((.5-p.y*.5)*height);
     const half=pin.spot?72:43;
     const clipped=p.z>1||p.z< -1||x<half||x>width-half||y<(height<500?57:77)||y>height-75||
       (x>width-half-55&&y>height*.5-94&&y<height*.5+162)||
       rects.some(r=>Math.abs(r.x-x)<half*2&&Math.abs(r.y-y)<80);
     node.hidden=clipped;
     if(!clipped){node.style.left=x+'px';node.style.top=y+'px';rects.push({x,y})}
   }
 }
 function scene(id,arriving=false){
   const t=performance.now(),detail=id==='xiangbishan';
   document.body.classList.toggle('detail',detail);
   $('enter').hidden=detail;$('views').hidden=$('ar').hidden=!detail;
   $('heading').textContent=detail?'象鼻山':'桂林山水';
   $('region').textContent=detail?'风景导览 · 桂林市区':'山形活现 · 风景导览';
   $('back').href=detail?urlFor('overview'):'./';
   $('back').setAttribute('aria-label',detail?'返回桂林总览':'返回首页');
   document.title=$('heading').textContent+' · 风景导览';
   w=engine.select(id);cam.setWorld(w);if(arriving)cam.swoop(true);pins();reposition=true;
   render(t);
   loadTime=Math.round(performance.now()-t);
 }
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function change(id,push){
   if(going||w.id===id)return;
   going=true;dismiss();$('tip').hidden=true;
   if(!lowMotion){
     if(id==='xiangbishan'){
       cam.swoop(false);$('map').classList.add('travel');
       await wait(535);
     }
     $('fade').classList.add('on');
     await wait(350);
   }
   try{
     if(push)history.pushState({tour:true},'',urlFor(id));
     scene(id,id==='xiangbishan');
   }catch(e){fail(e)}
   $('fade').classList.remove('on');$('map').classList.remove('travel');going=false;
   if(urlId()!==id)change(urlId(),false);
 }
 $('enter').onclick=()=>change('xiangbishan',true);
 $('back').onclick=e=>{
   if(w?.id!=='xiangbishan')return;
   e.preventDefault();
   if(history.state?.tour)history.back();
   else{history.replaceState({},'',urlFor('overview'));change('overview',false)}
 };
 window.addEventListener('popstate',()=>change(urlId(),false));
 $('views').onclick=()=>{
   $('tip').hidden=true;
   $('picker').hidden=!$('picker').hidden;
   $('views').setAttribute('aria-expanded',String(!$('picker').hidden));
 };
 function resize(){engine.resize(level);cam.resize();reposition=true;liveStats()}
 function render(now){
   const dt=last?Math.max(0,Math.min((now-last)/1000,.08)):0;
   runTime+=dt;last=now;
   const moving=cam.tick(dt,now);
   engine.draw(lowMotion?0:runTime,moving);
   if(moving||reposition){placePins();reposition=false}
 }
 function loop(now){
   if(document.hidden)return;
   if(now<nextFrame-.9){raf=requestAnimationFrame(loop);return}
   nextFrame=Math.max(now-6,Math.min(now,nextFrame))+1000/60;
   render(now);
   if(!sample)sample=now;
   else frames++;
   if(now-sample>=1000){
     fps=Math.round(frames*1000/(now-sample));frames=0;sample=now;
     $('fps').textContent=fps;$('perf').firstElementChild.style.background=fps>=28?'#358557':fps>=20?'#d49f36':'#cb6547';
     slow=fps<25?slow+1:0;
     if(auto&&slow>=3&&level){level--;resize();slow=0}
     liveStats();
   }
   raf=requestAnimationFrame(loop);
 }
 function fail(error){
   console.error('Scenery',error);
   cover.hidden=false;cover.style.opacity='1';
   document.querySelector('.spinner').hidden=true;
   $('loading').textContent='三维画面暂时无法显示，请刷新或换用支持 WebGL 的浏览器。';
   $('exit').hidden=false;
 }
 try{
   engine=Tour.engine(canvas);
   cam=Tour.controls(engine.camera,canvas,{tip,dismiss});
   resize();scene(urlId());
   requestAnimationFrame(()=>{
     first=(performance.now()/1000).toFixed(2);cover.style.opacity=0;cover.style.pointerEvents='none';
     setTimeout(()=>cover.hidden=true,420);
     raf=requestAnimationFrame(loop);
   });
   window.addEventListener('resize',resize);
   document.addEventListener('visibilitychange',()=>{
     cancelAnimationFrame(raf);cam.clear();last=sample=frames=slow=0;
     if(!document.hidden)raf=requestAnimationFrame(loop);
   });
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(raf);fail('WebGL context lost')});
   canvas.addEventListener('webglcontextrestored',()=>location.reload());
 }catch(error){fail(error)}
})();
