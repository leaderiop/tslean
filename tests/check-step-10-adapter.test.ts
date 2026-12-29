import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { present } from "./support/present.ts"
import { loadPlan, main as checkPlanMain, STATUS_ORDER, validatePlan } from "../scripts/check-plan.mjs"
import { run } from "../scripts/check-steps/10-plan-lint.mjs"
import { defaultGit, defaultRunNode } from "../scripts/lib/plan-lint-spawn.mjs"
import { runCommand } from "./support/run-command.mjs"

/**
 * T-TRK-14. The REAL process adapter of check-step 10 (scripts/lib/plan-lint-spawn.mjs) and the REAL step wrapper
 * (scripts/check-steps/10-plan-lint.mjs), driven against three scratch repositories under os.tmpdir(): `good`, where
 * `node scripts/check-plan.mjs` passes, `broken`, a copy that differs by one task whose status the loader rejects, and
 * `stale`, a copy whose plan is valid but whose .tasks/TRACKER.md is stale, so only the tracker flag decides the outcome.
 * Nothing is written inside the repository tree. tests/check-step-10-plan-lint.test.ts covers the process-free logic.
 */
const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const STEP_URL = pathToFileURL(path.join(repoRoot, "scripts", "check-steps", "10-plan-lint.mjs")).href
const ADAPTER_URL = pathToFileURL(path.join(repoRoot, "scripts", "lib", "plan-lint-spawn.mjs")).href

let parent = ""
let good = ""
let broken = ""
let stale = ""

/** A child env that inherits nothing that steers git or the tracker form: TSL_CHECK_TRACKERS is set explicitly. */
function childEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const [key, value] of Object.entries(process.env)) if (!key.startsWith("GIT_") && key !== "TSL_CHECK_TRACKERS") env[key] = value
  return { ...env, TSL_CHECK_TRACKERS: "1", ...extra }
}

function silently<T>(fn: () => T): T {
  const spies = (["log", "warn", "error"] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => undefined))
  try {
    return fn()
  } finally {
    for (const spy of spies) spy.mockRestore()
  }
}

/** A scratch repo: what scripts/check-plan.mjs loads, node_modules linked (js-yaml), one empty commit on `main`. */
function scratchRepo(name: string, from?: string): string {
  const root = path.join(parent, name)
  if (from === undefined) {
    mkdirSync(path.join(root, "spec"), { recursive: true })
    for (const entry of [".plan", ".tasks", "scripts"]) cpSync(path.join(repoRoot, entry), path.join(root, entry), { recursive: true })
    cpSync(path.join(repoRoot, "spec", "README.md"), path.join(root, "spec", "README.md"))
    symlinkSync(path.join(repoRoot, "node_modules"), path.join(root, "node_modules"))
  } else {
    cpSync(from, root, { recursive: true, verbatimSymlinks: true, filter: (src) => path.basename(src) !== ".git" })
  }
  const git = (args: string[]) => runCommand("git", args, { cwd: root, env: childEnv() })
  for (const args of [
    ["init", "--quiet", "--initial-branch=main"],
    ["-c", "user.name=t-trk-14", "-c", "user.email=t-trk-14@invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "--quiet", "--allow-empty", "-m", "scratch"],
  ]) {
    const result = git(args)
    if (result.code !== 0) throw new Error(`git ${args.join(" ")} failed in ${root}: ${result.stderr}`)
  }
  return root
}

/** Break one task with a status the loader's own STATUS_ORDER does not contain, and confirm the loader rejects it. */
function breakOneTask(root: string): void {
  const dir = path.join(root, ".tasks", "epics", "TRK", "tasks")
  const file = path.join(dir, present(readdirSync(dir).filter((name) => name.endsWith(".md")).sort()[0]))
  const invalid = `${STATUS_ORDER.join("-")}-not-a-status`
  const text = readFileSync(file, "utf8")
  const next = text.replace(/^status: .*$/m, `status: ${invalid}`)
  if (next === text) throw new Error(`no status line in ${file}`)
  writeFileSync(file, next)
  const errors = silently(() => validatePlan(loadPlan(root)).errors)
  if (!errors.some((error: string) => error.includes(`invalid status ${JSON.stringify(invalid)}`))) throw new Error(`the loader accepted ${invalid}`)
}

beforeAll(() => {
  parent = realpathSync(mkdtempSync(path.join(tmpdir(), "tsl-step10-spawn-")))
  good = scratchRepo("good")
  // Fresh trackers in the good copy, so it passes even the strict form, whatever state the checked-out tree is in.
  expect(silently(() => checkPlanMain(["--write"], good))).toBe(0)
  broken = scratchRepo("broken", good)
  breakOneTask(broken)
  stale = scratchRepo("stale", good)
  const tracker = path.join(stale, ".tasks", "TRACKER.md")
  writeFileSync(tracker, `${readFileSync(tracker, "utf8")}\nt-trk-14: a line the generator does not write\n`)
})

afterAll(() => {
  if (parent !== "") rmSync(parent, { recursive: true, force: true })
})

/** Runs the real step in a child node whose cwd is `cwd`, with `root` passed to run(); the default env is the child's. */
const stepIn = (cwd: string, root: string) =>
  runCommand(process.execPath, ["--input-type=module", "-e", `import { run } from ${JSON.stringify(STEP_URL)}; process.exitCode = run({ root: process.env.T_TRK_14_ROOT })`], {
    cwd,
    env: childEnv({ T_TRK_14_ROOT: root }),
  })

describe("defaultRunNode (the real adapter)", () => {
  it("returns the real exit status of check-plan: 0 on the good copy, 1 on the broken one", () => {
    expect(defaultRunNode(["scripts/check-plan.mjs", "--check-trackers"], good)).toBe(0)
    expect(defaultRunNode(["scripts/check-plan.mjs"], broken)).toBe(1)
  })

  it("returns the child's status unchanged, not a fallback", () => {
    expect(defaultRunNode(["-e", "process.exit(7)"], good)).toBe(7)
  })

  it("returns 1, not 0, for a child killed by a signal (status null)", () => {
    expect(defaultRunNode(["-e", "process.kill(process.pid, 'SIGKILL')"], good)).toBe(1)
  })

  it("passes its arguments through: a stale tracker is a warning without --check-trackers and an error with it", () => {
    expect(defaultRunNode(["scripts/check-plan.mjs"], stale)).toBe(0)
    expect(defaultRunNode(["scripts/check-plan.mjs", "--check-trackers"], stale)).toBe(1)
  })

  it("runs the child in root", () => {
    const probe = `process.exit(require("node:fs").realpathSync(process.cwd()) === ${JSON.stringify(good)} ? 0 : 3)`
    expect(defaultRunNode(["-e", probe], good)).toBe(0)
  })

  it("lets the child's stderr reach the caller", () => {
    const marker = "t-trk-14-stderr-marker"
    const driver = `import { defaultRunNode } from ${JSON.stringify(ADAPTER_URL)}; process.exitCode = defaultRunNode(["-e", ${JSON.stringify(`process.stderr.write(${JSON.stringify(marker)})`)}], process.cwd())`
    const result = runCommand(process.execPath, ["--input-type=module", "-e", driver], { cwd: good, env: childEnv() })
    expect(result.code).toBe(0)
    expect(result.stderr).toContain(marker)
  })

  it("throws a spawn error instead of turning it into a status", () => {
    expect(() => defaultRunNode(["-e", "0"], path.join(parent, "does-not-exist"))).toThrow()
  })
})

describe("defaultGit (the real adapter)", () => {
  it("runs git in root", () => {
    expect(realpathSync(defaultGit(["rev-parse", "--show-toplevel"], good).trim())).toBe(good)
    expect(defaultGit(["rev-parse", "--abbrev-ref", "HEAD"], broken).trim()).toBe("main")
  })
})

describe("the real step 10 wrapper", () => {
  const runLogged = (root: string, env: Record<string, string> = { TSL_CHECK_TRACKERS: "1" }) => {
    const logs: string[] = []
    const spy = vi.spyOn(console, "log").mockImplementation((line: string) => void logs.push(line))
    try {
      return { status: run({ root, env }), logs }
    } finally {
      spy.mockRestore()
    }
  }

  it("passes on the good copy and fails on the broken one, logging the plan-lint line from runPlanLint", () => {
    const pass = runLogged(good)
    expect(pass.status).toBe(0)
    expect(pass.logs).toEqual(["plan-lint: trackers must be fresh (branch main)"])
    const fail = runLogged(broken)
    expect(fail.status).not.toBe(0)
    expect(fail.logs).toEqual(["plan-lint: trackers must be fresh (branch main)"])
  })

  it("forwards the tracker flag and its env argument: on main a stale tracker fails strict (=1) and passes advisory (=0)", () => {
    const strict = runLogged(stale, { TSL_CHECK_TRACKERS: "1" })
    expect(strict.status).not.toBe(0)
    expect(strict.logs).toEqual(["plan-lint: trackers must be fresh (branch main)"])
    // The scratch branch is main, so only a forwarded env can turn the strict form off here.
    const advisory = runLogged(stale, { TSL_CHECK_TRACKERS: "0" })
    expect(advisory.status).toBe(0)
    expect(advisory.logs).toEqual(["plan-lint: trackers advisory (branch main)"])
  })

  it("uses the root it is given, not the process cwd or a fixed path", () => {
    const cwdGoodRootBroken = stepIn(good, broken)
    expect(cwdGoodRootBroken.code, cwdGoodRootBroken.stderr).not.toBe(0)
    const cwdBrokenRootGood = stepIn(broken, good)
    expect(cwdBrokenRootGood.code, cwdBrokenRootGood.stderr).toBe(0)
    expect(cwdBrokenRootGood.stdout).toContain("plan-lint: trackers must be fresh (branch main)")
  })
})
