/**
 * Engine plugin interface. No implementation here.
 * Implementations: WebGPUEngine, WASMEngine.
 * @module engine/BackgroundRemovalEngine
 */

/**
 * @typedef {import('../core/types.js').FakeTensor} FakeTensor
 * @typedef {import('../core/types.js').FakeMask} FakeMask
 * @typedef {import('../core/types.js').EngineInitOptions} EngineInitOptions
 */

/**
 * Contract for background removal engines.
 * @typedef {Object} BackgroundRemovalEngine
 * @property {string} name - 'webgpu' | 'wasm'
 * @property {(options?: EngineInitOptions) => Promise<void>} init
 * @property {(input: FakeTensor) => Promise<FakeMask>} run
 * @property {() => void} dispose
 */

export const __engineInterface = true;
