import { spawn, spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { lostBetween, rebaseOnto } from "../scripts/lib/gate-rebase.mjs"
import { children, DONE, git, put, started, TASK_FILE, until, world, type World } from "./support/gate-world.ts"
import { REGENERATED } from "../scripts/check-plan.mjs"
import { affecting, ALWAYS, ALWAYS_IS_ENOUGH, CHECKS, CONFIG_ROWS, FRONT_SUITE, GENERATED, leftToTheSentinel, pick, testsNaming, unjudged, unknownPaths } from "../scripts/lib/gate-rules.mjs"
import { newTable, OLD, pointerOf, TABLE, writeOld } from "../scripts/lib/spec-changes.mjs"

/** T-P6-385: the table of the gate before a merge, and its runner on fake checks in repositories of their own. */

const ROOT = path.resolve(import.meta.dirname, "..")
const names = (...paths: string[]): string[] => pick(paths).map(({ check }) => check.name)
const FIRST = ["documents", "plan-state", "static-steps", "guards", "source-readers", "source-rows"]

describe("the table (T-P6-385)", () => {
  it("every change runs the quick checks, and a change of the plan, of the evidence or of a row of the test lists nothing more", () => {
    expect(names()).toEqual(FIRST)
    expect(names(".harness/02-spec-writing/README.md", ".plan/TRACKER.md", ".tasks/decisions/D-1.md", "docs/a.md", ".reports/tsl/x.json", "fixtures/README.md", CONFIG_ROWS)).toEqual(FIRST)
  })

  it("a path no rule knows asks for every check, also beside a known one", () => {
    // Those of `within` are run by the check that contains them.
    const all = CHECKS.filter(({ within }) => within === undefined).map(({ name }) => name)
    for (const file of ["vitest.config.ts", "pnpm-lock.yaml", "package.json", "packages/front/package.json", "packages/front/tsconfig.json", "lean-toolchain", "lakefile.toml", "src/cli.ts", "packages/new/src/index.ts", "fixtures/new/a.ts", "fixtures/apps/a.ts", "a file"]) {
      expect(unknownPaths(["spec/README.md", file]), file).toEqual([file])
      expect(names("spec/README.md", file), file).toEqual(all)
    }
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
    const steps = spawnSync("ls", [path.join(ROOT, "scripts/check-steps")], { encoding: "utf8" }).stdout.split("\n").filter((file) => /^\d\d-.*\.mjs$/.test(file))
    // 68 runs in no gate (D-21); 89-unsound-programs is a test file of the translator's suite; 87 is a demo of the mutation runs.
    expect(steps.filter((file) => !named.has(file))).toEqual(["68-test-time-budget.mjs", "87-mutation-demo-copy.mjs", "89-unsound-programs.mjs"])
  })

  it("a change of an input a check-step declares asks for that step, or for the comparison of the committed corpus it reads", async () => {
    const declared = ["51-lake-tslean-tests", "80-drt-pr", "81-lean-scenarios", "88-census-generality-fresh", "89-generality-proofs", "90-report-claims"]
    for (const step of declared) {
      const { inputs } = (await import(path.join(ROOT, "scripts/check-steps", `${step}.mjs`))) as { inputs: { files: string[] } }
      const files = spawnSync("git", ["ls-files", "-z", "--", ...inputs.files.filter((file) => !file.includes("node_modules")).map((file) => `:(glob)${file}`), ...inputs.files.map((file) => `:(glob)${file}/**`)], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 }).stdout.split("\0").filter(Boolean)
      expect(files.length, step).toBeGreaterThan(5)
      const rows = CHECKS.filter(({ run }) => Array.isArray(run) && run.some((command) => command.includes(step)))
      expect(rows.length, step).toBe(1)
      const left = files.filter((file) => file !== "fixtures/README.md" && !pick([file]).some(({ check }) => check === rows[0]))
      // Left to the sentinel but for a change of the foreign projects, of their census or of the proofs.
      if (step.startsWith("88") || step.startsWith("89")) {
        expect(left.filter((file) => !/^(?:packages\/\w+\/src|lean)\//.test(file)), step).toEqual([])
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
    ["ffeb83b91", "T-P6-309", ["packages/translate/test/unsound-programs.test.ts"], "source-rows", "tests/suite-record.test.ts"],
    ["464e4f6f1", "T-P6-258", ["packages/front/test/a.test.ts"], "source-readers", "tests/vitest-projects.test.ts"],
    ["f493a8ad4", "T-P6-363", ["scripts/record-tsir.mjs"], "source-rows", "packages/front/test/receiver-mutation.test.ts"],
    ["38d7bd4b3", "T-P6-296", ["packages/translate/src/convert.ts"], "plan-state", "tests/unsound-programs-open-tasks.test.ts"],
    ["38d7bd4b3", "T-P6-363", ["packages/translate/test/a.ts"], "source-readers", "tests/test-tree-purity.test.ts"],
    ["718587e1f", "T-P6-367", ["packages/front/src/extract.ts"], "recorded-tsir", "scripts/record-tsir.mjs"],
    ["c66ee8e08", "T-P6-293", ["packages/front/test/a.test.ts"], "source-rows", "tests/suite-record.test.ts"],
    ["49fc35ff4", "T-P6-361", ["packages/front/src/lower/expr/call.ts"], "source-readers", "packages/tsir/test/spread-calls.test.ts"],
    ["in script-tests", "T-P6-429", ["packages/translate/src/operations.ts"], "guards", "tests/import-layers-translate.test.ts"],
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

  it("a row about a fixture that deviates asks for the checks of the report, a row of the README for nothing more (T-P6-439)", () => {
    const names = (file: string) => pick([file]).filter(({ check }) => check.when !== ALWAYS).map(({ check }) => check.name)
    expect(names("fixtures/DEVIATIONS.md")).toEqual(["lean-build", "digest", "report-claims", "data-readers"])
    expect(names("fixtures/README.md")).toEqual([])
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
    expect(names("packages/smt/test/a.ts")).toEqual([...FIRST, "gate-readers", "smt-suite"])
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

  const commandsOf = (name: string, ...files: string[]): string[][] => {
    const { check, paths, everything } = pick(files).find(({ check: { name: own } }) => own === name)!
    return typeof check.run === "function" ? check.run({ paths, tasks: ["T-X-1"], everything }) : check.run
  }

  it("a changed test file runs the suite of its package; any change of code starts a green suite again, one of the plan does not", () => {
    expect(names("packages/cli/test/report.test.ts")).toEqual([...FIRST, "lean-build", "gate-readers", "cli-suite"])
    const suites = CHECKS.filter(({ name }) => name.endsWith("-suite"))
    expect(suites.length).toBe(6)
    for (const suite of suites) expect(affecting(suite, ["tests/a.test.ts", ".plan/TRACKER.md"]), suite.name).toEqual(["tests/a.test.ts"])
  })

  it("what the merge waits for goes first in the queue, and the stress part, which it does not wait for, does not (T-P6-433)", () => {
    const flags = (commands: readonly (readonly string[])[]) =>
      commands.filter((command) => command.includes("scripts/heavy.mjs")).map((command) => command.slice(2, command.indexOf("--")).join(" "))
    const all = CHECKS.flatMap(({ run }) => (typeof run === "function" ? [] : flags(run)))
    expect(all.length).toBeGreaterThan(5)
    expect(new Set(all)).toEqual(new Set(["--kind suite --train"]))
    expect(flags(commandsOf("support-readers", "packages/translate/test/support/recorded-program.ts"))).toEqual(["--kind suite --train"])
    expect(flags(FRONT_SUITE.first)).toEqual(["--kind suite --train --part first"])
    expect(flags(FRONT_SUITE.stress)).toEqual(["--kind suite --part stress"])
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

  it("a changed support file runs the tests of other packages that use it, also through another support file", () => {
    const run = commandsOf("support-readers", "packages/translate/test/support/recorded-program.ts").flat()
    expect(run).toEqual(expect.arrayContaining(["packages/cli/test/clock-reads.test.ts", "packages/cli/test/analyze.test.ts"]))
    expect(run.filter((file) => /^(?:tests|packages\/translate)\//.test(file))).toEqual([])
    expect(commandsOf("support-readers", "packages/drt/test/unknown-lean.ts").flat()).toContain("packages/translate/test/unknown-inspection.test.ts")
    expect(names("lean/TsLean/Tests/Value.lean")).toContain("tsir-suite")
    expect(names("lean/TsLean/Tests/Map.lean")).not.toContain("tsir-suite")
  })

  it("a changed script runs the tests that reach it: by its name, through an import, through a script that names it", () => {
    const of = (...files: string[]): string[] => testsNaming(files)
    expect(of("scripts/check-report-claims.mjs")).toEqual(expect.arrayContaining(["packages/cli/test/report.test.ts", "packages/cli/test/claims.test.ts"]))
    expect(of("scripts/lib/check-slots.mjs")).toEqual(expect.arrayContaining(["tests/check-slots.test.ts", "tests/heavy-queue.test.ts", "tests/gate.test.ts"]))
    // It is named there in a comment only.
    expect(of("packages/cli/test/report.test.ts")).not.toContain("packages/cli/test/report-wide.test.ts")
    // run-check.mjs names the reporter; no test does.
    expect(of("scripts/lib/vitest-error-reporter.mjs")).toContain("tests/run-check.test.ts")
    // The census imports a module that imports the pin.
    expect(of("scripts/qadi-pin.mjs")).toContain("tests/census-generality-fresh.test.ts")
    expect(of("tests/fixtures/mutation-policy/a/input.json")).toContain("tests/mutation-gate.test.ts")
    // Nobody names it; written in two halves, or this file would.
    expect(of(`scripts/${"nob"}ody.mjs`)).toEqual(["tests/check-dod-table.test.ts", "tests/check-step-10-adapter.test.ts", "tests/longest-first-order.test.ts", "tests/pipe-11-lean-run.test.ts"])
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

  it("a change of what starts Lean for every package runs the suites that go through it (290 test files read it)", () => {
    expect(names("packages/cli/src/lean/source-scan.ts")).toEqual(expect.arrayContaining(["library", "cli-suite", "translate-suite", "drt-suite"]))
    expect(names("packages/cli/src/report.ts")).not.toContain("translate-suite")
  })

  it("says which tests of other packages it leaves to the sentinel, and only when it leaves some", () => {
    const left = (...paths: string[]): string[] => leftToTheSentinel(paths, pick(paths).map(({ check }) => check))
    expect(left("packages/translate/src/a.ts")).toEqual([expect.stringMatching(/the tests of packages\/cli, packages\/drt, features\/ that use packages\/translate\/src,[^]*sentinel/)])
    expect(left("packages/front/src/a.ts", "packages/cli/src/a.ts")).toEqual([expect.stringContaining("the tests of features/ that use packages/cli/src, packages/front/src,")])
    expect(left("packages/front/test/a.test.ts", "scripts/gate.mjs", "lean/TsLean/Num.lean")).toEqual([])
    expect(left("packages/translate/src/a.ts", "pnpm-lock.yaml")).toEqual([])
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
})

// --- the runner, on fake checks --------------------------------------------

describe("node scripts/gate.mjs (T-P6-385)", { timeout: 120_000 }, () => {
  it("runs the quick checks, then the build of Lean, then the others side by side, and keeps what it judged", () => {
    const { dir, gate, ran, after } = world({ "a/x": "1", "b/x": "1" })
    writeFileSync(path.join(dir, "slow"), "")
    after("a", "start b", "child of a")
    after("b", "start a")
    const first = gate()
    expect(first.out).toMatch(/green {2}lean-build {2}\d+ s, [1-9]\d* s of processor time\n/)
    expect(first.out).toMatch(/GREEN: 5 checks on tree [0-9a-f]{9}/)
    expect(first.status).toBe(0)
    const lines = ran()
    expect(lines).toContain("child of a")
    expect(started(lines).slice(0, 3).sort()).toEqual(["lean-build", "plan", "slow-quick"])
    const at = (line: string): number => lines.indexOf(line)
    expect(at("start lean-build")).toBeGreaterThan(Math.max(at("end plan"), at("end slow-quick")))
    expect(Math.min(at("start a"), at("start b"))).toBeGreaterThan(at("end lean-build"))
    expect(Math.max(at("start a"), at("start b"))).toBeLessThan(Math.min(at("end a"), at("end b")))
    expect(gate().status).toBe(0)
    expect(ran()).toEqual([])
  })

  it("runs the checks that compile Lean one after the other, the longest first, and the others beside them (T-P6-499)", () => {
    const { gate, ran, after } = world({ "lean/Tests/x": "1" })
    after("compiles-3", "start asks-lean")
    after("asks-lean", "start compiles-3")
    expect(gate().status).toBe(0)
    const lines = ran()
    expect(lines.filter((line) => line.includes("compiles"))).toEqual([3, 2, 1].flatMap((n) => [`start compiles-${n}`, `end compiles-${n}`]))
    expect(lines.indexOf("start asks-lean")).toBeLessThan(lines.indexOf("end compiles-3"))
  })

  it("stands in the queue with three checks at a time, and those that need no place there do not wait behind them", () => {
    const { gate, ran, after } = world({ "q/x": "1" })
    const together = ["queued-1", "queued-2", "queued-3", "free"]
    for (const name of together) after(name, ...together.map((other) => `start ${other}`))
    expect(gate().status).toBe(0)
    const lines = ran()
    const firstEnd = lines.findIndex((line) => line.startsWith("end queued"))
    expect(lines.indexOf("start queued-3")).toBeLessThan(firstEnd)
    expect(lines.indexOf("start free")).toBeLessThan(firstEnd)
    expect(lines.indexOf("start queued-4")).toBeGreaterThan(firstEnd)
  })

  it("a red quick check stops the gate, with its output; the next call runs it again and the rest", () => {
    const { dir, gate, ran } = world()
    writeFileSync(path.join(dir, "red-plan"), "")
    const { status, out } = gate()
    expect(status).toBe(1)
    expect(out).toContain("output of plan")
    expect(started(ran()).sort()).toEqual(["plan", "slow-quick"])
    rmSync(path.join(dir, "red-plan"))
    expect(gate().status).toBe(0)
    expect(started(ran())).toEqual(["plan", "lean-build", "a"])
  })

  it("a red later check is red, and stays the only one to run", () => {
    const { dir, gate, ran } = world({ "a/x": "1", "b/x": "1" })
    writeFileSync(path.join(dir, "red-b"), "")
    expect(gate().status).toBe(1)
    expect(started(ran())).toEqual(expect.arrayContaining(["a", "b"]))
    expect(gate().status).toBe(1)
    expect(started(ran())).toEqual(["b"])
  })

  it("after a change only what it can affect runs again, after a rebase too", () => {
    const { primary, work, gate, ran, commit } = world({ "a/x": "1", "b/x": "1" })
    gate()
    ran()
    commit(work, { "b/x": "2" })
    expect(gate().status).toBe(0)
    expect(started(ran()).sort()).toEqual(["b", "plan", "slow-quick"])
    commit(primary, { "shared/x": "1" })
    const behind = gate()
    expect(behind.status).toBe(3)
    expect(behind.out).toContain("main has gained 1 file(s) outside the plan (shared/x")
    git(work, "rebase", "-q", "main")
    expect(gate().status).toBe(0)
    // `shared` itself is no check of this change: main has it.
    expect(started(ran()).sort()).toEqual(["a", "b", "plan", "slow-quick"])
  })

  it("a path no rule knows runs everything and is named; a row of a list in vitest.config.ts is known, another edit of it is not", () => {
    const { work, gate, ran, commit } = world({ "vitest.config.ts": 'export const SPAWNING_TESTS = [\n  "tests/a.test.ts",\n]\nexport default {}\n' })
    const listed = (): string[] => gate("--list").out.split("\n").flatMap((line) => /^\w+ +([\w-]+): asked for/.exec(line)?.[1] ?? [])
    expect(listed()).toEqual(["slow-quick", "plan"])
    commit(work, { "vitest.config.ts": "export const SPAWNING_TESTS = [\n]\nexport default { threads: 1 }\n" })
    expect(listed()).toEqual(["slow-quick", "plan", "lean-build", "a", "b", "shared", "queued-1", "queued-2", "queued-3", "queued-4", "compiles-1", "compiles-2", "compiles-3", "asks-lean", "variables", "partial", "free", "made", "front-suite"])
    expect(gate("--list").out).toContain("no rule knows vitest.config.ts: every check runs")
    expect(gate().status).toBe(0)
    expect(started(ran())).toContain("all-shared")
  })

  it("--list runs nothing and gives the reason and the state of each check", () => {
    const { gate, ran } = world()
    expect(gate("--list").out).toMatch(/missing +a: asked for by a\/x\n +the reason of a\n +never run here/)
    expect(ran()).toEqual([])
    gate()
    expect(gate("--list").out).toMatch(/green +a: asked for/)
  })

  it("gives a check no variable but TMPDIR, or the sentinel could not reuse its test files; a partial run that passed is green", () => {
    const { dir, gate } = world({ "variables/x": "1" })
    expect(gate().status).toBe(0)
    const given = JSON.parse(readFileSync(path.join(dir, "variables"), "utf8")) as Record<string, string>
    const mine: Record<string, string | undefined> = { ...process.env, GATE_NOTES: dir }
    expect(Object.keys(given).filter((name) => given[name] !== mine[name] && !["TMPDIR", "PWD", "OLDPWD", "SHLVL", "_"].includes(name))).toEqual([])
    expect(given["TMPDIR"]).toMatch(/work\/\.tmp$/)
  })

  it("names what it leaves to the sentinel, in --list and after a green gate", () => {
    const { gate } = world({ "packages/tsir/src/x.ts": "1" })
    expect(gate("--list").out).toMatch(/NOT RUN HERE: the tests of [^\n]*packages\/drt/)
    expect(gate().out).toMatch(/GREEN[^\n]*\n[^\n]*NOT RUN HERE/)
  })

  it("runs from a folder of the worktree as from its root", () => {
    const { dir, work } = world()
    const there = spawnSync("node", ["../scripts/gate.mjs"], { cwd: path.join(work, "a"), encoding: "utf8", env: { ...process.env, GATE_NOTES: dir } })
    expect(there.stdout).toContain("GREEN: 4 checks")
  })

  it("refuses a worktree with an edit, a branch without a change, and a branch that names no task", () => {
    const { work, gate, ran } = world()
    writeFileSync(path.join(work, "a/x"), "edit")
    expect(gate()).toEqual({ status: 3, out: expect.stringContaining("commit first") })
    git(work, "checkout", "-q", "a/x")
    git(work, "branch", "-m", "no-task")
    expect(gate()).toEqual({ status: 3, out: expect.stringContaining("--task") })
    expect(gate("--list", "--task", "T-P0-01").status).toBe(0)
    git(work, "reset", "-q", "--hard", "main")
    expect(gate("--task", "T-P0-01")).toEqual({ status: 3, out: expect.stringContaining("no change to main") })
    expect(gate("--merge", "--list").status).toBe(2)
    expect(gate("--unknown").status).toBe(2)
    expect(ran()).toEqual([])
  })

  it("a check whose files change while it runs has no result", async () => {
    const { dir, work, gate, start } = world()
    writeFileSync(path.join(dir, "hold-a"), "")
    const child = start()
    const ended = new Promise((resolve) => child.on("exit", resolve))
    const notes = path.join(dir, "ran.txt")
    await until(() => existsSync(notes) && readFileSync(notes, "utf8").includes("start a\n"))
    writeFileSync(path.join(work, "a/x"), "edit")
    rmSync(path.join(dir, "hold-a"))
    expect(await ended).toBe(1)
    git(work, "checkout", "-q", "a/x")
    expect(gate("--list").out).toMatch(/missing +a:/)
    expect(gate("--list").out).toMatch(/green +plan:/)
  })

  it("a gate that is ended ends its checks, leaves no result, and a second one beside it is refused", async () => {
    const { dir, gate, start, ran } = world()
    writeFileSync(path.join(dir, "slow"), "")
    writeFileSync(path.join(dir, "hold-a"), "")
    const child = start()
    const notes = path.join(dir, "ran.txt")
    await until(() => existsSync(notes) && readFileSync(notes, "utf8").includes("start a\n"))
    expect(gate()).toEqual({ status: 3, out: expect.stringContaining("another gate runs in this worktree: a") })
    const ended = new Promise((resolve) => child.on("exit", resolve))
    child.kill("SIGTERM")
    expect(await ended).toBe(143)
    rmSync(path.join(dir, "hold-a")) // what is still there goes on now
    await new Promise((resolve) => setTimeout(resolve, 1500))
    const lines = ran()
    expect(lines).not.toContain("end a")
    expect(lines).not.toContain("child of a")
    expect(gate("--list").out).toMatch(/missing +a:[^\n]*\n[^\n]*\n +it was interrupted/)
  })

  it("the front suite: whole when `heavy.mjs --parts` says so, else its first part, and the merge does not wait for the stress part", async () => {
    const { dir, work, gate, ran, commit } = world({ "front/x": "1", ...DONE })
    expect(gate().status).toBe(0)
    expect(started(ran())).toContain("whole")
    writeFileSync(path.join(dir, "first-is-enough"), "")
    // A whole run that is still good answers for both parts.
    expect(gate().status).toBe(0)
    expect(ran()).toEqual([])
    commit(work, { "front/x": "2" })
    writeFileSync(path.join(dir, "hold-stress"), "")
    const parts = gate()
    expect(parts.status).toBe(0)
    expect(parts.out).toContain("--wait")
    await until(() => readFileSync(path.join(dir, "ran.txt"), "utf8").includes("start stress\n"))
    expect(started(ran())).toContain("first")
    const merged = gate("--merge")
    expect(merged.out).toContain("MERGED T-P0-01")
    rmSync(path.join(dir, "hold-stress"))
    expect(gate("--wait")).toEqual({ status: 0, out: expect.stringContaining("green front-stress") })
  })

  it("a red stress part refuses the merge when it is known, and --wait says that main is red; --whole-front asks nobody", () => {
    const { dir, gate, ran } = world({ "front/x": "1", ...DONE })
    writeFileSync(path.join(dir, "first-is-enough"), "")
    writeFileSync(path.join(dir, "red-stress"), "")
    expect(gate().status).toBe(0)
    expect(gate("--wait")).toEqual({ status: 1, out: expect.stringContaining("RED, and so is main") })
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringContaining("red front-stress") })
    ran()
    expect(gate("--whole-front").status).toBe(0)
    expect(started(ran())).toEqual(["whole"])
    expect(gate("--merge").out).toContain("MERGED")
  })
})

describe("node scripts/gate.mjs --merge (T-P6-385)", { timeout: 120_000 }, () => {
  it("merges what was judged under the lock, with both trackers and the authors of the task", () => {
    const { primary, work, gate, ran } = world({ "a/x": "1", ...DONE })
    gate()
    ran()
    const { status, out } = gate("--merge")
    expect(out).toContain("MERGED T-P0-01")
    expect(status).toBe(0)
    expect(ran()).toEqual(["--write locked", "--check-trackers locked"])
    expect(git(primary, "rev-parse", "main~1")).toBe(git(work, "rev-parse", "HEAD"))
    expect(git(primary, "log", "-1", "--format=%B")).toBe("T-P0-01: regenerate both trackers (done)\n\nCo-Authored-By: A <a@example.invalid>")
    expect(git(primary, "status", "--porcelain")).toBe("")
    expect(readFileSync(path.join(primary, ".tasks/TRACKER.md"), "utf8")).toBe("made again\n")
    expect(existsSync(path.join(primary, ".git/tsl-main.lock"))).toBe(false)
  })

  /** The change records of T-P6-453, with a table that has no row yet. */
  const table = (() => {
    const old = writeOld([{ doc: "spec/README.md", lines: ["> | Change History | 1.7 (2026-12-01): CCR-EL-001 — T-P0-09 (x): old |"] }])
    return { "spec/README.md": `# S\n\n${pointerOf("spec/README.md")}\n`, "spec/a.md": "# A\n", [OLD]: old, [TABLE]: newTable(old, "1.7") }
  })()
  const record = (id: string) => ({ [`spec/changes/${id}.md`]: `---\ndate: 2026-12-20\ntask: T-P0-01\n---\n\nx\n\n## spec/a.md\n\ny\n` })

  it("two landings that start at once give their change records two numbers, each in the commit of its trackers", async () => {
    const { dir, primary, work, commit } = world({ "a/x": "1" })
    commit(primary, table)
    git(work, "rebase", "-q", "main")
    commit(work, { ...DONE, ...record("CCR-EL-010") })
    const second = path.join(dir, "second")
    const other = ".plan/phases/P0/tasks/T-P0-02-y.md"
    git(primary, "worktree", "add", "-q", "-b", "tsl/T-P0-02-y", second)
    commit(second, { "b/x": "1", [other]: "---\nid: T-P0-02\nstatus: done\n---\n", ...record("CCR-EL-011") })
    const run = (cwd: string, ...args: string[]) =>
      new Promise<{ code: number | null; out: string }>((resolve) => {
        const child = spawn("node", ["scripts/gate.mjs", ...args], { cwd, env: { ...process.env, GATE_NOTES: dir } })
        children.push(child)
        let out = ""
        for (const stream of [child.stdout, child.stderr]) stream.on("data", (data: Buffer) => (out += data.toString()))
        child.once("close", (code) => resolve({ code, out }))
      })
    for (const cwd of [work, second]) expect(await run(cwd)).toMatchObject({ code: 0 })
    for (const { code, out } of await Promise.all([run(work, "--merge"), run(second, "--merge")])) expect(code, out).toBe(0)
    const rows = readFileSync(path.join(primary, TABLE), "utf8").split("\n").filter((line) => /^\| \d/.test(line))
    expect(rows.map((line) => line.slice(0, 8))).toEqual(["| 1.9 | ", "| 1.8 | "])
    expect(rows.map((line) => /CCR-EL-\d+/.exec(line)?.[0]).sort()).toEqual(["CCR-EL-010", "CCR-EL-011"])
    expect(git(primary, "status", "--porcelain")).toBe("")
    expect(git(primary, "log", "--format=%s", "-2", "--", TABLE).split("\n")).toEqual([expect.stringContaining(": regenerate both trackers (done)"), expect.stringContaining(": regenerate both trackers (done)")])
  })

  it("the table of the changes that another landing wrote is no code that main gained", () => {
    const { primary, work, gate, ran, commit } = world({ "a/x": "1", ...DONE })
    commit(primary, table)
    git(work, "rebase", "-q", "main")
    expect(gate().status).toBe(0)
    ran()
    commit(primary, { ".plan/TRACKER.md": "newer\n", [TABLE]: `${table[TABLE]}\n` })
    expect(gate("--merge").out).toContain("MERGED T-P0-01")
    expect(ran()).toEqual(["start plan", "end plan", "--write locked", "--check-trackers locked"])
  })

  it("a slice names each of its tasks: all go to the check of the touches, all have to be done, and the commit names them", () => {
    const other = ".plan/phases/P0/tasks/T-P0-02-y.md"
    const { primary, work, gate, commit } = world({ "a/x": "1", ...DONE, [other]: "---\nid: T-P0-02\nstatus: review\n---\n" })
    git(work, "branch", "-m", "tsl/O3-slice")
    const both = ["--task", "T-P0-01", "--task", "T-P0-02"]
    expect(gate("--task", "T-P0-01").status).toBe(0)
    // The green result for one task is none for the two.
    expect(gate("--list", ...both).out).toMatch(/missing +plan:[^\n]*\n[^\n]*\n +its command is another one now/)
    expect(gate(...both).status).toBe(0)
    expect(gate("--merge", ...both)).toEqual({ status: 3, out: expect.stringContaining("status of T-P0-02 is review") })
    commit(work, { [other]: "---\nid: T-P0-02\nstatus: done\n---\n" })
    expect(gate("--merge", ...both).out).toContain("MERGED T-P0-01, T-P0-02")
    expect(git(primary, "log", "-1", "--format=%s")).toBe("T-P0-01, T-P0-02: regenerate both trackers (done)")
  })

  /** Each row makes one thing wrong after a green gate; nothing may reach main. */
  it.each<[string, (made: World) => void, RegExp]>([
    ["the tree is another one", ({ work, commit }) => commit(work, { "a/x": "2" }), /not judged[^]*stale a: since then a\/x/],
    ["the tree asks for one more check", ({ work, commit }) => commit(work, { "b/x": "2" }), /missing b: never run here/],
    ["an edit is not committed", ({ work }) => writeFileSync(path.join(work, "a/x"), "2"), /commit first/],
    ["a new file is not committed", ({ work }) => writeFileSync(path.join(work, "a/y"), "2"), /commit first/],
    ["the task is not done", ({ work, commit }) => commit(work, { [TASK_FILE]: "---\nstatus: review\n---\n" }), /status of T-P0-01 is review/],
    ["the plan conflicts", ({ primary, commit }) => commit(primary, { [TASK_FILE]: "---\nstatus: claimed\n---\n" }), /conflict/],
    ["the task is unknown", ({ work }) => git(work, "branch", "-m", "tsl/T-P0-09-x"), /0 task files of T-P0-09/],
    ["the primary checkout is elsewhere", ({ primary }) => git(primary, "switch", "-q", "-c", "other"), /not on main/],
    ["the primary checkout has an edit in the way", ({ primary }) => writeFileSync(path.join(primary, "a/x"), "mine"), /merge --ff-only/],
  ])("refuses when %s", (_title, spoil, message) => {
    const made = world({ "a/x": "1", ...DONE })
    expect(made.gate().status).toBe(0)
    spoil(made)
    const before = git(made.primary, "rev-parse", "main")
    const { status, out } = made.gate("--merge")
    expect(out).toMatch(message)
    expect(status).toBe(3)
    expect(git(made.primary, "rev-parse", "main")).toBe(before)
    expect(existsSync(path.join(made.primary, ".git/tsl-main.lock"))).toBe(false)
    expect(existsSync(path.join(made.primary, ".git/worktrees/work/rebase-merge"))).toBe(false)
  })

  it("refuses without a gate, after a red one, and in the primary checkout", () => {
    const { dir, primary, gate } = world({ "a/x": "1", ...DONE })
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(/missing slow-quick[^]*missing a/) })
    writeFileSync(path.join(dir, "red-a"), "")
    gate()
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(/not judged, run the gate:\n {2}red a: [^\n]*\n$/) })
    const there = spawnSync("node", ["scripts/gate.mjs", "--merge", "--task", "T-P0-01"], { cwd: primary, encoding: "utf8", env: { ...process.env, GATE_NOTES: dir } })
    expect(there.stderr).toContain("primary checkout")
    expect(there.status).toBe(3)
  })

  it("over a plan commit of main it rebases and runs again only what reads the plan; red there, it refuses", () => {
    const { dir, primary, gate, ran, commit } = world({ "a/x": "1", ...DONE })
    gate()
    ran()
    commit(primary, { ".plan/other.md": "1" })
    writeFileSync(path.join(dir, "red-plan"), "")
    const red = gate("--merge")
    expect(red.out).toContain("red on the plan as it is now")
    expect(red.status).toBe(3)
    expect(started(ran())).toEqual(["plan"])
    rmSync(path.join(dir, "red-plan"))
    expect(gate().status).toBe(0)
    commit(primary, { ".plan/other.md": "2" })
    ran()
    expect(gate("--merge").out).toContain("MERGED")
    expect(ran()).toEqual(["start plan", "end plan", "--write locked", "--check-trackers locked"])
  })

  it("a plan commit that lands while it waits for the lock is taken in by another round", async () => {
    const { primary, start, said, gate, commit } = world({ "a/x": "1", ...DONE })
    gate()
    const lock = path.join(primary, ".git/tsl-main.lock")
    mkdirSync(lock)
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await said("waiting for the lock of")
    const theirs = commit(primary, { ".plan/other.md": "1" })
    rmSync(lock, { recursive: true })
    expect(await ended).toBe(0)
    expect(git(primary, "rev-parse", "main~2")).toBe(theirs)
  })

  it("waits for a lock it did not make and leaves it alone; code that reached main meanwhile is judged with the branch", async () => {
    const { primary, start, said, gate, commit } = world({ "a/x": "1", ...DONE })
    gate()
    const lock = path.join(primary, ".git/tsl-main.lock")
    mkdirSync(lock)
    writeFileSync(path.join(lock, "owner"), "other")
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await said("waiting for the lock of other")
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(child.exitCode).toBe(null)
    expect(readFileSync(path.join(lock, "owner"), "utf8")).toBe("other")
    const theirs = commit(primary, { "b/x": "1" })
    rmSync(lock, { recursive: true })
    expect(await ended).toBe(0)
    expect(git(primary, "rev-parse", "main~2")).toBe(theirs)
    expect(existsSync(lock)).toBe(false)
  })
})

describe("node scripts/gate.mjs --merge after main gained code (T-P6-437)", { timeout: 120_000 }, () => {
  /** A branch that is done and green, and main with these files more. */
  const behind = (theirs: Record<string, string>, mine: Record<string, string> = { "a/x": "1" }) => {
    const made = world({ ...mine, ...DONE })
    expect(made.gate().status).toBe(0)
    made.ran()
    return { ...made, head: git(made.work, "rev-parse", "HEAD"), theirs: made.commit(made.primary, theirs) }
  }
  const checks = (lines: string[]): string[] => started(lines).sort()

  it("rebases, runs again what the code of main can affect and nothing else, and merges", () => {
    const one = behind({ "b/x": "1", ".plan/a.md": "1" })
    const first = one.gate("--merge")
    expect(first).toEqual({ status: 0, out: expect.stringMatching(/main has gained 1 file\(s\) outside the plan \(b\/x\): rebased[^]*kept {3}a \(green\)[^]*MERGED T-P0-01/) })
    expect(checks(one.ran())).toEqual(["plan", "slow-quick"])
    expect(git(one.primary, "rev-parse", "main~2")).toBe(one.theirs)
    const other = behind({ "shared/x": "1" })
    expect(other.gate("--merge").status).toBe(0)
    expect(checks(other.ran())).toEqual(["a", "plan", "slow-quick"])
  })
  it("red on the merged tree: exit 1, nothing reaches main, and the next --merge does not forget it", () => {
    const { dir, primary, gate, ran, theirs } = behind({ "shared/x": "1" })
    writeFileSync(path.join(dir, "red-a"), "")
    expect(gate("--merge")).toEqual({ status: 1, out: expect.stringContaining(`NOT MERGED: red on top of ${theirs.slice(0, 9)}`) })
    expect(git(primary, "rev-parse", "main")).toBe(theirs)
    ran()
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringContaining("red a: ") })
    expect(ran()).toEqual([])
  })

  it.each<[string, Record<string, string>, Record<string, string>, RegExp]>([
    ["both changed one place", { "a/x": "2" }, { "a/x": "1" }, /conflict/],
    ["both changed a file no rule knows", { "odd/x": "1" }, { "odder/y": "1" }, /this branch changed odder\/y and main odd\/x, which no rule knows/],
    ["main changed the packages to install", { "a/package.json": "{}" }, { "a/x": "1" }, /main changed a\/package\.json: rebase, run pnpm install/],
  ])("leaves the branch as it was and main alone when %s", (_title, theirs, mine, message) => {
    const made = behind(theirs, mine)
    expect(made.gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect(git(made.work, "rev-parse", "HEAD")).toBe(made.head)
    expect(git(made.work, "status", "--porcelain")).toBe("")
    expect(git(made.primary, "rev-parse", "main")).toBe(made.theirs)
    expect(made.ran()).toEqual([])
  })
  it.each<[string, boolean]>([["a/made-by-a", true], ["a/made-by-b", false], ["a/made-by-none", false]])("a generated file that both sides changed, without a conflict: %s, merged %s", (file, merged) => {
    const lines = (first: string, last: string): string => [first, ..."bcdefghij", last, ""].join("\n")
    const { gate, primary, work, commit, ran } = world({ "a/x": "1", ...DONE })
    commit(primary, { [file]: lines("a", "k") })
    git(work, "rebase", "-q", "main")
    commit(work, { [file]: lines("mine", "k") })
    expect(gate().status).toBe(0)
    const head = git(work, "rev-parse", "HEAD")
    const theirs = commit(primary, { [file]: lines("a", "theirs") })
    ran()
    const { status, out } = gate("--merge")
    if (merged) {
      expect(out).toContain("MERGED")
      expect(checks(ran())).toContain("a")
      expect(readFileSync(path.join(primary, file), "utf8")).toBe(lines("mine", "theirs"))
    } else {
      expect([status, out]).toEqual([3, expect.stringContaining(`both changed ${file}, which a command writes`)])
      expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main"), ran()]).toEqual([head, theirs, []])
    }
  })
  it("a generated file that one side changed alone does not stop the merge", () => {
    const { gate } = behind({ "b/x": "1" }, { "a/made-by-none": "1" })
    expect(gate("--merge")).toEqual({ status: 0, out: expect.stringContaining("MERGED") })
  })
  /** A green branch, whatever `prepare` does to it and to main, and main with a file more. */
  const lossy = (prepare: (made: World) => void) => {
    const made = world({ "a/x": "1", ...DONE })
    made.commit(made.primary, { "b/z": "1" }) // or a cherry-pick in the same second would be the same commit
    prepare(made)
    const { primary, work, gate, ran, commit } = made
    const theirs = commit(primary, { "b/y": "1" })
    // The branch is judged as it stands: main is put aside for that.
    git(primary, "reset", "-q", "--hard", git(work, "merge-base", "main", "HEAD"))
    expect(gate().status).toBe(0)
    git(primary, "reset", "-q", "--hard", theirs)
    ran()
    return { ...made, theirs, head: git(work, "rev-parse", "HEAD") }
  }
  /** A branch that stands on two commits for the same line; `land` puts them on main, as the rebase of the other branch did, and does what follows there. */
  const stacked = (land: (made: World, picked: [string, string]) => void) =>
    lossy((made) => {
      const { primary, work, commit } = made
      const picked: [string, string] = [git(work, "rev-parse", "HEAD"), commit(work, { "a/x": "2" })]
      commit(work, { "a/own": "1" })
      for (const one of picked) git(primary, "cherry-pick", one)
      land(made, picked)
    })
  it.each<[string, (made: World, picked: [string, string]) => void, number]>([
    ["landed", () => {}, 3],
    [
      "landed, was taken back and came again",
      ({ primary }, [, second]) => {
        git(primary, "revert", "--no-edit", "HEAD")
        git(primary, "cherry-pick", second)
      },
      5,
    ],
  ])("leaves out by name what the branch stood on when that %s", (_title, land, commits) => {
    const { primary, gate, theirs } = stacked(land)
    const { status, out } = gate("--merge")
    expect(out).toMatch(/left out, main holds the same change already:\n {2}[0-9a-f]+ c\n {2}[0-9a-f]+ c\n/)
    expect(status).toBe(0)
    expect(git(primary, "rev-parse", "main~2"), "one commit and the trackers").toBe(theirs)
    expect(git(primary, "log", "--format=%h", "main", "--", "a/x").split("\n")).toHaveLength(commits)
    expect(["a/x", "a/own"].map((file) => readFileSync(path.join(primary, file), "utf8"))).toEqual(["2", "1"])
  })
  it.each<[string, (made: World) => void, RegExp]>([
    [
      "it has a merge commit",
      ({ primary, work, commit }) => {
        commit(primary, { "b/x": "1" })
        git(work, "merge", "-q", "--no-commit", "--no-ff", "main")
        commit(work, { "a/own": "1" })
      },
      /the branch has a merge commit, and a rebase would drop what it holds of its own: [0-9a-f]+ c\. The branch is as it was/,
    ],
    ["main has its only commit", ({ primary, work }) => void git(primary, "cherry-pick", git(work, "rev-parse", "HEAD")), /main has had every commit of this branch \(without what main has had already: [0-9a-f]+ c\)/],
    [
      "main took back its only commit",
      ({ primary, work }) => {
        git(primary, "cherry-pick", git(work, "rev-parse", "HEAD"))
        git(primary, "revert", "--no-edit", "HEAD")
      },
      /main has had every commit of this branch, and took something of it back/,
    ],
  ])("leaves the branch as it was and main alone when %s", (_title, prepare, message) => {
    const { primary, work, gate, ran, head, theirs } = lossy(prepare)
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect([git(work, "rev-parse", "HEAD"), git(work, "status", "--porcelain"), git(primary, "rev-parse", "main"), ran()]).toEqual([head, "", theirs, []])
    expect(gate("--list").status, "no rebase is left behind").toBe(0)
  })
  it.each([
    ["another message", `git commit -q --amend -m other`, "[0-9a-f]+ c has no counterpart with the same change"],
    ["the same line at another place", `(grep -v mine a/list; echo mine) > new; mv new a/list; git commit -qa --amend --no-edit`, "the files are not those of a merge: a/list"],
  ])("a rebase that leaves %s is taken back", (_title, command, message) => {
    const list = "1\n2\n3\n4\n5\n6\n"
    const { primary, work, gate, ran, commit } = world({ "a/x": "1", ...DONE })
    commit(primary, { "a/list": list })
    git(work, "rebase", "-q", "main")
    const head = commit(work, { "a/list": list.replace("3", "3\nmine") })
    expect(gate().status).toBe(0)
    ran()
    const theirs = commit(primary, { "b/x": "1" })
    // A hook stands for whatever makes git give another result than expected.
    put(primary, ".git/hooks/post-rewrite", `#!/bin/sh\n[ "$1" = rebase ] || exit 0\n${command}\n`)
    chmodSync(path.join(primary, ".git/hooks/post-rewrite"), 0o755)
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(new RegExp(`lost or changed something of the branch: ${message}`)) })
    expect([git(work, "rev-parse", "HEAD"), git(work, "status", "--porcelain"), git(primary, "rev-parse", "main"), ran()]).toEqual([head, "", theirs, []])
  })
  it.each<[string, (made: World, picked: [string, string]) => void, RegExp]>([
    ["taken back, below another one", ({ primary }) => void git(primary, "revert", "--no-edit", "HEAD"), /conflict in a\/x/],
    ["taken back with those above it", ({ primary }) => void git(primary, "revert", "--no-edit", "HEAD", "HEAD~1"), /the files are not those of a merge: \S+, a\/x \(without what main has had already: [0-9a-f]+ c; [0-9a-f]+ c\)/],
    [
      "in another form there",
      ({ primary }) => {
        put(primary, "a/more", "1")
        git(primary, "add", "a/more")
        git(primary, "commit", "-q", "--amend", "--no-edit")
      },
      /stops at [0-9a-f]+ c and finds nothing left of its change \(without what main has had already: [0-9a-f]+ c\)/,
    ],
    ["under another message there", ({ primary }) => void git(primary, "commit", "-q", "--amend", "-m", "other"), /stops at [0-9a-f]+ c and finds nothing left of its change/],
  ])("stops, with the branch as it was, when one commit it stands on is %s", (_title, land, message) => {
    const { primary, work, gate, ran, head, theirs } = stacked(land)
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect([git(work, "rev-parse", "HEAD"), git(work, "status", "--porcelain"), git(primary, "rev-parse", "main"), ran()]).toEqual([head, "", theirs, []])
  })
  /** A landing under `subject` with its trackers, what `then` does to main, and a branch that goes on from the landing. */
  const landedBefore = (subject: string, then: (made: World) => void) => {
    const made = world({ ...DONE })
    const { primary, work, commit, gate, ran } = made
    commit(primary, { "a/list": "1\n2\n3\n4\n5\n6\n", "a/old": "old\n" })
    commit(primary, { "a/x": "1", "a/old": "new\n", "a/list": "1\nmine\n2\n3\n4\n5\n6\n" })
    git(primary, "commit", "-q", "--amend", "-m", subject)
    const landing = git(primary, "rev-parse", "--short", "HEAD")
    commit(primary, { ".plan/TRACKER.md": "new" })
    git(primary, "commit", "-q", "--amend", "-m", "T-P0-01: regenerate both trackers (done)")
    git(work, "rebase", "-q", "main")
    commit(work, { "a/more": "1" })
    const before = git(primary, "rev-parse", "main")
    then(made)
    const theirs = git(primary, "rev-parse", "main")
    git(primary, "reset", "-q", "--hard", before)
    expect(gate().status).toBe(0)
    git(primary, "reset", "-q", "--hard", theirs)
    ran()
    return { ...made, landing, theirs, head: git(work, "rev-parse", "HEAD") }
  }
  const named = ({ primary, commit }: World, subject: string, files: Record<string, string>) => {
    commit(primary, files)
    git(primary, "commit", "-q", "--amend", "-m", subject)
  }
  const revert = ({ primary }: World) => void git(primary, "revert", "--no-edit", "HEAD~1")
  const byHand = ({ primary, commit }: World) => void commit(primary, { "a/x": "0", "b/z": "1" })
  it.each<[string, (made: World) => void, RegExp]>([
    ["by git revert", revert, /T-P0-01 landed before[^]*T-P0-01: the repair: taken back or changed since in a\/list, a\/old, a\/x\n[^]*\nWas it taken back/],
    ["by hand, in part and among other changes", byHand, /taken back or changed since in a\/x\n/],
    ["or not: the same line was changed again", ({ primary, commit }) => void commit(primary, { "a/x": "2" }), /other commits changed the same lines since, so nobody can tell/],
    ["before the task landed again", (made) => {
      revert(made)
      named(made, "T-P0-01: more", { "a/second": "1" })
      named(made, "T-P0-01: regenerate both trackers (done)", { ".plan/TRACKER.md": "newer" })
    }, /T-P0-01: the repair: taken back or changed since in a\/list, a\/old, a\/x\n[^]*\nWas/],
  ])("stops when an earlier landing of the task was taken back %s", (_title, then, message) => {
    const { primary, work, gate, head, theirs, landing } = landedBefore("T-P0-01: the repair", then)
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main")]).toEqual([head, theirs])
    // A person who rebases loses the landing the same way.
    git(work, "rebase", "-q", "main")
    expect(gate().status).toBe(0)
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect(gate("--merge", "--without", git(primary, "rev-parse", "--short", "main")).out, "another commit").toMatch(message)
    expect(gate("--merge", "--without", landing).out).toContain("MERGED")
  })
  it.each<[string, (made: World) => void, string]>([
    ["the commit of another task that changed a line", (made) => named(made, "T-P0-02: two", { "a/x": "2" }), "a/x: missing since HASH T-P0-02: two\n      | 1\n"],
    ["the one that took a file away", (made) => {
      git(made.primary, "rm", "-q", "a/x")
      git(made.primary, "commit", "-qm", "T-P0-02: no x")
    }, "a/x: missing since HASH T-P0-02: no x\n      | 1\n"],
    ["the one that put a removed line back", (made) => named(made, "T-P0-02: back", { "a/old": "old\n" }), "a/old: there again since HASH T-P0-02: back\n      | old\n"],
    ["no line that was there before the landing", (made) => named(made, "T-P0-02: two", { "a/list": "uno\nother\n2\n3\n4\n5\n6\n" }), "a/list: missing since HASH T-P0-02: two\n      | mine\n"],
    ["this branch", ({ work, commit }) => void commit(work, { "a/x": "2" }), "a/x: missing since this branch\n      | 1\n"],
    // A rebase whose conflict was resolved for the wrong side: nothing tells it from a change that was meant, so the gate does not go on by itself.
    ["a rebase of another task that lost the landing", ({ primary }) => {
      git(primary, "switch", "-q", "-c", "two", "HEAD~2")
      put(primary, "a/x", "2")
      git(primary, "add", "-A")
      git(primary, "commit", "-qm", "T-P0-02: two")
      git(primary, "rebase", "-q", "-X", "theirs", "main")
      git(primary, "switch", "-q", "main")
      git(primary, "merge", "-q", "--ff-only", "two")
    }, "a/x: missing since HASH T-P0-02: two\n      | 1\n"],
  ])("a stop names the lines of the earlier landing that are not there, and %s", (_title, then, lines) => {
    const { primary, gate } = landedBefore("T-P0-01: the repair", then)
    const { status, out } = gate("--merge")
    expect(status).toBe(3)
    expect(out).toContain(`    ${lines.replace("HASH", git(primary, "rev-parse", "--short", "main"))}Was it taken back?`)
  })
  const text = (...lines: string[]): string => lines.map((line) => `${line}\n`).join("")
  it.each<[string, string, string[], string[], [string, string[]][], RegExp]>([
    ["a line that was moved and later lost stands under the commit that lost it", "a/f", ["1", "2", "3", "4", "5"], ["1", "mine", "2", "3", "4", "5"], [["moves", ["1", "2", "3", "4", "mine", "5"]], ["loses", ["1", "2", "3", "4", "5"]]], /a\/f: missing since \S+ T-P0-02: loses\n +\| mine\n/],
    ["the second copy of a line is back, beside another change", "a/f", ["same", "1", "2", "same", "3", "4", "v=old"], ["same", "1", "2", "3", "4", "v=new"], [["two", ["same", "1", "2", "same", "3", "4", "v=other"]]], /a\/f: missing since \S+ T-P0-02: two\n +\| v=new\n +a\/f: there again since \S+ T-P0-02: two\n +\| same \[2 times, 1 after the landing\]\n/],
    ["one of two copies is missing", "a/f", ["1", "2"], ["same", "1", "2", "same"], [["two", ["same", "1", "2"]]], /a\/f: missing since \S+ T-P0-02: two\n +\| same \[1 of 2 are there\]\n/],
    ["two copies that two commits lost stand under both", "a/f", ["1", "2", "3"], ["same", "1", "2", "same", "3"], [["one", ["1", "2", "same", "3"]], ["both", ["1", "2", "3"]]], /a\/f: missing since \S+ T-P0-02: one\n +\| same\n +a\/f: missing since \S+ T-P0-02: both\n +\| same\n/],
    ["a copy that was lost, put back and lost again stands under the last loss", "a/f", ["1", "2", "3"], ["same", "1", "2", "same", "3"], [["first", ["1", "2", "same", "3"]], ["again", ["same", "1", "2", "same", "3"]], ["last", ["same", "1", "2", "3"]]], /a\/f: missing since \S+ T-P0-02: last\n +\| same \[1 of 2 are there\]\n/],
    ["two copies that two commits brought back stand under both", "a/f", ["same", "1", "2", "same", "3"], ["1", "2", "3"], [["one", ["1", "2", "same", "3"]], ["both", ["same", "1", "2", "same", "3"]]], /a\/f: there again since \S+ T-P0-02: one\n +\| same\n +a\/f: there again since \S+ T-P0-02: both\n +\| same\n/],
    ["a blank line that the landing took out is back, beside another change", "a/f", ["1", "", "2", "3", "4", "v=1"], ["1", "2", "3", "4", "v=2"], [["two", ["1", "", "2", "3", "4", "v=3"]]], /a\/f: missing since \S+ T-P0-02: two\n +\| v=2\n +a\/f: and changes this list cannot name: [^\n]*\n/],
    ["a line that was taken out and put back is there", "a/f", ["1", "2", "3", "4"], ["1", "mine", "2", "3", "v", "4"], [["out", ["1", "2", "3", "v", "4"]], ["back", ["1", "mine", "2", "3", "v", "4"]], ["other", ["1", "mine", "2", "3", "w", "4"]]], /a\/f: missing since \S+ T-P0-02: other\n +\| v\n/],
    ["a blank line has no number of its own, and that is said", "a/f", ["1", "2", "3", "4", "v=1"], ["1", "", "2", "3", "4", "v=2"], [["two", ["1", "2", "3", "4", "v=3"]]], /a\/f: missing since \S+ T-P0-02: two\n +\| v=2\n +a\/f: and changes this list cannot name: [^\n]*\n/],
    ["a blank line alone names who changed the file", "a/f", ["1", "2"], ["1", "", "2"], [["two", ["1", "2"]]], /a\/f: this list cannot name what differs [^\n]*; changed since by \S+ T-P0-02: two\n/],
    ["the indentation is shown, and a name that git quotes is not", "a/fü", ["1", "2"], ["1", "  mine", "2"], [["two", ["1", "    mine", "2"]]], /a\/fü: missing since \S+ T-P0-02: two\n +\| {3}mine\n/],
  ])("a stop, by the number of each line: %s", (_title, file, before, landing, later, lines) => {
    const { gate } = landedBefore("T-P0-01: the repair", (made) => {
      named(made, "T-P0-02: before", { [file]: text(...before) })
      named(made, "T-P0-01: more", { [file]: text(...landing) })
      for (const [title, contents] of later) named(made, `T-P0-02: ${title}`, { [file]: text(...contents) })
    })
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(new RegExp(`(?:changed the same lines since, so nobody can tell|in ${file})\\n +${lines.source}Was it taken back`)) })
  })
  it("a stop writes out five lines for each commit, and says how many more there are", () => {
    const many = (text: string) => Array.from({ length: 8 }, (_, i) => `${text} ${i}\n`).join("")
    const { gate } = landedBefore("T-P0-01: the repair", (made) => {
      named(made, "T-P0-01: more", { "a/many": many("own") })
      named(made, "T-P0-02: two", { "a/many": many("other") })
    })
    expect(gate("--merge").out).toMatch(/a\/many: missing since \S+ T-P0-02: two\n(?: +\| own \d\n){5} +and 3 more\n/)
  })
  it("goes on after what the message says: the landing is applied again before the new commits", () => {
    const { primary, work, gate, landing, head } = landedBefore("T-P0-01: the repair", revert)
    git(work, "reset", "-q", "--hard", "main")
    git(work, "cherry-pick", landing, `${head}~1`, head)
    expect(gate().status).toBe(0)
    expect(gate("--merge").out).toContain("MERGED")
    expect(["a/x", "a/more"].map((file) => readFileSync(path.join(primary, file), "utf8"))).toEqual(["1", "1"])
  })
  it.each<[string, string, (made: World) => void]>([
    ["it is still there, and other lines of its files changed", "T-P0-01: the repair", ({ primary, commit }) => void commit(primary, { "a/list": "1\nmine\n2\n3\n4\n5\n6\nother\n" })],
    ["main applied it again", "T-P0-01: the repair", (made) => {
      revert(made)
      git(made.primary, "revert", "--no-edit", "HEAD")
    }],
    ["it was the landing of another task", "T-P0-011: other", revert],
    ["the change of another task was taken back that stood between a note and a repair of this one", "T-P0-01: the repair", (made) => {
      named(made, "T-P0-01: a note", { ".plan/note.md": "1" })
      named(made, "T-P0-02: other", { "b/x": "1" })
      named(made, "T-P0-01: more", { "a/second": "1", ".plan/note.md": "3" })
      named(made, "T-P0-01: regenerate both trackers (done)", { ".plan/TRACKER.md": "newer" })
      named(made, "T-P0-02: taken back", { "b/x": "0", ".plan/note.md": "2" })
    }],
  ])("an earlier landing does not stop the gate when %s", (_title, subject, then) => {
    const { primary, gate } = landedBefore(subject, then)
    expect(gate("--merge").out).toContain("MERGED")
    expect(readFileSync(path.join(primary, "a/more"), "utf8")).toBe("1")
  })
  it("the settings of a user do not change the commits or move another branch", () => {
    const { primary, work, gate } = stacked(({ work, commit }) => {
      git(work, "config", "rebase.missingCommitsCheck", "error")
      for (const name of ["rebase.autoSquash", "rebase.updateRefs", "rebase.autoStash", "rerere.enabled", "rerere.autoUpdate"]) git(work, "config", name, "true")
      git(work, "config", "rebase.backend", "apply")
      git(work, "branch", "another")
      commit(work, { "a/z": "1" })
      git(work, "commit", "-q", "--amend", "-m", "fixup! c")
    })
    const another = git(work, "rev-parse", "another")
    expect(gate("--merge").out).toContain("MERGED")
    expect(git(primary, "log", "-3", "--format=%s", "main")).toBe("T-P0-01: regenerate both trackers (done)\nfixup! c\nc")
    expect(git(work, "rev-parse", "another")).toBe(another)
  })
  it("a rebase that somebody else began stays, and a worktree without a branch is refused", () => {
    const { work, primary, gate, head, theirs } = behind({ "b/x": "1" })
    spawnSync("git", ["-c", "sequence.editor=echo break >", "rebase", "-i", "main"], { cwd: work })
    const begun = path.join(primary, ".git/worktrees/work/rebase-merge")
    expect(existsSync(begun)).toBe(true)
    expect(gate("--merge", "--task", "T-P0-01")).toEqual({ status: 3, out: expect.stringContaining("not finished in this worktree (rebase-merge)") })
    expect(existsSync(begun)).toBe(true)
    git(work, "rebase", "--abort")
    git(work, "switch", "-q", "--detach")
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringContaining("no branch is checked out") })
    expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main")]).toEqual([head, theirs])
  })
  it.each([
    ["second", ["a"]],
    ["third", ["a", "b"]],
  ])("killed for good while the %s gate runs, it merges nothing", async (_title, holds) => {
    const { dir, primary, start, commit } = behind({ "shared/x": "1" }, { "a/x": "1", "b/x": "1" })
    const notes = path.join(dir, "ran.txt")
    const said = (line: string) => until(() => existsSync(notes) && readFileSync(notes, "utf8").includes(line))
    for (const name of holds) writeFileSync(path.join(dir, `hold-${name}`), "")
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await said("start a\n")
    if (holds.length > 1) {
      commit(primary, { "b/y": "1" })
      rmSync(path.join(dir, "hold-a"))
      await said("start b\n")
    }
    const theirs = git(primary, "rev-parse", "main")
    child.kill("SIGKILL")
    await ended
    const last = holds.at(-1)
    rmSync(path.join(dir, `hold-${last}`))
    await said(`end ${last}\n`)
    await new Promise((resolve) => setTimeout(resolve, 3000))
    expect(git(primary, "rev-parse", "main")).toBe(theirs)
    expect(existsSync(path.join(primary, ".git/tsl-main.lock"))).toBe(false)
  })
  it("a file no rule knows on one side only: every check of the change runs on the merged tree", () => {
    const { gate, ran } = behind({ "odd/x": "1" }, { "a/x": "1", "b/x": "1" })
    expect(gate("--merge").status).toBe(0)
    expect(checks(ran())).toEqual(["a", "b", "lean-build", "plan", "slow-quick"])
  })
  it("a branch that was not green before is not rebased", () => {
    const { work, gate, ran, commit } = behind({ "b/x": "1" })
    const head = commit(work, { "a/x": "2" })
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(/not judged[^]*stale a: since then a\/x/) })
    expect(git(work, "rev-parse", "HEAD")).toBe(head)
    expect(ran()).toEqual([])
  })
  it("main gains code again while the second gate runs: another round; the fifth is the last", async () => {
    const { dir, primary, start, ran, commit } = behind({ "shared/x": "1" })
    const notes = path.join(dir, "ran.txt")
    writeFileSync(path.join(dir, "hold-a"), "")
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => existsSync(notes) && readFileSync(notes, "utf8").includes("start a\n"))
    const theirs = commit(primary, { "b/x": "1" })
    rmSync(path.join(dir, "hold-a"))
    expect(await ended).toBe(0)
    expect(git(primary, "rev-parse", "main~2")).toBe(theirs)
    expect(checks(ran())).toEqual(["a", "plan", "plan", "slow-quick", "slow-quick"])
    const late = behind({ "b/x": "1" })
    expect(late.gate("--merge", "--round", "5")).toEqual({ status: 3, out: expect.stringContaining("main gained code 5 times") })
    expect(late.gate("--merge", "--round", "6").status).toBe(2)
    expect(late.gate("--round", "2").status).toBe(2)
  })
  it("the gate of the merged tree judges it, not the one the branch had", () => {
    const { gate } = behind({ "scripts/gate.mjs": `${readFileSync(path.join(ROOT, "scripts/gate.mjs"), "utf8")}\nconsole.log("the gate of main")\n` })
    expect(gate("--merge")).toEqual({ status: 0, out: expect.stringContaining("the gate of main") })
  })
  it("ending it ends the gate of the merged tree, and nothing is merged", async () => {
    const { dir, primary, start, theirs } = behind({ "shared/x": "1" })
    const notes = path.join(dir, "ran.txt")
    writeFileSync(path.join(dir, "hold-a"), "")
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => existsSync(notes) && readFileSync(notes, "utf8").includes("start a\n"))
    child.kill("SIGTERM")
    expect(await ended).toBe(143)
    await new Promise((resolve) => setTimeout(resolve, 500))
    rmSync(path.join(dir, "hold-a"))
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(readFileSync(notes, "utf8")).not.toContain("end a")
    expect(git(primary, "rev-parse", "main")).toBe(theirs)
  })
  it("the stress part that still reads the worktree ends before the rebase, and a red one stops it", async () => {
    const { dir, primary, work, gate, start, said, commit } = world({ "front/x": "1", ...DONE })
    for (const file of ["first-is-enough", "hold-stress", "red-stress"]) writeFileSync(path.join(dir, file), "")
    expect(gate().status).toBe(0)
    const head = git(work, "rev-parse", "HEAD")
    const theirs = commit(primary, { "b/x": "1" })
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await said("the rebase waits for its end")
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect([child.exitCode, git(work, "rev-parse", "HEAD")]).toEqual([null, head])
    rmSync(path.join(dir, "hold-stress"))
    expect(await ended).toBe(3)
    expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main")]).toEqual([head, theirs])
  })
})

describe("the proof that a rebase lost nothing (scripts/lib/gate-rebase.mjs, T-P6-437)", () => {
  const text = (...changed: [number, string][]): string => Array.from({ length: 30 }, (_, i) => changed.find(([at]) => at === i)?.[1] ?? `line ${i}`).join("\n") + "\n"
  /** Main moves the lines of the branch down; `remake` makes the commits of the branch again on it. */
  const proof = (remake: (made: World, commits: string[]) => void): string | null => {
    const made = world({ "a/x": text([20, "mine"]) })
    const { primary, work, commit } = made
    writeFileSync(path.join(work, "a/bin"), Buffer.from([0, 1, 2]))
    commit(work, { "a/y": "1" })
    const [before, base] = [git(work, "rev-parse", "HEAD"), git(work, "merge-base", "main", "HEAD")]
    const main = commit(primary, { "b/x": "1" })
    git(work, "switch", "-q", "--detach", "main")
    remake(made, [git(work, "rev-parse", `${before}~1`), before])
    return lostBetween(work, { base, before, main, after: "HEAD" })
  }
  const pick = ({ work }: World, ...commits: string[]) => commits.forEach((commit) => git(work, "cherry-pick", commit))

  it("the rebase itself refuses one that somebody else began, which can happen while the checks run", () => {
    const { primary, work, commit } = world({ "a/x": "1" })
    const main = commit(primary, { "b/x": "1" })
    spawnSync("git", ["-c", "sequence.editor=echo break >", "rebase", "-q", "-i", "main"], { cwd: work })
    const todo = () => readFileSync(path.resolve(work, git(work, "rev-parse", "--git-path", "rebase-merge/orig-head")), "utf8")
    const theirs = todo()
    expect(rebaseOnto(work, main).refused).toMatch(/not finished in this worktree \(rebase-merge\)/)
    expect(todo()).toBe(theirs)
  })
  it("is content with the same commits, also when their lines moved", () => {
    expect(proof((made, commits) => pick(made, ...commits))).toBe(null)
    const { primary, work, commit } = world()
    commit(primary, { "a/x": text() })
    git(work, "reset", "-q", "--hard", "main")
    const before = commit(work, { "a/x": text([20, "mine"]) })
    const base = git(work, "rev-parse", "main")
    const main = commit(primary, { "a/x": `new\nlines\n${text()}` })
    git(work, "rebase", "-q", "main")
    expect(lostBetween(work, { base, before, main, after: "HEAD" })).toBe(null)
  })
  it.each<[string, (made: World, commits: string[]) => void, RegExp]>([
    ["one is missing", (made, [first]) => pick(made, first!), /has no counterpart/],
    ["the first is missing", (made, [, second]) => pick(made, second!), /has no counterpart/],
    ["they are in another order", (made, [first, second]) => pick(made, second!, first!), /has no counterpart/],
    ["one is empty", (made, [first, second]) => [pick(made, first!), git(made.work, "commit", "-q", "--allow-empty", "-C", second!)], /has no counterpart/],
    ["two are one", (made, commits) => [pick(made, ...commits), git(made.work, "reset", "-q", "--soft", "HEAD~2"), git(made.work, "commit", "-q", "-m", "c")], /has no counterpart/],
    ["one has another line", (made, commits) => [pick(made, ...commits), writeFileSync(path.join(made.work, "a/y"), "2"), git(made.work, "commit", "-qa", "--amend", "--no-edit")], /has no counterpart/],
    ["one has another binary file", (made, commits) => [pick(made, ...commits), writeFileSync(path.join(made.work, "a/bin"), Buffer.from([0, 1, 3])), git(made.work, "commit", "-qa", "--amend", "--no-edit")], /has no counterpart/],
    ["one has another message", (made, commits) => [pick(made, ...commits), git(made.work, "commit", "-q", "--amend", "-m", "other")], /has no counterpart/],
    ["there is one more", (made, commits) => [pick(made, ...commits), made.commit(made.work, { "a/more": "1" })], /came with the rebase/],
  ])("names a commit when %s", (_title, remake, message) => {
    expect(proof(remake)).toMatch(message)
  })
})
