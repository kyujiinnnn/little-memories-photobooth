import { GALLERY_LIMIT, listStrips, deleteStrip } from "./gallery-store.js?v=gallery-editor-1";

const grid = document.getElementById("galleryGrid");
const count = document.getElementById("galleryCount");
const feedback = document.getElementById("galleryFeedback");
let imageUrls = [];
let renderVersion = 0;
let editing = false;
if (new URLSearchParams(location.search).has("edited")) {
  feedback.textContent = "Your decorated strip was saved to the Gallery.";
}
const editMode = document.getElementById("galleryEditMode");
function openEditor(strip) {
  const url = new URL("decorate.html", location.href);
  url.searchParams.set("id", strip.id);
  url.searchParams.set("from", "gallery");
  location.href = url.href;
}
editMode.addEventListener("click", () => {
  editing = !editing;
  grid.classList.toggle("gallery-editing", editing);
  editMode.setAttribute("aria-pressed", String(editing));
  editMode.textContent = editing ? "Done editing" : "✏️ Edit photos";
});

function makeEmptySlot(number) {
  const slot = document.createElement("div");
  slot.className = "gallery-slot empty-slot";
  const label = document.createElement("span");
  label.textContent = `Slot ${number}`;
  slot.append(label);
  return slot;
}

const dialog = document.getElementById("photoDialog");
const dialogPhoto = document.getElementById("dialogPhoto");
const dialogDate = document.getElementById("dialogDate");
const dialogDownload = document.getElementById("dialogDownload");
const dialogDelete = document.getElementById("dialogDelete");
const dialogFeedback = document.getElementById("dialogFeedback");
let selectedStrip = null;
let dialogUrl = null;

function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric", month: "short", day: "numeric"
  });
}

function openPreview(strip) {
  if (dialogUrl) URL.revokeObjectURL(dialogUrl);
  selectedStrip = strip;
  dialogUrl = URL.createObjectURL(strip.blob);
  dialogPhoto.src = dialogUrl;
  dialogDownload.href = dialogUrl;
  dialogDownload.download = `little-memories-${strip.id}.png`;
  dialogDate.textContent = formatDate(strip.createdAt);
  dialogFeedback.textContent = "";
  dialogDelete.disabled = false;
  dialog.showModal();
}

document.getElementById("closePhotoDialog").addEventListener("click", () => dialog.close());
document.getElementById("dialogEdit").addEventListener("click", () => {
  const strip = selectedStrip;
  if (!strip) return;
  dialog.close();
  openEditor(strip);
});
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener("close", () => {
  dialogPhoto.removeAttribute("src");
  dialogDownload.removeAttribute("href");
  if (dialogUrl) URL.revokeObjectURL(dialogUrl);
  dialogUrl = null;
  selectedStrip = null;
});
dialogDelete.addEventListener("click", async () => {
  if (!selectedStrip || !window.confirm("Delete this photo strip from this browser? This cannot be undone.")) return;
  const id = selectedStrip.id;
  dialogDelete.disabled = true;
  try {
    await deleteStrip(id);
    dialog.close();
    feedback.textContent = "Photo strip deleted.";
    await renderGallery();
  } catch {
    dialogFeedback.textContent = "Could not delete the strip. Please try again.";
    dialogDelete.disabled = false;
  }
});

function makePhotoSlot(strip, number) {
  const card = document.createElement("article");
  card.className = "gallery-slot filled-slot";
  const url = URL.createObjectURL(strip.blob);
  imageUrls.push(url);

  const preview = document.createElement("button");
  preview.type = "button";
  preview.className = "slot-preview";
  preview.setAttribute("aria-label", `Open photo strip ${number}`);
  const image = document.createElement("img");
  image.src = url;
  image.alt = `Saved photo strip ${number}`;
  preview.append(image);
  preview.addEventListener("click", () => openPreview(strip));

  const date = document.createElement("p");
  date.className = "slot-date";
  date.textContent = (strip.type === "together" ? "Together" : "Solo") + " · " + formatDate(strip.createdAt);
  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "gallery-edit-button solo-text-btn";
  edit.textContent = "Edit";
  edit.addEventListener("click", () => openEditor(strip));
  card.append(preview, date, edit);
  return card;
}

async function renderGallery() {
  const version = ++renderVersion;
  try {
    const strips = await listStrips();
    if (version !== renderVersion) return;
    imageUrls.forEach(url => URL.revokeObjectURL(url));
    imageUrls = [];
    grid.replaceChildren();
    count.textContent = `${strips.length} of ${GALLERY_LIMIT} slots used`;
    for (let i = 0; i < GALLERY_LIMIT; i++) {
      grid.append(i < strips.length ? makePhotoSlot(strips[i], i + 1) : makeEmptySlot(i + 1));
    }
    if (!strips.length) feedback.textContent = "Your completed Solo and Together Booth strips will appear here.";
  } catch {
    if (version === renderVersion) {
      count.textContent = "Local gallery is unavailable in this browser.";
    }
  }
}

window.addEventListener("focus", () => { void renderGallery(); });
window.addEventListener("pagehide", () => imageUrls.forEach(url => URL.revokeObjectURL(url)));
window.addEventListener("pageshow", event => { if (event.persisted) void renderGallery(); });
void renderGallery();








