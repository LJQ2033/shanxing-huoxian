'use strict';
// Freeze one exposure. Only the photo area can leave the device, never the
// page, QR, local address, original file metadata or any later camera frames.
(()=>{
  const credits={
    'landscape-2003':'螺钉 · CC BY-SA 3.0',opposite:'Aokisang · CC BY-SA 4.0',
    night:'N509FZ · CC BY-SA 4.0',evening:'N509FZ · CC BY-SA 4.0',
    arch:'xiquinhosilva · CC BY 2.0',distant:'Sevgonlernassau · CC BY-SA 4.0',
    'high-water':'Sentinel7 · 公有领域',sunny:'ogwen · CC BY-SA 3.0',
    'extra-03':'Wikimedia Commons · CN GUI-ELEF','extra-04':'Wikimedia Commons · Colina de la trompa de elefante'
  };
  const styles={storybook:'暖光绘本',ink:'青绿水彩',clay:'软陶童话'};
  const makeCanvas=(w,h)=>{
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;return canvas;
  };
  function decorate(photo,byline,entry,variant){
    const width=1112,height=Math.round(width*photo.height/photo.width);
    const card=makeCanvas(1200,height+251),c=card.getContext('2d');
    c.fillStyle='#fcf8eb';c.fillRect(0,0,1200,card.height);
    c.drawImage(photo,44,42,width,height);
    c.translate(44,height+42);
    c.fillStyle='#a25133';c.font='bold 21px serif';
    c.fillText('广 西   ·   桂 林     /     G U I L I N',4,45);
    c.fillStyle='#213f35';c.font='bold 54px "SimSun",serif';c.fillText(spot.title,0,112);
    c.fillStyle='#445e50';c.font='24px "Microsoft YaHei",sans-serif';
    c.fillText(spot.name+'   ·   山形活现'+(variant?'     /     AI 生成 · '+styles[variant]:''),260,108,660);
    c.fillStyle='#637566';c.font='18px sans-serif';c.fillText(byline,4,166,920);
    c.drawImage(entry,967,13,143,143);c.font='17px sans-serif';c.fillText('扫码体验导览',986,175);
    return new Promise((resolve,reject)=>card.toBlob(b=>b?resolve(URL.createObjectURL(b)):reject(Error('生成明信片失败')),'image/png'));
  }
  const statusRequest=async()=>{
    try{
      const r=await fetch('api/postcard/status',{cache:'no-store'});
      if(r.ok)return await r.json();
    }catch{}
    return {enabled:false};
  };
  function projectedTrunk(){
    if(spot.id!=='xiangbishan'||!framePose)return;
    // The two feet of the arch change order when seen from the other bank.
    const [tip,leg]=content.landmarks;
    const [tx,ty]=projectPoint(framePose,...tip.xy);
    const [lx,ly]=projectPoint(framePose,...leg.xy);
    const dx=tx-lx;
    if(![tx,ty,lx,ly].every(Number.isFinite)||Math.abs(dx)<Math.max(base.width*.02,Math.abs(ty-ly)))return;
    return dx<0?'left':'right';
  }
  let session=0;
  async function review(photo,byline,source=photo,sourceCredit=byline,trunkSide){
    const id=++session,entry=qr(phoneEntry(),143);
    const original=await decorate(photo,byline,entry);
    if(id!==session){URL.revokeObjectURL(original);return;}
    const separate=source!==photo;
    openPanel('<img id="result" alt="旅行明信片预览"><section class="review-pane"><h2>山水明信片</h2>'+
      '<div class="card-switch segmented" hidden><button id="show-original">原版</button><button id="show-source" hidden>AI 底图</button><button id="show-ai" hidden>AI 版</button></div>'+
      '<div class="review-actions"><a id="save" class="primary">保存明信片</a><button id="retake" class="secondary">返回取景</button></div>'+
      '<small>也可长按图片保存。二维码用于本轮导览。</small>'+
      '<div class="ai-options"><label>AI 绘制<select id="ai-style">'+Object.entries(styles).map(([key,v])=>'<option value="'+key+'">'+v+'</option>').join('')+'</select></label>'+
      '<label>照片内容<select id="ai-subject"><option value="auto">自动判断</option><option value="scenery">仅风景</option><option value="portrait">自拍或合影</option></select></label>'+
      '<small id="subject-note">自动保留近景合影，忽略远处路人。</small>'+
      '<small>'+(separate?'AI 会用同一帧原景重新创作，底图不含描边和模型。':'')+
      '点击生成会将照片发给阿里云百炼绘制并复核。请先征得出镜者同意。普通保存不会上传。</small>'+
      '<button id="generate" disabled>生成 AI 明信片</button><p id="ai-status" role="status"></p></div></section>');
    dialog.classList.add('review');
    const current=()=>id===session&&dialog.open&&dialog.classList.contains('review');
    let edited=null,controller=null,cleanPreview=null;
    const status=$('ai-status'),generate=$('generate'),style=$('ai-style'),subject=$('ai-subject');
    if(spot.id==='xiangbishan')style.value='clay';
    subject.onchange=()=>{
      $('subject-note').textContent={
        auto:'自动保留近景合影，忽略远处路人。',
        scenery:'只画景点，去掉画面中的人物。',
        portrait:'仅美化照片中已有的合影主角。请选用人物清晰的照片。'
      }[subject.value];
    };
    function show(ai,clean=false){
      $('result').src=ai?edited:clean?cleanPreview:original;
      $('save').href=ai?edited:original;
      $('save').textContent=clean?'保存原版明信片':'保存明信片';
      $('save').download='山形活现-'+spot.title+(ai?'-AI':'')+'.png';
      $('show-original').setAttribute('aria-pressed',String(!ai&&!clean));
      $('show-source').setAttribute('aria-pressed',String(clean));
      $('show-ai').setAttribute('aria-pressed',String(ai));
    }
    show(false);
    if(separate){
      panel.querySelector('.card-switch').hidden=false;
      $('show-source').hidden=false;
      $('show-source').onclick=()=>{
        cleanPreview ||= source.toDataURL('image/jpeg',.91);
        show(false,true);
      };
    }
    $('show-original').onclick=()=>show(false);
    $('show-ai').onclick=()=>show(true);
    $('retake').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>{
      controller?.abort();URL.revokeObjectURL(original);if(edited)URL.revokeObjectURL(edited);
      if(id===session)session++;
    },{once:true});
    const info=await statusRequest();
    if(!current())return;
    if(!info.enabled){
      status.textContent='暂未连接 AI 图像服务，可以先保存原版。';
      style.disabled=subject.disabled=true;return;
    }
    generate.disabled=false;
    generate.onclick=async()=>{
      if(controller)return;
      if(edited)show(false);
      controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),240000);
      generate.disabled=style.disabled=subject.disabled=true;
      generate.textContent='绘制中…';
      status.textContent='正在绘制并核对画面，可能需要一分钟，请留在此页。';
      status.scrollIntoView({block:'nearest'});
      try{
        cleanPreview ||= source.toDataURL('image/jpeg',.91);
        const response=await fetch('api/postcard',{method:'POST',signal:controller.signal,
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({image:cleanPreview,spot:spot.id,style:style.value,subject:subject.value,trunkSide,consent:true})});
        if(!response.ok){
          const detail=await response.json().catch(()=>({}));
          throw Error(detail.error||'图像服务暂时不可用');
        }
        const url=URL.createObjectURL(await response.blob());
        let next;
        try{
          const picture=new Image();picture.src=url;await picture.decode();
          if(!current())return;
          next=await decorate(picture,sourceCredit,entry,style.value);
        }finally{URL.revokeObjectURL(url);}
        if(!current()){URL.revokeObjectURL(next);return;}
        if(edited)URL.revokeObjectURL(edited);
        edited=next;
        panel.querySelector('.card-switch').hidden=false;$('show-ai').hidden=false;show(true);
        const people=response.headers.get('X-Postcard-People');
        const scene=people===null?'':people==='0'?' · 纯风景':' · 保留 '+people+' 位主角';
        status.textContent='已生成「'+styles[style.value]+'」'+scene+'，可切换原版对比。';
      }catch(e){
        if(current())status.textContent=(e.name==='AbortError'?'等待超时，请稍后再试':e.message)+'。原版已保留。';
      }finally{
        clearTimeout(timeout);controller=null;
        if(current()){
          generate.disabled=style.disabled=subject.disabled=false;
          generate.textContent=edited?'再生成一张':'重新生成';
          status.scrollIntoView({block:'nearest'});
        }
      }
    };
  }
  $('capture').onclick=async()=>{
    if(!hasFrame||busy){message('画面正在加载，请稍后再拍。');return;}
    $('capture').disabled=true;message('');
    try{
      // Freeze once, synchronously. The scene may have moved by the time the
      // visitor chooses a style. Never sample the camera again during review.
      const source=makeCanvas(1280,Math.round(1280*base.height/base.width));
      source.getContext('2d').drawImage(base,0,0,source.width,source.height);
      let photo=source;
      if(mode!=='original'&&renderer){
        photo=makeCanvas(source.width,source.height);
        const c=photo.getContext('2d');
        c.drawImage(source,0,0);
        if(traceLayer&&!traceLayer.hidden)c.drawImage(traceLayer,0,0,photo.width,photo.height);
        c.drawImage(renderer.domElement,0,0,photo.width,photo.height);
      }
      const sourceCredit=live?'相机取景':activeReference.upload?'相册照片':'样片改编 · '+(credits[previewKey]||content.credit);
      let byline=sourceCredit;
      if(mode==='spatial'&&spatialModel?.credit)byline+='   /   '+spatialModel.credit;
      await review(photo,byline,source,sourceCredit,projectedTrunk());
    }catch{message('明信片生成失败，请重试。');}
    finally{$('capture').disabled=false;}
  };
  $('album').onclick=()=>$('album-file').click();
  $('album-file').onchange=async event=>{
    const file=event.target.files[0];event.target.value='';if(!file)return;
    const url=URL.createObjectURL(file);
    try{
      const image=new Image();image.src=url;await image.decode();
      if(image.width>image.height*4||image.height>image.width*4)throw Error('aspect');
      await review(snapshot(image,1600),'相册照片');
    }catch{message('请选用常规比例的 JPG、PNG 或 WebP 照片。');}
    finally{URL.revokeObjectURL(url);}
  };
})();
