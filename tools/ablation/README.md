# Blinded Harness Ablation Kit

Evaluate whether harness rules, `CLAUDE.md` edits, or skill compression actually improve output quality or only burn prompt tokens.

## 3-Condition Protocol

Run the same fixed task suite across three isolated conditions:

| Condition | Setup | Purpose |
|---|---|---|
| `A` | Baseline harness (`CLAUDE.md` + active skills) | Current reference |
| `B` | Compressed or candidate harness | Proposed change |
| `C` | Zero-prose control (minimal/empty system instructions) | Detects dead prose that adds cost without lift |

Run every task in a fresh headless invocation so session history never leaks between runs:

```bash
claude -p "<task prompt>" \
  --output-format stream-json \
  --system-prompt-snapshot on \
  --no-session-persistence
```

Extract per-run telemetry (`wall_ms`, `cache_creation_tokens`, `input_tokens`, `cache_read_tokens`, `output_tokens`) into `results.json`.

## Cross-Model Blind Judging

1. Strip all condition labels and assign opaque IDs (`b-01`, `b-02`, ...), recording the mapping in `blind_key.json`:
   ```json
   { "b-01": { "task_id": "t1", "condition": "A" } }
   ```
2. Score the anonymized outputs with a separate model family (cross-model judge) against a fixed pass/fail rubric, saving `blind_judge_scores.json`:
   ```json
   [{ "blind_id": "b-01", "pass": true, "score": 4 }]
   ```
3. Unblind deterministically with `scorecard.mjs`.

## Pre-Registered Prune Rule

Commit the decision rule before looking at unblinded scores:

- **`PRUNE_TO_C`:** Zero-prose control `C` matches or beats both `A` and `B` on pass rate. Remove the dead prose.
- **`ADOPT_B`:** Candidate `B` matches or beats baseline `A` on pass rate while reducing median total context tokens, cache-creation tokens, or wall time.
- **`KEEP_A`:** Candidate `B` regresses pass rate or delivers no cost/latency improvement.

## Generate the Scorecard

```bash
node tools/ablation/scorecard.mjs \
  --results results.json \
  --blind-key blind_key.json \
  --judge-scores blind_judge_scores.json \
  --out scorecard.md
```

Emits a deterministic Markdown scorecard with `teller/noemer` pass counts, medians per condition, and the prune verdict.
