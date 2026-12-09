'use strict';
const samples=content.samples;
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
  clip.setAttribute('aria-label',spot.name+sample.title+'测试样片');
  document.getElementById('clip-note').textContent = sample.note;
  const isSecond = key === 'second';
  document.getElementById('clip-meta').textContent = isSecond ? '另一机位实拍照片合成 · 6 秒循环' : '原机位实拍照片合成 · 6 秒循环';
  document.getElementById('second-link').hidden = !isSecond;
  clip.poster = isSecond ? window.secondReference.image : primaryReference.image;
  clip.src = isSecond ? window.secondReference.video : spotRoot+'samples/' + sample.file;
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

selectSample('still');
