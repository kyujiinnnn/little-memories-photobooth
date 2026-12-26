// The personal sticker and frame library stays in this browser.
let database;
function openLibrary() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open("little-memories-decorations", 2);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("assets")) db.createObjectStore("assets", { keyPath: "id", autoIncrement: true });
        if (!db.objectStoreNames.contains("files")) db.createObjectStore("files");
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); database = null; };
        resolve(db);
      };
      request.onblocked = () => reject(new Error("Close other Little Memories tabs and try again."));
      request.onerror = () => reject(request.error);
    }).catch(error => { database = null; throw error; });
  }
  return database;
}
async function transact(mode, operation) {
  const db = await openLibrary();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("assets", mode);
    const request = operation(transaction.objectStore("assets"));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error || new Error("Library unavailable."));
  });
}
export const listAssets = () => transact("readonly", store => store.getAll());
async function assetTransaction(mode, operation) {
  const db = await openLibrary();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["assets", "files"], mode);
    let result;
    operation(transaction.objectStore("assets"), transaction.objectStore("files"), value => { result = value; });
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error || new Error("Library unavailable."));
  });
}
export function addAsset({ value, ...asset }) {
  return assetTransaction("readwrite", (assets, files, done) => {
    const request = assets.add(asset);
    request.onsuccess = () => { files.put(value, request.result); done(request.result); };
  });
}
export function getAssetValue(asset) {
  if (asset.value) return Promise.resolve(asset.value);
  return assetTransaction("readonly", (assets, files, done) => {
    const request = files.get(asset.id);
    request.onsuccess = () => done(request.result);
  });
}
export function compactAsset(id, thumbnail) {
  return assetTransaction("readwrite", (assets, files) => {
    const request = assets.get(id);
    request.onsuccess = () => {
      const asset = request.result;
      if (!asset?.value) return;
      const { value, ...metadata } = asset;
      files.put(value, id);
      assets.put({ ...metadata, thumbnail });
    };
  });
}
export function deleteAsset(id) {
  return assetTransaction("readwrite", (assets, files) => { assets.delete(id); files.delete(id); });
}
