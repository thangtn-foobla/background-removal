/**
 * Optional IndexedDB persistent cache for ONNX model ArrayBuffers.
 *
 * Avoids re-downloading models across browser sessions.
 * Falls back silently to memory-only (no persistent cache) on any IDB error
 * (e.g. quota exceeded, private browsing, unsupported environment).
 *
 * Schema version is embedded in the DB name so future format changes
 * won't collide with old entries.
 *
 * @module model/IndexedDBCache
 */

const DB_NAME = 'bg-removal-models-v1';
const STORE_NAME = 'models';

/**
 * Open (or create) the IndexedDB database.
 * @returns {Promise<IDBDatabase>}
 */
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Read a model ArrayBuffer from IndexedDB.
 *
 * @param {string} modelId
 * @returns {Promise<ArrayBuffer | null>} Stored buffer or null if not found / error.
 */
export async function getFromIDB(modelId) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(modelId);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback: IDB unavailable or failed
    return null;
  }
}

/**
 * Store a model ArrayBuffer in IndexedDB (best-effort).
 *
 * @param {string} modelId
 * @param {ArrayBuffer} buffer
 * @returns {Promise<void>}
 */
export async function putInIDB(modelId, buffer) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(buffer, modelId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Best-effort: quota exceeded or IDB unavailable — silently ignore
  }
}

/**
 * Remove a model from IndexedDB (e.g. cache invalidation).
 *
 * @param {string} modelId
 * @returns {Promise<void>}
 */
export async function removeFromIDB(modelId) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(modelId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Best-effort
  }
}
