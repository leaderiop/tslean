#!/usr/bin/env node
/**
 * The type-valid extraction gate (T-PIPE-07, D-07, D-10, C07.11; check step 85).
 *
 * `extractProgram` (the front's public extraction) lowers a project whatever its diagnostics are; type validity is the
 * caller's job (ADR-EL-006, INV-EL-010: `TSL-E001` for any error-category TypeScript diagnostic, `TSL-E002` without
 * `strict`). The front exports the door that does the check, `extractTypeValid`, and the CLI wraps it in
 * `pipeline/extract.ts#extractTypeValid`. Outside `packages/front/**` nothing imports the untyped `extractProgram`:
 * not a package, not a script, not a test, unless the file is in the frozen {@link ALLOWLIST} with the reason.
 *
 * What counts: a name `extractProgram` (also `extractProgram as x`) imported or re-exported, or destructured from a
 * dynamic `import()`, from the front's extraction entries: `packages/front/src/extract.ts`, `.../index.ts`,
 * `.../lower/module.ts` (relative or by repository path; a `${…}` hole in a path contributes the string literals inside it,
 * so `import("file://${root}/packages/front/src/extract.ts")` and `import(`file://${join(root, "packages/front/src/extract.ts")}`)` resolve) or the package name `@ts-lean/front`. A namespace
 * import or an `import()` that is not destructured counts when the file also spells `extractProgram` in code. The
 * scan sees specifiers inside template literals, because `scripts/check-determinism.mjs` writes its child script as
 * one. Comments are blanked first by a scanner that skips strings, templates and regular-expression literals, so a comment
 * that mentions the name or a path is not an import and a `"/*"` string hides nothing. Also counted: `export * from` the
 * front (it re-exports the name unspelled), `require("…")`, a directory import of `packages/front/src`, and an `import(expr)`
 * with a computed argument in a file that spells both the name and a front extraction path. An export taken by a name that
 * the scan cannot read counts too, since it can be this one (T-P6-520): `front[name]`, `const { [name]: f }` or `{ ...all }` of
 * the front, `Object.values(front)`. Not seen: a `createRequire` handle called as a bare function, a path built from pieces
 * (no literal to match), and the module object given to another function, which takes the export there.
 *
 * A test that reads a recording (T-P6-363, `packages/translate/test/support/recorded-tsir.ts`) and asks for an ill-typed
 * program, the option `illTyped`, goes through the same door: `scripts/record-tsir.mjs` opened it for the test. It counts
 * as an import, so moving a listed test onto its recording keeps its entry, and a new one needs an entry of its own.
 *
 * A stale allowlist entry (a file that no longer imports the untyped door, or no longer exists) is itself a violation.
 * Exit 1 lists each violation as `file:line: reason`.
 *
 * Usage: node scripts/check-extract-callers.mjs [--root <dir>]   (--root walks <dir>)
 */
import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const SOURCE = /\.(?:ts|mts|tsx|mjs|js|cjs)$/
const NAME = "extractProgram"
/** The front's untyped extraction entries (without extension), repository-relative. */
const ENTRIES = ["packages/front/src/extract", "packages/front/src/index", "packages/front/src/lower/module", "packages/front/src"]

/** The files that may import the untyped door, each with the owner decision (D-07 Decision, T-PIPE-07). The front's
 * own source and tests (`packages/front/**`) are out of scope by path, not listed. */
export const ALLOWLIST = Object.freeze([
  {
    file: "scripts/tsl-census.mjs",
    reason:
      "owner decision (2): the census measures how much of a foreign corpus extracts, per module, under its own generated tsconfig (`types: []`); that corpus is intentionally not type-valid. Probe at T-PIPE-07 over the 70 qadi core modules with the type-valid door: 8 of 70 are refused TSL-E001 (TS2304 `Cannot find name 'crypto'` at packages/core/src/EvaluationId.ts:27, reached through the import closure), so a refusal would turn those module rows into project refusals and change `.reports/tsl/census/qadi.json`",
  },
  {
    file: "scripts/record-tsir.mjs",
    reason:
      "T-P6-363: the writer of the recorded TSIR opens the untyped door for a request marked `illTyped` alone, after the type-valid door has refused the same project, and fails when it has not; the test file that asks is held to this list like an importer",
  },
  {
    file: "scripts/lib/output-worker.mjs",
    reason:
      "T-P6-390: the comparison of the outputs of every fixture program with those of another commit; 61 of its 603 programs are ones TypeScript rejects on purpose, which the tests of the front end lower through the untyped door. Through the type-valid door a change of what comes out of them would be reported as no change. It keeps their project errors in the outcome, and nothing is verified or claimed from what it reads",
  },
  {
    file: "tests/recorded-tsir-faults.test.ts",
    reason:
      "T-P6-363: the faults planted for that writer: it asks for a program that TypeScript accepts as ill-typed, to see the writer refuse it",
  },
  {
    file: "scripts/lib/noted-extractions.mjs",
    reason:
      "T-P6-520: it makes a request again that a test made, through the door that the test used; a listed file above or a test of the front end may have used the untyped one. The answer is hashed for the comparison and given to nobody else; a use of it for anything more ends this entry",
  },
  {
    file: "tests/noted-extractions.test.ts",
    reason: "T-P6-520: the rows of that module: a request through each of the two doors makes a note, with the options that only the untyped one takes",
  },
  {
    file: "scripts/check-determinism.mjs",
    reason:
      "owner decision (2): the TSIR determinism child extracts the front's `types` fixture (packages/front/test/fixtures/types), which holds an unresolved import on purpose (TS2307 `Cannot find module './gone-module.ts'` at input.ts:2:27, the front's unresolved-module case): the type-valid door refuses the project, and the gate compares the serializer's bytes over exactly that lowering, through the lowering's own door as before",
  },
  {
    file: "packages/translate/test/constant-calls-function.test.ts",
    reason:
      "owner decision (2): eight fixtures (dead-array, dead-chain, dead-declarators, dead-direct, dead-ok, dead-operand, dead-record, dead-self) read a constant before its declaration in the same scope, which TypeScript rejects (TS2448 at input.ts:2, TS2454) and JavaScript fails to load: the subject of the test; they alone use the untyped door, the rest of the file extracts type-valid, and the test pins the list against the type-valid door's refusal",
  },
  {
    file: "packages/translate/test/constant-initialiser-17.test.ts",
    reason:
      "owner decision (2): the `grid` fixture is every numeric operation over literal operands (TS2367 `0 === 1` has no overlap, 154 errors, first at grid/input.ts:26:32) and `forms` holds an always-truthy operand (TS2872 at forms/input.ts:222:34): the constants are the folding the model run judges, so a type-valid spelling is another program; they alone use the untyped door and the test pins the list against the type-valid door's refusal",
  },
  {
    file: "packages/translate/test/facade.test.ts",
    reason:
      "owner decision (2): the string-literal-receiver fixture holds `literalNoSep`, `s.split()` with no separator (TS2554 at input.ts:10:55): valid JavaScript the TypeScript declaration rejects, and the form the test judges against Node and Lean; only that fixture uses the untyped door and the test pins that TS2554 is its only refusal",
  },
  {
    file: "packages/translate/test/name-capture.test.ts",
    reason:
      "owner decision (2): the validator runs over every fixture project of the translator, and `string-literal-receiver` is rejected by TypeScript (`s.split()` with no separator, TS2554 at input.ts:10:55; the form facade.test.ts judges); only that project uses the untyped door and the test pins the list against the type-valid door's refusal",
  },
  {
    file: "packages/translate/test/literal-node-text.test.ts",
    reason:
      "owner decision (2): needs the lowering's internal door for its TEST-ONLY effect-computation option (which `extractTypeValid` deliberately does not expose, pinned by adapter-effect.test.ts); the call passes `assertTypeValid` as `onLoaded`, so the project is still refused before lowering",
  },
])

/** This script and its self-test spell the imports they forbid (as fixture strings). */
const isSelf = (file) => file === "scripts/check-extract-callers.mjs" || file === "tests/check-extract-callers.test.ts"
/** The front exercises `extractProgram` itself (its refusals, `onlyModule`/`onLoaded` pass-through, specs wiring). */
const inFront = (file) => file.startsWith("packages/front/")

/** A path of the front's extraction in quotes. */
const FRONT_PATH = /["'`][^"'`\n]*packages\/front\/src\/(?:extract|index|lower\/module)(?:\.[mc]?[jt]s)?["'`]/

const lineOf = (text, index) => text.slice(0, index).split("\n").length
const blank = (m) => m.replace(/[^\n]/g, " ")

/** `text` with comments blanked (same length, so lines hold). A scanner, not a regex: a `/*` or `//` inside a string, a
 * template or a regular-expression literal opens no comment (a string `"/*"` before an import must not hide it). */
export function withoutComments(text) {
  const out = text.split("")
  const braces = [] // for each open template: the `{` depth of its current `${…}` hole
  const blankRange = (from, to) => { for (let k = from; k < to; k++) if (text[k] !== "\n") out[k] = " " }
  let i = 0
  let inTemplate = false
  let prev = "" // the last significant character of code, to tell a regex literal from a division
  while (i < text.length) {
    const c = text[i]
    const next = text[i + 1]
    if (inTemplate) {
      if (c === "\\") i += 2
      else if (c === "`") { inTemplate = false; prev = "`"; i++ }
      else if (c === "$" && next === "{") { braces.push(0); inTemplate = false; prev = "{"; i += 2 }
      else i++
      continue
    }
    if (c === "/" && next === "/") { const end = text.indexOf("\n", i); const to = end < 0 ? text.length : end; blankRange(i, to); i = to; continue }
    if (c === "/" && next === "*") { const end = text.indexOf("*/", i + 2); const to = end < 0 ? text.length : end + 2; blankRange(i, to); i = to; continue }
    if (c === '"' || c === "'") {
      i++
      while (i < text.length && text[i] !== c && text[i] !== "\n") i += text[i] === "\\" ? 2 : 1
      i++; prev = c
      continue
    }
    if (c === "`") { inTemplate = true; i++; continue }
    if (c === "/" && (prev === "" || /[(,=:\[!&|?{};+\-*%<>~^]/.test(prev) || /(?:^|[^\w$])(?:return|typeof|case|in|of)$/.test(text.slice(Math.max(0, i - 8), i).trimEnd()))) {
      // a regular-expression literal: to the unescaped `/` outside a class, on the same line
      i++
      let cls = false
      while (i < text.length && text[i] !== "\n" && (cls || text[i] !== "/")) {
        if (text[i] === "\\") i++
        else if (text[i] === "[") cls = true
        else if (text[i] === "]") cls = false
        i++
      }
      i++; prev = "/"
      continue
    }
    if (braces.length > 0) {
      if (c === "{") braces[braces.length - 1]++
      else if (c === "}") { if (braces[braces.length - 1] === 0) { braces.pop(); inTemplate = true; i++; continue } braces[braces.length - 1]-- }
    }
    if (!/\s/.test(c)) prev = c
    i++
  }
  return out.join("")
}

/** Does `spec`, written in `file`, reach one of the front's extraction entries? */
export function reachesFrontExtraction(spec, file) {
  // a `${…}` hole contributes the string literals inside it (`file://${path.join(root, "packages/front/src/extract.ts")}`)
  const plain = spec.replace(/\$\{([^}]*)\}/g, (_, hole) => `/${(hole.match(/["'][^"']*["']/g) ?? []).map((q) => q.slice(1, -1)).join("/")}`).replace(/^file:\/*/, "/")
  if (plain === "@ts-lean/front") return true
  const normal = (p) => p.split(path.sep).join("/").replace(/\.(?:ts|mts|js|mjs)$/, "")
  const target = plain.startsWith(".") ? normal(path.posix.normalize(path.posix.join(path.posix.dirname(file), plain))) : normal(plain)
  return ENTRIES.some((entry) => target === entry || target.endsWith(`/${entry}`))
}

/** The names a clause binds from a module, before any `as`: `{ a, b as c }` gives `a`, `b`; `* as ns` gives `*`. */
const boundNames = (clause) => {
  const names = []
  if (/\*\s*as\s+\w+/.test(clause)) names.push("*")
  const braces = clause.match(/\{([^}]*)\}/)
  if (braces !== null) for (const part of braces[1].split(",")) {
    const name = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0].trim()
    if (name !== "") names.push(name)
  }
  return names
}

/** The part of a pattern in braces that names no export in words: a computed key, or all the rest. */
const UNREADABLE = /(?:^|,)\s*(?:\[|\.\.\.)/
/** The first character after `[` of a name in quotes, which is spelled and so seen by the other rules. */
const COMPUTED = String.raw`\s*(?:\?\.\s*)?\[\s*(?!["'][^"'\n]*["']\s*\])`

/** Where `code` takes an export of the front's extraction by a name that nobody can read in it. */
function unreadableNames(code, file) {
  // The path after `from` is that import's own; any other can be what `expr` holds.
  const nearFront = FRONT_PATH.test(code.replace(/\bfrom\s*(["'])[^"'\n]*\1/g, "from"))
  /** `import("x")` of the front, or `import(expr)` in a file that names a path of the front's extraction elsewhere than in an `import … from`. */
  const isFront = (spec) => (spec === undefined ? nearFront : reachesFrontExtraction(spec, file))
  const places = []
  const objects = new Set()
  for (const m of code.matchAll(/\bimport\s+(?:type\s+)?\*\s*as\s+([\w$]+)\s+from\s*(["'`])((?:(?!\2)[^\n])*)\2/g)) if (reachesFrontExtraction(m[3], file)) objects.add(m[1])
  for (const m of code.matchAll(/(?:(?:\{([^{}]*)\}|\b([\w$]+))\s*=\s*)?(\(\s*)?(?:await\s+)?\b(?:import|require)\s*\((?:\s*(["'`])((?:(?!\4)[^\n])*)\4\s*\))?/g)) {
    if (!isFront(m[5])) continue
    if (m[1] !== undefined && UNREADABLE.test(m[1])) places.push(m.index)
    if (m[2] !== undefined) objects.add(m[2])
    if (m[5] !== undefined && new RegExp(`^${m[3] === undefined ? "" : String.raw`\s*\)`}${COMPUTED}`).test(code.slice(m.index + m[0].length))) places.push(m.index)
  }
  for (const object of objects) {
    const name = `(?<![\\w$.])${object.replaceAll("$", "\\$")}`
    for (const m of code.matchAll(new RegExp(`${name}${COMPUTED}`, "g"))) places.push(m.index)
    for (const m of code.matchAll(new RegExp(String.raw`\b(?:Object\.(?:values|entries)|Reflect\.get)\s*\(\s*${name}\b`, "g"))) places.push(m.index)
    for (const m of code.matchAll(new RegExp(String.raw`\{([^{}]*)\}\s*=\s*${name}\b`, "g"))) if (UNREADABLE.test(m[1])) places.push(m.index)
  }
  return places
}

/** `file:line: reason` for the untyped-door imports in one file's text (the allowlist is `findViolations`' business). */
export function violationsIn(file, text) {
  if (!SOURCE.test(file) || isSelf(file) || inFront(file)) return []
  const code = withoutComments(text)
  const spellsName = new RegExp(`\\b${NAME}\\b`).test(code)
  const reason = (spec) => `imports ${NAME} from "${spec}", the front's untyped extraction; extract through extractTypeValid (@ts-lean/front, or packages/cli/src/pipeline/extract.ts where the CLI may be reached)`
  const found = []
  // import … from "x" / export … from "x"; the clause is the text between the keyword and `from`, no quotes or `;` in it
  for (const m of code.matchAll(/\b(?:import|export)\s+(?:type\s+)?([^;"'`()]*?)\s*from\s*(["'`])((?:(?!\2)[^\n])*)\2/g)) {
    if (!reachesFrontExtraction(m[3], file)) continue
    const names = boundNames(m[1])
    // `export * from` re-exports the name without spelling it: it launders the untyped door for every importer
    const reexportsAll = /^export\b/.test(m[0]) && /^\*(?:\s*as\s+\w+)?$/.test(m[1].trim())
    if (names.includes(NAME) || (names.includes("*") && spellsName) || reexportsAll) found.push({ line: lineOf(code, m.index), spec: m[3] })
  }
  // [const { a } =] [await] import("x")
  for (const m of code.matchAll(/(?:\{([^{}=]*)\}\s*=\s*)?(?:await\s+)?\bimport\s*\(\s*(["'`])((?:(?!\2)[^\n])*)\2\s*\)/g)) {
    if (!reachesFrontExtraction(m[3], file)) continue
    const names = m[1] === undefined ? [] : boundNames(`{${m[1].replace(/:/g, " as ")}}`)
    if (names.includes(NAME) || (m[1] === undefined && spellsName)) found.push({ line: lineOf(code, m.index), spec: m[3] })
  }
  // require("x") and createRequire(…)("x"): CommonJS spelling of the same imports
  for (const m of code.matchAll(/(?:\{([^{}=]*)\}\s*=\s*)?\brequire\s*\(\s*(["'`])((?:(?!\2)[^\n])*)\2\s*\)/g)) {
    if (!reachesFrontExtraction(m[3], file)) continue
    const names = m[1] === undefined ? [] : boundNames(`{${m[1].replace(/:/g, " as ")}}`)
    if (names.includes(NAME) || (m[1] === undefined && spellsName)) found.push({ line: lineOf(code, m.index), spec: m[3] })
  }
  // import(expr) / require(expr) whose argument is not one literal, in a file that spells both the name and a path of
  // the front's extraction (`import(pathToFileURL(join(root, "packages/front/src/extract.ts")).href)`)
  if (spellsName && FRONT_PATH.test(code)) {
    for (const m of code.matchAll(/\b(?:import|require)\s*\(\s*(?!["'`][^"'`\n]*["'`]\s*\))/g)) {
      const line = lineOf(code, m.index)
      if (!found.some((f) => f.line === line)) found.push({ line, spec: "a computed path next to a front extraction path" })
    }
  }
  for (const line of new Set(unreadableNames(code, file).map((index) => lineOf(code, index)))) {
    if (!found.some((f) => f.line === line)) found.push({ line, why: `takes an export of the front by a name that this check cannot read, which can be ${NAME}; write the name out` })
  }
  // a recording of a program TypeScript rejects: the untyped door, opened by scripts/record-tsir.mjs for this file
  const illTyped = /["'`][^"'`\n]*\/recorded-tsir(?:\.ts)?["'`]/.test(code) ? /\billTyped\b/.exec(code) : null
  if (illTyped !== null) found.push({ line: lineOf(code, illTyped.index), why: `asks for the recording of an ill-typed program (\`illTyped\`), which ${NAME}, the front's untyped extraction, made; ask for a type-valid program` })
  return found.sort((a, b) => a.line - b.line).map(({ line, spec, why }) => `${file}:${line}: ${why ?? reason(spec)}`)
}

/** `file:line: reason` for every violation among `files` (repository-relative, `/`-separated) under `root`: an untyped
 * import outside the allowlist, and an allowlist entry that no longer imports the untyped door. */
export function findViolations(root, files, allowlist = ALLOWLIST) {
  const allowed = new Set(allowlist.map((entry) => entry.file))
  const raw = (file) => {
    const abs = path.resolve(root, file)
    return SOURCE.test(file) && existsSync(abs) ? violationsIn(file, readFileSync(abs, "utf8")) : []
  }
  const imports = files.flatMap((file) => (allowed.has(file) ? [] : raw(file)))
  const stale = allowlist
    .filter((entry) => raw(entry.file).length === 0)
    .map((entry) => `${entry.file}:1: stale allowlist entry (${entry.reason}): the file no longer imports ${NAME} or asks for an \`illTyped\` recording; remove the entry from ALLOWLIST`)
  return [...imports, ...stale]
}

const walk = (root, dir = "") =>
  readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    if ([".git", "node_modules", ".lake", ".tmp", ".reports"].includes(e.name)) return []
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
    console.log(`check-extract-callers: ok (${files.filter((f) => SOURCE.test(f) && !inFront(f)).length} source files outside packages/front, ${ALLOWLIST.length} allowlisted)`)
    return 0
  }
  for (const v of violations) console.error(`check-extract-callers: ${v}`)
  console.error(`check-extract-callers: ${violations.length} violation(s)`)
  return 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2))
