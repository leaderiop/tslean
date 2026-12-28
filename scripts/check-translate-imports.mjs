#!/usr/bin/env node
/**
 * The translator interface gate (T-OUT-02, D-05 Decision 1, D-10 §11; check step 84).
 *
 * `@ts-lean/translate` has one entry, `packages/translate/src/index.ts`. Nothing outside `packages/translate` imports
 * another file of `packages/translate/src/`: not a package (`packages/{cli,drt,smt,front,tsir}/**`), not a script
 * (`scripts/**`, `spec/scripts/**`), not a test (`tests/**`). The translator's own tests (`packages/translate/test/**`)
 * are part of the package and may reach into its `src/`.
 *
 * Only import specifiers count: `import … from "x"`, `export … from "x"`, `import "x"`, `import("x")`, `require("x")`.
 * A comment that mentions a path, and a script that merely WRITES a file there (`scripts/gen-lean-tokens.mjs`
 * writes `packages/translate/src/lean-tokens.ts`), are not imports. A relative specifier is resolved against its
 * file; any other specifier is matched on its text.
 *
 * Scans the tracked and untracked-but-not-ignored `.ts/.mts/.tsx/.mjs/.js/.cjs` files. Exit 1 lists each violation
 * as `file:line: reason`.
 *
 * Usage: node scripts/check-translate-imports.mjs [--root <dir>]   (--root walks <dir>)
 */
import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const TRANSLATE_SRC = "packages/translate/src"
const ENTRY = `${TRANSLATE_SRC}/index`
const SOURCE = /\.(?:ts|mts|tsx|mjs|js|cjs)$/

/** Every file the rule covers: all of `packages/` but the translator itself, and the scripts and tests. */
const covered = (file) => (file.startsWith("packages/") && !file.startsWith("packages/translate/")) || file.startsWith("scripts/") || file.startsWith("spec/scripts/") || file.startsWith("tests/")
/** This script and its self-test spell the imports they forbid (as fixture strings). */
const isSelf = (file) => file === "scripts/check-translate-imports.mjs" || file === "tests/check-translate-imports.test.ts"

const lineOf = (text, index) => text.slice(0, index).split("\n").length

/** The module specifiers a file imports or re-exports, with their lines. Comments are blanked first (same length, so lines hold). */
export function specifiers(text) {
  const blank = (m) => m.replace(/[^\n]/g, " ")
  const code = text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, p) => p + blank(m.slice(p.length)))
  const out = []
  for (const re of [/\bfrom\s*["']([^"']+)["']/g, /\bimport\s*["']([^"']+)["']/g, /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g, /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g]) {
    for (const m of code.matchAll(re)) out.push({ spec: m[1], line: lineOf(code, m.index) })
  }
  return out.sort((a, b) => a.line - b.line)
}

/** Does `spec`, written in `file` (repository-relative), reach into `packages/translate/src/` other than its entry? */
export function reachesBehindEntry(spec, file) {
  const normal = (p) => p.split(path.sep).join("/").replace(/\.(?:ts|mts|js|mjs)$/, "")
  const target = spec.startsWith(".") ? normal(path.posix.normalize(path.posix.join(path.posix.dirname(file), spec))) : normal(spec)
  const at = target.indexOf(`${TRANSLATE_SRC}/`)
  if (at < 0 && !target.endsWith(TRANSLATE_SRC)) return false
  if (at >= 0 && target.slice(at) === ENTRY) return false
  return true
}

/** `file:line: reason` for the violations in one file's text. */
export function violationsIn(file, text) {
  if (!SOURCE.test(file) || isSelf(file) || !covered(file)) return []
  return specifiers(text)
    .filter(({ spec }) => reachesBehindEntry(spec, file))
    .map(({ spec, line }) => `${file}:${line}: imports "${spec}", behind the translator's entry; import @ts-lean/translate (${ENTRY}.ts) and read a Translation instead`)
}

/** `file:line: reason` for every violation among `files` (repository-relative, `/`-separated) under `root`. */
export function findViolations(root, files) {
  return files.flatMap((file) => {
    const abs = path.resolve(root, file)
    return SOURCE.test(file) && covered(file) && existsSync(abs) ? violationsIn(file, readFileSync(abs, "utf8")) : []
  })
}

const walk = (root, dir = "") =>
  readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    if ([".git", "node_modules", ".lake", ".tmp"].includes(e.name)) return []
    const rel = dir === "" ? e.name : `${dir}/${e.name}`
    return e.isDirectory() ? walk(root, rel) : [rel]
  })

function main(argv) {
  const rootIndex = argv.indexOf("--root")
  const root = rootIndex >= 0 ? path.resolve(argv[rootIndex + 1]) : path.resolve(import.meta.dirname, "..")
  const files = rootIndex >= 0
    ? walk(root)
    : execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter((f) => f !== "")
  const read = files.filter((f) => SOURCE.test(f) && covered(f)).length
  // The rule is about two paths. When one of them is not there any more, nothing can break it (T-P6-557).
  if (read === 0 || !existsSync(path.join(root, `${ENTRY}.ts`))) {
    console.error(`check-translate-imports: ${read === 0 ? "no source file to look at" : `${ENTRY}.ts is not there, and the rule is about it`}, so nothing was checked`)
    return 1
  }
  const violations = findViolations(root, files)
  if (violations.length === 0) {
    console.log(`check-translate-imports: ok (${read} source files outside packages/translate)`)
    return 0
  }
  for (const v of violations) console.error(`check-translate-imports: ${v}`)
  console.error(`check-translate-imports: ${violations.length} violation(s)`)
  return 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2))
