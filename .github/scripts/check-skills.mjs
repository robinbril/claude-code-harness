#!/usr/bin/env node
// Repo consistency check for CI: skills, docs, plugin metadata, budgets, hooks and leak scans.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
const errors = [];

const MAX_GUIDELINES_BYTES = 6144;
const NEGATIVE_BOUNDARY_RE = /niet gebruiken|don't use|do not use|when not to use|niet voor|not for/i;
const PERSONAL_PATH_RE = /\/Users\/|~\/Documents\/Code|C:\\Users/;
const IP_LEAK_RE = /(?:https?:\/\/|ssh\s+\S+@|host[:=]\s*["']?)(?!127\.0\.0\.1|0\.0\.0\.0|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.)(?:\d{1,3}\.){3}\d{1,3}\b|\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/;

const readme = read('README.md');
const onderhoud = read('docs/ONDERHOUD.md');
const skillDirs = fs.readdirSync(path.join(root, 'skills'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

for (const gRel of ['guidelines/CLAUDE.md', 'guidelines/AGENTS.md', 'guidelines/SOUL.md']) {
  const gPath = path.join(root, gRel);
  if (!fs.existsSync(gPath)) { errors.push(`${gRel} ontbreekt`); continue; }
  const gBytes = fs.statSync(gPath).size;
  if (gBytes > MAX_GUIDELINES_BYTES) {
    errors.push(`${gRel} is ${gBytes} B (limiet ${MAX_GUIDELINES_BYTES} B)`);
  }
}
const guidelinesBytes = fs.statSync(path.join(root, 'guidelines/CLAUDE.md')).size;
if (fs.existsSync(path.join(root, 'guidelines/core-skills.txt'))) {
  for (const raw of read('guidelines/core-skills.txt').split('\n')) {
    const s = raw.trim();
    if (!s || s.startsWith('#')) continue;
    if (!skillDirs.includes(s)) errors.push(`guidelines/core-skills.txt noemt onbekende skill ${s}`);
  }
}

let negBoundaryCount = 0;
for (const name of skillDirs) {
  const file = path.join('skills', name, 'SKILL.md');
  if (!fs.existsSync(path.join(root, file))) { errors.push(`${file} ontbreekt`); continue; }
  const front = read(file).match(/^---\n([\s\S]*?)\n---/);
  if (!front) { errors.push(`${file}: geen frontmatter`); continue; }
  const declared = front[1].match(/^name:\s*(\S+)/m);
  if (!declared || declared[1] !== name) errors.push(`${file}: name is ${declared ? declared[1] : 'leeg'}, verwacht ${name}`);
  if (!/^description:\s*\S/m.test(front[1])) errors.push(`${file}: description ontbreekt`);
  if (NEGATIVE_BOUNDARY_RE.test(front[1])) negBoundaryCount += 1;
  else errors.push(`${file}: negatieve grens ontbreekt in frontmatter`);
  if (!readme.includes(`\`${name}\``) && !readme.includes(`\`/${name}\``)) errors.push(`README.md noemt skill ${name} niet`);
  if (!onderhoud.includes(`\`${name}\``)) errors.push(`docs/ONDERHOUD.md noemt skill ${name} niet`);
}

const plugin = JSON.parse(read('.claude-plugin/plugin.json'));
const market = JSON.parse(read('.claude-plugin/marketplace.json'));
if (market.plugins[0].version !== plugin.version) errors.push(`versie: plugin.json ${plugin.version}, marketplace.json ${market.plugins[0].version}`);
if (!market.plugins[0].description.startsWith(`${skillDirs.length} skills`)) errors.push(`marketplace.json noemt niet ${skillDirs.length} skills`);

const hooks = JSON.parse(read('hooks/hooks.json')).hooks;
for (const groups of Object.values(hooks)) {
  for (const group of groups) {
    for (const hook of group.hooks) {
      const script = hook.command.match(/\$\{CLAUDE_PLUGIN_ROOT\}\/([^"]+)/);
      if (script && !fs.existsSync(path.join(root, script[1]))) errors.push(`hooks.json wijst naar ontbrekend ${script[1]}`);
    }
  }
}

const gitignore = read('.gitignore');
if (!gitignore.split('\n').some((l) => l.trim() === '.claude/settings.local.json')) {
  errors.push('.gitignore mist .claude/settings.local.json');
}
try {
  const tracked = execFileSync('git', ['ls-files', '.claude/settings.local.json'], { cwd: root, encoding: 'utf8' }).trim();
  if (tracked) errors.push('.claude/settings.local.json mag niet getrackt zijn in git');
} catch { /* git unavailable outside repo */ }

const walk = (dir) => (fs.existsSync(dir)
  ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'node_modules' || e.name === '.git') return [];
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  })
  : []);

const scanTargets = [
  ...['skills', 'guidelines', 'hooks', 'tools', 'modules/memory'].flatMap((d) => walk(path.join(root, d))),
  path.join(root, 'README.md'),
  path.join(root, 'docs/philosophy.md'),
].filter((f) => fs.existsSync(f) && /\.(md|mjs|js|ts|json|sh|py|yml|yaml|txt)$/.test(f));

for (const file of scanTargets) {
  const rel = path.relative(root, file);
  const content = fs.readFileSync(file, 'utf8');
  if (PERSONAL_PATH_RE.test(content)) errors.push(`${rel}: persoonlijk pad`);
  if (IP_LEAK_RE.test(content)) errors.push(`${rel}: mogelijk IP-lek`);
}

if (errors.length) {
  console.error(errors.map((e) => `- ${e}`).join('\n'));
  process.exit(1);
}
console.log(`ok: ${skillDirs.length} skills (${negBoundaryCount}/${skillDirs.length} negatieve grenzen), CLAUDE.md ${guidelinesBytes} B, versie ${plugin.version}, hooks, docs en leak-scan schoon`);
