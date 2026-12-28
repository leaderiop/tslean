import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { NIGHTLY_MIN_TOTAL } from "../packages/cli/src/pipeline/drt-corpus.ts"
import { ageOf, MAX_AGE_DAYS, MIN_CASES, nightOf, REPORT } from "../scripts/fetch-nightly-report.mjs"
import { runCommand } from "./support/run-command.mjs"

/* T-P6-501: the script against a repository of its own, with a stand-in for `gh` that answers from files. */

const SCRIPT = resolve(import.meta.dirname, "../scripts/fetch-nightly-report.mjs")
const scratch = mkdtempSync(join(tmpdir(), "tsl-fetch-nightly-"))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

let root: string
let answers: string
let count = 0
const git = (...args: string[]): string => {
  const { code, stdout, stderr } = runCommand("git", args, { cwd: root })
  if (code !== 0) throw new Error(stderr)
  return stdout.trim()
}
const put = (file: string, value: unknown): void => writeFileSync(join(answers, file), JSON.stringify(value))

const report = (over: object = {}) => ({
  format: "tsl-drt-report/2", profile: "nightly", seed: 20261228, verdict: "pass",
  totals: { cases: 1_000_157, divergences: 0, flaky: 0, harness: 0 }, ...over,
})
interface Night { readonly id?: number; readonly day?: string; readonly drt?: string; readonly run?: object; readonly report?: object }
/** What GitHub has. The nights are given oldest first, and it answers in that order, which is not the order of GitHub. */
const nights = (...all: Night[]): void => {
  put("runs", { workflow_runs: all.map(({ id = 7, day = "2026-12-28", run = {} }) => ({
    id, path: ".github/workflows/nightly.yml", head_branch: "main", head_sha: git("rev-parse", "HEAD"), conclusion: "failure",
    created_at: `${day}T09:45:24Z`, updated_at: `${day}T10:41:16Z`,
    repository: { full_name: "acme/widget" }, head_repository: { full_name: "acme/widget" }, ...run,
  })) })
  for (const { id = 7, drt = "success", report: over = {} } of all) {
    put(`jobs-${id}`, { jobs: [{ name: "ts-canary", conclusion: "failure" }, { name: "drt", conclusion: drt }] })
    put(`report-${id}`, report(over))
  }
}
const fetch = () => {
  const { code, stdout, stderr } = runCommand("node", [SCRIPT], { cwd: root, env: { ...process.env, PATH: `${join(scratch, "bin")}:${process.env["PATH"]}`, ANSWERS: answers } })
  return { code, out: stdout + stderr }
}

mkdirSync(join(scratch, "bin"))
writeFileSync(join(scratch, "bin/gh"), `#!/bin/sh
case "$1 $2" in
  "api repos/acme/widget/actions/workflows/nightly.yml/runs"*) cat "$ANSWERS/runs" ;;
  "api repos/acme/widget/actions/runs/"*) id=\${2#*/actions/runs/}; cat "$ANSWERS/jobs-\${id%%/*}" ;;
  "run download") [ "$4 $5 $6 $7" = "-R acme/widget -n drt-nightly" ] && cp "$ANSWERS/report-$3" "$9/nightly.json" ;;
  *) echo "gh: not expected: $*" >&2; exit 1 ;;
esac
`, { mode: 0o755 })

beforeEach(() => {
  root = join(scratch, `repository-${++count}`)
  answers = join(scratch, `answers-${count}`)
  mkdirSync(join(root, ".reports/tsl/drt"), { recursive: true })
  mkdirSync(answers)
  writeFileSync(join(root, REPORT), JSON.stringify(report({ seed: 20261127 })))
  writeFileSync(join(root, "other"), "1")
  git("init", "-q", "-b", "main")
  git("config", "user.name", "fixture")
  git("config", "user.email", "fixture@example.invalid")
  git("config", "commit.gpgsign", "false")
  git("remote", "add", "origin", "git@github.com:acme/widget.git")
  git("add", ".")
  git("commit", "-q", "-m", "first")
})

describe("the report of the nightly comes back (T-P6-501)", () => {
  it("takes the report of a run that is red for another job, and commits that file alone", () => {
    nights({})
    writeFileSync(join(root, "untracked"), "")
    expect(fetch()).toEqual({ code: 0, out: expect.stringContaining("committed the night 2026-12-28: 1000157 cases, 0 divergences") })
    expect(JSON.parse(readFileSync(join(root, REPORT), "utf8"))).toEqual(report())
    expect(git("show", "--name-only", "--format=%s").split("\n")).toEqual([expect.stringMatching(/^nightly: the night 2026-12-28: .* \(run 7\)$/), "", REPORT])
    expect(git("status", "--porcelain")).toBe("?? untracked")
  })

  it("commits nothing when it has that report", () => {
    nights({})
    fetch()
    const head = git("rev-parse", "HEAD")
    expect(fetch()).toEqual({ code: 0, out: expect.stringContaining("nothing new since the night 2026-12-28") })
    expect(git("rev-parse", "HEAD")).toBe(head)
  })

  it("takes the newest night whose job drt is green, and names the newer one that is not", () => {
    nights({ id: 5, day: "2026-12-26", report: { seed: 20261226 } }, { id: 6, day: "2026-12-27", report: { seed: 20261227 } }, { id: 7, drt: "failure" })
    const { code, out } = fetch()
    expect(out).toContain("WARNING: the job drt of the night 2026-12-28 is not green (failure): run 7")
    expect(out).toContain("committed the night 2026-12-27")
    expect(code).toBe(3)
  })

  it("says with its exit code whether the day has its answer: red nights are one, no answer of GitHub is none", () => {
    nights({ drt: "failure" })
    expect(fetch()).toEqual({ code: 3, out: expect.stringContaining("no night with a green job drt") })
    put("runs", { workflow_runs: [] })
    expect(fetch()).toEqual({ code: 1, out: expect.stringContaining("GitHub names no completed run") })
    rmSync(join(answers, "runs"))
    expect(fetch()).toEqual({ code: 1, out: expect.stringContaining("failed (exit 1)") })
    expect(git("log", "--format=%s")).toBe("first")
  })

  it.each<[string, Night, string]>([
    ["a run of a fork", { run: { head_repository: { full_name: "someone/widget" } } }, "it belongs to someone/widget, not to acme/widget"],
    ["a run of another repository", { run: { repository: { full_name: "acme/other" } } }, "not to acme/widget"],
    ["another workflow", { run: { path: ".github/workflows/check.yml" } }, "it is a run of .github/workflows/check.yml"],
    ["another branch", { run: { head_branch: "topic" } }, "it ran on topic, not on main"],
    ["a commit that is not on main", { run: { head_sha: "1".repeat(40) } }, "is not on main here"],
    ["too few cases", { report: { totals: { cases: 999_999, divergences: 0, harness: 0 } } }, "it has 999999 cases"],
    ["no number of cases", { report: { totals: { divergences: 0, harness: 0 } } }, "it has undefined cases"],
    ["a verdict that is not pass", { report: { verdict: "fail" } }, "its verdict is fail"],
    ["a divergence", { report: { totals: { cases: 1_000_157, divergences: 1, harness: 0 } } }, "it has 1 divergences"],
    ["the report of another profile", { report: { profile: "pr" } }, "not a nightly report"],
    ["the report of another night", { report: { seed: 20261226 } }, "its seed 20261226 is not the date of the run"],
  ])("refuses %s, and changes nothing", (_, night, why) => {
    nights(night)
    const head = git("rev-parse", "HEAD")
    const { code, out } = fetch()
    expect(out).toContain(why)
    expect(code).toBe(1)
    expect(git("rev-parse", "HEAD")).toBe(head)
    expect(git("status", "--porcelain")).toBe("")
  })

  it("does not take an older report in the place of one that it refuses", () => {
    nights({ id: 6, day: "2026-12-27", report: { seed: 20261227 } }, { id: 7, report: { verdict: "fail" } })
    expect(fetch().code).toBe(1)
    expect(git("log", "--format=%s")).toBe("first")
  })

  it("touches nothing when the primary checkout has changes, is on another branch, or has a newer report", () => {
    nights({})
    writeFileSync(join(root, "other"), "2")
    expect(fetch()).toEqual({ code: 1, out: expect.stringContaining("the primary checkout has changes: M other") })
    git("checkout", "-q", "--", "other")
    git("switch", "-q", "-c", "topic")
    expect(fetch()).toEqual({ code: 1, out: expect.stringContaining("is on topic, not on main") })
    git("switch", "-q", "main")
    writeFileSync(join(root, REPORT), JSON.stringify(report({ seed: 20261229 })))
    git("commit", "-q", "-a", "-m", "newer")
    expect(fetch()).toEqual({ code: 1, out: expect.stringContaining("the committed report is of 2026-12-29, newer than") })
    expect(git("log", "-1", "--format=%s")).toBe("newer")
  })

  it("puts the old report back when the commit fails", () => {
    nights({})
    writeFileSync(join(root, ".git/hooks/pre-commit"), "#!/bin/sh\nexit 1\n", { mode: 0o755 })
    expect(fetch().code).toBe(1)
    expect(git("status", "--porcelain")).toBe("")
  })

  it("asks for as many cases as the nightly profile runs", () => expect(MIN_CASES).toBe(NIGHTLY_MIN_TOTAL))
})

describe("the age of the committed report", () => {
  const at = (days: number): number => Date.parse("2026-12-28T10:00:00Z") + days * 86_400_000
  it("is red only past the limit, and when the seed is no date", () => {
    expect(ageOf(report(), at(0))).toEqual({ line: expect.stringContaining("night 2026-12-28, 0 days old"), failed: false })
    expect(ageOf(report(), at(MAX_AGE_DAYS)).failed).toBe(false)
    expect(ageOf(report(), at(MAX_AGE_DAYS + 1)).failed).toBe(true)
    expect(ageOf(report({ seed: 1592606800 }), at(0))).toEqual({ line: expect.stringContaining("its age is unknown"), failed: true })
  })
  it.each([[20261228, "2026-12-28"], [20260230, null], [1592606800, null], [1, null]])("the night of the seed %s is %s", (seed, night) => {
    expect(nightOf(report({ seed }))).toBe(night)
  })
})
