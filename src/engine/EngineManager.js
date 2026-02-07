/**
 * Engine selection + fallback. Lazy init, cache, no pipeline logic.
 *
 * Selection logic:
 *   if (isIOS) → WASMEngine
 *   else if (hasWebGPU) → try WebGPUEngine, catch → WASMEngine
 *   else → WASMEngine
 *
 * @module engine/EngineManager
 */

import { createWebGPUEngine } from './webgpu/WebGPUEngine.js';
import { createWASMEngine } from './wasm/WASMEngine.js';
import { EngineInitError } from '../core/errors.js';
import { isIOS, hasWebGPU } from '../utils/deviceDetect.js';

/** @type {import('../core/types.js').BackgroundRemovalEngine | null} */
let cachedEngine = null;
/** @type {'webgpu' | 'wasm' | null} */
let cachedEngineName = null;
const webGPUFailed = { current: false };

/**
 * Check if WebGPU should be attempted (not iOS, not previously failed, API exists).
 * @returns {boolean}
 */
function shouldTryWebGPU() {
  if (isIOS()) return false;
  if (webGPUFailed.current) return false;
  return hasWebGPU();
}

/**
 * @param {string} [modelId] - Model identifier for CDN loading
 * @returns {Promise<{ engine: import('../core/types.js').BackgroundRemovalEngine, name: 'webgpu' | 'wasm' }>}
 */
export async function getEngine(modelId) {
  if (cachedEngine != null) {
    return { engine: cachedEngine, name: cachedEngineName };
  }

  if (shouldTryWebGPU()) {
    try {
      const engine = await createWebGPUEngine(modelId);
      await engine.init();
      cachedEngine = engine;
      cachedEngineName = 'webgpu';
      return { engine, name: 'webgpu' };
    } catch (err) {
      webGPUFailed.current = true;
      // fall through to WASM
    }
  }

  try {
    const engine = await createWASMEngine(modelId);
    await engine.init();
    cachedEngine = engine;
    cachedEngineName = 'wasm';
    return { engine, name: 'wasm' };
  } catch (err) {
    const inner = err?.message ?? '';
    const root = err?.cause?.message ?? '';
    const detail = root ? `${inner}: ${root}` : inner;
    const message = detail
      ? `All engines failed (WebGPU and WASM): ${detail}`
      : 'All engines failed (WebGPU and WASM)';
    throw new EngineInitError(message, undefined, err);
  }
}

export function getCachedEngineName() {
  return cachedEngineName;
}

/**
 * Mark WebGPU as unsuitable (e.g. unsupported op at inference time) and clear
 * cache so next getEngine() falls back to WASM.
 */
export function markWebGPUUnsupported() {
  webGPUFailed.current = true;
  if (cachedEngineName === 'webgpu' && cachedEngine) {
    cachedEngine.dispose();
    cachedEngine = null;
    cachedEngineName = null;
  }
}

export function disposeEngine() {
  if (cachedEngine) {
    cachedEngine.dispose();
    cachedEngine = null;
    cachedEngineName = null;
  }
  webGPUFailed.current = false;
}
