/**
 * Normalize any RemovalSource (string | HTMLImageElement | ImageData) to
 * { imageData, originalWidth, originalHeight }.
 * @module utils/resolveSource
 */

import { loadImage } from './loadImage.js';
import { imageToImageData } from './imageToImageData.js';

/**
 * @param {string | HTMLImageElement | ImageData} source
 * @param {{ maxDimension?: number }} [options]
 * @returns {Promise<{ imageData: ImageData, originalWidth: number, originalHeight: number }>}
 */
export async function resolveSource(source, options = {}) {
  const maxDimension = options.maxDimension ?? 1024;

  // Already ImageData — return as-is with original dimensions
  if (source instanceof ImageData) {
    return {
      imageData: source,
      originalWidth: source.width,
      originalHeight: source.height,
    };
  }

  // HTMLImageElement — convert to ImageData
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return imageToImageData(source, maxDimension);
  }

  // String URL — load then convert
  if (typeof source === 'string') {
    const img = await loadImage(source);
    return imageToImageData(img, maxDimension);
  }

  throw new Error(`Unsupported source type: ${typeof source}`);
}
