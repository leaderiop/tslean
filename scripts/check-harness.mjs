#!/usr/bin/env node
// check-harness.mjs — validates .harness/ markdown conventions.
// URS-001: every relative markdown link target resolves to an existing file.
// URS-002: every file has balanced code fences (CommonMark).
// Exit 0 when clean; exit 1 with one violation per line otherwise.
// Node >= 18, ESM, no dependencies.
import "./lib/handed-over.mjs";
import { readdirSync, existsSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HARNESS = join(ROOT, '.harness');

const violations = [];
let filesScanned = 0;
let linkTargetsChecked = 0;
let unresolvedLinks = 0;
let filesUnbalanced = 0;

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  )) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile() && e.name.endsWith('.md')) out.push(p);
  }
  return out;
}

const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.\-]*:/;

// URS-001
function checkLinks(file, text) {
  const lines = text.split('\n');
  const open = []; // fence state, same rule as URS-002
  for (let i = 0; i < lines.length; i++) {
    const fm = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(lines[i]);
    if (fm) {
      const ch = fm[2][0];
      const top = open[open.length - 1];
      if (top && top.ch === ch && fm[2].length >= top.len && fm[3].trim() === '') open.pop();
      else if (!top) open.push({ ch, len: fm[2].length });
    }
    if (open.length > 0) continue; // inside a code fence: not a link per CommonMark
    // strip inline code spans (`` `…` ``): literal text, not links
    const line = lines[i].replace(/(`+)[^`]*?\1/g, ' ');
    const re = /\]\((<[^>]*>|[^)\s]+)(?:\s+"[^"]*")?\)/g;
    let m;
    while ((m = re.exec(line)) !== null) {
      let target = m[1];
      if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1);
      if (!target || target.startsWith('#') || SCHEME_RE.test(target)) continue;
      const pathOnly = target.split('#')[0];
      if (!pathOnly) continue; // pure in-page anchor written as ( #frag ) — skip
      linkTargetsChecked++;
      const resolved = resolve(dirname(file), decodeURI(pathOnly));
      if (!existsSync(resolved)) {
        unresolvedLinks++;
        violations.push(
          `${file}:${i + 1}: relative link target does not resolve: ${target}`
        );
      }
    }
  }
}

// URS-002 — CommonMark fence balance per file.
function checkFences(file, text) {
  const lines = text.split('\n');
  const open = []; // stack of { ch, len }
  for (const raw of lines) {
    const m = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(raw);
    if (!m) continue;
    const [, , fence, rest] = m;
    const ch = fence[0];
    const len = fence.length;
    const top = open[open.length - 1];
    if (top && top.ch === ch && len >= top.len && rest.trim() === '') {
      open.pop(); // valid closing fence
    } else if (!top) {
      open.push({ ch, len }); // opening fence
    }
    // otherwise: content inside an open fence (wrong char, or malformed closer)
  }
  if (open.length > 0) {
    filesUnbalanced++;
    for (const u of open) {
      violations.push(
        `${file}:1: unclosed code fence (${u.ch.repeat(u.len)}) still open at end of file`
      );
    }
  }
}

const files = walk(HARNESS);
for (const file of files) {
  filesScanned++;
  const text = readFileSync(file, 'utf8');
  checkLinks(file, text);
  checkFences(file, text);
}

for (const v of violations) console.log(v);
console.log(
  `Summary: ${filesScanned} files scanned; ${linkTargetsChecked} relative link targets checked, ${unresolvedLinks} unresolved; ${filesUnbalanced} files with unbalanced fences; ${violations.length} violation(s)`
);
process.exit(violations.length === 0 ? 0 : 1);
