// Shared helpers for the spec gates (EL-PROC-02). Dependency: js-yaml only.
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

/** Recursively collect files under dir matching ext (e.g. ".md"). */
export function walk(dir, ext, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, ext, out);
    else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}

/**
 * Classify lines as inside/outside fenced blocks, honoring 4-backtick outer
 * fences with nested 3-backtick content (CommonMark: a closing fence must be
 * at least as long as its opener). Returns boolean[] (true = inside fence).
 */
export function fenceMap(lines) {
  const inFence = new Array(lines.length).fill(false);
  let open = null;
  lines.forEach((l, i) => {
    const m = l.match(/^(`{3,4})/);
    if (!m) { inFence[i] = open !== null; return; }
    const t = m[1].length;
    if (open === null) { open = t; inFence[i] = true; }
    else if (t >= open) { open = null; inFence[i] = true; }
    else inFence[i] = true; // shorter fence inside an open block is content
  });
  return { inFence, unclosed: open };
}

/** Strip inline code spans so example links inside `...` are not treated as active. */
export function stripInlineCode(line) {
  return line.replace(/`[^`]*`/g, "");
}

/** Extract fenced code blocks with the given info-string language. */
export function extractFences(lines, lang) {
  const { inFence } = fenceMap(lines);
  const blocks = [];
  let cur = null;
  lines.forEach((l, i) => {
    const m = l.match(/^(`{3,4})\s*([^\s`]*)/);
    if (!m) { if (cur) cur.body.push(l); return; }
    const t = m[1].length;
    if (cur && t >= cur.tilde) { blocks.push(cur); cur = null; return; }
    if (!cur && t >= 3 && m[2] === lang) cur = { tilde: t, line: i + 1, body: [] };
  });
  if (cur) blocks.push(cur);
  return blocks;
}

const REGISTRY_KINDS = new Set(["behaviors", "decisions", "components", "subset", "process"]);

/** Load and schema-check one index.yaml registry. Throws on schema violation. */
export function loadRegistry(file) {
  const doc = yaml.load(fs.readFileSync(file, "utf8"));
  const rel = path.relative(process.cwd(), file);
  if (!doc || typeof doc !== "object") throw `${rel}: not a mapping`;
  for (const k of ["kind", "package", "infix"]) if (typeof doc[k] !== "string" || !doc[k]) throw `${rel}: missing "${k}"`;
  if (!REGISTRY_KINDS.has(doc.kind)) throw `${rel}: unknown kind "${doc.kind}"`;
  if (!Array.isArray(doc.entries)) throw `${rel}: "entries" must be a list`;
  const seen = new Set();
  for (const e of doc.entries) {
    for (const k of ["id", "file", "title"]) if (typeof e[k] !== "string" || !e[k]) throw `${rel}: entry missing "${k}" (${JSON.stringify(e)})`;
    if (doc.kind === "decisions" && typeof e.status !== "string") throw `${rel}: decisions entries require "status" (${e.id})`;
    if (seen.has(e.id)) throw `${rel}: duplicate id ${e.id}`;
    seen.add(e.id);
  }
  return doc;
}

export function fail(msg) {
  console.error(`FAIL ${msg}`);
  process.exitCode = 1;
}
