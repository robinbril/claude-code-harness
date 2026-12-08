#!/usr/bin/env node
// Harness Guard: validates instruction budgets, skill frontmatter hygiene, and MCP configs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_MAX_ROOT_BYTES = 6144;
export const DEFAULT_MAX_NESTED_BYTES = 4096;
export const DEFAULT_MAX_SKILL_FM_BYTES = 25000;
export const DEFAULT_MAX_MCPS = 10;

const ROOT_INSTRUCTION_NAMES = new Set(['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']);
const IGNORED_DIRS = new Set(['.git', 'node_modules', '.supergoal', 'dist', 'build', '.next', '__pycache__']);
const NEGATIVE_BOUNDARY_RE = /niet gebruiken|don't use|do not use|when not to use|niet voor|not for/i;
const DUPLICATE_PREFIX_RE = /^(claude-|source-command-)/;

function walkFiles(dir, predicate, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) walkFiles(path.join(dir, entry.name), predicate, out);
    } else if (predicate(entry.name)) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

export function checkInstructionBudgets(rootDir, opts = {}) {
  const maxRootBytes = opts.maxRootBytes ?? DEFAULT_MAX_ROOT_BYTES;
  const maxNestedBytes = opts.maxNestedBytes ?? DEFAULT_MAX_NESTED_BYTES;
  const resolvedRoot = path.resolve(rootDir);
  const files = walkFiles(resolvedRoot, (name) => ROOT_INSTRUCTION_NAMES.has(name));
  const checked = [];
  const violations = [];

  for (const file of files) {
    const rel = path.relative(resolvedRoot, file).replace(/\\/g, '/');
    const isRoot = !rel.includes('/');
    const limit = isRoot ? maxRootBytes : maxNestedBytes;
    const bytes = fs.statSync(file).size;
    checked.push({ file: rel, bytes, limit, isRoot });
    if (bytes > limit) {
      const scope = isRoot ? 'root' : 'nested';
      violations.push(`${rel}: ${scope} instruction file is ${bytes} B (limit ${limit} B)`);
    }
  }
  return { ok: violations.length === 0, checked, violations };
}

function readFrontmatter(skillFile) {
  const text = fs.readFileSync(skillFile, 'utf8').replace(/\r\n/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---/);
  return match ? match[1] : null;
}

export function checkSkillsDir(skillsDir, opts = {}) {
  const maxSkillFmBytes = opts.maxSkillFmBytes ?? DEFAULT_MAX_SKILL_FM_BYTES;
  const violations = [];
  if (!fs.existsSync(skillsDir)) {
    return { ok: false, skillCount: 0, totalFrontmatterBytes: 0, negativeBoundaryCount: 0, violations: [`Skills directory not found: ${skillsDir}`] };
  }
  const dirs = fs.readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  const dirSet = new Set(dirs);
  let totalFrontmatterBytes = 0;
  let negativeBoundaryCount = 0;

  for (const name of dirs) {
    if (DUPLICATE_PREFIX_RE.test(name)) {
      const stripped = name.replace(DUPLICATE_PREFIX_RE, '');
      const siblingNote = dirSet.has(stripped) ? ` (duplicates ${stripped})` : '';
      violations.push(`skills/${name}: forbidden legacy/duplicate prefix${siblingNote}`);
    }
    const skillFile = path.join(skillsDir, name, 'SKILL.md');
    if (!fs.existsSync(skillFile)) {
      violations.push(`skills/${name}: missing SKILL.md`);
      continue;
    }
    const fm = readFrontmatter(skillFile);
    if (fm === null) {
      violations.push(`skills/${name}/SKILL.md: missing YAML frontmatter`);
      continue;
    }
    totalFrontmatterBytes += Buffer.byteLength(fm, 'utf8');
    if (NEGATIVE_BOUNDARY_RE.test(fm)) {
      negativeBoundaryCount += 1;
    } else {
      violations.push(`skills/${name}/SKILL.md: missing negative boundary in frontmatter`);
    }
  }

  if (totalFrontmatterBytes > maxSkillFmBytes) {
    violations.push(`Total skill frontmatter is ${totalFrontmatterBytes} B across ${dirs.length} skills (limit ${maxSkillFmBytes} B)`);
  }
  return { ok: violations.length === 0, skillCount: dirs.length, totalFrontmatterBytes, negativeBoundaryCount, violations };
}

function parseTomlMcpServers(text) {
  const servers = {};
  let current = null;
  for (const rawLine of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const header = line.match(/^\[mcp_servers\.([^\]]+)\]$/);
    if (header) {
      current = header[1].replace(/^["']|["']$/g, '').split('.')[0];
      if (!servers[current]) servers[current] = {};
      continue;
    }
    if (line.startsWith('[')) { current = null; continue; }
    if (!current) continue;
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*=\s*(.+)$/);
    if (!kv) continue;
    const [, key, rawVal] = kv;
    if (rawVal === 'true' || rawVal === 'false') {
      servers[current][key] = rawVal === 'true';
    } else if (/^["'].*["']$/.test(rawVal)) {
      servers[current][key] = rawVal.slice(1, -1);
    }
  }
  return servers;
}

function loadMcpServers(configPath) {
  const raw = fs.readFileSync(configPath, 'utf8');
  if (configPath.endsWith('.toml')) return parseTomlMcpServers(raw);
  const parsed = JSON.parse(raw);
  return parsed.mcpServers || parsed.mcp_servers || {};
}

function expandHome(p) {
  return p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p;
}

export function checkMcpConfig(configPath, opts = {}) {
  const maxMcps = opts.maxMcps ?? DEFAULT_MAX_MCPS;
  const fsExists = opts.fsExists ?? fs.existsSync;
  const violations = [];
  if (!fs.existsSync(configPath)) {
    return { ok: false, activeCount: 0, servers: [], violations: [`MCP config not found: ${configPath}`] };
  }
  const serverMap = loadMcpServers(configPath);
  const activeServers = [];

  for (const [name, cfg] of Object.entries(serverMap)) {
    if (!cfg || typeof cfg !== 'object') continue;
    if (cfg.disabled === true || cfg.enabled === false) continue;
    activeServers.push({ name, command: cfg.command || null, url: cfg.url || null });
    if (typeof cfg.command === 'string' && (cfg.command.startsWith('/') || cfg.command.startsWith('~/'))) {
      const target = expandHome(cfg.command);
      if (!fsExists(target)) {
        violations.push(`${path.basename(configPath)} [${name}]: missing local executable ${cfg.command}`);
      }
    }
  }

  if (activeServers.length > maxMcps) {
    violations.push(`${path.basename(configPath)}: ${activeServers.length} active MCP servers exceeds limit of ${maxMcps}`);
  }
  return { ok: violations.length === 0, activeCount: activeServers.length, servers: activeServers, violations };
}

export function runHarnessGuard(opts = {}) {
  const sections = {};
  const violations = [];
  if (opts.rootDir) {
    sections.instructions = checkInstructionBudgets(opts.rootDir, opts);
    violations.push(...sections.instructions.violations);
  }
  if (opts.skillsDir) {
    sections.skills = checkSkillsDir(opts.skillsDir, opts);
    violations.push(...sections.skills.violations);
  }
  if (opts.mcpPaths?.length) {
    sections.mcp = opts.mcpPaths.map((p) => {
      const res = checkMcpConfig(p, opts);
      violations.push(...res.violations);
      return { path: p, ...res };
    });
  }
  return { ok: violations.length === 0, sections, violations };
}

function parseCliArgs(argv) {
  const opts = { mcpPaths: [], json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--root') opts.rootDir = argv[++i];
    else if (arg === '--skills') opts.skillsDir = argv[++i];
    else if (arg === '--mcp') opts.mcpPaths.push(argv[++i]);
    else if (arg === '--max-root') opts.maxRootBytes = Number(argv[++i]);
    else if (arg === '--max-nested') opts.maxNestedBytes = Number(argv[++i]);
    else if (arg === '--max-skill-fm') opts.maxSkillFmBytes = Number(argv[++i]);
    else if (arg === '--max-mcps') opts.maxMcps = Number(argv[++i]);
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
  }
  if (!opts.rootDir && !opts.skillsDir && opts.mcpPaths.length === 0) opts.rootDir = process.cwd();
  return opts;
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('Usage: check-harness.mjs [--root DIR] [--skills DIR] [--mcp FILE]... [--max-root B] [--max-nested B] [--max-skill-fm B] [--max-mcps N] [--json]');
    process.exit(0);
  }
  const report = runHarnessGuard(opts);
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else if (report.ok) {
    console.log('harness-guard: ok (0 violations)');
  } else {
    console.error(report.violations.map((v) => `- ${v}`).join('\n'));
  }
  process.exit(report.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
