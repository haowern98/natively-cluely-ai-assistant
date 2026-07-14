import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('Solve Code has a configurable Ctrl+Shift+S shortcut wired to its existing handler', () => {
  const keybindManager = read('electron/services/KeybindManager.ts');
  const main = read('electron/main.ts');
  const shortcuts = read('src/hooks/useShortcuts.ts');
  const settings = read('src/components/SettingsOverlay.tsx');
  const overlay = read('src/components/NativelyInterface.tsx');

  assert.match(keybindManager, /id: 'chat:solveCode'[\s\S]*accelerator: 'CommandOrControl\+Shift\+S'/);
  assert.match(main, /actionId === 'chat:solveCode'/);
  assert.match(main, /'chat:solveCode': 'solveCode'/);

  assert.match(shortcuts, /solveCode: string\[\];/);
  assert.match(shortcuts, /solveCode: \[mod, shift, 'S'\]/);
  assert.match(shortcuts, /kb\.id === 'chat:solveCode'\) newShortcuts\.solveCode = keys/);
  assert.match(shortcuts, /case 'solveCode': backendId = 'chat:solveCode'; break;/);

  assert.match(settings, /id: 'solveCode', label: 'Solve Code'/);
  assert.match(overlay, /isShortcutPressed\(e, 'solveCode'\)[\s\S]*handleSolveCode\(\)/);
  assert.match(overlay, /action === 'solveCode'\) handlers\.handleSolveCode\(\)/);
});
