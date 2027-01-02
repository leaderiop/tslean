import { existsSync, globSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { REGENERATED } from "../scripts/check-plan.mjs"
import { ALSO_FIRST } from "../scripts/lib/first-stage.mjs"
import { aboutTheReuse, affecting, ALWAYS, ALWAYS_IS_ENOUGH, asksFor, CHECKS, CONFIG_ROWS, FIRST_STAGE, FRONT_SUITE, GENERATED, givesOneResult, insideSlot, leftToTheSentinel, MAKERS, matchesAny, NOT_MADE, notASuite, pick, runOnce, runsWhole, SUITES, TEST_LISTERS, testsNaming, unjudged, unknownPaths, whyNoTest } from "../scripts/lib/gate-rules.mjs"
import { MADE_BY_STEP } from "../scripts/lib/generators.mjs"
import { recorded } from "../scripts/lib/made-record.mjs"
import { CLOSE, FIGURE_DOCUMENTS, FIGURE_FILE, figuresIn, OPEN } from "../scripts/lib/qadi-figure.mjs"
import { TS_LEAN_FILES, TSLEAN_FILES } from "../scripts/lib/step-record.mjs"
import { STRESS_TESTS } from "../scripts/lib/stress-lane.mjs"
import { staticImports, worktree } from "../scripts/lib/test-record.mjs"
import { outputOf } from "./support/run-command.mjs"

/** The table of the gate before a merge (T-P6-385). It asks this repository which files there are; the runner is tested in the other files of the gate. */

const ROOT = path.resolve(import.meta.dirname, "..")
const names = (...paths: string[]): string[] => pick(paths).map(({ check }) => check.name)
const FIRST = ["documents", "plan-state", "static-steps", "guards", "source-readers", "source-rows"]

describe("the table (T-P6-385)", () => {
  it("every change runs the quick checks, and a change of the plan, of the evidence or of a row of the test lists nothing more", () => {
    expect(names()).toEqual(FIRST)
    expect(names(".harness/02-spec-writing/README.md", ".plan/TRACKER.md", ".tasks/decisions/D-1.md", "docs/a.md", ".reports/tsl/x.json", "fixtures/README.md", "fixtures/provenance/apps_a.ts.md", CONFIG_ROWS)).toEqual(FIRST)
  })

  it("a path no rule knows asks for every check, also beside a known one", () => {
    // Those of `within` are run by the check that contains them.
    const all = CHECKS.filter(({ within }) => within === undefined).map(({ name }) => name)
    for (const file of ["vitest.config.ts", "pnpm-lock.yaml", "package.json", "packages/front/package.json", "packages/front/tsconfig.json", "lean-toolchain", "lakefile.toml", "src/cli.ts", "packages/new/src/index.ts", "fixtures/new/a.ts", "fixtures/apps/a.ts", "a file"]) {
      expect(unknownPaths(["spec/README.md", file]), file).toEqual([file])
      expect(names("spec/README.md", file), file).toEqual(all)
    }
  })

  it("the text of the compiled audit program alone asks for the test that builds it and compares the hash (T-P6-614)", () => {
    expect(names("lean/TsLeanJudge.lean")).toContain("compiled-judge")
    // It also holds the committed hashes of TsLean against its sources: a change without new hashes is red there (T-P6-474).
    for (const file of ["lean/TsLean.lean", "lean/TsLean/Num.lean", "lean/TsLean/Lib/Date.lean"]) expect(names(file), file).toContain("compiled-judge")
    expect(JSON.stringify(CHECKS.find(({ name }) => name === "compiled-judge")!.run)).toContain("packages/cli/test/lean-own-library.test.ts")
    expect(names("packages/cli/src/lean/judge-built.ts")).toContain("cli-suite")
  })

  it("the program that hands over a proof library alone asks for its tests (T-P6-474)", () => {
    for (const file of ["lean/TsLeanCarry.lean", "lean/TsLeanCarry/Take.lean"]) expect(names(file), file).toContain("carrier")
  })

  it("a name in the table is a name of the repository, no name is used twice, and `within` names a check", () => {
    const all = CHECKS.map(({ name }) => name)
    expect(new Set(all).size).toBe(all.length)
    for (const { name, when, reads, within, why } of CHECKS) {
      expect(why, name).not.toBe("")
      if (within !== undefined) expect(all, name).toContain(within)
      for (const pattern of [...(when === ALWAYS ? [] : when), ...(Array.isArray(reads) ? reads : []), ...ALWAYS_IS_ENOUGH.filter((entry) => entry !== CONFIG_ROWS)] as string[]) {
        expect(existsSync(path.join(ROOT, pattern.split("*")[0]!.replace(/[^/]*$/, (tail) => (pattern.includes("*") ? "" : tail)))), `${name}: ${pattern}`).toBe(true)
      }
    }
  })

  it("each named test file and check-step is there, and each check-step but 68 has a row", () => {
    const named = new Set<string>()
    for (const { name, run } of CHECKS) {
      for (const command of typeof run === "function" ? run({ paths: [], tasks: ["T-X-1"] }) : run) {
        for (const word of command) {
          if (/^(?:packages|tests|spec|scripts)\/.*\.(?:ts|mjs)$/.test(word)) expect(existsSync(path.join(ROOT, word)), `${name}: ${word}`).toBe(true)
          if (/^\d\d-/.test(word)) named.add(`${word}.mjs`)
        }
      }
    }
    const steps = readdirSync(path.join(ROOT, "scripts/check-steps")).filter((file) => /^\d\d-.*\.mjs$/.test(file)).sort()
    // 68 runs in no gate (D-21); 73-construct-coverage and 89-unsound-programs are test files of the suites of the front end and the translator; 87 is a demo of the mutation runs.
    expect(steps.filter((file) => !named.has(file))).toEqual(["68-test-time-budget.mjs", "73-construct-coverage.mjs", "87-mutation-demo-copy.mjs", "89-unsound-programs.mjs"])
  })

  it("a change of an input a check-step declares asks for that step, or for the comparison of the committed corpus it reads", async () => {
    const declared = ["51-lake-tslean-tests", "80-drt-pr", "81-lean-scenarios", "88-census-generality-fresh", "88-qadi-e2e-fresh", "89-generality-proofs", "90-report-claims"]
    for (const step of declared) {
      const module = (await import(path.join(ROOT, "scripts/check-steps", `${step}.mjs`))) as { inputs: { files: string[] }; FILES?: string[] }
      // A step that asks for the pinned qadi states its inputs in a function, and those of this repository in FILES.
      const inputs = module.FILES === undefined ? module.inputs : { files: module.FILES }
      const files = outputOf("git", ["ls-files", "-z", "--", ...inputs.files.filter((file) => !file.includes("node_modules")).map((file) => `:(glob)${file}`), ...inputs.files.map((file) => `:(glob)${file}/**`)], { cwd: ROOT }).split("\0").filter(Boolean)
      expect(files.length, step).toBeGreaterThan(5)
      const rows = CHECKS.filter(({ run }) => Array.isArray(run) && run.some((command) => command.includes(step)))
      expect(rows.length, step).toBe(1)
      const left = files.filter((file) => file !== "fixtures/README.md" && !file.startsWith("fixtures/provenance/") && !pick([file]).some(({ check }) => check === rows[0]))
      // Left to the sentinel but for a change of the foreign projects, of their census or of the proofs, and for one of the front end or the translator; the census also for one of the TSIR, the command line or the Lean library.
      if (step.startsWith("88") || step.startsWith("89")) {
        const sentinels = step.startsWith("89") ? /^(?:packages\/(?!front|translate)\w+\/src|lean)\// : /^(?:packages\/(?:drt|smt)\/src|lean(?!\/TsLean(?:\.lean$|\/(?:Lib\/|[^/]+\.lean$))))\//
        expect(left.filter((file) => !sentinels.test(file)), step).toEqual([])
        expect(rows[0]!.why, step).toContain("sentinel")
        continue
      }
      if (step.startsWith("51")) expect(left, step).toEqual([])
      for (const file of left) {
        expect(file, step).toMatch(/^packages\/(?:front|translate)\/src\//)
        const run = pick([file]).flatMap(({ check }) => (Array.isArray(check.run) ? check.run.flat() : []))
        expect(run, file).toContain("74-corpus-lean")
        if (file.startsWith("packages/front/")) expect(run, file).toContain("72-tsir-goldens")
      }
    }
  })

  /** The checks of the sentinel that were red since 2026-12-24 for a reason of the code: a merge that brought it, what it changed, the check that sees it. */
  it.each([
    ["bd2c6d424", "T-P6-135", ["packages/drt/test/tsrunner.test.ts"], "static-steps", "82-lean-seam"],
    ["62bd1a1b7", "T-P6-164", ["packages/translate/src/convert.ts"], "guards", "tests/declaration-lens-guard.test.ts"],
    ["49d5dcb4b", "T-P6-209", ["lean/TsLean/String.lean"], "digest", "packages/cli/test/verify.test.ts"],
    ["4284993a1", "T-P6-154", ["packages/front/test/a.test.ts"], "static-steps", "65-mutation"],
    ["05ec8e284", "T-P6-234", ["packages/translate/src/convert.ts"], "cli-pins", "packages/cli/test/scale-bound.test.ts"],
    ["ffeb83b91", "T-P6-309", ["packages/translate/test/unsound-programs.test.ts"], "source-readers", "tests/gates-on-the-repository.test.ts"],
    ["464e4f6f1", "T-P6-258", ["packages/front/test/a.test.ts"], "source-readers", "tests/vitest-projects.test.ts"],
    ["f493a8ad4", "T-P6-363", ["scripts/record-tsir.mjs"], "source-rows", "packages/front/test/receiver-mutation.test.ts"],
    ["38d7bd4b3", "T-P6-296", ["packages/translate/src/convert.ts"], "plan-state", "scripts/plan-checks.mjs"],
    ["38d7bd4b3", "T-P6-363", ["packages/translate/test/a.ts"], "source-readers", "tests/test-tree-purity.test.ts"],
    ["718587e1f", "T-P6-367", ["packages/front/src/extract.ts"], "recorded-tsir", "scripts/record-tsir.mjs"],
    ["c66ee8e08", "T-P6-293", ["packages/front/test/a.test.ts"], "source-readers", "tests/gates-on-the-repository.test.ts"],
    ["49fc35ff4", "T-P6-361", ["packages/front/src/lower/expr/call.ts"], "source-readers", "packages/tsir/test/spread-calls.test.ts"],
    ["in script-tests", "T-P6-429", ["packages/translate/src/operations.ts"], "source-readers", "tests/import-layers-translate.test.ts"],
    ["red in a gate after 19 minutes", "T-P6-697", ["packages/front/src/documented-contracts.ts"], "source-readers", "tests/import-layers.test.ts"],
    ["red in a gate after 69 minutes", "T-P6-605", ["packages/front/test/a-node-without-an-answer.test.ts"], "source-rows", "packages/front/test/program-config.test.ts"],
    ["planted by a reviewer", "T-P6-453", ["packages/front/src/extract.ts"], "source-readers", "packages/front/test/src-memo-order.test.ts"],
    ["planted by a reviewer", "T-P6-453", ["packages/translate/src/operations.ts"], "source-readers", "packages/translate/test/module-load-order.test.ts"],
  ])("red %s (%s) is seen before the merge", (_commit, _task, paths, name, word) => {
    const { check, paths: own } = pick(paths).find((entry) => entry.check.name === name)!
    const commands = typeof check.run === "function" ? check.run({ paths: own, tasks: ["T-X-1"] }) : check.run
    expect(commands.flat()).toContain(word)
  })

  it("a document of fixtures/analyze-claims asks for what reads it, not for every check (T-P6-411)", () => {
    const file = "fixtures/analyze-claims/drt-ran-nothing.json"
    expect(unknownPaths([file])).toEqual([])
    const names = pick([file]).filter(({ check }) => check.when !== ALWAYS).map(({ check }) => check.name)
    expect(names).toEqual(expect.arrayContaining(["cli-suite", "features", "report-claims"]))
    expect(names).not.toContain("front-suite")
  })

  it("a row about a fixture that deviates asks for the checks of the report, its row of provenance for nothing more (T-P6-439, T-P6-456)", () => {
    const names = (file: string) => pick([file]).filter(({ check }) => check.when !== ALWAYS).map(({ check }) => check.name)
    expect(names("fixtures/DEVIATIONS.md")).toEqual(["lean-build", "digest", "report-claims", "data-readers"])
    expect(names("fixtures/README.md")).toEqual([])
    expect(names("fixtures/provenance/apps_a.ts.md")).toEqual([])
  })

  it("the proofs about the foreign projects are asked for by the front end and the translator, not by a document (T-P6-494)", () => {
    for (const file of ["packages/front/src/extract.ts", "packages/translate/src/convert.ts"]) {
      const { check } = pick([file]).find(({ check: { name } }) => name === "generality-proofs")!
      expect((check.run as string[][]).flat(), file).toContain("89-generality-proofs")
      // Beside the others, and what it needs is built before it.
      expect(["first" in check, "last" in check, "compiles" in check, check.builds], file).toEqual([false, false, false, true])
    }
    for (const file of ["docs/cli.md", "packages/front/test/a.test.ts"]) expect(names(file), file).not.toContain("generality-proofs")
  })

  it("the census of the foreign projects is asked for by each package that it runs and by the Lean library, not by a document (T-P6-613)", () => {
    for (const file of ["packages/front/src/extract.ts", "packages/tsir/src/schema.ts", "packages/translate/src/convert.ts", "packages/cli/src/tsl-c3.ts", "lean/TsLean.lean", "lean/TsLean/Result.lean"]) expect(names(file), file).toContain("generality-census")
    for (const file of ["docs/cli.md", "packages/front/test/a.test.ts", "lean/TsLean/Tests/Value.lean"]) expect(names(file), file).not.toContain("generality-census")
  })

  it("a changed test file starts the rows that hold a list against the test files (red 987b2fbe8, T-P6-494)", () => {
    for (const file of ["tests/mutation-incremental.test.ts", "packages/translate/test/a.test.ts", "features/a.steps.test.ts"]) expect(names(file), file).toContain("test-lists")
    expect(names("scripts/gate.mjs")).not.toContain("test-lists")
    const [command] = commandsOf("test-lists", "tests/mutation-incremental.test.ts")
    expect(command).toContain("tests/run-check.test.ts")
    const rows = new RegExp(command!.at(-1)!)
    expect(command!.at(-2)).toBe("-t")
    expect("a test file that starts Stryker, a ledger run, an enumeration or a DRT mutant run is listed, and every listed file does").toMatch(rows)
  })

  it("a row chosen by its name is there: vitest says nothing of a name that no test has", () => {
    const has = (file: string, name: string): boolean => new RegExp(`\\b(?:it|test)(?:\\.each\\([^]*?\\))?\\("[^"\\n]*(?:${name})`).test(readFileSync(path.join(ROOT, file), "utf8"))
    for (const [file, rows] of TEST_LISTERS) for (const row of rows) expect(has(file, row), `${file}: ${row}`).toBe(true)
    expect(has("tests/run-check.test.ts", "no such row")).toBe(false)
  })

  it("a pattern is the whole path: no other folder, no deeper one, no other character for a dot", () => {
    for (const file of ["old/packages/front/src/a.ts", "stryker.config.d/a.mjs", "tests-old/gate.test.ts", "fixtures/READMEXmd", "packages/front/srcs/a.ts"]) expect(unknownPaths([file]), file).toEqual([file])
  })

  it("a contained check does not run beside the one that contains it, and a check that starts Lean brings the build", () => {
    expect(names("packages/tsir/src/a.ts")).toEqual(expect.arrayContaining(["digest", "cli-pins", "lean-build"]))
    const withCli = names("packages/tsir/src/a.ts", "packages/cli/src/a.ts")
    expect(withCli).toContain("cli-suite")
    expect(withCli).not.toContain("digest")
    expect(withCli).not.toContain("cli-pins")
    expect(names("packages/smt/test/a.ts")).toEqual([...FIRST, "test-lists", "lean-build", "gate-readers", "tests-of-the-reuse", "smt-suite", "script-tests"])
  })

  it("a check whose step builds what lean-build leaves out is marked: two such never build at once (T-P6-499)", () => {
    const built = (command: readonly string[]): string[] => command.filter((step) => step.startsWith("lake-build:") || /^\d\d-lake-/.test(step))
    const { run } = CHECKS.find(({ name }) => name === "lean-build")!
    const before = built((run as string[][]).flat())
    expect(before.length).toBeGreaterThan(4)
    const compiling = CHECKS.filter((check) => check.name !== "lean-build" && Array.isArray(check.run) && built(check.run.flat()).some((step) => !before.includes(step))).map(({ name }) => name)
    expect(compiling).toEqual(["library", "first-proofs"])
    expect(CHECKS.filter((check) => "compiles" in check).map(({ name }) => name)).toEqual([...compiling, "changed-steps"])
  })

  const commandsOf = (name: string, ...files: string[]): readonly (readonly string[])[] => {
    const { check, paths, everything } = pick(files).find(({ check: { name: own } }) => own === name)!
    return typeof check.run === "function" ? check.run({ paths, tasks: ["T-X-1"], everything }) : check.run
  }

  it("a changed test file runs the suite of its package; any change of code starts a green suite again, one of the plan does not", () => {
    expect(names("packages/cli/test/report.test.ts")).toEqual([...FIRST, "test-lists", "lean-build", "gate-readers", "tests-of-the-reuse", "cli-suite", "cli-first", "other-node-first", "other-node-suite", "script-tests"])
    const suites = CHECKS.filter(({ name }) => name.endsWith("-suite"))
    expect(suites.length).toBe(7)
    for (const suite of suites) expect(affecting(suite, ["tests/a.test.ts", ".plan/TRACKER.md"]), suite.name).toEqual(["tests/a.test.ts"])
  })

  it("what the merge waits for goes first in the queue, and the stress part, which it does not wait for, does not (T-P6-433)", () => {
    const flags = (commands: readonly (readonly string[])[]) =>
      commands.filter((command) => command.includes("scripts/heavy.mjs")).map((command) => command.slice(2, command.indexOf("--")).join(" "))
    const all = CHECKS.flatMap(({ run }) => (typeof run === "function" ? [] : flags(run)))
    expect(all.length).toBeGreaterThan(5)
    expect(new Set(all)).toEqual(new Set(["--kind suite --train", "--kind suite --train --wide --stage first", "--kind suite --train --wide --stage second"]))
    const wide = CHECKS.filter(({ run }) => typeof run !== "function" && flags(run).some((words) => words.includes("--wide")))
    expect(wide.map(({ name }) => name), "eight files at a time (T-P6-703)").toEqual(["front-suite", "front-first", "translate-suite", "translate-first", "cli-suite", "cli-first", "drt-suite", "drt-first"])
    expect(flags(commandsOf("support-readers", "packages/translate/test/support/recorded-program.ts"))).toEqual(["--kind suite --train"])
    expect(flags(FRONT_SUITE.first)).toEqual(["--kind suite --train --wide --part first --stage second"])
    expect(flags(FRONT_SUITE.cheap.first)).toEqual(["--kind suite --train --wide --part first --stage first"])
    expect(flags(FRONT_SUITE.stress)).toEqual(["--kind suite --part stress"])
  })

  it("the first stage of a round: each long check in it is named with a reason, and a suite in two stages is two rows that the same paths ask for (T-P6-832)", () => {
    expect(CHECKS.filter(({ stage }) => stage === 1).map(({ name }) => name).sort()).toEqual([...FIRST_STAGE.keys()].sort())
    for (const [name, why] of FIRST_STAGE) expect(why, name).not.toBe("")
    // What a red quick check ends (T-P6-856). A check whose result is kept for each file is none of them.
    expect(CHECKS.filter(givesOneResult).map(({ name }) => name).sort()).toEqual(["generality-census", "lean-scenarios", "outcomes", "qadi-e2e", "throw-free"])
    expect(CHECKS.filter(({ planOnly }) => planOnly).map(({ name }) => name)).toEqual(["plan-state"])
    const two = CHECKS.filter(({ name }) => name.endsWith("-first"))
    expect(two.map(({ name }) => name)).toEqual(["front-first", "translate-first", "cli-first", "drt-first", "other-node-first"])
    for (const { name, when, reads } of two) expect(CHECKS.find((row) => row.name === name.replace("-first", "-suite")), name).toMatchObject({ when, reads })
    for (const file of ALSO_FIRST.keys()) expect(existsSync(path.join(ROOT, file)), file).toBe(true)
  })

  it("the test files that a change adds or edits run under the Node of .node-version too, in two stages; no other path asks for it (T-P6-893)", () => {
    const files = ["tests/gate-table.test.ts", "packages/front/test/what-a-load-gives.test.ts"]
    const command = (part: string) => [["node", "scripts/heavy.mjs", "--kind", "suite", "--train", "--wide", "--", "node", "scripts/other-node.mjs", "--stage", part, ...files]]
    expect(commandsOf("other-node-first", ...files, "scripts/gate.mjs", "tests/gone.test.ts")).toEqual(command("first"))
    expect(commandsOf("other-node-suite", ...files)).toEqual(command("second"))
    expect(commandsOf("other-node-suite", "tests/gone.test.ts"), "one that is removed").toEqual([])
    expect(names("packages/front/src/tsapi.ts", "tests/support/run-command.mjs", "packages/front/test/support/scale-projects.ts").filter((name) => name.startsWith("other-node"))).toEqual([])
    // Another run of a file is no reason to leave it out of its suite.
    expect(runsWhole(command("second")[0]!)(files[0]!)).toBe(false)
  })

  it("the two longest suites of the queue are those of cli and front, and the next is that of translate: a landing begins with them (T-P6-703)", () => {
    const suites = CHECKS.filter((check) => check.first !== true && check.last !== true && Array.isArray(check.run) && check.run.some((command: readonly string[]) => command.includes("scripts/heavy.mjs")))
    expect(suites.sort((a, b) => b.seconds - a.seconds).slice(0, 3).map(({ name }) => name)).toEqual(["cli-suite", "front-suite", "translate-suite"])
  })

  it("each generated file names a check of the table, or none, and the checks it names cover the class of PROTOCOL §8 (T-P6-437)", () => {
    const all = CHECKS.map(({ name }) => name)
    for (const [file, name] of GENERATED) if (name !== null) expect(all, String(file)).toContain(name)
    const artifacts = REGENERATED.map(({ glob }) => glob.replace("**", "x")).filter((file) => !file.endsWith("/TRACKER.md"))
    expect(artifacts.length).toBeGreaterThanOrEqual(5)
    expect(unjudged(artifacts, all)).toEqual([])
    expect(unjudged([...artifacts, "packages/front/src/a.ts", "fixtures/README.md"], [])).toEqual(artifacts)
    expect(unjudged([".reports/tsl/verify/report.json", ".reports/tsl/drt/pr.json"], all)).toHaveLength(2)
    // `digest` runs inside the suite that contains it.
    expect(unjudged(["packages/cli/test/golden/corpus.report.digest.json"], ["cli-suite"])).toEqual([])
  })

  describe("what a check compares with a fresh run is made before the gate, or by the check (T-P6-684)", () => {
    /** The command without what does not decide what it writes. */
    const bare = (command: readonly string[]) => command.filter((word) => !["node", "--experimental-strip-types", "--check", "--write", "--build", "--all"].includes(word)).join(" ")
    const made = MAKERS.map(({ run }) => insideSlot(run))
    /** What no landing can make: each with the reason. */
    const NOTHING_TO_MAKE = new Map([
      ["scripts/spec-changes.mjs", "gate.mjs --merge gives the records their rows, under the lock over main"],
    ])

    it("each `--check` that the table runs, itself or in a check-step, has its command in MAKERS", () => {
      const everything = CHECKS.flatMap(({ run }) => (typeof run === "function" ? run({ paths: [], tasks: [], everything: true }) : run)).map((command) => insideSlot(command) as string[])
      const ofSteps = everything.filter((command) => command.includes("--step")).flatMap((command) => command.slice(command.indexOf("--step") + 1)).filter((name) => /^\d\d-/.test(name))
        .flatMap((name) => [...readFileSync(`scripts/check-steps/${name}.mjs`, "utf8").matchAll(/\[([^[\]]*"--check"[^[\]]*)\]/g)].map(([, words]) => JSON.parse(`[${words!.trim().replace(/,$/, "")}]`) as string[]))
      const comparing = [...everything, ...ofSteps].filter((command) => command.includes("--check")).map(bare)
      expect(comparing.length).toBeGreaterThanOrEqual(8)
      expect(comparing.filter((command) => !made.map(bare).includes(command) && !NOTHING_TO_MAKE.has(command))).toEqual([])
    })

    it("so has each script that is called a generator and is not run by hand, and each variable with which a test writes what it compares", () => {
      const scripts = globSync("scripts/gen-*.mjs")
      const variables = globSync(["packages/*/test/**/*.test.ts", "tests/*.test.ts"]).flatMap((file) => [...readFileSync(file, "utf8").matchAll(/process\.env\.(TSL_UPDATE_\w+)/g)].map(([, name]) => `${name}=1`))
      expect(scripts.length).toBeGreaterThan(5)
      expect(variables.length).toBeGreaterThan(0)
      expect([...scripts, ...variables].filter((name) => !made.flat().includes(name) && whyNoTest(name) === null)).toEqual([])
    })

    it("each file that a check compares is made, or has its reason", () => {
      for (const [file, check] of GENERATED) {
        const maker = MAKERS.find(({ writes }) => writes.some(([pattern]) => pattern === file))
        const reason = NOT_MADE.find(([pattern]) => pattern === file)?.[2]
        expect(maker?.check ?? reason, String(file)).toBeTruthy()
        if (maker !== undefined) expect(maker.check).toBe(check)
      }
      expect(GENERATED.find(([file]) => file === FIGURE_FILE)).toEqual([FIGURE_FILE, "qadi-e2e"])
    })

    it("a step that makes files itself stands in the row that compares them, and the gate lets it take a record and offer the files", () => {
      const steps = MAKERS.flatMap(({ check, step, run }) => (step === undefined ? [] : [{ check, step, run }]))
      expect(steps.map(({ step }) => step).sort()).toEqual([...MADE_BY_STEP.keys()].sort())
      for (const { check, step, run } of steps) {
        const command = (CHECKS.find(({ name }) => name === check)!.run as string[][])[0]!
        expect(command).toContain(step)
        expect(command.slice(2, 4)).toEqual(["--step", "--kept"])
        expect(insideSlot(run)).toEqual(MADE_BY_STEP.get(step))
      }
    })

    it("nothing but the runner writes the record of a check-step, after the step's own run", () => {
      const writers = globSync("scripts/**/*.mjs").filter((file) => /^(?! \*).*\bopenRecord\b.*step-record\.mjs/m.test(readFileSync(file, "utf8")))
      // The census records Lean's answer under a name of its own, which is no step.
      expect(writers.sort()).toEqual(["scripts/run-check.mjs", "scripts/tsl-census.mjs"])
      expect(readFileSync("scripts/tsl-census.mjs", "utf8").match(/openRecord\(\{ file: "([^"]*)"/g)).toEqual(['openRecord({ file: "88-qadi-e2e-fresh (Lean)"'])
    })

    it("what a commit of the plan writes is no input of the four steps; of the documents only the sentence between the marks is", () => {
      // By the text: two of them cannot say their inputs where there is no checkout of qadi.
      const plan = /"(?:\.plan|\.tasks|\.github|docs)[/"]|FIGURE_DOCUMENTS/
      for (const step of MADE_BY_STEP.keys()) expect(readFileSync(`scripts/check-steps/${step}.mjs`, "utf8"), step).not.toMatch(plan)
      expect(JSON.stringify([...TS_LEAN_FILES, ...TSLEAN_FILES])).not.toMatch(plan)
      const root = mkdtempSync(path.join(os.tmpdir(), "figures-"))
      try {
        const written = (around: string, sentence: string) => {
          for (const file of FIGURE_DOCUMENTS) {
            mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
            writeFileSync(path.join(root, file), `${around}\n${OPEN}\n${sentence}\n${CLOSE}\n${around}`)
          }
          return figuresIn(root)
        }
        expect(written("a commit of the plan", "1")).toEqual(written("a", "1"))
        expect(written("a", "2")).not.toEqual(written("a", "1"))
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    })

    it("a long one is asked for when its check is; that of the number of qadi for the pipeline too", () => {
      const asked = (file: string) => MAKERS.filter((maker) => maker.step !== undefined && asksFor(maker, [file])).map(({ check }) => check)
      expect(asked("docs/a.md")).toEqual([])
      expect(asked("packages/translate/src/a.ts")).toEqual(["generality-census", "qadi-e2e"])
      expect(asked("lean/TsLean/Lib/Any.lean")).toEqual(["generality-census", "qadi-e2e", "lean-scenarios"])
      expect(asked("scripts/lib/step-record.mjs")).toEqual(["qadi-e2e"])
      expect(asked(".plan/KPI-GATES.md")).toEqual([])
      expect(asked("nobody-knows-it")).toHaveLength(4)
    })
  })

  it("a changed support file runs the tests of other packages that use it, also through another support file", () => {
    const run = commandsOf("support-readers", "packages/translate/test/support/recorded-program.ts").flat()
    expect(run).toEqual(expect.arrayContaining(["packages/cli/test/clock-reads.test.ts", "packages/cli/test/analyze.test.ts"]))
    expect(run.filter((file) => /^(?:tests|packages\/translate)\//.test(file))).toEqual([])
    expect(commandsOf("support-readers", "packages/drt/test/unknown-lean.ts").flat()).toContain("packages/translate/test/unknown-inspection.test.ts")
    expect(names("lean/TsLean/Tests/Value.lean")).toContain("tsir-suite")
    expect(names("lean/TsLean/Tests/Map.lean")).not.toContain("tsir-suite")
  })

  describe("no two checks of a gate run one test file (T-P6-746)", () => {
    const GOLDEN = "fixtures/golden/tsir/apps__field-path-project.tsir.json"
    const READER = "packages/cli/test/verify.test.ts"
    /** The jobs of a gate for these changes, as scripts/gate.mjs makes them; `first`: with the front suite in its two parts. */
    const jobsOf = (paths: string[], first = false) => {
      const jobs = pick(paths).map(({ check, paths: own, everything }) => ({ name: check.name, commands: typeof check.run === "function" ? check.run({ paths: own, tasks: ["T-X-1"], everything }) : check.run }))
      return runOnce(first ? [...jobs.map((job) => (job.name === "front-suite" ? { ...job, commands: FRONT_SUITE.first } : job)), { name: "front-stress", commands: FRONT_SUITE.stress }] : jobs)
    }
    const whoRuns = (jobs: ReturnType<typeof jobsOf>, file: string): string[] => jobs.filter(({ commands }) => commands.some((command) => runsWhole(command)(file))).map(({ name }) => name)
    const filesOf = (jobs: ReturnType<typeof jobsOf>, name: string): string[] => jobs.find((job) => job.name === name)!.commands.flat().filter((word) => word.endsWith(".test.ts"))

    it("a changed golden makes each of its readers run once: in the check of the readers, or in the suite that is asked for beside it", () => {
      const alone = jobsOf([GOLDEN])
      const readers = filesOf(alone, "data-readers")
      expect(readers.length).toBeGreaterThan(50)
      expect(whoRuns(alone, READER)).toEqual(["data-readers"])
      const beside = jobsOf([GOLDEN, "packages/cli/src/main.ts", "packages/translate/src/program.ts"])
      expect(whoRuns(beside, READER)).toEqual(["cli-suite"])
      for (const file of readers) expect(whoRuns(beside, file).filter((name) => name !== "guards" && name !== "source-readers"), file).toHaveLength(1)
      expect(beside.find(({ name }) => name === "data-readers")).toMatchObject({ left: { "cli-suite": filesOf(alone, "data-readers").filter((file) => file.startsWith("packages/cli/")) } })
      // The suite that got them is never green from before the change.
      for (const name of ["cli-suite", "translate-suite"]) expect(affecting(CHECKS.find((check) => check.name === name)!, [GOLDEN]), name).toEqual([GOLDEN])
    })

    it("a changed script: the test files of a package run in its suite when that is asked for, and else beside the script; the changed paths of the command stay (T-P6-885)", () => {
      const SCRIPT = "tests/support/run-command.mjs"
      const SOURCE = "packages/cli/test/verify.test.ts"
      const ofPackages = (jobs: ReturnType<typeof jobsOf>) => {
        const command = jobs.find(({ name }) => name === "script-tests")!.commands[0]!
        return command.slice(command.indexOf("--tests-only") + 1).filter((word) => word.startsWith("packages/"))
      }
      const alone = ofPackages(jobsOf([SCRIPT]))
      expect(alone.filter((file) => file.startsWith("packages/cli/")).length).toBeGreaterThan(5)
      const beside = jobsOf([SCRIPT, SOURCE])
      const job = beside.find(({ name }) => name === "script-tests")!
      expect(ofPackages(beside)).toEqual(alone.filter((file) => !file.startsWith("packages/cli/")))
      expect(job.left).toEqual({ "cli-suite": alone.filter((file) => file.startsWith("packages/cli/")) })
      expect(job.commands[0]).toContain(SOURCE)
      for (const file of alone) expect(whoRuns(beside, file).filter((name) => name === "script-tests" || name === "cli-suite"), file).toHaveLength(1)
      // The stress part runs beside the merge, which does not wait for it: its files stay.
      const stress = STRESS_TESTS.find((file) => file.startsWith("packages/front/"))!
      const own = { name: "script-tests", commands: [["node", "scripts/run-check.mjs", "--tests-only", stress]] }
      expect(runOnce([own, { name: "front-suite", commands: FRONT_SUITE.first }])[0]!.commands).toEqual(own.commands)
      expect(runOnce([own, { name: "front-suite", commands: FRONT_SUITE.whole }])[0]!.commands).toEqual([])
    })

    /** Each check of readers with the tracked files that ask for it, and the test files that these ask for. The support files of one package are asked together: they ask for the same tests outside it. */
    const readerJobs = () => {
      const files = outputOf("git", ["ls-files", "-z"], { cwd: ROOT }).split("\0").filter((file) => file !== "")
      return CHECKS.filter(({ name }) => ["data-readers", "document-readers", "support-readers"].includes(name)).flatMap((check) => {
        const own = files.filter((file) => check.when !== ALWAYS && matchesAny(check.when, file))
        const groups = check.name === "support-readers" ? [...Map.groupBy(own, (file) => file.split("/")[1]!).values()] : own.map((file) => [file])
        return groups.map((paths) => ({ name: check.name, paths, tests: (check.run as (of: object) => string[][])({ paths, tasks: [], everything: false }).flat().filter((word) => word.endsWith(".test.ts")) }))
      })
    }

    it("no tracked data file loses a reader to a check that it does not make old, whichever check runs beside it", () => {
      const others = CHECKS.filter(({ name }) => !["data-readers", "document-readers", "support-readers"].includes(name)).map((check) => ({
        check, name: check.name, commands: typeof check.run === "function" ? check.run({ paths: ["package.json"], tasks: ["T-X-1"], everything: true }) : check.run,
      }))
      // One at a time: beside the suite of its package, which reads all code, a check that takes a file wrongly would not show.
      const takers = new Map<string, (typeof CHECKS)[number][]>()
      const takersOf = (name: string, test: string) => {
        const key = `${name} ${test}`
        if (!takers.has(key)) takers.set(key, others.filter((other) => runOnce([other, { name, commands: [["npx", "vitest", "run", test]] }]).at(-1)!.commands.length === 0).map(({ check }) => check))
        return takers.get(key)!
      }
      const lost = new Set<string>()
      let pairs = 0
      for (const { name, paths, tests } of readerJobs()) for (const test of tests) for (const file of paths) {
        pairs += 1
        for (const taker of takersOf(name, test)) if (affecting(taker, [file]).length === 0) lost.add(`${test} is left to ${taker.name}, which a change of ${file} does not make old`)
      }
      expect(pairs).toBeGreaterThan(5000)
      expect([...takers.values()].flat().length).toBeGreaterThan(50)
      expect([...lost]).toEqual([])
    }, 120_000)

    it("no reader of the table is a stress test: asked alone, the check would leave it to the front suite, which runs it behind the merge", () => {
      const asked = new Set(readerJobs().flatMap(({ tests }) => tests))
      expect(asked.size).toBeGreaterThan(60)
      expect(STRESS_TESTS.filter((file) => asked.has(file))).toEqual([])
    })

    it("a file stays with its reader when the other check runs it in part, without what tests share, or behind the merge", () => {
      expect(runsWhole(["npx", "vitest", "run", READER, "-t", "one row"])(READER)).toBe(false)
      expect(runsWhole(["env", "TSL_TEST_FRESH=1", "npx", "vitest", "run", READER])(READER)).toBe(false)
      expect(runsWhole(["node", "scripts/tests-of-packages.mjs", READER, "--tests-only", "tests/a.test.ts"])(READER), "a changed file that is only named").toBe(false)
      expect(runsWhole(["node", "scripts/check-gate-readers.mjs", "--any", READER])(READER)).toBe(false)
      const stress = STRESS_TESTS.find((file) => file.startsWith("packages/front/"))!
      expect([FRONT_SUITE.first, FRONT_SUITE.stress, FRONT_SUITE.whole].map(([command]) => runsWhole(command!)(stress))).toEqual([false, false, true])
      expect(FRONT_SUITE.first.map((command) => runsWhole(command)("packages/front/test/front-hygiene.test.ts"))).toEqual([true])
    })

    it("the three checks of readers take kept results, and two of them share no file", () => {
      const jobs = jobsOf([GOLDEN, "Contracts/README.md", "packages/translate/test/support/value-printer.ts", "packages/drt/test/unknown-lean.ts"])
      const mine = jobs.filter(({ name }) => ["data-readers", "document-readers", "support-readers"].includes(name))
      expect(mine).toHaveLength(3)
      for (const { name, commands } of mine) for (const command of commands) expect(insideSlot(command).slice(0, 3), name).toEqual(["node", "scripts/test-record.mjs", "run"])
      const files = mine.flatMap(({ name }) => filesOf(jobs, name))
      expect(files).toEqual([...new Set(files)])
    })
  })

  it("a test about what tests share runs once more where they share nothing, when it or a helper of it changed (red 9c71f40be, T-P6-579)", () => {
    const [sweep, panics, cache] = ["sweep-program-reuse", "kept-checker-panic-runs", "extract-cache"].map((name) => `packages/front/test/${name}.test.ts`) as [string, string, string]
    const files = (...paths: string[]) => commandsOf("tests-of-the-reuse", ...paths).flat().filter((word) => word.endsWith(".test.ts"))
    expect(commandsOf("tests-of-the-reuse", sweep)).toEqual([expect.arrayContaining(["env", "TSL_TEST_FRESH=1", "vitest"])])
    expect(files(sweep)).toEqual([sweep])
    // The kept process is used by two of them, and the switch by all.
    expect(files("packages/front/test/support/kept-checker.ts")).toEqual(expect.arrayContaining([sweep, panics]))
    expect(files("packages/front/test/support/reuse.ts")).toEqual(expect.arrayContaining([sweep, panics, cache]))
    // A fixture that two of them open, by its folder; one that the third opens; and one that none does.
    expect(files("packages/front/test/fixtures/panic-collect/ports.ts")).toEqual([panics, sweep])
    expect(files("packages/front/test/fixtures/identity/input.ts")).toContain(cache)
    expect(files("packages/front/test/fixtures/no-such-folder/no-such-file.ts")).toEqual([])
    // What every test loads: these two files, so far.
    const setUp = "packages/translate/test/support/no-defects.ts"
    const settings = readFileSync(path.join(ROOT, "vitest.config.ts"), "utf8")
    expect(settings).toContain(`const NO_DEFECTS = path.join(import.meta.dirname, "${setUp}")`)
    expect(settings.match(/setupFiles.*/g)).toEqual(['setupFiles: ["scripts/lib/leftovers-setup.mjs"],', "setupFiles: [NO_DEFECTS],"])
    for (const file of [setUp, "scripts/lib/leftovers-setup.mjs"]) expect(files(file)).toEqual(expect.arrayContaining([sweep, panics, cache]))
    // Not a test that is about something else, or that is gone.
    expect(files("packages/front/test/tsapi.test.ts", "packages/front/test/none.test.ts")).toEqual([])
    expect(aboutTheReuse(null)).toEqual(expect.arrayContaining([sweep, panics, cache]))
  })

  it("a change of what throws nothing, or of where the model fails, asks for the whole comparison with Node (T-P6-573)", () => {
    const shares = Array.from({ length: 6 }, (_, i) => `packages/translate/test/throw-free-programs-${i + 1}.test.ts`)
    const rules = ["packages/front/src/effects.ts", "packages/front/src/throws.ts", "packages/front/src/registry/effect.ts", "packages/tsir/src/builtins/throws.ts", "packages/tsir/src/builtins/catalogue.ts", "packages/translate/src/expr/assume-cast.ts"]
    const failing = (...places: string[]) => outputOf("git", ["grep", "-lE", "failModel|NARROW_FAIL|getDM", "--", ...places], { cwd: ROOT }).split("\n").filter((file) => file !== "")
    const [library, translator] = [failing(":(glob)lean/TsLean/*.lean", "lean/TsLean/Lib/"), failing("packages/translate/src/")]
    expect([library.length > 10, translator.length > 10]).toEqual([true, true])
    for (const file of [...rules, ...library, ...translator, "packages/translate/test/fixtures/throw-free-compared/not-compared.json"]) expect(names(file), file).toContain("throw-free")
    expect(names("packages/front/src/lower/gen.ts")).not.toContain("throw-free")
    expect(names("lean/TsLean/Tests/Map.lean")).not.toContain("throw-free")
    expect(CHECKS.filter(({ leads }) => leads).map(({ name }) => name), "what a gate runs first when nobody has prepared it (T-P6-794)").toEqual(["throw-free"])
    const [command, ...more] = commandsOf("throw-free", rules[0]!)
    expect(more).toEqual([])
    expect(command).toEqual(expect.arrayContaining(["env", "TSL_TEST_FRESH=1", "vitest", ...shares]))
  })

  it("a changed script runs the tests that reach it: by its name, through an import, through a script that names it", () => {
    const of = (...files: string[]): string[] => testsNaming(files)
    expect(of("scripts/check-report-claims.mjs")).toEqual(expect.arrayContaining(["packages/cli/test/report.test.ts", "packages/cli/test/claims.test.ts"]))
    expect(of("scripts/lib/check-slots.mjs")).toEqual(expect.arrayContaining(["tests/check-slots.test.ts", "tests/heavy-queue.test.ts", "tests/gate.test.ts"]))
    // It is named there in a comment only.
    expect(of("packages/cli/test/report.test.ts")).not.toContain("packages/cli/test/report-wide.test.ts")
    // run-check.mjs names the reporter; no test does.
    expect(of("scripts/lib/vitest-error-reporter.mjs")).toContain("tests/run-check.test.ts")
    // Only a helper of tests/support/ names it (T-P6-551).
    expect(of("scripts/hand-mutants.mjs")).toEqual(expect.arrayContaining(["tests/hand-mutants.test.ts", "tests/hand-mutants-answers.test.ts", "tests/hand-mutants-file.test.ts"]))
    // The census imports a module that imports the pin.
    expect(of("scripts/qadi-pin.mjs")).toContain("tests/census-generality-fresh.test.ts")
    expect(of("tests/fixtures/mutation-policy/a/input.json")).toContain("tests/mutation-gate.test.ts")
    // Nobody names it; written in two halves, or this file would.
    expect(of(`scripts/${"nob"}ody.mjs`)).toEqual(["tests/check-dod-table.test.ts", "tests/longest-first-order.test.ts", "tests/pipe-11-lean-run.test.ts"])
    const run = commandsOf("script-tests", "scripts/check-plan.mjs", "tests/mutation-runner.test.ts", "tests/check-slots.test.ts")[0]!
    expect(run.slice(0, 3)).toEqual(["node", "scripts/run-check.mjs", "--tests-only"])
    expect(run).toEqual(expect.arrayContaining(["tests/check-plan.test.ts", "tests/check-slots.test.ts"]))
    expect(run).not.toContain("tests/mutation-runner.test.ts")
    // Without the files of the known failures, run-check.mjs finds these missing and is red.
    const known = JSON.parse(readFileSync(path.join(ROOT, "tests/known-failures.json"), "utf8")) as { id: string }[]
    expect(run).toEqual(expect.arrayContaining(known.map(({ id }) => id.split(" > ")[0])))
    expect(commandsOf("script-tests", "scripts/check-plan.mjs", "pnpm-lock.yaml")[0]!.at(-1)).toBe("tests/")
    // What the row runs is what the change edits, also when everything runs.
    expect(commandsOf("changed-steps", "scripts/check-steps/87-mutation-demo-copy.mjs", "pnpm-lock.yaml").flat()).toContain("87-mutation-demo-copy")
  })

  it("a change of code under packages/ asks for the tests of tests/ that read it, and a scripts path beside it for those that name it (T-P6-668)", () => {
    const [source, helper] = ["packages/front/src/extract.ts", "packages/drt/test/support/a.ts"]
    const [[...run]] = commandsOf("script-tests", source, helper) as [readonly string[]]
    expect(run.slice(0, 5)).toEqual(["node", "scripts/tests-of-packages.mjs", source, helper, "--tests-only"])
    expect(run).not.toContain("tests/check-dod-table.test.ts")
    const [[...both]] = commandsOf("script-tests", source, "scripts/check-plan.mjs") as [readonly string[]]
    expect(both.slice(0, 4)).toEqual(["node", "scripts/tests-of-packages.mjs", source, "--tests-only"])
    expect(both).toEqual(expect.arrayContaining(["tests/check-plan.test.ts", "tests/check-dod-table.test.ts"]))
    for (const file of [source, helper, "packages/smt/src/new.ts"]) expect(names(file), file).toContain("script-tests")
    // A package that nobody has looked at, and what sets one up, still ask for everything.
    for (const file of ["packages/new/src/a.ts", "packages/front/package.json"]) expect(unknownPaths([file]), file).toEqual([file])
  })

  it("a change of what starts Lean for every package runs the suites that go through it (290 test files read it)", () => {
    expect(names("packages/cli/src/lean/source-scan.ts")).toEqual(expect.arrayContaining(["library", "cli-suite", "translate-suite", "drt-suite"]))
    expect(names("packages/cli/src/report.ts")).not.toContain("translate-suite")
  })

  it("the scenarios run for a change of the code under them: a package, the Lean library, the proofs (T-P6-754)", () => {
    for (const file of ["packages/cli/src/a.ts", "packages/front/src/a.ts", "packages/translate/src/a.ts", "packages/tsir/src/a.ts", "packages/smt/src/a.ts", "packages/drt/src/a.ts", "lean/TsLean/Num.lean", "proof/Proof/A.lean", "features/a.feature", "tests/support/run-command.mjs", "packages/translate/test/support/no-defects.ts"])
      expect(names(file), file).toContain("features")
    expect(names("packages/front/test/a.test.ts")).not.toContain("features")
  })

  it("says which tests of other packages it leaves to the sentinel, and only when it leaves some", () => {
    const left = (...paths: string[]): string[] => leftToTheSentinel(paths, pick(paths).map(({ check }) => check))
    expect(left("packages/translate/src/a.ts")).toEqual([expect.stringMatching(/the tests of packages\/cli, packages\/drt, packages\/front that use packages\/translate\/src,[^]*sentinel/)])
    expect(left("packages/front/src/a.ts", "packages/cli/src/a.ts")).toEqual([])
    expect(left("packages/front/test/a.test.ts", "scripts/gate.mjs", "lean/TsLean/Num.lean")).toEqual([])
    expect(left("packages/translate/src/a.ts", "pnpm-lock.yaml")).toEqual([])
  })

  describe("suites that a person asks for (T-P6-789)", () => {
    const withSuites = (suites: readonly string[], ...paths: string[]): string[] => pick(paths, CHECKS, ALWAYS_IS_ENOUGH, suites).map(({ check }) => check.name)

    it("each is a row that runs one whole package, and a name that is none is said", () => {
      for (const name of SUITES) {
        const { run } = CHECKS.find((check) => check.name === `${name}-suite`)!
        expect((run as readonly (readonly string[])[]).map((command) => command.at(-1)), name).toEqual([`packages/${name}`])
      }
      expect(notASuite([])).toBe(null)
      expect(notASuite(SUITES)).toBe(null)
      expect(notASuite(["cli", "clii", "tests"])).toBe("--suite takes front, translate, cli, drt, not clii, tests")
    })

    it("they are added to what the paths ask for, with the build of Lean that they need, in the order of the table", () => {
      expect(withSuites(["drt", "cli"])).toEqual(CHECKS.map(({ name }) => name).filter((name) => [...FIRST, "lean-build", "cli-suite", "cli-first", "drt-suite", "drt-first"].includes(name)))
      const front = "packages/front/src/a.ts"
      expect(names(front)).not.toContain("cli-suite")
      expect(withSuites(["cli", "drt"], front)).toEqual(expect.arrayContaining(["cli-suite", "cli-first", "drt-suite", "drt-first"]))
    })

    it("none goes away for them but a check that runs within the suite", () => {
      const samples = ["packages/front/src/a.ts", "packages/translate/src/a.ts", "packages/cli/src/a.ts", "packages/tsir/src/a.ts", "lean/TsLean/Num.lean", "fixtures/expected-failures.json", "scripts/gate.mjs", ".plan/TRACKER.md", "pnpm-lock.yaml"]
      for (const file of samples) {
        for (const name of SUITES) {
          const after = withSuites([name], file)
          const gone = names(file).filter((check) => !after.includes(check))
          expect(gone.filter((check) => CHECKS.find((row) => row.name === check)!.within !== `${name}-suite`), `${file}, ${name}`).toEqual([])
          expect(after, `${file}, ${name}`).toContain(`${name}-suite`)
        }
        expect(withSuites([], file), file).toEqual(names(file))
      }
    })

    it("one that is asked for is not left to the sentinel", () => {
      const left = (suites: readonly string[]): string[] => leftToTheSentinel(["packages/translate/src/a.ts"], pick(["packages/translate/src/a.ts"], CHECKS, ALWAYS_IS_ENOUGH, suites).map(({ check }) => check))
      expect(left(["cli", "drt", "front"])).toEqual([])
      expect(left(["cli"])).toEqual([expect.stringContaining("the tests of packages/drt, packages/front that use")])
    })
  })

  it("a package that is built on another one has its suite in the gate when that one changes, or the gate names the gap (T-P6-765)", () => {
    const folders = readdirSync(path.join(ROOT, "packages"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name)
    const declared = folders.flatMap((name) => {
      const { dependencies = {}, devDependencies = {}, peerDependencies = {} } = JSON.parse(readFileSync(path.join(ROOT, "packages", name, "package.json"), "utf8")) as Record<string, Record<string, string>>
      return Object.keys({ ...dependencies, ...devDependencies, ...peerDependencies }).filter((other) => other.startsWith("@ts-lean/")).map((other): [string, string] => [name, other.slice("@ts-lean/".length)])
    })
    const unknown = (uses: readonly (readonly [string, string])[]): string[] =>
      uses.flatMap(([name, other]) => {
        const paths = [`packages/${other}/src/a.ts`]
        const jobs = pick(paths).map(({ check }) => check)
        const isNamed = leftToTheSentinel(paths, jobs).some((line) => new RegExp(`the tests of [^]*packages/${name}\\b[^]* that use`).test(line))
        return jobs.some((job) => job.name === `${name}-suite`) || isNamed ? [] : [`${name}-suite does not know packages/${other}, on which packages/${name} is built: put it into \`when\`, or into USED_BY`]
      })
    expect(declared).toContainEqual(["smt", "tsir"])
    expect(unknown(declared)).toEqual([])
    expect(unknown([["tsir", "smt"]]), "a new dependency").toHaveLength(1)
    expect(names("packages/tsir/src/a.ts")).toContain("smt-suite")
  })

  it("what makes a result old: a path of the row, a path nobody knows, but not a document of the plan", () => {
    const old = (name: string, file: string): boolean => affecting(CHECKS.find((check) => check.name === name)!, [file]).length === 1
    expect(old("outcomes", "packages/front/src/a.ts")).toBe(true)
    expect(old("outcomes", "packages/smt/src/a.ts")).toBe(true) // of `reads` alone
    expect(old("outcomes", "packages/front/test/a.test.ts")).toBe(false)
    expect(old("outcomes", "pnpm-lock.yaml")).toBe(true)
    expect(old("guards", ".plan/TRACKER.md")).toBe(false)
    expect(old("guards", "docs/a.md")).toBe(true)
    expect(old("plan-state", ".plan/TRACKER.md")).toBe(true)
  })

  it("no test that runs a gate in a small repository loads the lists of this table: a new name in one would run them all, for minutes (T-P6-815)", () => {
    const tree = worktree(".")
    const loaded = (file: string): string[] => [...staticImports(tree, file)]
    const worlds = globSync("tests/*.test.ts").filter((file) => loaded(file).includes("tests/support/gate-world.ts"))
    expect(worlds.length).toBeGreaterThan(5)
    // The repositories get what the helper names with the root of this one.
    const given = [...readFileSync("tests/support/gate-world.ts", "utf8").matchAll(/path\.join\(ROOT, "([^"]+)"\)/g)].map(([, file]) => file!)
    expect(given).toContain("scripts/lib/gate-words.mjs")
    for (const file of [...worlds, ...given]) expect(loaded(file), file).not.toContain("scripts/lib/gate-rules.mjs")
    expect(loaded("scripts/gate.mjs"), "what does load them").toContain("scripts/lib/gate-rules.mjs")
  })

  it("every maker names a check of the table (T-P6-443)", () => {
    for (const { check } of MAKERS) expect(CHECKS.map(({ name }) => name)).toContain(check)
  })

  it("each maker without a step runs as its answer is kept (T-P6-718), with its place of the queue before it", () => {
    const short = MAKERS.filter(({ step }) => step === undefined)
    expect(short.length).toBeGreaterThan(5)
    for (const each of short) {
      const words = recorded(each)
      const at = words.indexOf("scripts/make-recorded.mjs")
      expect([...words.slice(0, at - 1), ...words.slice(at + 2)]).toEqual(each.run)
      expect(JSON.parse(words[at + 1]!)).toEqual(each.writes.map(([pattern]) => pattern))
      expect(recorded(each, true)).toEqual(words.slice(at - 1))
    }
  })
})

// --- the runner, on fake checks --------------------------------------------
