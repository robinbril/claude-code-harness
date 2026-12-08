# Wiki Vault Schema (`~/wiki/SCHEMA.md`)

Obsidian-compatible personal or team LLM-wiki vault. Designed to pair with `modules/memory/` (`infinite-agent-memory`) and `skills/wiki/SKILL.md`.

## Folder layout

```text
~/wiki/
├── SCHEMA.md          # This contract
├── index.md           # Single-line catalog of every page (read by hooks & agents)
├── sources/           # Immutable raw inputs (transcripts, notes, docs)
├── summaries/         # 5-15 bullet digests per source
├── entities/          # People, projects, systems, tools, organizations
└── concepts/          # Reusable ideas, patterns, architecture decisions
```

## Frontmatter contract (Obsidian Properties & Dataview compatible)

```yaml
---
name: kebab-case-slug
type: entity | concept | summary | source
updated: YYYY-MM-DD
sources:
  - source-slug
tags:
  - topic
---
```

## Rules

1. **Sources are immutable:** never edit files in `sources/` after ingest; add a new source to supersede.
2. **Every fact has provenance:** every bullet under `## Key facts` ends with `(source: <slug>)`.
3. **Obsidian Graph View links:** use `[[slug]]` links between related entities and concepts.
4. **Keep `index.md` lean:** one concise line per page so session recall stays fast and within context budget.
5. **No secrets or raw PII in shared vaults:** keep private vaults outside git or strictly local.
