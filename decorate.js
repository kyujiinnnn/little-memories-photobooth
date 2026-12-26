import { listStrips } from "./gallery-store.js?v=return-to-gallery-1";
import { createGalleryEditor } from "./gallery-editor.js?v=on-canvas-transform-1";

const status = document.getElementById("decorateStatus");
const editor = createGalleryEditor(id => {
  try {
    const channel = new BroadcastChannel("little-memories-gallery");
    channel.postMessage({ type: "strip-updated", id });
    channel.close();
  } catch (error) {
    console.warn("Saved the edit. Other open booth pages will update when reopened.", error);
  }
  location.href = "gallery.html?edited=" + encodeURIComponent(id);
});
const params = new URLSearchParams(location.search);
const id = Number(params.get("id"));
const returnTo = params.get("from") === "gallery" ? "gallery.html" : "index.html";
document.getElementById("decorateBack").href = returnTo;
document.getElementById("editorClose").addEventListener("click", () => {
  location.href = returnTo;
});

try {
  const strips = await listStrips();
  const strip = strips.find(item => item.id === id);
  if (!strip) throw new Error("This strip is not in the local gallery.");
  await editor({ ...strip, stayOpen: true });
  status.textContent = "";
} catch (error) {
  status.textContent = error.message || "Could not open this strip.";
}





