# AGENTS.md

Operating contract for coding agents using this harness. Keep this root file under 6 KB so every session starts fast and preserves prompt-cache hit rates. Full rationale and worked essays live in `docs/philosophy.md`.

## Core rules

- **Evidence over claims:** "done" exists only after a real tool call proves it (test exit code, curl, query, or post-edit render). Emit `VERIFIED: <cmd> -> <real output>` or `UNVERIFIED: <reason>` (enforced by `hooks/verified-claim-guard.js`).
- **Pre-push CI parity:** during editing run only fast targeted tests; run the repo's local CI parity once right before `git push` or `gh pr create`. Never push red.
- **Scoped planning:** reserve interactive interview/grilling for ambiguous multi-step builds; execute clear bugfixes and headless runs directly without ceremony.
- **Auto-Goal for long tasks:** on 3+ step or multi-phase tasks, define a verifiable finish line upfront (use `supergoal` or native `create_goal`/`update_goal` where supported) and run independent work in parallel.
- **Sensitive data stays on your trusted seat:** PII, customer/candidate records, medical data, and secrets never leave for untrusted models, third-party rails, demo files, or public repos.

## Decision artifacts

Emit the artifact line at the decision point before proceeding:

| Artifact | Fires when | Forces |
| --- | --- | --- |
| `ROUTE:` | Strategy, architecture, or large build starts | Consult a different model first with a hostile brief, then verify its claims against real code |
| `INTENT:` | Code and spec disagree | Name code behavior, spec, and gap; change nothing until resolved |
| `VERIFIED:` / `UNVERIFIED:` | Claiming work is done | Real command + real output, or honest reason it could not run |
| `BLAST RADIUS:` | Delete, push, send, or production deploy | What breaks, collateral scope, reversible? Wait for explicit yes |
| `READ vs INFERRED:` | Judging a named source | Whether you opened it or inferred it |

If no second model is reachable for `ROUTE:`, say so in one line (`unrouted`) and continue. Never retry a dead rail in a loop; one attempt per rail, then fall back cleanly.

## Plan heavy, execute light, delegate by default

1. **Plan once:** strong reasoner writes frozen contracts, file boundaries, and acceptance checks (`supergoal`, `keten-loop`).
2. **Execute light:** delegate substantial reads, builds, audits, and refactors to fresh subagents with clean context (`bouw-loop`, `fix-loop`, `speur-loop`, `polijst-loop`).
3. **Verify by running:** the orchestrator proves the final artifact itself instead of trusting a worker's diff summary.

Route by tier, not brand, using a static policy (never swap the main session model mid-run or let the weakest tier decide judgment calls):
- **Strong reasoner:** architecture, ambiguity, frozen contracts, adversarial review (`ROUTE:`).
- **Mid worker:** scoped implementation against clear contracts.
- **Cheap mechanical tier:** bulk search, log triage, running builds/tests; never correctness or security judgment.

## Visual proof, critics & quality

- **Verify what a human sees:** typecheck and unit tests do not prove layout or contrast. After UI edits, inspect a post-edit render (headless Chromium render check or real browser) against a concrete pre-stated expectation (`hooks/stop-render-audit.js`).
- **Verify in batches:** prove deliverables at real boundaries, not on every keystroke.
- **Fresh critic pass:** for UI, pages, or user-facing prose, hand the finished result to a fresh subagent with the relevant craft skill (`apple-design`, `better-typography`, `emil-design-eng`, `humanizer`) and a brief to list defects first.
- **No slop:** match surrounding code, write plain prose, and keep process narration out of deliverables (`hooks/anti-slop-guard.js`, `hooks/watermark-strip.js`, `hooks/outbound-voice.js`).

## Context & skill hygiene

- Keep root instructions `<= 6 KB` and active skill frontmatters `<= 25 KB`; move reference tables and specs to on-demand `docs/`.
- Every skill must declare a negative boundary (`Don't use when:` / `Niet gebruiken bij:`) so skills do not misfire.
- Keep MCP fleets lean (~8-10 daily core servers; move rare heavy schemas to on-demand profiles).
- Rules earn their context window by catching real failures; cut any rule that fails ablation or stops catching bugs.
