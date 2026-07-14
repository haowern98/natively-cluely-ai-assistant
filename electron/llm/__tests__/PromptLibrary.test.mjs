import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Prompt Library stores only validated overrides and resolves them at request time', () => {
  const registry = read('electron/llm/PromptOverrides.ts');
  assert.match(registry, /PROMPT_LIBRARY/, 'prompt sources must be exposed through one catalog');
  assert.match(registry, /SettingsManager/, 'overrides must persist locally');
  assert.match(registry, /valid\.has\(id\)/, 'unknown prompt ids must not be persisted');
  assert.match(registry, /resolvePromptOverrides/, 'saved overrides need a shared resolver');
  assert.match(read('electron/LLMHelper.ts'), /systemPromptOverride = resolvePromptOverrides\(systemPromptOverride\)/, 'normal model routes must use saved overrides');
  assert.match(read('src/components/SettingsOverlay.tsx'), /Prompt Library[\s\S]*Save override/, 'General settings must provide the editor');
  assert.match(read('src/components/SettingsOverlay.tsx'), /h-\[560px\][\s\S]*min-h-0[\s\S]*overflow-y-auto/, 'the prompt list must be constrained and scroll inside its card');
  assert.match(read('src/components/SettingsOverlay.tsx'), /h-\[470px\]/, 'the prompt editor must extend to the lower prompt-list rows');
});
