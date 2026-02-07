/**
 * Proxy: same public API as BackgroundRemovalService, delegates to Web Worker.
 *
 * Main thread responsibilities:
 *   - resolveSource (URL/HTMLImageElement → ImageData) — worker can't access DOM
 *   - serialize ImageData to transferable buffer
 *   - reconstruct Blob from worker response
 *
 * Supports factory pattern (createServiceProxy) for config including modelId,
 * and backward-compatible bare exports that use the default modelId.
 *
 * @module service/ServiceProxy
 */

import { deserializeError, WorkerError } from '../core/errors.js';
import { resolveSource } from '../utils/resolveSource.js';
import { imageDataToBlob } from '../utils/canvasExport.js';
import { DEFAULT_MODEL_ID } from '../model/ModelRegistry.js';

/** @type {Worker | null} */
let worker = null;
/** @type {Map<string, { resolve: (v: any) => void, reject: (e: Error) => void }>} */
const pending = new Map();
let nextId = 0;
/** @type {string | undefined} */
let workerModelId;

function getWorker(modelId) {
  if (worker == null) {
    workerModelId = modelId;
    worker = new Worker(
      new URL('../worker/background.worker.js', import.meta.url),
      { type: 'module' }
    );
    worker.onmessage = (e) => {
      const { id, ok, payload, error, metrics } = e.data;
      if (id != null) {
        const p = pending.get(id);
        if (p) {
          pending.delete(id);
          if (ok) {
            // Reconstruct ImageData from transferred buffer
            const imageData = new ImageData(
              new Uint8ClampedArray(payload.buffer),
              payload.width,
              payload.height
            );
            // Convert to Blob on main thread (worker can't use canvas for toBlob)
            imageDataToBlob(imageData).then((blob) => {
              p.resolve({ blob, imageData, metrics });
            }).catch((err) => {
              p.reject(new WorkerError('Failed to create blob', err));
            });
          } else {
            p.reject(deserializeError(error));
          }
        }
      }
    };
    worker.onerror = (e) => {
      for (const [, p] of pending) {
        p.reject(new WorkerError(e.message || 'Worker error', e));
      }
      pending.clear();
    };
  }
  return worker;
}

/**
 * Serialize ImageData for transfer to worker.
 * @param {ImageData} imageData
 * @returns {{ width: number, height: number, buffer: ArrayBuffer }}
 */
function serialize(imageData) {
  const buffer = imageData.data.buffer.slice(0);
  return {
    width: imageData.width,
    height: imageData.height,
    buffer,
  };
}

/**
 * Create a configured service proxy (worker-based).
 *
 * @param {import('../core/types.js').BackgroundRemovalConfig} [config]
 * @returns {{ removeBackground: typeof removeBackground, warmup: typeof warmup, dispose: typeof dispose }}
 */
export function createServiceProxy(config = {}) {
  const modelId = config.modelId || DEFAULT_MODEL_ID;

  return {
    removeBackground: (source, options) => removeBackgroundWithModel(source, options, modelId),
    warmup: () => warmupWithModel(modelId),
    dispose,
  };
}

/**
 * Remove background from any source (backward-compatible, default modelId).
 *
 * @param {import('../core/types.js').RemovalSource} source - URL string, HTMLImageElement, or ImageData
 * @param {import('../core/types.js').BackgroundRemovalOptions} [options]
 * @returns {Promise<import('../core/types.js').BackgroundRemovalResult>}
 */
export async function removeBackground(source, options = {}) {
  return removeBackgroundWithModel(source, options);
}

/**
 * Internal: removeBackground with explicit modelId.
 *
 * @param {import('../core/types.js').RemovalSource} source
 * @param {import('../core/types.js').BackgroundRemovalOptions} [options]
 * @param {string} [modelId]
 * @returns {Promise<import('../core/types.js').BackgroundRemovalResult>}
 */
async function removeBackgroundWithModel(source, options = {}, modelId) {
  const { signal, debug, maxDimension = 1024, threshold = 0.5 } = options;

  if (signal?.aborted) {
    throw deserializeError({ name: 'Error', message: 'Aborted' });
  }

  // Resolve source to ImageData on main thread (DOM access needed)
  const { imageData, originalWidth, originalHeight } = await resolveSource(source, { maxDimension });

  if (signal?.aborted) {
    throw deserializeError({ name: 'Error', message: 'Aborted' });
  }

  return new Promise((resolve, reject) => {
    const id = `rpc-${nextId++}`;
    const payload = serialize(imageData);

    const onAbort = () => {
      if (pending.has(id)) {
        pending.delete(id);
        reject(deserializeError({ name: 'Error', message: 'Aborted' }));
      }
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    pending.set(id, {
      resolve: (v) => {
        signal?.removeEventListener('abort', onAbort);
        resolve(v);
      },
      reject: (e) => {
        signal?.removeEventListener('abort', onAbort);
        reject(e);
      },
    });

    getWorker(modelId).postMessage(
      {
        type: 'REMOVE_BG',
        id,
        payload,
        originalWidth,
        originalHeight,
        debug,
        maxDimension,
        threshold,
        modelId,
      },
      [payload.buffer]
    );
  });
}

/**
 * Warmup: preload engine in worker (backward-compatible, default modelId).
 * @returns {Promise<void>}
 */
export function warmup() {
  return warmupWithModel();
}

/**
 * Internal: warmup with explicit modelId.
 * @param {string} [modelId]
 * @returns {Promise<void>}
 */
function warmupWithModel(modelId) {
  return new Promise((resolve, reject) => {
    const w = getWorker(modelId);
    const onMsg = (e) => {
      if (e.data?.type === 'INIT') {
        w.removeEventListener('message', onMsg);
        if (e.data.ok) resolve();
        else reject(e.data.error ? deserializeError(e.data.error) : new WorkerError('Warmup failed'));
      }
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ type: 'INIT', modelId: modelId || DEFAULT_MODEL_ID });
  });
}

/**
 * Terminate worker and clear pending.
 */
export function dispose() {
  if (worker) {
    for (const [, p] of pending) {
      p.reject(deserializeError({ name: 'Error', message: 'Worker disposed' }));
    }
    pending.clear();
    worker.terminate();
    worker = null;
    workerModelId = undefined;
  }
}
