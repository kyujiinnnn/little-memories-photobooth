import { saveStrip, updateStrip, getStrip } from './gallery-store.js?v=decorate-page-tabs-1';
import { getPhotoFilterCss, photoFilters } from './photo-filters.js?v=feature-bundle-1';

const studio = document.getElementById('togetherPage');
const local = document.getElementById('localVideo');
const remote = document.getElementById('remoteVideo');
const start = document.getElementById('togetherCapture');
const cancel = document.getElementById('togetherCancel');
const delay = document.getElementById('togetherDelay');
const status = document.getElementById('togetherCaptureStatus');
const result = document.getElementById('togetherResult');
const photo = document.getElementById('togetherPhoto');
const printPaper = document.getElementById('togetherPaper');
const download = document.getElementById('togetherDownload');
const bottomDownload = document.getElementById('togetherDownloadBottom');
const yourDownload = document.getElementById('yourStripDownload');
const friendDownload = document.getElementById('friendStripDownload');
const galleryStatus = document.getElementById('togetherGalleryStatus');
const gallerySave = document.getElementById('togetherSaveGallery');
const rounds = document.getElementById('togetherRounds');
const count = document.getElementById('togetherRoundCount');
const counters = [...studio.querySelectorAll('.together-countdown')];
const mirror = document.getElementById('togetherMirror');
const filterSelect = document.getElementById('togetherPhotoFilter');
const colors = {
  natural: '#f5dfce', pink: '#ff8ab5', blue: '#75baff',
  lavender: '#b59aff', warm: '#ffb65e'
};
let light = 'natural';
let photoFilter = 'natural';
let mirrored = true;
let remoteMirrored = false;
let pairs = Array(4).fill(null);
let flipped = Array(4).fill(false);
let running = false;
let runId = 0;
let syncReady = false;
let session = null;
let countdownTimer = null;
let galleryId = null;
let galleryGeneration = 0;
let galleryQueue = Promise.resolve();
let lastQueued = null;
let resultCanvas = null;
let finishedBlob = null;
let finishedEdit = null;
let resultState = null;
let editedUrl = null;

function clearFinishedEdit() {
  finishedBlob = finishedEdit = resultState = null;
  if (editedUrl) URL.revokeObjectURL(editedUrl);
  editedUrl = null;
}
function canvasBlob(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(
    value => value ? resolve(value) : reject(new Error('Could not create strip.')), 'image/png'
  ));
}

function sameGalleryState(state) {
  return state && state.light === light &&
    state.pairs.every((pair, index) => pair === pairs[index]) &&
    state.flipped.every((value, index) => value === flipped[index]);
}
function saveTogetherGallery(force = false) {
  if (!resultCanvas || running || !pairs.every(Boolean) || (!force && sameGalleryState(lastQueued))) return;
  lastQueued = { pairs: pairs.slice(), flipped: flipped.slice(), light };
  const generation = galleryGeneration;
  const canvas = resultCanvas;
  const editedBlob = finishedBlob;
  const edit = finishedEdit;
  galleryStatus.textContent = 'Saving to this browser’s gallery…';
  galleryQueue = galleryQueue.catch(() => {}).then(async () => {
    if (generation !== galleryGeneration) return;
    try {
      let savedId = galleryId;
      const blob = editedBlob || await canvasBlob(canvas);
      if (savedId !== null) {
        try {
          await updateStrip(savedId, blob, edit);
        } catch (error) {
          if (error.message !== 'STRIP_MISSING') throw error;
          savedId = await saveStrip(blob, 'together');
          if (edit) await updateStrip(savedId, blob, edit);
        }
      } else {
        savedId = await saveStrip(blob, 'together');
        if (edit) await updateStrip(savedId, blob, edit);
      }
      if (generation === galleryGeneration) {
        galleryId = savedId;
        galleryStatus.textContent = 'Saved to this browser’s gallery.';
      }
    } catch (error) {
      if (generation !== galleryGeneration) return;
      lastQueued = null;
      galleryStatus.textContent = error.message === 'GALLERY_FULL'
        ? 'Your 15 gallery slots are full. Delete a strip, then try Save to Gallery again.'
        : 'Could not save locally. You can still download the strip.';
    }
  });
}
gallerySave.addEventListener('click', () => saveTogetherGallery(true));
document.getElementById('togetherEditStrip').addEventListener('click', async () => {
  if (!resultCanvas) return;
  saveTogetherGallery(true);
  await galleryQueue;
  if (galleryId === null) {
    galleryStatus.textContent = 'Could not save the strip to your Gallery.';
    return;
  }
  const url = new URL('decorate.html', location.href);
  url.searchParams.set('id', galleryId);
  url.searchParams.set('from', 'together');
  location.href = url.href;
});
const decorateChannel = new BroadcastChannel('little-memories-gallery');
decorateChannel.addEventListener('message', async event => {
  if (event.data?.type !== 'strip-updated' || event.data.id !== galleryId) return;
  const updated = await getStrip(galleryId);
  if (!updated) return;
  finishedBlob = updated.blob;
  finishedEdit = updated.decorations
    ? { originalBlob: updated.originalBlob, decorations: updated.decorations } : null;
  if (editedUrl) URL.revokeObjectURL(editedUrl);
  editedUrl = URL.createObjectURL(updated.blob);
  photo.src = download.href = editedUrl;
  galleryStatus.textContent = 'Decorated strip updated.';
});

function sendSession(message) {
  const detail = { message, ok: false };
  window.dispatchEvent(new CustomEvent('together-session-send', { detail }));
  return detail.ok;
}
function clearRemoteCountdown() {
  if (countdownTimer !== null) clearInterval(countdownTimer);
  countdownTimer = null;
  showCount();
}

function camerasReady() {
  return [local, remote].every(video => video.srcObject &&
    video.classList.contains('is-live') && video.readyState >= 2 && video.videoWidth);
}
function showCount(value = '') {
  counters.forEach(counter => { counter.textContent = value; });
}
function updateControls() {
  const complete = pairs.every(Boolean);
  start.disabled = !camerasReady() || !syncReady || running || complete;
  cancel.disabled = !running;
  delay.disabled = running;
  filterSelect.disabled = running || pairs.some(Boolean);
  const completed = pairs.filter(Boolean).length;
  count.textContent = completed + ' / 4 Photos';
  document.querySelectorAll('#togetherStepper > span').forEach((step, index) => {
    step.classList.toggle('is-complete', index < completed);
    step.classList.toggle('is-current', completed < 4 && index === completed);
  });
}
function applyPhotoFilter(notify = false) {
  if (!(filterSelect.value in photoFilters)) filterSelect.value = 'natural';
  photoFilter = filterSelect.value;
  const filter = getPhotoFilterCss(photoFilter);
  local.style.filter = filter;
  remote.style.filter = filter;
  if (notify && syncReady) {
    sendSession({ type: 'filter', id: session?.id || crypto.randomUUID(), filter: photoFilter });
  }
}
filterSelect.addEventListener('change', () => applyPhotoFilter(true));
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
  syncReady = event.detail === 'synced';
  if (!syncReady && running) stopTimer('Photo sync disconnected. Reconnect to continue.', false);
  else {
    if (syncReady && !running && !pairs.some(Boolean)) status.textContent = 'Photo sync ready. Either person can start.';
    renderAll();
  }
});
updateMirrorPreview();

function drawVideo(context, video, x, mirrorView, filter = 'none') {
  const width = 640, height = 480;
  const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
  const w = video.videoWidth * scale, h = video.videoHeight * scale;
  context.save();
  context.filter = filter;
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
  const filter = getPhotoFilterCss(photoFilter);
  drawVideo(context, local, 0, mirrored, filter);
  drawVideo(context, remote, 640, remoteMirrored, filter);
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
    clearFinishedEdit();
    resultCanvas = null;
    result.classList.add('hidden');
    photo.removeAttribute('src');
    download.removeAttribute('href');
    bottomDownload.removeAttribute('href');
    bottomDownload.setAttribute('aria-disabled', 'true');
    yourDownload.removeAttribute('href');
    friendDownload.removeAttribute('href');
    return;
  }
  if (resultCanvas && sameGalleryState(resultState)) return;
  clearFinishedEdit();
  resultState = { pairs: pairs.slice(), flipped: flipped.slice(), light };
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
  resultCanvas = canvas;
  photo.src = url;
  animatePrintedStrip(printPaper, photo);
  download.href = url;
  bottomDownload.href = url;
  bottomDownload.setAttribute('aria-disabled', 'false');
  yourDownload.href = yourStrip.toDataURL('image/png');
  friendDownload.href = friendStrip.toDataURL('image/png');
  result.classList.remove('hidden');
  saveTogetherGallery();
}
function animatePrintedStrip(paper, image) {
  const print = () => {
    const height = image.getBoundingClientRect().height;
    if (!height) return;
    paper.style.height = '0px';
    if (typeof paper.animate === 'function') {
      const animation = paper.animate(
        [{ height: '0px' }, { height: height + 'px' }],
        { duration: 4200, easing: 'linear', fill: 'forwards' }
      );
      animation.onfinish = () => { paper.style.height = height + 'px'; };
    } else {
      requestAnimationFrame(() => { paper.style.height = height + 'px'; });
    }
  };
  image.decode().then(() => requestAnimationFrame(print)).catch(() => {});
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
      const placeholders = document.createElement('div');
      placeholders.className = 'together-round-placeholders';
      [['📷', 'You'], ['📷', 'Friend']].forEach(([icon, label]) => {
        const placeholder = document.createElement('div');
        placeholder.className = 'together-round-placeholder';
        const symbol = document.createElement('span');
        symbol.textContent = icon;
        symbol.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span');
        name.textContent = label;
        placeholder.append(symbol, name);
        placeholders.append(placeholder);
      });
      card.append(placeholders);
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
    addButton(pair ? 'Retake' : 'Take', running || !syncReady || !camerasReady(), () => void runRounds([index]));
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
function stopTimer(message, notify = true) {
  if (notify && session) sendSession({ type: 'stop', id: session.id });
  session = null;
  runId++;
  running = false;
  clearRemoteCountdown();
  if (message) status.textContent = message;
  renderAll();
}
async function runRounds(indices) {
  if (running || !syncReady || !camerasReady() || !indices.length) return;
  const current = ++runId;
  const id = crypto.randomUUID();
  session = { id, owner: true };
  running = true;
  if (!sendSession({ type: 'start', id, filter: photoFilter })) {
    stopTimer('Could not start photo sync.', false);
    return;
  }
  renderAll();
  try {
    for (const index of indices) {
      if (current !== runId) return;
      if (!sendSession({ type: 'round', id, index, seconds: Number(delay.value) })) {
        stopTimer('Photo sync disconnected. Reconnect to continue.', false);
        return;
      }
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
      const pair = capturePair();
      if (!sendSession({ type: 'photo', id, index, image: pair.toDataURL('image/jpeg', .9) })) {
        stopTimer('Could not share this round. Reconnect and try again.');
        return;
      }
      pairs[index] = pair;
      flipped[index] = false;
      showCount('♡');
      updateControls();
      renderRounds();
      await wait(400);
    }
    if (current === runId) {
      sendSession({ type: 'end', id });
      stopTimer(pairs.every(Boolean) ? 'All 8 photos are ready to download.' : 'Round ready.', false);
      if (pairs.every(Boolean)) result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  } catch {
    if (current === runId) stopTimer('Could not capture this round. Please try again.');
  }
}

async function receivePhoto(message, currentSession) {
  const image = new Image();
  image.src = message.image;
  await image.decode();
  if (session !== currentSession) return;
  const pair = document.createElement('canvas');
  pair.width = 1280;
  pair.height = 480;
  const context = pair.getContext('2d');
  // Each person sees their own photos in the left column.
  context.drawImage(image, 640, 0, 640, 480, 0, 0, 640, 480);
  context.drawImage(image, 0, 0, 640, 480, 640, 0, 640, 480);
  pairs[message.index] = pair;
  flipped[message.index] = false;
  updateControls();
  renderRounds();
}

window.addEventListener('together-session-message', async event => {
  const message = event.detail;
  if (!message || typeof message.id !== 'string') return;
  if (message.type === 'filter') {
    if (message.filter in photoFilters) {
      filterSelect.value = message.filter;
      applyPhotoFilter();
    }
    return;
  }
  if (message.type === 'start') {
    // If both people start together, the same session wins on both screens.
    if (session && session.id <= message.id) return;
    if (running) stopTimer(null, false);
    session = { id: message.id, owner: false, pending: [] };
    if (message.filter in photoFilters) {
      filterSelect.value = message.filter;
      applyPhotoFilter();
    }
    running = true;
    status.textContent = 'Your friend started the photo set.';
    renderAll();
    return;
  }
  const currentSession = session;
  if (!currentSession || currentSession.id !== message.id) return;
  if (message.type === 'stop') {
    stopTimer('Set stopped. Completed rounds are kept.', false);
    return;
  }
  if (currentSession.owner) return;
  if (message.type === 'round') {
    if (!Number.isInteger(message.index) || message.index < 0 || message.index > 3 ||
        ![3, 5, 10].includes(message.seconds)) return;
    clearRemoteCountdown();
    const end = Date.now() + message.seconds * 1000;
    const tick = () => {
      const seconds = Math.max(1, Math.ceil((end - Date.now()) / 1000));
      showCount(seconds);
      status.textContent = 'Round ' + (message.index + 1) + ' in ' + seconds + ' seconds.';
    };
    tick();
    countdownTimer = setInterval(tick, 200);
    return;
  }
  if (message.type === 'photo') {
    if (!Number.isInteger(message.index) || message.index < 0 || message.index > 3 ||
        typeof message.image !== 'string' || !message.image.startsWith('data:image/jpeg;base64,')) return;
    clearRemoteCountdown();
    showCount('♡');
    const pending = receivePhoto(message, currentSession).catch(() => {
      if (session === currentSession) stopTimer('Could not receive this round. Please retake it.');
    });
    currentSession.pending.push(pending);
    return;
  }
  if (message.type === 'end') {
    await Promise.all(currentSession.pending);
    if (session !== currentSession) return;
    stopTimer(pairs.every(Boolean) ? 'All 8 photos are ready to download.' : 'Round ready.', false);
    if (pairs.every(Boolean)) result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
});
start.addEventListener('click', () => {
  const missing = pairs.flatMap((pair, index) => pair ? [] : [index]);
  void runRounds(missing);
});
cancel.addEventListener('click', () => stopTimer('Set stopped. Your completed rounds are kept.'));
function reset() {
  clearFinishedEdit();
  galleryGeneration++;
  galleryId = null;
  lastQueued = null;
  resultCanvas = null;
  galleryStatus.textContent = '';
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
  ['loadeddata', 'playing', 'emptied'].forEach(event => video.addEventListener(event, () => {
    if (running && !camerasReady()) stopTimer('A camera disconnected. Reconnect before continuing.');
    else renderAll();
  }));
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
applyPhotoFilter();
renderAll();










