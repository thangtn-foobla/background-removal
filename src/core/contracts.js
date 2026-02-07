/**
 * Contracts (engine interface). No implementation.
 * @module core/contracts
 */

/**
 * Engine plugin contract. Implementations: WebGPUEngine, WASMEngine.
 * @typedef {Object} BackgroundRemovalEngine
 * @property {string} name - 'webgpu' | 'wasm'
 * @property {() => Promise<void>} init - Optional config in future. init(options?: EngineInitOptions)
 * @property {(input: import('./types.js').FakeTensor) => Promise<import('./types.js').FakeMask>} run
 * @property {() => void} dispose
 */

export const __contractsModule = true;
