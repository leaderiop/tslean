// Vitest config for the mutation gate (T-P2-16), read by stryker.config.mjs through the vitest runner.
//
// The repository's vitest.config.ts is a three-project workspace over every package; Stryker's `vitest.dir` does not
// narrow a projects config, so a mutant of one package would be judged against the whole repository. This config is
// one flat project over packages/<TSL_STRYKER_PACKAGE>/test/**, with the repository's unit timeouts, and without the
// SPAWNING_TESTS files (they start lean, lake or the CLI: seconds per test, which a per-mutant re-run cannot afford;
// the mutants only they would kill show up as survivors, never as a false kill).
//
// T-P2-68: the exception is `leanProbeOnlyTests`, the spawning files whose only process start is the Lean probe
// (packages/translate/test/support/lean-probe.ts). The mutation run keeps them with TSL_LEAN_PROBE=skip: the probe then
// reports each test that would compile with Lean as skipped (never passed), so the text assertions before it count.
//
// Stryker runs only the tests that cover a mutant, against a time budget derived from those tests. So this config sets
// no `testNamePattern` (vitest would let it outrank Stryker's per-run filter, see configOf); stryker.setup.vitest.mjs
// skips the source-text tests by name instead.
import { existsSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { configDefaults, defineConfig } from "vitest/config"
import { SPAWNING_TESTS, TIMEOUTS } from "./vitest.config.ts"

const pkg = process.env.TSL_STRYKER_PACKAGE ?? ""
const ROOT = path.dirname(fileURLToPath(import.meta.url))

/** The Lean probe: the one process start a kept file may reach (it honours TSL_LEAN_PROBE=skip). */
export const LEAN_PROBE = "packages/translate/test/support/lean-probe.ts"

// Built from pieces so that this file does not match its own rule (the rule (d) detector of tests/vitest-projects.test.ts).
const CHILD_PROCESS_API = new RegExp(
  [["child", "process"].join("_"), "\\bsp" + "awn(Sync)?\\b", "\\bexec" + "File(Sync)?\\b", "\\bexec" + "Sync\\b", "\\bex" + "eca\\b"].join("|"),
)
const IMPORT = /(?:\bfrom|\bimport|\brequire)\s*\(?\s*["']([^"']+)["']/g
/** `import type … from "…"`: erased before the file runs, so it starts nothing. */
const TYPE_IMPORT = /\bimport\s+type\s[^;"']*?\bfrom\s*["'][^"']+["']/g
const importsOf = (text) => [...text.replace(TYPE_IMPORT, "").matchAll(IMPORT)].map((match) => match[1])

/** The file an import specifier names, relative to the repository root (it may start with `..` for a file outside it): a relative path, or a workspace package (`@ts-lean/<name>[/sub]`)
 * through its package.json `exports`. Anything else (node:, vitest, npm packages) is not followed. */
function resolveImport(from, specifier) {
  if (specifier.startsWith(".")) {
    const base = path.join(path.dirname(from), specifier)
    const candidates = [base, `${base}.ts`, `${base}.mjs`, path.join(base, "index.ts"), `${base.replace(/\.(js|mjs)$/, "")}.ts`]
    return candidates.find((candidate) => existsSync(path.resolve(ROOT, candidate)) && statSync(path.resolve(ROOT, candidate)).isFile())
  }
  const workspace = /^@ts-lean\/([^/]+)(\/.*)?$/.exec(specifier)
  if (workspace === null) return undefined
  const dir = path.join("packages", workspace[1])
  const manifest = path.join(ROOT, dir, "package.json")
  if (!existsSync(manifest)) return undefined
  const target = JSON.parse(readFileSync(manifest, "utf8")).exports?.[`.${workspace[2] ?? ""}`]
  return typeof target === "string" ? path.join(dir, target) : undefined
}

/** What a walk asks of `file`: whether it names a child-process API, and the files that it imports. */
export function look(file) {
  const text = readFileSync(path.resolve(ROOT, file), "utf8")
  const starts = CHILD_PROCESS_API.test(text)
  return { starts, imports: starts ? [] : importsOf(text).map((specifier) => resolveImport(file, specifier)).filter((next) => next !== undefined) }
}

/** Walks `file` (repository-relative or absolute; itself included) through its relative and workspace imports, not into
 * the Lean probe: the first file that names a child-process API (`spawn`), and whether the walk reached the probe (`probe`). */
export function processStarts(start, seen = new Set(), lookAt = look) {
  const file = path.relative(ROOT, path.resolve(ROOT, start))
  if (file === LEAN_PROBE) return { spawn: undefined, probe: true }
  if (seen.has(file)) return { spawn: undefined, probe: false }
  seen.add(file)
  const { starts, imports } = lookAt(file)
  if (starts) return { spawn: file, probe: false }
  let probe = false
  for (const next of imports) {
    const found = processStarts(next, seen, lookAt)
    if (found.spawn !== undefined) return found
    probe ||= found.probe
  }
  return { spawn: undefined, probe }
}

/** A test whose only process start is the Lean probe: it reaches the probe and nothing else that spawns. */
export function isLeanProbeOnly(file, lookAt = look) {
  const found = processStarts(file, new Set(), lookAt)
  return found.probe && found.spawn === undefined
}

/** The SPAWNING_TESTS files of package `name` that the mutation run keeps, with the Lean step skipped (derived, not listed by hand). Only when asked: it looks
 * at all that they import, and a run of one package needs none of the others. They import the same files, so it looks at each once. */
export function leanProbeOnlyTests(name, lookAt = look) {
  const known = new Map()
  const once = (file) => {
    if (!known.has(file)) known.set(file, lookAt(file))
    return known.get(file)
  }
  return SPAWNING_TESTS.filter((file) => file.startsWith(`packages/${name}/`) && isLeanProbeOnly(file, once))
}

/**
 * The packages whose mutation run isolates test files (one worker per file). Empty since T-P2-103: Stryker's vitest
 * setup file used to store the worker's whole coverage map in each file's meta, so in one shared worker
 * (`isolate: false`) the run held a copy per file of a map that grows with every file (translate's dry run ran out of
 * heap twice, T-P2-68; front's passed 14 GB, T-P2-102). The pnpm patch patches/@stryker-mutator__vitest-runner@10.1.1.patch
 * (registered in package.json `pnpm.patchedDependencies`) stores only each file's own coverage. Removing isolation was
 * accepted on identical mutant statuses, compared by mutant key over one complete area per package at one commit
 * (.reports/tsl/mutation-cost/coverage-copy-fix.md). That comparison is re-run on every Stryker bump, before the patch
 * moves to the new version (tests/stryker-coverage-copy.test.ts fails while the patch names another version).
 */
export const ISOLATED_PACKAGES = []

/**
 * What the mutation run of `name` excludes, which environment it sets and whether it isolates test files: every
 * spawning file but the package's Lean-probe-only ones; when it keeps any, TSL_LEAN_PROBE=skip. Isolation: ISOLATED_PACKAGES.
 */
export function mutationRunOf(name) {
  const kept = leanProbeOnlyTests(name)
  const keeps = kept.length > 0
  return { exclude: SPAWNING_TESTS.filter((file) => !kept.includes(file)), env: keeps ? { TSL_LEAN_PROBE: "skip" } : {}, isolate: ISOLATED_PACKAGES.includes(name) }
}

/**
 * Tests that read a package's own source text (an import or call-site scan, a "defined once" rule, a listed-site
 * register). In the sandbox that text is Stryker's instrumented copy, so they fail the dry run; and since every
 * mutant of a file shares one instrumented text, they could not tell mutants apart anyway. They stay in
 * `npx vitest run packages/<pkg>`; only the mutation run leaves them out, by full name ("describe > test").
 * TSL_STRYKER_SKIP_FILE (a JSON array of extra names) is for re-deriving this list after a test is added.
 */
export const SOURCE_TEXT_TESTS = JSON.parse(readFileSync(new URL("./stryker.config.skip.json", import.meta.url), "utf8"))

const extra = process.env.TSL_STRYKER_SKIP_FILE ? JSON.parse(readFileSync(process.env.TSL_STRYKER_SKIP_FILE, "utf8")) : []

/** The setup file that reports the SOURCE_TEXT_TESTS skipped, and the variable that carries their names to it. */
export const SKIP_SETUP = "stryker.setup.vitest.mjs"
export const SKIP_TESTS_ENV = "TSL_STRYKER_SKIP_TESTS"

/**
 * The vitest config of the mutation run of package `name` (the default export is the one of TSL_STRYKER_PACKAGE).
 * It sets no `testNamePattern`: vitest copies a config's own pattern into its global override, which outranks the one
 * Stryker sets on the project for each mutant run. Every test of each covering file then ran, against a time budget
 * Stryker derives from the covering tests only: Timeouts (counted as detected) on mutants no test kills (T-P2-68).
 * The source-text tests are skipped by name in SKIP_SETUP instead.
 */
export function configOf(name) {
  const run = mutationRunOf(name)
  const skipped = [...(SOURCE_TEXT_TESTS[name] ?? []), ...extra]
  return defineConfig({
    test: {
      include: [`packages/${name}/test/**/*.test.ts`],
      exclude: [...configDefaults.exclude, ...run.exclude],
      env: { ...run.env, [SKIP_TESTS_ENV]: JSON.stringify(skipped) },
      setupFiles: [path.join(ROOT, SKIP_SETUP)],
      isolate: run.isolate,
      pool: "threads",
      ...TIMEOUTS.unit,
    },
  })
}

export default configOf(pkg)
