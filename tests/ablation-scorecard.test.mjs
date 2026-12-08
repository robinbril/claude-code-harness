import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir, write, runScript, ROOT } from './helpers.mjs';
import {
  median,
  buildScorecard,
  formatMarkdownScorecard,
} from '../tools/ablation/scorecard.mjs';

const CLI = path.join(ROOT, 'tools/ablation/scorecard.mjs');

function makeFixture({ bPasses = [true, true, true], cPasses = [false, true, false] } = {}) {
  const results = [
    { task_id: 't1', condition: 'A', wall_ms: 12000, cache_creation_tokens: 8000, input_tokens: 1000, cache_read_tokens: 2000 },
    { task_id: 't2', condition: 'A', wall_ms: 15000, cache_creation_tokens: 8500, input_tokens: 1200, cache_read_tokens: 2100 },
    { task_id: 't3', condition: 'A', wall_ms: 18000, cache_creation_tokens: 9000, input_tokens: 1400, cache_read_tokens: 2200 },
    { task_id: 't1', condition: 'B', wall_ms: 9000, cache_creation_tokens: 4000, input_tokens: 900, cache_read_tokens: 1500 },
    { task_id: 't2', condition: 'B', wall_ms: 10000, cache_creation_tokens: 4200, input_tokens: 950, cache_read_tokens: 1600 },
    { task_id: 't3', condition: 'B', wall_ms: 11000, cache_creation_tokens: 4500, input_tokens: 1000, cache_read_tokens: 1700 },
    { task_id: 't1', condition: 'C', wall_ms: 7000, cache_creation_tokens: 1000, input_tokens: 800, cache_read_tokens: 500 },
    { task_id: 't2', condition: 'C', wall_ms: 7500, cache_creation_tokens: 1100, input_tokens: 850, cache_read_tokens: 600 },
    { task_id: 't3', condition: 'C', wall_ms: 8000, cache_creation_tokens: 1200, input_tokens: 900, cache_read_tokens: 700 },
  ];
  const blindKey = {
    'b-01': { task_id: 't1', condition: 'A' },
    'b-02': { task_id: 't2', condition: 'A' },
    'b-03': { task_id: 't3', condition: 'A' },
    'b-04': { task_id: 't1', condition: 'B' },
    'b-05': { task_id: 't2', condition: 'B' },
    'b-06': { task_id: 't3', condition: 'B' },
    'b-07': { task_id: 't1', condition: 'C' },
    'b-08': { task_id: 't2', condition: 'C' },
    'b-09': { task_id: 't3', condition: 'C' },
  };
  const judgeScores = [
    { blind_id: 'b-01', pass: true, score: 4 },
    { blind_id: 'b-02', pass: true, score: 4 },
    { blind_id: 'b-03', pass: false, score: 2 },
    { blind_id: 'b-04', pass: bPasses[0], score: bPasses[0] ? 5 : 2 },
    { blind_id: 'b-05', pass: bPasses[1], score: bPasses[1] ? 4 : 2 },
    { blind_id: 'b-06', pass: bPasses[2], score: bPasses[2] ? 4 : 2 },
    { blind_id: 'b-07', pass: cPasses[0], score: cPasses[0] ? 4 : 1 },
    { blind_id: 'b-08', pass: cPasses[1], score: cPasses[1] ? 4 : 1 },
    { blind_id: 'b-09', pass: cPasses[2], score: cPasses[2] ? 4 : 1 },
  ];
  return { results, blindKey, judgeScores };
}

test('median handles odd, even and empty arrays', () => {
  assert.equal(median([10, 2, 6]), 6);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
});

test('buildScorecard emits ADOPT_B with exact teller/noemer and medians', () => {
  const summary = buildScorecard(makeFixture());
  assert.equal(summary.conditions.A.ratio, '2/3');
  assert.equal(summary.conditions.B.ratio, '3/3');
  assert.equal(summary.conditions.C.ratio, '1/3');
  assert.equal(summary.conditions.A.medianWallMs, 15000);
  assert.equal(summary.conditions.B.medianCacheCreationTokens, 4200);
  assert.equal(summary.conditions.B.medianTotalContextTokens, 6750);
  assert.equal(summary.verdict.decision, 'ADOPT_B');

  const md = formatMarkdownScorecard(summary);
  assert.match(md, /\| A \| 2\/3/);
  assert.match(md, /\| B \| 3\/3/);
  assert.match(md, /ADOPT_B/);
});

test('buildScorecard emits KEEP_A when B regresses pass rate', () => {
  const summary = buildScorecard(makeFixture({ bPasses: [true, false, false] }));
  assert.equal(summary.conditions.B.ratio, '1/3');
  assert.equal(summary.verdict.decision, 'KEEP_A');
});

test('buildScorecard emits PRUNE_TO_C when zero-prose control matches or beats A and B', () => {
  const summary = buildScorecard(makeFixture({ bPasses: [true, true, false], cPasses: [true, true, true] }));
  assert.equal(summary.conditions.C.ratio, '3/3');
  assert.equal(summary.verdict.decision, 'PRUNE_TO_C');
});

test('buildScorecard rejects unknown blind_id in judge scores', () => {
  const fix = makeFixture();
  fix.judgeScores.push({ blind_id: 'unknown-99', pass: true, score: 5 });
  assert.throws(() => buildScorecard(fix), /unknown-99/);
});

test('scorecard CLI writes deterministic Markdown output from JSON files', () => {
  const dir = tempDir('ablation-cli-');
  const fix = makeFixture();
  write(dir, 'results.json', JSON.stringify(fix.results));
  write(dir, 'blind_key.json', JSON.stringify(fix.blindKey));
  write(dir, 'blind_judge_scores.json', JSON.stringify(fix.judgeScores));
  const outPath = path.join(dir, 'scorecard.md');

  const res = runScript(process.execPath, [
    CLI,
    '--results', path.join(dir, 'results.json'),
    '--blind-key', path.join(dir, 'blind_key.json'),
    '--judge-scores', path.join(dir, 'blind_judge_scores.json'),
    '--out', outPath,
  ], dir);
  assert.equal(res.status, 0, res.stderr);
  const md = fs.readFileSync(outPath, 'utf8');
  assert.match(md, /Ablation Scorecard/);
  assert.match(md, /3\/3/);
  assert.match(md, /ADOPT_B/);
  fs.rmSync(dir, { recursive: true, force: true });
});
