/**
 * Preprocess: ImageData → FakeTensor with two-stage resize.
 *
 * Stage 1: resize to maxDimension cap (default 1024), keep aspect ratio → workImageData
 * Stage 2: resize workImageData to model input size (e.g. 320×320 or 1024×1024)
 * Stage 3: RGBA → RGB, normalize 0-1, convert to NCHW layout [1, 3, H, W]
 *
 * Saves workImageData for compositing in postprocess.
 *
 * @module pipeline/preprocess
 */

import { resizeImageData } from '../utils/canvasExport.js';

/** Default model input size (U2-Net, MODNet). */
const DEFAULT_MODEL_SIZE = 320;

/**
 * @param {ImageData} imageData - Source image (may be maxDimension-capped from resolveSource)
 * @param {{ maxDimension?: number, modelInputSize?: number }} [options]
 * @returns {import('../core/types.js').PreprocessResult}
 */
export function preprocess(imageData, options = {}) {
  const originalWidth = imageData.width;
  const originalHeight = imageData.height;
  const modelSize = options.modelInputSize ?? DEFAULT_MODEL_SIZE;

  // Stage 1: cap to maxDimension
  const maxDim = options.maxDimension ?? 1024;
  let workImageData = imageData;

  if (maxDim > 0 && (originalWidth > maxDim || originalHeight > maxDim)) {
    const scale = maxDim / Math.max(originalWidth, originalHeight);
    const w = Math.round(originalWidth * scale);
    const h = Math.round(originalHeight * scale);
    workImageData = resizeImageData(imageData, w, h);
  }

  // Stage 2: resize to model input (e.g. 320×320 or 1024×1024)
  const modelImageData = resizeImageData(workImageData, modelSize, modelSize);

  // Stage 3: RGBA → RGB float [0..1], NCHW layout [1, 3, H, W]
  const tensor = rgbaToNCHW(modelImageData);

  return {
    tensor,
    workImageData,
    originalWidth,
    originalHeight,
  };
}

/**
 * Convert RGBA ImageData to FakeTensor in NCHW layout.
 * Output: Float32Array of length 1 * 3 * H * W
 *   Layout: [R_all_pixels, G_all_pixels, B_all_pixels]
 *
 * @param {ImageData} imageData
 * @returns {import('../core/types.js').FakeTensor}
 */
function rgbaToNCHW(imageData) {
  const { width, height, data } = imageData;
  const pixelCount = width * height;
  const out = new Float32Array(3 * pixelCount);

  // NCHW: channel-first layout
  // out[0 .. pixelCount-1]             = R channel
  // out[pixelCount .. 2*pixelCount-1]  = G channel
  // out[2*pixelCount .. 3*pixelCount-1]= B channel
  for (let i = 0; i < pixelCount; i++) {
    out[i] = data[i * 4 + 0] / 255;                    // R
    out[pixelCount + i] = data[i * 4 + 1] / 255;       // G
    out[2 * pixelCount + i] = data[i * 4 + 2] / 255;   // B
  }

  return { width, height, channels: 3, data: out };
}
