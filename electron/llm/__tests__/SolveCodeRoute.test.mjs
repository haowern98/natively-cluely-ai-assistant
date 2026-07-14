import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('Solve Code is an isolated full-solution route', () => {
  const engine = read('electron/IntelligenceEngine.ts');
  const manager = read('electron/IntelligenceManager.ts');
  const ipc = read('electron/ipcHandlers.ts');
  const preload = read('electron/preload.ts');
  const rendererTypes = read('src/types/electron.d.ts');
  const ui = read('src/components/NativelyInterface.tsx');

  assert.match(engine, /'solve_code'/, 'engine must have a dedicated Solve Code mode');
  assert.match(engine, /runSolveCode\s*\(/, 'engine must expose the dedicated executor');
  assert.match(manager, /runSolveCode\s*\(/, 'manager must expose the dedicated executor');
  assert.match(ipc, /safeHandle\(\s*'generate-solve-code'/, 'IPC must use a separate Solve Code channel');
  assert.match(preload, /generateSolveCode/, 'preload must expose Solve Code without changing Code Hint');
  assert.match(rendererTypes, /generateSolveCode/, 'renderer API types must expose Solve Code');
  assert.match(ui, /handleSolveCode[\s\S]*generateSolveCode/, 'Solve Code button must use only the new API');
});

test('Solve Code prompt returns code and treats transcript as noisy context', () => {
  const prompts = read('electron/llm/prompts.ts');
  const tinyPrompts = read('electron/llm/tinyPrompts.ts');
  const solveCodeLlm = read('electron/llm/SolveCodeLLM.ts');
  const solveCodeLlmPath = path.join(root, 'electron/llm/SolveCodeLLM.ts');

  assert.ok(fs.existsSync(solveCodeLlmPath), 'Solve Code needs its own LLM wrapper so Code Hint remains unchanged');
  assert.match(prompts, /SOLVE_CODE_PROMPT/, 'full-solution system prompt must be separate from Code Hint');
  assert.match(prompts, /complete, runnable solution/i, 'prompt must explicitly request a full working solution');
  assert.match(prompts, /transcript.*noisy|noisy.*transcript/i, 'prompt must tell the model that STT can be wrong');
  assert.match(prompts, /non-coding|non coding/i, 'prompt must filter irrelevant transcript chatter');
  assert.match(prompts, /screenshot.*problem statement.*transcript|problem statement.*transcript/i, 'prompt must establish coding-context priority');
  assert.match(prompts, /comment all meaningful.*only.*trivial/i, 'normal Solve Code prompt must comment all but trivial code');
  assert.match(tinyPrompts, /comment all meaningful.*only.*trivial/i, 'tiny Solve Code prompt must comment all but trivial code');
  assert.doesNotMatch(solveCodeLlm, /doesn't support image input/, 'Solve Code must delegate attached images to streamChat instead of rejecting the signed-in Codex route locally');
});
