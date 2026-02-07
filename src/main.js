/**
 * Demo: call removeBackground (main thread and worker), warmup, log result.
 * Tests both ImageData input and URL input with Blob output.
 */

import {
  removeBackground,
  warmup,
  removeBackgroundInWorker,
  warmupWorker,
  onPerformanceEvent,
} from './index.js';

const logEl = document.getElementById('log');
const previewEl = document.getElementById('preview');

function log(msg) {
  logEl.textContent += msg + '\n';
}

function clearLog() {
  logEl.textContent = '';
  if (previewEl) previewEl.innerHTML = '';
}

function makeTestImageData(width = 50, height = 50) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4 + 0] = 100;
    data[i * 4 + 1] = 150;
    data[i * 4 + 2] = 200;
    data[i * 4 + 3] = 255;
  }
  return new ImageData(data, width, height);
}

function showPreview(blob) {
  if (!previewEl) return;
  const url = URL.createObjectURL(blob);
  const img = document.createElement('img');
  img.src = url;
  img.style.maxWidth = '300px';
  img.style.border = '1px solid #ccc';
  previewEl.appendChild(img);
}

onPerformanceEvent((m) => {
  log(`  [perf] ${m.engine} total=${m.totalTime.toFixed(1)}ms`);
});

document.getElementById('run-main').onclick = async () => {
  clearLog();
  log('Running on main thread (ImageData input)...');
  const input = makeTestImageData();
  try {
    const result = await removeBackground(input, { debug: true });
    log(`OK: blob size=${result.blob.size} bytes, type=${result.blob.type}`);
    if (result.imageData) log(`  imageData: ${result.imageData.width}x${result.imageData.height}`);
    if (result.metrics) log(`  metrics: ${JSON.stringify(result.metrics)}`);
    showPreview(result.blob);
  } catch (e) {
    log(`Error: ${e.name} ${e.message}`);
  }
};

document.getElementById('run-worker').onclick = async () => {
  clearLog();
  log('Running in worker (ImageData input)...');
  const input = makeTestImageData();
  try {
    const result = await removeBackgroundInWorker(input, { debug: true });
    log(`OK: blob size=${result.blob.size} bytes, type=${result.blob.type}`);
    if (result.imageData) log(`  imageData: ${result.imageData.width}x${result.imageData.height}`);
    if (result.metrics) log(`  metrics: ${JSON.stringify(result.metrics)}`);
    showPreview(result.blob);
  } catch (e) {
    log(`Error: ${e.name} ${e.message}`);
  }
};

document.getElementById('warmup').onclick = async () => {
  clearLog();
  log('Warming up (main thread)...');
  try {
    await warmup();
    log('Warmup OK');
  } catch (e) {
    log(`Warmup error: ${e.message}`);
  }
};
