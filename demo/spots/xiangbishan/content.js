(() => {
const cues=[
  [0,'你看，江边的这座山，像不像一头正低着头喝水的大象？'],
  [5.81,'先找找它的长鼻子。'],
  [8.55,'顺着山坡往下看，有一截石头，一直伸进了漓江。'],
  [13.66,'再往上看，那条铺满绿树的山脊，就是大象宽宽的背。'],
  [19.7,'象鼻和前腿之间，还藏着一个秘密。'],
  [25.54,'你瞧，江水穿过的那道石拱，叫水月洞。'],
  [31.56,'等江面静下来，半圆的洞口和水里的倒影，刚好能拼成一轮圆月。'],
  [39.6,'这就是桂林人常说的，象山水月。']
];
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
const credits='<h2>素材与讲解来源</h2><p>投屏样片采用 S5A-0043 的摄影作品（CC BY 4.0）。机位参考图还使用了螺钉于 2003 年拍摄的象鼻山照片（CC BY-SA 3.0）。</p><a href="spots/xiangbishan/sources.txt" target="_blank" rel="noopener">摄影原作、许可与改编说明</a><p>讲解依据象山景区公开资料编写，由阿里云百炼千问语音合成，使用苏瑶音色。</p><p>卡通象改编自 Poly by Google 的 <a href="https://poly.pizza/m/cx0-TiCjDOx" target="_blank" rel="noopener">Elephant</a>（<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>），调整了造型、配色与模型坐标。</p><a href="https://m.glljsh.com/zh" target="_blank" rel="noopener">桂林两江四湖 · 象山景区</a>';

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
  scripts:['cameras.js','animation/elephant-trial.js','animation/rock-bank.js',
    'animation/photo-poses.js','animation/outline-guides.js','animation/rock-overlay.js']
};
