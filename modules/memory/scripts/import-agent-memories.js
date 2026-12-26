#!/usr/bin/env node
/**
 * import-agent-memories.js [--home <label>=<dir>]...
 *
 * Folds the memories that coding agents keep for themselves into the shared
 * memory wiki, so every agent can recall what one of them learned. No LLM.
 *
 *   Claude Code  <home>/.claude/projects/<project>/memory/*.md   one page per memory
 *   Codex        <home>/.codex/memories/MEMORY.md                one page per task group
 *                <home>/.codex/memories/rollout_summaries/*.md   raw evidence -> sources/
 *   Hermes       <home>/.hermes[/profiles/<p>]/memories/*.md     one page per file
 *
 * Without --home the current user's home is read. Extra homes (a copy pulled
 * from another machine) get their label in the page name.
 *
 * Idempotent: `_memory-import.json` maps every memory to its page and hash.
 * Identical memories share one page, credentials are masked, a page that was
 * edited in the wiki afterwards is left alone, and nothing is ever deleted.
 * `agent-memories.md` in the memory root lists all pages per agent.
 */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const memDir = process.env.AGENT_MEMORY_DIR || path.join(os.homedir(), 'agent-memory');
const manifestPath = path.join(memDir, '_memory-import.json');

const SECRETS = [
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/g,
  /\bxox[abpr]-[\w-]{10,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /(?<=bearer\s+)[A-Za-z0-9._~+/-]{20,}/gi,
  // values are taken whole, up to the quote, end of line, space or last @; only pure placeholders ($VAR, ${VAR}, <token>) stay
  /(?<=\b[a-z][a-z0-9+.-]*:\/\/[^\s:\/@"'`<>]*:)(?!\$\{?\w+\}?@|<)[^\s"'`<>]+(?=@)/gi,
  /(?<=(?:password|passwd|wachtwoord|secret|token|api[_-]?key)["'`]?\s*[:=]\s*(["'`]))(?!\$\{?\w+\}?\1|<[^>\n]*>\1)(?:\\[^\r\n]|(?!\1)[^\\\r\n]){4,}(?=\1|\\?\r?$)/gim,
  // unquoted: NAME=value, or a value with a digit or symbol; plain prose stays
  /(?<=(?:password|passwd|wachtwoord|secret|token|api[_-]?key)=)(?!\$\{?\w+\}?(?:\s|$)|["'`<])[^\s"'`]{8,}/gim,
  /(?<=(?:password|passwd|wachtwoord|secret|token|api[_-]?key)["'`]?\s*[:=]\s*)(?!\$\{?\w+\}?(?:\s|$)|["'`<])(?=[^\s"'`]*[\d!@#%^&+$])[^\s"'`]{8,}/gim,
  /(?<=(?:pincode|\bpin)["'`]?\s*[:=]\s*["'`]?)\d{4,}/gi,
];
const mask = text => SECRETS.reduce((t, re) => t.replace(re, '[masked]'), text);
const sha = text => crypto.createHash('sha1').update(text).digest('hex');
const slugify = text => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
const day = value => { const d = new Date(value); return isNaN(d) ? null : d.toISOString().slice(0, 10); };
const list = dir => { try { return fs.readdirSync(dir).sort(); } catch (_) { return []; } };
const write = (file, text) => { fs.writeFileSync(file + '.tmp', text, { mode: 0o600 }); fs.renameSync(file + '.tmp', file); };

function splitFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  const field = name => {
    const hit = m && new RegExp(`^\\s*${name}:\\s*(.+)$`, 'm').exec(m[1]);
    return hit ? hit[1].trim().replace(/^(["'])(.*)\1$/, '$2') : '';
  };
  return { field, body: (m ? text.slice(m[0].length) : text).trim() };
}

function claude(home) {
  const root = path.join(home, '.claude', 'projects');
  return list(root).flatMap(project => {
    const dir = path.join(root, project, 'memory');
    return list(dir).filter(f => f.endsWith('.md') && f !== 'MEMORY.md').map(f => {
      const file = path.join(dir, f);
      const { field, body } = splitFrontmatter(fs.readFileSync(file, 'utf8'));
      return {
        agent: 'claude', key: `claude/${project}/${f}`, slug: slugify(f.slice(0, -3)),
        title: field('description') || field('name') || f.slice(0, -3), body,
        kind: field('type'), updated: day(field('modified')) || day(fs.statSync(file).mtime), origin: project,
      };
    });
  });
}

function codex(home) {
  const dir = path.join(home, '.codex', 'memories');
  const file = path.join(dir, 'MEMORY.md');
  if (!fs.existsSync(file)) return [];
  const updated = day(fs.statSync(file).mtime);
  return fs.readFileSync(file, 'utf8').split(/^(?=# Task Group: )/m).filter(s => s.startsWith('# Task Group: ')).map(section => {
    const title = section.split('\n', 1)[0].slice('# Task Group: '.length).trim();
    // evidence pointers and paths only add noise to recall; the raw files are in sources/
    const body = section.slice(section.indexOf('\n') + 1).replace(/^### rollout_summary_files\n[\s\S]*?(?=^#{2,3} )/gm, '').trim();
    return { agent: 'codex', key: `codex/${title}`, slug: slugify(title), title, body, kind: 'project', updated, origin: 'MEMORY.md' };
  });
}

function hermes(home) {
  const root = path.join(home, '.hermes');
  const profiles = [['default', root], ...list(path.join(root, 'profiles')).map(p => [p, path.join(root, 'profiles', p)])];
  return profiles.flatMap(([profile, dir]) => ['MEMORY.md', 'USER.md'].flatMap(f => {
    const file = path.join(dir, 'memories', f);
    if (!fs.existsSync(file)) return [];
    const notes = fs.readFileSync(file, 'utf8').split('§').map(s => s.trim()).filter(Boolean);
    if (!notes.length) return [];
    const what = f === 'USER.md' ? 'user profile' : 'memory';
    return [{
      agent: 'hermes', key: `hermes/${profile}/${f}`, slug: slugify(`${profile}-${what}`), title: `Hermes ${what}, profile ${profile}`,
      body: notes.map(n => `- ${n.replace(/\n+/g, ' ')}`).join('\n'), kind: f === 'USER.md' ? 'user' : 'project',
      updated: day(fs.statSync(file).mtime), origin: `profile ${profile}`,
    }];
  }));
}

function page(name, m, slugOf) {
  const body = mask(m.body)
    .replace(/\[\[([^\]|]+)\]\]/g, (_, target) => `[[${slugOf(target) || target}]]`)
    .replace(/^# /gm, '## ');
  return ['---', `name: ${name}`, 'type: concept', `sources: [agent-memory-${m.agent}]`, 'links: []',
    `updated: ${m.updated}`, `tags: [agent-memory, ${m.label ? m.label + ', ' : ''}${m.agent}${m.kind ? ', ' + m.kind : ''}]`, '---', '',
    `# ${mask(m.title)}`, '', '## Key facts', body, '', `Origin: ${m.agent} memory, ${m.origin}`, ''].join('\n');
}

function main() {
  const homes = [['', os.homedir()]];
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const m = args[i] === '--home' && /^([a-z0-9]+)=(.+)$/.exec(args[++i] || '');
    if (!m) { console.error('usage: import-agent-memories.js [--home <label>=<dir>]...'); process.exit(2); }
    homes.push([m[1], m[2]]);
  }
  for (const d of ['concepts', 'sources']) fs.mkdirSync(path.join(memDir, d), { recursive: true });
  let manifest = {};
  try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch (_) {}

  const count = { memories: 0, created: 0, updated: 0, unchanged: 0, duplicate: 0, 'edited in wiki': 0, sources: 0 };
  const memories = homes.flatMap(([label, home]) => [...claude(home), ...codex(home), ...hermes(home)]
    .map(m => ({ ...m, label, key: label ? `${label}:${m.key}` : m.key })))
    .filter(m => m.body)
    .sort((a, b) => b.updated.localeCompare(a.updated) || a.key.localeCompare(b.key)); // newest gets the plain name

  // 1. give every distinct memory a stable page name
  const taken = new Set(Object.values(manifest).map(e => e.page));
  const byContent = new Map();
  for (const m of memories) {
    count.memories++;
    m.hash = sha(m.agent + m.slug + m.body);
    const twin = byContent.get(m.hash);
    if (twin) { m.twin = twin; count.duplicate++; continue; }
    byContent.set(m.hash, m);
    m.page = manifest[m.key] && !manifest[m.key].twin && manifest[m.key].page;
    if (!m.page) {
      const base = ['mem', m.label, m.agent, m.slug].filter(Boolean).join('-');
      m.page = base;
      for (let n = 2; taken.has(m.page); n++) m.page = `${base}-${n}`;
      taken.add(m.page);
    }
  }
  const slugs = new Map();
  for (const m of memories) if (!m.twin && !slugs.has(`${m.label}/${m.agent}/${m.slug}`)) slugs.set(`${m.label}/${m.agent}/${m.slug}`, m.page);

  // 2. write what changed
  for (const m of memories) {
    if (m.twin) { manifest[m.key] = { page: m.twin.page, twin: true }; continue; }
    const file = path.join(memDir, 'concepts', m.page + '.md');
    const text = page(m.page, m, target => slugs.get(`${m.label}/${m.agent}/${slugify(target)}`));
    const hash = sha(text);
    const before = manifest[m.key];
    let current = null;
    try { current = sha(fs.readFileSync(file, 'utf8')); } catch (_) {}
    if (current === hash) count.unchanged++;
    else if (current && !(before && before.hash === current)) { count['edited in wiki']++; continue; }
    else { write(file, text); count[current ? 'updated' : 'created']++; }
    manifest[m.key] = { page: m.page, hash, agent: [m.label, m.agent].filter(Boolean).join(' '), title: mask(m.title), updated: m.updated };
  }

  // 3. Codex evidence: raw, outside recall, immutable
  for (const [label, home] of homes) {
    const dir = path.join(home, '.codex', 'memories', 'rollout_summaries');
    for (const f of list(dir).filter(n => n.endsWith('.md'))) {
      const name = ['codex-rollout', label, slugify(f.slice(0, -3))].filter(Boolean).join('-');
      const file = path.join(memDir, 'sources', name + '.md');
      if (fs.existsSync(file)) continue;
      write(file, `---\nname: ${name}\ningested: ${day(Date.now())}\norigin: codex rollout summary ${f}\n---\n\n${mask(fs.readFileSync(path.join(dir, f), 'utf8'))}`);
      count.sources++;
    }
  }

  write(manifestPath, JSON.stringify(manifest, null, 1));
  const groups = {};
  for (const e of Object.values(manifest)) if (!e.twin) (groups[e.agent] ||= []).push(e);
  write(path.join(memDir, 'agent-memories.md'), '# Agent memories\n\nGenerated by import-agent-memories.js. Search with grep; do not read this list whole.\n' +
    Object.keys(groups).sort().map(g => `\n## ${g} (${groups[g].length})\n` + groups[g].sort((a, b) => b.updated.localeCompare(a.updated))
      .map(e => `- [${e.page}](concepts/${e.page}.md) ${e.updated}: ${e.title.replace(/\s+/g, ' ').slice(0, 160)}`).join('\n') + '\n').join(''));
  console.log(JSON.stringify(count));
}

main();
