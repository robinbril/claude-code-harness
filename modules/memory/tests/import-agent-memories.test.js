'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const { makeTmpDir, rmDir, writeFile, run } = require('./helpers.js');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'import-agent-memories.js');
const dirs = [];
after(() => dirs.forEach(rmDir));

function fixture() {
  const root = makeTmpDir('import'); dirs.push(root);
  const home = path.join(root, 'home'), mem = path.join(root, 'mem');
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(home, rel)), { recursive: true }); writeFile(path.join(home, rel), text); };
  const memory = '---\nname: port-rule\ndescription: "The port is 8090"\nmetadata:\n  type: project\n  modified: 2026-11-02T10:00:00Z\n---\nUse 8090, see [[other-note]].\ntoken: abcdef1234567\n';
  put('.claude/projects/a/memory/port_rule.md', memory);
  put('.claude/projects/b/memory/port_rule.md', memory);
  put('.claude/projects/a/memory/other_note.md', 'Second note.');
  put('.claude/projects/a/memory/MEMORY.md', '- index');
  put('.codex/memories/MEMORY.md', '# Task Group: Alpha release\nscope: x\n\n## Task 1: ship\n\n### rollout_summary_files\n\n- long/path.md\n\n### keywords\n\n- alpha\n');
  put('.codex/memories/rollout_summaries/r1.md', 'raw evidence');
  put('.hermes/memories/MEMORY.md', 'first\n§\nsecond');
  const go = (...args) => {
    const r = run('node', [SCRIPT, ...args], { env: { HOME: home, USERPROFILE: home, AGENT_MEMORY_DIR: mem } });
    assert.equal(r.code, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  return { root, home, mem, put, go, read: n => fs.readFileSync(path.join(mem, 'concepts', n + '.md'), 'utf8') };
}

describe('import-agent-memories', () => {
  it('writes one page per distinct memory, masks credentials and maps links', () => {
    const f = fixture();
    const c = f.go();
    assert.deepEqual([c.memories, c.created, c.duplicate, c.sources], [5, 4, 1, 1]);
    const p = f.read('mem-claude-port-rule');
    assert.match(p, /updated: 2026-11-02/);
    assert.match(p, /# The port is 8090/);
    assert.match(p, /\[\[mem-claude-other-note\]\]/);
    assert.match(p, /token: \[masked\]/);
    const codex = f.read('mem-codex-alpha-release');
    assert.doesNotMatch(codex, /long\/path/);
    assert.match(codex, /- alpha/);
    assert.match(f.read('mem-hermes-default-memory'), /- first\n- second/);
  });

  it('masks credentials of any shape and leaves prose alone', () => {
    const f = fixture();
    f.put('.claude/projects/a/memory/creds.md', ['db postgres://app:hunter@db.local/x', 'password: "correct horse battery"',
      'API_KEY=abcdefghij', 'wachtwoord: Zomer!lang', 'pincode: 4821', 'redis://u:pa$s/w@rd@host', `secret: "it's a $long one"`, 'token=abc$defg{hij}', 'password: "open1ended value', "api_key='multi9line", 'password: "pw7x"', 'secret: "ab\\"cd2efgh"', 'secret: "abcdefgh\\"tail3"', 'url https://u:${PASS}@host', 'token: verplicht bij elke aanroep', 'use $TOKEN or <token>'].join('\n'));
    f.go();
    const p = f.read('mem-claude-creds');
    for (const leak of ['hunter', 'correct horse', 'abcdefghij', 'Zomer!', '4821', 'w@rd', 'long one', 'hij}', 'open1ended', 'multi9line', 'pw7x', 'cd2efgh', 'tail3']) assert.ok(!p.includes(leak), leak);
    assert.match(p, /token: verplicht bij elke aanroep/);
    assert.match(p, /u:\$\{PASS\}@host/);
    assert.match(p, /use \$TOKEN or <token>/);
  });

  it('is idempotent, follows a changed memory and keeps a page edited in the wiki', () => {
    const f = fixture();
    f.go();
    assert.equal(f.go().unchanged, 4);
    f.put('.claude/projects/a/memory/other_note.md', 'Second note, changed.');
    assert.equal(f.go().updated, 1);
    assert.match(f.read('mem-claude-other-note'), /changed/);
    fs.appendFileSync(path.join(f.mem, 'concepts', 'mem-claude-other-note.md'), 'hand edit\n');
    f.put('.claude/projects/a/memory/other_note.md', 'Third version.');
    assert.equal(f.go()['edited in wiki'], 1);
    assert.match(f.read('mem-claude-other-note'), /hand edit/);
  });

  it('keeps the page when the memory is gone, and labels another machine', () => {
    const f = fixture();
    f.go();
    fs.rmSync(path.join(f.home, '.claude', 'projects', 'a', 'memory', 'other_note.md'));
    const other = path.join(f.root, 'gpu');
    fs.mkdirSync(path.join(other, '.claude/projects/x/memory'), { recursive: true });
    writeFile(path.join(other, '.claude/projects/x/memory/ram.md'), '128 GB');
    assert.equal(f.go('--home', `gpu=${other}`).created, 1);
    assert.match(f.read('mem-gpu-claude-ram'), /128 GB/);
    assert.match(f.read('mem-claude-other-note'), /Second note/);
    assert.match(fs.readFileSync(path.join(f.mem, 'agent-memories.md'), 'utf8'), /## gpu claude \(1\)/);
  });
});
