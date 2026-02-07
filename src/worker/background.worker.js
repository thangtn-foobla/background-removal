/**
 * Web Worker: hosts inference pipeline.
 * Handles INIT / REMOVE_BG / DISPOSE messages.
 *
 * Sets ONNX WASM paths so runtime loads .wasm files from same origin.
 *
 * Transfer protocol:
 *   Main → Worker: SerializedImageData { width, height, buffer } + options
 *   Worker → Main: SerializedImageData { width, height, buffer } + metrics
 *
 * INIT message accepts an optional `modelId` for CDN model loading.
 * The modelId is stored and reused for all subsequent REMOVE_BG runs.
 *
 * @module worker/background.worker
 */

import * as ort from 'onnxruntime-web';
import { preprocess } from '../pipeline/preprocess.js';
import { postprocess } from '../pipeline/postprocess.js';
import { getEngine, disposeEngine, markWebGPUUnsupported } from '../engine/EngineManager.js';
import { getModelInputSize } from '../model/ModelRegistry.js';
import { InferenceError, serializeError } from '../core/errors.js';

/** Heuristic: WebGPU op not yet supported (e.g. MaxPool ceil). */
function isWebGPUUnsupportedOpError(err) {
  const msg = (err?.message ?? '') + (err?.cause?.message ?? '');
  return /not yet supported|not supported|ceil\(\)|MaxPool/i.test(msg);
}

// Configure ONNX WASM paths — load .wasm files from same origin
ort.env.wasm.wasmPaths = self.location.origin + '/onnxruntime-wasm/';

/** @type {string | undefined} Stored modelId from INIT message */
let configuredModelId;

/**
 * @param {{ width: number, height: number, buffer: ArrayBuffer }} payload
 * @returns {ImageData}
 */
function deserializeImageData(payload) {
  const { width, height, buffer } = payload;
  return new ImageData(new Uint8ClampedArray(buffer), width, height);
}

/**
 * @param {ImageData} imageData
 * @returns {{ width: number, height: number, buffer: ArrayBuffer }}
 */
function serializeImageData(imageData) {
  const buffer = imageData.data.buffer.slice(0);
  return {
    width: imageData.width,
    height: imageData.height,
    buffer,
  };
}

self.onmessage = async (e) => {
  const msg = e.data;
  try {
    switch (msg.type) {
      case 'INIT': {
        try {
          // Store modelId from INIT for all subsequent runs
          if (msg.modelId) {
            configuredModelId = msg.modelId;
          }
          await getEngine(configuredModelId);
          self.postMessage({ type: 'INIT', ok: true });
        } catch (err) {
          self.postMessage({ type: 'INIT', ok: false, error: serializeError(err) });
        }
        break;
      }
      case 'REMOVE_BG': {
        const {
          id,
          payload,
          originalWidth,
          originalHeight,
          debug,
          maxDimension = 1024,
          threshold = 0.5,
          modelId,
        } = msg;

        // Use per-message modelId if provided, otherwise fall back to configured
        const effectiveModelId = modelId || configuredModelId;

        const t0 = performance.now();
        const imageData = deserializeImageData(payload);

        // Preprocess (use model input size for this model, e.g. 320 or 1024)
        const tPre = performance.now();
        const { tensor, workImageData } = preprocess(imageData, {
          maxDimension,
          modelInputSize: getModelInputSize(effectiveModelId),
        });
        const tPreEnd = performance.now();

        // Engine (with fallback: WebGPU may fail at run time for some ops, e.g. MaxPool ceil)
        let { engine, name: engineName } = await getEngine(effectiveModelId);

        let mask;
        try {
          mask = await engine.run(tensor);
        } catch (err) {
          if (engineName === 'webgpu' && isWebGPUUnsupportedOpError(err)) {
            markWebGPUUnsupported();
            const wasm = await getEngine(effectiveModelId);
            mask = await wasm.engine.run(tensor);
            engineName = wasm.name;
          } else {
            throw new InferenceError('Inference failed', err);
          }
        }
        const tInferEnd = performance.now();

        // Postprocess — returns { blob, imageData }
        const result = await postprocess(
          mask,
          workImageData,
          originalWidth,
          originalHeight,
          { threshold }
        );
        const tPostEnd = performance.now();

        const metrics = debug ? {
          engine: engineName,
          preprocessTime: tPreEnd - tPre,
          inferenceTime: tInferEnd - tPreEnd,
          postprocessTime: tPostEnd - tInferEnd,
          totalTime: tPostEnd - t0,
        } : undefined;

        // Serialize ImageData for transfer (proxy converts to Blob on main thread)
        const out = serializeImageData(result.imageData);

        // Null out references to help GC
        tensor.data = null;
        mask.data = null;

        self.postMessage(
          { id, ok: true, payload: out, metrics },
          [out.buffer]
        );
        break;
      }
      case 'DISPOSE': {
        disposeEngine();
        configuredModelId = undefined;
        self.postMessage({ type: 'DISPOSE', ok: true });
        break;
      }
      default:
        self.postMessage({ type: 'ERROR', error: serializeError(new Error('Unknown message type')) });
    }
  } catch (err) {
    if (msg.type === 'REMOVE_BG' && msg.id != null) {
      self.postMessage({
        id: msg.id,
        ok: false,
        error: serializeError(err),
      });
    } else {
      self.postMessage({ type: 'ERROR', error: serializeError(err) });
    }
  }
};
