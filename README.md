# Background Removal Service

Client-side background removal service using U2-Net ONNX model. Runs entirely in the browser with WebGPU acceleration and WASM fallback.

## Features

- ONNX inference with U2-Net model (320x320 input)
- WebGPU preferred, WASM fallback (automatic)
- iOS/iPadOS detection -- forces WASM (WebGPU unreliable for ONNX on iOS)
- Web Worker execution -- inference off main thread
- Cancellation via `AbortSignal`
- Performance metrics
- CDN model loading via `modelId` with versioned URLs
- In-memory promise cache (single fetch per model per session)
- Optional IndexedDB persistent cache (survives sessions)
- Hot model swap and rollback via `modelId` config
- Two-stage resize (max 1024 -> model 320) with upscale back to original dimensions
- Warmup API for preloading model

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Models (Hugging Face)

Models are loaded from Hugging Face at runtime -- no local model file required.

The default model registry:

| modelId             | Source                          | Size     |
|---------------------|---------------------------------|----------|
| `u2net` (default)   | [tomjackson2023/rembg](https://huggingface.co/tomjackson2023/rembg)            | 176 MB   |
| `modnet`            | [Xenova/modnet](https://huggingface.co/Xenova/modnet) (full)                   | 25.9 MB  |
| `modnet-quantized`  | [Xenova/modnet](https://huggingface.co/Xenova/modnet) (uint8 quantized)        | 6.6 MB   |

Models are cached in-memory (per session) and optionally in IndexedDB (across sessions) so they are only downloaded once.

To add or swap models, edit `src/model/ModelRegistry.js`. Never overwrite an existing key -- add new entries instead.

### 3. WASM runtime files

The ONNX WASM runtime files are automatically copied from `node_modules` by the Vite build plugin (`vite-plugin-static-copy`). No manual setup needed.

WASM files must remain local (same-origin). Do **not** load WASM from CDN.

### 4. Run

```bash
npm run dev      # development server
npm run build    # production build
npm run preview  # preview production build
```

---

## API Reference

### Factory API (recommended)

Create a configured service instance with a specific model:

```js
import { createServiceProxy } from './src/index.js';

const service = createServiceProxy({ modelId: 'u2net' });

await service.warmup();
const result = await service.removeBackground('https://example.com/photo.jpg');

service.dispose();
```

Main-thread variant:

```js
import { createBackgroundRemovalService } from './src/index.js';

const service = createBackgroundRemovalService({ modelId: 'u2net' });

await service.warmup();
const result = await service.removeBackground('https://example.com/photo.jpg');

service.dispose();
```

Config options:

```js
{
  modelId?: string   // model identifier (default: "u2net")
}
```

Available models: `"u2net"`, `"modnet"`, `"modnet-quantized"`

### Bare exports (backward-compatible)

These use the default `modelId` (`"u2net"`) and work identically to previous versions:

```js
import {
  removeBackground,
  warmup,
  dispose,
  removeBackgroundInWorker,
  warmupWorker,
  disposeWorker,
} from './src/index.js';
```

### Input types

The service accepts any of these as source input:

| Type               | Description                          |
|--------------------|--------------------------------------|
| `string`           | URL (remote, blob:, data:)           |
| `HTMLImageElement`  | Already loaded image element         |
| `ImageData`         | Raw RGBA pixel data                  |

### Options

```js
{
  signal?: AbortSignal,       // cancellation
  maxDimension?: number,      // max resize before inference (default: 1024, 0 = no resize)
  threshold?: number,         // mask binarization threshold (default: 0.5)
  debug?: boolean             // include performance metrics in result
}
```

### Result

```js
{
  blob: Blob,                 // PNG with transparency (always present)
  imageData?: ImageData,      // same dimensions as original source
  metrics?: {                 // only when debug: true
    preprocessTime: number,   // ms
    inferenceTime: number,    // ms
    postprocessTime: number,  // ms
    totalTime: number,        // ms
    engine: 'webgpu' | 'wasm'
  }
}
```

Output dimensions always match the original source image.

---

## Usage

### Main thread

Inference runs on the main thread. Simple but blocks UI during processing.

```js
import { removeBackground, warmup, dispose } from './src/index.js';

// Warmup -- preload model (best-effort, never throws)
await warmup();

// Remove background from URL
const result = await removeBackground('https://example.com/photo.jpg');

// result.blob is a PNG Blob with transparency
const previewUrl = URL.createObjectURL(result.blob);
document.querySelector('img').src = previewUrl;
```

### Worker (recommended)

Inference runs in a Web Worker. UI stays responsive.

```js
import {
  removeBackgroundInWorker,
  warmupWorker,
  disposeWorker,
} from './src/index.js';

// Warmup worker
await warmupWorker();

// Remove background
const result = await removeBackgroundInWorker('https://example.com/photo.jpg');
const previewUrl = URL.createObjectURL(result.blob);
```

### From HTMLImageElement

```js
const img = document.querySelector('#my-image');
const result = await removeBackground(img);
```

### From ImageData

```js
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

const result = await removeBackground(imageData);
```

---

## Cancellation

Use `AbortController` to cancel a running operation:

```js
const controller = new AbortController();

const promise = removeBackground(imageSrc, {
  signal: controller.signal,
});

// Cancel when no longer needed (e.g. modal closes)
controller.abort();

try {
  await promise;
} catch (err) {
  if (err.message === 'Aborted') {
    console.log('Operation cancelled');
  }
}
```

---

## Performance Metrics

Enable with `debug: true`:

```js
const result = await removeBackground(imageSrc, { debug: true });

console.log(result.metrics);
// {
//   preprocessTime: 12.3,
//   inferenceTime: 85.7,
//   postprocessTime: 8.1,
//   totalTime: 120.5,
//   engine: 'webgpu'
// }
```

Or use the performance observer for all calls:

```js
import { onPerformanceEvent } from './src/index.js';

onPerformanceEvent((metrics) => {
  console.log(`${metrics.engine} total: ${metrics.totalTime.toFixed(1)}ms`);
});
```

---

## Cleanup

Release engine resources and terminate worker when done:

```js
import { dispose, disposeWorker } from './src/index.js';

// Main thread engine
dispose();

// Worker
disposeWorker();
```

---

## React Integration

### useBackgroundRemoval hook

```js
import { useState, useCallback, useEffect } from 'react';
import { createServiceProxy } from '../background-removal/src/index.js';

const service = createServiceProxy({ modelId: 'u2net' });
let warmedUp = false;

export function useBackgroundRemoval(imageSrc, options = {}) {
  const { runWhen = true } = options;
  const [status, setStatus] = useState('idle');
  const [blob, setBlob] = useState(null);
  const [error, setError] = useState(null);

  const run = useCallback(async () => {
    if (!imageSrc) {
      setStatus('idle');
      setBlob(null);
      setError(null);
      return;
    }

    setStatus('processing');
    setError(null);
    setBlob(null);

    try {
      if (!warmedUp) {
        await service.warmup();
        warmedUp = true;
      }
      const result = await service.removeBackground(imageSrc);
      setBlob(result.blob);
      setStatus('preview');
    } catch (err) {
      setError(err);
      setStatus('error');
    }
  }, [imageSrc]);

  useEffect(() => {
    if (runWhen && imageSrc) run();
  }, [imageSrc, runWhen, run]);

  const retry = useCallback(() => run(), [run]);

  return { status, blob, error, retry };
}
```

### Usage in component

```jsx
function RemoveBgModal({ imageSrc, runWhen }) {
  const { status, blob, error, retry } = useBackgroundRemoval(imageSrc, { runWhen });

  const previewUrl = blob ? URL.createObjectURL(blob) : null;

  return (
    <div>
      {status === 'processing' && <p>Processing...</p>}
      {status === 'error' && <button onClick={retry}>Retry</button>}
      {status === 'preview' && <img src={previewUrl} alt="Preview" />}
    </div>
  );
}
```

### Sidebar warmup

Preload the model when the sidebar mounts for zero first-click latency:

```js
import { useEffect } from 'react';
import { createServiceProxy } from '../background-removal/src/index.js';

const service = createServiceProxy({ modelId: 'u2net' });

function Sidebar() {
  useEffect(() => {
    service.warmup(); // best-effort, no await needed
  }, []);

  return <div>...</div>;
}
```

---

## Error Handling

The service throws structured errors:

| Error class       | When                                          |
|-------------------|-----------------------------------------------|
| `EngineInitError` | WebGPU and WASM engines both failed to init   |
| `InferenceError`  | Model inference failed or operation aborted    |
| `ModelLoadError`  | Model fetch from CDN failed (after retries)   |
| `WorkerError`     | Worker communication error                    |

```js
import {
  EngineInitError,
  InferenceError,
  ModelLoadError,
  WorkerError,
} from './src/index.js';

try {
  await removeBackground(imageSrc);
} catch (err) {
  if (err instanceof ModelLoadError) {
    console.error('Model load failed:', err.message);
  } else if (err instanceof InferenceError) {
    console.error('Inference failed:', err.message);
  } else if (err instanceof EngineInitError) {
    console.error('Engine init failed:', err.message);
  } else if (err instanceof WorkerError) {
    console.error('Worker error:', err.message);
  }
}
```

---

## Architecture

```
removeBackground(source, options)
  |
  v
resolveSource(URL | HTMLImageElement | ImageData)
  |  -> loadImage (URL -> HTMLImageElement)
  |  -> imageToImageData (HTMLImageElement -> ImageData, maxDimension cap)
  v
preprocess(ImageData)
  |  -> Stage 1: resize to maxDimension (1024), keep aspect ratio
  |  -> Stage 2: resize to 320x320 (model input)
  |  -> RGBA -> RGB, normalize 0-1, NCHW layout [1, 3, 320, 320]
  v
engine.run(tensor)
  |  -> EngineManager: WebGPU (preferred) or WASM (fallback, forced on iOS)
  |  -> OnnxSession: onnxruntime-web InferenceSession
  |  -> ModelLoader: resolve modelId -> CDN URL -> fetch (cached, retry x2)
  v
postprocess(mask, workImageData, originalW, originalH)
  |  -> min-max normalize raw logits to 0-1
  |  -> binarize with threshold (0.5)
  |  -> resize mask to work dimensions
  |  -> composite: source RGB + mask alpha
  |  -> upscale to original dimensions
  |  -> export PNG Blob
  v
{ blob, imageData?, metrics? }
```

### Model loading flow

```
config.modelId (e.g. "u2net")
  |
  v
ModelRegistry (static map: modelId -> CDN URL)
  |
  v
CdnResolver (validate + return URL)
  |
  v
ModelCache (in-memory promise memoization)
  |-- hit -> return cached ArrayBuffer
  |-- miss -> check IndexedDB persistent cache
  |             |-- hit -> return + store in memory
  |             |-- miss -> fetch from CDN (retry x2, backoff)
  |                           |-> store in IndexedDB (best-effort)
  |                           |-> store in memory cache
  v
ArrayBuffer -> OnnxSession
```

### File structure

```
src/
  core/
    types.js              # JSDoc type definitions
    errors.js             # EngineInitError, InferenceError, ModelLoadError, WorkerError
    contracts.js          # Engine interface contract

  engine/
    BackgroundRemovalEngine.js   # Engine interface (JSDoc)
    EngineManager.js             # Engine selection + fallback + caching
    webgpu/WebGPUEngine.js       # ONNX WebGPU engine
    wasm/WASMEngine.js           # ONNX WASM fallback engine

  runtime/onnx/
    OnnxSession.js        # onnxruntime-web wrapper

  model/
    ModelRegistry.js      # Static modelId -> CDN URL map
    CdnResolver.js        # Validate modelId, return CDN URL
    ModelCache.js         # In-memory promise memoization cache
    IndexedDBCache.js     # Optional IndexedDB persistent cache
    ModelLoader.js        # Orchestrates: resolve -> cache -> fetch -> store

  pipeline/
    preprocess.js         # ImageData -> NCHW Float32 tensor
    postprocess.js        # Mask -> composite -> PNG Blob

  utils/
    loadImage.js          # URL -> HTMLImageElement
    imageToImageData.js   # HTMLImageElement -> ImageData (with resize)
    resolveSource.js      # Any source -> { imageData, originalW, originalH }
    canvasExport.js       # ImageData -> Blob, resize, canvas helpers
    deviceDetect.js       # isIOS(), hasWebGPU()

  service/
    BackgroundRemovalService.js  # Main thread facade + factory
    ServiceProxy.js              # Worker proxy + factory (recommended)

  worker/
    background.worker.js  # Web Worker host

  index.js                # Public API exports
```

---

## Notes

- Browser only (requires DOM, Canvas, Web Worker)
- Accepts URL string, HTMLImageElement, or RGBA ImageData
- Always returns PNG Blob at original image dimensions
- WebGPU is preferred; WASM is automatic fallback
- iOS/iPadOS always uses WASM (WebGPU unreliable for ONNX)
- Models loaded from Hugging Face via `modelId` -- no local model file required
- WASM runtime files remain local (same-origin) -- never loaded from CDN
- In-memory cache prevents duplicate fetches; IndexedDB cache survives sessions
- Swap models anytime by changing `modelId` (e.g. `"modnet-quantized"` for fastest download)
