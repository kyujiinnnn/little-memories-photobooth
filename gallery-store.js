// Photo strips stay in this browser's IndexedDB.
export const GALLERY_LIMIT = 15;
const DATABASE_NAME = "little-memories-local-gallery";
const STORE_NAME = "strips";
let databasePromise;

function openGallery() {
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("Local gallery storage is unavailable."));
        return;
      }
      const request = indexedDB.open(DATABASE_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          databasePromise = undefined;
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Close other gallery tabs and try again."));
    }).catch(error => {
      databasePromise = undefined;
      throw error;
    });
  }
  return databasePromise;
}

export async function listStrips() {
  const db = await openGallery();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).getAll();
    transaction.oncomplete = () => resolve(request.result.sort((a, b) => b.id - a.id));
    transaction.onabort = () => reject(transaction.error || new Error("Could not load gallery."));
  });
}

export async function getStrip(id) {
  const db = await openGallery();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(id);
    transaction.oncomplete = () => resolve(request.result || null);
    transaction.onabort = () => reject(transaction.error || new Error("Could not load strip."));
  });
}

export async function saveStrip(blob, type = "solo") {
  const db = await openGallery();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    let full = false;
    let id;
    const count = store.count();
    count.onsuccess = () => {
      if (count.result >= GALLERY_LIMIT) {
        full = true;
        transaction.abort();
        return;
      }
      const request = store.add({ blob, type, createdAt: new Date().toISOString() });
      request.onsuccess = () => { id = request.result; };
    };
    transaction.oncomplete = () => resolve(id);
    transaction.onabort = () => reject(full
      ? new Error("GALLERY_FULL")
      : transaction.error || new Error("Could not save to this browser."));
  });
}

export async function updateStrip(id, blob, edit = null) {
  const db = await openGallery();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    let missing = false;
    const request = store.get(id);
    request.onsuccess = () => {
      if (!request.result) {
        missing = true;
        transaction.abort();
        return;
      }
      const updated = { ...request.result, blob };
      if (edit) {
        updated.originalBlob = edit.originalBlob;
        updated.decorations = edit.decorations;
      } else {
        delete updated.originalBlob;
        delete updated.decorations;
      }
      store.put(updated);
    };
    transaction.oncomplete = () => resolve(id);
    transaction.onabort = () => reject(missing
      ? new Error("STRIP_MISSING")
      : transaction.error || new Error("Could not update this browser's gallery."));
  });
}

export async function deleteStrip(id) {
  const db = await openGallery();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || new Error("Could not delete the strip."));
  });
}
