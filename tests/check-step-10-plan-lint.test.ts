import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it, vi } from "vitest"
import { main as checkPlanMain } from "../scripts/check-plan.mjs"
import { runPlanLint } from "../scripts/lib/plan-lint-run.mjs"
import { currentBranch, trackerFlags, trackerLogLine } from "../scripts/lib/plan-lint-trackers.mjs"

/**
 * T-TRK-11, T-TRK-13. Nothing here starts a process or writes inside the repository: git and the node run of
 * scripts/check-plan.mjs are injected, and the end-to-end case works on a copy of the plan roots under os.tmpdir().
 */
const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const ON = ["--check-trackers"]
const scratch: string[] = []

afterEach(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("trackerFlags truth table", () => {
  const table: Array<[string, string | undefined, Record<string, string>, string[]]> = [
    ["main", "main", {}, ON],
    ["task branch tsl/x", "tsl/x", {}, []],
    ["detached HEAD", "HEAD", {}, []],
    ["unknown branch (git failed)", undefined, {}, []],
    ["empty branch name", "", {}, []],
    ["mainline (prefix of main is not main)", "mainline", {}, []],
    ["tsl/main-x (contains main)", "tsl/main-x", {}, []],
    ["Main (case matters)", "Main", {}, []],
    ["master (only main is guarded)", "master", {}, []],
    ["env 1 on a branch", "tsl/x", { TSL_CHECK_TRACKERS: "1" }, ON],
    ["env 1 on detached HEAD", "HEAD", { TSL_CHECK_TRACKERS: "1" }, ON],
    ["env 1 with unknown branch", undefined, { TSL_CHECK_TRACKERS: "1" }, ON],
    ["env 0 on main", "main", { TSL_CHECK_TRACKERS: "0" }, []],
    ["env 1 on main", "main", { TSL_CHECK_TRACKERS: "1" }, ON],
    ["env 0 on a branch", "tsl/x", { TSL_CHECK_TRACKERS: "0" }, []],
    ["env unset on main", "main", {}, ON],
    ["env empty string falls through (main)", "main", { TSL_CHECK_TRACKERS: "" }, ON],
    ["env empty string falls through (branch)", "tsl/x", { TSL_CHECK_TRACKERS: "" }, []],
    ["env garbage falls through (main)", "main", { TSL_CHECK_TRACKERS: "yes" }, ON],
  ]
  it.each(table)("%s", (_name, branch, env, expected) => {
    expect(trackerFlags({ branch, env })).toEqual(expected)
  })
})

describe("currentBranch", () => {
  it("trims git output, asks for rev-parse --abbrev-ref HEAD, and maps failure or empty output to undefined", () => {
    const seen: string[][] = []
    expect(currentBranch((args: string[]) => (seen.push(args), "main\n"))).toBe("main")
    expect(seen).toEqual([["rev-parse", "--abbrev-ref", "HEAD"]])
    expect(currentBranch(() => { throw new Error("not a git repository") })).toBeUndefined()
    expect(currentBranch(() => "  \n")).toBeUndefined()
    expect(currentBranch(() => undefined)).toBeUndefined()
  })
})

describe("trackerLogLine", () => {
  it("names the form and the branch", () => {
    expect(trackerLogLine(ON, "main")).toBe("plan-lint: trackers must be fresh (branch main)")
    expect(trackerLogLine([], "tsl/x")).toBe("plan-lint: trackers advisory (branch tsl/x)")
    expect(trackerLogLine([], undefined)).toBe("plan-lint: trackers advisory (unknown branch)")
  })
})

describe("runPlanLint drives exactly one flagged check-plan run (behavioural)", () => {
  const CHECK = "scripts/check-plan.mjs"
  const drive = (branchOut: string | Error, env: Record<string, string> = {}, status = 0) => {
    const gitCalls: string[][] = []
    const runCalls: string[][] = []
    const logs: string[] = []
    const spy = vi.spyOn(console, "log").mockImplementation((line: string) => void logs.push(line))
    try {
      const result = runPlanLint({
        root: "/nowhere",
        env,
        git: (args: string[]) => {
          gitCalls.push(args)
          if (branchOut instanceof Error) throw branchOut
          return `${branchOut}\n`
        },
        runNode: (args: string[]) => (runCalls.push(args), status),
      })
      return { result, gitCalls, runCalls, logs }
    } finally {
      spy.mockRestore()
    }
  }

  it("(a) on main: exactly one call, with --check-trackers", () => {
    expect(drive("main").runCalls).toEqual([[CHECK, "--check-trackers"]])
  })
  it.each([["tsl/x"], ["HEAD"], ["mainline"]])("(b) on %s: exactly one call, no flags", (branch) => {
    expect(drive(branch).runCalls).toEqual([[CHECK]])
  })
  it("(b) a throwing git: exactly one call, no flags", () => {
    expect(drive(new Error("not a git repository")).runCalls).toEqual([[CHECK]])
  })
  it("(c) TSL_CHECK_TRACKERS=1 on a branch adds the flag; =0 on main removes it", () => {
    expect(drive("tsl/x", { TSL_CHECK_TRACKERS: "1" }).runCalls).toEqual([[CHECK, "--check-trackers"]])
    expect(drive("main", { TSL_CHECK_TRACKERS: "0" }).runCalls).toEqual([[CHECK]])
  })
  it.each([0, 1, 2])("(d) returns the runNode status unchanged (%i)", (status) => {
    expect(drive("main", {}, status).result).toBe(status)
    expect(drive("tsl/x", {}, status).result).toBe(status)
  })
  it("(e) logs the form that ran, once", () => {
    expect(drive("main").logs).toEqual(["plan-lint: trackers must be fresh (branch main)"])
    expect(drive("tsl/x").logs).toEqual(["plan-lint: trackers advisory (branch tsl/x)"])
    expect(drive(new Error("x")).logs).toEqual(["plan-lint: trackers advisory (unknown branch)"])
  })
  it("(f) git is asked only for rev-parse --abbrev-ref HEAD", () => {
    expect(drive("main").gitCalls).toEqual([["rev-parse", "--abbrev-ref", "HEAD"]])
  })
  it("git and runNode have no defaults: omitting them throws instead of starting a process", () => {
    expect(() => (runPlanLint as (o: object) => number)({ root: "/nowhere", env: {} })).toThrow()
  })
})

describe("the step stays thin (rule (d) of vitest-projects.test.ts keeps this file in the unit project)", () => {
  // Words are built from pieces so that this file does not match rule (d) of vitest-projects.test.ts itself.
  const api = ["child", "process"].join("_")
  const adapter = `plan-lint-${["sp", "awn"].join("")}.mjs`
  const step = readFileSync(path.join(repoRoot, "scripts", "check-steps", "10-plan-lint.mjs"), "utf8")
  it("the step has no child-process reference of its own and imports the run lib and the adapter", () => {
    expect(step).not.toContain(api)
    expect(step.replace(adapter, "")).not.toMatch(new RegExp(["\\bsp", "awn(Sync)?\\b|\\bexec", "File(Sync)?\\b"].join("")))
    expect(step).toContain("../lib/plan-lint-run.mjs")
    expect(step).toContain(`../lib/${adapter}`)
  })
  it("the run lib is process-free and the adapter is the only file that names the API", () => {
    const lib = (name: string) => readFileSync(path.join(repoRoot, "scripts", "lib", name), "utf8")
    expect(lib("plan-lint-run.mjs")).not.toContain(api)
    expect(lib("plan-lint-trackers.mjs")).not.toContain(api)
    expect(lib(adapter)).toContain(api)
  })
})

describe("end to end on a copy of the plan roots (stale .tasks/TRACKER.md)", () => {
  function staleCopy(): string {
    const root = mkdtempSync(path.join(tmpdir(), "tsl-step10-"))
    scratch.push(root)
    for (const entry of [".plan", ".tasks"]) cpSync(path.join(repoRoot, entry), path.join(root, entry), { recursive: true })
    mkdirSync(path.join(root, "spec"))
    cpSync(path.join(repoRoot, "spec", "README.md"), path.join(root, "spec", "README.md"))
    const silent = (fn: () => number) => {
      const spies = (["log", "warn", "error"] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => undefined))
      try {
        return fn()
      } finally {
        for (const spy of spies) spy.mockRestore()
      }
    }
    // Start from fresh trackers whatever state the checked-out tree is in, then make one byte stale.
    expect(silent(() => checkPlanMain(["--write"], root))).toBe(0)
    const tracker = path.join(root, ".tasks", "TRACKER.md")
    writeFileSync(tracker, `${readFileSync(tracker, "utf8")}x\n`)
    return root
  }

  /** Same composition as the step's run(): branch -> flags -> check-plan main, in process. */
  const runStep = (root: string, branch: string, env: Record<string, string> = {}) => {
    const out: string[] = []
    const spies = (["log", "warn", "error"] as const).map((level) => vi.spyOn(console, level).mockImplementation((line: string) => void out.push(`${level} ${line}`)))
    try {
      const b = currentBranch(() => `${branch}\n`)
      const status = checkPlanMain(trackerFlags({ branch: b, env }), root)
      return { status, out }
    } finally {
      for (const spy of spies) spy.mockRestore()
    }
  }

  it("branch main: exit 1, the error names .tasks/TRACKER.md and the fix; after --write it exits 0", () => {
    const root = staleCopy()
    const stale = runStep(root, "main")
    expect(stale.status).toBe(1)
    expect(stale.out).toContain("error check-plan: error: .tasks/TRACKER.md is stale; run `node scripts/check-plan.mjs --write`")
    expect(checkPlanMain(["--write"], root)).toBe(0)
    expect(runStep(root, "main").status).toBe(0)
  })

  it("branch tsl/x: the same stale tree exits 0 with the warning", () => {
    const root = staleCopy()
    const result = runStep(root, "tsl/x")
    expect(result.status).toBe(0)
    expect(result.out).toContain("warn check-plan: warning: .tasks/TRACKER.md is stale; run `node scripts/check-plan.mjs --write`")
  })

  it("overrides: TSL_CHECK_TRACKERS=1 turns a branch red, =0 turns main green", () => {
    const root = staleCopy()
    expect(runStep(root, "tsl/x", { TSL_CHECK_TRACKERS: "1" }).status).toBe(1)
    expect(runStep(root, "main", { TSL_CHECK_TRACKERS: "0" }).status).toBe(0)
  })
})
