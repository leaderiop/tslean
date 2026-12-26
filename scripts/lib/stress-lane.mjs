/**
 * The lane of the stress tests (T-P6-376): the list of their files, and which changes have to wait for them.
 *
 *   node scripts/lib/stress-lane.mjs [<base>]     may the working tree merge on the first part alone? (base: main)
 *
 * The sweeps, the contained-panic tests and the scale tests take more than half of the time of the front suite. They are
 * a vitest project of their own (`stress`, vitest.config.ts), so a full check runs all of them as before, and the suite of
 * the pre-merge gate can run in two parts with two results: `node scripts/heavy.mjs --kind suite --part first|stress`.
 * PROTOCOL §9.2 rule 3 says when a merge waits for both.
 *
 * What a change does to a sweep cannot be read from its import graph: the sweeps extract whole programs, so every module of
 * the front end is reachable. `waitsForStress` asks instead whether the change touches what they AIM at, and answers "wait"
 * where it cannot tell. The second part runs for every change, so a wrong "do not wait" shows minutes after the merge.
 */
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

export const STRESS_TESTS = [
  "packages/cli/test/scale-bound.test.ts",
  "packages/front/test/catch-panic-not-defect.test.ts",
  "packages/front/test/internal-error-sweep.test.ts",
  "packages/front/test/lower-panic-classes.test.ts",
  "packages/front/test/lower-panic-fixtures.test.ts",
  "packages/front/test/lower-panic-queries.test.ts",
  "packages/front/test/lower-panic.test.ts",
  "packages/front/test/panic-survivors.test.ts",
  "packages/front/test/scale-sweep.test.ts",
  "packages/translate/test/emission-throw-sweep.test.ts",
  "packages/translate/test/scale-translate.test.ts",
]

export const PARTS = ["first", "stress"]
/** The vitest argument that selects a part. The two parts are complements: a test file is in exactly one of them. */
export const partArgument = (part) => (part === "stress" ? "--project=stress" : "--project=!stress")
/** The packages with a stress test: only their suites have two parts. */
export const STRESS_PACKAGES = [...new Set(STRESS_TESTS.map((file) => file.split("/").slice(0, 2).join("/")))]

/** What decides how any test runs: the test runner, the installed packages, the compiler options. A fixture has files of the same names. */
const RUNS_THE_TESTS = /^(?:vitest\.config\.ts|pnpm-lock\.yaml|pnpm-workspace\.yaml|patches\/.*|(?:packages\/[^/]+\/)?(?:package|tsconfig[^/]*)\.json|scripts\/test-time-budgets\.json|scripts\/lib\/(?:stress-lane|check-profile)\.mjs)$/
/** A row of a list of test files (SPAWNING_TESTS): a new test file says nothing about the others. */
const TEST_ROW = /^\s*(?:"(?:packages\/[^/]+\/test|tests)\/[^"]+\.test\.ts",\s*)?(?:\/\/.*)?$/
/** What the stress tests judge as a whole: the contained reads, the bound of the nesting, the flow walk, and the ownership analyses, which do nothing but refuse. */
export const JUDGED = ["packages/front/src/tsapi.ts", "packages/front/src/nesting.ts", "packages/front/src/ownership/", "packages/tsir/src/flows.ts"]
/** A read of the checker, its containment, or what is done with a fault: every line the panic sweeps key, wrap or fault. */
const FAULT_LINE = /\badapter\??\.\w+|\bcertain\(|\bcatch\b|CheckerPanic|\bshape\.(?:parameters|typeParameters|rest|returnType)\b|\bsignatureShape\(|\btypeFacts\(|\.has\("(?:tuple|array)"\)/
/** A refusal: the sweeps pin which declarations of their programs are refused, and with which code. */
const REFUSAL_LINE = /\bTSL-E\d{3}\b|\brefuse\w*\(|\bRefused\b/
const COMMENT_LINE = /^\s*(?:\/\/|\/?\*)/

/** The relative imports of a source text. */
const importsOf = (text) => [...text.matchAll(/\bfrom\s+"(\.[^"]+)"/g)].map((match) => match[1])

/** `{ tests, text }`: the stress tests with their own helpers, and the text of all of them. */
export function stressAims(root = process.cwd()) {
  const tests = new Set()
  let text = ""
  const visit = (file) => {
    if (tests.has(file)) return
    tests.add(file)
    const content = readFileSync(path.join(root, file), "utf8")
    text += content
    for (const specifier of importsOf(content)) {
      const target = path.posix.join(path.posix.dirname(file), specifier)
      if (!target.includes("/src/") && existsSync(path.join(root, target))) visit(target)
    }
  }
  for (const file of STRESS_TESTS) visit(file)
  return { tests, text }
}

/**
 * Why a change has to wait for the stress part too, one reason per file; empty when the first part is enough. `changes` has the
 * path of each changed file and its added and removed lines.
 */
export function waitsForStress(changes, aims = stressAims()) {
  return changes.flatMap(({ file, lines }) => {
    const because = (reason) => [`${file}: ${reason}`]
    if (aims.tests.has(file)) return because("a stress test or its helper")
    if (JUDGED.some((place) => file.startsWith(place))) return because("it holds what the stress tests judge")
    if (RUNS_THE_TESTS.test(file)) return file === "vitest.config.ts" && lines.length > 0 && lines.every((line) => TEST_ROW.test(line)) ? [] : because("decides how the tests run")
    const fixture = /^packages\/front\/test\/fixtures\/([^/]+)/.exec(file)?.[1]
    if (fixture !== undefined && new RegExp(`(?<=["/])${fixture.replace(/[.+]/g, "\\$&")}(?=["/])`).test(aims.text)) return because("a fixture a stress test names")
    if (!/^packages\/front\/src\//.test(file)) return []
    const code = lines.filter((text) => !COMMENT_LINE.test(text))
    const line = code.find((text) => FAULT_LINE.test(text))
    if (line !== undefined) return because(`a line that reads the checker or handles its fault: ${line.trim().slice(0, 100)}`)
    const refusal = code.find((text) => REFUSAL_LINE.test(text))
    return refusal === undefined ? [] : because(`a line that refuses: ${refusal.trim().slice(0, 100)}`)
  })
}

/** The files of a `git diff --unified=0 --no-renames` with their added and removed lines. */
export function changesOf(diff) {
  const changes = []
  let inHunk = false
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) {
      // Without renames both names are the same, so the second half of the line is one of them.
      const names = line.slice("diff --git ".length)
      changes.push({ file: names.slice((names.length + 1) / 2 + 2), lines: [] })
      inHunk = false
    } else if (line.startsWith("@@")) inHunk = true
    else if (inHunk && /^[+-]/.test(line)) changes.at(-1).lines.push(line.slice(1))
  }
  return changes
}

if (import.meta.main) {
  const git = (...args) => {
    const result = spawnSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 })
    if (result.status !== 0) {
      console.error(`stress-lane: git ${args.join(" ")} failed: ${result.stderr}`)
      process.exit(2)
    }
    return result.stdout
  }
  process.chdir(git("rev-parse", "--show-toplevel").trimEnd())
  const base = git("merge-base", process.argv[2] ?? "main", "HEAD").trimEnd()
  const untracked = git("ls-files", "--others", "--exclude-standard", "-z").split("\0").filter((file) => file !== "")
  const changes = [
    ...changesOf(git("-c", "core.quotePath=false", "diff", "--unified=0", "--no-renames", "--no-ext-diff", "--no-color", "--src-prefix=a/", "--dst-prefix=b/", base)),
    ...untracked.map((file) => ({ file, lines: readFileSync(file, "utf8").split("\n") })),
  ]
  const reasons = waitsForStress(changes)
  console.log(reasons.length === 0
    ? `stress-lane: FIRST PART: ${changes.length} changed files, none of them something the stress tests aim at. Merge when the first part is green; the stress part still has to run.`
    : `stress-lane: BOTH PARTS: wait for the stress part before the merge.\n${reasons.map((reason) => `  ${reason}`).join("\n")}`)
  process.exit(reasons.length === 0 ? 0 : 3)
}
