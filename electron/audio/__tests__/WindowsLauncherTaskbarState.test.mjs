import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const source = readFileSync(path.resolve(__dirname, '../../../electron/WindowHelper.ts'), 'utf8');

function extractMethodBody(methodName) {
  const match = new RegExp(`public\\s+${methodName}\\s*\\([^)]*\\)\\s*(?::[^\\{]*)?\\{`).exec(source);
  assert.ok(match, `could not locate ${methodName}`);

  let index = match.index + match[0].length;
  let depth = 1;
  const start = index;
  while (index < source.length && depth > 0) {
    if (source[index] === '{') depth++;
    else if (source[index] === '}') depth--;
    index++;
  }
  assert.equal(depth, 0, `unbalanced braces in ${methodName}`);
  return source.slice(start, index - 1);
}

test('Windows window swaps hide the launcher from the taskbar only while the overlay is active', () => {
  const overlay = extractMethodBody('switchToOverlay');
  const launcher = extractMethodBody('switchToLauncher');

  const hideIndex = overlay.indexOf('this.launcherWindow.setSkipTaskbar(true)');
  const overlayShowIndex = overlay.indexOf('this.overlayWindow.show()');
  assert.ok(hideIndex >= 0, 'switchToOverlay() must set the launcher to skip the Windows taskbar.');
  assert.ok(overlayShowIndex >= 0, 'sanity: switchToOverlay() must show the overlay.');
  assert.ok(hideIndex < overlayShowIndex, 'the launcher must leave the taskbar before the overlay is shown.');
  assert.match(overlay, /process\.platform\s*===\s*['"]win32['"]/);

  const restoreIndex = launcher.indexOf('this.launcherWindow.setSkipTaskbar(false)');
  const launcherShowIndex = launcher.indexOf('this.launcherWindow.show()');
  assert.ok(restoreIndex >= 0, 'switchToLauncher() must restore the launcher to the Windows taskbar.');
  assert.ok(launcherShowIndex >= 0, 'sanity: switchToLauncher() must show the launcher.');
  assert.ok(restoreIndex < launcherShowIndex, 'the launcher must return to the taskbar before it is shown.');
  assert.match(launcher, /process\.platform\s*===\s*['"]win32['"]/);
});
