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
 *   L3       its doors: code outside the module imports it through one of the
 *            five files of `DOORS` only.
 *   L4       who may import it: `packages/cli/src/**`, `packages/<p>/test/**`,
 *            `scripts/**`, `spec/scripts/**`, `tests/**`; never another
 *            package's `src/` (ADR-EL-002: the translator does not invoke Lean).
 *   (c)      tests do not reach into the CLI (C07.7, ADR-EL-002): no file under
 *            `packages/<p>/test/**` with `<p>` other than `cli` imports a path
 *            containing `packages/cli/src` or `cli/src/`.
 *   L5       the one exemption to (c): the doors, which by L2 pull in nothing
 *            of the CLI composition.
 *   L6       what a door loads: the modules `DOORS` lists for it, each through
 *            its imports of values (T-P6-415), and none by a name that only a
 *            run knows. A test file runs again when anything it loads has
 *            changed, so a door loads what its callers use.
 *   L7       a test file of `packages/<p>/test` with `<p>` other than `cli`
 *            starts Lean through `start.ts`: nothing it loads, at any distance,
 *            is the watchdog of the module, except in the files of
 *            `WATCHED_TESTS`. The files under `tests/` are not covered: they
 *            test the scripts, which use `index.ts`. Nor is an `import()` of a
 *            computed name, with which many tests load the fixture they run.
 *
 *   L8       a test of these packages that can start Lean, or one under `tests/`
 *            that imports `lean-probe.ts`, does not ask for "not 0" or for 1
 *            alone. That Lean rejects a text is said with `expectRejected`
 *            (`packages/translate/test/support/rejected.ts`), which asks for the
 *            error: a module that is not there gives "not 0" too (T-P6-428).
 *            The code is read by its name, `status` or `exit`: one that is
 *            copied to another name first is not seen.
 *
 * L6, L7 and L8 use TypeScript's parser (`lib/module-loads.mjs`), and a file with a
 * syntax error stops them; the other
 * rules read patterns in the text.
 *
 * Scans the tracked and untracked-but-not-ignored `.ts/.mts/.mjs/.js/.cjs`
 * files (markdown is documentation and is not scanned). Exit 1 lists each
 * violation as `file:line: reason`; a tree without a source file is red too.
 *
 * Usage: node scripts/check-lean-seam.mjs [--root <dir>]   (--root walks <dir>)
 */
import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { loadsStarter, STARTERS } from "./lib/command-starters.mjs"
import { bareFailures, loadedBy } from "./lib/module-loads.mjs"

const MODULE_DIR = "packages/cli/src/lean"
const MODULE_DOOR = `${MODULE_DIR}/index.ts`
/** The doors of the module, and what each may load. A longer list makes more tests run again after a change: 270 test files load
 * `start.ts`, about 70 `index.ts`, about 25 `judge.ts` (T-P6-415). */
export const DOORS = new Map([
  ["index.ts", ["adapter.ts", "build-lock.ts", "built.ts", "carry.ts", "diagnostics.ts", "discovery.ts", "helper-watch.ts", "inspect.ts", "judge-build.ts", "kept-library.ts", "lakefile.ts", "own-library.ts", "repository-built.ts", "settled.ts", "toolchain.ts", "version.ts", "wall.ts", "workspace.ts"]],
  ["start.ts", ["adapter.ts", "build-lock.ts", "diagnostics.ts", "discovery.ts", "lakefile.ts"]],
  ["judge.ts", ["answers.ts", "audit.ts", "built.ts", "compiled.ts", "inspect.ts", "introspect.ts", "judge-build.ts", "judge-built.ts", "judge-library.ts", "kernel-audit.ts", "lakefile.ts", "lookalikes-table.ts", "lookalikes.ts", "never.ts", "says-nothing.ts", "settled.ts", "shown.ts", "source-scan.ts", "verdict.ts", "version.ts", "visible.ts"]],
  ["recording.ts", ["inspect.ts", "recorded.ts", "scenario.ts"]],
  ["package-copy.ts", ["lakefile.ts", "proof-build.ts", "workspace.ts"]],
  ["walled-build.ts", ["build-store.ts", "built.ts", "kept-library.ts", "lakefile.ts", "settled.ts", "workspace.ts"]],
])
const WATCHDOG = `${MODULE_DIR}/helper-watch.ts`
/** The test files of the other packages that load the watchdog, with what they need it for. */
export const WATCHED_TESTS = new Map([
  ["packages/drt/test/clock-reads.test.ts", "an oracle that stays, in a workspace of its own"],
  ["packages/drt/test/date-zones.test.ts", "an oracle that stays, in a workspace of its own"],
  ["packages/drt/test/mutation.test.ts", "the scripts of the mutation run"],
  ["packages/drt/test/zone-window.test.ts", "an oracle that stays, in a workspace of its own"],
])
/** The helper that says which error a rejected text has. */
const REJECTED = "packages/translate/test/support/rejected.ts"
const SOURCE = /\.(?:ts|mts|mjs|js|cjs)$/

/** Files that still spell a lake path or spawn lake themselves. Each entry
 * names the task that removes it; the list only shrinks; after T-PIPE-06 it holds the legacy `src/` alone (P7). A `/`-terminated entry is a directory prefix. */
export const EXEMPT_UNTIL = new Map([
  ["src/", "P7 (the legacy src/ is deleted at P7)"],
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
const STARTER = `(?:${STARTERS.join("|")})`
const SPAWN_LAKE = new RegExp(`\\b${STARTER}\\s*\\(\\s*["'\`](?:lake|lean)(?=[\\s"'\`])`, "g")

/** A spawn whose command is a variable or call named for lake/lean (`spawnSync(LAKE, …)`, a spawn of `lake.path`, of
 * `lakeBin` or of the `.path` of `resolveLake()`): the same private adapter spelled without the literal name. Scanned
 * in every file outside the module, `packages/`, `scripts/`, `spec/scripts/` and `tests/` alike (T-PIPE-11). */
const SPAWN_LAKE_VAR = new RegExp(`\\b(?:${STARTERS.filter((name) => name !== "exec").join("|")})\\s*\\(\\s*([A-Za-z_$][\\w$.]*(?:\\(\\s*\\))?[\\w$.]*)\\s*[,)]`, "g")
const LAKE_NAME = /\blake|lake\b|\blean\b/i

/** Spellings the two scans above cannot see by name (T-PIPE-06 review; in every file outside the module since
 * T-PIPE-12): an aliased import of a
 * spawn function (`import { spawnSync as run }`), `execa`/`Bun.spawn`, a literal `"lake"`/`"lean"` as the first
 * argument of a call in a file that reaches `child_process` or the helper of the tests, and the resolved binary's `.path`
 * leaving the module (`resolveLake().path`, which is the only other way to hold the binary). A path built from the
 * `lean/` directory (`path.join("lean", …)`, {@link PATH_BUILDER}) is not a command. */
const SPAWN_IMPORT_ALIAS = new RegExp(`\\b${STARTER}\\s+as\\s+([A-Za-z_$][\\w$]*)`, "g")
const OTHER_SPAWNERS = /\b(?:execa|execaSync|execaCommand|Bun\.spawn|Bun\.spawnSync)\s*\(\s*\[?\s*([^,)\]]*)/g
const LITERAL_FIRST = /([\w$.]*[\w$])\s*\(\s*["'`](?:lake|lean)["'`]\s*,/g
const PATH_BUILDER = /^(?:path\.)?(?:join|resolve)$/
const LAKE_PATH_LEAK = /\bresolveLake\s*\([^)]*\)\s*\.\s*path\b/g
const OTHER_MODULES = /child_process|\bexeca\b|\bBun\.spawn/
const reachesSpawn = (text) => loadsStarter(text) || OTHER_MODULES.test(text)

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
        if (ELAN_PATH.test(l)) violations.push(`${file}:${i + 1}: L1 spells an elan installation path; use resolveLake() from ${MODULE_DOOR}`)
      })
      for (const m of text.matchAll(SPAWN_LAKE)) {
        violations.push(`${file}:${lineOf(text, m.index)}: L1 spawns \`${m[0].split("(")[1].trim().slice(1)}\` by name; go through the LeanToolchain port in ${MODULE_DOOR}`)
      }
    }
    if (!inside && !isExempt(file)) {
      for (const m of text.matchAll(SPAWN_LAKE_VAR)) {
        if (LAKE_NAME.test(m[1])) violations.push(`${file}:${lineOf(text, m.index)}: L1 spawns \`${m[1]}\` (the lake/lean binary); go through the LeanToolchain port in ${MODULE_DOOR}`)
      }
    }
    if (!inside && !isExempt(file)) {
      const L1 = (index, what) => violations.push(`${file}:${lineOf(text, index)}: L1 ${what}; go through the LeanToolchain port in ${MODULE_DOOR}`)
      for (const alias of text.matchAll(SPAWN_IMPORT_ALIAS)) {
        const re = new RegExp(`\\b${alias[1].replace(/\$/g, "\\$")}\\s*\\(\\s*\\[?\\s*([^,)\\]]*)`, "g")
        for (const m of text.matchAll(re)) if (LAKE_NAME.test(m[1]) || /^["'`](?:lake|lean)\b/.test(m[1].trim())) L1(m.index, `spawns \`${m[1].trim()}\` through the alias \`${alias[1]}\``)
      }
      for (const m of text.matchAll(OTHER_SPAWNERS)) if (LAKE_NAME.test(m[1])) L1(m.index, `spawns \`${m[1].trim()}\` (the lake/lean binary)`)
      if (reachesSpawn(text)) for (const m of text.matchAll(LITERAL_FIRST)) if (!PATH_BUILDER.test(m[1])) L1(m.index, "passes the literal lake/lean as a command")
      for (const m of text.matchAll(LAKE_PATH_LEAK)) L1(m.index, "takes the resolved lake binary's `.path` out of the module")
    }
    for (const { spec, line } of specifiers(text)) {
      const relative = spec.startsWith(".")
      const target = relative ? path.resolve(path.dirname(abs), spec) : null
      const hitsModule = target !== null && (target === leanDir || target.startsWith(`${leanDir}${path.sep}`))
      if (file.startsWith(`${MODULE_DIR}/`)) {
        if (spec.startsWith("node:")) continue
        if (!relative) violations.push(`${file}:${line}: L2 imports "${spec}"; the Lean module imports node: built-ins and its own files only`)
        else if (!hitsModule) violations.push(`${file}:${line}: L2 imports "${spec}", outside ${MODULE_DIR}/; the Lean module is a leaf`)
        continue
      }
      if (!hitsModule) {
        // Rule (c): the module's own door is the one allowed way in (L5); a path into any other cli source is not.
        const resolved = target === null ? null : path.relative(root, target).split(path.sep).join("/")
        if (isForeignTest(file) && (CLI_SOURCE.test(spec) || (resolved !== null && resolved.startsWith("packages/cli/src/")))) {
          violations.push(`${file}:${line}: L5 imports "${spec}"; a test outside packages/cli must not import packages/cli/src, except the doors of ${MODULE_DIR} (rule (c))`)
        }
        continue
      }
      if (!inside && !mayImport(file)) violations.push(`${file}:${line}: L4 imports the Lean module; only packages/cli/src, packages/*/test, scripts, spec/scripts and tests may`)
      if (!inside && !DOORS.has(`${path.relative(leanDir, target).split(path.sep).join("/").replace(/\.ts$/, "")}.ts`)) {
        violations.push(`${file}:${line}: L3 imports "${spec}" directly (behind the door); use one of ${[...DOORS.keys()].join(", ")} of ${MODULE_DIR}`)
      }
    }
  }
  return [...violations, ...loadedTooMuch(root, files)]
}

/** A file under `tests/` that asks Lean through the probe of the translator's tests. */
const usesProbe = (root, file) => file.startsWith("tests/") && SOURCE.test(file) && existsSync(path.join(root, file)) && /\bfrom\s*["'][^"']*\/lean-probe\.ts["']/.test(readFileSync(path.join(root, file), "utf8"))

/** L6, L7 and L8, over what each file loads when it runs. */
function loadedTooMuch(root, files) {
  const door = (name) => `${MODULE_DIR}/${name}`
  const tests = files.filter((name) => isForeignTest(name) && name.endsWith(".test.ts"))
  const codes = new Map()
  const loads = loadedBy(root, [...[...DOORS.keys()].map(door), ...files.filter((name) => (isForeignTest(name) || usesProbe(root, name)) && /\.[cm]?[jt]s$/.test(name) && !name.includes("/fixtures/"))], (file, source) => {
    const places = bareFailures(source)
    if (places.length > 0) codes.set(file, places.map((at) => source.text.slice(0, at).split("\n").length))
  })
  const violations = []
  for (const [name, allowed] of DOORS) {
    const { files: all, computed } = loads.get(door(name))
    const loaded = [...all].map((file) => path.posix.relative(MODULE_DIR, file)).filter((file) => file !== name)
    for (const at of computed) violations.push(`${at}: L6 loads a module whose name only a run knows, so nobody can say what ${name} loads; write the name as a text`)
    for (const file of loaded.filter((one) => !allowed.includes(one))) violations.push(`${door(name)}: L6 loads ${file}; every test that uses this door would run again after a change of it`)
    if (existsSync(path.join(root, door(name)))) for (const file of allowed.filter((one) => !loaded.includes(one))) violations.push(`${door(name)}: L6 does not load ${file} any more; take it off the list in DOORS`)
  }
  for (const file of tests) {
    const watched = loads.get(file).files.has(WATCHDOG)
    if (watched && !WATCHED_TESTS.has(file)) violations.push(`${file}: L7 loads ${WATCHDOG}, so it runs again after each change of it; start Lean through ${MODULE_DIR}/start.ts`)
    if (!watched && WATCHED_TESTS.has(file)) violations.push(`${file}: L7 does not load ${WATCHDOG} any more; take it off WATCHED_TESTS`)
  }
  for (const [file, lines] of codes) {
    if (!(isForeignTest(file) || usesProbe(root, file)) || file === REJECTED || ![...loads.get(file).files].some((one) => one === door("start.ts") || one === MODULE_DOOR)) continue
    for (const line of lines) violations.push(`${file}:${line}: L8 asks only that the exit code is not 0; a missing module or a wrong path gives that too, so say which error Lean gives, with expectRejected of ${REJECTED}`)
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
  const looked = files.filter((f) => SOURCE.test(f)).length
  if (looked === 0) {
    console.error(`check-lean-seam: ${root} holds no source file, so nothing was looked at`)
    return 1
  }
  const violations = findViolations(root, files)
  if (violations.length === 0) {
    console.log(`check-lean-seam: ok (${looked} source files; ${EXEMPT_UNTIL.size} frozen exemptions)`)
    return 0
  }
  for (const v of violations) console.error(`check-lean-seam: ${v}`)
  console.error(`check-lean-seam: ${violations.length} violation(s)`)
  return 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2))
