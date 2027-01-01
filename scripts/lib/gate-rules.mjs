/**
 * What a merge waits for (T-P6-385, PROTOCOL §9.2 rule 3): one table, and the two questions `scripts/gate.mjs` asks it.
 *
 * A row is one check:
 *
 * - `when`: the changed paths that ask for it. `ALWAYS`: every change does.
 * - `reads`: what else can change its result. A green result stays good until a path of `when` or `reads` changes, so this list
 *   may be too long, never too short. A suite names no list:
 *   any change of code starts it again, and T-P6-375 runs only its test files whose inputs changed.
 * - `run`: its commands, or a function that makes them of `{ paths, tasks, everything }`: the paths are those that asked for it, and
 *   `everything` says that one no row knows asked for all.
 * - `first`: a check of seconds. These run before all others, and a red one stops the gate.
 * - `last`: it judges what the others have written down, so it runs after them, when all are green (T-P6-494).
 * - `early`: the command that asks a `last` check of the records written since a time, after each suite (T-P6-595). Red there is red at the end, and ends no other check; green there is no result.
 * - `leads`: whoever prepares a round runs it ahead (`gate.mjs --prepare`), and the gate takes that. Without it, it goes before the other checks of minutes, for it is dear and red more often (T-P6-794).
 * - `seconds`: how long its commands took on a busy machine, without the wait in the queue (2026-12-27; those of minutes 2026-12-30, with every
 *   test file run and 4 at a time). The order of the checks, nothing else.
 * - `within`: another check that contains this one, so it does not run beside it.
 * - `builds`: it starts Lean, so the libraries are built first (`lean-build`).
 * - `compiles`: it builds what `lean-build` leaves out: `TsLean.Tests`, `EffectLean`, or whatever a changed step builds. Two builds of one
 *   worktree wait for each other (T-P6-422), so these run one after the other. The others with `builds` find everything built and do not wait.
 * - `why`: the reason, with the red `main` that taught it.
 *
 * A pattern is a path. `*` stands for a part of one name, and a `/` at the end for everything in that folder.
 * A PATH THAT NO ROW KNOWS ASKS FOR EVERY CHECK. So a file that decides how everything runs has no row, on purpose: the lockfile, a
 * `package.json`, a `tsconfig`, `vitest.config.ts` (but see `CONFIG_ROWS`), `lakefile.toml`, `lean-toolchain`, `patches/`. And the corpus: 98 test
 * files and most check-steps read `fixtures/apps/`. The other data files have `DATA_READERS`.
 *
 * `main` turned red by a merge that this table let pass: a row is missing. Add it, and the change to tests/gate-table.test.ts.
 */
import { existsSync, globSync, readFileSync } from "node:fs"
import path from "node:path"
import { checkProfile, excludedTests } from "./check-profile.mjs"
import { MADE_BY_STEP, QUEUED_GENERATORS } from "./generators.mjs"
import { FIGURE_DOCUMENTS, FIGURE_FILE } from "./qadi-figure.mjs"
import { STRESS_TESTS } from "./stress-lane.mjs"

/** The TSIR of the corpus programs. */
const GOLDENS = "fixtures/golden/tsir/"
/** The goldens of the first extractor, beside those in tsir/. */
const FIRST_GOLDENS = ["elir.json", "map.json", "lean"].map((kind) => `fixtures/golden/*.${kind}`)

export const ALWAYS = Symbol("every change")
/** Everything but the documents of the plan. */
export const CODE = Symbol("everything outside the plan")
/** The plan, and the table of the changes, which each landing writes with the trackers (T-P6-453): neither is code that main gained. */
export const isPlan = (file) => /^\.(?:plan|tasks)\//.test(file) || file === "spec/CHANGES.md"

/** `vitest.config.ts` when only rows of its list of test files changed (`waitsForStress` in scripts/lib/stress-lane.mjs): 121 of 184 merges. */
export const CONFIG_ROWS = "vitest.config.ts, rows only"

export { isPlanDocument, PLAN_PATHS } from "./plan-paths.mjs"

const named = (folder, names) => names.trim().split(/\s+/).map((name) => `${folder}/${name}.test.ts`)

/**
 * THE TEST FILES THAT READ A DATA FILE (T-P6-480), from the records of what each of them reads; the check-steps that do are rows of `CHECKS`.
 * `scripts/check-gate-readers.mjs` compares this with the records after every full check, and is red when a reader is missing here.
 */
export const DATA_READERS = [
  [GOLDENS, [
    "features/ts_lean_drt.steps.test.ts",
    ...named("packages/cli/test", "a-defect-is-loud analyze-lean-replay declared-types-report drt drt-gate drt-nothing-compared effect-gate-corpus effect-oracle-drt effect-release-report golden-reader helper-ends lean-toolchain lean-wall lean-wall-reach module-isolation oracle-build oracle-is-what-its-build-made pipeline report-size schema-domain-report verify verify-shipped-again verify-shipped-build"),
    ...named("packages/drt/test", "arbitrary related-values"),
    ...named("packages/front/test", "effect-adapter-golden externals-from-lowered-calls externals-params externals-register port-operation-contract type-order"),
    ...named("packages/smt/test", "names"),
    ...named("packages/translate/test", "a-defect-refuses-one-declaration an-error-in-each-stage effect-data-channel effect-oracle eq-audit lean-names name-capture one-lean-type operations oracle oracle-parity-end-to-end program recursive sourcemap translation typed-walks unknown-questions"),
    ...named("packages/tsir/test", "builtins-ref flows form-migration rest-migration version"),
    ...named("tests", "drt-mutation-fresh drt-mutation-key drt-mutation-survivors id-grammar-callers pipe-12-lean-scripts"),
  ]],
  ["fixtures/DEVIATIONS.md", [...named("packages/cli/test", "declared-types-report effect-release-report lean-wall lean-wall-reach model-stops module-isolation oracle-build schema-domain-report string-or-date-union verify-shipped-again verify-shipped-build"), ...named("tests", "id-grammar-callers")]],
  ...FIRST_GOLDENS.map((pattern) => [pattern, named("features", "authorization.steps idempotent_payment.steps transfer_invariants.steps")]),
  ["fixtures/corpus/", named("tests", "pipe-11-lean-run")],
  ["fixtures/ownership/", named("packages/front/test", "lib-anonymous-param ownership-corpus")],
  ["fixtures/test262/", named("tests", "pipe-11-lean-run")],
  // The foreign projects as they are; their census and their proofs are checks of their own.
  ["fixtures/generality/tempo*/", [...named("packages/front/test", "changed-built-in-package keyed-reads-of-the-project overloaded-functions"), ...named("packages/translate/test", "one-lean-type")]],
  ["fixtures/generality/std-semver*/", [...named("packages/cli/test", "libraries-against-node"), ...named("packages/translate/test", "one-lean-type"), ...named("tests", "generality-proofs-step")]],
  [".reports/tsl/drt/*.json", [...named("tests", "drt-ceilings drt-mutation-fresh drt-mutation-survivors"), ...named("packages/tsir/test", "value")]],
  ...["pr", "ceilings"].map((name) => [`.reports/tsl/drt/${name}.json`, named("packages/cli/test", "drt-gate drt-nothing-compared lean-wall lean-wall-reach model-stops module-isolation oracle-build schema-domain-report verify verify-shipped-again verify-shipped-build")]),
  [".reports/tsl/verify/", named("packages/cli/test", "declaration-levels model-stops theorem-notes-on-screen")],
  ["spec/scripts/", named("tests", "check-dod-table handed-over pipe-11-lean-run random-numbers")],
  ["scripts/", named("tests", "random-numbers")],
  ["stryker.config*", named("tests", "gate-readers long-run-options run-check run-check-known-failures step-lanes stryker-lean-skip test-variables")],
  ["stryker.config.skip.json", named("tests", "stryker-lean-skip")],
  ["stryker.config.vitest.mjs", named("tests", "stryker-lean-skip")],
]
/** The same for files whose readers start no Lean: these checks wait for no build of it. */
export const DOCUMENT_READERS = [
  // Is each configuration of the compiler there a program that compare-outputs sees? Only folders with a rule: a row for all of fixtures/ would take
  // fixtures/apps/ out of those that ask for every check.
  ...["fixtures/analyze-claims/*.json", "fixtures/ownership/*.json"].map((pattern) => [pattern, named("tests", "compare-outputs")]),
  ["fixtures/generality/", [...named("packages/translate/test", "one-lean-type"), ...named("tests", "compare-outputs")]],
  ["Contracts/", named("tests", "contract-command")],
  [".github/", named("tests", "ci-scope nightly-workflow")],
  [".reports/tsl/census/generality/", [...named("tests", "census-against-node census-generality"), ...named("packages/cli/test", "score-definition")]],
  [".reports/tsl/mutation-cost/", named("tests", "test-time-budget")],
  ["spec/README.md", named("tests", "check-step-10-plan-lint")],
  ["spec/process/", named("tests", "check-dod-table")],
  ["spec/subset/", named("tests", "run-check-known-failures")],
  ["docs/unsupported-features.md", named("packages/front/test", "construct-coverage")],
]
/**
 * The tests that read the files of `PLAN_PATHS` in this repository as they are (T-P6-601), so a change of a task or of the protocol alone can make them red: `scripts/plan-checks.mjs` runs
 * them. `scripts/check-gate-readers.mjs` is red when the record of another test says that it read one.
 */
export const PLAN_READERS = named("tests", "check-plan check-step-10-plan-lint lean-canary open-false-statements qadi-figure-guard unsound-programs-open-tasks")

/**
 * The `script:` steps of the full check: their command, whether it starts Lean, and what they read. No record says what a script reads, so
 * this is from their text. What else they read has no rule and asks for everything: src/, fixtures/apps/, fixtures/assumptions/.
 */
export const SCRIPT_STEPS = [
  { command: ["node", "spec/scripts/check-contracts.mjs"], reads: ["Contracts/", ".reports/samples/", "proof/Proof/"] },
  { command: ["node", "spec/scripts/check-source-maps.mjs"], reads: ["fixtures/golden/*.map.json", ".reports/dpg1/", "proof/Proof/"] },
  { command: ["node", "spec/scripts/check-ir-doc.mjs"], reads: ["spec/components/002-effect-ir-v1.md"] },
  { command: ["node", "--experimental-strip-types", "spec/scripts/verification-report.ts", "--validate"], lean: true, reads: ["Contracts/", "fixtures/golden/*.elir.json", "fixtures/golden/*.lean", "proof/Proof/", "lean/EffectLean/"] },
  { command: ["node", "--experimental-strip-types", "spec/scripts/extraction-dashboard.ts"], lean: true, reads: ["fixtures/corpus/", ".reports/data/extraction-dashboard.json", "lean/EffectLean/", "packages/cli/src/lean/", "scripts/lib/lean-run.mjs"] },
].map(({ command, lean = false, reads }) => ({ command, lean, reads: [...reads, command.find((word) => word.startsWith("spec/scripts/"))] }))
const scriptSteps = (lean) => {
  const steps = SCRIPT_STEPS.filter((step) => step.lean === lean)
  return {
    builds: lean, when: [...new Set(steps.flatMap(({ reads }) => reads))], reads: CODE,
    run: ({ paths, everything }) => steps.filter(({ reads }) => everything || paths.some((file) => matchesAny(reads, file))).map(({ command }) => (lean ? queued(command) : command)),
  }
}

/** Steps of the full check that no check here runs, each with the reason. The test of this table goes red for any other (T-P6-480). */
export const ONLY_IN_THE_FULL_CHECK = new Map([
  ["68-test-time-budget", "it judges the times of whole mutation runs, which are deferred (D-21)"],
  ["87-mutation-demo-copy", "a demonstration of the mutation runs in a copy of the repository"],
])
/** Steps that a check here runs under another name. */
export const RUN_UNDER_ANOTHER_NAME = new Map([
  ["73-construct-coverage", "packages/front/test/construct-coverage.test.ts"],
  ["89-unsound-programs", "packages/translate/test/unsound-programs.test.ts"],
  ["gate-readers", "scripts/check-gate-readers.mjs"],
])

/**
 * The tests of long files that judge the other test files, by a list of them (T-P6-494; red 987b2fbe8: tests/run-check). By their names, which
 * tests/gate-table.test.ts looks for. `scripts/check-gate-readers.mjs` is red when a test lists the test files and no check starts it.
 */
export const TEST_LISTERS = new Map([
  ["tests/run-check.test.ts", ["every listed step and test file exists", "is listed, and every listed file does", "pins the local profile"]],
  ["tests/check-plan.test.ts", ["no live text cites it"]],
  ["tests/gate-readers.test.ts", ["each test file is run by a check of the gate"]],
  ["tests/gate-table.test.ts", ["each named test file and check-step is there"]],
  ["tests/stryker-lean-skip.test.ts", ["on the repository: a probe-only translate file is kept"]],
  ["tests/recorded-tsir-shares.test.ts", ["each share has its file, and no file has another share", "each recording is one that is asked for"]],
  ["tests/feature-runners.test.ts", ["each scenario of a feature that has a runner runs in exactly one file"]],
  ["tests/affected-tests.test.ts", ["names the test of each script T-P6-532 changed", "a test that reaches a script only through another one", "a script that no test names, but some reach", "a script that no test names is said to have none"]],
])

/**
 * The tests of long files that rest on the text or the names of sources or tests alone (T-P6-645), by a part of their names: every gate runs them first, in seconds. A whole
 * file of this kind stands in the check `source-readers`. tests/source-rows-guard.test.ts is red for one that no first check runs. Red
 * f493a8ad4 (receiver-mutation) taught it, and a row of packages/front/test/program-config that was red in a gate only after 69 minutes.
 */
export const SOURCE_ROWS = new Map([
  ["tests/suite-record.test.ts", ["changes with the script that computes it"]],
  ["packages/drt/test/handed.test.ts", ["is that of Lean"]],
  ["packages/front/test/receiver-mutation.test.ts", ["is set by no production source"]],
  ["packages/front/test/adapter-effect.test.ts", ["is set by no production source"]],
  ["packages/front/test/ownership-integration.test.ts", ["enforcement has no switch"]],
  ["packages/front/test/program-config.test.ts", ["every file does, but those that say why not"]],
  ["packages/front/test/compiler-options.test.ts", ["names places that exist"]],
  ["packages/front/test/front-hygiene.test.ts", ["lets a constant of a module be because of the type of a value"]],
  ["packages/front/test/lower-panic.test.ts", ["every file of the sweep declares its shard", "each wrap of the walk's lines has exactly one entry"]],
  ["packages/front/test/merged-declaration-outcome.test.ts", ["runs the check on every outcome row before any pass"]],
  ["packages/front/test/messages-name-the-cause.test.ts", ["the texts in the source of the front end"]],
  ["packages/front/test/missing-answers.test.ts", ["lists each query that may be answered by nothing", "asks the checker nothing outside `contain`"]],
  ["packages/front/test/ownership-local.test.ts", ["the local analysis keeps no member list of its own"]],
  ["packages/front/test/panic-survivors.test.ts", ["each query that the analysis wraps in"]],
  ["packages/front/test/silenced-errors.test.ts", ["has a row for each number of the rule"]],
  ["packages/front/test/shown-value.test.ts", ["has an answer for every form of expression that the compiler knows"]],
  ["packages/translate/test/codec-block.test.ts", ["the deleted per-file writers survives in the translator source"]],
  ["packages/translate/test/every-test-is-a-boolean.test.ts", ["no other file writes an"]],
  ["packages/translate/test/funs.test.ts", ["no termination synthesis markers exist in the translator source"]],
  ["packages/translate/test/unknown-questions.test.ts", ["that the translator can write is written for the module", "each arm of a match on the carrier is written for the module"]],
  ["packages/tsir/test/builtins-catalogue.test.ts", ["purity: no file under packages/tsir/src/builtins/"]],
  ["packages/cli/test/pipeline.test.ts", ["imports the front's extraction, and it is the type-valid door", "the door loads the front end when it extracts", "every command that extracts imports extractTypeValid", "extracts type-valid, like verify's step 1", "are written in pipeline/layout.ts only"]],
  ["packages/cli/test/report.test.ts", ["is the limit the spec states, naming the helper"]],
  ["tests/affected-tests.test.ts", ["each script has a test that names or reaches it"]],
  ["tests/check-builtin-ids.test.ts", ["the repository's own non-null divisions stay green", "the residue is pinned", "the lexer misreads that remain are fixed or listed", "every new capability has a red and a green sample", "a missing spec and a missing section are read honestly"]],
  ["tests/check-step-10-plan-lint.test.ts", ["the step has no child-process reference of its own", "the run lib is process-free"]],
  ["tests/check-test-types.test.ts", ["names what its script exports, and nothing else"]],
  ["tests/compare-outputs.test.ts", ["every configuration of the compiler in a fixture directory"]],
  ["tests/drt-mutation-key.test.ts", ["the harness is found by following imports"]],
  ["tests/feature-runners.test.ts", ["refuses a runner that it cannot read"]],
  ["tests/gate-readers.test.ts", ["what the full check runs by a name of its own", "each named reader is a test file, and each row knows a file"]],
  ["tests/gate-table.test.ts", ["each named test file and check-step is there", "a package that is built on another one has its suite in the gate", "itself or in a check-step, has its command in MAKERS", "so has each script that is called a generator", "nothing but the runner writes the record of a check-step", "what a commit of the plan writes is no input of the four steps", "a row chosen by its name is there", "a change of an input a check-step declares asks for that step", "a change of what throws nothing, or of where the model fails", "no tracked data file loses a reader", "no reader of the table is a stress test"]],
  ["tests/generality-proofs-step.test.ts", ["no profile of the check skips the step"]],
  ["tests/handed-over.test.ts", ["a script that calls process.exit hands its lines over"]],
  ["tests/import-reader.test.ts", ["every source of this repository"]],
  ["tests/long-run-options.test.ts", ["names every step of the full check, and runs none"]],
  ["tests/script-limits.test.ts", ["every script that loads a package takes a limit", "every script that installs packages in a worktree"]],
  ["tests/mutation-ledger.test.ts", ["reads a NON_INPUT_PATHS entry"]],
  ["tests/random-numbers.test.ts", ["each draws from", "makes no case, and each file that may write it does"]],
  ["tests/step-lanes.test.ts", ["those that build with Lake have no lane"]],
  ["tests/step-record.test.ts", ["the code that makes the hash", "are these", "every variable its declared code reads is hashed", "every declared path exists, and what the declared code imports is declared"]],
  ["tests/test-variables.test.ts", ["each variable that one of our sources reads"]],
  ["tests/tslean-imports.test.ts", ["loads every file of the library but its tests and examples"]],
])

/** The `-t` of a check that runs single tests by a part of their names. */
export const rowsPattern = (table) => [...new Set([...table.values()].flat())].join("|")

const readersOf = (table) => ({ paths }) => {
  const files = runnable([...new Set(table.filter(([pattern]) => paths.some((file) => matchesAny([pattern], file))).flatMap(([, tests]) => tests))])
  return files.length === 0 ? [] : [queued(kept(...files))]
}

const vitest = (...args) => ["npx", "vitest", "run", ...args]
/** These test files, but for those that were green with every input they have now (T-P6-746). `heavy.mjs` does the same for the command of a whole package. */
const kept = (...files) => ["node", "scripts/test-record.mjs", "run", ...files]
/** With a step that makes committed files itself, `--kept`: a record of it counts, and a red one leaves the new files (T-P6-684). */
const steps = (...names) => ["node", "scripts/run-check.mjs", "--step", ...(names.some((name) => MADE_BY_STEP.has(name)) ? ["--kept"] : []), ...names]
/** In the queue of scripts/heavy.mjs, before the runs that no merge waits for (T-P6-433). `run-check.mjs` takes its own place there. `--wide`: eight test files at a time (T-P6-703),
 * for the suites of minutes. The large files of cli do not meet, their known memory keeps them apart (T-P6-587). */
const queued = (command, ...flags) => ["node", "scripts/heavy.mjs", "--kind", "suite", ...(flags.includes("stress") ? [] : ["--train"]), ...flags, "--", ...command]
/** The command of `run` without its place in the queue, for a process that holds one. */
export const insideSlot = (run) => (run[1] === "scripts/heavy.mjs" ? run.slice(run.indexOf("--") + 1) : run)
const suite = (name, ...flags) => queued(vitest(`packages/${name}`), ...flags)
/** Of these test files, those that are there and that this check profile runs. */
export const runnable = (files) => files.filter((file) => file.endsWith(".test.ts") && existsSync(file) && !excludedTests(checkProfile()).includes(file))

/** `--tests-only` holds the run against the whole list of known failures: without their test files it is never green. */
export const withKnownFailures = (files) => [...new Set([...files, ...JSON.parse(readFileSync("tests/known-failures.json", "utf8")).map(({ id }) => id.split(" > ")[0])])]

/** Each package by name: a new one has no suite in this table yet, so it asks for everything. */
const PACKAGES = ["cli", "drt", "front", "smt", "translate", "tsir"]
const SOURCES = PACKAGES.map((name) => `packages/${name}/src/`)
const FRONT = "packages/front/src/"
const TSIR = "packages/tsir/src/"
const TRANSLATE = "packages/translate/src/"
const CLI = "packages/cli/src/"
/** It starts Lean for the tests of every package. */
const LEAN_RUNNER = "packages/cli/src/lean/"
/**
 * What a check about the corpus reads: the committed TSIR and Lean of the corpus, the library, and the code that runs on them. The source
 * of the front end and of the translator reaches it only through the committed files, and steps 72 and 74 compare those with what that
 * source gives now. So either a committed file changed, and asks for the check, or the check sees what it saw before.
 */
const ON_THE_CORPUS = [CLI, TSIR, "packages/drt/src/", "packages/smt/src/", "lean/"]
const THROUGH_THE_CORPUS = "It sees the source of packages/front and packages/translate only through the committed corpus, which steps 72 and 74 compare with that source."
const LEFT_TO_THE_SENTINEL = "Of a change elsewhere the sentinel runs it, on every check of main, and nothing is pushed before that is green."

/** By it the four long steps leave what they made (T-P6-684). */
const LEFT_FILES = "scripts/lib/left-files.mjs"
const HANDED_OVER = "scripts/lib/handed-over.mjs"
/** What the pipeline runs for a foreign project: a change of it can move the published number of qadi. */
const PIPELINE = [FRONT, TSIR, TRANSLATE, "packages/cli/src/", "lean/TsLean.lean", "lean/TsLean/*.lean", "lean/TsLean/Lib/"]

/** The tests that read what is in scripts/ or how vitest is set up, by name. Every other one names its script. */
export const READ_THE_FOLDER = ["check-dod-table", "longest-first-order", "pipe-11-lean-run"].map((name) => `tests/${name}.test.ts`)

/**
 * The code of the scripts, the helpers and the tests, as `testsThatName` looks at it. Who asks about many files makes it once and hands it to each question (T-P6-755): to read
 * and search it all takes longer than to answer. It is not kept for a caller that did not ask for that, as the files can change between two questions.
 */
export function namesInCode() {
  const codeOf = (files) => new Map(files.map((file) => [file, readFileSync(file, "utf8").replace(/^\s*(?:\/\/|\/?\*).*$/gm, "")]))
  /** Which of these files hold a name. Each name is looked for once, however many scripts reach it. */
  const whoNames = (texts) => {
    const known = new Map()
    return (name) => {
      if (!known.has(name)) known.set(name, [...texts].filter(([, text]) => text.includes(name)).map(([file]) => file))
      return known.get(name)
    }
  }
  // This table names scripts as the commands of its checks, not as something it reads.
  const scripts = codeOf(globSync(["scripts/**/*.{mjs,mts,ts}", "{tests,packages/*/test}/support/**/*.{mjs,mts,ts}"]).filter((file) => !file.endsWith("gate-rules.mjs")))
  const imports = new Map([...scripts].map(([file, text]) => [file, [...text.matchAll(/(?:\bfrom|\bimport|\bimport\()\s*"(\.[^"]+)"/g)].map(([, to]) => path.posix.join(path.posix.dirname(file), to))]))
  return { imports, scriptsWith: whoNames(scripts), testsWith: whoNames(codeOf(globSync(["tests/**/*.test.ts", "packages/*/test/**/*.test.ts"]))) }
}

/**
 * The test files, of every package, that reach one of the changed files of scripts/, tests/ or a package's test/support/: they name it, or
 * one of these that imports it, or one that names one of those in its code. Of the tests with a record (T-P6-375) this misses only those that
 * read the whole repository, or the whole of scripts/ (`READ_THE_FOLDER`).
 *
 * `through`: which of the scripts and helpers may stand between a file and its test. All of them, if it is left out.
 */
export function testsThatName(files, through = () => true, code = namesInCode()) {
  const between = [...code.imports].filter(([file]) => through(file))
  const withImporters = (found) => {
    for (let size = -1; size !== found.size; ) {
      size = found.size
      for (const [file, targets] of between) if (targets.some((target) => found.has(target))) found.add(file)
    }
    return found
  }
  const basenames = (found) => new Set([...found].map((file) => path.basename(file)))
  const own = (file) => (file.startsWith("tests/fixtures/") ? file.split("/").slice(0, 3).join("/") : file)
  const near = basenames(withImporters(new Set(files.map(own))))
  const naming = new Set([...near].flatMap(code.scriptsWith))
  const reached = withImporters(new Set([...files.map(own), ...between.map(([file]) => file).filter((file) => near.has(path.basename(file)) || naming.has(file))]))
  return [...new Set([...basenames(reached)].flatMap(code.testsWith))].sort()
}

const NO_TEST_NEEDED = [
  [/^scripts\/grids\//, "a wrong or lost line changes a committed file (step 49), and Lean checks each `#guard` (step 51)"],
  [/\.d\.mts$/, "tests/script-types.test.ts compares each of these with what its script exports"],
  [/^scripts\/build-tsgoparse\.sh$/, "run by hand, for the old front end; it goes with that in P7"],
  [/^scripts\/fetch-generality\.sh$/, "run by hand with the network; a wrong checksum stops it"],
  [/^scripts\/g3-pack\.mjs$/, "wrote the evidence of a gate that is closed; it goes in P7"],
  [/^scripts\/gen-lookalikes\.mjs$/, "run by hand on a table of Unicode that the repository does not hold; the tests look at the table that it wrote"],
  [/^scripts\/random-unions\.mjs$/, "the wide run, by hand, of what packages/translate/test/contradicting-constants.test.ts does with fewer pairs"],
]
/** How many reasons there are: a test compares it with how many are needed. */
export const REASONS = NO_TEST_NEEDED.length
/** Why a script needs no test that names it (T-P6-557, T-P6-566), `null` when nobody said so. A new one has a test or a line above: tests/affected-tests.test.ts asks. */
export const whyNoTest = (file) => NO_TEST_NEEDED.find(([which]) => which.test(file))?.[1] ?? null

/** Those and the tests that read the whole of scripts/, for the gate. */
export const testsNaming = (files) => [...new Set([...READ_THE_FOLDER, ...testsThatName(files)])].sort()

/** What vitest loads before each test file (`setupFiles` in vitest.config.ts): no test names it. */
const SET_UP = ["packages/translate/test/support/no-defects.ts", "scripts/lib/leftovers-setup.mjs"]

/**
 * The test files of the packages that set `TSL_TEST_FRESH` themselves, because they are about what tests share: of these, the changed ones and
 * those that reach a changed helper or fixture. All of them for `null`, and for a file that every test loads.
 */
export function aboutTheReuse(paths) {
  const about = globSync("packages/*/test/**/*.test.ts").filter((file) => /\bstubEnv\(\s*["']TSL_TEST_FRESH["']/.test(readFileSync(file, "utf8"))).sort()
  if (paths === null || SET_UP.some((file) => paths.includes(file))) return about
  const helpers = paths.filter((file) => !file.endsWith(".test.ts"))
  const reached = new Set([...paths, ...(about.length === 0 || helpers.length === 0 ? [] : testsThatName(helpers))])
  // A test names the folder of a fixture, not its files.
  const fixtures = [...new Set(paths.map((file) => /^packages\/[^/]+\/test\/fixtures\/([^/]+)/.exec(file)?.[1]).filter((name) => name !== undefined))]
  return about.filter((file) => reached.has(file) || (fixtures.length > 0 && fixtures.some((name) => readFileSync(file, "utf8").includes(name))))
}

export const FRONT_SUITE = { whole: [suite("front", "--wide")], first: [suite("front", "--wide", "--part", "first")], stress: [suite("front", "--part", "stress")] }

/**
 * A row of the table: its fields stand at the head of this file.
 * @typedef {{ paths: readonly string[], tasks: readonly string[], everything?: boolean }} Asked
 * @typedef {readonly string[]} Command
 * @typedef {{ name: string, seconds: number, why: string, when: typeof ALWAYS | readonly string[], run: readonly Command[] | ((asked: Asked) => readonly Command[]),
 *   first?: boolean, last?: boolean, within?: string, builds?: boolean, compiles?: boolean, leads?: boolean, reads?: typeof CODE | readonly string[], early?: (since: number) => Command }} Check
 */

/** @type {readonly Check[]} */
export const CHECKS = [
  // --- every change, seconds each ---
  {
    name: "documents", first: true, seconds: 2, when: ALWAYS,
    run: [...["registries", "links", "ccr", "subset-rules", "doc-examples"].map((name) => ["node", `spec/scripts/check-${name}.mjs`]), ["node", "scripts/spec-changes.mjs", "--check"]],
    why: "The registers and links of spec/, which code and tests name too, and its change records.",
  },
  {
    name: "plan-state", first: true, seconds: 15, when: ALWAYS,
    run: ({ tasks }) => [["node", "scripts/plan-checks.mjs", "--branch", ...tasks]],
    why: "The diff stays inside the touches of its tasks; no list of open false results, and no canary, names a closed one (red 38d7bd4b3: T-P6-296 had closed).",
  },
  {
    name: "static-steps", first: true, seconds: 30, when: ALWAYS,
    run: [steps("10-plan-lint", "11-dod-table", "12-fixture-provenance", "12-fixture-types", "13-idiom-freeze", "15-lean-words", "60-typecheck-packages", "61-typecheck-tests", "65-mutation", "66-mutation-attestation", "67-mutation-policy", "70-front-hygiene", "74-corpus-lean", "79-source-maps", "82-lean-seam", "83-builtin-ids", "84-translate-imports", "85-extract-callers", "86-drt-mutation-fresh")],
    why: "Every quick check-step: each reads files of several packages (red bd2c6d424: 82-lean-seam; red 4284993a1: 65-mutation).",
  },
  {
    name: "guards", first: true, seconds: 45, when: ALWAYS, reads: CODE,
    run: () => [vitest(...globSync(["tests/*guard*.test.ts", "packages/*/test/*guard*.test.ts"]).sort())],
    why: "They read the source of every package (red 62bd1a1b7: tests/declaration-lens-guard).",
  },
  {
    name: "source-readers", first: true, seconds: 15, when: ALWAYS, reads: CODE,
    run: () => [vitest(...globSync("tests/import-layers*.test.ts").sort(), "packages/tsir/test/spread-calls.test.ts", "tests/vitest-projects.test.ts", "tests/test-tree-purity.test.ts", "tests/t-p5-08-adapter-boundary.test.ts", "tests/check-extract-callers.test.ts", "tests/check-translate-imports.test.ts", "tests/longest-first-order.test.ts", "tests/stress-lane.test.ts", "tests/gates-on-the-repository.test.ts", "packages/front/test/memo-in-tests.test.ts", "packages/front/test/src-memo-order.test.ts", "packages/translate/test/module-load-order.test.ts", "tests/helper-watch-copy.test.ts", "tests/lean-files-are-built.test.ts", "tests/mutation-scope.test.ts", "tests/script-types.test.ts")],
    why: "The other test files that list the sources or the tests of every package (red 464e4f6f1 and 49fc35ff4: vitest-projects, spread-calls; red 38d7bd4b3: test-tree-purity; red ffeb83b91 and c66ee8e08: gates-on-the-repository), or those of one by a rule for each new file (red in gates of T-P6-429 and T-P6-697: import-layers-translate and import-layers).",
  },
  {
    name: "source-rows", first: true, seconds: 20, when: ALWAYS, reads: CODE,
    run: [vitest(...SOURCE_ROWS.keys(), "-t", rowsPattern(SOURCE_ROWS))],
    why: "Single tests that read sources or tests and nothing else, in files too long to run whole here (`SOURCE_ROWS`).",
  },
  {
    name: "test-lists", first: true, seconds: 10, when: ["tests/", "packages/*/test/", "features/"], reads: CODE,
    run: [vitest(...TEST_LISTERS.keys(), "-t", rowsPattern(TEST_LISTERS))],
    why: "The tests that hold a list against the test files there are, or against their text (red 987b2fbe8: a changed test file and tests/run-check).",
  },
  // --- before the first Lean run ---
  {
    name: "lean-build", seconds: 50, when: ["lean/", "proof/", "scripts/lib/lean-run.mjs", "scripts/lib/old-compiled.mjs", "scripts/check-lean-axioms.mjs", HANDED_OVER], reads: ["packages/cli/src/lean/"],
    run: [steps("50-lake-tslean", "52-lake-tslean-examples", "75-lake-corpus", "76-lake-proofs", "80-lake-oracle", "80-old-compiled-files")],
    why: "The Lean library, the corpus and the proofs build, and every check that starts Lean beside another one finds them built.",
  },
  // --- side by side ---
  {
    name: "spec-readers", seconds: 40, builds: true, when: ["spec/"], reads: ["packages/", "lean/", "scripts/"],
    run: [
      queued(vitest(...["construct-coverage", "ownership-corpus", "ownership-realm", "t-p5-17-effect-sequential-assumption"].map((name) => `packages/front/test/${name}.test.ts`), "packages/translate/test/elaboration-depth-spec.test.ts", "packages/tsir/test/schema.test.ts", "tests/check-builtin-ids.test.ts")),
      queued(vitest("packages/cli/test/report.test.ts", "packages/cli/test/drt-zones.test.ts", "-t", "EL-COMP-013 section 7|is the limit the spec states|runs exactly the zones of spec 007")),
    ],
    why: "The tests that hold a sentence or a table of spec/ against the code (from the records of what each test reads).",
  },
  {
    name: "recorded-tsir", seconds: 175, when: [FRONT, "packages/front/test/fixtures/", TSIR, "packages/translate/test/recorded/", "scripts/record-tsir.mjs", "scripts/lib/written-program.mjs"], reads: ["packages/translate/test/"],
    run: [queued(["node", "scripts/record-tsir.mjs", "--check"])],
    why: "The recorded TSIR the tests of the translator read is what the front end gives now. Stale: `--all`, and the handoff says what changed (red 718587e1f). It also stands for the suite of packages/translate when only packages/front changed.",
  },
  {
    name: "outcomes", seconds: 485, when: [FRONT, TSIR, "packages/cli/src/corpus.ts", "packages/cli/src/pipeline/", ".reports/tsl/census/qadi.json", "scripts/*census*", "scripts/qadi-*", "scripts/check-assumptions*", "scripts/gen-tsir-goldens.mjs", LEFT_FILES, HANDED_OVER, GOLDENS], reads: [...SOURCES],
    run: [steps("71-census-freshness", "71-tsir-determinism", "72-tsir-goldens", "73-assumptions")],
    why: "What the front end extracts, refuses and assumes, on the corpus and the qadi census.",
  },
  {
    name: "emission", seconds: 32, builds: true, when: [FRONT, TSIR, TRANSLATE, "packages/cli/src/corpus.ts", "packages/cli/src/pipeline/", "lean/TsLean/Examples/", "packages/translate/test/fixtures/loops/", "scripts/gen-loop-examples.mjs", "scripts/check-determinism*", "scripts/check-lean-determinism*", "scripts/lib/worker-result.mjs", HANDED_OVER, GOLDENS], reads: [CLI],
    run: [steps("53-loop-examples", "78-lean-determinism")],
    why: "The translator emits the loop examples as committed, the ones the library proves something about, and the corpus twice the same.",
  },
  {
    name: "library", seconds: 530, builds: true, compiles: true, when: ["lean/", "packages/cli/src/lean/", "packages/drt/src/zones.ts", "packages/translate/test/fixtures/date-local-time/", "scripts/gen-lean-*", "scripts/grids/", "scripts/check-lean-axioms.mjs", HANDED_OVER, "scripts/lib/lean-run.mjs"],
    run: [steps("49-lean-grids", "51-lake-tslean-tests")],
    why: "The tests of the Lean library hold, and its tables are those Node gives.",
  },
  {
    name: "legacy-determinism", seconds: 66, when: ["scripts/check-determinism.mjs", "scripts/lib/worker-result.mjs", HANDED_OVER], run: [steps("14-determinism")],
    why: "The first extractor gives the same twice. It reads src/ and the corpus, and a change of those asks for everything.",
  },
  {
    name: "digest", seconds: 55, builds: true, when: [...ON_THE_CORPUS, GOLDENS, "proof/", "fixtures/DEVIATIONS.md", "packages/cli/test/golden/"], reads: [...SOURCES, ".reports/tsl/", "fixtures/", "scripts/lib/"],
    run: [queued(vitest("packages/cli/test/verify.test.ts", "-t", "exits 0, writes a schema-valid report"))], within: "cli-suite",
    why: `The report counts every declaration of the Lean libraries, so a new lemma moves its digest (red 49d5dcb4b). Regenerate it with its §8 generator and say what moved. ${THROUGH_THE_CORPUS}`,
  },
  {
    name: "cli-pins", seconds: 60, builds: true, when: [FRONT, TSIR, TRANSLATE], reads: [CLI, "lean/", "fixtures/"],
    run: [queued(vitest("packages/cli/test/scale-bound.test.ts", "packages/cli/test/pipeline.test.ts"))], within: "cli-suite",
    why: "Two tests of packages/cli pin what the front end and the translator make of a source together (red 05ec8e284).",
  },
  ...[
    ["drt-pr", "80-drt-pr", 80, [...ON_THE_CORPUS, GOLDENS, ".reports/tsl/drt/pr.json", ".reports/tsl/drt/ceilings.json", "scripts/lib/drt-ceilings.mjs"], `Node and the Lean oracle agree on the exported functions of the corpus. ${THROUGH_THE_CORPUS}`],
    ["lean-scenarios", "81-lean-scenarios", 75, [...ON_THE_CORPUS, "packages/cli/test/fixtures/lean/", "scripts/lean-scenarios.mjs", LEFT_FILES], `The runs of Lean that the command line has to survive. ${THROUGH_THE_CORPUS}`],
    ["generality-census", "88-census-generality-fresh", 170, ["fixtures/generality/", FRONT, TSIR, TRANSLATE, "packages/cli/src/", "packages/drt/src/", "lean/TsLean.lean", "lean/TsLean/*.lean", "lean/TsLean/Lib/", ".reports/tsl/census/generality/", "scripts/tsl-census*", "scripts/lib/census-against-node.mjs", "scripts/lib/census-generality.mjs", "scripts/lib/census-score.mjs", "scripts/lib/open-false-statements.mjs", "packages/translate/test/fixtures/unsound-programs/expected-failures.json", "scripts/lib/qadi-snapshot.mjs", "scripts/lib/worker-result.mjs", HANDED_OVER, LEFT_FILES], `The committed census of the foreign projects is what the pipeline gives now; a change of what is accepted, of what the command line does with it, of the library that it is built against, or of the comparison with Node moves it (T-P6-613, T-P6-314). ${LEFT_TO_THE_SENTINEL}`],
    ["qadi-e2e", "88-qadi-e2e-fresh", 190, [...PIPELINE, ".reports/tsl/census/qadi-e2e.json", "scripts/tsl-census.mjs", "scripts/tsl-census-e2e.mjs", "scripts/lib/qadi-*", "scripts/lib/marks.mjs", "scripts/lib/step-record.mjs", "scripts/lib/worker-result.mjs", HANDED_OVER, "scripts/qadi-pin.json", LEFT_FILES], `The published number of qadi is what the pipeline gives now (T-P6-584); that the documents print it is a guard. ${LEFT_TO_THE_SENTINEL}`],
    ["generality-proofs", "89-generality-proofs", 118, ["proof/", "fixtures/generality/", FRONT, TRANSLATE], `The proofs about the foreign projects hold for what the pipeline emits now (T-P6-461 would have landed without the five of tempo). ${LEFT_TO_THE_SENTINEL}`],
    ["report-claims", "90-report-claims", 141, [...ON_THE_CORPUS, GOLDENS, ...FIRST_GOLDENS, "fixtures/corpus/", "fixtures/ownership/", "fixtures/test262/", "proof/", "fixtures/DEVIATIONS.md", "fixtures/generality/", "fixtures/analyze-claims/", ".reports/tsl/drt/pr.json", "scripts/check-report-claims.mjs"], `Each claim of the report survives the check that reads it. ${THROUGH_THE_CORPUS}`],
  ].map(([name, step, seconds, when, why]) => ({ name, seconds, builds: true, when, reads: SOURCES, run: [steps(step)], why })),
  {
    name: "foreign-extracts", seconds: 30, when: ["fixtures/generality/"], reads: SOURCES, run: [queued(vitest("packages/cli/test/extract-crash-freedom.test.ts"))],
    why: "It extracts the foreign projects.",
  },
  {
    name: "data-readers", seconds: 780, builds: true, when: DATA_READERS.map(([pattern]) => pattern), reads: CODE, run: readersOf(DATA_READERS),
    why: "The test files that read a changed golden or other data file. One that another check of the gate runs is left to that (`runOnce`), and one that was green with the inputs it has now is not run.",
  },
  {
    name: "document-readers", seconds: 20, when: DOCUMENT_READERS.map(([pattern]) => pattern), reads: CODE, run: readersOf(DOCUMENT_READERS),
    why: "The same for documents and lists: their readers start no Lean, so nothing waits for its build.",
  },
  {
    name: "script-steps", seconds: 6, ...scriptSteps(false),
    why: "The scripts of the full check that hold the contracts, the source maps of the first extractor and the document of its IR against their files.",
  },
  {
    name: "script-steps-lean", seconds: 60, ...scriptSteps(true),
    why: "The same for the scripts that start Lean: the reports of the first proofs, and the corpus of the first extractor.",
  },
  {
    name: "first-proofs", seconds: 60, builds: true, compiles: true, when: ["proof/Proof/", "lean/EffectLean/", "lean/EffectLean.lean"], reads: CODE,
    run: [steps("contract:", "check:", "lake-build:")],
    why: "The proofs about what the first extractor emits, and the library they stand on. No other check runs them; the extractor and the programs have no rule and ask for everything.",
  },
  {
    name: "gate-readers", last: true, seconds: 20, when: ["scripts/lib/gate-rules.mjs", "scripts/check-gate-readers.mjs", "packages/*/test/", "tests/", "features/"], reads: CODE,
    early: (since) => ["node", "scripts/check-gate-readers.mjs", "--any", "--since", String(since)],
    run: ({ paths }) => [["node", "scripts/check-gate-readers.mjs", "--any", ...paths.filter((file) => file.endsWith(".test.ts") && existsSync(file))]],
    why: "Every recorded reader of a data file is one that this table chooses, and so is every test that lists the test files. The suites before it have just measured the changed tests; what has no record yet it measures itself. The full check asks again, with a record of each.",
  },
  {
    name: "support-readers", seconds: 570, builds: true, when: ["packages/*/test/support/", "packages/drt/test/unknown-lean.ts"], reads: CODE,
    run: ({ paths }) => {
      const own = paths.map((file) => file.split("/").slice(0, 2).join("/") + "/")
      const files = runnable(testsNaming(paths)).filter((file) => file.startsWith("packages/") && !own.some((folder) => file.startsWith(folder)))
      return files.length === 0 ? [] : [queued(kept(...files))]
    },
    why: "The tests of other packages that use a changed support file; its own package runs whole.",
  },
  {
    name: "tests-of-the-reuse", seconds: 30, when: ["packages/*/test/", ...SET_UP], reads: CODE,
    run: ({ paths, everything }) => {
      const files = runnable(aboutTheReuse(everything ? null : paths))
      return files.length === 0 ? [] : [queued(["env", "TSL_TEST_FRESH=1", ...vitest(...files)])]
    },
    why: "The daily check of main lets no test use the work of another (T-P6-393), and no other run does that: a changed test about the sharing itself was red there first (red 9c71f40be: sweep-program-reuse).",
  },
  {
    name: "front-suite", seconds: 2050, when: [FRONT, "packages/front/test/", TSIR], reads: CODE,
    run: FRONT_SUITE.whole,
    why: "The suite of a package the change touches; packages/front is built on packages/tsir. Whole, or its first part when `heavy.mjs --parts` allows it.",
  },
  {
    name: "translate-suite", seconds: 870, builds: true, when: [TRANSLATE, "packages/translate/test/", TSIR, "lean/TsLean/", "lean/TsLean.lean", LEAN_RUNNER], reads: CODE,
    run: [suite("translate", "--wide")],
    why: "The suite of a package the change touches; it is built on packages/tsir and the Lean library, and 260 of its test files start Lean through packages/cli/src/lean. (Red db14dcb31, an import cycle that failed in some load orders only, could be green here.)",
  },
  {
    name: "compiled-judge", seconds: 45, builds: true, when: ["lean/TsLeanJudge.lean"], reads: ["packages/cli/src/lean/", "lakefile.toml", "lean-toolchain"],
    run: [queued(vitest("packages/cli/test/lean-judge-build.test.ts"))], within: "cli-suite",
    why: "The committed hash is that of our own audit program built from the committed text. With another one verify reads the text, so nothing else is red (T-P6-614).",
  },
  {
    name: "cli-suite", seconds: 2350, builds: true, when: ["packages/cli/src/", "packages/cli/test/", "fixtures/analyze-claims/"], reads: CODE,
    run: [suite("cli", "--wide")], why: "The suite of a package the change touches.",
  },
  {
    name: "drt-suite", seconds: 370, builds: true, when: ["packages/drt/src/", "packages/drt/test/", LEAN_RUNNER], reads: CODE,
    run: [suite("drt", "--wide")], why: "The suite of a package the change touches; it starts Lean through packages/cli/src/lean.",
  },
  {
    name: "throw-free", seconds: 400, builds: true, leads: true, reads: CODE,
    when: [
      // Who throws nothing: the two analyses, the storage that takes a write, what a package is known to do, and the catalogue.
      ...["effects", "throws", "value-sources", "lower/receiver-mutation"].map((name) => `${FRONT}${name}.ts`), `${FRONT}registry/`, `${TSIR}builtins/`, `${TSIR}written-value.ts`,
      // Where the model fails: in the library, and where the translator writes a failure. tests/gate-table.test.ts looks for both.
      "lean/TsLean/*.lean", "lean/TsLean/Lib/",
      `${TRANSLATE}expr/`, `${TRANSLATE}model-run/`, ...["block-end", "convert", "dead-functions", "facade", "funs", "model-run", "typeof-unions", "types", "unknown-match"].map((name) => `${TRANSLATE}${name}.ts`),
      // The comparison itself.
      "packages/translate/test/support/throw-*", "packages/translate/test/support/recorded-programs.ts", "packages/translate/test/throw-free-programs-*", "packages/translate/test/fixtures/throw-free-compared/", "scripts/throw-free.mjs",
    ],
    run: () => [queued(["env", "TSL_TEST_FRESH=1", ...vitest(...runnable(globSync("packages/translate/test/throw-free-programs-*.test.ts").sort()))])],
    why: "A function that says it throws nothing, and throws in Node where the model gives a value, is a false claim that every caller builds on (T-P6-573). The suite compares a sample; this is each such function of the recorded programs, as the daily check of main does it. Answers of Lean are kept here, so a program that did not change costs little.",
  },
  {
    name: "tsir-suite", seconds: 5, when: ["packages/tsir/src/", "packages/tsir/test/", "lean/TsLean/Tests/Value.lean"], reads: CODE,
    run: [suite("tsir")], why: "The suite of a package the change touches. It holds Tests/Value.lean against what packages/tsir writes.",
  },
  {
    name: "smt-suite", seconds: 25, when: ["packages/smt/src/", "packages/smt/test/", TSIR], reads: CODE,
    run: [suite("smt")], why: "The suite of a package the change touches; packages/smt is built on packages/tsir (T-P6-765).",
  },
  {
    name: "features", seconds: 360, builds: true, reads: CODE,
    when: [
      "features/", "fixtures/analyze-claims/", ...SOURCES, "lean/", "proof/",
      // What the scenarios are made with. scripts/check-gate-readers.mjs holds their records against this list.
      "tests/support/run-command.mjs", "tests/support/shared-lean.mjs", "packages/translate/test/support/no-defects.ts", "packages/translate/test/support/recorded-program.ts", "packages/cli/test/fixtures/drt-post-state/", "packages/translate/test/fixtures/unsound-programs/expected-failures.json",
    ],
    run: [queued(vitest("features/"))], why: "The scenarios run the whole program, from the source to the verdict, so they read nearly every package and the library (T-P6-754). One that was green with every input it has now does not run. What runs every test file alike, such as scripts/lib/test-record-run.mjs, does not ask for them.",
  },
  {
    name: "script-tests", seconds: 1800, builds: true, when: ["scripts/", "tests/", "stryker.config*", ...SOURCES, "packages/*/test/"], reads: CODE,
    run: ({ paths, everything }) => {
      if (everything) return [["node", "scripts/run-check.mjs", "--tests-only", "tests/"]]
      const packages = paths.filter((file) => file.startsWith("packages/"))
      const own = paths.filter((file) => !file.startsWith("packages/"))
      const files = own.length === 0 ? [] : [...own, ...testsNaming(own.filter((file) => !file.endsWith(".test.ts")))]
      return [["node", ...(packages.length === 0 ? ["scripts/run-check.mjs"] : ["scripts/tests-of-packages.mjs", ...packages]), "--tests-only", ...withKnownFailures(runnable(files))]]
    },
    why: "The changed test files of tests/, and the tests that name a changed script or one that uses it. Of a change under packages/ the tests of tests/ that read it, by their records (T-P6-668). Under the list of known failures and with the records of the full check: a file that was green with every input it has now does not run.",
  },
  {
    name: "drt-mutation", seconds: 170, builds: true, when: ["scripts/drt-mutation.mjs", "tests/drt-mutation-real-runs.test.ts", "tests/support/drt-mutation-roots.ts"], reads: ["packages/", "lean/", "tests/"],
    run: [queued(["env", "TSL_CHECK_PROFILE=local", ...vitest("tests/drt-mutation-real-runs.test.ts")])],
    why: "The one test of the mutants of the DRT harness; the profile of every other run leaves it out (PROTOCOL §7, D-21).",
  },
  {
    name: "changed-steps", seconds: 60, builds: true, compiles: true, when: ["scripts/check-steps/"], reads: CODE,
    run: ({ paths }) => {
      const names = paths.map((file) => /^scripts\/check-steps\/(\d\d-.+)\.mjs$/.exec(file)?.[1]).filter((name) => name !== undefined && name !== "68-test-time-budget" && existsSync(`scripts/check-steps/${name}.mjs`))
      return names.length === 0 ? [] : [steps(...names)]
    },
    why: "A check-step that the change edits (68 runs on no gate, D-21).",
  },
]

/**
 * Whose tests use the source of a package, beside its own: from the records of what each test file reads (T-P6-375).
 *
 * THE RULE (the coordinator, 2026-12-31, T-P6-765): a suite of about a minute or less runs in the gate for each package that its own is built on, by its `when`. The suites of
 * drt and cli are left to the sentinel and named here: a change of tsir makes all of drt run again, 1,245 s of test time, and most changes of another package thousands of seconds of
 * cli, since the records reuse little of either. The sentinel runs these files soon after the landing and never pushes a red main; a task that is wide by its nature runs them before it lands.
 * What would change this: one red drt or cli on main that such a change caused. The history of the sentinel shows it.
 * `tests/gate-table.test.ts` is red for a package.json that names a package which neither a `when` nor this list knows. That tests of front load the translator is in no package.json.
 */
const USED_BY = { cli: [], drt: ["cli"], front: ["cli"], smt: ["cli"], translate: ["cli", "drt", "front"], tsir: ["cli", "drt"] }

/**
 * THE KNOWN GAP, for whoever uses the command: `[]`, or one sentence that names the tests that use what the change edits and that the
 * gate leaves to the sentinel. To run them all costs up to 77 minutes of test time a merge.
 */
export function leftToTheSentinel(paths, jobs) {
  const picked = new Set(jobs.map(({ name }) => name))
  const changed = PACKAGES.filter((name) => paths.some((file) => file.startsWith(`packages/${name}/src/`)))
  const folders = [...new Set(changed.flatMap((name) => USED_BY[name]))].filter((name) => !picked.has(`${name}-suite`))
  if (folders.length === 0) return []
  const tests = folders.sort().map((name) => `packages/${name}`).join(", ")
  return [`NOT RUN HERE: the tests of ${tests} that use ${changed.map((name) => `packages/${name}/src`).join(", ")}, but for those a check above names. The sentinel runs every test after the merge; what turns red there is a red main (PROTOCOL §9.2 rule 5). When you expect the change to reach them, name their suites with --suite.`]
}

/** Paths that ask for nothing beyond the checks that always run: documents, evidence, and rows of lists those checks read. */
export const ALWAYS_IS_ENOUGH = [".plan/", ".tasks/", ".reports/", ".research/", "docs/", "spec/", "fixtures/README.md", "fixtures/provenance/", "scripts/check-steps/README.md", CONFIG_ROWS, ".agents/", ".harness/", "AI-VISION.md", "PRD.md", "THIRD_PARTY_NOTICES.md", "VISION.md", "LICENSE"]

const strip = (script) => ["node", "--experimental-strip-types", script]
const CORPUS_CODE = [TSIR, "packages/cli/src/corpus.ts", "packages/cli/src/pipeline/"]
/** What in the digest of the corpus report claims nothing (PROTOCOL §8 R3): the size and the sum of the report move with every line of it. */
const NO_CLAIM = /^\s*"(?:bytes|sha256)":/
/** The hashes of `judge-built.ts`: they follow from the text beside them, and `compiled-judge` holds them against a build of it. */
const NO_CLAIM_OF_A_HASH = /^\s*(?:text|olean): "[0-9a-f]{64}",$/
/**
 * The commands that write files which a check makes again and compares, in the order in which one reads what another wrote (T-P6-443):
 * scripts/gate-together.mjs and scripts/run-generators.mjs run them on the joined tree before it is judged. `check` is the one that compares.
 * `writes`: each pattern with the lines that may move unread, `null` for none and `true` for all.
 *
 * `reads` is the generator map of PROTOCOL §7; without it a command is asked for when its check is. They take seconds and run behind each branch, but for those
 * with a `step` (T-P6-684): such a check-step takes minutes, compares what the command writes, and leaves the new files when it is red, so it is the only run.
 * `run` is then the command by hand.
 *
 * Every `--check` of the table has its command here or a reason in `NOT_MADE`; tests/gate-table.test.ts is red for one that has neither.
 */
export const MAKERS = [
  { check: "outcomes", reads: [FRONT, ...CORPUS_CODE, "fixtures/apps/", "fixtures/tsconfig.json"], writes: [["fixtures/golden/tsir/", null]], run: strip("scripts/gen-tsir-goldens.mjs") },
  { check: "static-steps", reads: ["fixtures/golden/tsir/", TRANSLATE, ...CORPUS_CODE], writes: [["lean/TsLeanCorpus/", null], ["lean/TsLeanCorpus.lean", null]], run: strip("scripts/gen-corpus-lean.mjs") },
  { check: "emission", reads: ["packages/translate/test/fixtures/loops/", FRONT, TRANSLATE, ...CORPUS_CODE], writes: [["lean/TsLean/Examples/EmittedLoops.lean", null]], run: strip("scripts/gen-loop-examples.mjs") },
  { check: "library", reads: ["scripts/grids/", "packages/drt/src/zones.ts", "packages/translate/test/fixtures/date-local-time/"], writes: [["lean/TsLean/Tests/Grid*.lean", null]], run: strip("scripts/gen-lean-grids.mjs") },
  { check: "compiled-judge", reads: ["packages/cli/src/lean/", "lean-toolchain", "lakefile.toml"], writes: [["lean/TsLeanJudge.lean", null], ["packages/cli/src/lean/judge-built.ts", NO_CLAIM_OF_A_HASH]], run: strip("scripts/gen-judge.mjs") },
  { check: "translate-suite", reads: ["lean-toolchain", "lakefile.toml", "lean/TsLean.lean", "lean/TsLean/", "lean/TsLeanCorpus/External.lean", "lean/TsLeanCorpus/Shapes.lean", LEAN_RUNNER, "scripts/lib/lean-run.mjs"], writes: [["packages/translate/src/lean-tokens.ts", null]], run: strip("scripts/gen-lean-tokens.mjs") },
  { check: "recorded-tsir", reads: ["packages/translate/test/", FRONT, TSIR], writes: [["packages/translate/test/recorded/", null]], run: queued(QUEUED_GENERATORS.recordedTsir) },
  { check: "digest", reads: [...ON_THE_CORPUS, "proof/", "fixtures/golden/tsir/"], writes: [["packages/cli/test/golden/corpus.report.digest.json", NO_CLAIM], [".reports/tsl/verify/report.json", true]], run: queued(QUEUED_GENERATORS.digest) },
  { check: "tsir-suite", reads: [TSIR, "packages/tsir/test/mutation-catalogue.test.ts"], writes: [["packages/tsir/test/fixtures/mutation-catalogue/", null]], run: ["env", "TSL_UPDATE_CATALOGUE_GOLDEN=1", ...vitest("packages/tsir/test/mutation-catalogue.test.ts")] },
  { check: "front-suite", writes: [["docs/unsupported-features.md", null]], run: queued(QUEUED_GENERATORS.unsupportedFeatures) },
  { check: "outcomes", step: "71-census-freshness", writes: [[".reports/tsl/census/qadi.json", null]], run: queued(MADE_BY_STEP.get("71-census-freshness")) },
  { check: "generality-census", step: "88-census-generality-fresh", writes: [[".reports/tsl/census/generality/", null]], run: queued(MADE_BY_STEP.get("88-census-generality-fresh")) },
  { check: "qadi-e2e", step: "88-qadi-e2e-fresh", writes: [[FIGURE_FILE, null], ...FIGURE_DOCUMENTS.map((file) => [file, null])], run: queued(MADE_BY_STEP.get("88-qadi-e2e-fresh")) },
  { check: "lean-scenarios", step: "81-lean-scenarios", writes: [["packages/cli/test/fixtures/lean/*.scenario.json", null]], run: queued(MADE_BY_STEP.get("81-lean-scenarios")) },
]

/** What a check compares and no landing makes: the files, the check (`null`: none compares them), and why. */
export const NOT_MADE = [
  [".reports/tsl/drt/mutation.json", "static-steps", "it takes hours (D-22, D-35), and check-step 86 says which results are old"],
  [".reports/data/extraction-dashboard.json", "script-steps-lean", "it changes only with the corpus of the first extractor; who changes that runs the command that the red check names"],
  [".reports/", null, "evidence: no check makes it again. Step 80 refuses a rise over drt/pr.json, and does not compare the file"],
]

/** Files with one generated sentence between marks: the rest is written by people, and a guard of every gate holds the sentence against its file. */
const SHARED = new Set(FIGURE_DOCUMENTS)
/**
 * What a command of the repository writes, and the check that makes it again and compares: `null` when no check of the table does. Two changes of such
 * a file can merge without a conflict into one that no command would write (T-P6-437). The first row that matches counts.
 */
export const GENERATED = [
  ...MAKERS.flatMap(({ check, writes }) => writes.filter(([file, free]) => free !== true && !SHARED.has(file)).map(([file]) => [file, check])),
  ...NOT_MADE.map(([file, check]) => [file, check]),
]

/**
 * Do these changed paths ask for `maker`?
 * @param {{ check: string, reads?: readonly string[], writes: readonly (readonly unknown[])[] }} maker
 * @param {readonly string[]} paths
 */
export function asksFor({ check, reads, writes }, paths, checks = CHECKS, enough = ALWAYS_IS_ENOUGH) {
  const own = writes.map(([pattern]) => pattern).filter((pattern) => !SHARED.has(pattern))
  if (reads !== undefined) return paths.some((file) => matchesAny([...reads, ...own], file))
  const { when } = checks.find(({ name }) => name === check)
  return unknownPaths(paths, checks, enough).length > 0 || paths.some((file) => matchesAny([...when, ...own], file))
}

/** Of the paths that both sides changed, the generated ones that none of the checks `names` makes again. */
export function unjudged(paths, names, generated = GENERATED, checks = CHECKS) {
  const runs = (name) => names.includes(name) || names.includes(checks.find((check) => check.name === name)?.within)
  return paths.filter((file) => {
    const row = generated.find(([pattern]) => matches(pattern, file))
    return row !== undefined && !(row[1] !== null && runs(row[1]))
  })
}

const compiled = new Map()
function matches(pattern, file) {
  if (!compiled.has(pattern)) {
    const body = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", "[^/]*")
    compiled.set(pattern, new RegExp(`^${body}${pattern.endsWith("/") ? "" : "$"}`))
  }
  return compiled.get(pattern).test(file)
}
export const matchesAny = (patterns, file) => patterns.some((pattern) => matches(pattern, file))

/**
 * The changed paths no row knows. One of them asks for every check.
 * @param {readonly string[]} paths
 * @returns {string[]}
 */
export const unknownPaths = (paths, checks = CHECKS, enough = ALWAYS_IS_ENOUGH) =>
  paths.filter((file) => !matchesAny(enough, file) && !checks.some(({ when }) => when !== ALWAYS && matchesAny(when, file)))

/** The suites that a person can ask for by name, beside what the paths ask for (`--suite`, T-P6-789): each is the row `<name>-suite`. */
export const SUITES = ["front", "translate", "cli", "drt"]

/** What is wrong with these names of suites, or null. */
export function notASuite(names) {
  const unknown = names.filter((name) => !SUITES.includes(name))
  return unknown.length === 0 ? null : `--suite takes ${SUITES.join(", ")}, not ${unknown.join(", ")}`
}

/**
 * The checks a change asks for: `[{ check, paths, everything }]` in the order of the table, `paths` being those that ask for it (none: it always runs, or a
 * path no row knows asked for `everything`, or it is one of `suites`). `suites` only adds: a check that runs within one of them runs there.
 * @param {readonly string[]} paths
 * @param {readonly string[]} suites of `SUITES`
 * @returns {{ check: Check, paths: string[], everything: boolean }[]} */
export function pick(paths, checks = CHECKS, enough = ALWAYS_IS_ENOUGH, suites = []) {
  const everything = unknownPaths(paths, checks, enough).length > 0
  const asked = checks.map((check) => ({ check, paths: check.when === ALWAYS ? [] : paths.filter((file) => matchesAny(check.when, file)) }))
  const wanted = asked.filter(({ check, paths: own }) => everything || check.when === ALWAYS || own.length > 0 || suites.some((name) => check.name === `${name}-suite`))
  const names = new Set(wanted.map(({ check }) => check.name))
  if (wanted.some(({ check }) => check.builds)) names.add("lean-build")
  return asked.filter(({ check }) => names.has(check.name) && !names.has(check.within)).map((entry) => ({ ...entry, everything }))
}

/** These run single test files because a file changed that the tests read. */
const READERS = ["data-readers", "document-readers", "support-readers"]

/** Does `command` run a test file with all its rows, and does the gate wait for it? A run where the tests share nothing (`TSL_TEST_FRESH`) is about something else. */
export function runsWhole(command) {
  const names = command.includes("--tests-only") ? command.slice(command.indexOf("--tests-only") + 1) : command.includes("vitest") || command.includes("scripts/test-record.mjs") ? command.slice(command.indexOf("run") + 1) : []
  if (command.includes("-t") || command.includes("env") || command.join(" ").includes("--part stress")) return () => false
  const folders = names.filter((name) => /^(?:packages\/[^/.]+|features|tests)\/?$/.test(name)).map((name) => (name.endsWith("/") ? name : `${name}/`))
  const isFirst = command.includes("--part")
  return (file) => !(isFirst && STRESS_TESTS.includes(file)) && (names.includes(file) || folders.some((folder) => file.startsWith(folder)))
}

/**
 * The jobs of one gate, `{ name, commands }`, so that no two want one test file (T-P6-746): the `READERS` leave out what another check runs whole. No reader of a changed file is
 * lost by that: only a check that reads `CODE` takes one, so it is not green from before the change. `spec-readers` runs whole files too, and stays green when a fixture that they
 * read changes. `left` says of a job how many of its files it left to which check.
 * @template {{ name: string, commands: readonly Command[] }} Job
 * @param {Job[]} jobs
 * @returns {(Job & { left?: Record<string, number> })[]}
 */
export function runOnce(jobs) {
  const isReader = ({ name }) => READERS.includes(name)
  const takes = new Set(CHECKS.filter(({ reads }) => reads === CODE).map(({ name }) => name))
  const others = jobs.filter((job) => !isReader(job) && takes.has(job.name)).flatMap(({ name, commands }) => commands.map((command) => ({ name, runs: runsWhole(command) })))
  return jobs.map((job) => {
    if (!isReader(job)) return job
    /** @type {Record<string, number>} */
    const left = {}
    const commands = job.commands.flatMap((command) => {
      const isMine = (word) => {
        const other = word.endsWith(".test.ts") ? others.find(({ runs }) => runs(word)) : undefined
        if (other !== undefined) left[other.name] = (left[other.name] ?? 0) + 1
        return other === undefined
      }
      const mine = command.filter(isMine)
      return mine.some((word) => word.endsWith(".test.ts")) ? [mine] : []
    })
    others.push(...commands.map((command) => ({ name: job.name, runs: runsWhole(command) })))
    return { ...job, commands, left }
  })
}

/**
 * The changed paths that can change the result of `check`.
 * @param {Check} check
 * @param {readonly string[]} paths
 * @returns {string[]}
 */
export function affecting(check, paths, checks = CHECKS, enough = ALWAYS_IS_ENOUGH) {
  const unknown = new Set(unknownPaths(paths, checks, enough))
  return paths.filter((file) => {
    if (check.reads === CODE) return !isPlan(file)
    if (check.when === ALWAYS) return true
    return unknown.has(file) || matchesAny([...check.when, ...(check.reads ?? [])], file)
  })
}
