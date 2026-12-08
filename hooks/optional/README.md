# Optional quality hooks (`hooks/optional/`)

All hooks in this folder fail open (an internal error never blocks your turn) and are opt-in via `install.sh --with-optional-hooks` or manual wiring in `~/.claude/settings.json`:

| Hook | Event | Purpose |
|---|---|---|
| `anti-slop-guard.js` | `PostToolUse` (`Write\|Edit`) | Rejects common AI-slop filler patterns in code and comments |
| `watermark-strip.js` | `PostToolUse` (`Write\|Edit`) | Strips invisible zero-width/tag characters and exotic spaces from written files |
| `stop-render-audit.js` | `Stop` | Blocks finishing a CSS/markup edit when no post-edit render was viewed |
| `outbound-voice.js` | `UserPromptSubmit` | Applies a custom voice profile when drafting human-facing messages |
