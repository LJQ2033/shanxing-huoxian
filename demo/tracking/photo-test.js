'use strict';
// Only calibrated views contribute automatic poses. A manually confirmed view
// is kept in memory for this visit and excluded from new-photo evaluations.
let matcherPromise;
function getMatcher(){
  if(!matcherPromise){
    matcherPromise=(async()=>{
      const bank=new ViewMatcher();
      const refs=[primaryReference,{...window.secondReference,name:'江岸机位'},...(window.extraReferences||[])];
      for(const ref of refs){
        const picture=new Image();picture.src=ref.image;await picture.decode();
        bank.add(ref,picture);
      }
      // Keep the two withheld samples out of automatic upload evaluation.
      for(const ref of Object.values(previewReferences).filter(v=>v?.cameraOnly&&v.transform)){
        const picture=new Image();picture.src=ref.image;
        try{
          await picture.decode();
          bank.add(ref,picture);
          bank.entries.at(-1).cameraOnly=true;
        }catch{console.warn('无法加载相机参考图',ref.name);}
      }
      return bank;
    })().catch(error=>{matcherPromise=null;throw error;});
  }
  return matcherPromise;
}
const {landmarks,archMarks}=content;
function snapshot(source,maxSide=1280){
  const sw=source.videoWidth||source.naturalWidth||source.width,sh=source.videoHeight||source.naturalHeight||source.height;
  if(!sw||!sh)throw Error('empty frame');
  const scale=Math.min(1,maxSide/Math.max(sw,sh));
  const result=document.createElement('canvas');
  result.width=Math.max(1,Math.round(sw*scale));result.height=Math.max(1,Math.round(sh*scale));
  result.getContext('2d').drawImage(source,0,0,result.width,result.height);return result;
}
function affineThrough(points,marks){
  const [[x0,y0],[x1,y1],[x2,y2]]=marks.map(p=>p.xy);
  const dx=x1-x0,ex=x2-x0,dy=y1-y0,ey=y2-y0,det=dx*ey-ex*dy;
  const axis=k=>{
    const d=points[1][k]-points[0][k],e=points[2][k]-points[0][k];
    const a=(d*ey-e*dy)/det,b=(dx*e-ex*d)/det;
    return [a,b,points[0][k]-a*x0-b*y0];
  };
  return [...axis(0),...axis(1),0,0,1];
}
function drawCheck(canvas,image,matrix,points){
  canvas.width=image.width||image.naturalWidth;canvas.height=image.height||image.naturalHeight;
  const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const unit=Math.max(canvas.width,canvas.height)/750;
  if(matrix){
    ctx.lineWidth=3*unit;ctx.strokeStyle='#ffdf88';ctx.shadowColor='#273424';ctx.shadowBlur=3*unit;
    for(const path of content.paths){
      ctx.beginPath();path.forEach(([u,v],i)=>{const [x,y]=projectPoint(matrix,u,v);if(i)ctx.lineTo(x*canvas.width,y*canvas.height);else ctx.moveTo(x*canvas.width,y*canvas.height);});ctx.stroke();
    }
    ctx.shadowBlur=0;
  }
  points.forEach(([u,v],i)=>{
    const x=u*canvas.width,y=v*canvas.height,r=12*unit;
    ctx.fillStyle='#1c4737';ctx.strokeStyle='#fff9da';ctx.lineWidth=2*unit;
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();ctx.stroke();
    ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+(15*unit)+'px sans-serif';ctx.fillText(String(i+1),x,y);
  });
}
let photoCycle=0;
dialog.addEventListener('close',()=>{if(!dialog.open){photoCycle++;dialog.classList.remove('photo-check');}});
function frameRegion(matrix){
  const coords=hillOutline.map(p=>projectPoint(matrix,...p));
  const axis=k=>{const v=coords.map(p=>p[k]);return [Math.max(0,Math.min(...v)-.045),Math.min(1,Math.max(...v)+.045)];};
  const [x,right]=axis(0),[y,bottom]=axis(1);
  return {x,y,width:right-x,height:bottom-y};
}
function addSessionFrame(bank,frame,matrix,name,kind='confirmed',referenceName){
  const region=frameRegion(matrix);
  if(!Number.isFinite(region.width+region.height)||region.width*frame.width<65||region.height*frame.height<50)throw Error('small region');
  const crop=document.createElement('canvas');
  crop.width=Math.round(region.width*frame.width);crop.height=Math.round(region.height*frame.height);
  crop.getContext('2d').drawImage(frame,region.x*frame.width,region.y*frame.height,crop.width,crop.height,0,0,crop.width,crop.height);
  const toCrop=[1/region.width,0,-region.x/region.width,0,1/region.height,-region.y/region.height,0,0,1];
  bank.add({name,transform:composeHomographies(toCrop,matrix)},crop,kind);
  if(referenceName)sessionViews.set(name,referenceName);
  if(live)startTracking(bank);
  pose=null;lastSeen=lastSample=0;seenOnce=false;updateLock(false);
}
async function testFrame(frame){
  const cycle=++photoCycle;
  openPanel('<h2>'+spot.name+'照片比对</h2><p id="photo-status" role="status">正在本设备比对山体纹理…</p><canvas id="checked-frame" aria-label="待比对照片"></canvas><div id="point-help" hidden><p></p><canvas id="point-map" aria-label="标准图中的三个地标"></canvas></div><div class="photo-actions"><button id="strong-match" class="secondary">增强比对</button><button id="mark-points" class="secondary">手动标出三个地标</button><button id="undo-point" class="secondary" hidden>撤销上一点</button><button id="use-frame" class="primary" hidden>确认贴合，用于本次跟踪</button></div>');
  dialog.classList.add('photo-check');
  const current=()=>dialog.open&&cycle===photoCycle;
  const status=$('photo-status'),canvas=$('checked-frame'),accept=$('use-frame');
  const controls=document.createElement('div');
  controls.className='check-controls';
  controls.append(status,$('point-help'),accept.parentElement);
  panel.append(controls);
  panel.insertBefore(canvas,controls);
  const mark=$('mark-points'),undo=$('undo-point'),strong=$('strong-match');
  let matrix=null,sourceName='',marking=false,points=[],bank,marks=landmarks;
  let matchedView='';
  function show(result,label,view=''){
    matchedView=view;
    if(spot.id==='xiangbishan'&&!live)accept.textContent='确认贴合并预览大象';
    matrix=result;sourceName=label;accept.hidden=!matrix;
    drawCheck(canvas,frame,matrix,points);
  }
  function advice(){status.textContent='第 '+(points.length+1)+' 点：'+marks[points.length].label;}
  show(null,'');mark.disabled=strong.disabled=true;
  try{
    await new Promise(resolve=>setTimeout(resolve,35));
    bank=await getMatcher();if(!current())return;
    let best=null,runner=null;
    const byView=new Map();
    scales: for(const side of [360,500,640]){
      const ratio=Math.min(1,side/Math.max(frame.width,frame.height));
      const w=Math.round(frame.width*ratio),h=Math.round(frame.height*ratio);
      const analysis=bank.entries[0].tracker.extract(frame,w,h,700);
      for(const e of bank.entries.filter(e=>!e.session&&!e.cameraOnly)){
        if(!current())return;
        const hit=e.tracker.matchFeatures(analysis,w,h);
        if(!hit||hit.count<20)continue;
        const scaled=composeHomographies([1/w,0,0,0,1/h,0,0,0,1],composeHomographies(hit.matrix,e.transform));
        const candidate={matrix:scaled,count:hit.count,name:e.name};
        if(!byView.has(e)||byView.get(e).count<candidate.count)byView.set(e,candidate);
        if(hit.count>=80)break scales;
      }
      await new Promise(requestAnimationFrame);
    }
    if(!current())return;
    [best,runner]=[...byView.values()].sort((a,b)=>b.count-a.count);
    if(best&&!(runner&&runner.count>.82*best.count&&poseDistance(best.matrix,runner.matrix)>.075)){
      show(best.matrix,'已确认的照片',best.name);status.textContent='浏览器匹配到'+best.name+'。请核对金线是否沿着'+content.features+'，再决定是否采用。';
    }else{status.textContent='当前参考机位无法可靠对齐这张照片。可增强比对，或手动标点。';}
    mark.disabled=strong.disabled=false;
  }catch{if(current())status.textContent='参考图未能加载。请刷新网页重试。';return;}
  strong.onclick=async()=>{
    strong.disabled=true;accept.hidden=true;
    status.textContent='正在设备上精细比对岩壁纹理，首次使用需要加载匹配组件…';
    try{
      const data=await detailMatch(frame,()=>current()&&!marking);if(!current()||marking)return;
      if(data&&Array.isArray(data.matrix)&&data.matrix.length===9&&data.matrix.every(Number.isFinite)){
        show(data.matrix,'增强比对后确认的照片',data.name);status.textContent='增强匹配到'+data.name+'。请核对金线与'+content.features+'；换机位后，远处山脊可能仍有偏差。';
      }else{show(null,'');status.textContent='增强比对仍未找到可靠位置。可手动标点，或更换观景角度。';}
    }catch{if(current()&&!marking)status.textContent='此设备暂时无法完成增强比对。可手动标点，或换一个观景角度。';}
    finally{if(current()){strong.disabled=false;accept.hidden=!matrix;}}
  };
  mark.onclick=async()=>{
    marking=true;points=[];show(null,'');strong.hidden=mark.hidden=true;undo.hidden=false;$('point-help').hidden=false;
    const help=$('point-help');
    help.querySelector('p').textContent='按参照图的编号，在上方照片点出对应位置。'+(content.localGuide?.hint||'');
    const selector=document.createElement('select');selector.setAttribute('aria-label','第三个标志点');
    if(archMarks){
      selector.add(new Option(content.localGuide.full,'tower'));
      selector.add(new Option(content.localGuide.close,'arch'));
      help.prepend(selector);
    }
    advice();const guide=new Image();guide.src=primaryReference.image;
    function pickMarks(){
      marks=selector.value==='arch'?archMarks:landmarks;points=[];show(null,'');advice();
      if(guide.complete&&guide.naturalWidth)drawCheck($('point-map'),guide,null,marks.map(p=>p.xy));
    }
    selector.onchange=pickMarks;
    await guide.decode();if(current())drawCheck($('point-map'),guide,null,marks.map(p=>p.xy));
  };
  canvas.onclick=e=>{
    if(!marking||points.length===3)return;
    // Pointer offsets follow the canvas axes even in the rotated viewfinder.
    points.push([e.offsetX/canvas.clientWidth,e.offsetY/canvas.clientHeight]);
    if(points.length<3){drawCheck(canvas,frame,null,points);advice();return;}
    const mapped=affineThrough(points,marks);
    if(Math.abs(mapped[0]*mapped[4]-mapped[1]*mapped[3])<.045){points.pop();drawCheck(canvas,frame,null,points);status.textContent='三点太近或接近一条线，请重新点第三处地标。';return;}
    show(mapped,'手动三点校准',primaryReference.name);status.textContent=marks===archMarks?content.localGuide.advice:'这是手动估计的轮廓。若金线偏离山形，请撤销重选或换图。';
  };
  undo.onclick=()=>{points.pop();show(null,'');advice();};
  accept.onclick=()=>{
    try{
      addSessionFrame(bank,frame,matrix,sourceName,'confirmed',matchedView);
      if(!live&&rockOverlay&&previewMatchedPhoto(frame,matrix,matchedView)){
        dialog.close();
        $('elephant-enabled').checked=true;
        setMode('shape');
        return;
      }
      dialog.close();
      message(live?'':'这张照片已加入本次跟踪。可开启相机拍摄这张照片，刷新页面后清除。');
    }catch{status.textContent='山体可用区域太小，请让山体占据更多画面。';}
  };
  if(!matrix)strong.click();
}
$('test-photo').onclick=()=>$('photo-file').click();
$('photo-file').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  const url=URL.createObjectURL(file);
  try{const photo=new Image();photo.src=url;await photo.decode();await testFrame(snapshot(photo));}
  catch{message('无法读取这张图片，请选择浏览器能打开的 JPG、PNG 或 WebP 照片。');}
  finally{URL.revokeObjectURL(url);}
};
$('align-live').onclick=()=>{
  if(!live||!feed.videoWidth)return;
  testFrame(snapshot(cameraSource()));
};

if(spot.id==='xiangbishan'){
  const picker=document.createElement('select');
  picker.id='sample-test';
  picker.setAttribute('aria-label','选择实拍照片测试识别');
  picker.add(new Option('选择实拍测试（15 张）',''));
  function addGroup(label,refs){
    const group=document.createElement('optgroup');
    group.label=label;
    for(const ref of refs)group.append(new Option(ref.name,ref.image));
    picker.append(group);
  }
  addGroup('独立测试（照片比对时排除）',[
    {name:'独立实拍 · CN GUI-ELEF',image:spotRoot+'test-photos/extra-03.jpg'},
    {name:'独立实拍 · Colina',image:spotRoot+'test-photos/extra-04.jpg'}
  ]);
  addGroup('参考库内实拍',[{...primaryReference,name:'原固定机位'},{...window.secondReference,name:'江岸机位'},...window.extraReferences]);
  $('test-photo').after(picker);
  picker.onchange=async()=>{
    if(!picker.value)return;
    picker.disabled=true;
    try{
      const photo=new Image();photo.src=picker.value;await photo.decode();
      await testFrame(snapshot(photo));
    }catch{message('测试照片加载失败，请重试。');}
    finally{picker.value='';picker.disabled=false;}
  };
}
