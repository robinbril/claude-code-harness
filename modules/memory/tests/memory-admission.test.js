'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const SCRIPT = path.join(__dirname, '..', 'hooks', 'memory-admission.js');

function admit(digest) {
  const result = spawnSync(process.execPath, [SCRIPT], { input: digest, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

describe('memory admission', () => {
  it('skips a short transient exchange', () => {
    assert.deepEqual(admit('## Robin\nga door\n\n## Claude\nPrima.'), {
      decision: 'skip', reason: 'transient_or_too_short', signals: 0,
    });
  });

  it('admits a durable verified decision', () => {
    assert.deepEqual(admit('## Robin\nFix de OAuth-flow.\n\n## Claude\nVERIFIED: de OAuth-configuratie is aangepast en de acceptance test is geslaagd.'), {
      decision: 'admit', reason: 'durable_signal', signals: 2,
    });
  });

  it('keeps uncertain substantial context for the distiller', () => {
    const digest = `## Robin\n${'Lees deze notities zorgvuldig door. '.repeat(20)}`;
    assert.deepEqual(admit(digest), { decision: 'admit', reason: 'uncertain_default', signals: 0 });
  });
});
