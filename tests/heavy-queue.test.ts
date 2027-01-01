import { type ChildProcess, spawn, spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { acquireSlot, capTestWorkers, heldAdmission, LOW_YIELD_MS, MAX_START_PRESSURE, MEMORY_PER_LIVE_SUITE, mustGiveWay, ownerProvablyDead, processStart, readAvailableMemory, readMemoryPressure, START_MEMORY, testFilesAtATime, testWorkers } from "../scripts/lib/check-slots.mjs"
import { begunOf, STOP } from "../scripts/lib/run-marks.mjs"
import { useCompileCache } from "./support/compile-cache.ts"
import { requireOwnQueue } from "./support/own-queue.ts"
import { outputOf, runCommand } from "./support/run-command.mjs"

useCompileCache()

/** The heavy-run queue (T-P6-115): `scripts/heavy.mjs` over scripts/lib/check-slots.mjs, with real processes and a private slot directory.
 * When a run may start, read from numbers the test gives: tests/heavy-guards.test.ts. */

const HEAVY = path.resolve("scripts/heavy.mjs")
const RUN_CHECK = path.resolve("scripts/run-check.mjs")

let dir: string
let slots: string
const children: ChildProcess[] = []

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "tsl-heavy-test-"))
  slots = path.join(dir, "slots")
  requireOwnQueue(slots, dir)
})
afterEach(async () => {
  for (const child of children.splice(0)) {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM")
    await exited(child)
  }
  rmSync(dir, { recursive: true, force: true })
})

// This file may itself run under a queued run: its variables are cleared, the guard is off unless a test sets it, and no test reads the memory of the machine or its pressure.
const environment = (extra: Record<string, string> = {}) => ({
  ...process.env,
  TSL_SLOT_DIR: slots,
  TSL_CHECK_SLOT_HELD: "",
  TSL_HEAVY_TOKEN: "",
  TSL_HEAVY_MAX_LOAD: "1000000",
  TSL_HEAVY_MEMINFO: path.join(dir, "no-meminfo"),
  TSL_HEAVY_PRESSURE: path.join(dir, "no-pressure"),
  TSL_HEAVY_SETTLE_MS: "0",
  TSL_HEAVY_POLL_MS: "50",
  TSL_VITEST_WORKERS: "",
  TSL_VITEST_SPAWN_WORKERS: "",
  ...extra,
})
/** Not `runCommand`, which throws for every signal: heavy.mjs ends by the signal that ended its command. A run that is killed at the limit is no answer. */
const heavy = (args: string[], extra?: Record<string, string>) => {
  const result = spawnSync(process.execPath, [HEAVY, ...args], { encoding: "utf8", env: environment(extra), timeout: 25_000, killSignal: "SIGKILL" })
  if (result.error !== undefined) throw result.error
  return { status: result.status, signal: result.signal, stdout: result.stdout, stderr: result.stderr }
}
/** The number of a process that has ended. */
const gonePid = () => Number(outputOf(process.execPath, ["-p", "process.pid"]))
const start = (args: string[], extra?: Record<string, string>) => {
  const child = spawn(process.execPath, [HEAVY, ...args], { env: environment(extra), stdio: "ignore" })
  children.push(child)
  return child
}
const exited = (child: ChildProcess) => new Promise<void>((resolve) => (child.exitCode !== null || child.signalCode !== null ? resolve() : child.on("exit", () => resolve())))
const names = (prefix: string) => (existsSync(slots) ? readdirSync(slots).filter((name) => name.startsWith(prefix)).sort() : [])
/** What waits: the ticket of a full check has a name of its own (T-P6-799). */
const tickets = () => [...names("own-"), ...names("wait-")]
/** What is left in the folder of the queue, but for the note of the last answer about main: whether one is made depends on the commit that the tests are on. */
const left = () => readdirSync(slots).filter((name) => name !== "main-answer.json")
const until = (check: () => void) => vi.waitFor(check, { timeout: 20_000, interval: 20 })
const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** For a `finally`: ends the process group. A group that is gone already is no error here, which would hide the one that came first. */
const endGroup = (group: number) => {
  try {
    process.kill(-group, "SIGKILL")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error
  }
}

/** A command that logs `in <label>`, waits for the file `go-<label>`, and logs `out <label>`. */
const step = (label: string) => ["sh", "-c", `echo "in ${label}" >> "${dir}/log"; while [ ! -e "${dir}/go-${label}" ]; do sleep 0.02; done; echo "out ${label}" >> "${dir}/log"`]
const go = (label: string) => writeFileSync(path.join(dir, `go-${label}`), "")
const log = () => (existsSync(path.join(dir, "log")) ? readFileSync(path.join(dir, "log"), "utf8").trim().split("\n") : [])
/** Long enough for several polls of every waiter (50 ms each): what has not started by then is held back. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 700))

describe("the order of the queue (T-P6-376)", () => {
  it("a suite that came later starts before a waiting stress part, which starts next", async () => {
    // A stand-in for npx: logs its part, and waits for its file.
    const bin = path.join(dir, "bin")
    mkdirSync(bin)
    writeFileSync(path.join(bin, "npx"), `#!/bin/sh\necho "in $4" >> "${dir}/log"; while [ ! -e "${dir}/go-$4" ]; do sleep 0.02; done\n`)
    chmodSync(path.join(bin, "npx"), 0o755)
    const env = { PATH: `${bin}:${process.env.PATH}`, XDG_CACHE_HOME: path.join(dir, "cache"), GITHUB_ACTIONS: "true" } // no record, so no key is computed
    const front = ["--", "npx", "vitest", "run", "packages/front"]
    start(["--kind", "full", "--", ...step("full")])
    await until(() => expect(log()).toEqual(["in full"]))
    for (const name of ["slot-suite-2", "slot-suite-3"]) mkdirSync(path.join(slots, name)) // two more live runs, so one place is left
    start(["--kind", "suite", "--", ...step("held")])
    await until(() => expect(log()).toContain("in held"))
    start(["--kind", "suite", "--part", "stress", ...front], env)
    await until(() => expect(tickets()).toHaveLength(1))
    start(["--kind", "suite", "--part", "first", ...front], env)
    await until(() => expect(tickets()).toHaveLength(2))
    go("held")
    await until(() => expect(log()).toContain("in --project=!stress"))
    await settle()
    expect(log()).not.toContain("in --project=stress")
    go("--project=!stress")
    await until(() => expect(log()).toContain("in --project=stress"))
    for (const label of ["--project=stress", "full"]) go(label)
    await Promise.all(children.map(exited))
  }, 60_000)
})

describe("heavy.mjs: limits and order", () => {
  it("--train is for what a landing waits for: a gate may, a task worktree may not, and nothing of it runs (T-P6-447)", () => {
    const proc = path.join(dir, "proc")
    const below = (...by: string[]) => {
      mkdirSync(path.join(proc, "20"), { recursive: true })
      writeFileSync(path.join(proc, "20/cmdline"), by.map((word) => `${word}\0`).join(""))
      writeFileSync(path.join(proc, "20/status"), "PPid:\t1\n")
      // The shell writes its own number, and heavy.mjs then has it.
      const script = 'mkdir -p "$1/$$" && printf "PPid:\\t20\\n" > "$1/$$/status" && shift && exec "$@"'
      const result = runCommand("sh", ["-c", script, "sh", proc, process.execPath, HEAVY, "--kind", "suite", "--train", "--", "echo", "it ran"], { env: environment({ TSL_HEAVY_PROC: proc }), limitMs: 25_000 })
      return { status: result.code, stdout: result.stdout, stderr: result.stderr }
    }
    expect(below("node", "scripts/gate.mjs", "--task", "T-P6-447")).toMatchObject({ status: 0, stdout: "it ran\n" })
    const byHand = below("node", "scripts/gate.mjs", "--only", "drt-suite")
    expect(byHand, "one check by hand runs, and stands back (T-P6-703)").toMatchObject({ status: 0, stdout: "it ran\n" })
    expect(byHand.stderr).toContain("this run stands back")
    const refused = below("node", "scripts/hand-mutants.mjs", "list.json")
    expect(refused).toMatchObject({ status: 2, stdout: "" })
    expect(refused.stderr).toContain("--train is refused")
    expect(refused.stderr).toContain("Give the same command without --train")
  })

  it("four suites that stand back hold no place of a landing or of a full check (T-P6-447)", async () => {
    for (const label of ["a", "b", "c", "e"]) start(["--kind", "suite", "--", ...step(label)])
    await until(() => expect(log()).toHaveLength(4))
    start(["--kind", "suite", "--", ...step("fifth")])
    await until(() => expect(tickets()).toHaveLength(1))
    expect(heavy(["--status"]).stdout).toMatch(/waiting 1: suite \(stands back\) .*; no place beside the live runs \(full: 0, suite: 4\)/)
    start(["--kind", "suite", "--train", "--", ...step("landing")])
    start(["--kind", "full", "--", ...step("full")])
    await until(() => expect(log()).toEqual(expect.arrayContaining(["in landing", "in full"])))
    expect(log()).not.toContain("in fifth")
    for (const label of ["a", "b", "c", "e", "fifth", "landing", "full"]) go(label)
    await Promise.all(children.map(exited))
    expect(log()).toContain("out fifth")
  }, 60_000)

  it("four suites of landings run together, the fifth waits; a full check starts beside them, and holds none of them back (T-P6-799)", async () => {
    for (const label of ["a", "b", "c", "e", "d"]) {
      start(["--kind", "suite", "--train", "--", ...step(label)])
      await until(() => expect(names("slot-").length + tickets().length).toBe("abced".indexOf(label) + 1))
    }
    await until(() => expect(log().sort()).toEqual(["in a", "in b", "in c", "in e"]))
    start(["--kind", "full", "--", ...step("full")])
    await until(() => expect(log()).toContain("in full"))
    start(["--kind", "full", "--", ...step("second")])
    await until(() => expect(tickets()).toHaveLength(2))
    await settle()
    expect(log()).toHaveLength(5)
    expect(names("slot-suite-")).toHaveLength(4)
    go("a")
    await until(() => expect(log(), "beside a live full check and before one that waits").toContain("in d"))
    expect(log()).not.toContain("in second")
    for (const label of ["b", "e", "c", "d", "full", "second"]) go(label)
    await Promise.all(children.map(exited))
    expect(left()).toEqual(["gate"])
    expect(readdirSync(path.join(slots, "gate"))).toEqual([])
  }, 60_000)

  it("beside a live full check three suites run; a second full check waits; the train goes before runs that came first", async () => {
    start(["--kind", "full", "--", ...step("first")])
    await until(() => expect(log()).toEqual(["in first"]))
    start(["--kind", "full", "--", ...step("second")])
    await until(() => expect(tickets()).toHaveLength(1))
    const suites = ["suite", "suite2", "suite3"]
    for (const label of suites) start(["--kind", "suite", "--", ...step(label)])
    await until(() => expect(log()).toHaveLength(4))
    start(["--kind", "suite", "--", ...step("late")])
    await until(() => expect(tickets()).toHaveLength(2))
    start(["--kind", "full", "--train", "--", ...step("train")])
    await until(() => expect(tickets()).toHaveLength(3))
    const status = heavy(["--status"]).stdout.split("\n")
    expect(status.filter((line) => line.startsWith("slot-"))).toHaveLength(4)
    expect(status.find((line) => line.startsWith("waiting 1"))).toMatch(/^waiting 1: full \(train\) pid \d+ sh -c .*; no place beside the live runs \(full: 1, suite: 0\)$/)
    expect(status.find((line) => line.startsWith("waiting 2")), "only the head has a reason").not.toContain("no place")
    for (const label of suites) go(label)
    await until(() => expect(log()).toHaveLength(7))
    await settle()
    expect(log(), "nothing passes the waiting train").toHaveLength(7)
    go("first")
    await until(() => expect(log()).toContain("in train"))
    await settle()
    expect(log()).not.toContain("in second")
    go("train")
    await until(() => expect(log()).toContain("in second"))
    for (const label of ["second", "late"]) go(label)
    await Promise.all(children.map(exited))
  }, 60_000)

  it("many waiters that find the same free place never admit more than the limit", async () => {
    // The first runs stay until four are in (10 s at most), so a slow start on a busy machine is not read as a smaller limit.
    const fourAreIn = `n=0; until [ "$(grep -c in "${dir}/log")" -ge 4 ] || [ $n -ge 200 ]; do n=$((n+1)); sleep 0.05; done`
    const command = ["sh", "-c", `echo in >> "${dir}/log"; ${fourAreIn}; sleep 0.15; echo out >> "${dir}/log"`]
    for (let index = 0; index < 8; index++) start(["--kind", "suite", "--", ...command], { TSL_HEAVY_POLL_MS: "10" })
    await Promise.all(children.map(exited))
    let running = 0
    let peak = 0
    for (const line of log()) peak = Math.max(peak, (running += line === "in" ? 1 : -1))
    expect(log()).toHaveLength(16)
    expect(peak).toBe(4)
  }, 60_000)
})

describe("heavy.mjs: a suite of a task gives way to a landing (T-P6-662)", () => {
  /** A run in the queue that never starts. Its owner is this process. */
  const waits = (secondsAgo: number, extra: object = { train: true }) => {
    const ticket = path.join(slots, "wait-made-up")
    const next = path.join(dir, "next")
    mkdirSync(next)
    writeFileSync(path.join(next, "owner.json"), JSON.stringify({ host: os.hostname(), pid: process.pid, procStart: processStart(process.pid), kind: "suite", train: false, stress: false, low: false, ages: true, token: "made-up", startedAt: Date.now() - secondsAgo * 1000, ...extra }))
    renameSync(next, ticket)
    return () => rmSync(ticket, { recursive: true })
  }
  /** Ends with 0 after SIGTERM, as some programs do. */
  const polite = (label: string) => ["sh", "-c", `trap 'echo "told ${label}" >> "${dir}/log"; exit 0' TERM; ${step(label)[2]}`]
  const suite = (command: string[], extra: Record<string, string> = {}) => {
    const child = spawn(process.execPath, [HEAVY, "--kind", "suite", "--", ...command], { env: environment({ TSL_HEAVY_YIELD_LOOK_MS: "50", ...extra }), stdio: ["ignore", "ignore", "pipe"] })
    children.push(child)
    const said = { text: "" }
    child.stderr.on("data", (chunk) => (said.text += chunk))
    return { child, said }
  }

  it("its command ends, it waits, and then it starts again; an exit code 0 after the signal is no result", async () => {
    const { child, said } = suite(polite("task"))
    await until(() => expect(log()).toEqual(["in task"]))
    const landed = waits(61)
    await until(() => expect(log()).toEqual(["in task", "told task"]))
    await until(() => expect(tickets()).toHaveLength(2))
    expect(names("slot-")).toEqual([])
    await settle()
    expect(child.exitCode).toBeNull()
    landed()
    await until(() => expect(log()).toEqual(["in task", "told task", "in task"]))
    go("task")
    await exited(child)
    expect(child.exitCode).toBe(0)
    expect(log().at(-1)).toBe("out task")
    expect(said.text).toContain("GIVES WAY: a run of a landing, or its generator, has waited longer than 60 s")
    expect(said.text).toContain("gave way 1 time(s) so far")
  }, 60_000)

  it("a part of the net is asked to stop once something of it has begun, ends by itself, and does not start again (T-P6-749)", async () => {
    const stop = path.join(dir, "stop")
    const { child, said } = suite(polite("part"), { [STOP]: stop })
    await until(() => expect(log()).toEqual(["in part"]))
    waits(61)
    await settle()
    expect(existsSync(stop)).toBe(false)
    writeFileSync(begunOf(stop), "")
    await until(() => expect(existsSync(stop)).toBe(true))
    await settle()
    expect(log()).toEqual(["in part"])
    go("part")
    await exited(child)
    expect(child.exitCode).toBe(0)
    expect(log()).toEqual(["in part", "out part"])
    expect(said.text.match(/GIVES WAY/g)).toHaveLength(1)
    expect(said.text).toContain("This part of the net ends after what runs now")
    expect(said.text).not.toContain("gave way 1 time")
  }, 60_000)

  it("a command that does not end after SIGTERM is killed", async () => {
    suite(["sh", "-c", `trap "" TERM; ${step("deaf")[2]}`])
    await until(() => expect(log()).toEqual(["in deaf"]))
    waits(61)
    await until(() => expect(names("slot-")).toEqual([]))
    expect(log()).toEqual(["in deaf"])
  }, 60_000)

  it.each<[string, number, object, string[], Record<string, string>?]>([
    ["a landing that has waited less than 60 s", 20, { train: true }, ["suite"]],
    ["a run that no landing waits for", 600, {}, ["suite"]],
    ["a landing, when it is a full check", 600, { train: true }, ["full"]],
  ])("it goes on beside %s", async (_, seconds, ticket, [kind]) => {
    const child = spawn(process.execPath, [HEAVY, "--kind", kind!, "--", ...step("stays")], { env: environment({ TSL_HEAVY_YIELD_LOOK_MS: "50" }), stdio: "ignore" })
    children.push(child)
    await until(() => expect(log()).toEqual(["in stays"]))
    waits(seconds, ticket)
    await settle()
    go("stays")
    await exited(child)
    expect(child.exitCode).toBe(0)
    expect(log()).toEqual(["in stays", "out stays"])
  })

  it("a generator of a landing place goes on", async () => {
    mkdirSync(path.join(dir, "scripts"))
    const file = (name: string) => JSON.stringify(path.join(dir, name))
    writeFileSync(path.join(dir, "scripts/record-tsir.mjs"), `import { appendFileSync, existsSync } from "node:fs"\nappendFileSync(${file("log")}, "in maker\\n")\nsetInterval(() => existsSync(${file("go-maker")}) && process.exit(0), 20)\n`)
    const child = spawn(process.execPath, [HEAVY, "--kind", "suite", "--", "node", "scripts/record-tsir.mjs", "--all"], { cwd: dir, env: environment({ TSL_HEAVY_YIELD_LOOK_MS: "50" }), stdio: "ignore" })
    children.push(child)
    await until(() => expect(log()).toEqual(["in maker"]))
    waits(61)
    await settle()
    go("maker")
    await exited(child)
    expect(child.exitCode).toBe(0)
    expect(log()).toEqual(["in maker"])
  })

  it("a suite of a task gives way to a generator that waits, for memory for one", async () => {
    const { child } = suite(step("task"))
    await until(() => expect(log()).toEqual(["in task"]))
    const made = waits(61, { low: true, generator: true })
    await until(() => expect(tickets()).toHaveLength(2))
    await settle()
    expect(log(), "it does not start again while the generator waits").toEqual(["in task"])
    expect(names("slot-")).toEqual([])
    made()
    await until(() => expect(log()).toEqual(["in task", "in task"]))
    go("task")
    await exited(child)
    expect(child.exitCode).toBe(0)
  }, 60_000)

  it("a generator starts beside a live suite of a task on a busy processor; a second generator waits for it", async () => {
    const busy = { minIdle: 0.25, idleWindowMs: 100, readCpu: () => ({ idle: 0, total: performance.now() }), settleMs: 0, pollMs: 20 }
    const held = await acquireSlot({ dir: slots, kind: "suite", low: true, ...busy })
    await expect(acquireSlot({ dir: slots, kind: "suite", low: true, ...busy, timeoutMs: 600 })).rejects.toThrow("of the processor was idle")
    const maker = await acquireSlot({ dir: slots, kind: "suite", low: true, generator: true, ...busy, timeoutMs: 10_000 })
    await expect(acquireSlot({ dir: slots, kind: "suite", low: true, generator: true, ...busy, timeoutMs: 600 })).rejects.toThrow("in the queue")
    for (const slot of [held, maker]) slot.release()
  })

  it.each([["done", true], ["review", false], ["no task", false]])("what runs ahead of a gate says that it prepares a round when the tree has tasks and each is done: %s (T-P6-794)", async (status, prepares) => {
    const repository = path.join(dir, "repository")
    const git = (...args: string[]) => outputOf("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: repository })
    const task = (name: string, is: string) => writeFileSync(path.join(repository, ".plan/phases/P0/tasks", `${name}-x.md`), `---\nid: ${name}\nstatus: ${is}\n---\nstatus: done\n`)
    mkdirSync(path.join(repository, ".plan/phases/P0/tasks"), { recursive: true })
    git("init", "-q", "-b", "main")
    task("T-P0-01", "claimed")
    git("add", "-A")
    git("commit", "-q", "-m", "0")
    git("switch", "-q", "-c", "round")
    if (status === "no task") writeFileSync(path.join(repository, ".plan/phases/P0/notes.md"), "")
    else for (const [name, is] of [["T-P0-02", "done"], ["T-P0-03", status]] as const) task(name, is)
    git("add", "-A")
    git("commit", "-q", "-m", "1")
    const proc = path.join(dir, "proc")
    mkdirSync(path.join(proc, "20"), { recursive: true })
    writeFileSync(path.join(proc, "20/cmdline"), "node\0scripts/gate.mjs\0--prepare\0")
    writeFileSync(path.join(proc, "20/status"), "PPid:\t1\n")
    // A landing and a run that stands back are live, so it waits and its ticket can be read.
    const live = [await acquireSlot({ dir: slots, kind: "suite", train: true, low: false }), await acquireSlot({ dir: slots, kind: "suite", low: true })]
    const script = 'mkdir -p "$1/$$" && printf "PPid:\\t20\\n" > "$1/$$/status" && shift && exec "$@"'
    const child = spawn("sh", ["-c", script, "sh", proc, process.execPath, HEAVY, "--kind", "suite", "--", "true"], { cwd: repository, env: environment({ TSL_HEAVY_PROC: proc }), stdio: "ignore" })
    children.push(child)
    await until(() => expect(outputOf(process.execPath, [HEAVY, "--status"], { env: environment() })).toMatch(/^waiting 1: suite \(stands back\)/m))
    expect(outputOf(process.execPath, [HEAVY, "--status"], { env: environment() }).includes("(stands back) (prepares a round)")).toBe(prepares)
    for (const slot of live) slot.release()
    await exited(child)
    expect(child.exitCode).toBe(0)
  })

  it.each([["--train"], []])("a suite below a gate goes on, with and without --train (%s)", async (...flags) => {
    const proc = path.join(dir, "proc")
    mkdirSync(path.join(proc, "20"), { recursive: true })
    writeFileSync(path.join(proc, "20/cmdline"), "node\0scripts/gate.mjs\0")
    writeFileSync(path.join(proc, "20/status"), "PPid:\t1\n")
    const script = 'mkdir -p "$1/$$" && printf "PPid:\\t20\\n" > "$1/$$/status" && shift && exec "$@"'
    const child = spawn("sh", ["-c", script, "sh", proc, process.execPath, HEAVY, "--kind", "suite", ...flags.filter(Boolean), "--", ...step("gate")], { env: environment({ TSL_HEAVY_PROC: proc, TSL_HEAVY_YIELD_LOOK_MS: "50" }), stdio: "ignore" })
    children.push(child)
    await until(() => expect(log()).toEqual(["in gate"]))
    waits(61)
    await settle()
    go("gate")
    await exited(child)
    expect(child.exitCode).toBe(0)
    expect(log()).toEqual(["in gate", "out gate"])
  })

  it("after 30 minutes in the queue it is not ended any more", () => {
    mkdirSync(slots)
    waits(61)
    const now = Date.now()
    expect(mustGiveWay(now - LOW_YIELD_MS + 1000, slots, now)).toBe(true)
    expect(mustGiveWay(now - LOW_YIELD_MS, slots, now)).toBe(false)
  })

  it("a signal from outside ends it for good, also while it waits after it gave way", async () => {
    const { child } = suite(step("task"))
    await until(() => expect(log()).toEqual(["in task"]))
    waits(61)
    await until(() => expect(tickets()).toHaveLength(2))
    child.kill("SIGTERM")
    await exited(child)
    expect(child.exitCode).toBe(143)
    expect(tickets()).toEqual(["wait-made-up"])
    expect(log()).toEqual(["in task"])
  }, 60_000)

  it("told to end for a landing and then from outside, it does not end green, whatever its command says", async () => {
    const { child } = suite(["sh", "-c", `trap 'echo "told slow" >> "${dir}/log"; sleep 1; exit 0' TERM; ${step("slow")[2]}`])
    await until(() => expect(log()).toEqual(["in slow"]))
    waits(61)
    await until(() => expect(log()).toContain("told slow"))
    child.kill("SIGTERM")
    await exited(child)
    expect(child.exitCode).toBe(143)
  }, 60_000)

  it("a second one waits while a landing runs, and says why", async () => {
    start(["--kind", "suite", "--train", "--", ...step("landing")])
    await until(() => expect(log()).toEqual(["in landing"]))
    start(["--kind", "suite", "--", ...step("first")])
    await until(() => expect(log()).toContain("in first"))
    start(["--kind", "suite", "--", ...step("second")])
    await until(() => expect(tickets()).toHaveLength(1))
    await settle()
    expect(log()).not.toContain("in second")
    expect(heavy(["--status"]).stdout).toMatch(/waiting 1: suite \(stands back\) .*; a landing or its generator runs or waits, and beside it one run that stands back is enough/)
    go("landing")
    await until(() => expect(log()).toContain("in second"))
    for (const label of ["first", "second"]) go(label)
    await Promise.all(children.map(exited))
  }, 60_000)
})

describe("the admission gate", () => {
  it("a run that waited at the gate looks again before it starts: the places may be gone", async () => {
    const gate = await acquireSlot({ dir: path.join(slots, "gate"), slots: 1 })
    start(["--kind", "suite", "--train", "--", ...step("late")])
    await until(() => expect(readdirSync(path.join(slots, "gate")).filter((name) => name.startsWith(".tmp-"))).toHaveLength(1))
    for (const index of [0, 1, 2, 3]) mkdirSync(path.join(slots, `slot-suite-${index}`)) // no owner record: counted as live
    gate.release()
    await settle()
    expect(log()).toEqual([])
    rmSync(path.join(slots, "slot-suite-1"), { recursive: true })
    await until(() => expect(log()).toEqual(["in late"]))
    go("late")
  }, 60_000)
})

describe("heavy.mjs: the command's result", () => {
  it("passes the exit code, the arguments and the output on, and frees the slot", () => {
    const result = heavy(["--kind", "suite", "--", "sh", "-c", 'echo "$1"; exit 37', "sh", "--kind x"])
    expect(result.status).toBe(37)
    expect(result.stdout).toBe("--kind x\n")
    expect(heavy(["--kind", "full", "--", "true"]).status).toBe(0)
    expect(left()).toEqual(["gate"])
  })
  it("a full check of a commit of main leaves the time of its answer, green or red; no other run does (T-P6-799)", () => {
    const root = path.join(dir, "repository")
    mkdirSync(root)
    const git = (...args: string[]) => outputOf("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", ...args])
    git("init", "-q", "-b", "main")
    git("commit", "-q", "--allow-empty", "-m", "one")
    const note = path.join(slots, "main-answer.json")
    const noted = (kind: string, script: string) => {
      rmSync(note, { force: true })
      runCommand(process.execPath, [HEAVY, "--kind", kind, "--", "sh", "-c", script], { cwd: root, env: environment(), limitMs: 25_000 })
      return existsSync(note)
    }
    expect([noted("full", "true"), noted("full", "exit 1")]).toEqual([true, true])
    expect(Date.now() - JSON.parse(readFileSync(note, "utf8")).at).toBeLessThan(60_000)
    expect([noted("suite", "true"), noted("full", "exit 5"), noted("full", "exit 6")], "a suite, a check without room, a nested one").toEqual([false, false, false])
    expect(noted("full", "git -c user.name=t -c user.email=t@t commit -q --allow-empty -m two"), "another commit than the one that began").toBe(false)
    git("switch", "-q", "-c", "task")
    git("commit", "-q", "--allow-empty", "-m", "three")
    expect(noted("full", "true"), "a commit that is not in main").toBe(false)
  }, 60_000)
  it("ends by the signal that ended the command", () => {
    const result = heavy(["--kind", "suite", "--", "sh", "-c", "kill -KILL $$"])
    expect([result.status, result.signal]).toEqual([null, "SIGKILL"])
    expect(heavy(["--kind", "suite", "--", "sh", "-c", "kill -TERM $$"]).signal).toBe("SIGTERM")
    expect(names("slot-")).toEqual([])
  })
  it("passes SIGTERM, SIGINT and SIGHUP to the whole process group of the command, and reports its exit code", async () => {
    for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) {
      const child = start(["--kind", "suite", "--", process.execPath, "-e", `
        const { spawn } = require("node:child_process")
        const inner = spawn(process.execPath, ["-e", "process.on('${signal}', () => process.exit(5)); console.log('up'); setInterval(() => {}, 1000)"], { stdio: ["ignore", "pipe", "ignore"] })
        process.on("${signal}", () => {})
        inner.stdout.once("data", () => require("node:fs").writeFileSync(${JSON.stringify(path.join(dir, signal))}, ""))
        inner.on("exit", (code) => process.exit(code + 40))`])
      await until(() => expect(existsSync(path.join(dir, signal))).toBe(true))
      child.kill(signal)
      await exited(child)
      expect(child.exitCode, signal).toBe(45)
      expect(names("slot-")).toEqual([])
    }
  }, 60_000)
  it("a missing command exits 127, bad usage 2; neither leaves anything in the queue", () => {
    const missing = heavy(["--kind", "suite", "--", path.join(dir, "no-such-command")])
    expect(missing.status).toBe(127)
    expect(missing.stderr).toContain("cannot start")
    expect(readdirSync(slots)).toEqual(["gate"])
    for (const args of [[], ["--kind", "suite"], ["--kind", "suite", "--"], ["--kind", "other", "--", "true"], ["--", "true"], ["--kind", "suite", "--fast", "--", "true"], ["--kind", "suite", "true"]]) {
      expect(heavy(args).status, args.join(" ")).toBe(2)
    }
  })
})

describe("heavy.mjs: a killed agent does not block the queue", () => {
  it("SIGKILL of a running heavy.mjs ends its command, and the next run gets the slot only after that", async () => {
    const child = start(["--kind", "full", "--", "sh", "-c", `echo $$ > "${dir}/pid"; exec sleep 600`])
    await until(() => expect(readFileSync(path.join(dir, "pid"), "utf8")).toMatch(/^\d+\n$/))
    const pid = Number(readFileSync(path.join(dir, "pid"), "utf8"))
    await until(() => expect(JSON.parse(readFileSync(path.join(slots, "slot-full-0", "owner.json"), "utf8")).group).toBe(pid))
    child.kill("SIGKILL")
    // spawnSync blocks this process, so it cannot collect the killed child: the queue has to see through the zombie.
    const next = heavy(["--kind", "full", "--", "sh", "-c", `kill -s 0 ${pid} 2>/dev/null && echo alive || echo gone`])
    expect(next.status).toBe(0)
    expect(next.stdout).toBe("gone\n")
    expect(alive(pid)).toBe(false)
  }, 60_000)

  it("a command that ignores TERM is killed", async () => {
    const child = start(["--kind", "full", "--", "sh", "-c", `trap '' TERM; echo $$ > "${dir}/pid"; while :; do sleep 0.1; done`])
    await until(() => expect(readFileSync(path.join(dir, "pid"), "utf8")).toMatch(/^\d+\n$/))
    const pid = Number(readFileSync(path.join(dir, "pid"), "utf8"))
    await until(() => expect(JSON.parse(readFileSync(path.join(slots, "slot-full-0", "owner.json"), "utf8")).group).toBe(pid))
    child.kill("SIGKILL")
    await exited(child)
    await vi.waitFor(() => expect(alive(pid)).toBe(false), { timeout: 25_000, interval: 100 })
  }, 60_000)

  it("a slot whose owner is dead but whose command group still runs is not free", async () => {
    const group = spawn("sleep", ["600"], { detached: true, stdio: "ignore" })
    const gone = gonePid()
    const owner = { token: "t", pid: gone, host: os.hostname(), group: group.pid, groupStart: processStart(group.pid!) }
    try {
      expect(ownerProvablyDead(owner)).toBe(false)
      expect(ownerProvablyDead({ ...owner, group: undefined })).toBe(true)
      expect(ownerProvablyDead({ ...owner, groupStart: "Thu Jan  1 00:00:00 1970" }), "the group number belongs to another process").toBe(true)
    } finally {
      endGroup(group.pid!)
      await exited(group)
    }
    await until(() => expect(ownerProvablyDead(owner)).toBe(true))
  })

  it("a command group whose leader has ended keeps the slot until its last member is gone", async () => {
    // The usual state after heavy.mjs is killed: TERM ends the leader, and a child that ignores it lives on.
    const leader = spawn("sh", ["-c", "sleep 600 & read _"], { detached: true, stdio: ["pipe", "ignore", "ignore"] })
    const group = leader.pid!
    const gone = gonePid()
    const owner = { token: "t", pid: gone, host: os.hostname(), group, groupStart: processStart(group) }
    try {
      expect(owner.groupStart).not.toBe(null)
      leader.stdin!.end("\n")
      await exited(leader)
      expect(processStart(group), "the leader is gone").toBe(null)
      expect(alive(-group), "its child is not").toBe(true)
      expect(ownerProvablyDead(owner)).toBe(false)
    } finally {
      endGroup(group)
    }
    await until(() => expect(ownerProvablyDead(owner)).toBe(true))
  })

  it("the ticket of a killed waiter, or one that cannot be read, holds nobody back", async () => {
    start(["--kind", "full", "--", ...step("holder")])
    await until(() => expect(log()).toEqual(["in holder"]))
    const waiter = start(["--kind", "full", "--train", "--", ...step("never")])
    await until(() => expect(tickets()).toHaveLength(1))
    waiter.kill("SIGKILL")
    mkdirSync(path.join(slots, "wait-unreadable"))
    start(["--kind", "full", "--", ...step("next")])
    go("holder")
    await until(() => expect(log()).toContain("in next"))
    expect(tickets()).toEqual(["wait-unreadable"])
    go("next")
  }, 60_000)

  it("a waiter that is told to stop leaves the queue and never starts its command", async () => {
    start(["--kind", "full", "--", ...step("holder")])
    await until(() => expect(log()).toEqual(["in holder"]))
    const waiter = start(["--kind", "full", "--", ...step("never")])
    await until(() => expect(tickets()).toHaveLength(1))
    waiter.kill("SIGTERM")
    await exited(waiter)
    expect(waiter.exitCode).toBe(143)
    expect(tickets()).toEqual([])
    go("holder")
    await exited(children[0]!)
    expect(log()).toEqual(["in holder", "out holder"])
  }, 60_000)
})

describe("one queue for callers in different time zones", () => {
  const full = ["--kind", "full", "--"]
  const recorded = () => JSON.parse(readFileSync(path.join(slots, "slot-full-0", "owner.json"), "utf8"))

  it("a live run keeps its slot when a caller in another zone looks at the queue or wants to start", async () => {
    start([...full, ...step("first")], { TZ: "Asia/Tokyo" })
    await until(() => expect(log()).toEqual(["in first"]))
    await until(() => expect(recorded().group).toBeGreaterThan(1))
    expect(heavy(["--status"], { TZ: "America/New_York" }).stdout).toContain("\nslot-full-0: pid ")
    expect(names("slot-")).toEqual(["slot-full-0"])
    start([...full, ...step("second")], { TZ: "America/New_York" })
    await until(() => expect(tickets()).toHaveLength(1))
    await settle()
    expect(log()).toEqual(["in first"])
    go("first")
    await until(() => expect(log()).toEqual(["in first", "out first", "in second"]))
    go("second")
    await Promise.all(children.map(exited))
  }, 60_000)
  it("the command group of a killed run keeps the slot too", async () => {
    const holder = await acquireSlot({ dir: slots, kind: "full" })
    const child = start([...full, "sh", "-c", `trap '' TERM; echo > "${dir}/deaf"; while :; do sleep 0.1; done`], { TZ: "Asia/Tokyo" })
    await until(() => expect(tickets()).toHaveLength(1))
    // Start times have a resolution of 1 s: the command has to start in a later second than heavy.mjs itself.
    await new Promise((resolve) => setTimeout(resolve, 1500))
    holder.release()
    await until(() => expect(recorded().group).toBeGreaterThan(1))
    // The group is known before its shell has run a line: without its trap the TERM of the watchdog would end it.
    await until(() => expect(existsSync(path.join(dir, "deaf"))).toBe(true))
    const { group, groupStart, procStart } = recorded()
    try {
      expect(groupStart).not.toBe(procStart)
      expect(groupStart).toBe(processStart(group))
      child.kill("SIGKILL") // the watchdog sends KILL only 10 s after TERM: until then the group lives on without its owner
      await exited(child)
      heavy(["--status"], { TZ: "America/New_York" })
      expect(alive(group)).toBe(true)
      expect(names("slot-")).toEqual(["slot-full-0"])
    } finally {
      endGroup(group)
    }
  }, 60_000)
  it("ps gets a fixed locale and zone, whatever the caller has", () => {
    // A stand-in `ps`: a test with a real locale would depend on the locales installed on the machine.
    writeFileSync(path.join(dir, "ps"), '#!/bin/sh\necho "$LC_ALL $TZ"\n')
    chmodSync(path.join(dir, "ps"), 0o755)
    const script = `import { processStart } from ${JSON.stringify(pathToFileURL(path.resolve("scripts/lib/check-slots.mjs")).href)}; console.log(processStart(process.pid))`
    const env = environment({ PATH: `${dir}:${process.env.PATH ?? ""}`, LC_ALL: "fr_FR.UTF-8", TZ: "Asia/Tokyo" })
    expect(outputOf(process.execPath, ["--input-type=module", "-e", script], { env })).toBe("C UTC\n")
  })
  it("an owner whose start time cannot be read counts as alive", () => {
    writeFileSync(path.join(dir, "ps"), "#!/bin/sh\nexit 1\n")
    chmodSync(path.join(dir, "ps"), 0o755)
    const script = `import os from "node:os"; import { ownerProvablyDead } from ${JSON.stringify(pathToFileURL(path.resolve("scripts/lib/check-slots.mjs")).href)}; console.log(ownerProvablyDead({ pid: process.pid, host: os.hostname(), procStart: "Thu Jan  1 00:00:00 1970" }))`
    const env = environment({ PATH: `${dir}:${process.env.PATH ?? ""}` })
    expect(outputOf(process.execPath, ["--input-type=module", "-e", script], { env })).toBe("false\n")
  })
})

describe("the load guard", () => {
  it("heavy.mjs reads the guard: a run above the limit waits", async () => {
    const child = start(["--kind", "suite", "--", ...step("held")], { TSL_HEAVY_MAX_LOAD: "0" })
    await until(() => expect(tickets()).toHaveLength(1))
    await settle()
    expect(log()).toEqual([])
    child.kill("SIGTERM")
    await exited(child)
  })
  it("heavy.mjs leaves time between two starts", async () => {
    start(["--kind", "suite", "--", ...step("one")])
    await until(() => expect(log()).toEqual(["in one"]))
    const second = start(["--kind", "suite", "--", ...step("two")], { TSL_HEAVY_SETTLE_MS: "600000" })
    await until(() => expect(tickets()).toHaveLength(1))
    await settle()
    expect(log()).toEqual(["in one"])
    second.kill("SIGTERM")
    go("one")
    await Promise.all(children.map(exited))
  })
  it("the guard cannot be changed for the shared queue", async () => {
    // XDG_STATE_HOME moves the default directory; "x" would be a usage error (exit 2) if it were read.
    const shared = { TSL_SLOT_DIR: "", XDG_STATE_HOME: dir, TSL_HEAVY_MAX_LOAD: "x", TSL_HEAVY_MIN_IDLE: "x", TSL_HEAVY_IDLE_WINDOW_MS: "x", TSL_HEAVY_MEMORY_WAIT_MS: "x" }
    expect(heavy(["--kind", "suite", "--", "true"], { TSL_HEAVY_MAX_LOAD: "x" }).status).toBe(2)
    slots = path.join(dir, "tsl-check-slots")
    const child = start(["--kind", "suite", "--", ...step("shared")], shared)
    await until(() => expect(names("slot-").length + tickets().length).toBe(1))
    child.kill("SIGTERM")
    await exited(child)
    expect(child.exitCode).not.toBe(2)
  })
})

describe("the idle guard (T-P6-136)", () => {
  it("heavy.mjs leaves the pause of its guard: 45 s after a start, the idle guard lets a run start and the load guard does not", async () => {
    mkdirSync(path.join(slots, "slot-suite-0"), { recursive: true })
    writeFileSync(path.join(slots, "slot-suite-0", "owner.json"), JSON.stringify({ token: "live", pid: process.pid, host: os.hostname(), admittedAt: Date.now() - 45_000 }))
    const child = spawn(process.execPath, [HEAVY, "--kind", "suite", "--", "true"], { env: environment({ TSL_HEAVY_SETTLE_MS: "" }), stdio: ["ignore", "ignore", "pipe"] })
    children.push(child)
    let stderr = ""
    child.stderr.on("data", (chunk) => (stderr += chunk))
    await until(() => expect(stderr).toMatch(/the previous run started less than 60 s ago/))
    child.kill("SIGTERM")
    await exited(child)
    const idle = heavy(["--kind", "suite", "--", "true"], { TSL_HEAVY_SETTLE_MS: "", TSL_HEAVY_MAX_LOAD: "", TSL_HEAVY_MIN_IDLE: "0", TSL_HEAVY_IDLE_WINDOW_MS: "100" })
    expect([idle.status, idle.stderr]).toEqual([0, expect.stringMatching(/slot-low-suite-0 after [0-5] s/)])
  }, 60_000)
  it("heavy.mjs counts what a group of low weight uses, and says so", async () => {
    const slice = path.join(dir, "slice")
    mkdirSync(path.join(slice, "low.scope"), { recursive: true })
    writeFileSync(path.join(slice, "low.scope", "cpu.weight"), "5\n")
    // More than any machine does: the group used every processor all the time, so 100/105 of what it used and of what was idle is there for a run.
    let used = 0
    const use = () => writeFileSync(path.join(slice, "low.scope", "cpu.stat"), `usage_usec ${(used += 1e12)}\n`)
    use()
    const timer = setInterval(use, 20)
    try {
      // Every run that looks at the processor stands back, and gets nothing from the others (T-P6-799): this is for who reads it.
      const script = [HEAVY, "--status"]
      const result = await new Promise<string>((resolve) => {
        const child = spawn(process.execPath, script, { env: environment({ TSL_HEAVY_MAX_LOAD: "", TSL_HEAVY_SLICE: slice }), stdio: ["ignore", "pipe", "ignore"] })
        children.push(child)
        let out = ""
        child.stdout.on("data", (chunk) => (out += chunk)).on("end", () => resolve(out))
      })
      expect(result).toMatch(/ % of the processor idle and [1-9]\d*\.\d % used by runs of low weight that give way over the last/)
    } finally {
      clearInterval(timer)
    }
  }, 60_000)
  it("a run takes the measurement that the run before it kept, a landing starts without one, and both have their memory (T-P6-656, T-P6-703)", async () => {
    const window = { TSL_HEAVY_MAX_LOAD: "", TSL_HEAVY_MIN_IDLE: "0", TSL_HEAVY_IDLE_WINDOW_MS: "10000" }
    const task = spawn(process.execPath, [HEAVY, "--kind", "suite", "--", ...step("task")], { env: environment(window), stdio: ["ignore", "ignore", "pipe"] })
    children.push(task)
    let stderr = ""
    task.stderr.on("data", (chunk) => (stderr += chunk))
    const readings = () => (existsSync(path.join(slots, "cpu-readings.json")) ? JSON.parse(readFileSync(path.join(slots, "cpu-readings.json"), "utf8")).map(({ at }: { at: number }) => at) : [])
    // Of its wait and of the time its command runs: the oldest is a window old, and the newest came after the start.
    await until(() => expect(log()).toEqual(["in task"]))
    const started = Date.now()
    await until(() => expect(readings().at(-1)).toBeGreaterThan(started))
    expect(stderr).toMatch(/slot-low-suite-0 after \d\d s/)
    writeFileSync(path.join(dir, "meminfo"), "MemAvailable: 41943040 kB\n")
    const full = heavy(["--kind", "full", "--", "true"], { ...window, TSL_HEAVY_MIN_IDLE: "1.01", TSL_HEAVY_MEMINFO: path.join(dir, "meminfo") })
    expect([full.status, full.stderr], "nor does a full check (T-P6-799)").toEqual([0, expect.stringMatching(/slot-full-0 after [0-2] s \(40\.0 GiB of memory available/)])
    const landing = heavy(["--kind", "suite", "--train", "--", "true"], { ...window, TSL_HEAVY_MIN_IDLE: "1.01", TSL_HEAVY_MEMINFO: path.join(dir, "meminfo") })
    expect([landing.status, landing.stderr]).toEqual([0, expect.stringMatching(/slot-suite-0 after [0-2] s \(40\.0 GiB of memory available/)])
    go("task")
    await exited(task)
  }, 60_000)
  it("heavy.mjs uses it unless TSL_HEAVY_MAX_LOAD is set, and prints what it read", async () => {
    const idle = { TSL_HEAVY_MAX_LOAD: "", TSL_HEAVY_IDLE_WINDOW_MS: "100" }
    const started = heavy(["--kind", "suite", "--", "true"], { ...idle, TSL_HEAVY_MIN_IDLE: "0" })
    expect([started.status, started.stderr]).toEqual([0, expect.stringMatching(/slot-low-suite-0 after \d+ s \([\d.]+ % of the processor was idle over the last \d+ s\), load /)])
    expect(heavy(["--kind", "suite", "--", "true"]).stderr).toMatch(/after \d+ s \(the 1-minute load is [\d.]+\)/)
    expect(heavy(["--status"], { TSL_HEAVY_MAX_LOAD: "" }).stdout).toMatch(/, [\d.]+ % of the processor idle and 0\.0 % used by runs of low weight that give way over the last 2 s \(a run starts at 25 % or more over 20 s\), 1-minute load [\d.]+, /)
    const knobs = { TSL_HEAVY_MAX_LOAD: "", TSL_HEAVY_MIN_IDLE: "0.5", TSL_HEAVY_IDLE_WINDOW_MS: "5000" }
    expect(heavy(["--status"], knobs).stdout).toContain("(a run starts at 50 % or more over 5 s)")
    expect(heavy(["--status"], { TSL_HEAVY_MAX_LOAD: "7" }).stdout).toMatch(/, 1-minute load [\d.]+ \(a run starts at 7 or less\)\n/)
    expect(heavy(["--status"], { TSL_HEAVY_MAX_LOAD: "0" }).stdout, "a limit of 0 is a limit").toContain("(a run starts at 0 or less)")
    const first = start(["--kind", "suite", "--", ...step("first")], idle)
    await until(() => expect(log()).toEqual(["in first"]))
    const child = start(["--kind", "suite", "--", ...step("held")], { ...idle, TSL_HEAVY_MIN_IDLE: "1.01" })
    await until(() => expect(tickets()).toHaveLength(1))
    await settle()
    expect(log()).toEqual(["in first"])
    child.kill("SIGTERM")
    await exited(child)
    go("first")
    await exited(first)
  }, 60_000)
})

describe("the memory guard (T-P6-157)", () => {
  describe("heavy.mjs", () => {
    const guard = { TSL_HEAVY_MAX_LOAD: "", TSL_HEAVY_MIN_IDLE: "0", TSL_HEAVY_IDLE_WINDOW_MS: "100" }
    /** The environment of a machine with `free` GiB of memory available. */
    const machine = (free: number) => {
      const file = path.join(dir, `meminfo-${free}`)
      writeFileSync(file, `MemAvailable: ${free * 1024 ** 2} kB\n`)
      return { ...guard, TSL_HEAVY_MEMINFO: file }
    }
    const { full, suite } = START_MEMORY

    it("each kind waits for its own memory, and --status prints the reading, the bounds and why the head waits", async () => {
      const little = machine(full - 1)
      expect(suite).toBeLessThan(full - 1)
      const started = heavy(["--kind", "suite", "--", "true"], little)
      expect([started.status, started.stderr]).toEqual([0, expect.stringContaining(`, ${full - 1}.0 GiB of memory available), load `)])
      const child = start(["--kind", "full", "--", ...step("full")], little)
      const because = (free: number, bound: number) => ` in ${process.cwd()}; ${free}.0 GiB of memory available, below ${bound}.0 GiB (it waits 15 min for that at most)`
      const waiting = () => heavy(["--status"], little).stdout.trimEnd().split("\n").slice(1)
      await until(() => expect(waiting()).toEqual([expect.stringContaining(because(full - 1, full))]))
      expect(heavy(["--status"], little).stdout).toContain(` that give way over the last 2 s (a run starts at 0 % or more over 0.1 s), 1-minute load `)
      expect(heavy(["--status"], little).stdout.split("\n")[0]).toMatch(new RegExp(`, ${full - 1}\\.0 GiB of memory available \\(a full check starts at ${full} or more, a suite at ${suite}, and ${MEMORY_PER_LIVE_SUITE} more for each live suite\\), memory pressure cannot be read$`))
      // A train goes to the head, and the full check still is the first of its own sort.
      const train = start(["--kind", "suite", "--train", "--", ...step("train")], machine(suite - 1))
      await until(() => expect(waiting()).toEqual([expect.stringContaining(because(suite - 1, suite)), expect.stringContaining(because(full - 1, full))]))
      expect(log()).toEqual([])
      for (const run of [child, train]) run.kill("SIGTERM")
      await Promise.all([child, train].map(exited))
    }, 60_000)
    it("a suite needs more beside a live one (T-P6-433)", async () => {
      start(["--kind", "suite", "--", ...step("live")], machine(suite))
      await until(() => expect(log()).toEqual(["in live"]))
      const child = start(["--kind", "suite", "--", ...step("next")], machine(suite))
      await until(() => expect(heavy(["--status"], guard).stdout).toContain(`; ${suite}.0 GiB of memory available, below ${(suite + MEMORY_PER_LIVE_SUITE).toFixed(1)} GiB (it waits`))
      child.kill("SIGTERM")
      await exited(child)
      go("live")
    }, 60_000)
    it("a full check that starts with its memory short says so in a line of its own, with the amount; no other start does (T-P6-799)", () => {
      const line = (free: number, kind = "full") => heavy(["--kind", kind, "--", "true"], { ...machine(free), TSL_HEAVY_MEMORY_WAIT_MS: "60" }).stderr.split("\n").filter((said) => said.includes("MEMORY SHORT"))
      expect(line(full - 1)).toEqual([`heavy: MEMORY SHORT: this full check starts all the same after its longest wait, with ${full - 1}.0 GiB of memory available, below ${full}.0 GiB`])
      expect([line(full), line(1, "suite")]).toEqual([[], []])
    })
    it("starts after the longest wait, and prints what it lacked", () => {
      const waited = heavy(["--kind", "suite", "--", "true"], { ...machine(1), TSL_HEAVY_MEMORY_WAIT_MS: "60" })
      expect([waited.status, waited.stderr]).toEqual([0, expect.stringMatching(/ was idle over the last \d+ s, 1\.0 GiB of memory available, below \d+\.0 GiB after a wait of 0\.001 min\), load /)])
    })
    it("the memory file cannot be changed for the shared queue", () => {
      const file = { TSL_HEAVY_MEMINFO: path.join(dir, "no-such-file") }
      expect(heavy(["--status"], { ...guard, ...file }).stdout).toMatch(/, memory cannot be read, memory pressure cannot be read\n$/)
      const shared = heavy(["--status"], { ...guard, ...file, TSL_SLOT_DIR: "", XDG_STATE_HOME: dir }).stdout
      expect(shared.includes("memory cannot be read")).toBe(readAvailableMemory() === null)
    })
  })
})

describe("the memory pressure (T-P6-282)", () => {
  it("without a reader of its own a run reads the pressure of the machine", async () => {
    const slot = await acquireSlot({ dir: slots, kind: "suite", maxLoad: Number.POSITIVE_INFINITY, settleMs: 0, pollMs: 20, maxPressure: 1 })
    expect(slot.measure!.includes("of the last minute lost to waits for memory")).toBe(readMemoryPressure() !== null)
    slot.release()
  })
  it.runIf(readMemoryPressure() !== null)("reads the pressure of the memory where no file is named", async () => {
    // The kernel changes the average every 2 s, so two readings of one moment agree at the latest when they are taken again.
    await until(() => expect(readMemoryPressure()).toBe(readMemoryPressure("/proc/pressure/memory")))
  })
  describe("heavy.mjs", () => {
    /** The environment of a machine with an idle processor and enough memory that loses `percentage` of its time to waits for memory. */
    const machine = (percentage: number) => {
      const [meminfo, pressure] = ["meminfo", `pressure-${percentage}`].map((name) => path.join(dir, name)) as [string, string]
      writeFileSync(meminfo, `MemAvailable: ${START_MEMORY.full * 1024 ** 2} kB\n`)
      writeFileSync(pressure, `some avg10=99.00 avg60=99.00 avg300=99.00 total=1\nfull avg10=0.00 avg60=${percentage.toFixed(2)} avg300=0.00 total=1\n`)
      return { TSL_HEAVY_MAX_LOAD: "", TSL_HEAVY_MIN_IDLE: "0", TSL_HEAVY_IDLE_WINDOW_MS: "100", TSL_HEAVY_MEMINFO: meminfo, TSL_HEAVY_PRESSURE: pressure }
    }
    const bound = MAX_START_PRESSURE * 100

    it.each(["full", "suite"])("a %s waits while the machine waits for its swap, and --status prints the reading, the bound and why", async (kind) => {
      const swapping = machine(bound + 1)
      const child = start(["--kind", kind, "--", ...step("held")], swapping)
      const lost = `${(bound + 1).toFixed(1)} % of the last minute lost to waits for memory`
      const status = () => heavy(["--status"], swapping).stdout.trimEnd().split("\n")
      await until(() => expect(status()[1]).toMatch(new RegExp(`; ${lost}, above ${bound.toFixed(1)} % \\(it waits 15 min for that at most\\)$`)))
      expect(status()[0]).toMatch(new RegExp(` GiB of memory available \\(.*\\), ${lost} \\(a run starts at ${bound} % or less\\)$`))
      expect(log()).toEqual([])
      child.kill("SIGTERM")
      await exited(child)
      const calm = heavy(["--kind", kind, "--", "true"], machine(bound))
      expect([calm.status, calm.stderr]).toEqual([0, expect.stringContaining(` GiB of memory available, ${bound.toFixed(1)} % of the last minute lost to waits for memory), load `)])
    }, 60_000)
    it("the pressure file cannot be changed for the shared queue", () => {
      const other = { ...machine(1), TSL_HEAVY_PRESSURE: path.join(dir, "no-such-file") }
      expect(heavy(["--status"], other).stdout).toMatch(/, memory pressure cannot be read\n$/)
      const shared = heavy(["--status"], { ...other, TSL_SLOT_DIR: "", XDG_STATE_HOME: dir }).stdout
      expect(shared.includes("memory pressure cannot be read")).toBe(readMemoryPressure() === null)
    })
  })
})

describe("heavy.mjs and run-check.mjs", () => {
  const node = process.execPath

  it("a nested heavy run is refused with exit 6, from heavy.mjs and from a running check", () => {
    const nested = heavy(["--kind", "suite", "--", node, HEAVY, "--kind", "suite", "--", "true"])
    expect(nested.status).toBe(6)
    expect(nested.stderr).toContain("refusing a nested heavy run: this process already runs under slot-low-suite-0")
    expect(heavy(["--kind", "suite", "--", "true"], { TSL_CHECK_SLOT_HELD: String(process.pid) }).status).toBe(6)
  })
  it("the token counts only for a live slot of the directory in force", async () => {
    const slot = await acquireSlot({ dir: slots, kind: "full" })
    expect(heldAdmission({ TSL_SLOT_DIR: slots, TSL_HEAVY_TOKEN: slot.token })).toEqual({ name: "slot-full-0", kind: "full", pid: process.pid })
    expect(heldAdmission({ TSL_SLOT_DIR: path.join(dir, "other"), TSL_HEAVY_TOKEN: slot.token })).toBe(null)
    expect(heldAdmission({ TSL_SLOT_DIR: slots, TSL_HEAVY_TOKEN: "other" })).toBe(null)
    expect(heldAdmission({ TSL_SLOT_DIR: slots })).toBe(null)
    slot.release()
    expect(heldAdmission({ TSL_SLOT_DIR: slots, TSL_HEAVY_TOKEN: slot.token })).toBe(null)
    const gone = gonePid()
    mkdirSync(path.join(slots, "slot-full-0"))
    writeFileSync(path.join(slots, "slot-full-0/owner.json"), JSON.stringify({ token: "dead", pid: gone, host: os.hostname(), kind: "full" }))
    expect(heldAdmission({ TSL_SLOT_DIR: slots, TSL_HEAVY_TOKEN: "dead" }), "the run that held it is dead").toBe(null)
  })

  /** A root with no fixture, a fake lake, and one heavy check step that records the slots and stops the run (exit 9) before vitest. */
  const checkRoot = () => {
    const root = path.join(dir, "root")
    mkdirSync(path.join(root, "fixtures/apps"), { recursive: true })
    mkdirSync(path.join(root, "scripts/check-steps"), { recursive: true })
    const lake = path.join(dir, "lake")
    writeFileSync(lake, "#!/bin/sh\nexit 0\n")
    chmodSync(lake, 0o755)
    // The fixed chain runs `node <file>`; a shim that exits 0 stands for it.
    mkdirSync(path.join(dir, "bin"))
    writeFileSync(path.join(dir, "bin/node"), "#!/bin/sh\nexit 0\n")
    chmodSync(path.join(dir, "bin/node"), 0o755)
    writeFileSync(
      path.join(root, "scripts/check-steps/90-record.mjs"),
      `import { readdirSync } from "node:fs"
export const title = "record the slots"
export const run = () => {
  console.log("SLOTS " + readdirSync(process.env.TSL_SLOT_DIR).filter((name) => name.startsWith("slot-")).join(","))
  console.log("WORKERS " + process.env.TSL_VITEST_WORKERS)
  return 9
}
`,
    )
    return { cwd: root, env: environment({ TSL_LAKE: lake, TSL_MIN_FREE_GB: "0", TSL_CHECK_PROFILE: "ci", PATH: `${path.join(dir, "bin")}:${process.env.PATH ?? ""}` }) }
  }
  const run = (args: string[]) => {
    const result = runCommand(node, args, { ...checkRoot(), limitMs: 50_000 })
    return { status: result.code, out: `${result.stdout}${result.stderr}` }
  }

  it("a full check outside heavy.mjs takes the same full slot by itself, with the same workers", () => {
    const result = run([RUN_CHECK])
    expect(result.status, result.out).toBe(9)
    expect(result.out).toContain("SLOTS slot-full-0\n")
    expect(result.out).toContain(`WORKERS ${testWorkers("full")}\n`)
    expect(names("slot-")).toEqual([])
  }, 60_000)
  it("a full check under heavy.mjs uses the slot that is held, once", () => {
    const result = run([HEAVY, "--kind", "full", "--", node, RUN_CHECK])
    expect(result.status, result.out).toBe(9)
    expect(result.out).toContain("SLOTS slot-full-0\n")
    expect(result.out).toMatch(/heavy phase runs in slot-full-0 of .*, held by heavy\.mjs \(pid \d+\)/)
  }, 60_000)
  it("a full check is refused in a suite slot, before any step", () => {
    const result = run([HEAVY, "--kind", "suite", "--", node, RUN_CHECK])
    expect(result.status).toBe(6)
    expect(result.out).toContain("refusing to run the full check in slot-low-suite-0")
    expect(result.out).not.toContain("STEP ")
  }, 60_000)
})

describe("vitest workers of an admitted run", () => {
  it("is a share of the cores, never below 4, and never above what the caller asked for", () => {
    expect(testWorkers("full", 32)).toBeGreaterThanOrEqual(testWorkers("suite", 32))
    expect(testWorkers("full", 32) + testWorkers("suite", 32)).toBeLessThanOrEqual(24)
    expect(3 * testWorkers("suite", 32)).toBeLessThanOrEqual(24)
    expect([testWorkers("full", 4), testWorkers("suite", 4)]).toEqual([4, 4])
    expect(testWorkers("full", 10)).toBeLessThanOrEqual(5)
    expect([testWorkers("full", 32, "2"), testWorkers("full", 32, "99"), testWorkers("full", 32, ""), testWorkers("full", 32, "x")]).toEqual([2, testWorkers("full", 32), testWorkers("full", 32), testWorkers("full", 32)])
  })
  it("a wide suite has eight files at a time, a quarter of the cores, and only one that a landing waits for may be wide (T-P6-703)", () => {
    expect([32, 24, 8].map((cores) => testWorkers("suite", cores, undefined, true))).toEqual([8, 6, 4])
    expect(testWorkers("suite", 32, "3", true), "a smaller number of the caller").toBe(3)
    const env: Record<string, string | undefined> = { TSL_VITEST_SPAWN_WORKERS: "99" }
    expect(capTestWorkers(env, "suite", 32, true)).toBe(8)
    expect(env).toEqual({ TSL_VITEST_WORKERS: "8", TSL_VITEST_SPAWN_WORKERS: "8" })
    const command = ["--", "sh", "-c", 'echo "$TSL_VITEST_WORKERS"']
    expect(heavy(["--kind", "suite", "--train", "--wide", ...command], { TSL_VITEST_WORKERS: "" }).stdout).toBe(`${testWorkers("suite", undefined, undefined, true)}\n`)
    for (const flags of [["suite", "--wide"], ["full", "--train", "--wide"]]) expect(heavy(["--kind", ...flags, ...command]).status, flags.join(" ")).toBe(2)
  })
  it("the script tests of a landing have as many files at a time as a wide suite, those of a run by hand four (T-P6-719)", () => {
    expect([32, 24, 8].map((cores) => testFilesAtATime(true, undefined, cores))).toEqual([8, 6, 4])
    expect(testFilesAtATime(false, undefined, 32)).toBe(4)
    expect([testFilesAtATime(true, "3", 32), testFilesAtATime(false, "6", 32)], "what the caller asked for").toEqual([3, 6])
  })
  it("caps both worker knobs of vitest.config.ts", () => {
    const env: Record<string, string | undefined> = { TSL_VITEST_SPAWN_WORKERS: "99" }
    const workers = capTestWorkers(env, "suite", 32)
    expect(env).toEqual({ TSL_VITEST_WORKERS: String(workers), TSL_VITEST_SPAWN_WORKERS: String(workers) })
    const unset = { TSL_VITEST_WORKERS: "3" }
    capTestWorkers(unset, "suite", 32)
    expect(unset).toEqual({ TSL_VITEST_WORKERS: "3" })
    expect(heavy(["--kind", "suite", "--", "sh", "-c", 'echo "$TSL_VITEST_WORKERS"'], { TSL_VITEST_WORKERS: "99" }).stdout).toBe(`${testWorkers("suite")}\n`)
  })
  it("vitest.config.ts runs the count an admitted full check is given", () => {
    const script = `const { default: config } = await import(${JSON.stringify(pathToFileURL(path.resolve("vitest.config.ts")).href)})
      console.log(JSON.stringify(Object.fromEntries(config.test.projects.map(({ test }) => [test.name, test.maxWorkers]))))`
    const workers = testWorkers("full", 32)
    const env = environment({ TSL_VITEST_WORKERS: String(workers), TSL_VITEST_SERIAL: "" })
    expect(JSON.parse(outputOf(process.execPath, ["--input-type=module", "-e", script], { env }))).toEqual({ gherkin: 1, spawning: workers, stress: workers, unit: workers })
  })
  it("no two projects of one group have different worker counts, which vitest refuses, also when the spawning files have their own", () => {
    const script = `const { default: config } = await import(${JSON.stringify(pathToFileURL(path.resolve("vitest.config.ts")).href)})
      console.log(JSON.stringify(config.test.projects.map(({ test }) => [test.name, test.sequence.groupOrder, test.maxWorkers])))`
    const env = environment({ TSL_VITEST_WORKERS: "8", TSL_VITEST_SPAWN_WORKERS: "4", TSL_VITEST_SERIAL: "" })
    expect(JSON.parse(outputOf(process.execPath, ["--input-type=module", "-e", script], { env }))).toEqual([["spawning", 0, 4], ["stress", 1, 8], ["unit", 1, 8], ["gherkin", 2, 1]])
  })
})
