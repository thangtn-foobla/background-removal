/**
 * Postprocess: FakeMask → composite with original image → PNG Blob.
 *
 * Pipeline:
 *   1. Min-max normalize raw logits to 0-1
 *   2. Binarize with threshold (default 0.5)
 *   3. Resize mask (320×320) back to work dimensions
 *   4. Composite workImageData RGB + mask as alpha → transparent image
 *   5. If original > work size: upscale to originalW × originalH
 *   6. Export to PNG Blob
 *   7. Optionally extract ImageData
 *
 * Output size guarantee: final blob/imageData is always originalW × originalH.
 *
 * @module pipeline/postprocess
 */

import {
  createCanvas,
  getContext,
  resizeImageData,
  canvasToBlob,
} from '../utils/canvasExport.js';

/**
 * @param {import('../core/types.js').FakeMask} mask - 320×320 mask from engine (raw logits)
 * @param {ImageData} workImageData - maxDimension-capped source image
 * @param {number} originalWidth - original source width before any resize
 * @param {number} originalHeight - original source height before any resize
 * @param {{ threshold?: number }} [options]
 * @returns {Promise<{ blob: Blob, imageData?: ImageData }>}
 */
export async function postprocess(mask, workImageData, originalWidth, originalHeight, options = {}) {
  const threshold = options.threshold ?? 0.5;
  const workW = workImageData.width;
  const workH = workImageData.height;

  // Step 1: Min-max normalize raw mask to 0-1
  const normalized = minMaxNormalize(mask.data);

  // Step 2: Binarize with threshold
  binarize(normalized, threshold);

  // Step 3: Convert mask to ImageData at mask dimensions (320×320)
  const maskImageData = maskFloatToImageData(normalized, mask.width, mask.height);

  // Step 4: Resize mask to work dimensions
  const resizedMask = resizeImageData(maskImageData, workW, workH);

  // Step 5: Composite workImageData with mask as alpha
  const composited = compositeWithMask(workImageData, resizedMask);

  // Step 6: Upscale to original dimensions if needed
  let finalImageData = composited;
  if (originalWidth !== workW || originalHeight !== workH) {
    finalImageData = resizeImageData(composited, originalWidth, originalHeight);
  }

  // Step 7: Export to PNG Blob
  const exportCanvas = createCanvas(originalWidth, originalHeight);
  const exportCtx = getContext(exportCanvas);
  exportCtx.putImageData(finalImageData, 0, 0);
  const blob = await canvasToBlob(exportCanvas);

  return { blob, imageData: finalImageData };
}

/**
 * Min-max normalize float array to [0, 1].
 * @param {Float32Array} data
 * @returns {Float32Array} - New normalized array
 */
function minMaxNormalize(data) {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < data.length; i++) {
    if (data[i] < min) min = data[i];
    if (data[i] > max) max = data[i];
  }

  const range = max - min;
  const out = new Float32Array(data.length);

  if (range === 0) {
    // All values are the same — treat as full foreground
    out.fill(1);
    return out;
  }

  for (let i = 0; i < data.length; i++) {
    out[i] = (data[i] - min) / range;
  }
  return out;
}

/**
 * Binarize in-place: v >= threshold → 1.0 (foreground), else → 0.0 (background).
 * @param {Float32Array} data
 * @param {number} threshold
 */
function binarize(data, threshold) {
  for (let i = 0; i < data.length; i++) {
    data[i] = data[i] >= threshold ? 1.0 : 0.0;
  }
}

/**
 * Convert normalized float mask to RGBA ImageData.
 * RGB = white (255), A = mask value * 255.
 * @param {Float32Array} data - Normalized/binarized values 0 or 1
 * @param {number} width
 * @param {number} height
 * @returns {ImageData}
 */
function maskFloatToImageData(data, width, height) {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const a = Math.round(data[i] * 255);
    out[i * 4 + 0] = 255;
    out[i * 4 + 1] = 255;
    out[i * 4 + 2] = 255;
    out[i * 4 + 3] = a;
  }
  return new ImageData(out, width, height);
}

/**
 * Composite source image with mask: source RGB + mask alpha.
 * @param {ImageData} source - Work image (RGB pixels)
 * @param {ImageData} mask - Resized mask (alpha channel used)
 * @returns {ImageData}
 */
function compositeWithMask(source, mask) {
  const { width, height } = source;
  const srcData = source.data;
  const maskData = mask.data;
  const out = new Uint8ClampedArray(width * height * 4);

  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    out[idx + 0] = srcData[idx + 0]; // R from source
    out[idx + 1] = srcData[idx + 1]; // G from source
    out[idx + 2] = srcData[idx + 2]; // B from source
    out[idx + 3] = maskData[idx + 3]; // A from mask
  }

  return new ImageData(out, width, height);
}
