/**
 * CDN resolver: validates modelId and returns the CDN URL.
 *
 * Single responsibility — registry lookup only.
 *
 * @module model/CdnResolver
 */

import { ModelRegistry } from './ModelRegistry.js';

/**
 * Resolve a modelId to its CDN URL.
 *
 * @param {string} modelId
 * @returns {string} CDN URL for the model
 * @throws {Error} if modelId is not found in the registry
 */
export function resolveModelUrl(modelId) {
  const url = ModelRegistry[modelId];
  if (!url) {
    const available = Object.keys(ModelRegistry).join(', ');
    throw new Error(
      `Unknown modelId "${modelId}". Available models: ${available}`
    );
  }
  return url;
}
