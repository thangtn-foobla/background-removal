/**
 * Static model registry: maps modelId → Hugging Face CDN URL.
 *
 * All models are hosted on Hugging Face and served via their CDN.
 * Use the /resolve/main/ URL pattern for direct file access.
 *
 * Rules:
 *   - Never overwrite an existing key; add new versions as new entries.
 *   - Phase 3: static registry only (no remote JSON fetch).
 *
 * @module model/ModelRegistry
 */

/** @type {Record<string, string>} */
export const ModelRegistry = {
  // U2-Net — full precision (176 MB)
  'u2net': 'https://huggingface.co/tomjackson2023/rembg/resolve/main/u2net.onnx',

  // MODNet — full precision (25.9 MB)
  'modnet': 'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model.onnx',

  // MODNet — quantized uint8 (6.6 MB, fastest to download)
  'modnet-quantized': 'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_quantized.onnx',

  // BRIA RMBG-1.4 — full precision (176 MB). Input size 1024×1024; pipeline may need per-model dims.
  'rmbg-1.4': 'https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model.onnx',
  // BRIA RMBG-1.4 — fp16 (88 MB)
  'rmbg-1.4-fp16': 'https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model_fp16.onnx',
  // BRIA RMBG-1.4 — quantized (44 MB)
  'rmbg-1.4-quantized': 'https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model_quantized.onnx',
};

/** Default model used when no modelId is specified. */
export const DEFAULT_MODEL_ID = 'u2net';

/**
 * Model input size (square) per modelId. Default 320 for U2-Net/MODNet; 1024 for RMBG-1.4.
 * @type {Record<string, number>}
 */
export const ModelInputSizes = {
  'rmbg-1.4': 1024,
  'rmbg-1.4-fp16': 1024,
  'rmbg-1.4-quantized': 1024,
};

const DEFAULT_INPUT_SIZE = 320;

/**
 * @param {string} [modelId]
 * @returns {number} Model input dimension (width/height)
 */
export function getModelInputSize(modelId) {
  if (!modelId) return DEFAULT_INPUT_SIZE;
  return ModelInputSizes[modelId] ?? DEFAULT_INPUT_SIZE;
}
