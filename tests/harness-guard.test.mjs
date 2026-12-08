import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir, write, runScript, ROOT } from './helpers.mjs';
import {
  checkInstructionBudgets,
  checkSkillsDir,
  checkMcpConfig,
  runHarnessGuard,
} from '../tools/harness-guard/check-harness.mjs';

const CLI = path.join(ROOT, 'tools/harness-guard/check-harness.mjs');

test('checkInstructionBudgets passes within root and nested limits', () => {
  const dir = tempDir('hg-ok-');
  write(dir, 'CLAUDE.md', 'x'.repeat(6144));
  write(dir, 'AGENTS.md', 'y'.repeat(2000));
  write(dir, 'packages/app/CLAUDE.md', 'z'.repeat(4096));
  const res = checkInstructionBudgets(dir);
  assert.equal(res.ok, true, JSON.stringify(res.violations));
  assert.equal(res.checked.length, 3);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('checkInstructionBudgets flags root > 6144 B and nested > 4096 B', () => {
  const dir = tempDir('hg-bad-');
  write(dir, 'CLAUDE.md', 'a'.repeat(6145));
  write(dir, 'services/api/CLAUDE.md', 'b'.repeat(4097));
  const res = checkInstructionBudgets(dir);
  assert.equal(res.ok, false);
  assert.equal(res.violations.length, 2);
  assert.match(res.violations.join('\n'), /CLAUDE\.md.*6145.*6144/);
  assert.match(res.violations.join('\n'), /services\/api\/CLAUDE\.md.*4097.*4096/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('checkSkillsDir enforces frontmatter budget, prefix hygiene and negative boundaries', () => {
  const dir = tempDir('hg-skills-');
  write(dir, 'good-one/SKILL.md', '---\nname: good-one\ndescription: Helps with X. Do not use for Y.\n---\nBody\n');
  const okRes = checkSkillsDir(dir, { maxSkillFmBytes: 500 });
  assert.equal(okRes.ok, true, JSON.stringify(okRes.violations));
  assert.equal(okRes.negativeBoundaryCount, 1);

  write(dir, 'claude-good-one/SKILL.md', '---\nname: claude-good-one\ndescription: Duplicate prefix without boundary.\n---\nBody\n');
  write(dir, 'source-command-foo/SKILL.md', '---\nname: source-command-foo\ndescription: Legacy prefix. Niet gebruiken bij Z.\n---\nBody\n');
  const badRes = checkSkillsDir(dir, { maxSkillFmBytes: 120 });
  assert.equal(badRes.ok, false);
  const joined = badRes.violations.join('\n');
  assert.match(joined, /frontmatter/i);
  assert.match(joined, /claude-good-one/);
  assert.match(joined, /source-command-foo/);
  assert.match(joined, /negative boundary/i);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('checkMcpConfig enforces max active servers and checks local executable paths in JSON and TOML', () => {
  const dir = tempDir('hg-mcp-');
  const goodJson = path.join(dir, 'good.mcp.json');
  write(dir, 'good.mcp.json', JSON.stringify({
    mcpServers: {
      sh: { command: '/bin/sh', args: ['-c', 'true'] },
      remote: { url: 'https://example.invalid/mcp' },
      off: { command: '/nonexistent/disabled-bin', disabled: true },
    },
  }));
  const okJson = checkMcpConfig(goodJson, { maxMcps: 10 });
  assert.equal(okJson.ok, true, JSON.stringify(okJson.violations));
  assert.equal(okJson.activeCount, 2);

  const manyServers = {};
  for (let i = 1; i <= 11; i++) manyServers[`s${i}`] = { command: 'npx', args: ['-y', `pkg-${i}`] };
  manyServers.broken = { command: '/nonexistent/harness-guard-missing-bin' };
  const badJson = path.join(dir, 'bad.mcp.json');
  write(dir, 'bad.mcp.json', JSON.stringify({ mcpServers: manyServers }));
  const failJson = checkMcpConfig(badJson, { maxMcps: 10 });
  assert.equal(failJson.ok, false);
  assert.match(failJson.violations.join('\n'), /12.*10/);
  assert.match(failJson.violations.join('\n'), /missing local executable/i);

  const badToml = path.join(dir, 'config.toml');
  write(dir, 'config.toml', [
    '[mcp_servers.alpha]',
    'command = "/bin/sh"',
    '[mcp_servers.ghost]',
    'command = "/nonexistent/toml-missing-mcp"',
    '[mcp_servers.paused]',
    'command = "/nonexistent/ignored-when-disabled"',
    'enabled = false',
  ].join('\n'));
  const failToml = checkMcpConfig(badToml, { maxMcps: 10 });
  assert.equal(failToml.ok, false);
  assert.equal(failToml.activeCount, 2);
  assert.equal(failToml.violations.length, 1);
  assert.match(failToml.violations[0], /ghost.*toml-missing-mcp/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('harness-guard CLI exits 0 on clean workspace and 1 on violations', () => {
  const dir = tempDir('hg-cli-');
  write(dir, 'CLAUDE.md', '# Clean\n');
  write(dir, 'skills/alpha/SKILL.md', '---\nname: alpha\ndescription: Does A. Do not use for B.\n---\n');
  write(dir, '.mcp.json', JSON.stringify({ mcpServers: { ok: { command: '/bin/sh' } } }));

  const pass = runScript(process.execPath, [CLI, '--root', dir, '--skills', path.join(dir, 'skills'), '--mcp', path.join(dir, '.mcp.json')], dir);
  assert.equal(pass.status, 0, pass.stderr);

  const report = runHarnessGuard({ rootDir: dir, skillsDir: path.join(dir, 'skills'), mcpPaths: [path.join(dir, '.mcp.json')] });
  assert.equal(report.ok, true);

  write(dir, 'CLAUDE.md', 'x'.repeat(7000));
  const fail = runScript(process.execPath, [CLI, '--root', dir, '--skills', path.join(dir, 'skills')], dir);
  assert.equal(fail.status, 1);
  assert.match(fail.stderr + fail.stdout, /CLAUDE\.md/);
  fs.rmSync(dir, { recursive: true, force: true });
});
