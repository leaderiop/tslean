import { type ChildProcess, spawn } from "node:child_process"
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { STRESS_TESTS } from "../scripts/lib/stress-lane.mjs"
import { greenCounts, isPackageSuite, MAX_AGE_MS, readRecord, recordDirectory, suiteKey, writeRecord } from "../scripts/lib/suite-record.mjs"
import { useCompileCache } from "./support/compile-cache.ts"
import { outputOf, runCommand } from "./support/run-command.mjs"

useCompileCache()

/**
 * The records of green package suites (T-P6-116): `scripts/heavy.mjs --kind suite` in a small repository of its own, with
 * stand-ins for `npx`, `node`, `lean` and `z3`. The stand-in suite is red exactly when a source or a fixture holds "BUG".
 */

const HEAVY = path.resolve("scripts/heavy.mjs")
const SUITE = ["npx", "vitest", "run", "packages/demo"]
const LAKE = "lake"
const LEAN = "lean"
const SUMMARY = " Test Files  2 passed (2)\n      Tests  7 passed | 1 skipped (8)\n   Start at  03:10:16\n"

let dir: string
let root: string
let bin: string
const children: ChildProcess[] = []

const put = (file: string, text: string, mode = 0o644) => {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text)
  chmodSync(file, mode)
}
const git = (...args: string[]) => {
  outputOf("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: root })
}
const commit = () => {
  git("add", "-A")
  git("commit", "-qm", "x")
}
const inRoot = (file: string) => path.join(root, file)
const tool = (name: string, says: string) => put(path.join(bin, name), `#!/bin/sh\necho '${says}'\n`, 0o755)
/** The `lean` beside lake says its version. */
const compiler = (says: string) => {
  tool(LAKE, "lake")
  tool(LEAN, says)
}

beforeEach(() => {
  dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-suite-record-")))
  root = path.join(dir, "tree")
  bin = path.join(dir, "elan", "bin")
  put(inRoot("packages/demo/src/a.ts"), "export const a = 1\n")
  put(inRoot("packages/demo/test/fixtures/in.json"), "{}\n")
  put(inRoot("pnpm-lock.yaml"), "lock 1\n")
  put(inRoot(".plan/TRACKER.md"), "plan\n")
  put(inRoot(".tasks/TRACKER.md"), "tasks\n")
  put(inRoot(".gitignore"), "node_modules/\n.tmp/\n.lake/build/\n*.secret\n")
  put(inRoot("node_modules/.pnpm/lock.yaml"), "lock 1\n")
  put(inRoot("node_modules/.pnpm/dep@1/node_modules/dep/index.js"), "module.exports = 1\n")
  put(inRoot("node_modules/.bin/vitest"), `#!/bin/sh\nexport NODE_PATH="${root}/node_modules"\n`, 0o755)
  symlinkSync(".pnpm/dep@1/node_modules/dep", inRoot("node_modules/dep"))
  put(inRoot("packages/demo/node_modules/other/index.js"), "module.exports = 2\n")
  git("init", "-q")
  commit()
  tool("node", '{"node":"26"}')
  compiler("Lean (version 4.34.0)")
  tool("z3", "Z3 version 4.16.0")
  put(path.join(bin, "npx"), `#!/bin/sh
echo "$*" >> "${dir}/runs"
[ -z "$DURING" ] || eval "$DURING"
if grep -rq BUG packages/demo/src packages/demo/test; then printf ' Test Files  1 failed | 1 passed (2)\\n      Tests  1 failed | 7 passed (8)\\n'; exit 1; fi
cat "${dir}/summary"
exit \${EXIT:-0}
`, 0o755)
  put(path.join(dir, "summary"), SUMMARY)
})
afterEach(async () => {
  for (const child of children.splice(0)) {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGTERM")
      await new Promise((resolve) => child.on("exit", resolve))
    }
  }
  rmSync(dir, { recursive: true, force: true })
})

const environment = (extra: Record<string, string | undefined> = {}): Record<string, string | undefined> => ({
  HOME: dir,
  PATH: `${bin}:${process.env.PATH}`,
  NODE_COMPILE_CACHE: process.env.NODE_COMPILE_CACHE,
  ELAN_HOME: path.join(dir, "elan"),
  XDG_CACHE_HOME: path.join(dir, "cache"),
  TMPDIR: inRoot(".tmp"),
  TSL_SLOT_DIR: path.join(dir, "slots"),
  TSL_HEAVY_MAX_LOAD: "1000000",
  TSL_HEAVY_SETTLE_MS: "0",
  TSL_HEAVY_POLL_MS: "50",
  TSL_HEAVY_NO_SCOPE: "1",
  ...extra,
})
const heavy = (args: string[], extra: Record<string, string | undefined> = {}, cwd = root) => {
  const result = runCommand(process.execPath, [HEAVY, ...args], { cwd, env: environment(extra), limitMs: 25_000 })
  return { status: result.code, stdout: result.stdout, stderr: result.stderr }
}
const suite = (extra?: Record<string, string | undefined>, ...flags: string[]) => heavy(["--kind", "suite", ...flags, "--", ...SUITE], extra)
const runs = () => (existsSync(path.join(dir, "runs")) ? readFileSync(path.join(dir, "runs"), "utf8").trim().split("\n").length : 0)
const records = () => path.join(dir, "cache", "tslean", "suite-record")
const key = (extra?: Record<string, string | undefined>, cwd = root) => suiteKey(SUITE, cwd, environment(extra))

/** The suite is green and recorded before the change; `change` has to make it run again. */
const runsAgainAfter = (change: () => void, extra?: Record<string, string | undefined>) => {
  expect(suite().status).toBe(0)
  expect(suite().stdout).toContain("REUSED")
  expect(runs()).toBe(1)
  change()
  const again = suite(extra)
  expect(runs()).toBe(2)
  expect(again.stdout).not.toContain("REUSED")
  return again
}

describe("heavy.mjs --kind suite: reuse", () => {
  it("a green suite is recorded, and the same command on the same tree prints the record and exits 0 without a run or a slot", () => {
    const first = suite()
    expect([first.status, first.stdout]).toEqual([0, SUMMARY])
    expect(first.stderr).toContain("heavy: RECORDED npx vitest run packages/demo → exit 0, 7 passed | 1 skipped (8), files 2 passed (2); record ")
    rmSync(path.join(dir, "slots"), { recursive: true })
    const second = suite()
    expect(second.status).toBe(0)
    expect(second.stdout).toMatch(/^heavy: REUSED npx vitest run packages\/demo → exit 0, 7 passed \| 1 skipped \(8\), files 2 passed \(2\); record [0-9a-f]{16}, tree [0-9a-f]{16}, \d+ s, ended \S+Z in \S+\. Nothing was run; --fresh runs it\.\n$/)
    expect(second.stdout).toContain(`in ${root}.`)
    expect(runs()).toBe(1)
    expect(existsSync(path.join(dir, "slots"))).toBe(false)
  })
  it("a commit of .plan/ and .tasks/ alone, or an edit there, does not make it run again", () => {
    suite()
    appendFileSync(inRoot(".plan/TRACKER.md"), "more\n")
    put(inRoot(".tasks/new/new.md"), "new\n")
    expect(suite().stdout).toContain("REUSED")
    commit()
    expect(suite().stdout).toContain("REUSED")
    expect(runs()).toBe(1)
  })
  it("TSL_CHECK_FRESH=1 runs the suite each time; another value is refused", () => {
    for (const _ of [1, 2]) expect(suite({ TSL_CHECK_FRESH: "1" }).stdout).not.toContain("REUSED")
    expect(runs()).toBe(2)
    expect(suite({ TSL_CHECK_FRESH: "yes" })).toMatchObject({ status: 2, stderr: expect.stringContaining('TSL_CHECK_FRESH must be "1" or unset') })
    expect(runs()).toBe(2)
  })
  it("says why nothing was reused, before it waits", () => {
    const first = suite().stderr
    expect(first).toMatch(/^heavy: nothing to reuse: no green record for key [0-9a-f]{16} \(command, code, packages, tools, machine and environment\)\n/)
    expect(first.match(/nothing to reuse/g)).toHaveLength(1)
    expect(suite({ TERM: "other" }).stderr).toContain("nothing to reuse: no green record for key ")
    expect(suite({}, "--fresh").stderr).not.toContain("nothing to reuse")
    put(inRoot("packages/demo/src/new.ts"), "export {}\n")
    expect(suite().stderr).toMatch(/^heavy: nothing to reuse: the worktree is not clean: packages\/demo\/src\/new\.ts\n/)
  })
  it("each part of a suite has a record of its own, and neither part nor whole answers for another (T-P6-376)", () => {
    const front = ["npx", "vitest", "run", "packages/front"]
    const run = (...flags: string[]) => heavy(["--kind", "suite", ...flags, "--", ...front])
    const parts = { first: "--project=!stress", stress: "--project=stress" }
    for (const [part, argument] of Object.entries(parts)) {
      expect(run("--part", part).stdout, part).toBe(SUMMARY)
      expect(readFileSync(path.join(dir, "runs"), "utf8").trim().split("\n").at(-1), "with what names its live files (T-P6-444)").toBe(`vitest run packages/front ${argument} --reporter=default --reporter=${path.resolve("scripts/lib/live-reporter.mjs")}`)
      const again = run("--part", part).stdout
      expect(again).toContain(`heavy: REUSED npx vitest run packages/front ${argument} → exit 0`)
    }
    expect(run().stdout).toBe(SUMMARY)
    expect(run().stdout).toContain("REUSED npx vitest run packages/front → exit 0")
    expect(runs()).toBe(3)
  })
  it("a red part leaves the green record of the other", () => {
    const run = (part: string, extra: Record<string, string> = {}) => heavy(["--kind", "suite", "--part", part, "--", "npx", "vitest", "run", "packages/front"], extra)
    // The key leaves CLAUDE_* out, so the red run has the key of a green one.
    put(path.join(bin, "npx"), readFileSync(path.join(bin, "npx"), "utf8").replace("exit ${EXIT:-0}", "exit ${CLAUDE_EXIT:-0}"), 0o755)
    expect([run("first").status, run("stress", { CLAUDE_EXIT: "3" }).status]).toEqual([0, 3])
    expect(run("first").stdout).toContain("REUSED")
    expect(run("stress").stdout).toBe(SUMMARY)
  })
  it("--part is refused where it could leave tests out unseen", () => {
    const front = ["npx", "vitest", "run", "packages/front"]
    const refused = [
      ["--kind", "full", "--part", "first", "--", ...front],
      ["--kind", "suite", "--part", "second", "--", ...front],
      ["--kind", "suite", "--part", "--", ...front],
      ["--kind", "suite", "--part", "first", "--", ...front, "-t", "x"],
      ["--kind", "suite", "--part", "first", "--", ...front, "--project=stress"],
      ["--kind", "suite", "--part", "first", "--", "pnpm", "check"],
      ["--kind", "suite", "--part", "stress", "--", "npx", "vitest", "run", "packages/smt"],
      ["--kind", "suite", "--part", "first", "--", ...front, "packages/smt/"],
      // Packages with stress tests of their own: the rule of --parts knows nothing about their sources.
      ...["first", "stress"].flatMap((part) =>
        [["packages/translate"], ["packages/cli"], ["packages/front", "packages/translate"], ["packages/translate", "packages/front"], ["packages/front-end"]].map((names) => ["--kind", "suite", "--part", part, "--", "npx", "vitest", "run", ...names]),
      ),
    ]
    for (const args of refused) expect(heavy(args).status, args.join(" ")).toBe(2)
    expect(heavy(refused.at(-1)!).stderr).toMatch(/^heavy: --part first\|stress is for `--kind suite -- npx vitest run packages\/front` alone; every other suite runs whole/)
    expect(runs()).toBe(0)
    expect(heavy(["--kind", "suite", "--part", "first", "--", "npx", "vitest", "run", "packages/front/"]).status).toBe(0)
  })
  it("--fresh runs it anyway", () => {
    suite()
    const fresh = suite({}, "--fresh")
    expect([fresh.status, fresh.stdout, runs()]).toEqual([0, SUMMARY, 2])
  })
  it("a run that waited looks again when it is admitted", async () => {
    // Two waiters of the same suite behind one full check: the second one finds the record of the first.
    const wait = path.join(dir, "go")
    children.push(spawn(process.execPath, [HEAVY, "--kind", "full", "--train", "--", "sh", "-c", `echo > "${dir}/up"; while [ ! -e "${wait}" ]; do sleep 0.02; done`], { cwd: root, env: environment() as NodeJS.ProcessEnv, stdio: "ignore" }))
    await vi.waitFor(() => expect(existsSync(path.join(dir, "up"))).toBe(true), { timeout: 20_000 })
    const others = ["slot-suite-2", "slot-suite-3"] // two more live runs beside the full check, so one place is left
    for (const name of others) mkdirSync(path.join(dir, "slots", name))
    const slow = { DURING: `while [ ! -e "${wait}-suite" ]; do sleep 0.02; done` }
    const outputs = [0, 1].map(() => {
      const child = spawn(process.execPath, [HEAVY, "--kind", "suite", "--", ...SUITE], { cwd: root, env: environment(slow) as NodeJS.ProcessEnv, stdio: ["ignore", "pipe", "ignore"] })
      children.push(child)
      let text = ""
      child.stdout!.on("data", (chunk) => (text += chunk))
      return new Promise<string>((resolve) => child.on("close", () => resolve(text)))
    })
    const slots = () => readdirSync(path.join(dir, "slots")).filter((name) => !others.includes(name))
    await vi.waitFor(() => expect([slots().filter((name) => name.startsWith("wait-")).length, runs()]).toEqual([1, 1]), { timeout: 20_000 })
    writeFileSync(`${wait}-suite`, "")
    const texts = await Promise.all(outputs)
    writeFileSync(wait, "")
    expect(texts.filter((text) => text === SUMMARY)).toHaveLength(1)
    expect(texts.filter((text) => text.startsWith("heavy: REUSED"))).toHaveLength(1)
    expect(runs()).toBe(1)
    expect(slots().filter((name) => /^slot-(low-)?suite/.test(name) || name.startsWith("wait-"))).toEqual([])
  }, 60_000)
})

describe("heavy.mjs --parts: may the change merge on the first part (T-P6-376)", () => {
  // The helpers of the stress tests are read from the worktree, so the small repository has the files.
  const parts = (...args: string[]) => heavy(["--parts", ...args])
  beforeEach(() => {
    for (const file of STRESS_TESTS) put(inRoot(file), 'import "vitest"\n')
    put(inRoot("packages/front/src/lower/stmt.ts"), "export const a = 1\n")
    commit()
    git("branch", "-f", "base")
  })
  it("the first part, for a change that touches nothing the stress tests aim at", () => {
    put(inRoot("packages/front/src/lower/stmt.ts"), "export const a = 2\n")
    commit()
    const result = parts("base")
    expect([result.status, result.stdout]).toEqual([0, expect.stringMatching(/^heavy: FRONT SUITE, FIRST PART: 1 changed files since /)])
  })
  it("the answer names the front suite, so a change of another package is not taken for judged", () => {
    put(inRoot("packages/translate/src/new.ts"), 'throw new Error("ts-lean internal error: probe")\n')
    const result = parts("base")
    expect([result.status, result.stdout]).toEqual([0, expect.stringMatching(/Of the suite of packages\/front the merge waits for `--part first` only; .* This says nothing about another package: its suite runs whole\.\n$/)])
  })
  it.each<[string, () => void]>([
    ["committed", () => (put(inRoot("packages/front/src/lower/stmt.ts"), "certain(() => a)\n"), commit())],
    ["not committed", () => put(inRoot("packages/front/src/lower/stmt.ts"), "certain(() => a)\n")],
    ["in a new file git does not know", () => put(inRoot("packages/front/src/lower/new.ts"), "certain(() => a)\n")],
    ["in a deleted file", () => (put(inRoot("packages/front/src/lower/old.ts"), "certain(() => a)\n"), commit(), git("branch", "-f", "base"), rmSync(inRoot("packages/front/src/lower/old.ts")))],
    ["in a file that moved", () => (put(inRoot("packages/front/src/lower/old.ts"), "certain(() => a)\n"), commit(), git("branch", "-f", "base"), git("mv", "packages/front/src/lower/old.ts", "packages/front/src/lower/to.ts"), commit())],
  ])("both, for a changed read that is %s", (_, change) => {
    change()
    const result = parts("base")
    expect(result.status).toBe(3)
    expect(result.stdout).toMatch(/^heavy: FRONT SUITE, WHOLE: .* run the suite of packages\/front whole, without --part\.\n {2}packages\/front\/src\/lower\/\w+\.ts: a line that reads the checker/)
  })
  it("reads the diff whatever the settings of git, the name of the file and the directory it is started in", () => {
    put(inRoot("packages/front/src/lower/größe.ts"), "certain(() => a)\n")
    commit()
    const reason = /^ {2}packages\/front\/src\/lower\/größe\.ts: a line that reads the checker/m
    expect(parts("base").stdout).toMatch(reason)
    git("config", "diff.noprefix", "true")
    git("config", "color.diff", "always")
    expect(parts("base").stdout).toMatch(reason)
    expect(heavy(["--parts", "base"], {}, inRoot("packages/front/src")).stdout).toMatch(reason)
  })
  it("counts from where the branch left the base, and fails for a base that does not exist", () => {
    git("checkout", "-q", "-b", "work")
    put(inRoot("packages/front/src/lower/stmt.ts"), "export const a = 3\n")
    commit()
    git("checkout", "-q", "base")
    put(inRoot("packages/front/src/tsapi.ts"), "\n")
    commit()
    git("checkout", "-q", "work")
    expect(parts("base").status).toBe(0)
    expect(parts("nowhere").status).toBe(2)
  })
  it("the base is main when none is named, and a second one is refused, not left out", () => {
    git("checkout", "-q", "-B", "work", "base") // first: main may be checked out, and git does not move that branch
    git("branch", "-f", "main", "base")
    put(inRoot("packages/front/src/lower/stmt.ts"), "certain(() => a)\n")
    commit()
    expect(parts().status).toBe(3)
    expect(parts("base", "main").status).toBe(2)
  })
})

describe("heavy.mjs --kind suite: a change makes it run, and a fault is found", () => {
  it("a changed source, committed or not", () => {
    const dirty = runsAgainAfter(() => put(inRoot("packages/demo/src/a.ts"), "BUG\n"))
    expect(dirty.status).toBe(1)
    expect(dirty.stderr).toContain("no record of this run: the worktree is not clean: packages/demo/src/a.ts")
    commit()
    expect(suite().status).toBe(1)
    expect(runs()).toBe(3)
  })
  it("a changed fixture", () => {
    expect(runsAgainAfter(() => (put(inRoot("packages/demo/test/fixtures/in.json"), "BUG\n"), commit())).status).toBe(1)
  })
  it("a changed lockfile", () => {
    runsAgainAfter(() => (put(inRoot("pnpm-lock.yaml"), "lock 2\n"), commit()))
  })
  it("a dirty worktree always runs, and its green run is not recorded", () => {
    put(inRoot("packages/demo/src/new.ts"), "export {}\n")
    expect(suite().stderr).toContain("no record of this run: the worktree is not clean: packages/demo/src/new.ts")
    suite()
    expect(runs()).toBe(2)
    expect(existsSync(records())).toBe(false)
  })
})

describe("heavy.mjs --kind suite: what is not recorded", () => {
  // With the user's systemd: tests/memory-scope.test.ts. This file asks nothing of it, so that it can have a record.
  it("a run that dies of its memory after a green summary (T-P6-444)", () => {
    const eats = "const all = []; const more = () => { all.push(Buffer.alloc(5e7, 1)); if (all.length < 60) setTimeout(more, 10) }; more()"
    put(path.join(bin, "npx"), `#!/bin/sh\necho "$*" >> "${dir}/runs"\ncat "${dir}/summary"\n[ -e "${dir}/calm" ] || "${process.execPath}" -e '${eats}'\nexit 0\n`, 0o755)
    const limited = () => suite({ TSL_HEAVY_MEMORY_LIMIT: "0.4" })
    for (const count of [1, 2]) {
      const dead = limited()
      expect([dead.status, dead.stdout]).toEqual([137, SUMMARY])
      expect(dead.stderr).toContain("heavy: RED, ended for its memory")
      expect(dead.stderr).toContain("no scope of systemd here")
      expect(dead.stderr).not.toContain("RECORDED")
      expect(runs()).toBe(count)
    }
    writeFileSync(path.join(dir, "calm"), "")
    expect(limited().stderr).toContain("RECORDED")
    expect(limited().stdout).toContain("REUSED")
  })
  it("a red run is never reused", () => {
    put(inRoot("packages/demo/src/a.ts"), "BUG\n")
    commit()
    expect([suite().status, suite().status, runs()]).toEqual([1, 1, 2])
    expect(JSON.parse(readFileSync(path.join(records(), readdirSync(records())[0]!), "utf8"))).toMatchObject({ exitCode: 1, tests: null })
  })
  it("a red run takes the green record of the same tree away, and the next green one brings it back", () => {
    suite()
    // The key leaves CLAUDE_* out, so this run has the key of the green one.
    const flaky = { DURING: undefined, CLAUDE_EXIT: "3" }
    put(path.join(bin, "npx"), `${readFileSync(path.join(bin, "npx"), "utf8").replace("exit ${EXIT:-0}", "exit ${CLAUDE_EXIT:-0}")}`, 0o755)
    expect(suite(flaky, "--fresh").status).toBe(3)
    expect(suite().stdout).toBe(SUMMARY)
    expect(suite().stdout).toContain("REUSED")
  })
  it("a red run takes the green record away also when the worktree changed during it and was then restored", () => {
    suite()
    const npx = readFileSync(path.join(bin, "npx"), "utf8")
    put(path.join(bin, "npx"), `${npx.replace("cat ", "echo '// x' >> packages/demo/src/a.ts; exit 3; cat ")}`, 0o755)
    expect(suite({}, "--fresh").status).toBe(3)
    expect(key()).toEqual({ unknown: "the worktree is not clean: packages/demo/src/a.ts" })
    git("checkout", "-q", "--", ".")
    put(path.join(bin, "npx"), npx, 0o755)
    expect(suite().stdout).toBe(SUMMARY)
    expect(runs()).toBe(3)
  })
  it("exit 0 without the summary of a green run", () => {
    for (const text of ["no tests\n", " Test Files  no tests\n      Tests  no tests\n", " Test Files  1 passed (1)\n"]) {
      put(path.join(dir, "summary"), text)
      expect(suite().stderr, text).toContain("no record of this run: its output has no summary of a green run")
    }
  })
  it("a worktree that changed during the run, also when the change was taken back", () => {
    const changes = [
      "echo '// x' >> packages/demo/src/a.ts",
      "cp packages/demo/src/a.ts ../kept; echo BUG2 > packages/demo/src/a.ts; cat ../kept > packages/demo/src/a.ts",
      "echo x > node_modules/dep/index.js",
    ]
    for (const [index, DURING] of changes.entries()) {
      const run = suite({ DURING })
      expect([run.status, runs()], DURING).toEqual([0, index + 1])
      expect(run.stderr, DURING).toContain("no record of this run: the worktree changed during the run")
      git("checkout", "-q", "--", ".")
    }
    expect(existsSync(records())).toBe(false)
  })
  it.each(["SIGTERM", "SIGKILL"] as const)("nor is an older one used after %s ended a forced run in the middle, in a worktree without the script for the files (T-P6-589)", async (signal) => {
    // The key leaves CLAUDE_* out, so the forced run has the key of the green one.
    put(path.join(bin, "npx"), readFileSync(path.join(bin, "npx"), "utf8").replace("cat ", 'if [ -n "$CLAUDE_HANGS" ]; then echo > ../up; exec sleep 60; fi\ncat '), 0o755)
    suite()
    expect(suite().stdout).toContain("REUSED")
    const child = spawn(process.execPath, [HEAVY, "--kind", "suite", "--fresh", "--", ...SUITE], { cwd: root, env: environment({ CLAUDE_HANGS: "1" }), stdio: "ignore" })
    children.push(child)
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await expect.poll(() => existsSync(path.join(dir, "up")), { timeout: 20_000 }).toBe(true)
    child.kill(signal)
    await ended
    expect(suite().stdout).toBe(SUMMARY)
    expect(suite().stdout).toContain("REUSED")
  })
  it("a suite ended by a signal", () => {
    expect(() => suite({ DURING: "kill -KILL $$" }), "it ends as its suite did").toThrow(/^was ended by SIGKILL$/m)
    expect([runs(), existsSync(records())]).toEqual([1, false])
  })
  it("a suite that was told to stop, even when it then ends green", async () => {
    const child = spawn(process.execPath, [HEAVY, "--kind", "suite", "--", ...SUITE], { cwd: root, env: environment({ DURING: "trap 'go=1' TERM; echo > ../up; while [ -z \"$go\" ]; do sleep 0.02; done" }) as NodeJS.ProcessEnv, stdio: "ignore" })
    children.push(child)
    await vi.waitFor(() => expect(existsSync(path.join(dir, "up"))).toBe(true), { timeout: 20_000 })
    const end = new Promise((resolve) => child.on("exit", resolve))
    child.kill("SIGTERM")
    expect(await end).toBe(0)
    expect(existsSync(records())).toBe(false)
  })
  it("other commands and the full check always run; --fresh is for suites only", () => {
    for (let index = 0; index < 2; index++) {
      expect(heavy(["--kind", "full", "--", ...SUITE]).stdout).toBe(SUMMARY)
      const selected = heavy(["--kind", "suite", "--", ...SUITE, "-t", "x"])
      expect(selected.stdout).toBe(SUMMARY)
      expect(selected.stderr).not.toContain("record")
    }
    expect(runs()).toBe(4)
    expect(existsSync(records())).toBe(false)
    expect(heavy(["--kind", "full", "--fresh", "--", "true"]).status).toBe(2)
  })
  it("a suite that leaves a process holding its output does not block the end", () => {
    const run = suite({ DURING: "sleep 600 2>/dev/null & echo $! > ../left" })
    process.kill(Number(readFileSync(path.join(dir, "left"), "utf8")), "SIGKILL")
    expect(run.status).toBe(0)
    expect(run.stderr).toContain("RECORDED")
  })
  it("a directory that cannot be written costs the record, not the run", () => {
    put(path.join(dir, "file"), "")
    const run = suite({ XDG_CACHE_HOME: path.join(dir, "file") })
    expect([run.status, run.stdout]).toEqual([0, SUMMARY])
    expect(run.stderr).toContain("no record of this run: ENOTDIR")
  })
})

describe("the key", () => {
  it.each<[string, () => void]>([
    ["an installed file", () => put(inRoot("node_modules/.pnpm/dep@1/node_modules/dep/index.js"), "module.exports = 3\n")],
    ["an installed file of a package", () => put(inRoot("packages/demo/node_modules/other/index.js"), "module.exports = 3\n")],
    ["an installed start script", () => appendFileSync(inRoot("node_modules/.bin/vitest"), "exit 0\n")],
    ["an installed link", () => (rmSync(inRoot("node_modules/dep")), symlinkSync(".pnpm/dep@2", inRoot("node_modules/dep")))],
    ["the installed lockfile", () => put(inRoot("node_modules/.pnpm/lock.yaml"), "lock 2\n")],
    ["a program in .plan/", () => (put(inRoot(".plan/tool.mjs"), ""), commit())],
    ["the mode of a file", () => (chmodSync(inRoot("packages/demo/src/a.ts"), 0o755), commit())],
    ["the version of node", () => tool("node", '{"node":"27"}')],
    ["the version of lean", () => compiler("Lean (version 4.35.0)")],
    ["the version of z3", () => tool("z3", "Z3 version 5")],
  ])("changes with %s", (_, change) => {
    const before = key().key
    expect(before).toMatch(/^[0-9a-f]{64}$/)
    change()
    expect(key().key).toMatch(/^[0-9a-f]{64}$/)
    expect(key().key).not.toBe(before)
  })
  it.each<[string, Record<string, string | undefined>]>([
    ["TZ", { TZ: "Asia/Tokyo" }],
    ["a variable that a source of ours reads", { QADI_PIN: "1" }],
    ["NODE_OPTIONS", { NODE_OPTIONS: "--no-warnings" }],
    ["a temporary directory outside the worktree", { TMPDIR: "/tmp" }],
    ["a new directory in PATH", { PATH: `/opt/x:${process.env.PATH}` }],
  ])("changes with %s", (_, extra) => {
    expect(key(extra).key).toMatch(/^[0-9a-f]{64}$/)
    expect(key(extra).key).not.toBe(key().key)
  })
  it("does not change with a variable that no test gets (T-P6-737)", () => {
    expect(key({ SOME_KNOB: "1" }).key).toBe(key().key)
  })
  it("changes with the order of PATH", () => {
    const [first, second] = [`${bin}:/usr/bin:/bin`, `${bin}:/bin:/usr/bin`].map((PATH) => key({ PATH }).key)
    expect(first).toMatch(/^[0-9a-f]{64}$/)
    expect(second).toMatch(/^[0-9a-f]{64}$/)
    expect(first).not.toBe(second)
  })
  it.each(["hostname", "release", "arch"] as const)("changes with os.%s()", (name) => {
    const before = key().key
    const spy = vi.spyOn(os, name).mockReturnValue("elsewhere" as never)
    const elsewhere = key().key
    spy.mockRestore()
    expect(elsewhere).toMatch(/^[0-9a-f]{64}$/)
    expect(elsewhere).not.toBe(before)
  })
  it("changes with the number of processor cores: of the machine, and of those this process may use", () => {
    const before = key().key
    for (const [name, value] of [["cpus", os.cpus().slice(1)], ["availableParallelism", os.availableParallelism() + 1]] as const) {
      const spy = vi.spyOn(os, name).mockReturnValue(value as never)
      const elsewhere = key().key
      spy.mockRestore()
      expect(elsewhere, name).toMatch(/^[0-9a-f]{64}$/)
      expect(elsewhere, name).not.toBe(before)
    }
    expect(key().key).toBe(before)
  })
  it("changes with the script that computes it: another checkout's copy may be called", async () => {
    const lib = (name: string) => readFileSync(path.resolve("scripts/lib", name), "utf8").replace("../../packages/", `${path.resolve("packages")}/`).replace("./stress-lane.mjs", path.resolve("scripts/lib/stress-lane.mjs"))
    const source = lib("suite-record.mjs")
    const keyOf = async (name: string, text: string, rules = "") => {
      const copy = path.join(dir, name, "suite-record.mjs")
      put(copy, text)
      put(path.join(dir, name, "record-key.mjs"), lib("record-key.mjs") + rules)
      put(path.join(dir, name, "marks.mjs"), lib("marks.mjs"))
      const module = (await import(/* @vite-ignore */ pathToFileURL(copy).href)) as { suiteKey: typeof suiteKey }
      return module.suiteKey(SUITE, root, environment()).key
    }
    const one = await keyOf("one", source)
    expect(one).toMatch(/^[0-9a-f]{64}$/)
    expect(await keyOf("same", source)).toBe(one)
    const edited = await keyOf("edited", `${source}// edited\n`)
    expect(edited).toMatch(/^[0-9a-f]{64}$/)
    expect(edited).not.toBe(one)
    const rules = await keyOf("rules", source, "// other rules\n")
    expect(rules).toMatch(/^[0-9a-f]{64}$/)
    expect(rules, "the module of the environment, the packages and the tools").not.toBe(one)
  })
  it("changes with the command", () => {
    expect(suiteKey([...SUITE, "packages/other"], root, environment()).key).not.toBe(key().key)
  })
  it("changes with the system time zone", () => {
    const zone = vi.spyOn(Intl, "DateTimeFormat").mockImplementation((() => ({ resolvedOptions: () => ({ timeZone: "Etc/Elsewhere" }) })) as never)
    const elsewhere = key().key
    zone.mockRestore()
    expect(elsewhere).toMatch(/^[0-9a-f]{64}$/)
    expect(elsewhere).not.toBe(key().key)
  })
  it("is the same for another session, a repeated PATH entry, scratch files and vitest's own cache", () => {
    const before = key().key
    put(inRoot(".tmp/x.ts"), "x")
    put(inRoot(".lake/build/x.olean"), "x")
    put(inRoot("node_modules/.vite/vitest/results.json"), "x")
    put(inRoot("node_modules/.modules.yaml"), "prunedAt: now")
    expect(key({ CLAUDE_CODE_SESSION_ID: "2", SHLVL: "7", OLDPWD: "/", PATH: `${bin}:${bin}:${process.env.PATH}` }).key).toBe(before)
  })
  it("is the same in another worktree with the same commit and installation", () => {
    const other = path.join(dir, "other")
    git("worktree", "add", "-q", "--detach", other)
    for (const modules of ["node_modules", "packages/demo/node_modules"]) cpSync(inRoot(modules), path.join(other, modules), { recursive: true, verbatimSymlinks: true })
    put(path.join(other, "node_modules/.bin/vitest"), `#!/bin/sh\nexport NODE_PATH="${other}/node_modules"\n`, 0o755)
    expect(key({ TMPDIR: path.join(other, ".tmp") }, other).key).toBe(key().key)
  })
  it.each<[string, () => void, RegExp]>([
    ["an ignored file that is not known", () => put(inRoot("packages/demo/test/local.secret"), "x"), /not clean: packages\/demo\/test\/local\.secret$/],
    ["an edit hidden by assume-unchanged", () => (git("update-index", "--assume-unchanged", "pnpm-lock.yaml"), put(inRoot("pnpm-lock.yaml"), "x")), /not clean: pnpm-lock\.yaml$/],
    ["an edit hidden by skip-worktree", () => (git("update-index", "--skip-worktree", "pnpm-lock.yaml"), put(inRoot("pnpm-lock.yaml"), "x")), /not clean: pnpm-lock\.yaml$/],
    ["a staged edit", () => (put(inRoot("pnpm-lock.yaml"), "x"), git("add", "-A")), /not clean: pnpm-lock\.yaml$/],
    ["no installed packages", () => rmSync(inRoot("node_modules"), { recursive: true }), /^no packages are installed$/],
    ["a package linked from elsewhere", () => symlinkSync("../../elsewhere", inRoot("node_modules/linked")), /^node_modules\/linked links out of the worktree$/],
    ["a package linked by an absolute path", () => symlinkSync(root, inRoot("node_modules/linked")), /^node_modules\/linked links out of the worktree$/],
    ["a tool that fails", () => put(path.join(bin, "z3"), "#!/bin/sh\nexit 1\n", 0o755), /^z3 does not report a version$/],
    ["a compiler that fails", () => put(path.join(bin, "lean"), "#!/bin/sh\nexit 1\n", 0o755), /^lean --version exited 1/],
    ["a program in .plan/ that is not committed", () => put(inRoot(".plan/new/tool.mjs"), ""), /not clean: \.plan\/new\/tool\.mjs$/],
    ["an index that git cannot read", () => writeFileSync(inRoot(".git/index"), "x"), /^git status failed$/],
    // Not only taken away: git would look above it, and the temporary folder may be in a worktree.
    ["no repository", () => (rmSync(inRoot(".git"), { recursive: true }), put(inRoot(".git"), "gitdir: gone\n")), /^git rev-parse failed$/],
  ])("there is none with %s", (_, change, reason) => {
    change()
    expect(key()).toEqual({ unknown: expect.stringMatching(reason) })
  })
  it("there is none with an execute bit that git is told to ignore", () => {
    git("config", "core.fileMode", "false")
    chmodSync(inRoot("packages/demo/src/a.ts"), 0o755)
    expect(key()).toEqual({ unknown: "the worktree is not clean: packages/demo/src/a.ts" })
  })
  it("a committed link counts by its target", () => {
    symlinkSync("a.ts", inRoot("packages/demo/src/link.ts"))
    commit()
    expect(key().key).toMatch(/^[0-9a-f]{64}$/)
  })
  it("there is none with an edit that keeps the size and the time of the file", () => {
    const file = inRoot("packages/demo/src/a.ts")
    utimesSync(file, 1_000_000, 1_000_000)
    git("status")
    const size = statSync(file).size
    writeFileSync(file, "export const a = 2\n")
    utimesSync(file, 1_000_000, 1_000_000)
    expect(statSync(file).size).toBe(size)
    expect(key()).toEqual({ unknown: "the worktree is not clean: packages/demo/src/a.ts" })
  })
  it("there is none with TSL_LAKE, for another command, or below the root of the worktree", () => {
    expect(key({ TSL_LAKE: "/x/lake" })).toEqual({ unknown: "TSL_LAKE names another lake" })
    expect(suiteKey(["true"], root, environment())).toEqual({ unknown: expect.stringContaining("only `npx vitest run packages/<pkg>`") })
    expect(key({}, inRoot("packages"))).toEqual({ unknown: "not started at the root of a worktree" })
  })
  it("the caller's GIT_* variables do not choose the tree", () => {
    const before = key().key
    vi.stubEnv("GIT_DIR", path.join(dir, "nowhere"))
    try {
      expect(key().key).toBe(before)
    } finally {
      vi.unstubAllEnvs()
    }
  })
  it("a missing tool is a state of its own", () => {
    const before = key({ PATH: bin }).key
    rmSync(path.join(bin, "z3"))
    // git has to be found through the PATH of this process, the tools through the one given.
    expect(key({ PATH: bin })).toMatchObject({ tools: { z3: "absent" } })
    expect(key({ PATH: bin }).key).not.toBe(before)
    rmSync(path.join(bin, LAKE))
    expect(key({ PATH: bin })).toMatchObject({ tools: { lean: "absent" } })
  })
})

describe("what counts as a package suite", () => {
  it("features/, whose files leave a record each when they run by hand or in a gate (T-P6-520)", () => {
    for (const args of ["features", "features/", "features/ packages/cli"]) expect(isPackageSuite(["npx", "vitest", "run", ...args.split(" ")]), args).toBe(true)
    for (const args of ["features/authorization.steps.test.ts", "features/ -t x", "features2", "features/x"]) expect(isPackageSuite(["npx", "vitest", "run", ...args.split(" ")]), args).toBe(false)
  })
  it("the whole of one or more packages, and nothing that selects, updates or configures", () => {
    for (const args of ["packages/cli", "packages/cli/", "packages/cli packages/tsir"]) expect(isPackageSuite(["npx", "vitest", "run", ...args.split(" ")]), args).toBe(true)
    for (const args of ["", "tests", "packages", "packages/", "packages/cli/test/a.test.ts", "packages/cli -t x", "packages/cli -u", "packages/../tests", "packages/cli tests"]) {
      expect(isPackageSuite(["npx", "vitest", "run", ...args.split(" ").filter(Boolean)]), args).toBe(false)
    }
    for (const command of ["npx vitest packages/cli", "pnpm vitest run packages/cli", "npx other run packages/cli", "npx vitest watch packages/cli"]) expect(isPackageSuite(command.split(" ")), command).toBe(false)
    for (const args of ["packages/front --project=!stress", "packages/front/ --project=stress"]) expect(isPackageSuite(["npx", "vitest", "run", ...args.split(" ")]), args).toBe(true)
    for (const args of ["packages/translate --project=stress", "packages/front packages/cli --project=stress", "packages/cli packages/front --project=!stress", "--project=stress", "packages/front --project=stress --project=!stress", "packages/front --project=unit"]) {
      expect(isPackageSuite(["npx", "vitest", "run", ...args.split(" ")]), args).toBe(false)
    }
  })
})

describe("greenCounts", () => {
  it("reads the last summary, with or without colours", () => {
    expect(greenCounts(` Test Files  1 passed (1)\n      Tests  1 passed (1)\n${SUMMARY}`)).toEqual({ files: "2 passed (2)", tests: "7 passed | 1 skipped (8)" })
    expect(greenCounts("\u001b[2m Test Files \u001b[22m \u001b[1m\u001b[32m2 passed\u001b[39m\u001b[22m\u001b[90m (2)\u001b[39m\n\u001b[2m      Tests \u001b[22m \u001b[1m\u001b[32m7 passed\u001b[39m\u001b[22m\u001b[90m (7)\u001b[39m\n")).toEqual({ files: "2 passed (2)", tests: "7 passed (7)" })
  })
  it("a failure is not green", () => {
    expect(greenCounts(" Test Files  1 failed | 1 passed (2)\n      Tests  7 passed (7)\n")).toBe(null)
    expect(greenCounts(" Test Files  2 passed (2)\n      Tests  7 passed | 1 failed (8)\n")).toBe(null)
  })
})

describe("the record file", () => {
  const record = (extra = {}) => ({ key: "k", command: SUITE, root: "/r", tree: "t", tools: {}, exitCode: 0, files: "1 passed (1)", tests: "1 passed (1)", startedAt: Date.now() - 1000, endedAt: Date.now(), ...extra })
  it("answers for its own key, green, unedited and at most three days old", () => {
    const store = path.join(dir, "store")
    writeRecord(store, record())
    const file = path.join(store, "k.json")
    const written = readFileSync(file, "utf8")
    expect(readRecord(store, "k")).toMatchObject({ exitCode: 0, tests: "1 passed (1)" })
    expect(readRecord(store, "other")).toBe(null)
    writeFileSync(path.join(store, "other.json"), written)
    expect(readRecord(store, "other"), "a record copied to another key").toBe(null)
    expect(readRecord(store, "k", Date.now() + MAX_AGE_MS + 1000)).toBe(null)
    expect(readRecord(store, "k", Date.now() - 60_000), "a record from the future").toBe(null)
    writeRecord(store, record({ exitCode: 1 }))
    expect(readRecord(store, "k")).toBe(null)
    for (const bad of [written.replace('"tests":"1 ', '"tests":"9 '), written.slice(0, -5), "", "null"]) {
      writeFileSync(file, bad)
      expect(readRecord(store, "k"), bad).toBe(null)
    }
  })
  it("an old record is dropped when a new one is written", () => {
    const store = path.join(dir, "store")
    writeRecord(store, record())
    const old = (Date.now() - MAX_AGE_MS - 60_000) / 1000
    utimesSync(path.join(store, "k.json"), old, old)
    writeRecord(store, record({ key: "l" }))
    expect(readdirSync(store)).toEqual(["l.json"])
  })
  it("none are kept on GitHub Actions or under TSL_CHECK_PROFILE=local", () => {
    expect(recordDirectory({ GITHUB_ACTIONS: "true" })).toBe(null)
    expect(recordDirectory({ TSL_CHECK_PROFILE: "local" })).toBe(null)
    expect(recordDirectory({ TSL_CHECK_PROFILE: "ci", XDG_CACHE_HOME: "/c" })).toBe("/c/tslean/suite-record")
    expect(recordDirectory({ XDG_CACHE_HOME: "relative" })).toBe(path.join(os.homedir(), ".cache/tslean/suite-record"))
    suite({ TSL_CHECK_PROFILE: "local" })
    expect(suite({ TSL_CHECK_PROFILE: "local" }).stdout).toBe(SUMMARY)
    expect([runs(), existsSync(records())]).toEqual([2, false])
  })
})
