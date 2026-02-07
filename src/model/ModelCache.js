/**
 * In-memory promise-memoization cache for model ArrayBuffers.
 *
 * Guarantees:
 *   - Single fetch per modelId per session
 *   - Concurrent callers share the same promise
 *   - On fetch failure the entry is evicted so the next call retries
 *
 * @module model/ModelCache
 */

/** @type {Map<string, Promise<ArrayBuffer>>} */
const cache = new Map();

/**
 * Return the cached promise for `modelId`, or invoke `fetchFn` and cache
 * the resulting promise. If the promise rejects the entry is removed so
 * subsequent calls will retry.
 *
 * @param {string} modelId
 * @param {() => Promise<ArrayBuffer>} fetchFn
 * @returns {Promise<ArrayBuffer>}
 */
export function getOrSet(modelId, fetchFn) {
  const existing = cache.get(modelId);
  if (existing) return existing;

  const promise = fetchFn().catch((err) => {
    // Evict on failure so the next caller retries
    cache.delete(modelId);
    throw err;
  });

  cache.set(modelId, promise);
  return promise;
}

/**
 * Remove a specific entry (e.g. for testing or memory release).
 * @param {string} modelId
 */
export function evict(modelId) {
  cache.delete(modelId);
}

/**
 * Clear the entire cache.
 */
export function clearAll() {
  cache.clear();
}
