#!/usr/bin/env node
// Blinded 3-condition ablation scorecard generator (Node 22 built-ins only).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function median(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

function normalizeBlindKey(blindKey) {
  if (Array.isArray(blindKey)) {
    return Object.fromEntries(blindKey.map((item) => [item.blind_id, { task_id: item.task_id, condition: item.condition }]));
  }
  return blindKey || {};
}

function computeTotalContext(row) {
  if (typeof row.total_context_tokens === 'number') return row.total_context_tokens;
  const input = Number(row.input_tokens || 0);
  const create = Number(row.cache_creation_tokens || 0);
  const read = Number(row.cache_read_tokens || 0);
  return input + create + read;
}

function computeWallMs(row) {
  if (typeof row.wall_ms === 'number') return row.wall_ms;
  if (typeof row.wall_s === 'number') return row.wall_s * 1000;
  return null;
}

function summarizeCondition(condition, rows) {
  const total = rows.length;
  const passed = rows.filter((r) => r.pass === true).length;
  const passRate = total > 0 ? passed / total : 0;
  return {
    condition,
    passed,
    total,
    ratio: `${passed}/${total}`,
    passRatePct: Number((passRate * 100).toFixed(1)),
    passRate,
    medianWallMs: median(rows.map((r) => r.wallMs)),
    medianCacheCreationTokens: median(rows.map((r) => r.cacheCreationTokens)),
    medianTotalContextTokens: median(rows.map((r) => r.totalContextTokens)),
    medianJudgeScore: median(rows.map((r) => r.score)),
  };
}

function decideVerdict(conditions, minPassDelta = 0) {
  const A = conditions.A;
  const B = conditions.B;
  const C = conditions.C;
  if (!A || !B) {
    return { decision: 'INCONCLUSIVE', reason: 'Both condition A (baseline) and condition B (candidate) are required.' };
  }
  if (C && C.passRate >= A.passRate && C.passRate >= B.passRate) {
    return {
      decision: 'PRUNE_TO_C',
      reason: `Zero-prose control C (${C.ratio}) matched or beat both A (${A.ratio}) and B (${B.ratio}); prose adds no measurable lift.`,
    };
  }
  const passOk = B.passRate >= A.passRate - minPassDelta;
  const cheaperContext = (B.medianTotalContextTokens ?? Infinity) < (A.medianTotalContextTokens ?? Infinity);
  const cheaperCache = (B.medianCacheCreationTokens ?? Infinity) < (A.medianCacheCreationTokens ?? Infinity);
  const fasterWall = (B.medianWallMs ?? Infinity) < (A.medianWallMs ?? Infinity);
  if (passOk && (cheaperContext || cheaperCache || fasterWall || B.passRate > A.passRate)) {
    return {
      decision: 'ADOPT_B',
      reason: `Candidate B (${B.ratio}) matched or beat baseline A (${A.ratio}) while reducing cost or latency.`,
    };
  }
  return {
    decision: 'KEEP_A',
    reason: `Candidate B (${B.ratio}) did not meet the pre-registered adopt bar against baseline A (${A.ratio}).`,
  };
}

export function buildScorecard({ results, blindKey, judgeScores, minPassDelta = 0 }) {
  const keyMap = normalizeBlindKey(blindKey);
  const resultIndex = new Map();
  for (const row of results || []) {
    resultIndex.set(`${row.task_id}::${row.condition}`, row);
  }
  const byCondition = new Map();
  const joinedRows = [];

  for (const scoreRow of judgeScores || []) {
    const meta = keyMap[scoreRow.blind_id];
    if (!meta) throw new Error(`Unknown blind_id in judge scores: ${scoreRow.blind_id}`);
    const run = resultIndex.get(`${meta.task_id}::${meta.condition}`);
    if (!run) throw new Error(`Missing run result for ${meta.task_id} / ${meta.condition} (${scoreRow.blind_id})`);
    const entry = {
      blindId: scoreRow.blind_id,
      taskId: meta.task_id,
      condition: meta.condition,
      pass: Boolean(scoreRow.pass),
      score: typeof scoreRow.score === 'number' ? scoreRow.score : null,
      wallMs: computeWallMs(run),
      cacheCreationTokens: typeof run.cache_creation_tokens === 'number' ? run.cache_creation_tokens : null,
      totalContextTokens: computeTotalContext(run),
    };
    joinedRows.push(entry);
    if (!byCondition.has(entry.condition)) byCondition.set(entry.condition, []);
    byCondition.get(entry.condition).push(entry);
  }

  const orderedNames = [...byCondition.keys()].sort();
  const conditions = {};
  for (const name of orderedNames) {
    conditions[name] = summarizeCondition(name, byCondition.get(name));
  }
  return { conditions, rows: joinedRows, verdict: decideVerdict(conditions, minPassDelta) };
}

function fmtNum(n, suffix = '') {
  return n === null || n === undefined ? 'n/a' : `${Math.round(n)}${suffix}`;
}

function fmtSec(ms) {
  return ms === null || ms === undefined ? 'n/a' : `${(ms / 1000).toFixed(1)}s`;
}

export function formatMarkdownScorecard(summary) {
  const lines = [
    '# Ablation Scorecard',
    '',
    '| Condition | Pass (teller/noemer) | Pass % | Median wall | Median cache-create | Median total context | Median score |',
    '|---|---:|---:|---:|---:|---:|---:|',
  ];
  for (const name of Object.keys(summary.conditions).sort()) {
    const c = summary.conditions[name];
    const scoreStr = c.medianJudgeScore === null ? 'n/a' : String(c.medianJudgeScore);
    lines.push(`| ${c.condition} | ${c.ratio} | ${c.passRatePct.toFixed(1)}% | ${fmtSec(c.medianWallMs)} | ${fmtNum(c.medianCacheCreationTokens)} | ${fmtNum(c.medianTotalContextTokens)} | ${scoreStr} |`);
  }
  lines.push('', `**Prune verdict:** \`${summary.verdict.decision}\` - ${summary.verdict.reason}`, '');
  return lines.join('\n');
}

function parseCliArgs(argv) {
  const opts = { minPassDelta: 0, json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--results') opts.resultsPath = argv[++i];
    else if (arg === '--blind-key') opts.blindKeyPath = argv[++i];
    else if (arg === '--judge-scores') opts.judgeScoresPath = argv[++i];
    else if (arg === '--out') opts.outPath = argv[++i];
    else if (arg === '--min-pass-delta') opts.minPassDelta = Number(argv[++i]);
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
  }
  return opts;
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help || !opts.resultsPath || !opts.blindKeyPath || !opts.judgeScoresPath) {
    console.log('Usage: scorecard.mjs --results results.json --blind-key blind_key.json --judge-scores blind_judge_scores.json [--out scorecard.md] [--json]');
    process.exit(opts.help ? 0 : 1);
  }
  const summary = buildScorecard({
    results: JSON.parse(fs.readFileSync(opts.resultsPath, 'utf8')),
    blindKey: JSON.parse(fs.readFileSync(opts.blindKeyPath, 'utf8')),
    judgeScores: JSON.parse(fs.readFileSync(opts.judgeScoresPath, 'utf8')),
    minPassDelta: opts.minPassDelta,
  });
  const output = opts.json ? JSON.stringify(summary, null, 2) + '\n' : formatMarkdownScorecard(summary);
  if (opts.outPath) fs.writeFileSync(opts.outPath, output, 'utf8');
  else process.stdout.write(output);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
