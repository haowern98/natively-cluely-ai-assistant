import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('vision requests batch only after the existing five-image path', () => {
  const helper = read('electron/LLMHelper.ts');

  assert.match(helper, /const VISION_BATCH_SIZE = 5;/);
  assert.match(helper, /const MAX_VISION_IMAGES = 20;/);
  assert.match(helper, /imagePaths\?\.length > VISION_BATCH_SIZE/);
  assert.match(helper, /slice\(-MAX_VISION_IMAGES\)/);
  assert.match(helper, /start \+= VISION_BATCH_SIZE/);
});

test('the UI and What to Answer IPC accept twenty attached screenshots', () => {
  const ui = read('src/components/NativelyInterface.tsx');
  const ipc = read('electron/ipcHandlers.ts');

  assert.match(ui, /const ATTACHED_SCREENSHOT_LIMIT = 20;/);
  assert.match(ui, /updated\.slice\(-ATTACHED_SCREENSHOT_LIMIT\)/);
  assert.match(ipc, /imagePaths\.length > 20/);
});
