// electron/services/__tests__/ProfileIntelligenceGate.test.mjs
//
// Verifies the Profile Intelligence IPC handlers keep only unavailable private
// features behind the Pro/trial gate. Resume, JD, and Profile Mode have a local
// fallback in the source-available build.
// We test this at the source level (matching the existing ModeBleeding.test
// pattern) because the IPC handlers themselves require an Electron app
// runtime to instantiate.
//
// The contract is: Company Research and Negotiation remain gated because their
// private backend is absent. Resume, JD, and Profile Mode are local features.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { findSafeHandle, sliceSafeHandleBlock } from './ipcTestUtils.mjs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.resolve(__dirname, '../../ipcHandlers.ts');
const require = createRequire(import.meta.url);

const makeMemoryDatabase = () => {
  let stored = null;
  return {
    getDb: () => ({
      prepare: () => ({
        get: () => stored ? { structured_json: stored } : undefined,
        run: (value) => { stored = value; },
      }),
    }),
  };
};

const GUARDED_HANDLERS = [
  'profile:research-company',
  'profile:generate-negotiation',
];

describe('Profile Intelligence IPC: Pro/trial gate', () => {
  const source = fs.readFileSync(SOURCE, 'utf8');

  for (const handler of GUARDED_HANDLERS) {
    test(`handler "${handler}" calls isProOrTrialActive() before doing work`, () => {
      // Find the handler body — start at safeHandle("name", and run until the
      // matching });
      const idx = findSafeHandle(source, handler);
      assert.ok(idx >= 0, `Handler ${handler} not found in ipcHandlers.ts`);

      const slice = sliceSafeHandleBlock(source, handler).slice(0, 3000);

      // The gate call must appear before the orchestrator is invoked. We
      // assert presence; ordering is verified by a separate index check.
      assert.ok(
        slice.includes('isProOrTrialActive()'),
        `Handler ${handler} must invoke isProOrTrialActive() to enforce the gate`
      );
      assert.ok(
        slice.includes('Pro license required'),
        `Handler ${handler} must return the "Pro license required" error when gated out`
      );

      const gateIdx = slice.indexOf('isProOrTrialActive()');
      const ingestIdx = Math.min(
        ...['ingestDocument', 'getKnowledgeOrchestrator', 'setKnowledgeMode', 'generateNegotiation', 'getCompanyResearchEngine']
          .map(s => {
            const i = slice.indexOf(s);
            return i >= 0 ? i : Number.MAX_SAFE_INTEGER;
          })
      );
      assert.ok(
        gateIdx < ingestIdx,
        `Handler ${handler}: gate check (idx ${gateIdx}) must precede premium work (idx ${ingestIdx})`
      );
    });
  }

  for (const handler of ['profile:upload-resume', 'profile:set-mode', 'profile:upload-jd']) {
    test(`handler "${handler}" uses the local profile fallback instead of a Pro gate`, () => {
      const slice = sliceSafeHandleBlock(source, handler).slice(0, 3000);
      assert.ok(slice.includes('getKnowledgeOrchestrator'), `${handler} must resolve the local-compatible profile service`);
      assert.equal(slice.includes('isProOrTrialActive()'), false, `${handler} must not require Pro`);
    });
  }

  test('profile:get-status returns safe defaults when premium is unavailable (does not call ingest)', () => {
    const idx = findSafeHandle(source, 'profile:get-status');
    assert.ok(idx >= 0);
    const slice = sliceSafeHandleBlock(source, 'profile:get-status').slice(0, 1500);
    // get-status is intentionally NOT gated (it just reports status) — it
    // should return a falsy hasProfile when the orchestrator is missing.
    assert.ok(slice.includes('hasProfile: false'), 'profile:get-status must default to hasProfile=false when orchestrator missing');
  });

  test('the source-available build attaches the local Profile service', () => {
    const mainPath = path.resolve(__dirname, '../../main.ts');
    const mainSource = fs.readFileSync(mainPath, 'utf8');
    assert.match(mainSource, /LocalProfileService/);
    assert.match(mainSource, /setKnowledgeOrchestrator\(this\.knowledgeOrchestrator\)/);
  });

  test('the Profile UI frees only Resume, JD, and Profile Mode', () => {
    const uiPath = path.resolve(__dirname, '../../../src/components/ProfileIntelligenceSettings.tsx');
    const uiSource = fs.readFileSync(uiPath, 'utf8');
    assert.match(uiSource, /hasAccess=\{true\}/);
    assert.match(uiSource, /if \(n\.id === 'company'\) return hasProfileAccess/);
    assert.match(uiSource, /if \(n\.id === 'negotiation'\) return hasProfileAccess/);
  });

  test('the local service uses existing profile evidence routing', () => {
    const servicePath = path.resolve(__dirname, '../LocalProfileService.ts');
    const service = fs.readFileSync(servicePath, 'utf8');
    assert.match(service, /selectManualProfileEvidence/);
    assert.match(service, /buildProfileJitPrompt/);
    assert.match(service, /isLocalProfileService = true/);
  });
});

describe('Profile Intelligence: resume + JD storage tables exist in the schema', () => {
  const dbPath = path.resolve(__dirname, '../../db/DatabaseManager.ts');
  const dbSource = fs.readFileSync(dbPath, 'utf8');

  test('user_profile table is declared', () => {
    assert.ok(dbSource.includes('CREATE TABLE IF NOT EXISTS user_profile'));
  });

  test('resume_nodes table is declared', () => {
    assert.ok(dbSource.includes('CREATE TABLE IF NOT EXISTS resume_nodes'));
  });
});

test('local profile context includes Resume source text for questions without a structured match', async () => {
  const { LocalProfileService } = require(path.resolve(__dirname, '../../../dist-electron/electron/services/LocalProfileService.js'));
  const service = new LocalProfileService(makeMemoryDatabase());
  service.ingestText('resume', 'resume.pdf', 'Ada Lovelace\nSkills\nTypeScript\nLocation: Kuala Lumpur');
  service.setKnowledgeMode(true);

  const result = await service.processQuestion('where are you from?');
  assert.match(result.contextBlock, /Kuala Lumpur/);
});

test('local profile context includes JD source for role questions', async () => {
  const { LocalProfileService } = require(path.resolve(__dirname, '../../../dist-electron/electron/services/LocalProfileService.js'));
  const service = new LocalProfileService(makeMemoryDatabase());
  service.ingestText('resume', 'resume.pdf', 'Ada Lovelace\nSkills\nTypeScript');
  service.ingestText('jd', 'job.pdf', 'Software Engineer I\nResponsibilities\nBuild reliable systems');
  service.setKnowledgeMode(true);

  const result = await service.processQuestion('have you read about our job description?');
  assert.match(result.contextBlock, /Software Engineer I/);
});
