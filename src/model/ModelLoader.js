/**
 * Model loader: resolve modelId → CDN URL → fetch → cache → ArrayBuffer.
 *
 * - Resolves URL via CdnResolver (ModelRegistry lookup)
 * - Memory cache via ModelCache (promise memoization, single fetch per model)
 * - Optional IndexedDB persistent cache (survives sessions)
 * - Retry with exponential backoff (up to 2 retries)
 * - AbortSignal support for cancellation
 *
 * @module model/ModelLoader
 */

import { DEFAULT_MODEL_ID } from './ModelRegistry.js';
import { resolveModelUrl } from './CdnResolver.js';
import { getOrSet, clearAll as clearMemoryCache } from './ModelCache.js';
import { getFromIDB, putInIDB } from './IndexedDBCache.js';

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1000;

/**
 * Load an ONNX model by modelId. Returns cached ArrayBuffer on subsequent calls.
 *
 * @param {string} [modelId] - Model identifier (defaults to DEFAULT_MODEL_ID)
 * @param {{ signal?: AbortSignal, persistCache?: boolean }} [options]
 * @returns {Promise<ArrayBuffer>}
 */
export function loadModel(modelId, options = {}) {
  const id = modelId || DEFAULT_MODEL_ID;
  const { signal, persistCache = true } = options;

  return getOrSet(id, () => fetchModel(id, { signal, persistCache }));
}

/**
 * Clear all cached models (memory + IndexedDB).
 */
export function clearModelCache() {
  clearMemoryCache();
}

/**
 * Fetch a model, checking IndexedDB first if persistent cache is enabled.
 *
 * @param {string} modelId
 * @param {{ signal?: AbortSignal, persistCache?: boolean }} options
 * @returns {Promise<ArrayBuffer>}
 */
async function fetchModel(modelId, options = {}) {
  const { signal, persistCache = true } = options;
  const url = resolveModelUrl(modelId);

  // Try IndexedDB persistent cache first
  if (persistCache) {
    const cached = await getFromIDB(modelId);
    if (cached) return cached;
  }

  // Fetch from CDN with retry
  const buffer = await fetchWithRetry(url, {
    signal,
    retries: MAX_RETRIES,
    retryDelay: RETRY_DELAY_MS,
  });

  // Best-effort persist to IndexedDB
  if (persistCache) {
    putInIDB(modelId, buffer);
  }

  return buffer;
}

/**
 * Fetch with exponential-backoff retry.
 *
 * @param {string} url
 * @param {{ signal?: AbortSignal, retries?: number, retryDelay?: number }} options
 * @returns {Promise<ArrayBuffer>}
 */
async function fetchWithRetry(url, options = {}) {
  const { signal, retries = MAX_RETRIES, retryDelay = RETRY_DELAY_MS } = options;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      return await response.arrayBuffer();
    } catch (err) {
      // Don't retry on abort
      if (err.name === 'AbortError') throw err;

      // Last attempt — throw
      if (attempt >= retries) throw err;

      // Exponential backoff
      await new Promise((resolve) =>
        setTimeout(resolve, retryDelay * (attempt + 1))
      );
    }
  }

  // Should not reach here
  throw new Error('Failed to fetch model');
}
