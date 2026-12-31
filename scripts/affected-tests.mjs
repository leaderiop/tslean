/**
 * Which tests does a change of a script reach? For its author, before the review (T-P6-551, PROTOCOL §7).
 *
 *   node scripts/affected-tests.mjs [--run [--all]] [<file>...]
 *
 * The files are those that the branch and the worktree change against `main`, when none is named. It answers for those in scripts/ and tests/, and
 * for the helpers in a package's test/support/. For the source of a package §7 asks for the whole suite.
 *
 * For each file it prints two lists. The first holds the tests that name the file, or a helper in a support folder that names it: `--run` runs these,
 * the changed test files, the few that read the whole of scripts/, and the one that knows which tests can start a process. The second holds the tests that reach it only through another script: the gate runs
 * them (`script-tests`), and `--run --all` does. When a file has no test in the first list, `--run` runs its second one. The run is the one of the gate, in the heavy queue, with the records of the full check.
 *
 * It goes by the names that stand in the code, so it also sees a test that starts a script as a program or copies it, where no import says so.
 * What it does not see: a name that is put together from pieces, and a test that reads a folder and does not say which file it means.
 */
import { execFileSync, spawnSync } from "node:child_process"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { namesInCode, READ_THE_FOLDER, runnable, testsThatName, whyNoTest, withKnownFailures } from "./lib/gate-rules.mjs"

const isHelper = (file) => /^(?:tests|packages\/[^/]+\/test)\/support\//.test(file)
/** Whether each test file stands in the right project of vitest: a new test, or a script that starts a process now, needs a line in vitest.config.ts. */
const LISTS_THE_TESTS = "tests/vitest-projects.test.ts"
const isTest = (file) => file.endsWith(".test.ts")

/** Of the changed files: those it answers for, the changed tests, and what it says nothing about. */
export function sorted(files) {
  const tests = files.filter(isTest)
  const rest = files.filter((file) => !isTest(file) && !/^\.(?:plan|tasks)\//.test(file))
  const known = rest.filter((file) => /^(?:scripts|tests)\//.test(file) || isHelper(file))
  return { tests, known, other: rest.filter((file) => !known.includes(file)) }
}

/** The tests of one file: `near` name it, or a helper that does; `far` reach it through another script. Who asks about several hands `code` over. */
export function readersOf(file, code = namesInCode()) {
  const near = testsThatName([file], isHelper, code)
  return { near, far: testsThatName([file], undefined, code).filter((test) => !near.includes(test)) }
}

function changed() {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).split("\0").filter(Boolean)
  const base = execFileSync("git", ["merge-base", "main", "HEAD"], { encoding: "utf8" }).trim()
  return [...new Set([...git("diff", "--name-only", "--no-renames", "-z", base), ...git("ls-files", "--others", "--exclude-standard", "-z")])].sort()
}

/** What to say of these changed files, and the test files to run. */
export function answer(changes, all = false) {
  const { tests, known, other } = sorted(changes)
  const [near, far, lines, asked] = [new Set(tests), new Set(), [], []]
  const code = known.length > 0 ? namesInCode() : undefined
  for (const file of known) {
    const readers = readersOf(file, code)
    lines.push(file)
    if (readers.near.length + readers.far.length === 0) lines.push(whyNoTest(file) === null ? "  NO TEST NAMES IT: none looks at it, or its name is put together from pieces" : `  no test names it, and none has to: ${whyNoTest(file)}`)
    if (readers.near.length > 0) lines.push(`  ${readers.near.length} name it: ${readers.near.join(" ")}`)
    if (readers.far.length > 0) lines.push(`  ${readers.far.length} reach it through another script${readers.near.length === 0 ? ", and none names it, so these are run" : ""}: ${readers.far.join(" ")}`)
    // Green has to mean that something looked at the change.
    const run = readers.near.length > 0 ? readers.near : readers.far
    asked.push([file, run.length])
    for (const test of run) near.add(test)
    for (const test of readers.far) far.add(test)
  }
  if (tests.length > 0) lines.push(`changed tests: ${tests.join(" ")}`)
  if (other.length > 0) lines.push(`not answered here (the suites of the packages, PROTOCOL §7, and the gate): ${other.join(" ")}`)
  const wanted = [...new Set([...near, ...(all ? far : []), ...(known.length > 0 ? READ_THE_FOLDER : []), ...(known.length + tests.length > 0 ? [LISTS_THE_TESTS] : [])])]
  const files = runnable(wanted).sort()
  const left = wanted.filter((file) => !files.includes(file))
  if (left.length > 0) lines.push(`left out, gone or not run by this profile (D-21): ${left.join(" ")}`)
  const most = asked.sort(([, a], [, b]) => b - a)[0]
  if (most !== undefined && most[1] > 40) lines.push(`most are for ${most[0]}: ${most[1]}`)
  lines.push(`affected-tests: ${files.length} test file(s)${all ? "" : `; ${[...far].filter((file) => !near.has(file)).length} more through another script are left to the gate (--all)`}`)
  return { lines, files }
}

/** Runs the test files as the gate does, and gives the exit code: 4 when there is none, which is no green result. */
export function run(files, start = (args) => spawnSync(process.execPath, args, { stdio: "inherit", env: { ...process.env, TSL_PARTIAL_OK: "1" } }).status ?? 1) {
  if (files.length > 0) return start(["scripts/run-check.mjs", "--tests-only", ...withKnownFailures(files)])
  console.log("affected-tests: NOTHING RAN: no test file is asked for. This is no green result (exit code 4)")
  return 4
}

function main(args) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { run: { type: "boolean", default: false }, all: { type: "boolean", default: false } } })
  process.chdir(execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim())
  const { lines, files } = answer(positionals.length > 0 ? positionals.map((file) => path.posix.normalize(file)) : changed(), values.all)
  console.log(lines.join("\n"))
  return values.run ? run(files) : 0
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2))
