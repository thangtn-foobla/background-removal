/**
 * Background removal – public API.
 *
 * Bare exports (removeBackground, warmup, dispose) use the default modelId
 * and are backward-compatible with Phase 1/2 consumers.
 *
 * Factory exports (createBackgroundRemovalService, createServiceProxy) accept
 * a config object with modelId for CDN model selection (Phase 3).
 *
 * @module index
 */

// --- Main-thread (direct inference) ---

export {
  removeBackground,
  warmup,
  dispose,
  onPerformanceEvent,
  createBackgroundRemovalService,
} from './service/BackgroundRemovalService.js';

// --- Worker-based (ServiceProxy) ---

export {
  removeBackground as removeBackgroundInWorker,
  warmup as warmupWorker,
  dispose as disposeWorker,
  createServiceProxy,
} from './service/ServiceProxy.js';

// --- Errors ---

export {
  EngineInitError,
  InferenceError,
  ModelLoadError,
  WorkerError,
} from './core/errors.js';

// --- Model config (for advanced consumers) ---

export { DEFAULT_MODEL_ID, ModelRegistry } from './model/ModelRegistry.js';
