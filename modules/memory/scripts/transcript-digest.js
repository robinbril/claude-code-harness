#!/usr/bin/env node
/**
 * transcript-digest.js  <transcript.jsonl>
 *
 * Collapses a Claude Code session transcript (often tens of MB, mostly tool
 * output) into a compact markdown digest that fits a model context: user turns
 * and assistant prose verbatim, tool calls as one-line markers, tool OUTPUT
 * dropped entirely. Emits the digest to stdout.
 *
 * Used by the distill runner to prepare transcripts for distillation into memory.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

const MAX_TURN_CHARS = 4000;     // cap a single user/assistant block
const MAX_DIGEST_CHARS = 90000;  // hard cap per session digest (~22k tokens)

function messageOf(entry) {
  if ((entry.type === 'user' || entry.type === 'assistant') && entry.message) {
    return { role: entry.type, content: entry.message.content };
  }
  if (
    entry.type === 'response_item' &&
    entry.payload &&
    (entry.payload.role === 'user' || entry.payload.role === 'assistant')
  ) {
    return { role: entry.payload.role, content: entry.payload.content };
  }
  return null;
}

function textOf(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const parts = [];
  for (const p of content) {
    if (typeof p === 'string') { parts.push(p); continue; }
    if ((p.type === 'text' || p.type === 'input_text' || p.type === 'output_text') && p.text) {
      parts.push(p.text);
    } else if (p.type === 'tool_use') {
      const fp = p.input && (p.input.file_path || p.input.path || p.input.command);
      parts.push(`[tool: ${p.name}${fp ? ' ' + String(fp).slice(0, 120) : ''}]`);
    }
    // tool_result / images / thinking are dropped on purpose
  }
  return parts.join('\n');
}

function isNoise(txt) {
  if (!txt) return true;
  const t = txt.trim();
  if (!t) return true;
  if (t.startsWith('<')) return true;                 // system reminders, tool-result envelopes
  if (t.startsWith('Caveat:')) return true;
  if (/^\[Request interrupted/.test(t)) return true;
  return false;
}

// Codex compresses finished rollouts in place and moves archived ones.
function readTranscript(file) {
  const archived = path.join(os.homedir(), '.codex', 'archived_sessions', path.basename(file));
  for (const f of [file, file + '.zst', archived, archived + '.zst']) {
    if (!fs.existsSync(f)) continue;
    const raw = fs.readFileSync(f);
    return (f.endsWith('.zst') ? zlib.zstdDecompressSync(raw) : raw).toString('utf8');
  }
  return null;
}

// Antigravity logs one step per line. Returns a Claude-shaped turn, or null.
function antigravityTurn(o) {
  if (o.source === 'USER_EXPLICIT' && o.type === 'USER_INPUT') {
    const m = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/.exec(o.content || '');
    return { type: 'user', message: { content: (m ? m[1] : o.content || '').trim() } };
  }
  if (o.source === 'MODEL' && o.type === 'PLANNER_RESPONSE') {
    const calls = (o.tool_calls || []).map(c => `[tool: ${c.name}]`);
    return { type: 'assistant', message: { content: [o.content, ...calls].filter(Boolean).join('\n') } };
  }
  return null;
}

function main() {
  const file = process.argv[2];
  if (!file) { process.exit(0); }
  let raw = null;
  // unreadable is not missing: exit 1 keeps the session in the queue
  try { raw = readTranscript(file); } catch (_) { process.exitCode = 1; return; }
  if (raw === null) { process.stderr.write('MISSING'); return; }
  const lines = raw.split('\n');

  const out = [];
  let total = 0;
  let users = 0;
  let antigravity = false;
  for (const ln of lines) {
    if (!ln) continue;
    let o;
    try { o = JSON.parse(ln); } catch (_) { continue; }
    if (['USER_EXPLICIT', 'MODEL'].includes(o.source)) {
      antigravity = true;
      o = antigravityTurn(o) || {};
    }
    const msg = messageOf(o);
    if (!msg) continue;

    let txt = textOf(msg.content);
    if (msg.role === 'user' && isNoise(txt)) continue;
    txt = txt.trim();
    if (!txt) continue;
    if (txt.length > MAX_TURN_CHARS) txt = txt.slice(0, MAX_TURN_CHARS) + ' ...[truncated]';

    if (msg.role === 'user') users++;
    const block = `## ${msg.role === 'user' ? 'User' : 'Assistant'}\n${txt}\n`;
    out.push(block);
    total += block.length;
    if (total > MAX_DIGEST_CHARS) { out.push('\n...[digest truncated: session exceeds limit]'); break; }
  }

  // Antigravity without a user turn is a subagent run; its result is in the parent
  if (users || !antigravity) process.stdout.write(out.join('\n'));
}

main();
