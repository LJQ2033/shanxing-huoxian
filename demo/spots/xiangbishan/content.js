(() => {
const cues=[
  [0,'你眼前的是桂林象鼻山。'],[2.8,'先看山脚，找到江水穿过的那道石拱。'],[7.4,'石拱靠江的一侧，从山头垂下来，一直伸到水面，像不像一条正在汲水的象鼻？'],
  [17,'再沿着树木覆盖的山脊望过去，宽阔的象背就出现了。'],[23,'鼻子和身体之间的空隙，叫做水月洞。'],[28,'江水从洞中流过，石拱和倒影合在一起，像一轮落在水上的明月。'],
  [36.5,'这便是人们所说的象山水月。'],[41,'现在切回原景，你还能找到象鼻和象背吗？']];
const landmarks=[
  {label:'象鼻外侧与水面相接处',xy:[85/1280,562/720]},
  {label:'洞口另一侧石壁与水面相接处',xy:[334/1280,562/720]},
  {label:'山顶宝塔的塔尖',xy:[685/1280,125/720]}
];
const archLine=[[80,400],[82,459],[80,549],[85,562],[160,561],[189,554],[211,531],[217,501],[230,481],[259,467],[285,470],[314,480],[333,503],[337,530],[334,562]].map(([x,y])=>[x/1280,y/720]);
const ridge=[[80,400],[119,357],[235,301],[325,265],[451,227],[567,180],[692,165],[818,150],[945,175],[1012,196],[1093,250],[1165,354]].map(([x,y])=>[x/1280,y/720]);
const archMarks=[...landmarks.slice(0,2),{label:'水月洞内缘的最高点',xy:[259/1280,466/720]}];
const hillOutline=[[.052,.545],[.18,.40],[.32,.31],[.43,.16],[.56,.16],[.69,.19],[.82,.28],[.93,.50],[.91,.62],[.66,.71],[.55,.79],[.05,.80]];
const samples = {
  still: {file:'scene.mp4', title:'固定机位', note:'水面轻微起伏。保持手机稳定，观察象鼻尖是否贴在水线附近。'},
  zoom: {file:'scene-push-in.mp4', title:'缓慢推近', note:'画面逐渐放大至 1.28 倍，再回到原位。观察描边和象形是否始终随山体一起缩放。'},
  tilt: {file:'scene-oblique.mp4', title:'斜视透视', note:'画面左侧缓慢向内倾斜，再回正。保持手机不动，观察象鼻与山背两端是否一同贴合。'},
  cover: {file:'scene-occlusion.mp4', title:'遮挡重现', note:'遮挡从左侧扫入，第 2 至 3.5 秒覆盖整幅山体。观察形象是否在完全遮挡后隐去、画面恢复时重新出现。'},
  second: {file:'scene-second.mp4', title:'实拍对照', note:'切换到另一张同侧实拍。手机相机会自动匹配参考机位，观察镜头重新对准时的贴合效果。'}
};
const credits='<h2>素材与讲解来源</h2><p>投屏样片采用 S5A-0043 的摄影作品（CC BY 4.0）。机位参考图还使用了螺钉于 2003 年拍摄的象鼻山照片（CC BY-SA 3.0）。</p><a href="spots/xiangbishan/sources.txt" target="_blank" rel="noopener">摄影原作、许可与改编说明</a><p>讲解依据象山景区公开资料编写，由本地中文语音合成。</p><p>卡通象改编自 Poly by Google 的 <a href="https://poly.pizza/m/cx0-TiCjDOx" target="_blank" rel="noopener">Elephant</a>（<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>），调整了造型、配色与模型坐标。</p><a href="https://m.glljsh.com/zh" target="_blank" rel="noopener">桂林两江四湖 · 象山景区</a>';

window.content={
  cues,landmarks,archMarks,paths:[archLine,ridge],hillOutline,samples,credits,
  subject:'象形', features:'象鼻、洞口和象背', intro:'从一孔水月洞，听懂一头象。',
  cameraTip:'尽量拍入象鼻、水月洞和山脊。', credit:'S5A-0043 · CC BY 4.0',
  localGuide:{
    hint:'局部近景可以选择洞顶作为第三点。',
    full:'全景：用山顶塔尖', close:'近景：用水月洞顶',
    advice:'这是洞口局部的手动校准。请重点核对象鼻和洞口，远处象背的误差可能较大。'
  },
  animatedSample:true
};

})();

// Optional spatial augmentation. Model meshes are fetched only on entering 3D.
window.content.spatial={
  lookup(key){return window.rockBank?.[key]||window.photoPoses?.[key];},
  bind(T,anchor,classic){
    return {model:createElephantTrial(T,anchor,classic),overlay:createRockOverlay(T)};
  },
  scripts:['cameras.js','animation/river-effects.js?v=tap1','animation/lake.js','animation/walker.js?v=hold1','animation/ground-ar.js?v=hold1','animation/hill-rig.js?v=face1','animation/elephant-trial.js?v=body2','animation/rock-bank.js',
    'animation/photo-poses.js','animation/outline-guides.js','animation/hill-profiles.js','animation/hill-body-lines.js?v=body2','animation/rock-overlay.js?v=body2']
};
