#!/usr/bin/env node
/**
 * Local, conservative admission gate for distilled session memory.
 *
 * It never writes memory and never rejects uncertain material. Its only job is
 * to drop clear conversational noise before the PII router and distiller.
 */
'use strict';

const fs = require('fs');

const MIN_CHARS = 280;
const DURABLE = [
  /\b(decision|besloten|besluit|invariant|root cause|oorzaak|contract|schema|migration|migratie)\b/i,
  /\b(auth|oauth|security|beveilig|policy|governance|configuratie|endpoint|architectuur|workflow)\b/i,
  /\b(verifie|verified|acceptance|test(?:s)? (?:pass|geslaagd)|bugfix|fixed|gefixt|incident)\b/i,
];
const TRANSIENT = /^(?:## (?:Robin|Claude)\s*)?(?:ga door|continue|ok[eé]?|dank(?:je)?|doe maar|zelfde|prima)[.!\s]*$/gim;

function decide(digest) {
  const text = String(digest || '').trim();
  const compact = text.replace(TRANSIENT, '').replace(/\s+/g, ' ').trim();
  const signals = DURABLE.reduce((count, pattern) => count + Number(pattern.test(text)), 0);

  if (signals > 0) return { decision: 'admit', reason: 'durable_signal', signals };
  if (compact.length < MIN_CHARS) return { decision: 'skip', reason: 'transient_or_too_short', signals: 0 };
  return { decision: 'admit', reason: 'uncertain_default', signals: 0 };
}

function main() {
  let digest = '';
  try { digest = fs.readFileSync(0, 'utf8'); } catch (_) {}
  process.stdout.write(JSON.stringify(decide(digest)));
}

main();
