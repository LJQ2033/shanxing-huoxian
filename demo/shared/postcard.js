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
  let session=0;
  async function review(photo,byline){
    const id=++session,entry=qr(phoneEntry(),143);
    const original=await decorate(photo,byline,entry);
    if(id!==session){URL.revokeObjectURL(original);return;}
    openPanel('<img id="result" alt="旅行明信片预览"><section class="review-pane"><h2>山水明信片</h2>'+
      '<div class="card-switch segmented" hidden><button id="show-original">原版</button><button id="show-ai">AI 版</button></div>'+
      '<div class="review-actions"><a id="save" class="primary">保存明信片</a><button id="retake" class="secondary">返回取景</button></div>'+
      '<small>也可长按图片保存。二维码用于本轮导览。</small>'+
      '<div class="ai-options"><label>AI 绘制<select id="ai-style">'+Object.entries(styles).map(([key,v])=>'<option value="'+key+'">'+v+'</option>').join('')+'</select></label>'+
      '<small>点击生成会将这张照片上传至阿里云百炼。请先征得出镜者同意。普通保存不会上传。</small>'+
      '<button id="generate" disabled>生成 AI 明信片</button><p id="ai-status" role="status"></p></div></section>');
    dialog.classList.add('review');
    const current=()=>id===session&&dialog.open&&dialog.classList.contains('review');
    let edited=null,controller=null;
    const status=$('ai-status'),generate=$('generate'),style=$('ai-style');
    function show(ai){
      $('result').src=$('save').href=ai?edited:original;
      $('save').download='山形活现-'+spot.title+(ai?'-AI':'')+'.png';
      $('show-original').setAttribute('aria-pressed',String(!ai));
      $('show-ai').setAttribute('aria-pressed',String(ai));
    }
    show(false);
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
      style.disabled=true;return;
    }
    generate.disabled=false;
    generate.onclick=async()=>{
      if(controller)return;
      controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),155000);
      generate.disabled=style.disabled=true;
      generate.textContent='绘制中…';
      status.textContent='正在绘制山水和人物，请留在此页。';
      try{
        const response=await fetch('api/postcard',{method:'POST',signal:controller.signal,
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({image:photo.toDataURL('image/jpeg',.91),spot:spot.id,style:style.value,consent:true})});
        if(!response.ok){
          const detail=await response.json().catch(()=>({}));
          throw Error(detail.error||'图像服务暂时不可用');
        }
        const url=URL.createObjectURL(await response.blob());
        let next;
        try{
          const picture=new Image();picture.src=url;await picture.decode();
          if(!current())return;
          next=await decorate(picture,byline,entry,style.value);
        }finally{URL.revokeObjectURL(url);}
        if(!current()){URL.revokeObjectURL(next);return;}
        if(edited)URL.revokeObjectURL(edited);
        edited=next;
        panel.querySelector('.card-switch').hidden=false;show(true);
        status.textContent='已生成「'+styles[style.value]+'」，可切换原版对比。';
      }catch(e){
        if(current())status.textContent=(e.name==='AbortError'?'等待超时，请稍后再试':e.message)+'。原版已保留。';
      }finally{
        clearTimeout(timeout);controller=null;
        if(current()){generate.disabled=style.disabled=false;generate.textContent=edited?'再生成一张':'重新生成';}
      }
    };
  }
  $('capture').onclick=async()=>{
    if(!hasFrame||busy){message('画面正在加载，请稍后再拍。');return;}
    $('capture').disabled=true;message('');
    try{
      const photo=makeCanvas(1280,Math.round(1280*base.height/base.width));
      const c=photo.getContext('2d');
      c.drawImage(base,0,0,photo.width,photo.height);
      if(renderer)c.drawImage(renderer.domElement,0,0,photo.width,photo.height);
      let byline=live?'相机取景':activeReference.upload?'相册照片':'样片改编 · '+(credits[previewKey]||content.credit);
      if(mode==='spatial'&&spatialModel?.credit)byline+='   /   '+spatialModel.credit;
      await review(photo,byline);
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
