import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { LEAN_PROBE_ENV, REPO, lean, leanBuild } from "../packages/translate/test/support/lean-probe.ts"
import { expectRejected } from "../packages/translate/test/support/rejected.ts"
import { configDefaults } from "vitest/config"
import { ISOLATED_PACKAGES, LEAN_PROBE, SKIP_SETUP, SKIP_TESTS_ENV, SOURCE_TEXT_TESTS, configOf, isLeanProbeOnly, leanProbeOnlyTests, look, mutationRunOf } from "../stryker.config.vitest.mjs"
import { SPAWNING_TESTS } from "../vitest.config.ts"
import { runCommand } from "./support/run-command.mjs"

/**
 * T-P2-68: the Stryker run of @ts-lean/translate keeps the spawning test files whose only process start is the Lean
 * probe, with TSL_LEAN_PROBE=skip. Unset, the probe runs Lean; set, the test that would run it is reported skipped (never
 * passed); and the kept set is derived from the imports, so a file that also starts something else stays out.
 */

/** A package of its own. A target that does not exist is never built already, so in the repository its build would wait for the one of another check, for as long as
 * that takes (T-P6-754). */
const workspace = mkdtempSync(path.join(tmpdir(), "stryker-lean-workspace-"))
writeFileSync(path.join(workspace, "lakefile.toml"), 'name = "nothing"\n')
copyFileSync(path.join(REPO, "lean-toolchain"), path.join(workspace, "lean-toolchain"))
afterAll(() => rmSync(workspace, { recursive: true, force: true }))

/** Run with and without the switch (the child run below sets it); a Lean failure each, so a pass proves Lean ran. */
describe("lean probe targets", () => {
  it("lean(): a fixture known to fail Lean fails", { timeout: 400_000 }, async () => {
    const out = await lean("example : (1 : Nat) = 2 := rfl\n", { name: "StrykerLeanSkipProbe" })
    expectRejected(out, "Type mismatch", { times: 1 })
  })

  it("leanBuild(): a target that does not exist fails", { timeout: 400_000 }, () => {
    const out = leanBuild(workspace, ["StrykerLeanSkipNoSuchTarget"])
    expect(out.output).toContain("unknown target `StrykerLeanSkipNoSuchTarget`")
  })
})

interface JsonAssertion {
  readonly fullName: string
  readonly status: string
}

const SELF = "tests/stryker-lean-skip.test.ts"

describe("TSL_LEAN_PROBE switch", () => {
  it("set to skip, the same probe tests are reported skipped, not passed (a child vitest run)", { timeout: 400_000 }, () => {
    const dir = mkdtempSync(path.join(tmpdir(), "stryker-lean-skip-"))
    try {
      const report = path.join(dir, "report.json")
      // Settings of its own. Those of the repository end what earlier runs left, and ask for all processes of the machine: then this test would have no record.
      const config = path.join(dir, "vitest.config.mjs")
      writeFileSync(config, `export default ${JSON.stringify({ root: REPO, test: { include: [SELF] } })}\n`)
      const run = runCommand(
        process.execPath,
        [path.join(REPO, "node_modules/vitest/vitest.mjs"), "run", SELF, "--config", config, "-t", "lean probe targets", "--cache=false", "--reporter=json", `--outputFile=${report}`],
        { cwd: REPO, env: { ...process.env, [LEAN_PROBE_ENV]: "skip" }, limitMs: 380_000 },
      )
      expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(0)
      const json = JSON.parse(readFileSync(report, "utf8")) as { testResults: Array<{ assertionResults: JsonAssertion[] }> }
      const targets = json.testResults.flatMap((file) => file.assertionResults).filter((test) => test.fullName.startsWith("lean probe targets"))
      expect(targets.map((test) => test.fullName).sort()).toEqual([
        "lean probe targets lean(): a fixture known to fail Lean fails",
        "lean probe targets leanBuild(): a target that does not exist fails",
      ])
      expect(targets.map((test) => test.status)).toEqual(["skipped", "skipped"])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("an empty value is unset: the probe runs Lean", { timeout: 400_000 }, () => {
    const saved = process.env[LEAN_PROBE_ENV]
    process.env[LEAN_PROBE_ENV] = ""
    try {
      expect(leanBuild(workspace, ["StrykerLeanSkipNoSuchTarget"]).output).toContain("unknown target `StrykerLeanSkipNoSuchTarget`")
    } finally {
      if (saved === undefined) delete process.env[LEAN_PROBE_ENV]
      else process.env[LEAN_PROBE_ENV] = saved
    }
  })

  it("any other value is an error, before Lean starts", () => {
    const saved = process.env[LEAN_PROBE_ENV]
    process.env[LEAN_PROBE_ENV] = "skp"
    try {
      expect(() => leanBuild(workspace, ["StrykerLeanSkipNoSuchTarget"])).toThrow(`${LEAN_PROBE_ENV} must be "skip" or unset, got "skp"`)
    } finally {
      if (saved === undefined) delete process.env[LEAN_PROBE_ENV]
      else process.env[LEAN_PROBE_ENV] = saved
    }
  })

  describe("outside a running test", () => {
    // In a hook there is no test to skip, so a wrong value cannot hide behind a skip either.
    const outcomes = new Map<string, unknown>()
    beforeAll(() => {
      const saved = process.env[LEAN_PROBE_ENV]
      for (const value of ["skip", "skp"]) {
        process.env[LEAN_PROBE_ENV] = value
        try {
          outcomes.set(value, leanBuild(workspace, ["StrykerLeanSkipNoSuchTarget"]))
        } catch (error) {
          outcomes.set(value, error)
        }
      }
      if (saved === undefined) delete process.env[LEAN_PROBE_ENV]
      else process.env[LEAN_PROBE_ENV] = saved
    }, 400_000)

    it("set to skip, a probe in a hook is an error (there is no test to report skipped), and starts no Lean", () => {
      expect(outcomes.get("skip")).toBeInstanceOf(Error)
      expect((outcomes.get("skip") as Error).message).toBe(`${LEAN_PROBE_ENV}=skip: lake build StrykerLeanSkipNoSuchTarget called outside a running test`)
    })

    it("any other value is an error there too", () => {
      expect(outcomes.get("skp")).toBeInstanceOf(Error)
      expect((outcomes.get("skp") as Error).message).toBe(`${LEAN_PROBE_ENV} must be "skip" or unset, got "skp"`)
    })
  })
})

describe("the derived set of Lean-probe-only test files", () => {
  const KEPT = leanProbeOnlyTests("translate")
  // Synthetic test files in a temporary directory; they reach the repository through relative paths.
  let dir = ""
  const file = (name: string, text: string): string => {
    writeFileSync(path.join(dir, name), text)
    return path.join(dir, name)
  }
  const fromDir = (repoPath: string): string => path.relative(dir, path.join(REPO, repoPath))
  let PROBE = ""
  let CLI_LEAN = ""
  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), "stryker-lean-skip-"))
    PROBE = fromDir(LEAN_PROBE)
    CLI_LEAN = fromDir("packages/cli/src/lean/index.ts")
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it("keeps a file that imports only the probe, directly or through a helper", () => {
    expect(isLeanProbeOnly(file("direct.test.ts", `import { lean } from "${PROBE}"\n`))).toBe(true)
    file("helper.ts", `export { lean } from "${PROBE}"\n`)
    expect(isLeanProbeOnly(file("indirect.test.ts", `import { lean } from "./helper.ts"\n`))).toBe(true)
    file("pure-helper.ts", `export const x = 1\n`)
    expect(isLeanProbeOnly(file("then-pure.test.ts", `import { lean } from "${PROBE}"\nimport { x } from "./pure-helper.ts"\n`))).toBe(true)
  })

  it("terminates on an import cycle", () => {
    file("cycle-a.ts", `import { b } from "./cycle-b.ts"\nexport const a = 1\n`)
    file("cycle-b.ts", `import { a } from "./cycle-a.ts"\nexport const b = 2\n`)
    expect(isLeanProbeOnly(file("cycle.test.ts", `import { a } from "./cycle-a.ts"\nimport { lean } from "${PROBE}"\n`))).toBe(true)
  })

  it("excludes a file that also starts a process itself, through a relative import, or through a workspace package", () => {
    expect(isLeanProbeOnly(file("own.test.ts", `import { lean } from "${PROBE}"\nimport { spawnSync } from "node:child_process"\n`))).toBe(false)
    expect(isLeanProbeOnly(file("execa.test.ts", `import { lean } from "${PROBE}"\nimport { execa } from "execa"\n`))).toBe(false)
    // A `.js` specifier names the `.ts` file next to it (TypeScript's ESM spelling).
    file("starter.ts", `import { spawnSync } from "node:child_process"\nexport const start = spawnSync\n`)
    expect(isLeanProbeOnly(file("js-specifier.test.ts", `import { lean } from "${PROBE}"\nimport { start } from "./starter.js"\n`))).toBe(false)
    expect(isLeanProbeOnly(file("relative.test.ts", `import { lean } from "${PROBE}"\nimport { processToolchain } from "${CLI_LEAN}"\n`))).toBe(false)
    expect(isLeanProbeOnly(file("workspace.test.ts", `import { lean } from "${PROBE}"\nimport { runDrt } from "@ts-lean/drt"\n`))).toBe(false)
  })

  it("a type-only import starts nothing; a file that never reaches the probe is not kept", () => {
    expect(isLeanProbeOnly(file("typed.test.ts", `import type { LeanRun } from "${CLI_LEAN}"\nimport { lean } from "${PROBE}"\n`))).toBe(true)
    expect(isLeanProbeOnly(file("pure.test.ts", `import { describe } from "vitest"\n`))).toBe(false)
  })

  it("on the repository: a probe-only translate file is kept, one that also spawns is not, and every kept file is a spawning one", () => {
    expect(KEPT).toContain("packages/translate/test/recursive.test.ts")
    // It has the helper that builds its own target from lean-probe.ts: with a direct import of it the run would lose the file (T-P6-760).
    expect(KEPT).toContain("packages/translate/test/minus-zero-census.test.ts")
    expect(KEPT).not.toContain("packages/translate/test/oracle.test.ts")
    expect(KEPT).not.toContain("packages/translate/test/lean-reserved-names.test.ts")
    for (const kept of KEPT) expect(SPAWNING_TESTS).toContain(kept)
    expect(KEPT.length).toBeGreaterThan(50)
  })

  it("looks at each file once for a package, and finds for each package what a walk of its own for each test finds", () => {
    const packages = readdirSync(path.join(REPO, "packages")).filter((name) => SPAWNING_TESTS.some((file) => file.startsWith(`packages/${name}/`)))
    expect(packages).toEqual(expect.arrayContaining(["cli", "drt", "front", "smt", "translate"]))
    expect(leanProbeOnlyTests("tsir"), "no test of it starts a process").toEqual([])
    const answers = new Map<string, ReturnType<typeof look>>()
    for (const name of packages) {
      const looks = new Map<string, number>()
      const kept = leanProbeOnlyTests(name, (file: string) => {
        looks.set(file, (looks.get(file) ?? 0) + 1)
        if (!answers.has(file)) answers.set(file, look(file))
        return answers.get(file)!
      })
      expect([...looks].filter(([, times]) => times > 1), name).toEqual([])
      expect(looks.size, name).toBeGreaterThan(0)
      // Nothing but the files themselves passes from one walk to the next: here each test is asked about alone.
      expect(kept, name).toEqual(SPAWNING_TESTS.filter((file) => file.startsWith(`packages/${name}/`) && isLeanProbeOnly(file, (at: string) => answers.get(at) ?? look(at))))
    }
  })

  it("only the translate run changes: it keeps those files and sets the switch; no run isolates files (T-P2-103); the other packages' runs are as before", () => {
    const translate = mutationRunOf("translate")
    expect(translate.env).toEqual({ [LEAN_PROBE_ENV]: "skip" })
    expect(ISOLATED_PACKAGES, "the patched runner stores each file's own coverage, so a shared worker no longer holds a copy per file").toEqual([])
    expect(translate.isolate).toBe(false)
    expect(translate.exclude).toContain("packages/translate/test/oracle.test.ts")
    expect(translate.exclude).not.toContain("packages/translate/test/recursive.test.ts")
    expect(translate.exclude).toEqual(SPAWNING_TESTS.filter((spawning) => !KEPT.includes(spawning)))
    for (const other of ["tsir", "front"]) expect(mutationRunOf(other)).toEqual({ exclude: SPAWNING_TESTS, env: {}, isolate: false })
  })

  it("the vitest config of a run applies it: translate keeps the probe files with the switch, front is as before", () => {
    const translate = configOf("translate").test
    expect(translate?.exclude).toEqual([...configDefaults.exclude, ...mutationRunOf("translate").exclude])
    expect(translate?.exclude).not.toContain("packages/translate/test/recursive.test.ts")
    expect(translate?.env).toEqual({ [LEAN_PROBE_ENV]: "skip", [SKIP_TESTS_ENV]: JSON.stringify(SOURCE_TEXT_TESTS.translate) })
    expect(translate?.isolate).toBe(false)
    const front = configOf("front").test
    expect(front?.exclude).toEqual([...configDefaults.exclude, ...SPAWNING_TESTS])
    expect(front?.env).toEqual({ [SKIP_TESTS_ENV]: JSON.stringify(SOURCE_TEXT_TESTS.front) })
    expect(front?.isolate).toBe(false)
  })
})

/**
 * Stryker runs only the tests that cover a mutant, by setting a name pattern on the project for that run, and gives the
 * run a time budget derived from those tests alone. A `testNamePattern` in the config outranks it (vitest keeps the
 * config's pattern as its global override), so every test of each covering file ran and slow files timed out: a
 * Timeout counts as detected, so mutants no test kills were scored killed. The source-text tests are skipped by a setup
 * file instead. A child process drives vitest's API the way @stryker-mutator/vitest-runner 10.1.1 does.
 */
describe("the mutation run's test filter (Stryker's per-mutant name pattern applies)", () => {
  const DRIVER = `
import { createRequire } from "node:module"
const { createVitest } = await import(createRequire(process.cwd() + "/package.json").resolve("vitest/node"))
const [file, pattern] = process.argv.slice(1)
const ctx = await createVitest("test", { config: "stryker.config.vitest.mjs", pool: "threads", maxWorkers: 1, watch: false, cache: false, coverage: { enabled: false }, maxConcurrency: 1, bail: 1, reporters: [] })
ctx.state.filesMap.clear()
ctx.projects.forEach((project) => { project.config.testNamePattern = pattern === "" ? undefined : new RegExp(pattern) })
await ctx.start([file])
const walk = (task) => (task.tasks ? task.tasks.flatMap(walk) : [[task.fullTestName, task.result?.state ?? task.mode]])
console.log(JSON.stringify(Object.fromEntries(ctx.state.getFiles().flatMap(walk))))
await ctx.close()
`
  const FILE = "packages/tsir/test/spread-calls.test.ts"
  const SOURCE_TEXT = SOURCE_TEXT_TESTS.tsir[0]!
  const ONE = "the bounded-stack helpers (T-CHK-16) > pushAll appends in order and takes any iterable"
  const states = (pattern: string): Record<string, string> => {
    const run = runCommand(process.execPath, ["--input-type=module", "-e", DRIVER, FILE, pattern], {
      cwd: REPO,
      env: { ...process.env, TSL_STRYKER_PACKAGE: "tsir" },
      limitMs: 280_000,
    })
    expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(0)
    return JSON.parse(run.stdout.trim().split("\n").at(-1)!) as Record<string, string>
  }

  it("the config sets no name pattern; the setup file gets the source-text names", () => {
    for (const name of ["tsir", "front", "translate"]) {
      const test = configOf(name).test
      expect(test?.testNamePattern).toBeUndefined()
      expect(test?.setupFiles).toEqual([path.join(REPO, SKIP_SETUP)])
      expect(JSON.parse(test?.env?.[SKIP_TESTS_ENV] ?? "null")).toEqual(SOURCE_TEXT_TESTS[name])
    }
  })

  it("a run without a pattern (the dry run) skips the source-text test and runs the rest", { timeout: 300_000 }, () => {
    const all = states("")
    expect(all[SOURCE_TEXT]).toBe("skip")
    expect(all[ONE]).toBe("pass")
    expect(Object.values(all).filter((state) => state === "skip")).toHaveLength(1)
  })

  it("a run with Stryker's pattern (a mutant run) runs only the tests it names", { timeout: 300_000 }, () => {
    const escaped = ONE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const one = states(`(?:${escaped})\\s*$`)
    expect(Object.entries(one).filter(([, state]) => state !== "skip")).toEqual([[ONE, "pass"]])
  })
})
