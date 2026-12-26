#!/usr/bin/env bash
# distill.sh
# Periodic batch (macOS/Linux): folds completed agent sessions from the capture
# queue into the memory wiki via a headless agent run.
#
# Same pipeline as distill.ps1: read queue -> digest transcripts -> bundle ->
# headless run -> mark done -> log. Non-destructive on failure.
#
# Configuration via environment:
#   AGENT_MEMORY_DIR   memory location (default ~/agent-memory)
#   DISTILL_AGENT_CMD  headless agent command (default: claude -p with safe flags)
#   DISTILL_DAILY_MAX  sessions folded per 24 hours at most (default: 60, 0 = no limit)
#   AGENT_MEMORY_PII_ROUTE  1/true: run scripts/rag/pii_route.py first so only a
#                    pseudonymized batch reaches the cloud agent; high-PII sessions
#                    distill locally via ollama_distill.py. Off (default): the raw
#                    batch goes to the cloud agent unchanged.
#
# Schedule with cron, e.g.:  30 7 * * *  /path/to/repo/scripts/distill.sh
set -u
umask 077 # batches hold raw session text

BATCH_SIZE="${1:-15}"
MEM_DIR="${AGENT_MEMORY_DIR:-$HOME/agent-memory}"
QUEUE="$MEM_DIR/_capture-queue.jsonl"
BATCH_FILE="$MEM_DIR/_distill-batch.md"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# DISTILL_PROMPT overrides the prompt file (e.g. scripts/distill-prompt-trading.md)
PROMPT_F="${DISTILL_PROMPT:-$SCRIPT_DIR/distill-prompt.md}"
DIGESTER="$SCRIPT_DIR/transcript-digest.js"
LOG_DIR="$MEM_DIR/_logs"
LOG="$LOG_DIR/distill.log"

mkdir -p "$LOG_DIR"
log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*" >> "$LOG"; }

[ -f "$QUEUE" ] || { log "no queue, nothing to do"; exit 0; }

DISTILL_DAILY_MAX="${DISTILL_DAILY_MAX:-60}"
export AGENT_MEMORY_RECALL=0 # the headless run must not get wiki pages injected into its own prompt
if [ "$DISTILL_DAILY_MAX" -gt 0 ]; then
  used=$(node -e '
    const since = Date.now() - 864e5;
    const log = require("fs").readFileSync(process.argv[1], "utf8").split("\n");
    console.log(log.reduce((n, l) => {
      const m = /^(\S+) done: (\d+) session/.exec(l);
      return m && Date.parse(m[1]) > since ? n + Number(m[2]) : n;
    }, 0));' "$LOG" 2>/dev/null || echo 0)
  left=$((DISTILL_DAILY_MAX - used))
  if [ "$left" -le 0 ]; then log "daily maximum of $DISTILL_DAILY_MAX sessions reached, stop"; exit 0; fi
  [ "$left" -lt "$BATCH_SIZE" ] && BATCH_SIZE="$left"
fi

# lock: the batch file doubles as a mutex (2h staleness window)
if [ -f "$BATCH_FILE" ]; then
  if [ -n "$(find "$BATCH_FILE" -mmin -120 2>/dev/null)" ]; then
    log "run already in progress (lock), stop"; exit 0
  fi
  case "${AGENT_MEMORY_PII_ROUTE:-}" in
    1|true|TRUE|yes|on) log "stale batch removed"; rm -f "$BATCH_FILE" ;; # raw text must not stay where the agent can read it
    *) log "stale batch archived"; mkdir -p "$MEM_DIR/_distill-archive"; mv "$BATCH_FILE" "$MEM_DIR/_distill-archive/stale-$(date +%Y%m%d-%H%M%S)-$$.md" ;;
  esac
fi

# select pending entries and build the batch digest (node does the JSONL work)
node - "$QUEUE" "$DIGESTER" "$BATCH_FILE" "$BATCH_SIZE" <<'EOF'
const fs = require('fs');
const cp = require('child_process');
const [queue, digester, batchFile, batchSize] = process.argv.slice(2);
const lines = fs.readFileSync(queue, 'utf8').split('\n').filter(Boolean);
const entries = lines.map(l => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean);
const pending = entries.filter(e => !e.done);
const skipped = new Map(); // unusable entries leave the queue, or they block its head forever
// byte cap besides the session cap: a batch beyond ~250KB (~62k tokens) would
// overflow the headless run's context; the remainder stays pending.
const MAX_BATCH_BYTES = 120 * 1024;
const parts = [];
const processed = [];
let total = 0;
for (const e of pending) {
  if (processed.length >= Number(batchSize) || total >= MAX_BATCH_BYTES) break;
  const tp = e.transcriptPath || '';
  const r = cp.spawnSync('node', [digester, tp], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const digest = (r.stdout || '').trim();
  if (!digest) {
    if (r.status === 0) skipped.set(e.sessionId, r.stderr === 'MISSING' ? 'transcript missing' : 'no user content');
    continue;
  }
  parts.push(`# === SESSION slug=${e.sessionId} date=${e.ts} cwd=${e.cwd} topic=${e.topic || ''} ===\n${digest}\n`);
  total += digest.length;
  processed.push(e.sessionId);
}
if (skipped.size) {
  // re-read: a capture hook may have appended while the digests were made
  const out = fs.readFileSync(queue, 'utf8').split('\n').filter(Boolean).map(l => {
    let o;
    try { o = JSON.parse(l); } catch (_) { return l; }
    if (o.done || !skipped.has(o.sessionId)) return l;
    return JSON.stringify({ ...o, done: true, skipped: skipped.get(o.sessionId) });
  });
  fs.writeFileSync(queue + '.tmp', out.join('\n') + '\n');
  fs.renameSync(queue + '.tmp', queue);
}
if (!processed.length) { console.error('NO_USABLE'); process.exit(3); }
fs.writeFileSync(batchFile, parts.join('\n'));
fs.writeFileSync(batchFile + '.ids', processed.join('\n') + '\n');
console.error(`PREPARED ${processed.length}`);
EOF
rc=$?
if [ "$rc" = "3" ]; then log "no usable digests, stop"; exit 0; fi
[ "$rc" = "0" ] || { log "digest preparation failed ($rc)"; exit 1; }

# optional PII route: keep the raw batch off the cloud. When enabled, split the
# batch (pii_route.py), distill high-PII sessions locally (ollama_distill.py), and
# point the cloud agent at the pseudonymized remote batch instead of the raw one.
case "${AGENT_MEMORY_PII_ROUTE:-}" in
  1|true|TRUE|yes|on)
    PYBIN="$(command -v python3 || command -v python || true)"
    if [ -z "$PYBIN" ]; then
      log "PII route requested but no python found, entries stay pending"; rm -f "$BATCH_FILE"; exit 1
    fi
    if ! "$PYBIN" "$SCRIPT_DIR/rag/pii_route.py" "$BATCH_FILE" >> "$LOG" 2>&1; then
      log "pii_route failed, entries stay pending"; rm -f "$BATCH_FILE"; exit 1
    fi
    REMOTE_BATCH="$MEM_DIR/_distill-batch-remote.md"
    LOCAL_BATCH="$MEM_DIR/_distill-batch-local.md"
    # high-PII sessions never leave the machine: distill them via a local model
    if [ -s "$LOCAL_BATCH" ]; then
      "$PYBIN" "$SCRIPT_DIR/rag/ollama_distill.py" "$LOCAL_BATCH" "$MEM_DIR" >> "$LOG" 2>&1 \
        || log "local ollama distill failed (non-fatal), local sessions not folded"
    fi
    # the prompt reads _distill-batch.md; swap in the pseudonymized remote batch
    cp -f "$REMOTE_BATCH" "$BATCH_FILE"
    ;;
esac

# run the headless distill from inside the memory dir
PROMPT="$(sed "s|{{MEMORY_DIR}}|$MEM_DIR|g" "$PROMPT_F")"
cd "$MEM_DIR"
if [ -n "${DISTILL_AGENT_CMD:-}" ]; then
  printf '%s' "$PROMPT" | eval "$DISTILL_AGENT_CMD" >> "$LOG" 2>&1
else
  printf '%s' "$PROMPT" | claude -p --model sonnet --permission-mode acceptEdits \
    --allowedTools 'Read' 'Write' 'Edit' 'Grep' 'Glob' >> "$LOG" 2>&1
fi
code=$?
[ "$code" = "0" ] || { log "agent run failed (exit $code), entries stay pending"; exit 1; }

# mark processed sessions done
node - "$QUEUE" "$BATCH_FILE.ids" <<'EOF'
const fs = require('fs');
const [queue, idsFile] = process.argv.slice(2);
const ids = new Set(fs.readFileSync(idsFile, 'utf8').split('\n').filter(Boolean));
const out = fs.readFileSync(queue, 'utf8').split('\n').filter(Boolean).map(l => {
  try {
    const o = JSON.parse(l);
    if (ids.has(o.sessionId)) o.done = true;
    return JSON.stringify(o);
  } catch (_) { return l; }
});
fs.writeFileSync(queue, out.join('\n') + '\n');
EOF

n=$(wc -l < "$BATCH_FILE.ids" | tr -d ' ')
mkdir -p "$MEM_DIR/_distill-archive"
archive_prefix="$MEM_DIR/_distill-archive/$(date +%Y%m%d-%H%M%S)-$$"
mv "$BATCH_FILE" "$archive_prefix.md"
mv "$BATCH_FILE.ids" "$archive_prefix.ids"
log "done: $n session(s) marked done"
exit 0
