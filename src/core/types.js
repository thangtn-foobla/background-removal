/**
 * Core type definitions for background removal (JSDoc only, no runtime logic).
 * @module core/types
 */

/**
 * 3-channel float tensor (image). RGB, row-major.
 * @typedef {Object} FakeTensor
 * @property {number} width
 * @property {number} height
 * @property {3} channels - Always 3 (RGB)
 * @property {Float32Array} data - RGBRGB... length = width * height * 3
 */

/**
 * 1-channel float tensor (mask). Values typically 0..1.
 * @typedef {Object} FakeMask
 * @property {number} width
 * @property {number} height
 * @property {1} channels - Always 1
 * @property {Float32Array} data - MMMM... length = width * height
 */

/**
 * Source input: public API accepts any of these.
 * @typedef {string | HTMLImageElement | ImageData} RemovalSource
 */

/**
 * Result of preprocessing: tensor + intermediate work data for postprocess.
 * @typedef {Object} PreprocessResult
 * @property {FakeTensor} tensor - 320×320 tensor for inference
 * @property {ImageData} workImageData - maxDimension-capped image for compositing
 * @property {number} originalWidth
 * @property {number} originalHeight
 */

/**
 * Options for background removal.
 * @typedef {Object} BackgroundRemovalOptions
 * @property {AbortSignal} [signal] - Cancellation
 * @property {number} [maxDimension=1024] - Max resize before inference (0 = no resize)
 * @property {number} [threshold=0.5] - Mask binarization threshold
 * @property {boolean} [debug] - Enable performance metrics in result
 */

/**
 * Performance metrics (when debug: true).
 * @typedef {Object} PerformanceMetrics
 * @property {'webgpu'|'wasm'} engine
 * @property {number} preprocessTime - ms
 * @property {number} inferenceTime - ms
 * @property {number} postprocessTime - ms
 * @property {number} totalTime - ms
 */

/**
 * Result of removeBackground.
 * @typedef {Object} BackgroundRemovalResult
 * @property {Blob} blob - PNG with transparency (primary output, always present)
 * @property {ImageData} [imageData] - Same dimensions as original source, optional
 * @property {PerformanceMetrics} [metrics]
 */

/**
 * Configuration for background removal service / proxy factory.
 * @typedef {Object} BackgroundRemovalConfig
 * @property {string} [modelId] - Model identifier (defaults to "u2net-v1")
 * @property {boolean} [persistCache=true] - Enable IndexedDB persistent cache
 */

/**
 * Engine init options (passed through to engine creation).
 * @typedef {Object} EngineInitOptions
 * @property {string} [modelId] - Model identifier for CDN loading
 */

// Export nothing; this file is for JSDoc and side-effect import.
export const __typesModule = true;
