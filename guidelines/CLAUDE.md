# CLAUDE.md: Code Guidelines

Behavioral guidelines to reduce common LLM coding mistakes. Derived from
[Andrej Karpathy's observations](https://x.com/karpathy/status/2015883857489522876)
on LLM coding pitfalls.

**Tradeoff:** these bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them, don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- Reserve interview/grill phases (`batch-grill-me`) for ambiguous multi-step interactive tasks with real design choices. Execute clear bugfixes, bounded tasks and headless runs directly.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features, abstractions, or configurability beyond what was asked.
- No error handling for impossible scenarios.
- If 200 lines can be 50, rewrite it.

Ask: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

- Don't "improve" adjacent code, comments, formatting, or working code. Match existing style.
- Remove imports/variables/functions YOUR changes orphaned. Mention pre-existing dead code, don't delete it.
- Every changed line must trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks (3+ steps), auto-activate Goal-mode (or native goal workflows on Codex) with a verifiable finish line and parallel execution where safe:

```
1. [Step] -> verify: [check]
2. [Step] -> verify: [check]
3. [Step] -> verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

## 5. Verify Before "Done"

- "Done" exists only after a tool call that proves it: a test, build, curl, render or query.
  End with `VERIFIED: <what ran> -> <real output>` or `UNVERIFIED: <why not>`. Enforced by
  `verified-claim-guard`.
- Something a human must see: a real render (skill `render-proof`) or an e2e run (skill `e2e`).
- **Pre-push CI parity:** during editing, run only fast targeted checks. Right before `git push` or `gh pr create`, run the full local CI parity check once; never push red.
- Keep going until everything is green. Work is done only when every test, typecheck, lint and check the work touches is green, including red you did not cause. Red means find the cause and fix it, not report and stop. A slow machine is not an end point: run smaller (per file), serially or in CI. Stop only at a hard stop (production, sending, paying, a credential, irreversible delete) or an external block; then name the exact last proven step.

## 6. Look It Up, Don't Assume

- Identifiers, existing concepts, where it really runs, every call site: read the source before typing.
- Follow the contract of two sibling implementations.

## 7. Structure & Context Budget

- **Context budget:** keep root instruction files (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`) <= 6 KB and nested ones <= 4 KB. Keep one single source of rules across harnesses; move reference tables to on-demand `docs/`.
- Files 200 to 400 lines; 800 is the hard limit. Split growing files by responsibility before building on. Functions under 50 lines, nesting at most 4.
- The root explains the project: entrypoints, manifests, README and required tool config.
- Group by responsibility (new project: by feature; existing repo: follow current layout). Dependencies flow one way: UI to domain to data, domain free of framework/DB/HTTP.
- New repo or reorganisation: skill `projectstructuur`.

## 8. Models

| Tier | Model | Effort | Use |
|---|---|---|---|
| Orchestrator | Opus 5.5 (`claude-opus-5-5`) | high | Main session, planning, architecture, review, final verification |
| Worker | Sonnet 5.5 (`claude-sonnet-5-5`) | medium | Bounded implementation, refactors, writing tests |
| Cheap | Haiku 5.5 (`claude-haiku-5-5`) | low | Search, running builds and tests, log triage |

- Haiku never judges correctness or security, picks architecture, edits production code or accepts work.
- A subagent result is a claim. The orchestrator runs the acceptance check itself.

## 9. Before Irreversible Steps

- Delete, push, send or production deploy: first write
  `BLAST RADIUS: what dies, collateral scope, reversible?` and wait for a yes.
- Never commit or push on your own (skill `commit-discipline`).
- The same correction given twice becomes a rule or a skill, not a third correction.

## 10. Compacting

Keep: the goal, the plan with done and open, touched files, test commands with their last result,
open decisions. Drop: tool output, dead ends, repeated file contents.

---

This file sets behavior; the skills set process (plan → debug → verify) and
craft (UI, documents). On conflict, this CLAUDE.md wins,
user instructions always take precedence over skills.
