/**
 * Public API facade: resolveSource → preprocess → engine.run → postprocess.
 * Accepts URL string, HTMLImageElement, or ImageData.
 * Returns { blob, imageData?, metrics? }.
 *
 * Supports factory pattern (createBackgroundRemovalService) for config,
 * and backward-compatible bare exports that use the default modelId.
 *
 * @module service/BackgroundRemovalService
 */

import { preprocess } from '../pipeline/preprocess.js';
import { postprocess } from '../pipeline/postprocess.js';
import { resolveSource } from '../utils/resolveSource.js';
import { getEngine, disposeEngine } from '../engine/EngineManager.js';
import { InferenceError } from '../core/errors.js';
import { DEFAULT_MODEL_ID, getModelInputSize } from '../model/ModelRegistry.js';

/** @type {((metrics: import('../core/types.js').PerformanceMetrics) => void) | null} */
let performanceObserver = null;

/**
 * @param {(metrics: import('../core/types.js').PerformanceMetrics) => void} callback
 */
export function onPerformanceEvent(callback) {
  performanceObserver = callback;
}

/**
 * Create a configured background removal service (main-thread).
 *
 * @param {import('../core/types.js').BackgroundRemovalConfig} [config]
 * @returns {{ removeBackground: typeof removeBackground, warmup: typeof warmup, dispose: typeof dispose }}
 */
export function createBackgroundRemovalService(config = {}) {
  const modelId = config.modelId || DEFAULT_MODEL_ID;

  return {
    removeBackground: (source, options) => removeBackgroundWithModel(source, options, modelId),
    warmup: () => warmupWithModel(modelId),
    dispose,
  };
}

/**
 * Remove background from an image source.
 *
 * @param {import('../core/types.js').RemovalSource} source - URL string, HTMLImageElement, or ImageData
 * @param {import('../core/types.js').BackgroundRemovalOptions} [options]
 * @returns {Promise<import('../core/types.js').BackgroundRemovalResult>}
 */
export async function removeBackground(source, options = {}) {
  return removeBackgroundWithModel(source, options);
}

/**
 * Internal: removeBackground with explicit modelId.
 *
 * @param {import('../core/types.js').RemovalSource} source
 * @param {import('../core/types.js').BackgroundRemovalOptions} [options]
 * @param {string} [modelId]
 * @returns {Promise<import('../core/types.js').BackgroundRemovalResult>}
 */
async function removeBackgroundWithModel(source, options = {}, modelId) {
  const { signal, debug, maxDimension = 1024, threshold = 0.5 } = options;

  const t0 = performance.now();

  if (signal?.aborted) {
    throw new InferenceError('Aborted');
  }

  // Step 1: Resolve source to ImageData + original dimensions
  const { imageData, originalWidth, originalHeight } = await resolveSource(source, { maxDimension });

  if (signal?.aborted) {
    throw new InferenceError('Aborted');
  }

  const effectiveModelId = modelId || DEFAULT_MODEL_ID;

  // Step 2: Get engine (passes modelId for CDN loading)
  const { engine, name: engineName } = await getEngine(modelId);

  if (signal?.aborted) {
    throw new InferenceError('Aborted');
  }

  // Step 3: Preprocess — two-stage resize to model input size (e.g. 320×320 or 1024×1024)
  const tPre = performance.now();
  const { tensor, workImageData } = preprocess(imageData, {
    maxDimension,
    modelInputSize: getModelInputSize(effectiveModelId),
  });
  const tPreEnd = performance.now();

  if (signal?.aborted) {
    throw new InferenceError('Aborted');
  }

  // Step 4: Inference
  let mask;
  try {
    mask = await engine.run(tensor);
  } catch (err) {
    throw new InferenceError('Inference failed', err);
  }

  if (signal?.aborted) {
    throw new InferenceError('Aborted');
  }

  // Step 5: Postprocess — composite + export to PNG Blob
  const tInferEnd = performance.now();
  const result = await postprocess(mask, workImageData, originalWidth, originalHeight, { threshold });
  const tPostEnd = performance.now();

  const metrics = {
    engine: engineName,
    preprocessTime: tPreEnd - tPre,
    inferenceTime: tInferEnd - tPreEnd,
    postprocessTime: tPostEnd - tInferEnd,
    totalTime: tPostEnd - t0,
  };

  if (debug && performanceObserver) {
    performanceObserver(metrics);
  }

  return {
    blob: result.blob,
    imageData: result.imageData,
    ...(debug ? { metrics } : {}),
  };
}

/**
 * Warmup: preload model + warm engine session.
 * Best-effort — never throws.
 * @returns {Promise<void>}
 */
export async function warmup() {
  return warmupWithModel();
}

/**
 * Internal: warmup with explicit modelId.
 * @param {string} [modelId]
 * @returns {Promise<void>}
 */
async function warmupWithModel(modelId) {
  try {
    await getEngine(modelId);
  } catch {
    // best-effort, swallow errors
  }
}

/**
 * Release engine; safe to call multiple times.
 */
export function dispose() {
  disposeEngine();
}
