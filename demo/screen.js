'use strict';
const samples = {
  still: {file:'scene.mp4', title:'固定机位', note:'水面轻微起伏。保持手机稳定，观察象鼻尖是否贴在水线附近。'},
  zoom: {file:'scene-push-in.mp4', title:'缓慢推近', note:'画面逐渐放大至 1.28 倍，再回到原位。观察描边和象形是否始终随山体一起缩放。'},
  tilt: {file:'scene-oblique.mp4', title:'斜视透视', note:'画面左侧缓慢向内倾斜，再回正。保持手机不动，观察象鼻与山背两端是否一同贴合。'},
  cover: {file:'scene-occlusion.mp4', title:'遮挡重现', note:'遮挡从左侧扫入，第 2 至 3.5 秒覆盖整幅山体。观察形象是否在完全遮挡后隐去、画面恢复时重新出现。'},
  second: {file:'scene-second.mp4', title:'实拍对照', note:'切换到另一张同侧实拍。手机相机会自动匹配参考机位，观察镜头重新对准时的贴合效果。'}
};
const clip = document.getElementById('clip');
const player = document.getElementById('player');
const toggle = document.getElementById('toggle');
const errorText = document.getElementById('play-error');

function syncPlayback() {
  toggle.textContent = clip.paused ? '播放样片' : '暂停样片';
}
function play() {
  return clip.play().catch(error => {
    if (error.name !== 'AbortError') syncPlayback();
  });
}
function selectSample(key) {
  const sample = samples[key];
  errorText.hidden = true;
  clip.setAttribute('aria-label','象鼻山'+sample.title+'测试样片');
  document.getElementById('clip-note').textContent = sample.note;
  const isSecond = key === 'second';
  document.getElementById('clip-meta').textContent = isSecond ? '另一机位实拍照片合成 · 6 秒循环' : '原机位实拍照片合成 · 6 秒循环';
  document.getElementById('second-link').hidden = !isSecond;
  clip.poster = isSecond ? window.secondReference.image : 'assets/landscape.jpg';
  clip.src = isSecond ? window.secondReference.video : 'assets/' + sample.file;
  clip.load();
  play();
}
document.getElementById('clip-picker').addEventListener('change',event => {
  if (event.target.name === 'clip' && samples[event.target.value]) selectSample(event.target.value);
});
clip.addEventListener('error',() => {
  errorText.textContent = '这段样片未能播放，请重新打开投屏页，或选择其他片段。';
  errorText.hidden = false;
});
clip.addEventListener('play',syncPlayback);
clip.addEventListener('pause',syncPlayback);
syncPlayback();
toggle.addEventListener('click',() => {
  if (clip.paused) play();
  else clip.pause();
});
document.getElementById('full').addEventListener('click',() => {
  play();
  if (player.requestFullscreen) player.requestFullscreen().catch(() => player.classList.add('expanded'));
  else player.classList.add('expanded');
});
document.getElementById('leave').addEventListener('click',() => {
  if (document.fullscreenElement) document.exitFullscreen();
  player.classList.remove('expanded');
});
addEventListener('keydown',event => {
  if (event.key === 'Escape') player.classList.remove('expanded');
});
