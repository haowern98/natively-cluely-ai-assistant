import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const worker = fs.readFileSync(path.join(root, 'electron/audio/whisper/whisperWorker.ts'), 'utf8');

test('English-only local models omit Whisper task and language options', () => {
  assert.match(worker, /Xenova\/whisper-tiny\.en/, 'the shared English-only set must cover Whisper .en models');
  assert.match(worker, /onnx-community\/moonshine-base-ONNX/, 'the shared English-only set must cover Moonshine');
  assert.match(worker, /const isEnglishOnly = ENGLISH_ONLY_MODELS\.has\(loadedModelId\)/, 'the transcribe path must use the shared English-only branch');
  assert.match(worker, /\.\.\.\(isEnglishOnly \? \{\} : \{ task: 'transcribe' \}\)/, 'English-only requests must not pass task');
  assert.match(worker, /if \(language && !isEnglishOnly\) opts\.language = language/, 'English-only requests must not pass language');
});
