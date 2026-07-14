import * as main from './prompts';
import * as tiny from './tinyPrompts';
import * as vision from '../services/screen/visionPrompts';
import * as rag from '../rag/prompts';
import { SettingsManager } from '../services/SettingsManager';

export type PromptLibraryEntry = { id: string; label: string; category: string; defaultValue: string };

const sources: Array<[string, string, Record<string, unknown>]> = [
  ['main', 'Core & Answering', main],
  ['tiny', 'Local / Tiny Models', tiny],
  ['vision', 'Screenshot & Vision', vision],
  ['rag', 'Meeting RAG', rag],
];

const seen = new Set<string>();
export const PROMPT_LIBRARY: PromptLibraryEntry[] = sources.flatMap(([prefix, category, source]) =>
  Object.entries(source).flatMap(([name, value]) => {
    if (typeof value !== 'string' || (!name.endsWith('_PROMPT') && name !== 'CORE_IDENTITY' && name !== 'EXECUTION_CONTRACT')) return [];
    if (seen.has(value)) return [];
    seen.add(value);
    return [{ id: `${prefix}:${name}`, label: name.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), category, defaultValue: value }];
  }),
);

const byDefault = [...PROMPT_LIBRARY].sort((a, b) => b.defaultValue.length - a.defaultValue.length);

export function getPromptLibrary() {
  const overrides = SettingsManager.getInstance().get('promptOverrides') || {};
  return PROMPT_LIBRARY.map(entry => ({ ...entry, value: overrides[entry.id] || entry.defaultValue, isOverridden: Boolean(overrides[entry.id]) }));
}

export function savePromptOverrides(input: Record<string, string>) {
  const valid = new Set(PROMPT_LIBRARY.map(entry => entry.id));
  const overrides: Record<string, string> = {};
  for (const [id, value] of Object.entries(input || {})) {
    if (valid.has(id) && typeof value === 'string' && value.trim()) overrides[id] = value;
  }
  SettingsManager.getInstance().set('promptOverrides', overrides);
}

/** Replaces a built-in prompt (including a built-in prefix with runtime context appended). */
export function resolvePromptOverrides(prompt: string | undefined): string | undefined {
  if (!prompt) return prompt;
  const overrides = SettingsManager.getInstance().get('promptOverrides') || {};
  let resolved = prompt;
  for (const entry of byDefault) {
    const override = overrides[entry.id];
    if (override && resolved.includes(entry.defaultValue)) resolved = resolved.replace(entry.defaultValue, override);
  }
  return resolved;
}
