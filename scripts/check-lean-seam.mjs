#!/usr/bin/env node
/**
 * The Lean seam gate (T-PIPE-01, D-07, D-12; check step 82).
 *
 * The Lean toolchain module is `packages/cli/src/lean/`. Every use of `lake`
 * or `lean` goes through it. Rules:
 *
 *   (a)/(b)  L1, one spawner: no elan-installation lake path and no process spawned under
 *            the literal command name `lake` / `lean` outside the module (and
 *            its own tests), except the frozen `EXEMPT_UNTIL` list.
 *   L2       a leaf: the module imports `node:` built-ins and files inside
 *            itself only.
 *   L3       one door: code outside the module imports it through
 *            `packages/cli/src/lean/index.ts` only.
 *   L4       who may import it: `packages/cli/src/**`, `packages/<p>/test/**`,
 *            `scripts/**`, `spec/scripts/**`, `tests/**`; never another
 *            package's `src/` (ADR-EL-002: the translator does not invoke Lean).
 *   (c)      tests do not reach into the CLI (C07.7, ADR-EL-002): no file under
 *            `packages/<p>/test/**` with `<p>` other than `cli` imports a path
 *            containing `packages/cli/src` or `cli/src/`.
 *   L5       the one exemption to (c): `packages/cli/src/lean/index.ts`, which
 *            by L2 pulls in nothing of the CLI composition.
 *
 * Scans the tracked and untracked-but-not-ignored `.ts/.mts/.mjs/.js/.cjs`
 * files (markdown is documentation and is not scanned). Exit 1 lists each
 * violation as `file:line: reason`.
 *
 * Usage: node scripts/check-lean-seam.mjs [--root <dir>]   (--root walks <dir>)
 */
import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const MODULE_DIR = "packages/cli/src/lean"
const MODULE_DOOR = `${MODULE_DIR}/index.ts`
const SOURCE = /\.(?:ts|mts|mjs|js|cjs)$/

/** Files that still spell a lake path or spawn lake themselves. Each entry
 * names the task that removes it; the list only shrinks and is empty after
 * T-PIPE-06. A `/`-terminated entry is a directory prefix. */
export const EXEMPT_UNTIL = new Map([
  ["src/", "P7 (the legacy src/ is deleted at P7)"],
  ["packages/translate/test/backward.test.ts", "T-PIPE-06"],
  ["packages/translate/test/oracle.test.ts", "T-PIPE-06"],
  ["packages/translate/test/permission-provenance.test.ts", "T-PIPE-06"],
  ["packages/translate/test/recursive.test.ts", "T-PIPE-06"],
  ["packages/translate/test/shapes.test.ts", "T-PIPE-06"],
  ["packages/translate/test/spread-merge.test.ts", "T-PIPE-06"],
  ["packages/translate/test/support/lean-probe.ts", "T-PIPE-06"],
  ["packages/front/test/adapter-effect.test.ts", "T-PIPE-06"],
])

const isExempt = (file) => [...EXEMPT_UNTIL.keys()].some((e) => (e.endsWith("/") ? file.startsWith(e) : file === e))
/** The module and its own tests. */
const isInside = (file) => file.startsWith(`${MODULE_DIR}/`) || /^packages\/cli\/test\/lean-[^/]*\.test\.ts$/.test(file) || file.startsWith("packages/cli/test/fixtures/lean/")
/** This script spells the patterns it forbids. */
const isSelf = (file) => file === "scripts/check-lean-seam.mjs"
const mayImport = (file) => file.startsWith("packages/cli/src/") || /^packages\/[^/]+\/test\//.test(file) || file.startsWith("scripts/") || file.startsWith("spec/scripts/") || file.startsWith("tests/")

/** A test of a package other than `cli` (rule (c)). */
const isForeignTest = (file) => /^packages\/(?!cli\/)[^/]+\/test\//.test(file)
const CLI_SOURCE = /packages\/cli\/src|cli\/src\//

const ELAN_PATH = /\.elan["'`,\s/\\]{1,8}bin/
const SPAWN_LAKE = /\b(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\s*\(\s*["'`](?:lake|lean)(?=[\s"'`])/g

const lineOf = (text, index) => text.slice(0, index).split("\n").length

/** The module specifiers a file imports or re-exports, with their lines. Comments are blanked first (same length, so lines hold). */
export function specifiers(text) {
  const blank = (m) => m.replace(/[^\n]/g, " ")
  const code = text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, p) => p + blank(m.slice(p.length)))
  const out = []
  for (const re of [/\bfrom\s*["']([^"']+)["']/g, /\bimport\s*["']([^"']+)["']/g, /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g, /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g]) {
    for (const m of code.matchAll(re)) out.push({ spec: m[1], line: lineOf(code, m.index) })
  }
  return out
}

/** `file:line: reason` for every violation among `files` (repository-relative, `/`-separated) under `root`. */
export function findViolations(root, files) {
  const violations = []
  const leanDir = path.resolve(root, MODULE_DIR)
  for (const file of files) {
    if (!SOURCE.test(file) || isSelf(file)) continue
    const abs = path.resolve(root, file)
    if (!existsSync(abs)) continue
    const text = readFileSync(abs, "utf8")
    const inside = isInside(file)
    if (!inside && !isExempt(file)) {
      const lines = text.split("\n")
      lines.forEach((l, i) => {
        if (ELAN_PATH.test(l)) violations.push(`${file}:${i + 1}: spells an elan installation path; use resolveLake() from ${MODULE_DOOR} (L1)`)
      })
      for (const m of text.matchAll(SPAWN_LAKE)) {
        violations.push(`${file}:${lineOf(text, m.index)}: spawns \`${m[0].split("(")[1].trim().slice(1)}\` by name; go through the LeanToolchain port in ${MODULE_DOOR} (L1)`)
      }
    }
    for (const { spec, line } of specifiers(text)) {
      const relative = spec.startsWith(".")
      const target = relative ? path.resolve(path.dirname(abs), spec) : null
      const hitsModule = target !== null && (target === leanDir || target.startsWith(`${leanDir}${path.sep}`))
      if (file.startsWith(`${MODULE_DIR}/`)) {
        if (spec.startsWith("node:")) continue
        if (!relative) violations.push(`${file}:${line}: imports "${spec}"; the Lean module imports node: built-ins and its own files only (L2)`)
        else if (!hitsModule) violations.push(`${file}:${line}: imports "${spec}", outside ${MODULE_DIR}/; the Lean module is a leaf (L2)`)
        continue
      }
      if (!hitsModule) {
        // Rule (c): the module's own door is the one allowed way in (L5); a path into any other cli source is not.
        const resolved = target === null ? null : path.relative(root, target).split(path.sep).join("/")
        if (isForeignTest(file) && (CLI_SOURCE.test(spec) || (resolved !== null && resolved.startsWith("packages/cli/src/")))) {
          violations.push(`${file}:${line}: imports "${spec}"; a test outside packages/cli must not import packages/cli/src, except ${MODULE_DOOR} (rule (c), L5)`)
        }
        continue
      }
      if (!inside && !mayImport(file)) violations.push(`${file}:${line}: imports the Lean module; only packages/cli/src, packages/*/test, scripts, spec/scripts and tests may (L4)`)
      if (!inside && path.relative(root, target).split(path.sep).join("/").replace(/\.ts$/, "") !== MODULE_DOOR.replace(/\.ts$/, "")) {
        violations.push(`${file}:${line}: imports "${spec}", behind the door; import ${MODULE_DOOR} (L3)`)
      }
    }
  }
  return violations
}

const walk = (root, dir = "") =>
  readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    if ([".git", "node_modules", ".lake"].includes(e.name)) return []
    const rel = dir === "" ? e.name : `${dir}/${e.name}`
    return e.isDirectory() ? walk(root, rel) : [rel]
  })

function main(argv) {
  const rootIndex = argv.indexOf("--root")
  const root = rootIndex >= 0 ? path.resolve(argv[rootIndex + 1]) : path.resolve(import.meta.dirname, "..")
  const files = rootIndex >= 0
    ? walk(root)
    : execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter((f) => f !== "")
  const violations = findViolations(root, files)
  if (violations.length === 0) {
    console.log(`check-lean-seam: ok (${files.filter((f) => SOURCE.test(f)).length} source files; ${EXEMPT_UNTIL.size} frozen exemptions)`)
    return 0
  }
  for (const v of violations) console.error(`check-lean-seam: ${v}`)
  console.error(`check-lean-seam: ${violations.length} violation(s)`)
  return 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2))
