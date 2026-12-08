#!/usr/bin/env node
/**
 * Validate SKILL.md frontmatters, negative boundaries, and public-repo privacy
 * across skills/, hooks/, integrations/, and README.md. Pure Node stdlib.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MAX_DESCRIPTION_CHARS = 1024;
const NEGATIVE_BOUNDARY_RE = /(?:don't use when|do not use when|niet gebruiken bij|not for)\s*:/i;

const PERSONAL_PATH_PATTERNS = [
  { label: 'macOS personal path', re: new RegExp('/' + 'Us' + 'ers/(?!<)[A-Za-z0-9._-]+') },
  { label: 'Windows personal path', re: new RegExp('[A-Za-z]:\\\\' + 'Us' + 'ers\\\\(?!<)[A-Za-z0-9._-]+') },
  { label: 'local workspace path', re: new RegExp('~/Docu' + 'ments/Code') },
];

const IPV4_RE = /(?<![0-9A-Za-z_.-])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![0-9A-Za-z_.-])/g;

function stripQuotes(val) {
  if (val.length >= 2 && val[0] === val[val.length - 1] && (val[0] === '"' || val[0] === "'")) {
    return val.slice(1, -1);
  }
  return val;
}

export function parseFrontmatter(text) {
  const lines = text.split(/\r?\n/);
  if (!lines.length || lines[0].trim() !== '---') {
    return { data: null, error: "missing opening YAML frontmatter delimiter '---'" };
  }
  let endIdx = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i].trim() === '---') {
      endIdx = i;
      break;
    }
  }
  if (endIdx === -1) {
    return { data: null, error: "missing closing YAML frontmatter delimiter '---'" };
  }

  const data = {};
  let i = 1;
  while (i < endIdx) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      i += 1;
      continue;
    }
    if (/^\s/.test(raw)) {
      return { data: null, error: `unexpected indentation on frontmatter line ${i + 1}` };
    }
    const colon = raw.indexOf(':');
    if (colon === -1) {
      return { data: null, error: `invalid YAML mapping on frontmatter line ${i + 1}` };
    }
    const key = raw.slice(0, colon).trim();
    const val = raw.slice(colon + 1).trim();
    if (!key) {
      return { data: null, error: `empty YAML key on frontmatter line ${i + 1}` };
    }

    if (val === '>' || val === '>-' || val === '|' || val === '|-') {
      const fold = val.startsWith('>');
      const parts = [];
      i += 1;
      while (i < endIdx) {
        const nxt = lines[i];
        if (!nxt.trim()) {
          i += 1;
        } else if (/^\s/.test(nxt)) {
          parts.push(nxt.trim());
          i += 1;
        } else {
          break;
        }
      }
      data[key] = parts.join(fold ? ' ' : '\n').trim();
      continue;
    }

    if (val === '') {
      const items = [];
      i += 1;
      while (i < endIdx && (!lines[i].trim() || /^\s/.test(lines[i]))) {
        const item = lines[i].trim();
        if (item.startsWith('- ')) {
          items.push(stripQuotes(item.slice(2).trim()));
        } else if (item && !item.startsWith('#')) {
          return { data: null, error: `malformed YAML block under '${key}' on line ${i + 1}` };
        }
        i += 1;
      }
      data[key] = items;
      continue;
    }

    if ((val.startsWith('"') && !val.endsWith('"')) || (val.startsWith("'") && !val.endsWith("'"))) {
      return { data: null, error: `unclosed quote for '${key}' on frontmatter line ${i + 1}` };
    }
    data[key] = stripQuotes(val);
    i += 1;
  }

  return { data, error: null };
}

function isDisallowedIpv4(match) {
  const octets = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])];
  if (octets.some((n) => n > 255)) return false;
  const [a, b, c, d] = octets;
  if ((a === 127 && b === 0 && c === 0 && d === 1) || (a === 0 && b === 0 && c === 0 && d === 0)) {
    return false;
  }
  if ((a === 192 && b === 0 && c === 2) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113)) {
    return false;
  }
  return true;
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results.sort();
}

export function checkSkills(rootDir) {
  const errors = [];
  const skillsDir = path.join(rootDir, 'skills');
  if (!fs.existsSync(skillsDir)) {
    return ['missing skills/ directory'];
  }
  const skillDirs = fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();

  if (!skillDirs.length) {
    return ['no skill directories found under skills/'];
  }

  for (const dirName of skillDirs) {
    const skillPath = path.join(skillsDir, dirName, 'SKILL.md');
    const rel = path.relative(rootDir, skillPath).replace(/\\/g, '/');
    if (!fs.existsSync(skillPath)) {
      errors.push(`skills/${dirName}: missing SKILL.md`);
      continue;
    }
    const { data, error } = parseFrontmatter(fs.readFileSync(skillPath, 'utf8'));
    if (error || !data) {
      errors.push(`${rel}: ${error}`);
      continue;
    }
    if (typeof data.name !== 'string' || !data.name.trim()) {
      errors.push(`${rel}: missing non-empty 'name' in frontmatter`);
    } else if (data.name.trim() !== dirName) {
      errors.push(`${rel}: frontmatter name '${data.name}' does not match directory '${dirName}'`);
    }
    if (typeof data.description !== 'string' || !data.description.trim()) {
      errors.push(`${rel}: missing non-empty 'description' in frontmatter`);
    } else {
      if (data.description.length > MAX_DESCRIPTION_CHARS) {
        errors.push(`${rel}: description length ${data.description.length} exceeds ${MAX_DESCRIPTION_CHARS} chars`);
      }
      if (!NEGATIVE_BOUNDARY_RE.test(data.description)) {
        errors.push(`${rel}: description missing negative boundary (e.g. "Don't use when:")`);
      }
    }
  }
  return errors;
}

export function checkPrivacy(rootDir) {
  const errors = [];
  const targets = [
    ...walkFiles(path.join(rootDir, 'skills')),
    ...walkFiles(path.join(rootDir, 'hooks')),
    ...walkFiles(path.join(rootDir, 'integrations')),
  ];
  const readme = path.join(rootDir, 'README.md');
  if (fs.existsSync(readme)) targets.push(readme);

  for (const filePath of targets) {
    const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const { label, re } of PERSONAL_PATH_PATTERNS) {
        if (re.test(line)) {
          errors.push(`${rel}:${idx + 1}: leaked ${label}`);
        }
      }
      IPV4_RE.lastIndex = 0;
      let match;
      while ((match = IPV4_RE.exec(line)) !== null) {
        if (isDisallowedIpv4(match)) {
          errors.push(`${rel}:${idx + 1}: disallowed IPv4 literal '${match[0]}'`);
        }
      }
    });
  }
  return errors;
}

export function checkRepo(rootDir) {
  return [...checkSkills(rootDir), ...checkPrivacy(rootDir)];
}

function main() {
  const args = process.argv.slice(2);
  let rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--root' && args[i + 1]) {
      rootDir = path.resolve(args[i + 1]);
      i += 1;
    }
  }
  const errors = checkRepo(rootDir);
  if (errors.length) {
    for (const err of errors) console.error(`ERROR: ${err}`);
    console.error(`check-skills failed with ${errors.length} error(s).`);
    process.exit(1);
  }
  console.log('check-skills passed: all skills, negative boundaries, and privacy checks are clean.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
