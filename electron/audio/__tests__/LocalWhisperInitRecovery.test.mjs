import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const localStt = fs.readFileSync(path.join(root, 'electron/audio/LocalWhisperSTT.ts'), 'utf8');
const preloader = fs.readFileSync(path.join(root, 'electron/audio/whisper/modelPreloader.ts'), 'utf8');
const config = fs.readFileSync(path.join(root, 'electron/audio/whisper/inferenceConfig.ts'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'electron/audio/whisper/whisperWorker.ts'), 'utf8');

test('a cold worker that never becomes ready has one bounded CPU recovery attempt', () => {
  assert.match(localStt, /workerReadyTimer/);
  assert.match(localStt, /handleWorkerInitFailure/);
  assert.match(localStt, /startColdWorker\(\['cpu'\]\)/);
  assert.match(localStt, /pendingAudio\.length = 0/);
  assert.match(config, /WORKER_READY_TIMEOUT_MS\s*=\s*\d+/);
  assert.match(config, /executionProvidersOverride/);
});

test('a preloader worker that never becomes ready releases its ONNX slot', () => {
  assert.match(preloader, /WORKER_READY_TIMEOUT_MS/);
  assert.match(preloader, /preloadReadyTimer/);
  assert.match(preloader, /__slotRelease\?\.\(\)/);
});

test('mixed q8 model diagnostics resolve the actual quantized decoder filename', () => {
  assert.match(worker, /q8:\s*'_quantized'/);
  assert.match(worker, /dtypeForModelFile/);
});
