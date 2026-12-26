import { createGalleryEditor } from "./gallery-editor.js?v=sticker-handle-delete-1";

let editor;

export function openFinishedEditor(blob, edit, onSave) {
  if (!editor) editor = createGalleryEditor(async () => {});
  return editor({ blob, ...edit, onSave });
}









