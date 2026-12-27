/**
 * What a merge waits for (T-P6-385, PROTOCOL §9.2 rule 3): one table, and the two questions `scripts/gate.mjs` asks it.
 *
 * A row is one check:
 *
 * - `when`: the changed paths that ask for it. `ALWAYS`: every change does.
 * - `reads`: what else can change its result. A green result stays good until a path of `when` or `reads` changes, so this list
 *   may be too long, never too short. Those of the suites are taken from the records of what each test reads (T-P6-374).
 * - `run`: its commands, or a function that makes them of `{ paths, task }`, the paths being those that asked for it.
 * - `first`: a check of seconds. These run before all others, and a red one stops the gate.
 * - `seconds`: about how long it takes on a busy machine. The order of the checks, nothing else.
 * - `within`: another check that contains this one, so it does not run beside it.
 * - `builds`: it starts Lean, so the libraries are built first (`lean-build`): no two of them then build at once.
 * - `why`: the reason, with the red `main` that taught it.
 *
 * A pattern is a path. `*` stands for a part of one name, and a `/` at the end for everything in that folder.
 * A PATH THAT NO ROW KNOWS ASKS FOR EVERY CHECK. So a file that decides how everything runs has no row, on purpose: the lockfile, a
 * `package.json`, a `tsconfig`, `vitest.config.ts` (but see `CONFIG_ROWS`), `lakefile.toml`, `lean-toolchain`. And the corpus: 85 test
 * files and most check-steps read `fixtures/apps/`.
 *
 * `main` turned red by a merge that this table let pass: a row is missing. Add it, and the change to tests/gate.test.ts.
 */
import { existsSync, globSync } from "node:fs"
import { checkProfile, excludedTests } from "./check-profile.mjs"

export const ALWAYS = Symbol("every change")
/** Everything but the documents of the plan. */
export const CODE = Symbol("everything outside .plan/ and .tasks/")
export const isPlan = (file) => /^\.(?:plan|tasks)\//.test(file)

/** `vitest.config.ts` when only rows of its list of test files changed (`waitsForStress` in scripts/lib/stress-lane.mjs): 121 of 184 merges. */
export const CONFIG_ROWS = "vitest.config.ts, rows only"

const vitest = (...args) => ["npx", "vitest", "run", ...args]
const steps = (...names) => ["node", "scripts/run-check.mjs", "--step", ...names]
/** In the queue of scripts/heavy.mjs. `run-check.mjs` takes its own place there. */
const queued = (command, ...flags) => ["node", "scripts/heavy.mjs", "--kind", "suite", ...flags, "--", ...command]
const suite = (name, ...flags) => queued(vitest(`packages/${name}`), ...flags)
/** Of these test files, those that are there and that this check profile runs. */
const runnable = (files) => files.filter((file) => file.endsWith(".test.ts") && existsSync(file) && !excludedTests(checkProfile()).includes(file))

/** Each package by name: a new one has no suite in this table yet, so it asks for everything. */
const SOURCES = ["cli", "drt", "front", "smt", "translate", "tsir"].map((name) => `packages/${name}/src/`)
const FRONT = "packages/front/src/"
const TSIR = "packages/tsir/src/"
const TRANSLATE = "packages/translate/src/"
const CLI = "packages/cli/src/"
/**
 * The steps about the corpus (80, 81, 90) also declare the source of the front end and the translator. But those reach them only through
 * the corpus as TSIR and as Lean, which is committed, and compared with what the source gives now by steps 72 and 74. So either a
 * committed file changed, and asks for them, or they see what they saw before.
 */
const ON_THE_CORPUS = [CLI, "packages/drt/src/", "packages/smt/src/", "lean/"]
const ON_FOREIGN_PROJECTS = [...SOURCES, "lean/", "fixtures/generality/"]

export const FRONT_SUITE = { whole: [suite("front")], first: [suite("front", "--part", "first")], stress: [suite("front", "--part", "stress")] }

export const CHECKS = [
  // --- every change, seconds each ---
  {
    name: "documents", first: true, seconds: 2, when: ALWAYS,
    run: ["registries", "links", "ccr", "subset-rules", "doc-examples"].map((name) => ["node", `spec/scripts/check-${name}.mjs`]),
    why: "The registers and links of spec/, which code and tests name too.",
  },
  {
    name: "plan-state", first: true, seconds: 5, when: ALWAYS,
    run: ({ task }) => [["node", "scripts/check-plan.mjs", "--touches-diff", task], vitest("tests/unsound-programs-open-tasks.test.ts")],
    why: "The diff stays inside the touches of its task; no list of open false results names a closed one (red 38d7bd4b3: T-P6-296 had closed).",
  },
  {
    name: "static-steps", first: true, seconds: 13, when: ALWAYS,
    run: [steps("10-plan-lint", "11-dod-table", "12-fixture-types", "13-idiom-freeze", "60-typecheck-packages", "65-mutation", "66-mutation-attestation", "67-mutation-policy", "70-front-hygiene", "74-corpus-lean", "77-regeneration", "79-source-maps", "82-lean-seam", "83-builtin-ids", "84-translate-imports", "85-extract-callers", "86-drt-mutation-fresh")],
    why: "Every quick check-step: each reads files of several packages (red bd2c6d424: 82-lean-seam; red 4284993a1: 65-mutation).",
  },
  {
    name: "guards", first: true, seconds: 15, when: ALWAYS, reads: CODE,
    run: () => [vitest(...globSync(["tests/*guard*.test.ts", "packages/*/test/*guard*.test.ts"]).sort())],
    why: "They read the source of every package (red 62bd1a1b7: tests/declaration-lens-guard).",
  },
  {
    name: "source-readers", first: true, seconds: 15, when: ALWAYS, reads: CODE,
    run: [vitest("packages/tsir/test/spread-calls.test.ts", "tests/vitest-projects.test.ts", "tests/test-tree-purity.test.ts", "tests/t-p5-08-adapter-boundary.test.ts")],
    why: "The other test files that list the sources or the tests of every package (red 464e4f6f1 and 49fc35ff4: vitest-projects, spread-calls; red 38d7bd4b3: test-tree-purity).",
  },
  {
    name: "source-rows", first: true, seconds: 15, when: ALWAYS, reads: CODE,
    run: [vitest("tests/suite-record.test.ts", "packages/front/test/receiver-mutation.test.ts", "packages/front/test/adapter-effect.test.ts", "packages/front/test/ownership-integration.test.ts", "-t", "names .plan/ or .tasks/ outside a comment|is set by no production source|enforcement has no switch")],
    why: "Single tests that read every source, in files too long to run whole here (red ffeb83b91 and c66ee8e08: suite-record; red f493a8ad4: receiver-mutation).",
  },
  {
    name: "changed-tests", first: true, seconds: 20, when: ["tests/*.test.ts", "tests/differential/"], reads: CODE,
    run: ({ paths }) => {
      const files = runnable(paths)
      return files.length === 0 ? [] : [["node", "scripts/run-check.mjs", "--vitest-only", ...files]]
    },
    within: "root-tests",
    why: "A test file of tests/ that the change edits. Under the list of known failures, as in the full check.",
  },
  // --- before the first Lean run ---
  {
    name: "lean-build", seconds: 50, when: [TRANSLATE, TSIR, "lean/", "proof/", "scripts/lib/lean-run.mjs", "scripts/check-lean-axioms.mjs"], reads: [CLI],
    run: [steps("50-lake-tslean", "52-lake-tslean-examples", "75-lake-corpus", "76-lake-proofs", "80-lake-oracle")],
    why: "The Lean library, the corpus and the proofs build, and every check that starts Lean beside another one finds them built.",
  },
  // --- side by side ---
  {
    name: "spec-readers", seconds: 60, builds: true, when: ["spec/"], reads: ["packages/", "lean/", "scripts/"],
    run: [
      queued(vitest(...["construct-coverage", "ownership-corpus", "ownership-realm", "t-p5-17-effect-sequential-assumption"].map((name) => `packages/front/test/${name}.test.ts`), "packages/translate/test/elaboration-depth-spec.test.ts", "packages/tsir/test/schema.test.ts", "tests/check-builtin-ids.test.ts")),
      queued(vitest("packages/cli/test/report.test.ts", "packages/cli/test/drt-zones.test.ts", "-t", "EL-COMP-013 section 7|is the limit the spec states|runs exactly the zones of spec 007")),
    ],
    why: "The tests that hold a sentence or a table of spec/ against the code (from the records of what each test reads).",
  },
  {
    name: "recorded-tsir", seconds: 60, when: [FRONT, "packages/front/test/", TSIR, "packages/translate/test/recorded/", "scripts/record-tsir.mjs"], reads: ["packages/translate/test/"],
    run: [queued(["node", "scripts/record-tsir.mjs", "--check"])],
    why: "The recorded TSIR the tests of the translator read is what the front end gives now. Stale: `--all`, and the handoff says what changed (red 718587e1f). It also stands for the suite of packages/translate when only packages/front changed.",
  },
  {
    name: "outcomes", seconds: 125, when: [FRONT, TSIR, CLI, ".reports/tsl/census/qadi.json", "scripts/*census*", "scripts/qadi-*", "scripts/check-assumptions*", "scripts/check-determinism.mjs", "scripts/gen-tsir-goldens.mjs"], reads: [...SOURCES],
    run: [steps("14-determinism", "71-census-freshness", "71-tsir-determinism", "72-tsir-goldens", "73-assumptions")],
    why: "What the front end extracts, refuses and assumes, on the corpus and the qadi census.",
  },
  {
    name: "lean-steps", seconds: 45, builds: true, when: [FRONT, TSIR, TRANSLATE, CLI, "packages/drt/src/", "lean/", "proof/", "packages/translate/test/fixtures/loops/", "packages/translate/test/fixtures/date-local-time/", "scripts/gen-*", "scripts/grids/", "scripts/check-lean-axioms.mjs", "scripts/lib/lean-run.mjs"],
    run: [steps("49-lean-grids", "51-lake-tslean-tests", "53-loop-examples", "78-lean-determinism")],
    why: "What the translator emits is the same twice and as committed, and the tests of the Lean library hold.",
  },
  {
    name: "digest", seconds: 50, builds: true, when: [...SOURCES, "lean/", "proof/", "packages/cli/test/golden/"], reads: [".reports/tsl/", "fixtures/", "scripts/lib/"],
    run: [queued(vitest("packages/cli/test/verify.test.ts", "-t", "exits 0, writes a schema-valid report"))], within: "cli-suite",
    why: "The report counts every declaration of the Lean libraries, so a new lemma moves its digest (red 49d5dcb4b). Regenerate it with its §8 generator and say what moved.",
  },
  {
    name: "cli-pins", seconds: 40, builds: true, when: [FRONT, TSIR, TRANSLATE], reads: [CLI, "lean/", "fixtures/"],
    run: [queued(vitest("packages/cli/test/scale-bound.test.ts", "packages/cli/test/pipeline.test.ts"))], within: "cli-suite",
    why: "Two tests of packages/cli pin what the front end and the translator make of a source together (red 05ec8e284).",
  },
  ...[
    ["drt-pr", "80-drt-pr", 57, [...ON_THE_CORPUS, ".reports/tsl/drt/pr.json"], "Node and the Lean oracle agree on the exported functions of the corpus."],
    ["lean-scenarios", "81-lean-scenarios", 83, [...ON_THE_CORPUS, "packages/cli/test/fixtures/lean/", "scripts/lean-scenarios.mjs"], "The runs of Lean that the command line has to survive."],
    ["generality-census", "88-census-generality-fresh", 111, [...ON_FOREIGN_PROJECTS, ".reports/tsl/census/generality/", "scripts/tsl-census*", "scripts/lib/census-generality.mjs", "scripts/lib/qadi-snapshot.mjs"], "The committed census of the foreign projects is what the pipeline gives now."],
    ["generality-proofs", "89-generality-proofs", 99, [...ON_FOREIGN_PROJECTS, "proof/"], "The proofs about the foreign projects hold for what the pipeline emits now."],
    ["report-claims", "90-report-claims", 164, [...ON_THE_CORPUS, "proof/", "fixtures/generality/", ".reports/tsl/drt/pr.json", "scripts/check-report-claims.mjs"], "Each claim of the report survives the check that reads it."],
  ].map(([name, step, seconds, when, why]) => ({ name, seconds, builds: true, when, reads: SOURCES, run: [steps(step)], why })),
  {
    name: "front-suite", seconds: 600, when: ["packages/front/src/", "packages/front/test/", TSIR], reads: ["packages/tsir/test/", TRANSLATE, "packages/translate/test/fixtures/", CLI, "fixtures/", "spec/"],
    run: FRONT_SUITE.whole,
    why: "The suite of a package the change touches; packages/front is built on packages/tsir. Whole, or its first part when `heavy.mjs --parts` allows it.",
  },
  {
    name: "translate-suite", seconds: 420, builds: true, when: ["packages/translate/src/", "packages/translate/test/", TSIR, "lean/TsLean/", "lean/TsLean.lean"], reads: [...SOURCES, "packages/front/test/", "packages/drt/test/", "packages/tsir/test/support/", "lean/", "proof/", "fixtures/", "spec/", "scripts/grids/", "scripts/gen-lean-tokens.mjs"],
    run: [suite("translate")],
    why: "The suite of a package the change touches; it is built on packages/tsir and the Lean library. (Red db14dcb31, an import cycle that failed in some load orders only, could be green here.)",
  },
  {
    name: "cli-suite", seconds: 600, builds: true, when: ["packages/cli/src/", "packages/cli/test/"], reads: ["packages/", "lean/", "proof/", "fixtures/", "spec/", ".reports/", "scripts/"],
    run: [suite("cli")], why: "The suite of a package the change touches.",
  },
  {
    name: "drt-suite", seconds: 200, builds: true, when: ["packages/drt/src/", "packages/drt/test/"], reads: ["packages/", "lean/", "proof/", "fixtures/", "scripts/grids/", "scripts/drt-mutation.mjs"],
    run: [suite("drt")], why: "The suite of a package the change touches.",
  },
  {
    name: "tsir-suite", seconds: 20, when: ["packages/tsir/src/", "packages/tsir/test/"], reads: [...SOURCES, "fixtures/golden/", "spec/", ".reports/", "lean/TsLean/"],
    run: [suite("tsir")], why: "The suite of a package the change touches.",
  },
  {
    name: "smt-suite", seconds: 40, when: ["packages/smt/src/", "packages/smt/test/"], reads: ["packages/", "fixtures/golden/"],
    run: [suite("smt")], why: "The suite of a package the change touches.",
  },
  {
    name: "features", seconds: 120, builds: true, when: ["features/"], reads: ["packages/", "lean/", "proof/", "fixtures/"],
    run: [queued(vitest("features/"))], why: "The scenarios themselves changed.",
  },
  {
    name: "root-tests", seconds: 300, builds: true, when: ["scripts/", "tests/fixtures/", "tests/*.json", "stryker.config*"], reads: CODE,
    run: [["node", "scripts/run-check.mjs", "--vitest-only", "tests/"]],
    why: "The tests of tests/ are about the scripts, and one script serves many. Under the list of known failures, as in the full check.",
  },
  {
    name: "drt-mutation", seconds: 300, builds: true, when: ["scripts/drt-mutation.mjs"], reads: ["packages/", "lean/", "tests/"],
    run: [queued(["env", "TSL_CHECK_PROFILE=local", ...vitest("tests/drt-mutation-post-state.test.ts")])],
    why: "The one test of the mutants of the DRT harness; the profile of every other run leaves it out (PROTOCOL §7, D-21).",
  },
  {
    name: "changed-steps", seconds: 60, builds: true, when: ["scripts/check-steps/"], reads: CODE,
    run: ({ paths }) => {
      const names = paths.map((file) => /^scripts\/check-steps\/(\d\d-.+)\.mjs$/.exec(file)?.[1]).filter((name) => name !== undefined && name !== "68-test-time-budget" && existsSync(`scripts/check-steps/${name}.mjs`))
      return names.length === 0 ? [] : [steps(...names)]
    },
    why: "A check-step that the change edits (68 runs on no gate, D-21).",
  },
]

/** Paths that ask for nothing beyond the checks that always run: documents, evidence, and rows of lists those checks read. */
export const ALWAYS_IS_ENOUGH = [".plan/", ".tasks/", ".reports/", ".research/", "docs/", "spec/", "fixtures/README.md", CONFIG_ROWS]

const compiled = new Map()
function matches(pattern, file) {
  if (!compiled.has(pattern)) {
    const body = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", "[^/]*")
    compiled.set(pattern, new RegExp(`^${body}${pattern.endsWith("/") ? "" : "$"}`))
  }
  return compiled.get(pattern).test(file)
}
const matchesAny = (patterns, file) => patterns.some((pattern) => matches(pattern, file))

/** The changed paths no row knows. One of them asks for every check. */
export const unknownPaths = (paths, checks = CHECKS, enough = ALWAYS_IS_ENOUGH) =>
  paths.filter((file) => !matchesAny(enough, file) && !checks.some(({ when }) => when !== ALWAYS && matchesAny(when, file)))

/** The checks a change asks for: `[{ check, paths }]` in the order of the table, `paths` being those that ask for it (none: it always runs). */
export function pick(paths, checks = CHECKS, enough = ALWAYS_IS_ENOUGH) {
  const everything = unknownPaths(paths, checks, enough).length > 0
  const asked = checks.map((check) => ({ check, paths: check.when === ALWAYS ? [] : paths.filter((file) => matchesAny(check.when, file)) }))
  const wanted = asked.filter(({ check, paths: own }) => everything || check.when === ALWAYS || own.length > 0)
  const names = new Set(wanted.map(({ check }) => check.name))
  if (wanted.some(({ check }) => check.builds)) names.add("lean-build")
  return asked.filter(({ check }) => names.has(check.name) && !names.has(check.within))
}

/** The changed paths that can change the result of `check`. */
export function affecting(check, paths, checks = CHECKS, enough = ALWAYS_IS_ENOUGH) {
  const unknown = new Set(unknownPaths(paths, checks, enough))
  return paths.filter((file) => {
    if (check.reads === CODE) return !isPlan(file)
    if (check.when === ALWAYS) return true
    return unknown.has(file) || matchesAny([...check.when, ...(check.reads ?? [])], file)
  })
}
