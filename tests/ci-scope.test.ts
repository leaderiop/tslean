/** What a push runs on GitHub (T-P6-601), on real histories of git, and the workflow that asks. */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import yaml from "js-yaml"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { lastCode, scopeOf, summaryOf } from "../scripts/ci-scope.mjs"
import { PLAN_READERS } from "../scripts/lib/gate-rules.mjs"
import { planChecks, runChecks } from "../scripts/plan-checks.mjs"
import { outputOf, runCommand } from "./support/run-command.mjs"

const REPO = path.resolve(import.meta.dirname, "..")
const TASK = ".plan/phases/P6/tasks/T-P6-1.md"
let root = ""
let turn = 0

const git = (...args: string[]) => outputOf("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd: root }).trim()
const put = (file: string, text = `text ${turn++}\n`) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  writeFileSync(path.join(root, file), text)
}
/** A commit that changes `files`; returns its name. */
const commit = (...files: string[]) => {
  for (const file of files) put(file)
  git("add", "-A")
  git("commit", "-q", "--allow-empty", "-m", `changes ${files.join(" ")}`)
  return git("rev-parse", "HEAD")
}
const push = (before: string, change: Record<string, unknown> = {}) => ({ ref: "refs/heads/main", before, after: git("rev-parse", "HEAD"), created: false, deleted: false, forced: false, ...change })
const kindOf = (before: string, change = {}) => scopeOf("push", push(before, change), root).kind

let start = ""
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "tsl-ci-scope-"))
  git("init", "-q", "-b", "main")
  start = commit("src/a.ts", TASK)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("a push runs the checks of the plan", () => {
  it.each([
    ["a task", [TASK]],
    ["the protocol", [".plan/PROTOCOL.md"]],
    ["the protocol and a task", [".plan/PROTOCOL.md", TASK]],
    ["the trackers and the list of objectives", [".plan/TRACKER.md", ".tasks/TRACKER.md", ".plan/OBJECTIVES.md"]],
    ["the reports", [".plan/reports/P6-count.md", ".plan/reports/P6-uses/README.md"]],
    ["a task of the other root, with a name git would quote", [".tasks/epics/TRK/tasks/T-TRK-1-é \"x\".md"]],
  ])("when it changes %s", (_, files) => {
    commit(...files)
    expect(kindOf(start)).toBe("plan")
  })

  it("when all its commits do, with a task that goes and one that moves", () => {
    commit(TASK)
    git("mv", TASK, ".plan/phases/P6/tasks/T-P6-2.md")
    commit()
    rmSync(path.join(root, ".plan/phases/P6/tasks/T-P6-2.md"))
    commit()
    expect(kindOf(start)).toBe("plan")
  })
})

describe("a push runs the whole check", () => {
  it.each([
    "src/a.ts", "README.md", ".plan/PROTOCOL.md.mjs", "docs/PROTOCOL.md", ".plan/mutation-scope.json", ".tasks/FINDINGS.md", ".tasks/decisions/D-01.md",
    ".plan/phases/P6/tool.mjs", ".plan/TRACKER.md.ts", ".plan/reports/P6-uses/uses.mjs", "x/.plan/TRACKER.md", ".plan/phasesx/a.md",
  ])("when it changes %s beside a task", (file) => {
    commit(TASK, file)
    expect(scopeOf("push", push(start), root)).toEqual({ kind: "whole", why: `a commit of the push changes ${JSON.stringify(file)}` })
  })

  it("when an earlier commit of it changes code, not the last one", () => {
    commit("src/a.ts")
    const middle = commit(TASK)
    commit(TASK)
    expect(kindOf(start)).toBe("whole")
    // The next push is another one: it says nothing about that code.
    expect(kindOf(middle)).toBe("plan")
  })

  it("when a later commit takes the change of the code back", () => {
    commit("src/a.ts")
    git("checkout", "-q", start, "--", "src/a.ts")
    commit(TASK)
    expect(git("diff", "--name-only", start, "HEAD")).toBe(TASK)
    expect(kindOf(start)).toBe("whole")
  })

  it("when code comes with a merge, or the merge itself changes it", () => {
    git("switch", "-q", "-c", "side")
    commit("src/b.ts")
    git("switch", "-q", "main")
    const before = commit(TASK)
    git("merge", "-q", "--no-ff", "-m", "merge", "side")
    expect(kindOf(before)).toBe("whole")

    const base = git("rev-parse", "HEAD")
    git("switch", "-q", "-c", "other")
    commit(".tasks/TRACKER.md")
    git("switch", "-q", "main")
    commit(TASK)
    git("merge", "-q", "--no-ff", "--no-commit", "other")
    commit("src/a.ts")
    expect(kindOf(base)).toBe("whole")
  })

  it("when a file of code moves among the tasks, or a task becomes a link or a program", () => {
    git("mv", "src/a.ts", ".plan/phases/P6/tasks/a.md")
    const moved = commit()
    expect(kindOf(start)).toBe("whole")
    chmodSync(path.join(root, TASK), 0o755)
    const program = commit()
    expect(kindOf(moved)).toBe("whole")
    rmSync(path.join(root, TASK))
    symlinkSync("/etc/hosts", path.join(root, TASK))
    commit()
    expect(kindOf(program)).toBe("whole")
  })

  it.each<[string, Record<string, unknown>, string]>([
    ["the first push of a branch", { before: "0".repeat(40) }, "from where to where"],
    ["no `before`", { before: undefined }, "from where to where"],
    ["a `before` that is no commit", { before: "main~1" }, "from where to where"],
    ["a `before` that is not here", { before: "1".repeat(40) }, "cannot be read"],
    ["another commit than the checkout", { after: "1".repeat(40) }, "not at the commit"],
    ["a branch that was made", { created: true }, "new, or gone"],
    ["a branch that went", { deleted: true }, "new, or gone"],
    ["a forced push", { forced: true }, "forced"],
    ["no word on force", { forced: undefined }, "forced"],
    ["no word on a new branch", { created: undefined }, "new, or gone"],
    ["another branch", { ref: "refs/heads/x" }, "refs/heads/x"],
    ["a tag called main", { ref: "refs/tags/main" }, "refs/tags/main"],
  ])("when the event has %s", (_, change, why) => {
    commit(TASK)
    expect(kindOf(start)).toBe("plan")
    const scope = scopeOf("push", push(start, change), root)
    expect(scope.kind).toBe("whole")
    expect(scope.why).toContain(why)
  })

  it("when it changes nothing, or `before` is no ancestor", () => {
    commit(TASK)
    expect(kindOf(git("rev-parse", "HEAD"))).toBe("whole")
    // What main has beside that commit are tasks alone, but the code of that commit is gone.
    git("switch", "-q", "-c", "beside", start)
    const beside = commit("src/a.ts")
    git("switch", "-q", "main")
    expect(kindOf(beside)).toBe("whole")
  })

  it.each(["workflow_dispatch", "pull_request", "schedule", "", undefined])("when it is no push: %s", (name) => {
    commit(TASK)
    expect(scopeOf(name, push(start), root).kind).toBe("whole")
    expect(scopeOf(name, undefined, root).kind).toBe("whole")
  })
})

describe("what the run says", () => {
  it("a plan run names the last commit with code, and that it was not checked", () => {
    const code = commit("src/a.ts")
    commit(TASK)
    commit(".plan/TRACKER.md")
    expect(lastCode(root)).toBe(`${code.slice(0, 9)} changes src/a.ts`)
    const text = summaryOf({ kind: "plan", why: "w" }, lastCode(root))
    expect(text).toMatch(/^## Plan checks only: the code was NOT checked\n/)
    expect(text).toContain("says nothing about the code")
    expect(text).toContain("changes src/a.ts")
    // GitHub makes one run for a push, not one for each commit.
    expect(text).toContain("The run of the push that brought it")
    expect(summaryOf({ kind: "whole", why: "w" }, "")).toMatch(/^## The whole check\n[^]*: w\./)
  })

  it("the last commit with code is found by the rule of the decision; one that is too old is not named", () => {
    const tool = commit(".plan/phases/P6/tool.mjs")
    commit(TASK)
    expect(lastCode(root)).toBe(`${tool.slice(0, 9)} changes .plan/phases/P6/tool.mjs`)
    chmodSync(path.join(root, TASK), 0o755)
    const program = commit()
    expect(lastCode(root)).toContain(program.slice(0, 9))
    chmodSync(path.join(root, TASK), 0o644)
    const text = commit()
    commit(TASK)
    expect(lastCode(root)).toContain(text.slice(0, 9))
    expect(lastCode(root, 2)).toContain(text.slice(0, 9))
    expect(lastCode(root, 1)).toBeNull()
    expect(summaryOf({ kind: "plan", why: "w" }, null)).toContain("older than")
  })

  it("the command writes the answer and the summary for GitHub, and `whole` without an event", () => {
    const files = Object.fromEntries(["GITHUB_OUTPUT", "GITHUB_STEP_SUMMARY"].map((name) => [name, path.join(root, name)]))
    const run = (event: Record<string, string>) => runCommand(process.execPath, [path.join(REPO, "scripts/ci-scope.mjs")], { cwd: REPO, env: { ...process.env, GITHUB_EVENT_NAME: "", GITHUB_EVENT_PATH: "", ...files, ...event } })
    expect(run({}).code).toBe(0)
    expect(readFileSync(files.GITHUB_OUTPUT!, "utf8")).toBe("kind=whole\n")
    expect(readFileSync(files.GITHUB_STEP_SUMMARY!, "utf8")).toMatch(/^## The whole check/)
    put("event.json", "no JSON")
    expect(run({ GITHUB_EVENT_NAME: "push", GITHUB_EVENT_PATH: path.join(root, "event.json") }).code).not.toBe(0)
    expect(readFileSync(files.GITHUB_OUTPUT!, "utf8")).toBe("kind=whole\n")
  })
})

describe("the checks of the plan", () => {
  it("all run, also after a red one, which makes the whole red", () => {
    const say = (code: number) => [process.execPath, "-e", `require("fs").appendFileSync("ran", "${code}"); process.exit(${code})`]
    expect(runChecks([say(0), say(3), say(0)], root)).toBe(1)
    expect(readFileSync(path.join(root, "ran"), "utf8")).toBe("030")
    expect(runChecks([say(0), ["no-such-program"]], root)).toBe(1)
    expect(runChecks([say(0), say(0)], root)).toBe(0)
  })

  it("are the lint and every test that reads the task files; on a branch the trackers may be old", () => {
    const readers = ["npx", "vitest", "run", ...PLAN_READERS]
    expect(planChecks()).toEqual([["node", "scripts/check-plan.mjs", "--check-trackers"], readers])
    expect(planChecks(["T-1", "--above", "abc"])[0]).toEqual(["node", "scripts/check-plan.mjs", "--touches-diff", "T-1", "--above", "abc"])
    expect(planChecks(["T-1", "T-2"])).toEqual([["node", "scripts/check-plan.mjs", "--touches-diff", "T-1", "T-2"], readers])
    for (const file of PLAN_READERS) expect(existsSync(path.join(REPO, file)), file).toBe(true)
  })

  it("take no other word", () => {
    expect(runCommand(process.execPath, [path.join(REPO, "scripts/plan-checks.mjs"), "--brnch"], { cwd: REPO }).code).toBe(2)
  })
})

describe("check.yml", () => {
  type Job = { needs?: string; if?: string; steps: { id?: string; run?: string; with?: Record<string, unknown> }[]; outputs?: Record<string, string> }
  const { on, jobs, ...rest } = yaml.load(readFileSync(path.join(REPO, ".github/workflows/check.yml"), "utf8")) as { on: Record<string, unknown>; jobs: Record<"scope" | "plan-only" | "check", Job> }

  it("runs the whole check unless the answer is `plan`, also when the decision failed", () => {
    expect(Object.keys(jobs)).toEqual(["scope", "plan-only", "check"])
    expect(jobs.scope.outputs).toEqual({ kind: "${{ steps.scope.outputs.kind }}" })
    expect(jobs.scope.steps.find(({ id }) => id === "scope")!.run).toBe("node scripts/ci-scope.mjs")
    expect(jobs.check).toMatchObject({ needs: "scope", if: "${{ !cancelled() && needs.scope.outputs.kind != 'plan' }}" })
    expect(jobs.check.steps.at(-1)!.run).toBe("pnpm check")
    expect(jobs["plan-only"]).toMatchObject({ needs: "scope", if: "needs.scope.outputs.kind == 'plan'" })
    expect(jobs["plan-only"].steps.at(-1)!.run).toBe("node scripts/plan-checks.mjs")
    for (const job of Object.values(jobs)) expect(job.steps[0]!.with).toMatchObject({ "fetch-depth": 0 })
  })

  it("each job of a workflow that sets up Node has pnpm before it, or says that no packages are kept (T-P6-611)", () => {
    // `setup-node` looks for pnpm by itself when package.json names it, and is red without it.
    const workflows = path.join(REPO, ".github/workflows")
    const wrong = readdirSync(workflows).flatMap((file) => {
      const all = (yaml.load(readFileSync(path.join(workflows, file), "utf8")) as { jobs: Record<string, { steps?: { uses?: string; with?: Record<string, unknown> }[] }> }).jobs
      return Object.entries(all).filter(([, { steps = [] }]) => {
        const at = (name: string) => steps.findIndex(({ uses }) => uses?.startsWith(`${name}@`))
        const [node, pnpm] = [at("actions/setup-node"), at("pnpm/action-setup")]
        return node !== -1 && (pnpm === -1 || pnpm > node) && steps[node]!.with?.["package-manager-cache"] !== false
      }).map(([name]) => `${file}: ${name}`)
    })
    expect(wrong).toEqual([])
  })

  it("asks at every push to main, and stops no run that is in progress", () => {
    expect(on.push).toEqual({ branches: ["main"] })
    expect(rest).not.toHaveProperty("concurrency")
    expect(JSON.stringify(jobs)).not.toContain("concurrency")
  })
})
