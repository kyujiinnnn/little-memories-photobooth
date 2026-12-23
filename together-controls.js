const studio = document.getElementById('togetherPage');
const local = document.getElementById('localVideo');
const remote = document.getElementById('remoteVideo');
const start = document.getElementById('togetherCapture');
const cancel = document.getElementById('togetherCancel');
const delay = document.getElementById('togetherDelay');
const status = document.getElementById('togetherCaptureStatus');
const result = document.getElementById('togetherResult');
const photo = document.getElementById('togetherPhoto');
const download = document.getElementById('togetherDownload');
const counters = [...studio.querySelectorAll('.together-countdown')];
const colors = {
  natural: '#f5dfce', pink: '#ff8ab5', blue: '#75baff',
  lavender: '#b59aff', warm: '#ffb65e'
};
let light = 'natural';
let timer = null;

function camerasReady() {
  return [local, remote].every(video => video.srcObject && video.classList.contains('is-live') && video.readyState >= 2 && video.videoWidth);
}

function showCount(value = '') {
  counters.forEach(counter => { counter.textContent = value; });
}

function updateControls() {
  const ready = camerasReady();
  start.disabled = !ready || timer !== null;
  cancel.disabled = timer === null;
  delay.disabled = timer !== null;
  if (!ready && timer === null) status.textContent = 'Connect both cameras to take a photo.';
  else if (ready && timer === null && !status.dataset.captured) status.textContent = 'Both cameras are ready.';
}

function stopTimer(message) {
  if (timer !== null) clearInterval(timer);
  timer = null;
  showCount();
  if (message) status.textContent = message;
  updateControls();
}

function drawVideo(context, video, x, mirrored) {
  const width = 640, height = 480;
  const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
  const w = video.videoWidth * scale, h = video.videoHeight * scale;
  context.save();
  context.beginPath();
  context.rect(x, 75, width, height);
  context.clip();
  if (mirrored) {
    context.translate(x + width, 75);
    context.scale(-1, 1);
  } else context.translate(x, 75);
  context.drawImage(video, (width - w) / 2, (height - h) / 2, w, h);
  context.restore();
}

function capture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1344;
  canvas.height = 595;
  const context = canvas.getContext('2d');
  context.fillStyle = colors[light];
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#603b3d';
  context.textAlign = 'center';
  context.font = 'bold 27px Georgia';
  context.fillText('LITTLE MEMORIES · TOGETHER', canvas.width / 2, 43);
  drawVideo(context, local, 20, true);
  drawVideo(context, remote, 684, false);
  context.font = '18px Georgia';
  context.fillText('♡  A moment together  ♡', canvas.width / 2, 580);
  const url = canvas.toDataURL('image/png');
  photo.src = url;
  download.href = url;
  result.classList.remove('hidden');
  status.dataset.captured = 'true';
}

start.addEventListener('click', () => {
  if (!camerasReady() || timer !== null) return;
  let seconds = Number(delay.value);
  status.textContent = `Photo in ${seconds} seconds.`;
  showCount(seconds);
  timer = setInterval(() => {
    if (!camerasReady()) {
      stopTimer('Timer stopped because a camera disconnected.');
      return;
    }
    seconds--;
    if (seconds > 0) {
      showCount(seconds);
      status.textContent = `Photo in ${seconds} seconds.`;
      return;
    }
    try {
      capture();
      stopTimer('Photo ready to download.');
      result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch {
      stopTimer('Could not capture the photo. Please try again.');
    }
  }, 1000);
  updateControls();
});
cancel.addEventListener('click', () => stopTimer('Timer canceled.'));

function resetTimer() {
  delete status.dataset.captured;
  result.classList.add('hidden');
  photo.removeAttribute('src');
  download.removeAttribute('href');
  stopTimer();
}
studio.querySelector('.back').addEventListener('click', resetTimer);
studio.querySelector('.together-disconnect').addEventListener('click', resetTimer);
const observer = new MutationObserver(() => {
  if (timer !== null && !camerasReady()) stopTimer('Timer stopped because a camera disconnected.');
  updateControls();
});
[local, remote].forEach(video => {
  observer.observe(video, { attributes: true, attributeFilter: ['class'] });
  video.addEventListener('loadeddata', updateControls);
  video.addEventListener('playing', updateControls);
  video.addEventListener('emptied', updateControls);
});

function applyLight() {
  studio.style.setProperty('--light-color', colors[light]);
  studio.style.setProperty('--light-strength', Number(document.getElementById('lightStrength').value) / 100);
  studio.querySelectorAll('[data-light]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.light === light));
  });
}
studio.querySelectorAll('[data-light]').forEach(button => {
  button.addEventListener('click', () => { light = button.dataset.light; applyLight(); });
});
document.getElementById('lightStrength').addEventListener('input', applyLight);
applyLight();
updateControls();
