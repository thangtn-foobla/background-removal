/**
 * ONNX Runtime adapter. Wraps ort.InferenceSession so engines never
 * touch onnxruntime-web directly.
 *
 * @module runtime/onnx/OnnxSession
 */

import * as ort from 'onnxruntime-web';

/**
 * Create an ONNX inference session.
 *
 * @param {ArrayBuffer} modelBuffer - Model bytes (e.g. from ModelLoader)
 * @param {'webgpu' | 'wasm'} executionProvider - ONNX execution provider
 * @returns {Promise<OnnxSessionHandle>}
 */
export async function createOnnxSession(modelBuffer, executionProvider) {
  const sessionOptions = {
    executionProviders: [executionProvider],
  };

  const session = await ort.InferenceSession.create(modelBuffer, sessionOptions);
  const inputName = session.inputNames[0];

  return {
    /** Model input tensor name (e.g. 'input.1' for U2-Net, 'input' for MODNet). */
    inputName,

    /**
     * Run inference.
     * @param {string} name - Name of input tensor (use handle.inputName for model compatibility)
     * @param {Float32Array} data - Flat float data
     * @param {number[]} dims - Tensor dimensions e.g. [1, 3, 320, 320]
     * @returns {Promise<{ data: Float32Array, dims: number[] }>}
     */
    async run(name, data, dims) {
      const inputTensor = new ort.Tensor('float32', data, dims);
      const feeds = { [name]: inputTensor };
      const results = await session.run(feeds);

      // U2-Net outputs multiple maps; take the first output
      const outputNames = Object.keys(results);
      const output = results[outputNames[0]];

      // Copy output data before disposing tensors (ONNX may reuse buffers)
      const outputData = new Float32Array(output.data);
      const outputDims = Array.from(output.dims);

      // Dispose all output tensors to prevent memory leaks
      for (const name of outputNames) {
        try { results[name].dispose(); } catch { /* ignore */ }
      }
      // Dispose input tensor
      try { inputTensor.dispose(); } catch { /* ignore */ }

      return {
        data: outputData,
        dims: outputDims,
      };
    },

    /**
     * Dispose session and release resources.
     */
    dispose() {
      session.release();
    },
  };
}

/**
 * @typedef {Object} OnnxSessionHandle
 * @property {string} inputName - Model input tensor name (from session.inputNames[0])
 * @property {(name: string, data: Float32Array, dims: number[]) => Promise<{ data: Float32Array, dims: number[] }>} run
 * @property {() => void} dispose
 */
