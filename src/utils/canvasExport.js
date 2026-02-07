/**
 * Canvas export utilities: ImageData → Blob (PNG), canvas compositing helpers.
 * @module utils/canvasExport
 */

/**
 * Export ImageData to a PNG Blob.
 * @param {ImageData} imageData
 * @returns {Promise<Blob>}
 */
export async function imageDataToBlob(imageData) {
  const canvas = createCanvas(imageData.width, imageData.height);
  const ctx = getContext(canvas);
  ctx.putImageData(imageData, 0, 0);
  return canvasToBlob(canvas);
}

/**
 * Convert a canvas to PNG Blob.
 * @param {OffscreenCanvas | HTMLCanvasElement} canvas
 * @returns {Promise<Blob>}
 */
export function canvasToBlob(canvas) {
  // OffscreenCanvas has convertToBlob
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type: 'image/png' });
  }

  // HTMLCanvasElement uses toBlob callback
  return new Promise((resolve, reject) => {
    /** @type {HTMLCanvasElement} */ (canvas).toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('canvas.toBlob returned null'));
    }, 'image/png');
  });
}

/**
 * Resize ImageData to target dimensions using canvas drawImage (bilinear).
 * @param {ImageData} imageData
 * @param {number} targetW
 * @param {number} targetH
 * @returns {ImageData}
 */
export function resizeImageData(imageData, targetW, targetH) {
  // Draw source onto a temp canvas
  const srcCanvas = createCanvas(imageData.width, imageData.height);
  const srcCtx = getContext(srcCanvas);
  srcCtx.putImageData(imageData, 0, 0);

  // Draw resized onto target canvas
  const dstCanvas = createCanvas(targetW, targetH);
  const dstCtx = getContext(dstCanvas);
  dstCtx.drawImage(srcCanvas, 0, 0, targetW, targetH);

  return dstCtx.getImageData(0, 0, targetW, targetH);
}

/**
 * Create a canvas (OffscreenCanvas if available, else HTMLCanvasElement).
 * @param {number} w
 * @param {number} h
 * @returns {OffscreenCanvas | HTMLCanvasElement}
 */
export function createCanvas(w, h) {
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
export function getContext(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cannot get 2d context');
  return ctx;
}
