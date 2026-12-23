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
const yourDownload = document.getElementById('yourStripDownload');
const friendDownload = document.getElementById('friendStripDownload');
const rounds = document.getElementById('togetherRounds');
const count = document.getElementById('togetherRoundCount');
const counters = [...studio.querySelectorAll('.together-countdown')];
const mirror = document.getElementById('togetherMirror');
const colors = {
  natural: '#f5dfce', pink: '#ff8ab5', blue: '#75baff',
  lavender: '#b59aff', warm: '#ffb65e'
};
let light = 'natural';
let mirrored = true;
let remoteMirrored = false;
let pairs = Array(4).fill(null);
let flipped = Array(4).fill(false);
let running = false;
let runId = 0;

function camerasReady() {
  return [local, remote].every(video => video.srcObject &&
    video.classList.contains('is-live') && video.readyState >= 2 && video.videoWidth);
}
function showCount(value = '') {
  counters.forEach(counter => { counter.textContent = value; });
}
function updateControls() {
  const complete = pairs.every(Boolean);
  start.disabled = !camerasReady() || running || complete;
  cancel.disabled = !running;
  delay.disabled = running;
  count.textContent = pairs.filter(Boolean).length + ' / 4';
}
function updateMirrorPreview() {
  local.classList.toggle('is-unmirrored', !mirrored);
  mirror.setAttribute('aria-pressed', String(mirrored));
}
mirror.addEventListener('click', () => {
  mirrored = !mirrored;
  updateMirrorPreview();
  window.dispatchEvent(new CustomEvent('together-mirror-change'));
});
window.addEventListener('together-remote-mirror', event => {
  remoteMirrored = event.detail === true;
  remote.classList.toggle('is-remote-mirrored', remoteMirrored);
});
window.addEventListener('together-view-sync', event => {
  const messages = {
    waiting: 'View sync waiting for your friend.',
    connecting: 'Connecting view sync…',
    synced: 'Friend’s Flip view is synced.'
  };
  document.getElementById('remoteViewStatus').textContent = messages[event.detail] || messages.waiting;
});
updateMirrorPreview();

function drawVideo(context, video, x, mirrorView) {
  const width = 640, height = 480;
  const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
  const w = video.videoWidth * scale, h = video.videoHeight * scale;
  context.save();
  context.beginPath();
  context.rect(x, 0, width, height);
  context.clip();
  context.translate(mirrorView ? x + width : x, 0);
  if (mirrorView) context.scale(-1, 1);
  context.drawImage(video, (width - w) / 2, (height - h) / 2, w, h);
  context.restore();
}
function capturePair() {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 480;
  const context = canvas.getContext('2d');
  drawVideo(context, local, 0, mirrored);
  drawVideo(context, remote, 640, remoteMirrored);
  return canvas;
}
function drawPair(context, pair, x, y, flip, gap = 0) {
  context.drawImage(pair, 0, 0, 640, 480, x, y, 640, 480);
  context.drawImage(pair, 640, 0, 640, 480, x + 640 + gap, y, 640, 480);
  if (!flip) return;
  context.save();
  context.translate(x + 640, y);
  context.scale(-1, 1);
  context.drawImage(pair, 0, 0, 640, 480, 0, 0, 640, 480);
  context.restore();
}
function buildPersonStrip(person) {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 1980;
  const context = canvas.getContext('2d');
  context.fillStyle = colors[light];
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#754b50';
  context.textAlign = 'center';
  context.font = 'bold 36px Georgia';
  context.fillText('LITTLE MEMORIES ♡', 300, 55);
  context.font = '20px Arial';
  context.fillText(person === 0 ? 'Your together strip' : "Friend’s together strip", 300, 95);
  pairs.forEach((pair, index) => {
    const y = 130 + index * 450;
    context.save();
    context.translate(30, y);
    if (person === 0 && flipped[index]) {
      context.translate(540, 0);
      context.scale(-1, 1);
    }
    context.drawImage(pair, person * 640, 0, 640, 480, 0, 0, 540, 405);
    context.restore();
  });
  context.font = '20px Georgia';
  context.fillText('♡ Thank you for making memories ♡', 300, canvas.height - 25);
  return canvas;
}
function renderResult() {
  if (running || !pairs.every(Boolean)) {
    result.classList.add('hidden');
    photo.removeAttribute('src');
    download.removeAttribute('href');
    yourDownload.removeAttribute('href');
    friendDownload.removeAttribute('href');
    return;
  }
  const yourStrip = buildPersonStrip(0);
  const friendStrip = buildPersonStrip(1);
  const canvas = document.createElement('canvas');
  canvas.width = 1224;
  canvas.height = 1980;
  const context = canvas.getContext('2d');
  context.fillStyle = colors[light];
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#754b50';
  context.textAlign = 'center';
  context.font = 'bold 36px Georgia';
  context.fillText('LITTLE MEMORIES ♡', canvas.width / 2, 55);
  context.font = '20px Arial';
  context.fillText('A little moment to remember', canvas.width / 2, 95);
  // Place only the photos from each strip beneath the shared heading.
  context.drawImage(yourStrip, 0, 120, 600, 1780, 0, 120, 600, 1780);
  context.drawImage(friendStrip, 0, 120, 600, 1780, 624, 120, 600, 1780);
  context.font = '20px Georgia';
  context.fillText('♡ Thank you for making memories ♡', canvas.width / 2, canvas.height - 25);
  const url = canvas.toDataURL('image/png');
  photo.src = url;
  download.href = url;
  yourDownload.href = yourStrip.toDataURL('image/png');
  friendDownload.href = friendStrip.toDataURL('image/png');
  result.classList.remove('hidden');
}
function renderRounds() {
  rounds.replaceChildren();
  pairs.forEach((pair, index) => {
    const card = document.createElement('article');
    card.className = 'together-round';
    const title = document.createElement('h3');
    title.textContent = 'Round ' + (index + 1);
    card.append(title);
    if (pair) {
      const preview = document.createElement('canvas');
      preview.width = 640;
      preview.height = 240;
      const context = preview.getContext('2d');
      context.scale(.5, .5);
      drawPair(context, pair, 0, 0, flipped[index]);
      preview.setAttribute('aria-label', 'Photos from round ' + (index + 1));
      card.append(preview);
    } else {
      const waiting = document.createElement('p');
      waiting.textContent = 'Waiting for two photos';
      card.append(waiting);
    }
    const actions = document.createElement('div');
    actions.className = 'together-round-actions';
    function addButton(label, disabled, action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'solo-text-btn';
      button.textContent = label;
      button.disabled = disabled;
      button.addEventListener('click', action);
      actions.append(button);
    }
    addButton(pair ? 'Retake' : 'Take', running || !camerasReady(), () => void runRounds([index]));
    addButton('Delete', running || !pair, () => {
      pairs[index] = null;
      flipped[index] = false;
      status.textContent = 'Round deleted. Take it again when ready.';
      renderAll();
    });
    addButton('Flip my photo', running || !pair, () => {
      flipped[index] = !flipped[index];
      renderAll();
    });
    card.append(actions);
    rounds.append(card);
  });
}
function renderAll() {
  updateControls();
  renderRounds();
  renderResult();
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
function stopTimer(message) {
  runId++;
  running = false;
  showCount();
  if (message) status.textContent = message;
  renderAll();
}
async function runRounds(indices) {
  if (running || !camerasReady() || !indices.length) return;
  const current = ++runId;
  running = true;
  renderAll();
  try {
    for (const index of indices) {
      for (let seconds = Number(delay.value); seconds > 0; seconds--) {
        if (current !== runId) return;
        if (!camerasReady()) {
          stopTimer('A camera disconnected. Reconnect before continuing.');
          return;
        }
        status.textContent = 'Round ' + (index + 1) + ' in ' + seconds + ' seconds.';
        showCount(seconds);
        await wait(1000);
      }
      if (current !== runId) return;
      if (!camerasReady()) {
        stopTimer('A camera disconnected. Reconnect before continuing.');
        return;
      }
      pairs[index] = capturePair();
      flipped[index] = false;
      showCount('♡');
      renderRounds();
      await wait(400);
    }
    if (current === runId) {
      stopTimer(pairs.every(Boolean) ? 'All 8 photos are ready to download.' : 'Round ready.');
      if (pairs.every(Boolean)) result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  } catch {
    if (current === runId) stopTimer('Could not capture this round. Please try again.');
  }
}
start.addEventListener('click', () => {
  const missing = pairs.flatMap((pair, index) => pair ? [] : [index]);
  void runRounds(missing);
});
cancel.addEventListener('click', () => stopTimer('Set stopped. Your completed rounds are kept.'));
function reset() {
  pairs = Array(4).fill(null);
  flipped = Array(4).fill(false);
  stopTimer('Connect both cameras to start a set.');
}
studio.querySelector('.back').addEventListener('click', reset);
studio.querySelector('.together-disconnect').addEventListener('click', reset);
const observer = new MutationObserver(() => {
  if (running && !camerasReady()) stopTimer('A camera disconnected. Reconnect before continuing.');
  else renderAll();
});
[local, remote].forEach(video => {
  observer.observe(video, { attributes: true, attributeFilter: ['class'] });
  ['loadeddata', 'playing', 'emptied'].forEach(event => video.addEventListener(event, renderAll));
});
function applyLight() {
  studio.style.setProperty('--light-color', colors[light]);
  studio.style.setProperty('--light-strength', Number(document.getElementById('lightStrength').value) / 100);
  studio.querySelectorAll('[data-light]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.light === light));
  });
}
studio.querySelectorAll('[data-light]').forEach(button => {
  button.addEventListener('click', () => {
    light = button.dataset.light;
    applyLight();
    renderResult();
  });
});
document.getElementById('lightStrength').addEventListener('input', applyLight);
applyLight();
renderAll();
