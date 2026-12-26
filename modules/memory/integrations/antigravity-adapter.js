#!/usr/bin/env node
// Antigravity hooks -> the memory wiki.
//   recall   PreInvocation: runs prompt-recall.js once per new user message and
//            injects the matched wiki page as a system message.
//   capture  Stop: queues a substantial conversation for the wiki distill run.
// Antigravity sends camelCase JSON on stdin and expects JSON on stdout.
// Always exits 0 with valid JSON, so a failure never blocks the agent.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const mode = process.argv[2];
const home = os.homedir();
const memDir = process.env.AGENT_MEMORY_DIR || path.join(home, 'agent-memory');
const stateDir = path.join(memDir, '_recall-state');
const queuePath = path.join(memDir, '_capture-queue.jsonl');
const recallHook = path.join(__dirname, '..', 'hooks', 'prompt-recall.js');

const SUBSTANTIAL_BYTES = 40 * 1024;
const TOPIC_MAX = 200;

function finish(result) {
  // Exit only after the pipe is flushed; a direct exit cuts long output short.
  process.stdout.write(JSON.stringify(result || {}), () => process.exit(0));
}

function statePath(conversationId) {
  const safe = String(conversationId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '');
  // Own prefix: prompt-recall.js keeps its state in `<session_id>.json` here.
  return path.join(stateDir, `agyturn-${safe}.json`);
}

function readState(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return {}; }
}

function writeAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

function recall(input) {
  const prompt = String(input.lastUserInput || '').trim();
  if (!prompt) return {};

  const file = statePath(input.conversationId);
  const state = readState(file);
  const hash = crypto.createHash('sha1').update(prompt).digest('hex');
  if (state.lastInput === hash) return {}; // same turn, later model call

  fs.mkdirSync(stateDir, { recursive: true });
  const topic = state.topic || prompt.replace(/\s+/g, ' ').slice(0, TOPIC_MAX);
  writeAtomic(file, JSON.stringify({ lastInput: hash, topic }));

  const context = execFileSync(process.execPath, [recallHook], {
    input: JSON.stringify({
      prompt,
      session_id: `agy-${input.conversationId || 'unknown'}`,
      cwd: input.cwd || ''
    }),
    encoding: 'utf8',
    timeout: 3500
  }).trim();
  if (!context) return {};
  return { injectSteps: [{ systemMessage: { systemMessage: context } }] };
}

function capture(input) {
  const transcript = input.transcriptPath || '';
  let size = 0;
  try { size = fs.statSync(transcript).size; } catch (_) { return {}; }
  if (size < SUBSTANTIAL_BYTES) return {};

  const sessionId = `agy-${input.conversationId || ''}`;
  let existing = '';
  try { existing = fs.readFileSync(queuePath, 'utf8'); } catch (_) {}
  if (existing.includes(`"sessionId":"${sessionId}"`)) return {};

  // Append only: this adapter never rewrites or trims the queue.
  const entry = {
    ts: new Date().toISOString().slice(0, 16),
    sessionId,
    cwd: input.cwd || '',
    transcriptPath: transcript,
    sizeKB: Math.round(size / 1024),
    topic: readState(statePath(input.conversationId)).topic || '',
    filesModified: 0
  };
  const lead = existing && !existing.endsWith('\n') ? '\n' : '';
  fs.appendFileSync(queuePath, lead + JSON.stringify(entry) + '\n');
  return {};
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => { raw += chunk; });
process.stdin.on('end', () => {
  let result = {};
  try {
    const input = JSON.parse(raw || '{}');
    if (fs.existsSync(memDir)) {
      if (mode === 'recall') result = recall(input);
      if (mode === 'capture') result = capture(input);
    }
  } catch (_) {}
  finish(result);
});
