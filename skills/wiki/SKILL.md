---
name: wiki
description: >-
  Local Obsidian-compatible LLM-wiki at ~/wiki/ for persistent compounding knowledge storage.
  Use when adding a document/note/transcript to long-term memory (ingest), asking a question
  the wiki may already answer (query), or auditing wiki health (lint).
  Niet gebruiken bij: tijdelijke scratch-notities die niet blijvend hoeven te zijn.
allowed-tools:
  - Read
  - Write
  - Edit
  - Glob
  - Grep
  - Bash
---

# Wiki: Local Obsidian-Compatible LLM Knowledge Base

Three layers: immutable raw sources (`sources/`), structured Obsidian Markdown pages (`summaries/`, `entities/`, `concepts/`), and this skill. Authoritative vault conventions live in `~/wiki/SCHEMA.md` (starter template in `modules/memory/obsidian/SCHEMA.md`). Works seamlessly with `modules/memory/` (`infinite-agent-memory`) and Obsidian Graph View.

## Always start here

Read `~/wiki/SCHEMA.md` and `~/wiki/index.md` before writing or answering.

## Operations

| Intent | Operation |
|---|---|
| "add to wiki", "save this", "remember this document/transcript" | **Ingest** |
| "what do we know about X", "search wiki for Y" | **Query** |
| "lint wiki", "check wiki health", "find orphans or contradictions" | **Lint** |

### 1. Ingest
1. Save raw input verbatim to `sources/<kebab-slug>.md` with frontmatter (`name`, `ingested`, `origin`). Never edit files under `sources/` after ingest.
2. Write `summaries/<slug>.md`: 5 to 15 concrete bullets, each ending with `(source: <slug>)`.
3. Update or create `entities/<name>.md` and `concepts/<name>.md` pages using YAML frontmatter (`updated`, `sources`, `tags`) and `## Key facts` bullets with `(source: <slug>)`.
4. Cross-link related pages with Obsidian `[[wikilinks]]`.
5. Add one line per new page to `index.md` under its section and report created/updated pages.

### 2. Query
1. For code questions inside a repo with `PROJECT_INDEX.json`, check `by_export` and `files[path]` first before grepping.
2. Read `index.md`, grep titles/frontmatter, open matched pages, and follow `[[wikilinks]]` one hop.
3. Synthesize with citations `(see [[slug]])`.
4. Compound: file back genuinely new cross-page insights to `concepts/<topic>.md` with `(source: ...)` and tell the user what you filed.

### 3. Lint
Check `~/wiki/` for: contradictions across entity pages, orphan pages missing from `index.md` or unlinked, dead `[[wikilinks]]`, stale pages (`updated:` > 6 months), source-less facts missing `(source: ...)`, and frontmatter schema drift. Report as a checklist without auto-deleting.
