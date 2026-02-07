/**
 * WASM engine: ONNX inference via wasm execution provider.
 * Fallback engine when WebGPU is unavailable or on iOS/iPadOS.
 *
 * Uses OnnxSession adapter — never imports onnxruntime-web directly.
 *
 * @module engine/wasm/WASMEngine
 */

import { createOnnxSession } from '../../runtime/onnx/OnnxSession.js';
import { loadModel } from '../../model/ModelLoader.js';
import { getModelInputSize } from '../../model/ModelRegistry.js';
import { EngineInitError, InferenceError } from '../../core/errors.js';

/**
 * @param {string} [modelId] - Model identifier for CDN loading
 * @returns {Promise<import('../../core/types.js').BackgroundRemovalEngine>}
 */
export async function createWASMEngine(modelId) {
  /** @type {import('../../runtime/onnx/OnnxSession.js').OnnxSessionHandle | null} */
  let session = null;
  /** @type {number} Model input size (e.g. 320 or 1024), set in init */
  let inputSize = 320;
  let disposed = false;

  const init = async () => {
    try {
      inputSize = getModelInputSize(modelId);
      const modelBuffer = await loadModel(modelId);
      session = await createOnnxSession(modelBuffer, 'wasm');
    } catch (err) {
      throw new EngineInitError('WASM engine init failed', 'wasm', err);
    }
  };

  /**
   * @param {import('../../core/types.js').FakeTensor} input
   * @returns {Promise<import('../../core/types.js').FakeMask>}
   */
  const run = async (input) => {
    if (disposed || !session) throw new InferenceError('Engine not initialized or disposed');

    const dims = [1, 3, inputSize, inputSize];
    try {
      const result = await session.run(session.inputName, input.data, dims);
      return {
        width: input.width,
        height: input.height,
        channels: 1,
        data: result.data,
      };
    } catch (err) {
      throw new InferenceError('WASM inference failed', err);
    }
  };

  const dispose = () => {
    disposed = true;
    if (session) {
      session.dispose();
      session = null;
    }
  };

  return {
    name: 'wasm',
    init,
    run,
    dispose,
  };
}
