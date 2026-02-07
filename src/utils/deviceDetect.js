/**
 * Device detection: iOS/iPadOS and WebGPU capability.
 * @module utils/deviceDetect
 */

/**
 * Detect iOS or iPadOS. These devices have unreliable WebGPU for ONNX,
 * so we force WASM fallback.
 * @returns {boolean}
 */
export function isIOS() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  // iPhone / iPad / iPod in classic UA
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  // iPadOS 13+ reports as Mac but has touch
  if (/Macintosh/.test(ua) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1) {
    return true;
  }
  return false;
}

/**
 * Check if the browser supports WebGPU.
 * @returns {boolean}
 */
export function hasWebGPU() {
  return typeof navigator !== 'undefined' && navigator.gpu != null;
}
