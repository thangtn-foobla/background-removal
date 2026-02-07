/**
 * Structured errors for background removal. No raw engine errors leaked.
 * @module core/errors
 */

export class EngineInitError extends Error {
  /**
   * @param {string} message
   * @param {string} [engineName]
   * @param {Error} [cause]
   */
  constructor(message, engineName, cause) {
    super(message);
    this.name = 'EngineInitError';
    this.engineName = engineName;
    this.cause = cause;
  }
}

export class InferenceError extends Error {
  /**
   * @param {string} message
   * @param {Error} [cause]
   */
  constructor(message, cause) {
    super(message);
    this.name = 'InferenceError';
    this.cause = cause;
  }
}

export class ModelLoadError extends Error {
  /**
   * @param {string} message
   * @param {Error} [cause]
   */
  constructor(message, cause) {
    super(message);
    this.name = 'ModelLoadError';
    this.cause = cause;
  }
}

export class WorkerError extends Error {
  /**
   * @param {string} message
   * @param {Error} [cause]
   */
  constructor(message, cause) {
    super(message);
    this.name = 'WorkerError';
    this.cause = cause;
  }
}

/**
 * Serialize error for postMessage (worker). Includes one level of cause for debugging.
 * @param {Error} err
 * @returns {{ name: string, message: string, cause?: { name: string, message: string } }}
 */
export function serializeError(err) {
  const out = {
    name: err?.name ?? 'Error',
    message: err?.message ?? String(err),
  };
  if (err?.cause && typeof err.cause?.message === 'string') {
    out.cause = {
      name: err.cause?.name ?? 'Error',
      message: err.cause.message,
    };
    // One more level so "All engines failed" -> "WASM engine init failed" -> "HTTP 404"
    if (err.cause?.cause && typeof err.cause.cause?.message === 'string') {
      out.cause.cause = {
        name: err.cause.cause?.name ?? 'Error',
        message: err.cause.cause.message,
      };
    }
  }
  return out;
}

/**
 * Deserialize error from worker.
 * @param {{ name: string, message: string, cause?: { name: string, message: string, cause?: { name: string, message: string } } }} obj
 * @returns {Error}
 */
export function deserializeError(obj) {
  const cls = obj?.name === 'EngineInitError' ? EngineInitError
    : obj?.name === 'InferenceError' ? InferenceError
    : obj?.name === 'ModelLoadError' ? ModelLoadError
    : obj?.name === 'WorkerError' ? WorkerError
    : Error;
  let message = obj?.message ?? 'Unknown error';
  if (obj?.cause?.message) {
    message += ': ' + obj.cause.message;
    if (obj.cause?.cause?.message) message += ': ' + obj.cause.cause.message;
  }
  const e = new cls(message);
  e.name = obj?.name ?? 'Error';
  if (obj?.cause) {
    const inner = Object.assign(new Error(obj.cause.message), { name: obj.cause.name ?? 'Error' });
    if (obj.cause.cause) {
      inner.cause = Object.assign(new Error(obj.cause.cause.message), { name: obj.cause.cause.name ?? 'Error' });
    }
    e.cause = inner;
  }
  return e;
}
