import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { syncHarnesses } from '../tools/multi-harness-sync/sync-harnesses.mjs';

function makePolicy(coreText = '# Core\n- Verify before done.\n') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mhs-test-'));
  const policyDir = path.join(root, 'policy');
  const homeDir = path.join(root, 'home');
  fs.mkdirSync(policyDir, { recursive: true });
  fs.writeFileSync(path.join(policyDir, 'core.md'), coreText);
  fs.writeFileSync(path.join(policyDir, 'adapter-claude.md'), '## Claude\n- Use sonnet + opus advisor.\n');
  fs.writeFileSync(path.join(policyDir, 'adapter-codex.md'), '## Codex\n- Native goals enabled.\n');
  fs.writeFileSync(path.join(policyDir, 'adapter-antigravity.md'), '## Antigravity\n- Use file:// links.\n');
  return { root, policyDir, homeDir };
}

test('writes all 3 harness roots and detects drift cleanly', () => {
  const { root, policyDir, homeDir } = makePolicy();
  const w = syncHarnesses({ policyDir, homeDir, write: true });
  assert.equal(w.ok, true);
  assert.equal(w.summary.length, 3);

  const c1 = syncHarnesses({ policyDir, homeDir, write: false });
  assert.equal(c1.ok, true);

  // Witness: manual edit triggers drift error
  const claudeFile = path.join(homeDir, '.claude', 'CLAUDE.md');
  fs.appendFileSync(claudeFile, '\n# manual drift\n');
  const c2 = syncHarnesses({ policyDir, homeDir, write: false });
  assert.equal(c2.ok, false);
  assert.ok(c2.errors.some((e) => e.includes('drift detected')));
  fs.rmSync(root, { recursive: true, force: true });
});

test('witness: fails when generated root exceeds 6 KB context budget', () => {
  const { root, policyDir, homeDir } = makePolicy('x'.repeat(6500));
  const res = syncHarnesses({ policyDir, homeDir, write: false, maxBytes: 6144 });
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('exceeds root context budget')));
  fs.rmSync(root, { recursive: true, force: true });
});
