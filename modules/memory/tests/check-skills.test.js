'use strict';
/**
 * tests/check-skills.test.js
 * Regression witnesses for scripts/check-skills.mjs. Pure Node stdlib.
 */

const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'check-skills.mjs');
const tempDirs = [];

function makeFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iam-check-skills-'));
  tempDirs.push(dir);
  fs.mkdirSync(path.join(dir, 'skills', 'demo'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'hooks'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'integrations'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'skills', 'demo', 'SKILL.md'),
    '---\nname: demo\ndescription: Demo memory helper. Don\'t use when: throwaway notes.\n---\n\n# Demo\n',
  );
  fs.writeFileSync(path.join(dir, 'hooks', 'sample.js'), '// clean hook\n');
  fs.writeFileSync(path.join(dir, 'integrations', 'guide.md'), '# Clean guide\n');
  fs.writeFileSync(path.join(dir, 'README.md'), '# Demo Repo\n');
  return dir;
}

function runChecker(rootDir) {
  return spawnSync(process.execPath, [SCRIPT, '--root', rootDir], { encoding: 'utf8' });
}

afterEach(() => {
  while (tempDirs.length) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('check-skills.mjs', () => {
  it('passes on a clean fixture repo', () => {
    const dir = makeFixture();
    const res = runChecker(dir);
    assert.equal(res.status, 0, res.stderr);
  });

  it('fails when a SKILL.md lacks a negative boundary', () => {
    const dir = makeFixture();
    fs.writeFileSync(
      path.join(dir, 'skills', 'demo', 'SKILL.md'),
      '---\nname: demo\ndescription: Demo memory helper with no boundaries.\n---\n\n# Demo\n',
    );
    const res = runChecker(dir);
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /negative boundary/i);
  });

  it('fails when a personal path leaks into hooks/', () => {
    const dir = makeFixture();
    const leaked = '/' + 'Us' + 'ers/alice/private-dir';
    fs.writeFileSync(path.join(dir, 'hooks', 'sample.js'), `const p = '${leaked}';\n`);
    const res = runChecker(dir);
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /leaked macOS personal path/i);
  });

  it('fails when a private IP leaks into integrations/', () => {
    const dir = makeFixture();
    const ip = '192.168.' + '5.9';
    fs.writeFileSync(path.join(dir, 'integrations', 'guide.md'), `Server: ${ip}\n`);
    const res = runChecker(dir);
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /disallowed IPv4 literal/i);
  });

  it('passes on the real infinite-agent-memory repository', () => {
    const res = runChecker(REPO_ROOT);
    assert.equal(res.status, 0, res.stderr || res.stdout);
  });
});
