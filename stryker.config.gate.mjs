// The mutation gate's data and pure rules (T-P2-16, DoD 45). No process is started here: the runner is
// scripts/check-steps/65-mutation.mjs, and tests/mutation-gate.test.ts exercises these rules in-process.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

/** The packages the gate measures, one Stryker run each (stryker.config.mjs reads TSL_STRYKER_PACKAGE). */
export const PACKAGES = ["tsir", "front", "translate"]

/** The DoD 45 threshold: a run whose mutation score is below it fails (Stryker's `thresholds.break`). */
export const BREAK = 80

/** The modes of TSL_MUTATION: unset = consistency only; `pr` = the files a branch changed; `nightly` = every package. */
export const MODES = ["", "pr", "nightly"]

const SOURCE = /^packages\/([a-z]+)\/src\/.+\.ts$/

/**
 * The PR-scoped run's input: the changed paths grouped by measured package, keeping only TypeScript sources of a
 * measured package (no declaration files) that still exist. Order inside a package follows the input.
 */
export function mutatedByPackage(changedPaths, exists = existsSync) {
  const groups = new Map()
  for (const file of changedPaths) {
    const match = SOURCE.exec(file)
    if (match === null || file.endsWith(".d.ts") || !PACKAGES.includes(match[1]) || !exists(file)) continue
    groups.set(match[1], [...(groups.get(match[1]) ?? []), file])
  }
  return groups
}

const testFilesOf = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".test.ts"))
        .map((entry) => path.join(entry.parentPath, entry.name))
    : []

/**
 * The spellings of a test title as a whole string literal: double-quoted, single-quoted or a template literal
 * without substitutions, each with its quote, its backslashes (and, for a template, `${`) escaped.
 */
export function titleLiterals(title) {
  const escaped = (quote) => title.replace(/\\/g, "\\\\").replaceAll(quote, `\\${quote}`)
  return [JSON.stringify(title), `'${escaped("'")}'`, `\`${escaped("`").replaceAll("${", "\\${")}\``]
}

/**
 * Every reason the committed gate data is inconsistent (empty when it is consistent):
 * - stryker.config.skip.json lists exactly the measured packages, each with an array of names;
 * - every skipped test name ("describe > … > test", the exact full name stryker.config.vitest.mjs leaves out) still
 *   names a test of that package: one of the package's test files (`*.test.ts`) contains every segment of the name
 *   as a whole string literal (titleLiterals). A renamed, truncated or deleted test or describe block would otherwise
 *   leave an entry that silently skips nothing.
 *   What is not checked: that the segments nest in that order, or that the literal is a describe/it title.
 */
export function consistencyFailures(root) {
  const failures = []
  const skipFile = path.join(root, "stryker.config.skip.json")
  if (!existsSync(skipFile)) return ["stryker.config.skip.json is missing"]
  let skip
  try {
    skip = JSON.parse(readFileSync(skipFile, "utf8"))
  } catch (error) {
    return [`stryker.config.skip.json does not parse: ${error.message}`]
  }
  const keys = Object.keys(skip).sort()
  if (JSON.stringify(keys) !== JSON.stringify([...PACKAGES].sort())) {
    failures.push(`stryker.config.skip.json lists ${keys.join(", ") || "no package"}; expected exactly ${PACKAGES.join(", ")}`)
  }
  for (const pkg of PACKAGES) {
    const names = skip[pkg]
    if (names === undefined) continue
    if (!Array.isArray(names) || names.some((name) => typeof name !== "string")) {
      failures.push(`stryker.config.skip.json: ${pkg} is not an array of test names`)
      continue
    }
    const texts = testFilesOf(path.join(root, "packages", pkg, "test")).map((file) => readFileSync(file, "utf8"))
    for (const name of names) {
      const segments = name.split(" > ").map(titleLiterals)
      const defines = (text) => segments.every((spellings) => spellings.some((spelling) => text.includes(spelling)))
      if (!texts.some(defines)) failures.push(`stryker.config.skip.json: ${pkg} skips "${name}", which no test of packages/${pkg}/test defines`)
    }
  }
  return failures
}
