import { updateStrip } from "./gallery-store.js?v=gallery-editor-1";
import { createAssetLibrary } from "./asset-library-ui.js?v=quick-delete-sticker-1";

const frames = {
  pink: ["#eaa3b4", "#fff0f4"],
  lavender: ["#b6a2dc", "#f2ebff"],
  mint: ["#91c6b1", "#e4fff1"],
  vintage: ["#b18565", "#f5dfbf"]
};

export function createGalleryEditor(onSaved) {
  const byId = id => document.getElementById(id);
  const dialog = byId("galleryEditor");
  const canvas = byId("editorCanvas");
  const frame = byId("editorFrame");
  const size = byId("editorSize");
  const rotation = byId("editorRotation");
  const remove = byId("editorRemove");
  const save = byId("editorSave");
  const status = byId("editorStatus");
  const removeFrame = byId("editorRemoveFrame");
  const frameFit = byId("editorFrameFit");
  const frameStatus = byId("editorFrameStatus");
  const designer = byId("editorFrameDesigner");
  const frameColor = byId("editorFrameColor");
  const accentColor = byId("editorAccentColor");
  const frameHex = byId("editorFrameHex");
  const accentHex = byId("editorAccentHex");
  const pattern = byId("editorPattern");
  const frameWidth = byId("editorFrameWidth");
  const eachPhoto = byId("editorEachPhoto");
  const changeBackground = byId("editorChangeBackground");
  const backgroundColor = byId("editorBackgroundColor");
  const backgroundHex = byId("editorBackgroundHex");
  const backgroundFit = byId("editorBackgroundFit");
  const removeBackground = byId("editorRemoveBackground");
  const photoPattern = byId("editorPhotoPattern");
  const stickerImages = new Map();
  const previewImages = new Map();
  let previewBase = null;
  let stripPreviewCache = null, stripPreviewKey = "", cachedFrameImage = null, cachedBackground = null;
  let strip = null, base = null, baseBlob = null, items = [], selected = -1;
  let frameImage = null, frameName = "";
  let backgroundImage = null;
  let drag = null, version = 0, saving = false;
  let previewFrame = 0;

  function designSettings() {
    return {
      color: frameColor.value, accent: accentColor.value,
      pattern: pattern.value, thickness: Number(frameWidth.value), eachPhoto: eachPhoto.checked,
      changeBackground: changeBackground.checked, background: backgroundColor.value,
      photoPattern: photoPattern.value, backgroundFit: backgroundFit.value
    };
  }
  function setDesignSettings(settings = {}) {
    frameColor.value = settings.color || "#eaa3b4";
    accentColor.value = settings.accent || "#fff0f4";
    frameHex.value = frameColor.value;
    accentHex.value = accentColor.value;
    pattern.value = ["solid", "double", "dots", "hearts", "stars", "flowers"].includes(settings.pattern) ? settings.pattern : "double";
    frameWidth.value = Math.max(0, Math.min(12, settings.thickness == null ? 5 : Number(settings.thickness)));
    eachPhoto.checked = Boolean(settings.eachPhoto);
    changeBackground.checked = Boolean(settings.changeBackground);
    backgroundColor.value = settings.background || "#fff8f5";
    backgroundHex.value = backgroundColor.value;
    backgroundFit.value = ["cover", "contain", "stretch"].includes(settings.backgroundFit) ? settings.backgroundFit : "cover";
    photoPattern.value = ["hearts", "stars", "flowers", "dots", "solid", "double"].includes(settings.photoPattern)
      ? settings.photoPattern : ["hearts", "stars", "flowers", "dots", "double"].includes(settings.pattern)
        ? settings.pattern : "hearts";
  }
  function knownLayout() {
    return base && base.naturalHeight === 1980 && [600, 1224].includes(base.naturalWidth);
  }
  function drawStripBase(context, source, x, y, width, height) {
    if (!knownLayout()) {
      context.drawImage(source, x, y, width, height);
      return;
    }
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    const sx = sw / base.naturalWidth, sy = sh / base.naturalHeight;
    context.save();
    context.translate(x, y);
    context.scale(width / base.naturalWidth, height / base.naturalHeight);
    context.fillStyle = changeBackground.checked ? backgroundColor.value : "#fff8f5";
    if (!changeBackground.checked && !backgroundImage) {
      const sample = document.createElement("canvas");
      sample.width = sample.height = 1;
      const sampleContext = sample.getContext("2d", { willReadFrequently: true });
      sampleContext.drawImage(source, 0, 100 * sy, sx, sy, 0, 0, 1, 1);
      const [red, green, blue] = sampleContext.getImageData(0, 0, 1, 1).data;
      context.fillStyle = "#" + [red, green, blue].map(value => value.toString(16).padStart(2, "0")).join("");
    }
    context.fillRect(0, 0, base.naturalWidth, base.naturalHeight);
    if (backgroundImage && stickerImages.has(backgroundImage)) {
      const image = source === previewBase && previewImages.get(backgroundImage) || stickerImages.get(backgroundImage);
      const w = base.naturalWidth, h = base.naturalHeight;
      const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
      context.save();
      context.beginPath(); context.rect(0, 0, w, h); context.clip();
      if (backgroundFit.value === "stretch") context.drawImage(image, 0, 0, w, h);
      else {
        const scale = (backgroundFit.value === "contain" ? Math.min : Math.max)(w / iw, h / ih);
        context.drawImage(image, (w - iw * scale) / 2, (h - ih * scale) / 2, iw * scale, ih * scale);
      }
      context.restore();
    }
    const columns = base.naturalWidth === 1224 ? 2 : 1;
    for (let col = 0; col < columns; col++) {
      for (let row = 0; row < 4; row++) {
        const px = 30 + col * 624, py = 130 + row * 450;
        context.drawImage(source, px * sx, py * sy, 540 * sx, 405 * sy, px, py, 540, 405);
      }
    }
    context.restore();
  }
  function framePadding() {
    return frame.value === "design" && base
      ? Math.round(base.naturalWidth * Number(frameWidth.value) / 100) : 0;
  }
  function fullSize() {
    const pad = framePadding();
    return { width: base.naturalWidth + pad * 2, height: base.naturalHeight + pad * 2 };
  }
  function drawDesignedFrame(context, w, h, pad) {
    const design = designSettings();
    context.fillStyle = design.color;
    context.fillRect(0, 0, w, h);
    context.fillStyle = context.strokeStyle = design.accent;
    if (design.pattern === "double") {
      context.lineWidth = Math.max(1, pad * .12);
      context.strokeRect(pad * .3, pad * .3, w - pad * .6, h - pad * .6);
      context.strokeRect(pad * .75, pad * .75, w - pad * 1.5, h - pad * 1.5);
    } else if (["dots", "hearts", "stars", "flowers"].includes(design.pattern)) {
      const step = Math.max(6, pad * .9);
      function mark(x, y) {
        if (design.pattern === "dots") {
          context.beginPath();
          context.arc(x, y, Math.max(1, pad * .16), 0, Math.PI * 2);
          context.fill();
        } else {
          context.font = Math.max(4, pad * .65) + "px Georgia";
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText({ hearts: "♥", stars: "★", flowers: "✿" }[design.pattern], x, y);
        }
      }
      for (let x = step / 2; x < w; x += step) { mark(x, pad / 2); mark(x, h - pad / 2); }
      for (let y = pad + step / 2; y < h - pad; y += step) { mark(pad / 2, y); mark(w - pad / 2, y); }
    }
  }
  function selectedControls() {
    const item = items[selected];
    size.disabled = rotation.disabled = remove.disabled = !item;
    size.value = item?.scale || 100;
    rotation.value = item?.rotation || 0;
  }
  function itemStyle(context, item, width) {
    if (item.kind === "png" || item.kind === "image") {
      const image = stickerImages.get(item.value);
      const ratio = image ? (image.naturalHeight || image.height) / (image.naturalWidth || image.width) : 1;
      const scale = Math.min(width * .2, fullSize().height * .25 / ratio) * item.scale / 100;
      return { width: scale, height: scale * ratio };
    }
    const fontSize = width * (item.kind === "text" ? .045 : .095) * item.scale / 100;
    context.font = item.kind === "text"
      ? "700 " + fontSize + "px Georgia"
      : fontSize + "px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
    const measured = Math.min(context.measureText(item.value).width, width * .85);
    return { fontSize, width: measured + fontSize * .3, height: fontSize * 1.3 };
  }
  function render(target, guides = false) {
    if (!base) return;
    const context = target.getContext("2d");
    const { width: w, height: h } = fullSize();
    context.clearRect(0, 0, target.width, target.height);
    context.save();
    context.scale(target.width / w, target.height / h);
    const photoSource = guides && previewBase ? previewBase : base;
    const cacheKey = guides ? JSON.stringify([frame.value, designSettings(), frameFit.value, target.width, target.height]) : "";
    if (guides && stripPreviewCache && stripPreviewKey === cacheKey &&
        cachedFrameImage === frameImage && cachedBackground === backgroundImage) {
      context.drawImage(stripPreviewCache, 0, 0, w, h);
    } else {
    const pad = framePadding();
    if (pad) {
      drawDesignedFrame(context, w, h, pad);
      drawStripBase(context, photoSource, pad, pad, w - pad * 2, h - pad * 2);
    } else drawStripBase(context, photoSource, 0, 0, w, h);
    const colors = frames[frame.value];
    if (colors) {
      const line = w * .018;
      context.strokeStyle = colors[0];
      context.lineWidth = line;
      context.strokeRect(line / 2, line / 2, w - line, h - line);
      context.strokeStyle = colors[1];
      context.lineWidth = w * .004;
      context.strokeRect(line * 1.3, line * 1.3, w - line * 2.6, h - line * 2.6);
    }
    if (frameImage && stickerImages.has(frameImage)) {
      const image = guides && previewImages.get(frameImage) || stickerImages.get(frameImage);
      if (frameFit.value === "stretch") context.drawImage(image, 0, 0, w, h);
      else {
        const iw0 = image.naturalWidth || image.width, ih0 = image.naturalHeight || image.height;
        const scale = (frameFit.value === "cover" ? Math.max : Math.min)(w / iw0, h / ih0);
        const iw = iw0 * scale, ih = ih0 * scale;
        context.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih);
      }
    }
    // Draw per-photo borders last so uploaded frame PNGs cannot cover the pattern.
    if (frame.value === "design" && eachPhoto.checked && base.naturalHeight === 1980 &&
        (base.naturalWidth === 600 || base.naturalWidth === 1224)) {
      const columns = base.naturalWidth === 1224 ? 2 : 1;
      const line = Math.max(5, Math.min(12, pad ? pad * .45 : base.naturalWidth * .018));
      for (let col = 0; col < columns; col++) {
        for (let row = 0; row < 4; row++) {
          const x = pad + col * 624 + 30 - line / 2;
          const y = pad + 130 + row * 450 - line / 2;
          const pw = 540 + line, ph = 405 + line;
          context.strokeStyle = frameColor.value;
          context.lineWidth = line;
          context.strokeRect(x, y, pw, ph);
          if (photoPattern.value === "double") {
            context.strokeStyle = accentColor.value;
            context.lineWidth = Math.max(1, line * .2);
            context.strokeRect(x, y, pw, ph);
          } else if (["hearts", "stars", "flowers"].includes(photoPattern.value)) {
            const motifSize = Math.max(28, Math.min(42, line * 3.2));
            const spacing = Math.max(58, motifSize * 1.65);
            const mark = { hearts: "♥", stars: "★", flowers: "✿" }[photoPattern.value];
            context.save();
            context.font = `bold ${motifSize}px Georgia`;
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.lineWidth = 5;
            context.strokeStyle = "#fff8f5";
            context.fillStyle = accentColor.value;
            const drawMark = (mx, my) => {
              context.strokeText(mark, mx, my);
              context.fillText(mark, mx, my);
            };
            for (let dx = spacing; dx < pw - spacing / 2; dx += spacing) {
              drawMark(x + dx, y);
              drawMark(x + dx, y + ph);
            }
            for (let dy = spacing; dy < ph - spacing / 2; dy += spacing) {
              drawMark(x, y + dy);
              drawMark(x + pw, y + dy);
            }
            context.restore();
          } else if (photoPattern.value === "dots") {
            context.fillStyle = accentColor.value;
            const spacing = Math.max(22, line * 2.5);
            const radius = Math.max(3, line * .45);
            for (let dx = spacing; dx < pw; dx += spacing) {
              for (const edgeY of [y, y + ph]) {
                context.beginPath(); context.arc(x + dx, edgeY, radius, 0, Math.PI * 2); context.fill();
              }
            }
            for (let dy = spacing; dy < ph; dy += spacing) {
              for (const edgeX of [x, x + pw]) {
                context.beginPath(); context.arc(edgeX, y + dy, radius, 0, Math.PI * 2); context.fill();
              }
            }
          }
        }
      }
    }
    if (guides) {
      stripPreviewCache = document.createElement("canvas");
      stripPreviewCache.width = target.width; stripPreviewCache.height = target.height;
      stripPreviewCache.getContext("2d").drawImage(target, 0, 0);
      stripPreviewKey = cacheKey; cachedFrameImage = frameImage; cachedBackground = backgroundImage;
    }
    }
    items.forEach((item, index) => {
      context.save();
      context.translate(item.x * w, item.y * h);
      context.rotate(item.rotation * Math.PI / 180);
      const bounds = itemStyle(context, item, w);
      if (item.kind === "png" || item.kind === "image") {
        const image = guides && previewImages.get(item.value) || stickerImages.get(item.value);
        if (image) context.drawImage(image, -bounds.width / 2, -bounds.height / 2, bounds.width, bounds.height);
      } else {
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillStyle = "#603b3d";
        if (item.kind === "text") {
          context.strokeStyle = "#fff8f3";
          context.lineWidth = bounds.fontSize * .12;
          context.strokeText(item.value, 0, 0, w * .85);
        }
        context.fillText(item.value, 0, 0, w * .85);
      }
      if (guides && index === selected) {
        context.strokeStyle = "#a15d64";
        context.lineWidth = Math.max(2, w * .003);
        context.setLineDash([w * .012, w * .008]);
        context.strokeRect(-bounds.width / 2, -bounds.height / 2, bounds.width, bounds.height);
        context.setLineDash([]);
        const controlRadius = Math.max(9, w * .012);
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([horizontal, vertical]) => {
          const x = horizontal * bounds.width / 2, y = vertical * bounds.height / 2;
          context.beginPath();
          context.fillStyle = "#fffdfb";
          context.strokeStyle = "#a15d64";
          context.lineWidth = Math.max(2, w * .002);
          context.arc(x, y, controlRadius, 0, Math.PI * 2);
          context.fill(); context.stroke();
        });
        const rotateY = -bounds.height / 2 - w * .045;
        const rotateRadius = Math.max(11, w * .016);
        context.beginPath();
        context.moveTo(0, -bounds.height / 2);
        context.lineTo(0, rotateY);
        context.strokeStyle = "#a15d64";
        context.lineWidth = Math.max(2, w * .002);
        context.stroke();
        context.beginPath();
        context.arc(0, rotateY, rotateRadius, 0, Math.PI * 2);
        context.fillStyle = "#fffdfb";
        context.strokeStyle = "#a15d64";
        context.fill(); context.stroke();
        context.fillStyle = "#a34753";
        context.font = `bold ${rotateRadius * 1.45}px Arial, sans-serif`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText("↻", 0, rotateY);
        if (item.kind === "png" || item.kind === "image") {
          context.beginPath();
          context.fillStyle = "#a34753";
          context.strokeStyle = "#fffdfb";
          context.lineWidth = Math.max(2, w * .002);
          context.arc(bounds.width / 2, -bounds.height / 2, controlRadius, 0, Math.PI * 2);
          context.fill(); context.stroke();
          context.fillStyle = "#fffdfb";
          context.font = `bold ${controlRadius * 1.5}px Arial, sans-serif`;
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText("×", bounds.width / 2, -bounds.height / 2 - controlRadius * .03);
        }
      }
      context.restore();
    });
    context.restore();
  }
  function queuePreview() {
    if (previewFrame) return;
    previewFrame = requestAnimationFrame(() => {
      previewFrame = 0;
      if (base) render(canvas, true);
    });
  }
  function refresh() {
    designer.hidden = frame.value !== "design";
    const usedImages = new Set(items.map(item => item.value));
    if (frameImage) usedImages.add(frameImage);
    if (backgroundImage) usedImages.add(backgroundImage);
    for (const value of stickerImages.keys()) {
      if (!usedImages.has(value)) {
        stickerImages.delete(value);
        previewImages.delete(value);
      }
    }
    if (base) {
      eachPhoto.disabled = base.naturalHeight !== 1980 ||
        ![600, 1224].includes(base.naturalWidth);
      changeBackground.disabled = eachPhoto.disabled;
      if (eachPhoto.disabled) { eachPhoto.checked = false; changeBackground.checked = false; }
      const { width, height } = fullSize();
      const scale = Math.min(1, 1000 / Math.max(width, height));
      const previewWidth = Math.max(1, Math.round(width * scale));
      const previewHeight = Math.max(1, Math.round(height * scale));
      if (canvas.width !== previewWidth) canvas.width = previewWidth;
      if (canvas.height !== previewHeight) canvas.height = previewHeight;
    }
    backgroundColor.disabled = backgroundHex.disabled = !changeBackground.checked;
    backgroundFit.disabled = removeBackground.disabled = !backgroundImage;
    photoPattern.disabled = !eachPhoto.checked;
    selectedControls();
    queuePreview();
  }
  function addItem(kind, value) {
    if (!base || items.length >= 20) {
      status.textContent = "You can add up to 20 decorations.";
      return;
    }
    items.push({ kind, value, x: .5, y: .12 + (items.length % 6) * .09, scale: 100, rotation: 0 });
    selected = items.length - 1;
    status.textContent = "";
    refresh();
  }
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  }
  function hit(item, p) {
    const context = canvas.getContext("2d");
    context.save();
    const { width, height } = fullSize();
    const bounds = itemStyle(context, item, width);
    context.restore();
    const x = (p.x - item.x) * width, y = (p.y - item.y) * height;
    const angle = -item.rotation * Math.PI / 180;
    const rx = x * Math.cos(angle) - y * Math.sin(angle);
    const ry = x * Math.sin(angle) + y * Math.cos(angle);
    return Math.abs(rx) <= bounds.width / 2 && Math.abs(ry) <= bounds.height / 2;
  }
  function resizeHandle(item, p) {
    const context = canvas.getContext("2d");
    const { width, height } = fullSize();
    const bounds = itemStyle(context, item, width);
    const radius = Math.max(9, width * .012);
    const rawX = (p.x - item.x) * width, rawY = (p.y - item.y) * height;
    const angle = -item.rotation * Math.PI / 180;
    const x = rawX * Math.cos(angle) - rawY * Math.sin(angle);
    const y = rawX * Math.sin(angle) + rawY * Math.cos(angle);
    const isImage = item.kind === "png" || item.kind === "image";
    const corners = isImage ? [[-1, -1], [-1, 1], [1, 1]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    return corners.some(([horizontal, vertical]) =>
      Math.hypot(x - horizontal * bounds.width / 2, y - vertical * bounds.height / 2) <= radius * 2
    );
  }
  function rotationHandle(item, p) {
    const context = canvas.getContext("2d");
    const { width, height } = fullSize();
    const bounds = itemStyle(context, item, width);
    const rawX = (p.x - item.x) * width, rawY = (p.y - item.y) * height;
    const angle = -item.rotation * Math.PI / 180;
    const x = rawX * Math.cos(angle) - rawY * Math.sin(angle);
    const y = rawX * Math.sin(angle) + rawY * Math.cos(angle);
    const handleY = -bounds.height / 2 - width * .045;
    return Math.hypot(x, y - handleY) <= Math.max(18, width * .027);
  }
  function deleteHandle(item, p) {
    if (item.kind !== "png" && item.kind !== "image") return false;
    const context = canvas.getContext("2d");
    const { width, height } = fullSize();
    const bounds = itemStyle(context, item, width);
    const rawX = (p.x - item.x) * width, rawY = (p.y - item.y) * height;
    const angle = -item.rotation * Math.PI / 180;
    const x = rawX * Math.cos(angle) - rawY * Math.sin(angle);
    const y = rawX * Math.sin(angle) + rawY * Math.cos(angle);
    const radius = Math.max(9, width * .012);
    return Math.hypot(x - bounds.width / 2, y + bounds.height / 2) <= radius * 2;
  }
  canvas.addEventListener("pointerdown", event => {
    if (!base) return;
    const p = point(event);
    if (selected >= 0) {
      const item = items[selected];
      if (deleteHandle(item, p)) {
        items.splice(selected, 1);
        selected = -1;
        status.textContent = "Sticker deleted.";
        refresh();
        return;
      }
      if (rotationHandle(item, p)) {
        const { width, height } = fullSize();
        drag = {
          pointer: event.pointerId,
          mode: "rotate",
          startAngle: Math.atan2((p.y - item.y) * height, (p.x - item.x) * width),
          startRotation: item.rotation
        };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (resizeHandle(item, p)) {
        const { width, height } = fullSize();
        drag = {
          pointer: event.pointerId, mode: "resize",
          startDistance: Math.max(1, Math.hypot((p.x - item.x) * width, (p.y - item.y) * height)),
          startScale: item.scale
        };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
    }
    selected = -1;
    for (let i = items.length - 1; i >= 0; i--) {
      if (hit(items[i], p)) { selected = i; break; }
    }
    if (selected >= 0) {
      drag = { pointer: event.pointerId, dx: p.x - items[selected].x, dy: p.y - items[selected].y };
      canvas.setPointerCapture(event.pointerId);
    }
    refresh();
  });
  canvas.addEventListener("pointermove", event => {
    if (!drag || drag.pointer !== event.pointerId || !items[selected]) return;
    const p = point(event);
    if (drag.mode === "rotate") {
      const { width, height } = fullSize();
      const angle = Math.atan2((p.y - items[selected].y) * height, (p.x - items[selected].x) * width);
      let delta = (angle - drag.startAngle) * 180 / Math.PI;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      items[selected].rotation = Math.max(-180, Math.min(180, drag.startRotation + delta));
      refresh();
      return;
    }
    if (drag.mode === "resize") {
      const { width, height } = fullSize();
      const distance = Math.hypot((p.x - items[selected].x) * width, (p.y - items[selected].y) * height);
      items[selected].scale = Math.max(50, Math.min(200, drag.startScale * distance / drag.startDistance));
      refresh();
      return;
    }
    items[selected].x = Math.max(.03, Math.min(.97, p.x - drag.dx));
    items[selected].y = Math.max(.02, Math.min(.98, p.y - drag.dy));
    queuePreview();
  });
  canvas.addEventListener("wheel", event => {
    if (selected < 0 || !hit(items[selected], point(event))) return;
    event.preventDefault();
    items[selected].scale = Math.max(50, Math.min(200, items[selected].scale + (event.deltaY < 0 ? 8 : -8)));
    refresh();
  }, { passive: false });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(name =>
    canvas.addEventListener(name, () => { drag = null; }));
  frame.addEventListener("change", refresh);
  [[frameColor, frameHex], [accentColor, accentHex], [backgroundColor, backgroundHex]].forEach(([picker, hex]) => {
    picker.addEventListener("input", () => { hex.value = picker.value; refresh(); });
    hex.addEventListener("input", () => {
      const value = hex.value.trim().replace(/^#/, "");
      if (/^[0-9a-f]{6}$/i.test(value)) { picker.value = "#" + value; refresh(); }
    });
    hex.addEventListener("blur", () => { hex.value = picker.value; });
  });
  [pattern, frameWidth, eachPhoto, changeBackground, photoPattern, backgroundFit].forEach(control =>
    control.addEventListener("input", refresh));
  removeBackground.addEventListener("click", () => { backgroundImage = null; refresh(); });
  async function loadStickerImage(value, maxSide = 1000) {
    if (stickerImages.has(value)) return;
    const image = new Image();
    image.src = value;
    await image.decode();
    const source = Math.max(image.naturalWidth, image.naturalHeight) > maxSide
      ? scaledPreview(image, maxSide) : image;
    stickerImages.set(value, source);
    previewImages.set(value, source.width > 1200 || source.height > 1200
      ? scaledPreview(source, 1200) : source);
  }
  function scaledPreview(image, maxSide) {
    const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const copy = document.createElement("canvas");
    copy.width = Math.max(1, Math.round(width * scale));
    copy.height = Math.max(1, Math.round(height * scale));
    copy.getContext("2d").drawImage(image, 0, 0, copy.width, copy.height);
    return copy;
  }
  function readImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }
  function refreshFrameStatus() {
    removeFrame.disabled = !frameImage;
    frameFit.disabled = !frameImage;
    frameStatus.textContent = frameImage
      ? "Custom frame: " + (frameName || "Image")
      : "Transparent PNG recommended. The frame fills the entire strip.";
  }
  removeFrame.addEventListener("click", () => {
    frameImage = null; frameName = "";
    refreshFrameStatus(); refresh();
  });
  frameFit.addEventListener("change", refresh);
  size.addEventListener("input", () => { if (items[selected]) { items[selected].scale = Number(size.value); refresh(); } });
  rotation.addEventListener("input", () => { if (items[selected]) { items[selected].rotation = Number(rotation.value); refresh(); } });
  remove.addEventListener("click", () => {
    if (selected >= 0) items.splice(selected, 1);
    selected = -1;
    refresh();
  });
  byId("editorReset").addEventListener("click", () => {
    items = []; selected = -1; frame.value = "none";
    setDesignSettings();
    frameImage = null; frameName = ""; backgroundImage = null; refreshFrameStatus(); refresh();
  });
  byId("editorClose").addEventListener("click", () => { if (!saving) dialog.close(); });
  dialog.addEventListener("cancel", event => { if (saving) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    if (previewFrame) cancelAnimationFrame(previewFrame);
    previewFrame = 0;
    version++; strip = base = baseBlob = null; items = []; selected = -1; drag = null;
    stickerImages.clear(); previewImages.clear(); previewBase = stripPreviewCache = null;
    stripPreviewKey = ""; cachedFrameImage = cachedBackground = null;
    frameImage = backgroundImage = null; frameName = "";
    canvas.width = canvas.height = 1;
  });
  save.addEventListener("click", async () => {
    if (!strip || !base || saving) return;
    saving = true; save.disabled = true; status.textContent = "Saving edit…";
    try {
      const output = document.createElement("canvas");
      const { width, height } = fullSize();
      output.width = width; output.height = height;
      render(output);
      const blob = await new Promise((resolve, reject) => output.toBlob(
        value => value ? resolve(value) : reject(new Error("Could not create image.")), "image/png"
      ));
      const edit = {
        originalBlob: baseBlob,
        decorations: {
          frame: frame.value, design: designSettings(), frameImage, frameName, frameFit: frameFit.value,
          backgroundImage,
          items: items.map(item => ({ ...item }))
        }
      };
      if (strip.onSave) await strip.onSave(blob, edit);
      else await updateStrip(strip.id, blob, edit);
      if (!strip.stayOpen) dialog.close();
      status.textContent = "Edit saved.";
      try { await onSaved(strip.id); }
      catch (error) { console.error("Saved the strip, but could not notify the page.", error); }
    } catch (error) {
      console.error("Could not save the decorated strip.", error);
      if (error.message === "STRIP_MISSING") status.textContent = "This strip was deleted from the gallery.";
      else if (error.name === "QuotaExceededError") status.textContent = "This browser is low on storage. Remove a large image from the Decoration Library and try again.";
      else if (error.name === "SecurityError") status.textContent = "Browser storage blocked the save. Reopen the site in a regular browser tab.";
      else status.textContent = "Could not save the edit. " + (error.message || "Please try again.");
    } finally {
      saving = false; save.disabled = false;
    }
  });
  const library = createAssetLibrary({
    byId, readImage,
    onUse: async asset => {
      if (!base) return;
      const current = version;
      if (asset.type === "background" && !knownLayout()) throw new Error("Unsupported strip layout.");
      await loadStickerImage(asset.value, asset.type === "sticker" ? 1000 : 2600);
      if (current !== version) return;
      if (asset.type === "frame") {
        frameImage = asset.value; frameName = asset.name; frameFit.value = "contain";
        refreshFrameStatus(); refresh();
      } else if (asset.type === "background") {
        backgroundImage = asset.value;
        if (frame.value !== "design") frameWidth.value = 0;
        frame.value = "design"; changeBackground.checked = true; backgroundFit.value = "cover";
        refresh();
      } else addItem("image", asset.value);
    }
  });
  const borderControls = byId("borderControls");
  const backgroundControls = byId("backgroundControls");
  const tabButtons = [...dialog.querySelectorAll("[data-decoration-tab]")];
  async function selectTab(name) {
    const tab = name === "background" || name === "border" ? name : "sticker";
    tabButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.decorationTab === tab)));
    borderControls.hidden = tab !== "border";
    backgroundControls.hidden = tab !== "background";
    await library.setFilter(tab === "border" ? "frame" : tab);
  }
  tabButtons.forEach(button => button.addEventListener("click", () => { void selectTab(button.dataset.decorationTab); }));
  return async function openEditor(value) {
    const current = ++version;
    strip = value;
    baseBlob = value.originalBlob || value.blob;
    frame.value = value.decorations?.frame === "design" || frames[value.decorations?.frame]
      ? value.decorations.frame : "none";
    setDesignSettings(value.decorations?.design);
    designer.hidden = frame.value !== "design";
    frameImage = value.decorations?.frameImage || null;
    backgroundImage = value.decorations?.backgroundImage || null;
    frameName = value.decorations?.frameName || "";
    frameFit.value = ["contain", "cover", "stretch"].includes(value.decorations?.frameFit)
      ? value.decorations.frameFit : frameImage ? "stretch" : "contain";
    refreshFrameStatus();
    items = (value.decorations?.items || []).map(item => ({ ...item }));
    selected = -1; base = null;
    status.textContent = "Loading photo…"; save.disabled = true;
    dialog.showModal();
    void library.render();
    void selectTab("sticker");
    const url = URL.createObjectURL(baseBlob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (frameImage) await loadStickerImage(frameImage, 2600);
      if (backgroundImage) await loadStickerImage(backgroundImage, 2600);
      await Promise.all(items.filter(item => item.kind === "png" || item.kind === "image").map(item => loadStickerImage(item.value)));
      if (current !== version) return;
      base = image;
      previewBase = scaledPreview(image, 1000);
      status.textContent = ""; save.disabled = false;
      refresh();
    } catch {
      if (current === version) status.textContent = "Could not open this photo.";
    } finally {
      URL.revokeObjectURL(url);
    }
  };
}







