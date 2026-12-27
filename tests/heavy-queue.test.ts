import { type ChildProcess, spawn, spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { acquireSlot, arrange, capTestWorkers, defaultSlotDir, heldAdmission, idleMeter, idleShare, MAX_START_PRESSURE, memoryMeter, nextInQueue, ownerProvablyDead, processStart, readAvailableMemory, readCpuTimes, readMemoryPressure, SlotTimeoutError, START_MEMORY, STRESS_YIELD_MS, testWorkers } from "../scripts/lib/check-slots.mjs"

/** The heavy-run queue (T-P6-115): `scripts/heavy.mjs` over scripts/lib/check-slots.mjs, with real processes and a private slot directory. */

const HEAVY = path.resolve("scripts/heavy.mjs")
const RUN_CHECK = path.resolve("scripts/run-check.mjs")

let dir: string
let slots: string
const children: ChildProcess[] = []

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "tsl-heavy-test-"))
  slots = path.join(dir, "slots")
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
const heavy = (args: string[], extra?: Record<string, string>) => {
  const result = spawnSync(process.execPath, [HEAVY, ...args], { encoding: "utf8", env: environment(extra), timeout: 25_000 })
  return { status: result.status, signal: result.signal, stdout: result.stdout, stderr: result.stderr }
}
const start = (args: string[], extra?: Record<string, string>) => {
  const child = spawn(process.execPath, [HEAVY, ...args], { env: environment(extra), stdio: "ignore" })
  children.push(child)
  return child
}
const exited = (child: ChildProcess) => new Promise<void>((resolve) => (child.exitCode !== null || child.signalCode !== null ? resolve() : child.on("exit", () => resolve())))
const names = (prefix: string) => (existsSync(slots) ? readdirSync(slots).filter((name) => name.startsWith(prefix)).sort() : [])
const until = (check: () => void) => vi.waitFor(check, { timeout: 20_000, interval: 20 })
const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** A command that logs `in <label>`, waits for the file `go-<label>`, and logs `out <label>`. */
const step = (label: string) => ["sh", "-c", `echo "in ${label}" >> "${dir}/log"; while [ ! -e "${dir}/go-${label}" ]; do sleep 0.02; done; echo "out ${label}" >> "${dir}/log"`]
const go = (label: string) => writeFileSync(path.join(dir, `go-${label}`), "")
const log = () => (existsSync(path.join(dir, "log")) ? readFileSync(path.join(dir, "log"), "utf8").trim().split("\n") : [])
/** Long enough for several polls of every waiter (50 ms each): what has not started by then is held back. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 700))

/** Why the one waiting run of a test waits, from its ticket; "started" when no ticket is left. */
const reason = () => {
  const ticket = names("wait-").find((name) => name !== "wait-train")
  return ticket === undefined ? "started" : String(JSON.parse(readFileSync(path.join(slots, ticket, "owner.json"), "utf8")).waitsFor)
}
/**
 * Asserts that a run does not start, and that `expected` is why (T-P6-193). The guard can name a reason only once its window is full, and how long
 * that takes depends on the machine: a run with a time limit of 500 ms ended, on a busy one, while it was still measuring. So the run gets no
 * limit. This waits until its ticket holds the reason, and fails at once if the run starts. `begin` passes one of the run's readers through
 * `stoppable`, which then ends the run.
 */
const heldBackBy = async (expected: RegExp, begin: (stoppable: <A>(read: () => A) => () => A) => Promise<{ readonly name: string; release(): void }>) => {
  const end = "the test has seen the reason"
  let seen = false
  const run = begin((read) => () => {
    if (seen) throw new Error(end)
    return read()
  })
  const started = run.then((slot) => {
    slot.release()
    throw new Error(`the run started in ${slot.name}; it had to wait: ${expected}`)
  })
  await Promise.race([until(() => expect(reason()).toMatch(expected)), started])
  seen = true
  await expect(started).rejects.toThrow(end)
}

describe("which run is next", () => {
  type Run = { kind: string; train?: boolean; token: string }
  const full: Run = { kind: "full", token: "full" }
  const suite: Run = { kind: "suite", token: "suite" }
  const train: Run = { kind: "full", train: true, token: "train" }
  const next = (live: string[], waiting: Run[]) => nextInQueue(live, waiting)?.token ?? null

  it("one full check, three suites, one suite beside a live full check", () => {
    expect(next([], [])).toBe(null)
    expect(next([], [full])).toBe("full")
    expect(next(["full"], [full])).toBe(null)
    expect(next(["suite", "suite"], [suite])).toBe("suite")
    expect(next(["suite", "suite", "suite"], [suite])).toBe(null)
    expect(next(["full"], [suite])).toBe("suite")
    expect(next(["full", "suite"], [suite])).toBe(null)
  })
  it("a full check starts beside at most one live suite", () => {
    expect(next(["suite"], [full])).toBe("full")
    expect(next(["suite", "suite"], [full])).toBe(null)
  })
  it("suites do not pass a full check that waits for suites, so a stream of suites cannot starve it", () => {
    expect(next(["suite", "suite"], [full, suite])).toBe(null)
  })
  it("a suite passes a second full check while the first one runs, and never a waiting train", () => {
    expect(next(["full"], [full, suite])).toBe("suite")
    expect(next(["full", "suite"], [full, suite])).toBe(null)
    expect(next(["full"], [train, suite])).toBe(null)
    expect(next(["suite", "suite", "suite"], [suite, full])).toBe(null)
  })
})

describe("the order of the queue (T-P6-376)", () => {
  const NOW = 10_000_000_000
  const ticket = (token: string, minutesAgo: number, extra: object = {}) => ({ token, kind: "suite", train: false, stress: false, startedAt: NOW - minutesAgo * 60_000, ...extra })
  const order = (...tickets: { token: string }[]) => arrange(tickets, NOW).map((run) => run.token)

  it("trains, then arrival, then the stress parts by arrival", () => {
    expect(order(ticket("late", 1), ticket("stress2", 8, { stress: true }), ticket("stress1", 9, { stress: true }), ticket("full", 2, { kind: "full" }), ticket("train", 0, { kind: "full", train: true }))).toEqual(["train", "full", "late", "stress1", "stress2"])
  })
  it("a stress part that has waited long enough has its place by arrival, so nothing starves it", () => {
    const minutes = STRESS_YIELD_MS / 60_000
    expect(order(ticket("early", minutes + 1), ticket("stress", minutes, { stress: true }), ticket("late", minutes - 1))).toEqual(["early", "stress", "late"])
    expect(order(ticket("stress", minutes - 1, { stress: true }), ticket("late", 1))).toEqual(["late", "stress"])
  })
  it("goes by arrival while a waiter does not know the rule: two orders at one time would let two runs wait for each other", () => {
    expect(order(ticket("stress", 9, { stress: true }), ticket("old", 5, { stress: undefined }), ticket("late", 1))).toEqual(["stress", "old", "late"])
  })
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
    start(["--kind", "suite", "--", ...step("held")])
    await until(() => expect(log()).toContain("in held"))
    start(["--kind", "suite", "--part", "stress", ...front], env)
    await until(() => expect(names("wait-")).toHaveLength(1))
    start(["--kind", "suite", "--part", "first", ...front], env)
    await until(() => expect(names("wait-")).toHaveLength(2))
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
  it("three suites run together, the fourth waits; a full check waits for all but one", async () => {
    for (const label of ["a", "b", "c", "d"]) {
      start(["--kind", "suite", "--", ...step(label)])
      await until(() => expect(names("slot-").length + names("wait-").length).toBe("abcd".indexOf(label) + 1))
    }
    await until(() => expect(log().sort()).toEqual(["in a", "in b", "in c"]))
    start(["--kind", "full", "--", ...step("full")])
    await until(() => expect(names("wait-")).toHaveLength(2))
    await settle()
    expect(log()).toHaveLength(3)
    expect(names("slot-suite-")).toHaveLength(3)
    go("a")
    await until(() => expect(log()).toContain("in d"))
    go("b")
    await until(() => expect(log()).toContain("out b"))
    await settle()
    expect(log()).not.toContain("in full")
    go("c")
    await until(() => expect(log()).toContain("in full"))
    expect(log()).not.toContain("out d")
    for (const label of ["d", "full"]) go(label)
    await Promise.all(children.map(exited))
    expect(readdirSync(slots)).toEqual(["gate"])
    expect(readdirSync(path.join(slots, "gate"))).toEqual([])
  }, 60_000)

  it("beside a live full check one suite runs; a second full check waits; the train goes before runs that came first", async () => {
    start(["--kind", "full", "--", ...step("first")])
    await until(() => expect(log()).toEqual(["in first"]))
    start(["--kind", "full", "--", ...step("second")])
    await until(() => expect(names("wait-")).toHaveLength(1))
    start(["--kind", "suite", "--", ...step("suite")])
    await until(() => expect(log()).toContain("in suite"))
    start(["--kind", "suite", "--", ...step("late")])
    await until(() => expect(names("wait-")).toHaveLength(2))
    start(["--kind", "full", "--train", "--", ...step("train")])
    await until(() => expect(names("wait-")).toHaveLength(3))
    const status = heavy(["--status"]).stdout.split("\n")
    expect(status.filter((line) => line.startsWith("slot-"))).toHaveLength(2)
    expect(status.find((line) => line.startsWith("waiting 1"))).toMatch(/^waiting 1: full \(train\) pid \d+ sh -c .*; no place beside the live runs \(full: 1, suite: 1\)$/)
    expect(status.find((line) => line.startsWith("waiting 2")), "only the head has a reason").not.toContain("no place")
    go("suite")
    await until(() => expect(log()).toContain("out suite"))
    await settle()
    expect(log()).toHaveLength(3)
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
    // The first runs stay until three are in (10 s at most), so a slow start on a busy machine is not read as a smaller limit.
    const threeAreIn = `n=0; until [ "$(grep -c in "${dir}/log")" -ge 3 ] || [ $n -ge 200 ]; do n=$((n+1)); sleep 0.05; done`
    const command = ["sh", "-c", `echo in >> "${dir}/log"; ${threeAreIn}; sleep 0.15; echo out >> "${dir}/log"`]
    for (let index = 0; index < 8; index++) start(["--kind", "suite", "--", ...command], { TSL_HEAVY_POLL_MS: "10" })
    await Promise.all(children.map(exited))
    let running = 0
    let peak = 0
    for (const line of log()) peak = Math.max(peak, (running += line === "in" ? 1 : -1))
    expect(log()).toHaveLength(16)
    expect(peak).toBe(3)
  }, 60_000)
})

describe("the admission gate", () => {
  it("a run that waited at the gate looks again before it starts: the places may be gone", async () => {
    const gate = await acquireSlot({ dir: path.join(slots, "gate"), slots: 1 })
    start(["--kind", "full", "--", ...step("full")])
    await until(() => expect(readdirSync(path.join(slots, "gate")).filter((name) => name.startsWith(".tmp-"))).toHaveLength(1))
    for (const name of ["slot-suite-0", "slot-suite-1"]) mkdirSync(path.join(slots, name)) // no owner record: counted as live
    gate.release()
    await settle()
    expect(log()).toEqual([])
    rmSync(path.join(slots, "slot-suite-1"), { recursive: true })
    await until(() => expect(log()).toEqual(["in full"]))
    go("full")
  }, 60_000)
})

describe("heavy.mjs: the command's result", () => {
  it("passes the exit code, the arguments and the output on, and frees the slot", () => {
    const result = heavy(["--kind", "suite", "--", "sh", "-c", 'echo "$1"; exit 37', "sh", "--kind x"])
    expect(result.status).toBe(37)
    expect(result.stdout).toBe("--kind x\n")
    expect(heavy(["--kind", "full", "--", "true"]).status).toBe(0)
    expect(readdirSync(slots)).toEqual(["gate"])
  })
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
    const gone = spawnSync(process.execPath, ["-e", ""])
    const owner = { token: "t", pid: gone.pid, host: os.hostname(), group: group.pid, groupStart: processStart(group.pid!) }
    try {
      expect(ownerProvablyDead(owner)).toBe(false)
      expect(ownerProvablyDead({ ...owner, group: undefined })).toBe(true)
      expect(ownerProvablyDead({ ...owner, groupStart: "Thu Jan  1 00:00:00 1970" }), "the group number belongs to another process").toBe(true)
    } finally {
      process.kill(-group.pid!, "SIGKILL")
      await exited(group)
    }
    await until(() => expect(ownerProvablyDead(owner)).toBe(true))
  })

  it("a command group whose leader has ended keeps the slot until its last member is gone", async () => {
    // The usual state after heavy.mjs is killed: TERM ends the leader, and a child that ignores it lives on.
    const leader = spawn("sh", ["-c", "sleep 600 & read _"], { detached: true, stdio: ["pipe", "ignore", "ignore"] })
    const group = leader.pid!
    const gone = spawnSync(process.execPath, ["-e", ""])
    const owner = { token: "t", pid: gone.pid, host: os.hostname(), group, groupStart: processStart(group) }
    try {
      expect(owner.groupStart).not.toBe(null)
      leader.stdin!.end("\n")
      await exited(leader)
      expect(processStart(group), "the leader is gone").toBe(null)
      expect(alive(-group), "its child is not").toBe(true)
      expect(ownerProvablyDead(owner)).toBe(false)
    } finally {
      process.kill(-group, "SIGKILL")
    }
    await until(() => expect(ownerProvablyDead(owner)).toBe(true))
  })

  it("the ticket of a killed waiter, or one that cannot be read, holds nobody back", async () => {
    start(["--kind", "full", "--", ...step("holder")])
    await until(() => expect(log()).toEqual(["in holder"]))
    const waiter = start(["--kind", "full", "--train", "--", ...step("never")])
    await until(() => expect(names("wait-")).toHaveLength(1))
    waiter.kill("SIGKILL")
    mkdirSync(path.join(slots, "wait-unreadable"))
    start(["--kind", "full", "--", ...step("next")])
    go("holder")
    await until(() => expect(log()).toContain("in next"))
    expect(names("wait-")).toEqual(["wait-unreadable"])
    go("next")
  }, 60_000)

  it("a waiter that is told to stop leaves the queue and never starts its command", async () => {
    start(["--kind", "full", "--", ...step("holder")])
    await until(() => expect(log()).toEqual(["in holder"]))
    const waiter = start(["--kind", "full", "--", ...step("never")])
    await until(() => expect(names("wait-")).toHaveLength(1))
    waiter.kill("SIGTERM")
    await exited(waiter)
    expect(waiter.exitCode).toBe(143)
    expect(names("wait-")).toEqual([])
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
    await until(() => expect(names("wait-")).toHaveLength(1))
    await settle()
    expect(log()).toEqual(["in first"])
    go("first")
    await until(() => expect(log()).toEqual(["in first", "out first", "in second"]))
    go("second")
    await Promise.all(children.map(exited))
  }, 60_000)
  it("the command group of a killed run keeps the slot too", async () => {
    const holder = await acquireSlot({ dir: slots, kind: "full" })
    const child = start([...full, "sh", "-c", "trap '' TERM; while :; do sleep 0.1; done"], { TZ: "Asia/Tokyo" })
    await until(() => expect(names("wait-")).toHaveLength(1))
    // Start times have a resolution of 1 s: the command has to start in a later second than heavy.mjs itself.
    await new Promise((resolve) => setTimeout(resolve, 1500))
    holder.release()
    await until(() => expect(recorded().group).toBeGreaterThan(1))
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
      process.kill(-group, "SIGKILL")
    }
  }, 60_000)
  it("ps gets a fixed locale and zone, whatever the caller has", () => {
    // A stand-in `ps`: a test with a real locale would depend on the locales installed on the machine.
    writeFileSync(path.join(dir, "ps"), '#!/bin/sh\necho "$LC_ALL $TZ"\n')
    chmodSync(path.join(dir, "ps"), 0o755)
    const script = `import { processStart } from ${JSON.stringify(pathToFileURL(path.resolve("scripts/lib/check-slots.mjs")).href)}; console.log(processStart(process.pid))`
    const env = environment({ PATH: `${dir}:${process.env.PATH ?? ""}`, LC_ALL: "fr_FR.UTF-8", TZ: "Asia/Tokyo" })
    expect(spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", env }).stdout).toBe("C UTC\n")
  })
  it("an owner whose start time cannot be read counts as alive", () => {
    writeFileSync(path.join(dir, "ps"), "#!/bin/sh\nexit 1\n")
    chmodSync(path.join(dir, "ps"), 0o755)
    const script = `import os from "node:os"; import { ownerProvablyDead } from ${JSON.stringify(pathToFileURL(path.resolve("scripts/lib/check-slots.mjs")).href)}; console.log(ownerProvablyDead({ pid: process.pid, host: os.hostname(), procStart: "Thu Jan  1 00:00:00 1970" }))`
    const env = environment({ PATH: `${dir}:${process.env.PATH ?? ""}` })
    expect(spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", env }).stdout).toBe("false\n")
  })
})

describe("the load guard", () => {
  const guarded = (load: () => number, extra = {}) => acquireSlot({ dir: slots, kind: "suite", maxLoad: 24, pollMs: 20, readLoad: load, ...extra })

  it("nothing starts above the limit; a run starts at the limit", async () => {
    await expect(guarded(() => 24.01, { timeoutMs: 200 })).rejects.toThrow(/the 1-minute load is 24\.0, above 24/)
    await expect(guarded(() => Number.NaN, { timeoutMs: 200 })).rejects.toThrow(SlotTimeoutError)
    expect(readdirSync(slots)).toEqual([])
    let load = 60
    const queued = Date.now()
    setTimeout(() => (load = 24), 300)
    const slot = await guarded(() => load)
    expect(Date.now() - queued).toBeGreaterThanOrEqual(290)
    slot.release()
  })
  it("the next run waits until the previous start shows in the load", async () => {
    // From the slot records: this process may be held up between a start and its own look at the clock.
    const admittedAt = (slot: { name: string }) => JSON.parse(readFileSync(path.join(slots, slot.name, "owner.json"), "utf8")).admittedAt
    const first = await guarded(() => 0, { settleMs: 1000 })
    await expect(guarded(() => 0, { settleMs: 60_000, timeoutMs: 100 })).rejects.toThrow(/started less than 60 s ago/)
    const second = await guarded(() => 0, { settleMs: 1000 })
    expect(admittedAt(second) - admittedAt(first)).toBeGreaterThanOrEqual(1000)
    first.release()
    second.release()
  })
  it("with several live runs, the latest start counts", async () => {
    const live = (name: string, ageMs: number) => {
      mkdirSync(path.join(slots, name), { recursive: true })
      writeFileSync(path.join(slots, name, "owner.json"), JSON.stringify({ token: name, pid: process.pid, host: os.hostname(), admittedAt: Date.now() - ageMs }))
    }
    const next = () => guarded(() => 0, { settleMs: 60_000, timeoutMs: 200 })
    for (const [first, second] of [[600_000, 0], [0, 600_000]] as const) {
      live("slot-suite-0", first)
      live("slot-suite-1", second)
      await expect(next(), `ages ${first} and ${second}`).rejects.toThrow(/started less than 60 s ago/)
    }
    live("slot-suite-0", 600_000)
    const slot = await next()
    expect(slot.name).toBe("slot-suite-2")
    slot.release()
  })
  it("heavy.mjs reads the guard: a run above the limit waits", async () => {
    const child = start(["--kind", "suite", "--", ...step("held")], { TSL_HEAVY_MAX_LOAD: "0" })
    await until(() => expect(names("wait-")).toHaveLength(1))
    await settle()
    expect(log()).toEqual([])
    child.kill("SIGTERM")
    await exited(child)
  })
  it("heavy.mjs leaves time between two starts", async () => {
    start(["--kind", "suite", "--", ...step("one")])
    await until(() => expect(log()).toEqual(["in one"]))
    const second = start(["--kind", "suite", "--", ...step("two")], { TSL_HEAVY_SETTLE_MS: "600000" })
    await until(() => expect(names("wait-")).toHaveLength(1))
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
    await until(() => expect(names("slot-").length + names("wait-").length).toBe(1))
    child.kill("SIGTERM")
    await exited(child)
    expect(child.exitCode).not.toBe(2)
  })
})

/** A processor of 32 cores at 100 ticks per second and core, whose idle share can change while a run waits. */
const processor = (share: number) => {
  const state = { share, idle: 0, total: 0, at: performance.now() }
  const read = () => {
    const now = performance.now()
    state.total += (now - state.at) * 3.2
    state.idle += (now - state.at) * 3.2 * state.share
    state.at = now
    return { idle: state.idle, total: state.total }
  }
  return { state, read }
}

describe("the idle guard (T-P6-136)", () => {
  const guarded = (readCpu: () => { idle: number; total: number } | null, load: number, extra = {}) =>
    acquireSlot({ dir: slots, kind: "suite", minIdle: 0.25, idleWindowMs: 200, pollMs: 20, readCpu, readLoad: () => load, ...extra })

  it("a high load average with an idle processor: the run starts, after one window", async () => {
    const queued = Date.now()
    const slot = await guarded(processor(0.4).read, 60, { maxLoad: 24 })
    expect(Date.now() - queued).toBeGreaterThanOrEqual(190)
    expect(slot.measure).toMatch(/^40\.0 % of the processor was idle over the last \d+ s$/)
    slot.release()
  })
  it("a busy processor with a low load average: the run waits, and starts when the window has room", async () => {
    const cpu = processor(0.2)
    await expect(guarded(cpu.read, 1, { timeoutMs: 0 })).rejects.toThrow(/next in the queue; measuring how much of the processor is idle/)
    await heldBackBy(/^20\.0 % of the processor was idle over the last \d+ s, below 25\.0 %$/, (stoppable) => guarded(stoppable(cpu.read), 1, { maxLoad: 24 }))
    const waiting = guarded(cpu.read, 1, { maxLoad: 24 })
    setTimeout(() => (cpu.state.share = 0.5), 300)
    const slot = await waiting
    expect(Number.parseFloat(slot.measure!)).toBeGreaterThanOrEqual(25)
    slot.release()
  })
  it("a run starts at the bound", async () => {
    let ticks = 0
    const slot = await guarded(() => ({ idle: ++ticks, total: ticks * 4 }), 60)
    slot.release()
  })
  it("processor times that cannot be read: the load average decides, with its own pause", async () => {
    // The load average has no window: the first look names the reason, so a limit of 0 is enough on any machine.
    const unreadable = () => readCpuTimes(path.join(dir, "no-such-file"))
    await expect(guarded(unreadable, 24.1, { timeoutMs: 0 })).rejects.toThrow(/the 1-minute load is 24\.1, above 24/)
    await expect(guarded(unreadable, 10.1, { maxLoad: 10, timeoutMs: 0 })).rejects.toThrow(/above 10/)
    const slot = await guarded(unreadable, 24)
    expect(slot.measure).toBe("the 1-minute load is 24.0")
    await expect(guarded(unreadable, 1, { timeoutMs: 0 })).rejects.toThrow(/started less than 60 s ago/)
    await heldBackBy(/started less than 40 s ago/, (stoppable) => guarded(stoppable(processor(1).read), 1))
    slot.release()
  }, 60_000)
  it("a run measures while others are ahead of it", async () => {
    const first = await acquireSlot({ dir: slots, kind: "full" })
    let readings = 0
    const cpu = processor(1)
    const waiting = acquireSlot({ dir: slots, kind: "full", minIdle: 0.25, idleWindowMs: 200, settleMs: 0, pollMs: 20, readCpu: () => (readings++, cpu.read()) })
    await until(() => expect(readings).toBeGreaterThan(20))
    first.release()
    const released = readings
    const second = await waiting
    expect(readings - released, "the window was full when the turn came").toBeLessThanOrEqual(3)
    second.release()
  })
  it("reads the first line of /proc/stat; anything else is unreadable", () => {
    const file = path.join(dir, "stat")
    const read = (text: string) => {
      writeFileSync(file, text)
      return readCpuTimes(file)
    }
    expect(read("cpu  1 2 4 8 16 32 64 128 256 512\ncpu0 9 9 9 9 9 9 9 9 9 9\n"), "iowait and niced time are free for a run, guest time is not counted twice").toEqual({ idle: 26, total: 255 })
    for (const text of ["", "intr 1 2 3 4 5 6 7 8\n", "cpu  1 2 3 4\n", "cpu  1 2 3 x 5 6 7 8\n"]) expect(read(text), text).toBe(null)
    expect(idleShare({ idle: 1, total: 4 }, { idle: 2, total: 8 })).toBe(0.25)
    expect(idleShare({ idle: 1, total: 4 }, { idle: 1, total: 4 })).toBe(null)
  })
  it("the meter forgets what is older than the window, and starts again after a failed reading", () => {
    let at = 0
    let cpu: { idle: number; total: number } | null = { idle: 0, total: 0 }
    const meter = idleMeter(20, () => cpu, () => at)
    const after = (ms: number, idle: number, busy: number) => {
      at += ms
      cpu = { idle: (cpu?.idle ?? 0) + idle, total: (cpu?.total ?? 0) + idle + busy }
      return meter()
    }
    expect(meter()).toEqual({ share: null, ms: 0 })
    expect(after(19, 100, 0)).toEqual({ share: null, ms: 19 })
    expect(after(1, 0, 100)).toEqual({ share: 0.5, ms: 20 })
    expect(after(19, 0, 100)).toEqual({ share: 0, ms: 20 })
    expect(after(20, 30, 10)).toEqual({ share: 0.75, ms: 20 })
    cpu = null
    expect(meter()).toBe(null)
    expect(after(5, 1, 0)).toEqual({ share: null, ms: 0 })
  })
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
    expect([idle.status, idle.stderr]).toEqual([0, expect.stringMatching(/slot-suite-1 after [0-5] s/)])
  }, 60_000)
  it("heavy.mjs uses it unless TSL_HEAVY_MAX_LOAD is set, and prints what it read", async () => {
    const idle = { TSL_HEAVY_MAX_LOAD: "", TSL_HEAVY_IDLE_WINDOW_MS: "100" }
    const started = heavy(["--kind", "suite", "--", "true"], { ...idle, TSL_HEAVY_MIN_IDLE: "0" })
    expect([started.status, started.stderr]).toEqual([0, expect.stringMatching(/slot-suite-0 after \d+ s \([\d.]+ % of the processor was idle over the last \d+ s\), load /)])
    expect(heavy(["--kind", "suite", "--", "true"]).stderr).toMatch(/after \d+ s \(the 1-minute load is [\d.]+\)/)
    expect(heavy(["--status"], { TSL_HEAVY_MAX_LOAD: "" }).stdout).toMatch(/, [\d.]+ % of the processor idle over the last 2 s \(a run starts at 25 % or more over 20 s\), 1-minute load [\d.]+, /)
    const knobs = { TSL_HEAVY_MAX_LOAD: "", TSL_HEAVY_MIN_IDLE: "0.5", TSL_HEAVY_IDLE_WINDOW_MS: "5000" }
    expect(heavy(["--status"], knobs).stdout).toContain("(a run starts at 50 % or more over 5 s)")
    expect(heavy(["--status"], { TSL_HEAVY_MAX_LOAD: "7" }).stdout).toMatch(/, 1-minute load [\d.]+ \(a run starts at 7 or less\)\n/)
    expect(heavy(["--status"], { TSL_HEAVY_MAX_LOAD: "0" }).stdout, "a limit of 0 is a limit").toContain("(a run starts at 0 or less)")
    const child = start(["--kind", "suite", "--", ...step("held")], { ...idle, TSL_HEAVY_MIN_IDLE: "1.01" })
    await until(() => expect(names("wait-")).toHaveLength(1))
    await settle()
    expect(log()).toEqual([])
    child.kill("SIGTERM")
    await exited(child)
  }, 60_000)
})

describe("the memory guard (T-P6-157)", () => {
  /** A suite that needs 10 GiB. `share` is the idle share of the processor, `memory.free` what is available. */
  const guarded = (share: number, memory: { free: number | null }, extra = {}) =>
    acquireSlot({ dir: slots, kind: "suite", minIdle: 0.25, idleWindowMs: 200, settleMs: 0, pollMs: 20, readCpu: processor(share).read, minMemory: 10, readMemory: () => memory.free, ...extra })
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  it("an idle processor and little memory: the run waits, and starts when the memory is there", async () => {
    await heldBackBy(/^9\.9 GiB of memory available, below 10\.0 GiB \(it waits 15 min for that at most\)$/, (stoppable) => guarded(0.9, { free: 9.9 }, { readCpu: stoppable(processor(0.9).read) }))
    const memory = { free: 2 }
    const waiting = guarded(0.9, memory)
    await until(() => expect(reason()).toMatch(/^2\.0 GiB of memory available, below/))
    expect(names("slot-")).toEqual([])
    memory.free = 12
    const slot = await waiting
    expect(slot.measure).toMatch(/^90\.0 % of the processor was idle over the last \d+ s, 12\.0 GiB of memory available$/)
    slot.release()
  })
  it("enough of both: the run starts, also at the bound, and its slot record keeps both readings", async () => {
    const slot = await guarded(0.9, { free: 10 })
    const owner = JSON.parse(readFileSync(path.join(slots, slot.name, "owner.json"), "utf8"))
    expect(owner.measure).toMatch(/^90\.0 % of the processor was idle over the last \d+ s, 10\.0 GiB of memory available$/)
    expect(owner.waitsFor, "the reason of the wait is gone").toBe(null)
    slot.release()
  })
  it("enough of both does not end the pause after the previous start", async () => {
    const live = await guarded(0.9, { free: 30 })
    await heldBackBy(/started less than 40 s ago/, (stoppable) => guarded(0.9, { free: 30 }, { settleMs: undefined, readCpu: stoppable(processor(0.9).read) }))
    live.release()
  })
  it("memory does not replace the processor: a busy one holds the run back", async () => {
    await heldBackBy(/^10\.0 % of the processor was idle over the last \d+ s, below 25\.0 %$/, (stoppable) => guarded(0.1, { free: 60 }, { readCpu: stoppable(processor(0.1).read) }))
  })
  it("memory that cannot be read: the processor alone decides", async () => {
    const readMemory = () => readAvailableMemory(path.join(dir, "no-such-file"))
    const slot = await guarded(0.9, { free: null }, { readMemory })
    expect(slot.measure).toMatch(/^90\.0 % of the processor was idle over the last \d+ s$/)
    slot.release()
    await heldBackBy(/below 25\.0 %/, (stoppable) => guarded(0.1, { free: null }, { readMemory, readCpu: stoppable(processor(0.1).read) }))
  })
  it("where the load average replaces the processor times, memory still counts", async () => {
    const unreadable = { readCpu: () => null, readLoad: () => 1 }
    await expect(guarded(0, { free: 3 }, { ...unreadable, timeoutMs: 100 })).rejects.toThrow(/3\.0 GiB of memory available, below/)
    const slot = await guarded(0, { free: 30 }, unreadable)
    expect(slot.measure).toBe("the 1-minute load is 1.0, 30.0 GiB of memory available")
    slot.release()
  })
  it("a run reads the memory while others are ahead of it: a low reading counts for a whole window", async () => {
    const first = await acquireSlot({ dir: slots, kind: "full" })
    const memory = { free: 1 }
    const waiting = guarded(0.9, memory, { kind: "full", idleWindowMs: 600 })
    await pause(800)
    memory.free = 50
    first.release()
    const released = Date.now()
    const second = await waiting
    expect(Date.now() - released).toBeGreaterThanOrEqual(500)
    second.release()
  })
  it("memory that never comes back: the run starts after the longest wait, and its readings say so", async () => {
    const queued = Date.now()
    const slot = await guarded(0.9, { free: 2 }, { memoryWaitMs: 600 })
    expect(Date.now() - queued).toBeGreaterThanOrEqual(790) // one window, then the wait
    expect(slot.measure).toMatch(/, 2\.0 GiB of memory available, below 10\.0 GiB after a wait of 0\.01 min$/)
    slot.release()
  })
  it("only the time in which memory alone holds the run back counts for the longest wait", async () => {
    const cpu = processor(0)
    const waiting = guarded(0, { free: 2 }, { readCpu: cpu.read, memoryWaitMs: 600 })
    await pause(1000)
    cpu.state.share = 1
    const idle = Date.now()
    const slot = await waiting
    expect(Date.now() - idle).toBeGreaterThanOrEqual(590)
    slot.release()
  })
  const train = () => path.join(slots, "wait-train")
  /** A live suite whose start was a moment ago. */
  const justStarted = () => {
    mkdirSync(path.join(slots, ".started"), { recursive: true })
    writeFileSync(path.join(slots, ".started", "owner.json"), JSON.stringify({ token: "live", pid: process.pid, host: os.hostname(), admittedAt: Date.now() }))
    renameSync(path.join(slots, ".started"), path.join(slots, "slot-suite-0"))
  }
  it.each([
    ["the processor is busy", /below 25\.0 %/, (cpu: { share: number }) => (cpu.share = 0), (cpu: { share: number }) => (cpu.share = 1)],
    ["the processor is busy and the memory is there", /below 25\.0 %/, (cpu: { share: number }, memory: { free: number }) => ([cpu.share, memory.free] = [0, 50]), (cpu: { share: number }, memory: { free: number }) => ([cpu.share, memory.free] = [1, 2])],
    [
      "a train is ahead",
      /^null$/,
      () => {
        mkdirSync(path.join(slots, ".train"))
        writeFileSync(path.join(slots, ".train", "owner.json"), JSON.stringify({ token: "train", kind: "full", train: true, pid: process.pid, host: os.hostname(), startedAt: Date.now() }))
        renameSync(path.join(slots, ".train"), train())
      },
      () => rmSync(train(), { recursive: true }),
    ],
    ["the previous run has just started", /started less than 40 s ago/, () => justStarted(), () => rmSync(path.join(slots, "slot-suite-0"), { recursive: true })],
    ["the load average is above its limit", /above 24/, (cpu: { load: number }) => (cpu.load = 100), (cpu: { load: number }) => (cpu.load = 1)],
  ])("the longest wait stands still while %s", async (name, other, begin, end) => {
    const cpu = processor(1)
    const state = Object.assign(cpu.state, { load: 1 })
    const readCpu = name.startsWith("the load average") ? () => null : cpu.read
    const memory = { free: 2 }
    const queued = Date.now()
    const waiting = guarded(1, memory, { readCpu, readLoad: () => state.load, settleMs: undefined, memoryWaitMs: 1500 })
    await until(() => expect(reason()).toMatch(/of memory available/))
    begin(state, memory)
    await until(() => expect(reason()).toMatch(other))
    const before = Date.now() - queued // memory alone held the run back for less than this
    await pause(2000)
    end(state, memory)
    const again = Date.now()
    const slot = await waiting
    expect(before + Date.now() - again).toBeGreaterThanOrEqual(1490)
    slot.release()
  }, 30_000)
  it("the longest wait adds up over interruptions, so a processor that is busy now and then cannot make it endless", async () => {
    let load = 1
    const waiting = guarded(0, { free: 2 }, { readCpu: () => null, readLoad: () => load, memoryWaitMs: 600, timeoutMs: 15_000 })
    for (let round = 0; round < 20 && reason() !== "started"; round++) {
      load = 1
      await until(() => expect(reason()).toMatch(/of memory available|started/))
      await pause(150)
      load = 100
      await until(() => expect(reason()).toMatch(/above 24|started/))
    }
    expect(reason()).toBe("started")
    const slot = await waiting
    expect(slot.measure).toMatch(/after a wait of 0\.01 min$/)
    slot.release()
  }, 30_000)
  it("a wait for memory that is used up does not lift the other conditions", async () => {
    await heldBackBy(/below 25\.0 %/, (stoppable) => guarded(0.1, { free: 2 }, { memoryWaitMs: 0, readCpu: stoppable(processor(0.1).read) }))
    justStarted()
    await heldBackBy(/started less than 40 s ago/, (stoppable) => guarded(0.9, { free: 2 }, { memoryWaitMs: 0, settleMs: undefined, readCpu: stoppable(processor(0.9).read) }))
  })
  it("reads MemAvailable in GiB; anything else is unreadable", () => {
    const file = path.join(dir, "meminfo")
    const read = (text: string) => {
      writeFileSync(file, text)
      return readAvailableMemory(file)
    }
    expect(read("MemTotal:       65455672 kB\nMemFree:         1048576 kB\nMemAvailable:   25690112 kB\n")).toBe(24.5)
    for (const text of ["", "MemFree: 1048576 kB\n", "MemAvailable: x kB\n"]) expect(read(text), text).toBe(null)
  })
  it("the meter gives the lowest reading of the window, and starts again after a failed reading", () => {
    let at = 0
    let free: number | null = 5
    const meter = memoryMeter(20, () => free, () => at)
    const after = (ms: number, next: number | null) => {
      at += ms
      free = next
      return meter()
    }
    expect([meter(), after(10, 30), after(10, 20), after(1, 25), after(19, 25), after(1, 40)]).toEqual([5, 5, 5, 20, 20, 25])
    expect([after(1, null), after(1, 60)]).toEqual([null, 60])
  })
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
      expect(heavy(["--status"], little).stdout).toContain(` idle over the last 2 s (a run starts at 0 % or more over 0.1 s), 1-minute load `)
      expect(heavy(["--status"], little).stdout.split("\n")[0]).toMatch(new RegExp(`, ${full - 1}\\.0 GiB of memory available \\(a full check starts at ${full} or more, a suite at ${suite}\\), memory pressure cannot be read$`))
      // A train goes to the head: what the first run wrote when it was next no longer holds.
      const train = start(["--kind", "suite", "--train", "--", ...step("train")], machine(suite - 1))
      await until(() => expect(waiting()).toEqual([expect.stringContaining(because(suite - 1, suite)), expect.stringMatching(new RegExp(` in ${process.cwd()}$`))]))
      expect(log()).toEqual([])
      for (const run of [child, train]) run.kill("SIGTERM")
      await Promise.all([child, train].map(exited))
    }, 60_000)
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
  /** A suite on an idle processor that may start while at most a tenth of the last minute was lost; it needs 10 GiB where a row gives the memory. */
  const guarded = (state: { pressure: number | null }, extra = {}) =>
    acquireSlot({ dir: slots, kind: "suite", minIdle: 0.25, idleWindowMs: 200, settleMs: 0, pollMs: 20, readCpu: processor(0.9).read, maxPressure: 0.1, readPressure: () => state.pressure, ...extra })
  const idle = "90\\.0 % of the processor was idle over the last \\d+ s"

  it("an idle processor, enough memory and a machine that waits for its swap: the run waits, and starts when the pressure is gone", async () => {
    const enough = { minMemory: 10, readMemory: () => 30 }
    await heldBackBy(/^20\.5 % of the last minute lost to waits for memory, above 10\.0 % \(it waits 15 min for that at most\)$/, (stoppable) => guarded({ pressure: 0.2052 }, { ...enough, readCpu: stoppable(processor(0.9).read) }))
    const state = { pressure: 0.11 }
    const waiting = guarded(state, enough)
    await until(() => expect(reason()).toMatch(/^11\.0 % of the last minute lost/))
    expect(names("slot-")).toEqual([])
    state.pressure = 0.02
    const slot = await waiting
    expect(slot.measure).toMatch(new RegExp(`^${idle}, 30\\.0 GiB of memory available, 2\\.0 % of the last minute lost to waits for memory$`))
    slot.release()
  })
  it("a run starts at the bound, which is a tenth of the minute", async () => {
    expect(MAX_START_PRESSURE).toBe(0.1)
    const slot = await guarded({ pressure: 0.1 })
    expect(slot.measure).toMatch(new RegExp(`^${idle}, 10\\.0 % of the last minute lost to waits for memory$`))
    slot.release()
  })
  it("without a reader of its own a run reads the pressure of the machine", async () => {
    const slot = await guarded({ pressure: null }, { readPressure: undefined, maxPressure: 1 })
    expect(slot.measure!.includes("of the last minute lost to waits for memory")).toBe(readMemoryPressure() !== null)
    slot.release()
  })
  it("a pressure that cannot be read changes nothing: the processor and the memory decide", async () => {
    const readPressure = () => readMemoryPressure(path.join(dir, "no-such-file"))
    const slot = await guarded({ pressure: null }, { readPressure, minMemory: 10, readMemory: () => 10 })
    expect(slot.measure).toMatch(new RegExp(`^${idle}, 10\\.0 GiB of memory available$`))
    slot.release()
    await heldBackBy(/^9\.0 GiB of memory available, below 10\.0 GiB \(it waits/, (stoppable) => guarded({ pressure: null }, { readPressure, minMemory: 10, readMemory: stoppable(() => 9) }))
  })
  it("memory that cannot be read does not lift the pressure", async () => {
    await heldBackBy(/^30\.0 % of the last minute lost to waits for memory, above/, (stoppable) => guarded({ pressure: 0.3 }, { minMemory: 10, readMemory: () => null, readCpu: stoppable(processor(0.9).read) }))
  })
  it("where the load average replaces the processor times, the pressure still counts", async () => {
    const unreadable = { readCpu: () => null, readLoad: () => 1 }
    await expect(guarded({ pressure: 0.3 }, { ...unreadable, timeoutMs: 100 })).rejects.toThrow(/30\.0 % of the last minute lost/)
    const slot = await guarded({ pressure: 0 }, unreadable)
    expect(slot.measure).toBe("the 1-minute load is 1.0, 0.0 % of the last minute lost to waits for memory")
    slot.release()
  })
  it("a pressure that does not end: the run starts after the longest wait, and its readings say so", async () => {
    const queued = Date.now()
    const slot = await guarded({ pressure: 0.4 }, { memoryWaitMs: 600 })
    expect(Date.now() - queued).toBeGreaterThanOrEqual(790) // one window, then the wait
    expect(slot.measure).toMatch(/, 40\.0 % of the last minute lost to waits for memory, above 10\.0 % after a wait of 0\.01 min$/)
    slot.release()
  })
  it("little memory and pressure share one longest wait, and the reason names what is lacking now", async () => {
    const state = { pressure: 0.4, free: 2 }
    const waiting = guarded(state, { minMemory: 10, readMemory: () => state.free, memoryWaitMs: 2000 })
    await until(() => expect(reason()).toMatch(/^2\.0 GiB of memory available, below 10\.0 GiB and 40\.0 % of the last minute lost to waits for memory, above 10\.0 % \(it waits/))
    const seen = Date.now()
    state.pressure = 0
    await until(() => expect(reason()).toMatch(/^2\.0 GiB of memory available, below 10\.0 GiB \(it waits/))
    await new Promise((resolve) => setTimeout(resolve, 1000))
    Object.assign(state, { pressure: 0.4, free: 30 })
    const changed = Date.now()
    const slot = await waiting
    // A wait of its own for the pressure would begin here and take 2 s.
    expect(Date.now() - changed).toBeLessThan(1000 + 900)
    expect(Date.now() - seen).toBeGreaterThanOrEqual(1000)
    expect(slot.measure).toMatch(/, 40\.0 % of the last minute lost to waits for memory, above 10\.0 % after a wait of/)
    slot.release()
  }, 30_000)
  it("little memory and pressure that both do not end: the run starts after the longest wait, and its readings name both", async () => {
    const slot = await guarded({ pressure: 0.4 }, { minMemory: 10, readMemory: () => 2, memoryWaitMs: 600, timeoutMs: 15_000 })
    expect(slot.measure).toMatch(/, 2\.0 GiB of memory available, below 10\.0 GiB, 40\.0 % of the last minute lost to waits for memory, above 10\.0 % after a wait of 0\.01 min$/)
    slot.release()
  }, 30_000)
  it("a wait for the pressure that is used up does not lift the other conditions", async () => {
    await heldBackBy(/^10\.0 % of the processor was idle .*, below 25\.0 %$/, (stoppable) => guarded({ pressure: 0.4 }, { memoryWaitMs: 0, readCpu: stoppable(processor(0.1).read) }))
    const live = await acquireSlot({ dir: slots, kind: "suite" })
    live.update({ admittedAt: Date.now() })
    await heldBackBy(/started less than 40 s ago/, (stoppable) => guarded({ pressure: 0.4 }, { memoryWaitMs: 0, settleMs: undefined, readCpu: stoppable(processor(0.9).read) }))
    live.release()
  })
  it("a suite does not start beside a live full check while the pressure is high", async () => {
    const full = await acquireSlot({ dir: slots, kind: "full" })
    await heldBackBy(/^20\.0 % of the last minute lost/, (stoppable) => guarded({ pressure: 0.2 }, { readCpu: stoppable(processor(0.9).read) }))
    const suite = await guarded({ pressure: 0.05 })
    for (const slot of [suite, full]) slot.release()
  })
  it("reads the share of the last minute in which nothing went on; anything else is unreadable", () => {
    const file = path.join(dir, "pressure")
    const read = (text: string) => {
      writeFileSync(file, text)
      return readMemoryPressure(file)
    }
    const some = "some avg10=41.00 avg60=42.00 avg300=43.00 total=4\n"
    expect(read(`${some}full avg10=11.00 avg60=12.50 avg300=13.00 total=1\n`)).toBe(0.125)
    expect(read(`${some}full avg10=11.00 avg60=0.00 avg300=13.00 total=1\n`)).toBe(0)
    for (const text of ["", some, "full avg10=1.00 avg300=1.00 total=1\n", "full avg10=1.00 avg60=x avg300=1.00 total=1\n"]) expect(read(text), text).toBe(null)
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

describe("one queue for the machine", () => {
  it("the default directory does not follow TMPDIR, which differs per worktree", () => {
    expect(defaultSlotDir({ TMPDIR: "/a" })).toBe(path.join(os.homedir(), ".local/state/tsl-check-slots"))
    expect(defaultSlotDir({ XDG_STATE_HOME: "/state" })).toBe("/state/tsl-check-slots")
    expect(defaultSlotDir({ XDG_STATE_HOME: "relative" })).toBe(path.join(os.homedir(), ".local/state/tsl-check-slots"))
    expect(defaultSlotDir({ TSL_SLOT_DIR: "/own", XDG_STATE_HOME: "/state" })).toBe("/own")
  })
  it("an unknown kind is refused", async () => {
    await expect(acquireSlot({ dir: slots, kind: "huge" })).rejects.toThrow(/run kind must be one of full, suite, got "huge"/)
  })
})

describe("heavy.mjs and run-check.mjs", () => {
  const node = process.execPath

  it("a nested heavy run is refused with exit 6, from heavy.mjs and from a running check", () => {
    const nested = heavy(["--kind", "suite", "--", node, HEAVY, "--kind", "suite", "--", "true"])
    expect(nested.status).toBe(6)
    expect(nested.stderr).toContain("refusing a nested heavy run: this process already runs under slot-suite-0")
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
    const gone = spawnSync(process.execPath, ["-e", ""])
    mkdirSync(path.join(slots, "slot-full-0"))
    writeFileSync(path.join(slots, "slot-full-0/owner.json"), JSON.stringify({ token: "dead", pid: gone.pid, host: os.hostname(), kind: "full" }))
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
    const result = spawnSync(node, args, { ...checkRoot(), encoding: "utf8", timeout: 50_000 })
    return { status: result.status, out: `${result.stdout}${result.stderr}` }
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
    expect(result.out).toContain("refusing to run the full check in slot-suite-0")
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
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", env })
    expect(result.status, result.stderr).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual({ gherkin: 1, spawning: workers, stress: workers, unit: workers })
  })
  it("no two projects of one group have different worker counts, which vitest refuses, also when the spawning files have their own", () => {
    const script = `const { default: config } = await import(${JSON.stringify(pathToFileURL(path.resolve("vitest.config.ts")).href)})
      console.log(JSON.stringify(config.test.projects.map(({ test }) => [test.name, test.sequence.groupOrder, test.maxWorkers])))`
    const env = environment({ TSL_VITEST_WORKERS: "8", TSL_VITEST_SPAWN_WORKERS: "4", TSL_VITEST_SERIAL: "" })
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", env })
    expect(result.status, result.stderr).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual([["spawning", 0, 4], ["stress", 1, 8], ["unit", 1, 8], ["gherkin", 2, 1]])
  })
})
