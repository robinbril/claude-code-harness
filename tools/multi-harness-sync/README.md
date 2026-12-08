# Multi-Harness Single-Source Sync

Generate and drift-check root instruction files for **Claude Code** (`~/.claude/CLAUDE.md`), **Codex** (`~/.codex/AGENTS.md`), and **Antigravity** (`~/.gemini/GEMINI.md`) from one shared `core.md` plus thin per-harness adapters (`adapter-claude.md`, `adapter-codex.md`, `adapter-antigravity.md`).

Enforces a hard `<= 6144 B` root context budget per generated file so prompt-cache hit rates stay high and cross-harness contradictions cannot creep back in.

## Usage

```bash
# Write all 3 harness root files from one policy folder
node tools/multi-harness-sync/sync-harnesses.mjs --write --policy ./my-policy

# Fail-closed drift and byte-budget check (exit 1 on drift or > 6 KB)
node tools/multi-harness-sync/sync-harnesses.mjs --check --policy ./my-policy
```
