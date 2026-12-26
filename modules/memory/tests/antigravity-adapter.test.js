'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const { makeTmpDir, rmDir, makeMemoryDir, writeFile, run } = require('./helpers.js');

const SCRIPT = path.join(__dirname, '..', 'integrations', 'antigravity-adapter.js');
const root = makeTmpDir('agy');
after(() => rmDir(root));

describe('antigravity-adapter', () => {
  const mem = path.join(root, 'mem');
  for (const d of ['entities', 'concepts', 'summaries']) fs.mkdirSync(path.join(mem, d), { recursive: true });
  writeFile(path.join(mem, 'concepts', 'zebra-tunnel.md'), '---\nname: zebra-tunnel\ntype: concept\n---\n# Zebra tunnel\n\n## Key facts\n- The zebra tunnel listens on port 4711.\n');
  for (let i = 0; i < 8; i++) writeFile(path.join(mem, 'concepts', `other-${i}.md`), `---\nname: other-${i}\ntype: concept\n---\n# Other ${i}\n\n## Key facts\n- Unrelated text about cooking ${i}.\n`);
  const go = (mode, input) => JSON.parse(run('node', [SCRIPT, mode], { env: { AGENT_MEMORY_DIR: mem }, stdin: JSON.stringify(input) }).stdout);

  it('injects the matching page once per user message', () => {
    const input = { conversationId: 'c1', lastUserInput: 'on which port does the zebra tunnel listen' };
    assert.match(go('recall', input).injectSteps[0].systemMessage.systemMessage, /port 4711/);
    assert.deepEqual(go('recall', input), {});
  });

  it('queues a substantial conversation once', () => {
    const transcriptPath = path.join(root, 't.jsonl');
    fs.writeFileSync(transcriptPath, 'x'.repeat(50 * 1024));
    go('capture', { conversationId: 'c1', transcriptPath });
    go('capture', { conversationId: 'c1', transcriptPath });
    assert.equal(fs.readFileSync(path.join(mem, '_capture-queue.jsonl'), 'utf8').trim().split('\n').length, 1);
  });
});
