# harness-guard

Zero-dependency Node 22 CLI and library that enforces context-budget and hygiene limits across coding-agent harnesses (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, skill directories, and MCP server configs).

## What it checks

1. **Instruction budgets:** root `CLAUDE.md` / `AGENTS.md` / `GEMINI.md` <= `6144` B (`--max-root`), nested instruction files <= `4096` B (`--max-nested`).
2. **Skill directory hygiene:** total YAML frontmatter <= `25000` B (`--max-skill-fm`), zero legacy/duplicate `claude-*` or `source-command-*` prefixes, and 100% negative-boundary coverage (`Niet gebruiken bij` / `Do not use` / `Don't use` / `Not for`).
3. **MCP config hygiene:** active server count <= `10` (`--max-mcps`) in JSON (`.mcp.json`, `settings.json`) or TOML (`config.toml`), and zero missing local executable paths (`command` starting with `/` or `~/`).

## Usage

```bash
node tools/harness-guard/check-harness.mjs \
  --root . \
  --skills ./skills \
  --mcp ./.mcp.json \
  --max-skill-fm 25000 \
  --max-mcps 10
```

Add `--json` for machine-readable CI output. Exits `0` on pass, `1` on any violation.
