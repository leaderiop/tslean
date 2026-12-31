import { type ChildProcess, spawn } from "node:child_process"
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { groupOfCommand } from "../scripts/lib/main-lock.mjs"
import { outputOf, runCommand } from "./support/run-command.mjs"

/**
 * The lock over `main` (T-P6-414): scripts/with-main-lock.mjs in a repository of its own, with a primary checkout and a worktree. Two
 * dangers: two holders at once, and a lock that stays when its holder is gone.
 */

const ROOT = path.resolve(import.meta.dirname, "..")
/** Red while the file `stale` is there, with an error for each of its lines; it notes that it ran, and whether the lock was held. */
const CHECK_PLAN = `
import { appendFileSync, existsSync, readFileSync } from "node:fs"
appendFileSync("../asked", process.argv[2] + (existsSync(".git/tsl-main.lock/owner") ? " locked" : " NOT LOCKED"))
if (existsSync("stale")) {
  console.error("check-plan: warning: of no matter\\ncheck-plan: .plan/TRACKER.md is stale" + readFileSync("stale", "utf8"))
  process.exit(1)
}
`
const children: ChildProcess[] = []
/** The groups that outlived their killed holder. */
const orphans: number[] = []
const endGroup = (group: number) => process.kill(-group, "SIGKILL")
let dir: string
let primary: string
let work: string
let lock: string

const git = (cwd: string, ...args: string[]): string => {
  return outputOf("git", ["-c", "core.hooksPath=/dev/null", ...args], { cwd }).trim()
}
beforeEach(() => {
  dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "main-lock-")))
  primary = path.join(dir, "main")
  work = path.join(dir, "work")
  lock = path.join(primary, ".git/tsl-main.lock")
  mkdirSync(path.join(primary, "scripts/lib"), { recursive: true })
  for (const file of ["scripts/with-main-lock.mjs", "scripts/lib/main-lock.mjs", "scripts/lib/check-slots.mjs"]) copyFileSync(path.join(ROOT, file), path.join(primary, file))
  writeFileSync(path.join(primary, "tracked"), "1\n")
  writeFileSync(path.join(primary, "scripts/check-plan.mjs"), CHECK_PLAN)
  git(primary, "init", "-q", "-b", "main")
  git(primary, "config", "user.name", "t")
  git(primary, "config", "user.email", "t@example.invalid")
  git(primary, "add", "-A")
  git(primary, "commit", "-qm", "1")
  git(primary, "worktree", "add", "-q", "-b", "other", work)
})
afterEach(async () => {
  orphans.splice(0).forEach(endGroup)
  for (const child of children.splice(0)) {
    if (child.exitCode !== null || child.signalCode !== null) continue
    child.kill("SIGTERM")
    await new Promise((resolve) => child.once("exit", resolve))
  }
  rmSync(dir, { recursive: true, force: true })
})

const words = (who: string, ...command: string[]) => ["scripts/with-main-lock.mjs", "--who", who, "--what", "test", ...command]
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== "TSL_MAIN_LOCK_HELD"))
const run = (args: string[]) => {
  const { code: status, stdout, stderr } = runCommand("node", args, { cwd: work, env })
  return { status, stdout, stderr }
}
/** One that goes on while the row does something else. `ended` resolves to its exit code or signal, and what it said. */
const start = (args: string[]) => {
  const child = spawn("node", args, { cwd: work, env, stdio: ["ignore", "ignore", "pipe"] })
  children.push(child)
  const said: string[] = []
  child.stderr!.on("data", (data: Buffer) => said.push(data.toString()))
  return { child, ended: new Promise<{ code: number | NodeJS.Signals | null; said: string }>((resolve) => child.once("close", (code, signal) => resolve({ code: code ?? signal, said: said.join("") }))) }
}
const until = async (ready: () => boolean) => {
  const end = Date.now() + 60_000
  while (!ready()) {
    if (Date.now() > end) throw new Error("waited for a minute")
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
const owner = () => JSON.parse(readFileSync(path.join(lock, "owner"), "utf8")) as { who: string; pid: number; group?: number; groupStart?: string }
const isGone = (pid: number) => {
  try {
    process.kill(pid, 0)
    return false
  } catch {
    return true
  }
}
/** Holds the lock, says so in `<name>.in`, and ends when `<name>.out` is there. */
const holding = (name: string) => ["--", "sh", "-c", `touch '${dir}/${name}.in'; while [ ! -e '${dir}/${name}.out' ]; do sleep 0.05; done`]
const isIn = (name: string) => () => existsSync(path.join(dir, `${name}.in`))
const letGo = (name: string) => writeFileSync(path.join(dir, `${name}.out`), "")
/** A holder that was killed without a chance to release, with what it had started. */
const killed = async () => {
  const { child } = start(words("first", ...holding("first")))
  await until(() => isIn("first")() && owner().groupStart !== undefined)
  const { group } = owner()
  orphans.push(group!)
  // Its output stays open: what it started has it too.
  const gone = new Promise((resolve) => child.once("exit", resolve))
  child.kill("SIGKILL")
  await gone
  return { end: () => endGroup(orphans.pop()!) }
}

/** Nothing real is signalled here: `kill` only notes. `there` are the numbers that have a process, or a group (negative). */
describe("groupOfCommand: whose group a signal goes to (T-P6-715)", () => {
  const started = (there: number[], ofAnother: number[] = []) => {
    const sent: [number, unknown][] = []
    const group = groupOfCommand(7, (to: number, signal: unknown) => {
      if (!there.includes(to)) throw Object.assign(new Error("none"), { code: ofAnother.includes(to) ? "EPERM" : "ESRCH" })
      if (signal !== 0) sent.push([to, signal])
      return true
    })
    return { group, sent }
  }
  it("until the exit of the command was seen the number is its own, and no start time is asked, which can fail", () => {
    const { group, sent } = started([7, -7])
    expect(group.send("SIGTERM")).toBe(true)
    expect(sent).toEqual([[-7, "SIGTERM"]])
  })
  it.each<[string, number[], number[], boolean]>([
    ["what it left in its group gets the signal", [-7], [], true],
    ["nothing is left", [], [], false],
    ["the number belongs to another program by now", [7, -7], [], false],
    ["the number belongs to a program of another user by now", [-7], [7], false],
  ])("after the exit: %s", (_, there, ofAnother, goes) => {
    const { group, sent } = started(there, ofAnother)
    group.ended()
    expect([group.send("SIGKILL"), group.send(0)]).toEqual([goes, goes])
    expect(sent).toEqual(goes ? [[-7, "SIGKILL"]] : [])
  })
})

describe("with-main-lock.mjs", { timeout: 120_000 }, () => {
  it("runs the command in the primary checkout from a worktree, under a lock that names the holder, and releases it", () => {
    const { status, stdout } = run(words("me", "--", "sh", "-c", "pwd; git branch --show-current; cat .git/tsl-main.lock/owner"))
    expect(status).toBe(0)
    const [place, branch, text] = stdout.trim().split("\n")
    expect([place, branch]).toEqual([primary, "main"])
    expect(JSON.parse(text!)).toMatchObject({ who: "me", what: "test", pid: expect.any(Number), at: expect.stringMatching(/^\d{4}-/) })
    expect(existsSync(lock)).toBe(false)
  })

  it.each([
    ["is red when main has a commit with a stale tracker", "touch stale; git add -A; git commit -qm 2", 1, "--check-trackers locked"],
    ["keeps the exit code of a command that failed after such a commit", "touch stale; git add -A; git commit -qm 2; exit 7", 7, "--check-trackers locked"],
    ["is green when the trackers are fresh", "echo 2 > tracked; git commit -qam 2", 0, "--check-trackers locked"],
    ["does not ask when main did not move", "touch stale", 0, null],
  ])("%s", (_, script, code, asked) => {
    const { status, stderr } = run(words("me", "--", "sh", "-c", script))
    expect(status, stderr).toBe(code)
    expect(existsSync(path.join(dir, "asked")) ? readFileSync(path.join(dir, "asked"), "utf8") : null).toBe(asked)
    expect(stderr.includes("main WAS TAKEN BACK"), stderr).toBe(asked !== null && code !== 0)
    expect(stderr).not.toContain("of no matter")
    expect(existsSync(lock)).toBe(false)
  })

  const RED = "echo > stale; git add stale; git commit -qm red"
  const mainNow = () => git(primary, "rev-parse", "main")
  /** Runs the script under the lock, and says where main was before. */
  const after = (script: string) => {
    const before = mainNow()
    return { before, ...run(words("me", "--", "sh", "-c", script)) }
  }
  it("commits that make the plan red do not stay on main, and nothing is lost: not they, not a file nobody committed (T-P6-715)", () => {
    writeFileSync(path.join(primary, "scripts/check-plan.mjs"), `${CHECK_PLAN}// of the user\n`)
    writeFileSync(path.join(primary, "untracked"), "of the user")
    const { before, status, stderr } = after(`echo 2 > tracked; git commit -qm good tracked; ${RED}`)
    expect(status, stderr).toBe(1)
    expect(mainNow()).toBe(before)
    expect(git(primary, "status", "--porcelain", "--", "tracked", "stale", "scripts", "untracked")).toBe("M scripts/check-plan.mjs\n?? untracked")
    expect(readFileSync(path.join(primary, "tracked"), "utf8")).toBe("1\n")
    const name = /They are kept as (\S+) /.exec(stderr)![1]!
    expect(git(primary, "log", "--format=%s", `${before}..${name}`)).toBe("red\ngood")
    expect(git(primary, "worktree", "list").split("\n")).toHaveLength(2)
  })

  it("a plan that was red before can be repaired in steps: commits without a new error stay, and one with a new error does not", () => {
    writeFileSync(path.join(primary, "stale"), "\nfirst\nsecond")
    git(primary, "add", "stale")
    git(primary, "commit", "-qm", "red before")
    const step = after("printf '\\nsecond' > stale; git commit -qam step")
    expect(step.status, step.stderr).toBe(1)
    expect(step.stderr).toContain("It was so before")
    expect(git(primary, "log", "-1", "--format=%s")).toBe("step")
    const worse = after("printf '\\nsecond\\nthird' > stale; git commit -qam worse")
    expect(worse.stderr).toContain("main WAS TAKEN BACK")
    expect(mainNow()).toBe(worse.before)
  })

  // The script writes the owner a second time, with the start time of the command's group, while the command runs already. Another owner has to come after that.
  const KNOWN = "until grep -q groupStart .git/tsl-main.lock/owner; do sleep 0.02; done"
  it.each([
    ["it is on origin/main in part", `${RED}; git update-ref refs/remotes/origin/main main; echo 2 > tracked; git commit -qam more`, "some of it is on origin/main already"],
    ["the checkout is not on main", `${RED}; git switch -qc elsewhere`, "the primary checkout is not on main"],
    ["main was made anew", `echo > stale; git add stale; git commit -q --amend -m anew`, "it does not come after the main from before"],
    ["the lock is somebody else's by now", `${KNOWN}; ${RED}; echo '{"pid": 1}' > .git/tsl-main.lock/next; mv .git/tsl-main.lock/next .git/tsl-main.lock/owner`, "the lock is not held any more"],
    ["a change that is not committed would be lost", `echo 2 > tracked; git add tracked; ${RED}; echo 3 > tracked`, "tracked"],
    ["the error is in a file that is not committed", "echo 2 > tracked; git commit -qam good; echo > stale", "a file that is not committed is not"],
    ["no work copy can be made", `${RED}; chmod a-w .git/worktrees`, "the commits could not be looked at in a work copy"],
    ["the commits get no name", `git update-ref refs/tsl main; ${RED}`, "git gave the commits no name"],
  ])("main stays, and the plan is said to be red: %s", (_, script, why) => {
    const { before, status, stderr } = after(script)
    chmodSync(path.join(primary, ".git/worktrees"), 0o755)
    expect(status, stderr).toBe(1)
    expect(stderr).toMatch(/THE PLAN ON IT IS RED\. Repair it now\. It was not taken back: /)
    expect(stderr).toContain(why)
    expect(mainNow()).not.toBe(before)
    expect(git(primary, "for-each-ref", "refs/tsl/taken-back")).toBe("")
    if (why === "tracked") expect(readFileSync(path.join(primary, "tracked"), "utf8")).toBe("3\n")
  })

  it("main stays when it moves between the end of the command and the way back", () => {
    // The check of the plan runs in between, in the primary checkout: there it plays somebody who does not ask for the lock.
    const other = `${CHECK_PLAN}`.replace("process.exit(1)", `if (existsSync("tracked") && existsSync(".git/tsl-main.lock")) (await import("node:child_process")).execFileSync("git", ["commit", "-q", "--allow-empty", "-m", "of another"])\n  process.exit(1)`)
    writeFileSync(path.join(primary, "scripts/check-plan.mjs"), other)
    git(primary, "commit", "-qam", "other")
    const { stderr } = after(RED)
    expect(stderr).toContain("main has moved since the command ended")
    expect(git(primary, "log", "-1", "--format=%s")).toBe("of another")
  })

  it("a commit that somebody makes without the lock right before the way back is named, and kept (T-P6-715)", () => {
    const bin = path.join(dir, "bin")
    mkdirSync(bin)
    const real = outputOf("sh", ["-c", "command -v git"], { cwd: dir }).trim()
    // It plays the other one between the last look at main and the reset.
    writeFileSync(path.join(bin, "git"), `#!/bin/sh\ncase "$*" in "reset -q --keep "*) "${real}" commit -q --allow-empty -m "of another";; esac\nexec "${real}" "$@"\n`, { mode: 0o755 })
    const before = mainNow()
    const { code, stderr } = runCommand("node", words("me", "--", "sh", "-c", RED), { cwd: work, env: { ...env, PATH: `${bin}:${process.env.PATH}` } })
    expect(code, stderr).toBe(1)
    expect(mainNow()).toBe(before)
    const [, hash, name] = /WITHOUT THE LOCK WENT BACK WITH THE OTHERS: ([0-9a-f]{40})\. It is kept as (\S+)$/m.exec(stderr)!
    expect(git(primary, "log", "-1", "--format=%s", hash!)).toBe("of another")
    expect(git(primary, "rev-parse", name!)).toBe(hash)
  })

  it("a signal that comes after the end of the command changes nothing: its own exit code, and no SIGKILL later (T-P6-715)", async () => {
    // What the command leaves in its group signals the script, which waits for it.
    const left = `P=$PPID; (trap "" TERM; sleep 1; kill -TERM $P; sleep 0.5) & exit 0`
    const { code, said } = await start(words("me", "--", "sh", "-c", left)).ended
    expect(code, said).toBe(0)
    expect(said).toContain("SIGTERM came after the command had ended")
    expect(existsSync(lock)).toBe(false)
  })

  it("takes its script from the standard input, as PROTOCOL §5 shows it, and stops at the first red line", () => {
    const { code: status, stdout } = runCommand("node", words("me", "--", "bash", "-eu", "-s"), { cwd: work, env, input: "echo one\nfalse\necho two\n" })
    expect({ status, stdout }).toEqual({ status: 1, stdout: "one\n" })
    expect(existsSync(lock)).toBe(false)
  })

  it.each([
    ["is red", ["sh", "-c", "exit 7"], 7],
    ["goes to another folder", ["sh", "-c", "cd /; exit 0"], 0],
    ["goes to another folder and is red", ["bash", "-c", "cd /tmp; false"], 1],
    ["is ended by a signal", ["sh", "-c", "kill -9 $$"], 137],
    ["does not exist", ["no-such-program"], 3],
  ] as const)("a command that %s leaves no lock, and its exit code is passed on", (_what, command, code) => {
    expect(run(words("me", "--", ...command)).status).toBe(code)
    expect(existsSync(lock)).toBe(false)
  })

  it("two at once: the second waits, says for whom, and runs when the first has ended", async () => {
    const first = start(words("first", ...holding("first")))
    await until(isIn("first"))
    const second = start(words("second", ...holding("second")))
    let said = ""
    second.child.stderr!.on("data", (data: Buffer) => (said += data.toString()))
    await until(() => said.includes("waiting for the lock of first (test, process"))
    expect(isIn("second")()).toBe(false)
    letGo("first")
    expect((await first.ended).code).toBe(0)
    await until(isIn("second"))
    expect(owner().who).toBe("second")
    letGo("second")
    expect((await second.ended).code).toBe(0)
  })

  it("twenty at once: each reads and writes the same number, and none is lost", async () => {
    writeFileSync(path.join(dir, "count"), "0")
    const all = Array.from({ length: 20 }, (_, i) => start(words(`a${i}`, "--", "sh", "-c", `n=$(cat '${dir}/count'); sleep 0.05; echo $((n + 1)) > '${dir}/count'`)))
    expect((await Promise.all(all.map(({ ended }) => ended))).map(({ code }) => code)).toEqual(Array(20).fill(0))
    expect(readFileSync(path.join(dir, "count"), "utf8").trim()).toBe("20")
  })

  it.each(["SIGTERM", "SIGINT", "SIGHUP"] as const)("%s ends the command with all it started, and releases the lock", async (signal) => {
    const { child, ended } = start(words("me", "--", "sh", "-c", `sleep 300 & echo $! > '${dir}/pid'; touch '${dir}/me.in'; wait`))
    await until(isIn("me"))
    child.kill(signal)
    expect((await ended).code).toBe(128 + os.constants.signals[signal])
    expect(existsSync(lock)).toBe(false)
    await until(() => isGone(Number(readFileSync(path.join(dir, "pid"), "utf8"))))
  })

  it("a signal right after the start of the command ends the command too, and releases the lock (T-P6-507)", async () => {
    // The script stands still between the start of its command and its next line, as it can on a full machine.
    const hook = path.join(dir, "hook.mjs")
    writeFileSync(hook, `import childProcess from "node:child_process"
import { syncBuiltinESMExports } from "node:module"
const { spawn } = childProcess
childProcess.spawn = (...args) => {
  const child = spawn(...args)
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500)
  return child
}
syncBuiltinESMExports()
`)
    const { child, ended } = start(["--import", hook, ...words("me", "--", "sh", "-c", `sleep 60 > /dev/null 2>&1 & echo $! > '${dir}/pid'; touch '${dir}/me.in'; wait`)])
    await until(isIn("me"))
    child.kill("SIGTERM")
    expect((await ended).code).toBe(128 + os.constants.signals.SIGTERM)
    const pid = Number(readFileSync(path.join(dir, "pid"), "utf8"))
    try {
      expect(existsSync(lock)).toBe(false)
      await until(() => isGone(pid))
    } finally {
      if (!isGone(pid)) process.kill(pid, "SIGKILL")
    }
  })

  it("what the command left running, and does not end at SIGTERM, still has the lock until it has ended", () => {
    const { status } = run(words("me", "--", "sh", "-c", `(trap '' TERM; touch '${dir}/me.in'; sleep 1; ls -d .git/tsl-main.lock > '${dir}/late') > /dev/null 2>&1 & while [ ! -e '${dir}/me.in' ]; do sleep 0.05; done`))
    expect(status).toBe(0)
    expect(readFileSync(path.join(dir, "late"), "utf8")).toBe(".git/tsl-main.lock\n")
    expect(existsSync(lock)).toBe(false)
  })

  it("kill -9 of the owner: the lock is taken over, which is said, but not before what it had started has ended", async () => {
    const { end } = await killed()
    const second = start(words("second", ...holding("second")))
    await new Promise((resolve) => setTimeout(resolve, 2000))
    expect(isIn("second")(), "the command of the dead owner still runs").toBe(false)
    end()
    await until(isIn("second"))
    expect(owner().who).toBe("second")
    letGo("second")
    const { code, said } = await second.ended
    expect(code).toBe(0)
    expect(said).toMatch(/took over the lock of first \(test\): its process \d+ is gone, and the primary checkout is clean/)
    expect(existsSync(lock)).toBe(false)
  })

  it("a takeover looks at the primary checkout without a lock on the index, which another waiter would take for an unfinished command", async () => {
    const { end } = await killed()
    end()
    // Git runs this hook when it has written the index, which it does under `index.lock`; `git status` writes it when a time stamp is stale.
    const hooks = path.join(dir, "hooks")
    mkdirSync(hooks)
    writeFileSync(path.join(hooks, "post-index-change"), `#!/bin/sh\ntouch '${dir}/index-written'\n`, { mode: 0o755 })
    git(primary, "config", "core.hooksPath", hooks)
    utimesSync(path.join(primary, "tracked"), 1, 1)
    const { status, stderr } = run(words("second", "--", "true"))
    expect(status, stderr).toBe(0)
    expect(stderr).toContain("took over the lock of first")
    expect(existsSync(path.join(dir, "index-written"))).toBe(false)
    outputOf("git", ["status"], { cwd: primary })
    expect(existsSync(path.join(dir, "index-written")), "a plain git status writes the index here").toBe(true)
  })

  it("kill -9 of the owner, and ten wait: one takes over, and there is never more than one", async () => {
    const { end } = await killed()
    end()
    writeFileSync(path.join(dir, "count"), "0")
    const all = Array.from({ length: 10 }, (_, i) => start(words(`a${i}`, "--", "sh", "-c", `n=$(cat '${dir}/count'); sleep 0.05; echo $((n + 1)) > '${dir}/count'`)))
    const results = await Promise.all(all.map(({ ended }) => ended))
    expect(results.map(({ code }) => code)).toEqual(Array(10).fill(0))
    expect(results.filter(({ said }) => said.includes("took over"))).toHaveLength(1)
    expect(readFileSync(path.join(dir, "count"), "utf8").trim()).toBe("10")
  })

  it("another one that waits was faster, between the look at the dead owner and the takeover: it keeps the lock", async () => {
    const { end } = await killed()
    end()
    // The takeover asks git whether the checkout is clean. This git puts the new owner there first: the process of this test, which lives.
    const live = JSON.stringify({ ...owner(), who: "faster", pid: process.pid, procStart: undefined, group: undefined })
    const bin = path.join(dir, "bin")
    mkdirSync(bin)
    writeFileSync(path.join(bin, "git"), `#!/bin/sh\ncase " $* " in *" status "*) false ;; esac || echo '${live}' > '${lock}/owner'\nPATH='${env.PATH}' exec git "$@"\n`, { mode: 0o755 })
    const { code: status, stderr } = runCommand("node", ["scripts/with-main-lock.mjs", "--who", "late", "--what", "test", "--wait", "5", "--", "touch", path.join(dir, "ran")], { cwd: work, env: { ...env, PATH: `${bin}:${env.PATH}` } })
    expect(status, stderr).toBe(3)
    expect(stderr).toContain("is still held by faster")
    expect(stderr).not.toContain("took over")
    expect(existsSync(path.join(dir, "ran"))).toBe(false)
    expect(readdirSync(lock)).toEqual(["owner"])
    expect(owner().who).toBe("faster")
  })

  it("one that puts the owner back does not write over what that owner has written since", async () => {
    const { end } = await killed()
    end()
    // This git puts the new owner there first. The new owner writes the group of its command while the late one looks at the file it moved.
    const live = { ...owner(), who: "faster", pid: process.pid, procStart: undefined, group: undefined }
    writeFileSync(path.join(dir, "newer"), JSON.stringify({ ...live, group: process.pid }))
    const hook = path.join(dir, "hook.mjs")
    writeFileSync(hook, `import fs from "node:fs"
import { syncBuiltinESMExports } from "node:module"
const { renameSync } = fs
fs.renameSync = (from, to) => {
  renameSync(from, to)
  if (to.endsWith("/moved")) fs.copyFileSync(${JSON.stringify(path.join(dir, "newer"))}, from)
}
syncBuiltinESMExports()
`)
    const bin = path.join(dir, "bin")
    mkdirSync(bin)
    writeFileSync(path.join(bin, "git"), `#!/bin/sh\ncase " $* " in *" status "*) false ;; esac || echo '${JSON.stringify(live)}' > '${lock}/owner'\nPATH='${env.PATH}' exec git "$@"\n`, { mode: 0o755 })
    const { code: status, stderr } = runCommand("node", ["--import", hook, "scripts/with-main-lock.mjs", "--who", "late", "--what", "test", "--wait", "5", "--", "touch", path.join(dir, "ran")], { cwd: work, env: { ...env, PATH: `${bin}:${env.PATH}` } })
    expect(status, stderr).toBe(3)
    expect(owner()).toMatchObject({ who: "faster", group: process.pid })
    expect(readdirSync(lock)).toEqual(["owner"])
  })

  /**
   * Ends the process with SIGKILL at one call of `fs`: `when` is an expression over its name `call`, and `from` and `to`, its first two arguments. The call
   * itself is made first when `after`.
   */
  const killedAt = async (when: string, after: boolean) => {
    const hook = path.join(dir, "kill.mjs")
    writeFileSync(hook, `import fs from "node:fs"
import { syncBuiltinESMExports } from "node:module"
for (const call of ["mkdirSync", "symlinkSync", "writeFileSync", "renameSync", "linkSync", "rmSync"]) {
  const real = fs[call]
  fs[call] = (from, to, ...more) => {
    const now = ${when}
    if (now && ${!after}) process.kill(process.pid, "SIGKILL")
    const value = real(from, to, ...more)
    if (now) process.kill(process.pid, "SIGKILL")
    return value
  }
}
syncBuiltinESMExports()
`)
    const { code, said } = await start(["--import", hook, ...words("killed", "--", "true")]).ended
    expect(code, said).toBe("SIGKILL")
  }
  /** What is in `.git` of the lock, the file for the turn apart. */
  const besides = () => readdirSync(path.join(primary, ".git")).filter((name) => name.startsWith("tsl-main.lock") && !name.endsWith(".turn"))

  it.each([
    ["before it names the owner", 'call === "writeFileSync"', false],
    ["when the lock has just appeared", '(call === "symlinkSync" || call === "mkdirSync") && String(to ?? from).endsWith("tsl-main.lock")', true],
    ["when it has just written the owner", 'call === "writeFileSync"', true],
    ["when the lock has just got another name", 'call === "renameSync" && String(from).endsWith("tsl-main.lock")', true],
    ["when it removes the first thing", 'call === "rmSync"', false],
    ["when it has removed the first thing", 'call === "rmSync"', true],
  ])("kill -9 of one that takes the lock or gives it back, %s: the next one gets it, and nothing stays", async (_when, when, after) => {
    await killedAt(when, after)
    const { status, stderr } = run(["scripts/with-main-lock.mjs", "--who", "next", "--what", "test", "--wait", "5", "--", "true"])
    expect(status, stderr).toBe(0)
    expect(besides()).toEqual([])
  })

  it("kill -9 of an older copy when it has removed the owner and not yet the folder: nobody can tell, and the lock is never taken over", () => {
    mkdirSync(lock)
    const { status } = run(["scripts/with-main-lock.mjs", "--who", "next", "--what", "test", "--wait", "1", "--", "true"])
    expect(status).toBe(3)
    expect(readdirSync(lock)).toEqual([])
  })

  it.each([
    ["when it has moved the dead owner away", 'call === "renameSync" && String(from).endsWith("/owner")', true],
    ["when it has written its own beside it", 'call === "writeFileSync" && String(from).endsWith("/claim")', true],
    ["when it has its own in place", 'call === "linkSync" && String(to).endsWith("/owner")', true],
  ])("kill -9 of one that takes over, %s: the next one takes over, and nothing stays", async (_when, when, after) => {
    const { end } = await killed()
    end()
    await killedAt(when, after)
    const { status, stderr } = run(["scripts/with-main-lock.mjs", "--who", "next", "--what", "test", "--wait", "5", "--", "true"])
    expect(status, stderr).toBe(0)
    expect(stderr).toContain("took over the lock of")
    expect(besides()).toEqual([])
  })

  /** What a takeover leaves that got the file of a new owner and was killed before it put it back. */
  it.each([
    ["of this copy", "moved"],
    ["of an older copy", "dead-999999999-00c0ffee"],
  ])("kill -9 of a takeover %s that had the file of an owner who lives: the next one puts it back, and waits", (_which, name) => {
    mkdirSync(lock)
    const text = JSON.stringify({ who: "alive", what: "test", pid: process.pid, host: os.hostname() })
    writeFileSync(path.join(lock, name), text)
    const { status, stderr } = run(["scripts/with-main-lock.mjs", "--who", "next", "--what", "test", "--wait", "2", "--", "touch", path.join(dir, "ran")])
    expect(status, stderr).toBe(3)
    expect(stderr).toContain("is still held by alive")
    expect(existsSync(path.join(dir, "ran"))).toBe(false)
    expect(readdirSync(lock)).toEqual(["owner"])
    expect(readFileSync(path.join(lock, "owner"), "utf8")).toBe(text)
  })

  /** `what` runs when the lock is listed for the nth time, before or after that. The first list is made before the turn is asked for, the second in it. */
  const atList = (nth: number, before: boolean, what: string) => {
    const hook = path.join(dir, "hook.mjs")
    writeFileSync(hook, `import fs from "node:fs"
import { syncBuiltinESMExports } from "node:module"
const { readdirSync } = fs
let lists = 0
fs.readdirSync = (folder, ...more) => {
  const now = String(folder).endsWith("tsl-main.lock") && ++lists === ${nth}
  const act = () => { ${what} }
  if (now && ${before}) act()
  const names = readdirSync(folder, ...more)
  if (now && ${!before}) act()
  return names
}
syncBuiltinESMExports()
`)
    const { code, stderr } = runCommand("node", ["--import", hook, "scripts/with-main-lock.mjs", "--who", "next", "--what", "test", "--wait", "2", "--", "touch", path.join(dir, "ran")], { cwd: work, env })
    return { code, stderr, ran: existsSync(path.join(dir, "ran")) }
  }

  it("an older takeover that writes its owner, starts its command and is killed after this copy saw no owner keeps the lock for its command", async () => {
    await killed() // Its command lives.
    const text = readFileSync(path.join(lock, "owner"), "utf8")
    rmSync(path.join(lock, "owner"))
    writeFileSync(path.join(lock, "dead-999999999-00c0ffee"), JSON.stringify({ who: "before", what: "test", pid: 999_999_999, procStart: "x", host: os.hostname() }))
    const { code, stderr, ran } = atList(2, true, `fs.writeFileSync(${JSON.stringify(path.join(lock, "owner"))}, ${JSON.stringify(text)})`)
    expect({ code, ran }, stderr).toEqual({ code: 3, ran: false })
    expect(stderr).toContain("is still held by first")
    expect(readFileSync(path.join(lock, "owner"), "utf8")).toBe(text)
  })

  it.each([1, 2])("an older takeover puts a living owner back just after this copy has listed the lock, time %i: it waits", (nth) => {
    mkdirSync(lock)
    const moved = path.join(lock, "dead-999999999-00c0ffee")
    writeFileSync(moved, JSON.stringify({ who: "alive", what: "test", pid: process.pid, host: os.hostname() }))
    const { code, stderr, ran } = atList(nth, false, `fs.renameSync(${JSON.stringify(moved)}, ${JSON.stringify(path.join(lock, "owner"))})`)
    expect({ code, ran }, stderr).toEqual({ code: 3, ran: false })
    expect(stderr).toContain("is still held by alive")
    expect(readdirSync(lock)).toEqual(["owner"])
  })

  it("a takeover of an older copy that is still at it is not disturbed", async () => {
    const { end } = await killed()
    end()
    const mine = path.join(lock, `dead-${process.pid}-00c0ffee`)
    renameSync(path.join(lock, "owner"), mine)
    const { status, stderr } = run(["scripts/with-main-lock.mjs", "--who", "next", "--what", "test", "--wait", "2", "--", "true"])
    expect(status, stderr).toBe(3)
    expect(readdirSync(lock)).toEqual([path.basename(mine)])
  })

  it("an older copy that makes the folder at the moment when this one takes the lock has it, also before it has named itself", () => {
    const hook = path.join(dir, "hook.mjs")
    writeFileSync(hook, `import fs from "node:fs"
import { syncBuiltinESMExports } from "node:module"
for (const call of ["symlinkSync", "renameSync"]) {
  const real = fs[call]
  fs[call] = (from, to) => {
    if (String(to).endsWith("tsl-main.lock")) fs.mkdirSync(to, { recursive: true })
    return real(from, to)
  }
}
syncBuiltinESMExports()
`)
    const { code, stderr } = runCommand("node", ["--import", hook, "scripts/with-main-lock.mjs", "--who", "next", "--what", "test", "--wait", "1", "--", "touch", path.join(dir, "ran")], { cwd: work, env })
    expect(code, stderr).toBe(3)
    expect(existsSync(path.join(dir, "ran"))).toBe(false)
    expect(besides()).toEqual(["tsl-main.lock"])
    expect(readdirSync(lock)).toEqual([])
  })

  it("one process at a time takes over: while another one has the turn it waits, also when that one was stopped after it had moved the dead owner", async () => {
    const { end } = await killed()
    end()
    renameSync(path.join(lock, "owner"), path.join(lock, "moved"))
    const turn = spawn("flock", ["--no-fork", `${lock}.turn`, "sh", "-c", "echo held; exec sleep 60"], { stdio: ["ignore", "pipe", "ignore"] })
    children.push(turn)
    await new Promise((resolve) => turn.stdout.once("data", resolve))
    const next = () => run(["scripts/with-main-lock.mjs", "--who", "next", "--what", "test", "--wait", "2", "--", "true"])
    expect(next().status).toBe(3)
    expect(readdirSync(lock)).toEqual(["moved"])
    turn.kill("SIGKILL")
    await new Promise((resolve) => turn.once("exit", resolve))
    const { status, stderr } = next()
    expect(status, stderr).toBe(0)
    expect(stderr).toContain("took over the lock of first")
  })

  it("the holder clears what is beside the lock of a process that is gone, and nothing of one that lives and is about to take it", () => {
    const named = (kind: string, pid: number) => `tsl-main.lock.${kind}-${pid}-00c0ffee`
    for (const pid of [process.pid, 999_999_999]) for (const kind of ["own", "gone"]) mkdirSync(path.join(primary, ".git", named(kind, pid)))
    expect(run(words("me", "--", "true")).status).toBe(0)
    expect(besides().sort()).toEqual([named("gone", process.pid), named("own", process.pid)])
  })

  it("many that take it, of this and of the older copy, and some killed: there is never more than one, and at the end the lock is free", async () => {
    // The older copy is the one from before T-P6-752, kept as a fixture: worktrees have it for as long as they are not moved onto main.
    const older = path.join(dir, "older")
    mkdirSync(path.join(older, "lib"), { recursive: true })
    for (const file of ["with-main-lock.mjs", "lib/check-slots.mjs"]) copyFileSync(path.join(ROOT, "scripts", file), path.join(older, file))
    copyFileSync(path.join(ROOT, "tests/fixtures/main-lock-before-752.mjs"), path.join(older, "lib/main-lock.mjs"))
    git(primary, "worktree", "add", "-q", "--detach", path.join(dir, "old"))
    cpSync(older, path.join(dir, "old/scripts"), { recursive: true })
    // Each notes that it is in, looks whether another one is, and goes. The folder `in` belongs to one.
    const step = `mkdir '${dir}/in' || { cat '${dir}/in/who' >> '${dir}/two'; echo " and $0" >> '${dir}/two'; exit 0; }; echo "$0" > '${dir}/in/who'; sleep 0.02; rm -r '${dir}/in'; echo "$0" >> '${dir}/done'`
    const one = async (name: string, cwd: string) => {
      for (let turn = 0; turn < 4; turn++) {
        const child = spawn("node", ["scripts/with-main-lock.mjs", "--who", name, "--what", "test", "--wait", "100", "--", "sh", "-c", step, name], { cwd, env, stdio: "ignore" })
        children.push(child)
        await new Promise((resolve) => child.once("exit", resolve))
        expect([name, child.exitCode]).toEqual([name, 0])
      }
    }
    /** Killed while they wait, take over, hold or give back, with whatever they had started: that ends by itself, and holds the lock until then. */
    const ends = async (name: string, cwd: string) => {
      for (let turn = 0; turn < 6; turn++) {
        const child = spawn("node", ["scripts/with-main-lock.mjs", "--who", name, "--what", "test", "--", "sleep", "0.05"], { cwd, env, stdio: "ignore" })
        children.push(child)
        await new Promise((resolve) => setTimeout(resolve, 100 + ((turn * 137) % 400)))
        child.kill("SIGKILL")
      }
    }
    await Promise.all([one("new-1", work), one("new-2", work), one("new-3", work), one("old-1", path.join(dir, "old")), one("old-2", path.join(dir, "old")), ends("killed-1", work), ends("killed-2", work)])
    expect(existsSync(path.join(dir, "two")) ? readFileSync(path.join(dir, "two"), "utf8") : "").toBe("")
    expect(readFileSync(path.join(dir, "done"), "utf8").trim().split("\n")).toHaveLength(20)
    const { status, stderr } = run(["scripts/with-main-lock.mjs", "--who", "last", "--what", "test", "--wait", "5", "--", "true"])
    expect(status, stderr).toBe(0)
    expect(besides()).toEqual([])
  })

  it("the sentinel sees it as a folder while it is held", () => {
    const { status } = run(words("me", "--", "sh", "-c", "[ -d .git/tsl-main.lock ]"))
    expect(status).toBe(0)
    expect(runCommand("sh", ["-c", "[ -d .git/tsl-main.lock ]"], { cwd: primary }).code).toBe(1)
  })

  it.each([
    ["a change of a tracked file", () => writeFileSync(path.join(primary, "tracked"), "2\n"), "M tracked"],
    ["a lock of git", () => writeFileSync(path.join(primary, ".git/index.lock"), ""), ".git/index.lock"],
  ])("kill -9 of the owner that left %s: no takeover, at once, with what to look at", async (_what, leave, named) => {
    const { end } = await killed()
    end()
    leave()
    const { status, stderr } = run(words("second", "--", "touch", path.join(dir, "ran")))
    expect(status).toBe(3)
    expect(stderr).toContain("was left by first (test)")
    expect(stderr).toContain(named)
    expect(existsSync(path.join(dir, "ran"))).toBe(false)
    expect(owner().who).toBe("first")
  })

  it.each([
    ["without a process, as the old snippet wrote it", "agent claim 1766860000\n"],
    ["that is not there", null],
    ["of another machine", JSON.stringify({ who: "far", what: "test", pid: 999_999_999, procStart: "x", host: "another-host" })],
  ])("an owner %s is never taken over: it waits, then gives up and leaves the lock", (_what, text) => {
    mkdirSync(lock)
    if (text !== null) writeFileSync(path.join(lock, "owner"), text)
    const { status, stderr } = run(["scripts/with-main-lock.mjs", "--who", "me", "--what", "test", "--wait", "1", "--", "touch", path.join(dir, "ran")])
    expect(status).toBe(3)
    expect(stderr).toMatch(/is still held by .+ after 1 s/)
    expect(existsSync(path.join(dir, "ran"))).toBe(false)
    expect(readdirSync(lock)).toEqual(text === null ? [] : ["owner"])
  })

  it("refuses to wait for itself, and a call without a command or a name", () => {
    const inner = run(words("me", "--", "node", ...words("me", "--wait", "2", "--", "true")))
    expect(inner).toMatchObject({ status: 3, stderr: expect.stringContaining("held for this command already") })
    for (const args of [words("me"), words("me", "--"), ["scripts/with-main-lock.mjs", "--who", "me", "--", "true"], words("me", "--force", "--", "true")]) {
      expect(run(args), args.join(" ")).toMatchObject({ status: 3, stderr: expect.stringContaining("Usage: ") })
    }
    expect(existsSync(lock)).toBe(false)
  })
})
