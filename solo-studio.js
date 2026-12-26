// Solo capture and per-shot review.
let options;
let shots = Array(4).fill(null);
let runId = 0;
let running = false;
let finished = false;

const element = id => document.getElementById(id);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const mirror = element("soloMirror");
let mirrored = true;
function updateMirrorPreview() {
  element("soloVideo").classList.toggle("is-unmirrored", !mirrored);
  mirror.setAttribute("aria-pressed", String(mirrored));
}
mirror.addEventListener("click", () => { mirrored = !mirrored; updateMirrorPreview(); });
updateMirrorPreview();

export function configureSoloStudio(config) {
  options = config;
  refreshSoloStudio();
}

export function setSoloStatus(message) {
  element("soloStatus").textContent = message;
}

export function refreshSoloStudio() {
  if (!options) return;
  const cameraOn = Boolean(options.getStream());
  const count = shots.filter(Boolean).length;
  element("soloShotCount").textContent = count + " / 4";
  element("soloCameraOn").disabled = cameraOn;
  element("soloCameraOff").disabled = !cameraOn;
  element("soloStart").disabled = !cameraOn || running || finished || count === 4;
  element("soloStop").disabled = !running;
  element("soloFinish").disabled = running || finished || count !== 4;

  const list = element("soloShots");
  list.replaceChildren();
  shots.forEach((photo, index) => {
    const row = document.createElement("article");
    row.className = "solo-shot";
    const preview = document.createElement("div");
    preview.className = "solo-shot-preview";
    if (photo) {
      const image = document.createElement("img");
      image.src = photo;
      image.alt = "Shot " + (index + 1);
      preview.append(image);
    } else {
      preview.textContent = "Waiting";
    }
    const controls = document.createElement("div");
    controls.className = "solo-shot-controls";
    const title = document.createElement("h3");
    title.textContent = "Shot " + (index + 1);
    const retake = document.createElement("button");
    retake.type = "button";
    retake.textContent = photo ? "Retake" : "Take";
    retake.disabled = !cameraOn || running || finished;
    retake.addEventListener("click", () => { void retakeShot(index); });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Delete";
    remove.disabled = !photo || running || finished;
    remove.addEventListener("click", () => deleteShot(index));
    const flip = document.createElement("button");
    flip.type = "button";
    flip.textContent = "Flip";
    flip.disabled = !photo || running || finished;
    flip.addEventListener("click", () => { void flipShot(index); });
    controls.append(title, retake, remove, flip);
    row.append(preview, controls);
    list.append(row);
  });
}

async function flipShot(index) {
  const original = shots[index];
  if (!original || running || finished) return;
  try {
    const image = new Image();
    image.src = original;
    await image.decode();
    if (shots[index] !== original || running || finished) return;
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
    context.drawImage(image, 0, 0);
    shots[index] = canvas.toDataURL("image/png");
    setSoloStatus("Shot " + (index + 1) + " flipped.");
    refreshSoloStudio();
  } catch {
    setSoloStatus("Could not flip this shot. Please try again.");
  }
}

export function stopSet() {
  const wasRunning = running;
  runId++;
  running = false;
  element("countdown").textContent = "";
  if (wasRunning) setSoloStatus("Set stopped. Review your shots or start again.");
  refreshSoloStudio();
}

export function resetSoloSet() {
  stopSet();
  shots = Array(4).fill(null);
  finished = false;
  element("photoResults").classList.add("hidden");
  element("photoPreview").replaceChildren();
  element("gallerySaveMessage").textContent = "";
  options?.onReset();
  setSoloStatus(options?.getStream()
    ? "Camera is ready. Start a set or take a shot."
    : "Turn on your camera, then start your set.");
  refreshSoloStudio();
}

function captureFrame() {
  const video = element("soloVideo");
  if (!video.videoWidth || !video.videoHeight || video.readyState < 2) {
    throw new Error("Camera preview is not ready yet.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 600;
  const context = canvas.getContext("2d");
  context.filter = options?.getFilter?.() || "none";
  const scale = Math.max(800 / video.videoWidth, 600 / video.videoHeight);
  const width = video.videoWidth * scale;
  const height = video.videoHeight * scale;
  if (mirrored) {
    context.translate(800, 0);
    context.scale(-1, 1);
  }
  context.drawImage(video, (800 - width) / 2, (600 - height) / 2, width, height);
  return canvas.toDataURL("image/png");
}

function animatePrintedStrip(paper, image) {
  const print = async () => {
    const height = image.getBoundingClientRect().height;
    if (!height) return;
    paper.style.height = "0px";
    if (typeof paper.animate === "function") {
      const animation = paper.animate(
        [{ height: "0px" }, { height: height + "px" }],
        { duration: 4200, easing: "linear", fill: "forwards" }
      );
      animation.onfinish = () => { paper.style.height = height + "px"; };
    } else {
      requestAnimationFrame(() => { paper.style.height = height + "px"; });
    }
  };
  image.decode().then(() => requestAnimationFrame(print)).catch(() => {});
}

async function captureShots(indices) {
  if (running || finished || !options.getStream() || !indices.length) return;
  const currentRun = ++runId;
  running = true;
  refreshSoloStudio();
  try {
    for (const index of indices) {
      setSoloStatus("Get ready for shot " + (index + 1) + ".");
      for (let number = 3; number >= 1; number--) {
        if (currentRun !== runId) return;
        element("countdown").textContent = number;
        await delay(1000);
      }
      if (currentRun !== runId || !options.getStream()) return;
      shots[index] = captureFrame();
      element("countdown").textContent = "♡";
      refreshSoloStudio();
      await delay(500);
    }
    if (currentRun === runId) {
      setSoloStatus(shots.every(Boolean)
        ? "All four shots are ready. Review them, then finish your set."
        : "Shot ready. Review your photos or continue the set.");
    }
  } catch (error) {
    if (currentRun === runId) setSoloStatus(error.message || "Could not capture the shot.");
  } finally {
    if (currentRun === runId) {
      running = false;
      element("countdown").textContent = "";
      refreshSoloStudio();
    }
  }
}

export async function startPhotobooth() {
  const missing = shots.flatMap((photo, index) => photo ? [] : [index]);
  await captureShots(missing);
}

export async function retakeShot(index) {
  if (Number.isInteger(index) && index >= 0 && index < 4) await captureShots([index]);
}

export function deleteShot(index) {
  if (running || finished || !Number.isInteger(index) || index < 0 || index >= 4) return;
  shots[index] = null;
  setSoloStatus("Shot deleted. Take it again when you're ready.");
  refreshSoloStudio();
}

export async function finishSet() {
  if (running || finished || !shots.every(Boolean)) return;
  finished = true;
  const finalShots = shots.slice();
  refreshSoloStudio();
  setSoloStatus("Set finished. Your strip is ready below.");
  const results = element("photoResults");
  const preview = element("photoPreview");
  results.classList.remove("hidden");
  preview.textContent = "Preparing your strip…";
  options.onFinish(finalShots);
  try {
    const canvas = await options.buildStrip(finalShots);
    if (!finished || shots.some((photo, index) => photo !== finalShots[index])) return;
    const image = document.createElement("img");
    image.src = canvas.toDataURL("image/png");
    image.alt = "Finished four-photo strip";
    image.className = "solo-print-paper";
    const printer = document.createElement("div");
    printer.className = "instant-print-stage solo-print-stage";
    printer.innerHTML = '<div class="instant-camera-unit"><img class="instant-camera-art" src="assets/instant-camera.png" alt="" aria-hidden="true"><div class="instant-printer-slot" aria-hidden="true"></div></div>';
    const paper = document.createElement("div");
    paper.className = "instant-paper-window";
    paper.append(image);
    printer.append(paper);
    preview.replaceChildren(printer);
    animatePrintedStrip(paper, image);
  } catch {
    preview.textContent = "Could not preview the strip. Try downloading it.";
  }
  if (finished) results.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

export async function retakePhotos() {
  resetSoloSet();
  if (options.getStream()) await startPhotobooth();
}
