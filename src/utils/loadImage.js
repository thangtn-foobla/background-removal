/**
 * Load a URL string into an HTMLImageElement.
 * Handles crossOrigin for remote URLs, blob: and data: URLs.
 * @module utils/loadImage
 */

/**
 * @param {string} url
 * @returns {Promise<HTMLImageElement>}
 */
export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    // blob: and data: URLs don't need crossOrigin
    const needsCORS = !url.startsWith('blob:') && !url.startsWith('data:');
    if (needsCORS) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => resolve(img);
    img.onerror = (e) => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}
