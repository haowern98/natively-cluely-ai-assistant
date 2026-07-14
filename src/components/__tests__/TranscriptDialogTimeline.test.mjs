import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fs.readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../NativelyInterface.tsx'),
  'utf8',
);

test('word-by-word interviewer partials append into one wrapping dialog bubble', () => {
  assert.match(source, /appendInterviewerTranscriptText/);
  assert.match(source, /\$\{current\}\s\$\{chunk\}/);
  assert.doesNotMatch(source, /mergeRollingTranscriptPartial/);
  assert.match(source, /const \[activeInterviewerTranscript, setActiveInterviewerTranscript\]/);
  assert.match(source, /setActiveInterviewerTranscript\(\{ id, text: chunk \}\)/);
});

test('interviewer dialogs stay display-only and finalize around LLM responses', () => {
  assert.match(source, /m\.role !== 'interviewer'/);
  assert.match(source, /finalizeActiveInterviewerTranscript/);
  assert.match(source, /INTERVIEWER_TRANSCRIPT_FINALIZE_MS\s*=\s*3 \* 60 \* 1000/);
  assert.match(source, /msg\.isStreaming \? 'italic' : ''/);
});
