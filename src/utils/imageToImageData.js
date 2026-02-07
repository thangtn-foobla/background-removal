/**
 * Convert HTMLImageElement to ImageData, optionally resizing to maxDimension.
 * Uses OffscreenCanvas if available, falls back to regular canvas.
 * @module utils/imageToImageData
 */

/**
 * @param {HTMLImageElement} img
 * @param {number} [maxDimension=1024] - Max width or height; 0 = no resize
 * @returns {{ imageData: ImageData, originalWidth: number, originalHeight: number }}
 */
export function imageToImageData(img, maxDimension = 1024) {
  const originalWidth = img.naturalWidth || img.width;
  const originalHeight = img.naturalHeight || img.height;

  let targetW = originalWidth;
  let targetH = originalHeight;

  if (maxDimension > 0 && (originalWidth > maxDimension || originalHeight > maxDimension)) {
    const scale = maxDimension / Math.max(originalWidth, originalHeight);
    targetW = Math.round(originalWidth * scale);
    targetH = Math.round(originalHeight * scale);
  }

  const canvas = createCanvas(targetW, targetH);
  const ctx = getContext(canvas);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const imageData = ctx.getImageData(0, 0, targetW, targetH);

  return { imageData, originalWidth, originalHeight };
}

/**
 * Create a canvas (OffscreenCanvas if available, else HTMLCanvasElement).
 * @param {number} w
 * @param {number} h
 * @returns {OffscreenCanvas | HTMLCanvasElement}
 */
function createCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * @param {OffscreenCanvas | HTMLCanvasElement} canvas
 * @returns {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D}
 */
function getContext(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cannot get 2d context');
  return ctx;
}
