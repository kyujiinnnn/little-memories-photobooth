import { listAssets, addAsset, deleteAsset, getAssetValue, compactAsset } from "./asset-library.js?v=library-light-1";

export function createAssetLibrary({ byId, readImage, onUse }) {
  const grid = byId("assetGrid"), preview = byId("assetPreview");
  const status = byId("assetStatus"), input = byId("assetUpload");
  const removeBackground = byId("assetRemoveBackground");
  const add = byId("assetAdd"), use = byId("assetUse"), remove = byId("assetDelete");
  let selected = null;
  let filter = "sticker";
  const compacting = new Set();

  async function thumbnail(value) {
    const image = new Image();
    image.src = value;
    await image.decode();
    const scale = Math.min(1, 180 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", .85);
  }
  async function removePlainBackground(value) {
    const image = new Image();
    image.src = value;
    await image.decode();
    const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    const { data, width, height } = frame;
    const pixelCount = width * height;
    const visited = new Uint8Array(pixelCount);
    const queue = new Int32Array(pixelCount);
    const cornerPoints = [0, width - 1, (height - 1) * width, pixelCount - 1];
    const colors = [];
    for (const index of cornerPoints) {
      const offset = index * 4;
      if (data[offset + 3] < 16) continue;
      const color = [data[offset], data[offset + 1], data[offset + 2]];
      if (!colors.some(existing => Math.hypot(existing[0] - color[0], existing[1] - color[1], existing[2] - color[2]) < 24)) colors.push(color);
    }
    if (!colors.length) return value;
    const distanceAt = index => {
      const offset = index * 4;
      if (data[offset + 3] < 16) return 0;
      let nearest = Infinity;
      for (const color of colors) {
        const distance = Math.hypot(data[offset] - color[0], data[offset + 1] - color[1], data[offset + 2] - color[2]);
        if (distance < nearest) nearest = distance;
      }
      return nearest;
    };
    let head = 0, tail = 0;
    const enqueue = index => {
      if (index < 0 || index >= pixelCount || visited[index] || distanceAt(index) > 58) return;
      visited[index] = 1;
      queue[tail++] = index;
    };
    for (let x = 0; x < width; x++) { enqueue(x); enqueue((height - 1) * width + x); }
    for (let y = 1; y < height - 1; y++) { enqueue(y * width); enqueue(y * width + width - 1); }
    while (head < tail) {
      const index = queue[head++];
      enqueue(index - width); enqueue(index + width);
      if (index % width) enqueue(index - 1);
      if (index % width !== width - 1) enqueue(index + 1);
    }
    for (let index = 0; index < pixelCount; index++) {
      if (!visited[index]) continue;
      const offset = index * 4;
      const distance = distanceAt(index);
      const keep = Math.max(0, Math.min(1, (distance - 18) / 40));
      data[offset + 3] = Math.round(data[offset + 3] * keep);
    }
    context.putImageData(frame, 0, 0);
    return canvas.toDataURL("image/png");
  }
  async function render() {
    try {
      const assets = await listAssets();
      grid.replaceChildren();
      const legacy = [];
      assets.filter(asset => asset.type === filter).slice().reverse().forEach(asset => {
        const tile = document.createElement("div");
        tile.className = "asset-tile";
        const button = document.createElement("button");
        button.type = "button";
        button.className = "asset-tile-open";
        const image = document.createElement("img");
        if (asset.thumbnail) image.src = asset.thumbnail;
        else if (asset.value) legacy.push({ asset, image });
        image.alt = "";
        image.loading = "lazy"; image.decoding = "async";
        const label = document.createElement("span");
        label.textContent = asset.type === "frame" ? "Frame" : asset.type === "background" ? "Background" : "Sticker";
        button.append(image, label);
        button.setAttribute("aria-label", asset.name + " · " + label.textContent);
        button.addEventListener("click", () => {
          selected = asset;
          byId("assetPreviewImage").src = asset.thumbnail || asset.value;
          byId("assetPreviewName").textContent = asset.name + " · " + label.textContent;
          use.textContent = asset.type === "frame" ? "Apply frame" : asset.type === "background" ? "Apply background" : "Place sticker";
          preview.showModal();
        });
        tile.append(button);
        if (asset.type === "sticker") {
          const quickDelete = document.createElement("button");
          quickDelete.type = "button";
          quickDelete.className = "asset-delete-quick";
          quickDelete.textContent = "×";
          quickDelete.setAttribute("aria-label", "Delete " + asset.name);
          quickDelete.title = "Delete sticker";
          quickDelete.addEventListener("click", async event => {
            event.stopPropagation();
            quickDelete.disabled = true;
            try {
              await deleteAsset(asset.id);
              status.textContent = "Sticker removed from your library.";
              await render();
            } catch {
              status.textContent = "Could not delete this sticker.";
              quickDelete.disabled = false;
            }
          });
          tile.append(quickDelete);
        }
        grid.append(tile);
      });
      // Older uploads were stored at full size. Make small thumbnails once.
      void (async () => {
        for (const { asset, image } of legacy) {
          if (compacting.has(asset.id)) continue;
          compacting.add(asset.id);
          try {
            const thumb = await thumbnail(asset.value);
            image.src = thumb;
            await compactAsset(asset.id, thumb);
          } catch { /* Keep the original available. */ }
          finally { compacting.delete(asset.id); }
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      })();
      if (!assets.some(asset => asset.type === filter)) status.textContent = "No " + filter + "s yet. Upload one above.";
    } catch {
      status.textContent = "The local library is unavailable in this browser.";
    }
  }
  add.addEventListener("click", async () => {
    const file = input.files[0];
    if (!file) { status.textContent = "Choose an image first."; return; }
    if (file.type && !file.type.startsWith("image/")) {
      status.textContent = "Please choose an image file."; return;
    }
    add.disabled = true;
    try {
      let value = await readImage(file);
      if (byId("assetType").value === "sticker" && removeBackground.checked) {
        status.textContent = "Removing a plain background on this device…";
        value = await removePlainBackground(value);
      }
      const thumb = await thumbnail(value);
      await addAsset({ type: byId("assetType").value, name: file.name, value, thumbnail: thumb });
      input.value = "";
      status.textContent = "Added to your library.";
      await render();
    } catch {
      status.textContent = "Could not save this image to the local library.";
    } finally { add.disabled = false; }
  });
  use.addEventListener("click", async () => {
    if (!selected) return;
    try {
      const value = await getAssetValue(selected);
      if (!value) throw new Error("Decoration unavailable.");
      await onUse({ ...selected, value });
      preview.close();
    } catch { status.textContent = "Could not open this decoration."; preview.close(); }
  });
  remove.addEventListener("click", async () => {
    if (!selected || !window.confirm("Delete this decoration from your library?")) return;
    try {
      await deleteAsset(selected.id);
      preview.close();
      status.textContent = "Removed from your library.";
      await render();
    } catch { status.textContent = "Could not delete this decoration."; preview.close(); }
  });
  byId("assetClose").addEventListener("click", () => preview.close());
  preview.addEventListener("close", () => {
    selected = null;
    byId("assetPreviewImage").removeAttribute("src");
  });
  return {
    render,
    setFilter(value) {
      filter = value;
      byId("assetType").value = value;
      return render();
    }
  };
}
