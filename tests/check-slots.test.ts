import { type ChildProcess, spawn } from "node:child_process"
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { acquireSlot, atLowWeight, describeQueue, ownerProvablyDead, processStart, reapSlot, reapStaleSlots, SlotTimeoutError, slotCapacity } from "../scripts/lib/check-slots.mjs"

const SLOTS_MODULE = pathToFileURL(path.resolve("scripts/lib/check-slots.mjs")).href
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let dir: string
const children: ChildProcess[] = []

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "tsl-slots-test-"))
})
afterEach(() => {
  for (const child of children.splice(0)) child.kill("SIGKILL")
  rmSync(dir, { recursive: true, force: true })
})

/** A real child process that takes a slot, logs, holds it, logs, releases (or not). */
function holder(options: { slots: number; holdMs: number; label: string; log: string; release?: boolean; mode?: "hold-forever" }): ChildProcess {
  const script = `
    import { appendFileSync } from "node:fs"
    import { acquireSlot } from ${JSON.stringify(SLOTS_MODULE)}
    const slot = await acquireSlot({ dir: process.env.DIR, slots: ${options.slots}, owner: { label: ${JSON.stringify(options.label)} } })
    appendFileSync(process.env.LOG, "in " + Date.now() + " " + process.pid + " " + slot.name + "\\n")
    ${options.mode === "hold-forever" ? "setInterval(() => {}, 1000)" : `await new Promise((r) => setTimeout(r, ${options.holdMs}))
    appendFileSync(process.env.LOG, "out " + Date.now() + " " + process.pid + "\\n")
    ${options.release === false ? "" : "slot.release()"}`}
  `
  const child = spawn(process.execPath, ["--input-type=module", "-e", script], { env: { ...process.env, DIR: dir, LOG: options.log }, stdio: "ignore" })
  children.push(child)
  return child
}

const exited = (child: ChildProcess) => new Promise<void>((resolve) => (child.exitCode !== null || child.signalCode !== null ? resolve() : child.on("exit", () => resolve())))
const waitFor = async (predicate: () => boolean, ms = 15000) => {
  const end = Date.now() + ms
  while (!predicate()) {
    if (Date.now() > end) throw new Error("timed out waiting for condition")
    await sleep(25)
  }
}
const slotNames = () => readdirSync(dir).filter((name) => name.startsWith("slot-"))
const writeSlot = (name: string, owner: unknown) => {
  mkdirSync(path.join(dir, name))
  writeFileSync(path.join(dir, name, "owner.json"), typeof owner === "string" ? owner : JSON.stringify(owner))
}
/** pid of a process that has certainly exited. */
async function deadPid(): Promise<{ pid: number; procStart: string | null }> {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" })
  const pid = child.pid as number
  const procStart = processStart(pid)
  child.kill("SIGKILL")
  await exited(child)
  return { pid, procStart }
}

describe("check slots: capacity", () => {
  it("four real contenders on capacity 2 never overlap more than two, and do reach two", async () => {
    const log = path.join(dir, "events.log")
    writeFileSync(log, "")
    const contenders = [0, 1, 2, 3].map((n) => holder({ slots: 2, holdMs: 500, label: `c${n}`, log }))
    await Promise.all(contenders.map(exited))
    const events = readFileSync(log, "utf8").trim().split("\n").map((line) => line.split(" "))
    expect(events.filter((e) => e[0] === "in")).toHaveLength(4)
    const ordered = events.map(([kind, at]) => ({ kind, at: Number(at) })).sort((a, b) => a.at - b.at || (a.kind === "out" ? -1 : 1))
    let running = 0
    let peak = 0
    for (const event of ordered) {
      running += event.kind === "in" ? 1 : -1
      peak = Math.max(peak, running)
    }
    expect(peak).toBe(2)
    expect(slotNames()).toEqual([])
  }, 30000)

  it("rejects capacity 0 and invalid TSL_SLOTS instead of waiting forever", async () => {
    await expect(acquireSlot({ dir, slots: 0 })).rejects.toThrow(RangeError)
    await expect(acquireSlot({ dir, slots: -1 })).rejects.toThrow(RangeError)
    expect(() => slotCapacity({ TSL_SLOTS: "0" }, 12)).toThrow(RangeError)
    expect(() => slotCapacity({ TSL_SLOTS: "two" }, 12)).toThrow(RangeError)
    expect(slotCapacity({}, 12)).toBe(3)
    expect(slotCapacity({}, 2)).toBe(1)
    expect(slotCapacity({ TSL_SLOTS: "5" }, 12)).toBe(5)
  })
})

describe("check slots: owner record and release", () => {
  it("records pid, host, start time, process start, worktree and label; release removes only its own slot", async () => {
    const slot = await acquireSlot({ dir, slots: 2, owner: { label: "unit-test" } })
    const owner = JSON.parse(readFileSync(path.join(dir, slot.name, "owner.json"), "utf8"))
    expect(owner).toMatchObject({ pid: process.pid, host: os.hostname(), label: "unit-test", cwd: process.cwd() })
    expect(typeof owner.startedAt).toBe("number")
    expect(owner.procStart).toBe(processStart(process.pid))
    const other = await acquireSlot({ dir, slots: 2, owner: { label: "second" } })
    expect(other.name).not.toBe(slot.name)
    slot.release()
    slot.release() // idempotent
    expect(slotNames()).toEqual([other.name])
    other.release()
    expect(slotNames()).toEqual([])
  })

  it("is released when the owning process exits without calling release()", async () => {
    const log = path.join(dir, "e.log")
    const child = holder({ slots: 1, holdMs: 50, label: "no-release", log, release: false })
    await exited(child)
    expect(slotNames()).toEqual([])
  }, 20000)

  it("is released on SIGTERM", async () => {
    const log = path.join(dir, "e.log")
    writeFileSync(log, "")
    const child = holder({ slots: 1, holdMs: 0, label: "sigterm", log, mode: "hold-forever" })
    await waitFor(() => slotNames().length === 1)
    child.kill("SIGTERM")
    await exited(child)
    expect(slotNames()).toEqual([])
  }, 20000)

  it("gives its place back in one step: a run that takes the place while the folder is removed keeps it, and the release does not end with an error", async () => {
    // The removal is done here in the two steps of the real one. Between them the other run moves its folder onto the place, which an empty folder allows.
    const released = `
      import fs from "node:fs"
      import { syncBuiltinESMExports } from "node:module"
      import { acquireSlot } from ${JSON.stringify(SLOTS_MODULE)}
      const { DIR } = process.env
      const slot = await acquireSlot({ dir: DIR, slots: 1 })
      fs.mkdirSync(DIR + "/other")
      fs.writeFileSync(DIR + "/other/owner.json", "of the other run")
      const { rmSync } = fs
      fs.rmSync = (folder) => {
        fs.rmSync = rmSync
        syncBuiltinESMExports()
        for (const name of fs.readdirSync(folder)) rmSync(folder + "/" + name)
        fs.renameSync(DIR + "/other", DIR + "/" + slot.name)
        fs.rmdirSync(folder)
      }
      syncBuiltinESMExports()
      slot.release()
    `
    const child = spawn(process.execPath, ["--input-type=module", "-e", released], { env: { ...process.env, DIR: dir }, stdio: ["ignore", "ignore", "pipe"] })
    children.push(child)
    let said = ""
    child.stderr!.on("data", (chunk) => (said += String(chunk)))
    await new Promise((resolve) => child.once("close", resolve))
    expect({ code: child.exitCode, said }).toEqual({ code: 0, said: "" })
    expect(readFileSync(path.join(dir, "slot-0", "owner.json"), "utf8")).toBe("of the other run")
    expect(readdirSync(dir).filter((name) => name.startsWith(".tmp-"))).toEqual([])
  })

  it("a run that is killed while it gives its place back leaves no place taken and no waiter, and the next run clears what is left", async () => {
    const killed = `
      import fs from "node:fs"
      import { syncBuiltinESMExports } from "node:module"
      import { acquireSlot } from ${JSON.stringify(SLOTS_MODULE)}
      const slot = await acquireSlot({ dir: process.env.DIR, kind: "suite", train: true })
      fs.rmSync = () => process.kill(process.pid, "SIGKILL")
      syncBuiltinESMExports()
      slot.release()
    `
    const child = spawn(process.execPath, ["--input-type=module", "-e", killed], { env: { ...process.env, DIR: dir }, stdio: "ignore" })
    children.push(child)
    await exited(child)
    expect(child.signalCode).toBe("SIGKILL")
    const left = readdirSync(dir).filter((name) => name !== "gate")
    expect(left).toEqual([expect.stringMatching(new RegExp(`^\\.tmp-${child.pid}-`))])
    expect(existsSync(path.join(dir, left[0]!, "owner.json"))).toBe(true)
    expect(describeQueue(dir)).toEqual([])
    const next = await acquireSlot({ dir, kind: "suite", train: true, timeoutMs: 0 })
    expect(readdirSync(dir).filter((name) => name !== "gate")).toEqual([next.name])
    next.release()
  })
})

describe("check slots: stale-owner reaping", () => {
  it("reaps a slot whose owner pid is dead on this host and lets a waiter take it", async () => {
    const dead = await deadPid()
    writeSlot("slot-0", { token: "dead", pid: dead.pid, host: os.hostname(), startedAt: 1, procStart: dead.procStart, cwd: "/gone" })
    expect(reapStaleSlots(dir)).toEqual(["slot-0"])
    expect(slotNames()).toEqual([])
    writeSlot("slot-0", { token: "dead2", pid: dead.pid, host: os.hostname(), startedAt: 1, procStart: dead.procStart, cwd: "/gone" })
    const slot = await acquireSlot({ dir, slots: 1 })
    expect(slot.name).toBe("slot-0")
    expect(JSON.parse(readFileSync(path.join(dir, "slot-0", "owner.json"), "utf8")).pid).toBe(process.pid)
    slot.release()
  })

  it("reaps a slot whose pid is alive but belongs to a different process (pid reuse: start time differs)", async () => {
    const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" })
    children.push(child)
    writeSlot("slot-0", { token: "reused", pid: child.pid, host: os.hostname(), startedAt: 1, procStart: "Thu Jan  1 00:00:00 1970", cwd: "/old" })
    expect(reapStaleSlots(dir)).toEqual(["slot-0"])
  })

  it("never reaps a live owner", async () => {
    const log = path.join(dir, "e.log")
    writeFileSync(log, "")
    const child = holder({ slots: 1, holdMs: 0, label: "live", log, mode: "hold-forever" })
    await waitFor(() => slotNames().length === 1)
    expect(reapStaleSlots(dir)).toEqual([])
    expect(reapStaleSlots(dir)).toEqual([])
    expect(slotNames()).toEqual(["slot-0"])
    expect(ownerProvablyDead(JSON.parse(readFileSync(path.join(dir, "slot-0", "owner.json"), "utf8")))).toBe(false)
    // a waiter on a full semaphore must keep waiting while the owner lives
    let acquired = false
    const waiter = acquireSlot({ dir, slots: 1 }).then((slot) => {
      acquired = true
      return slot
    })
    await sleep(1200)
    expect(acquired).toBe(false)
    // ... and take over once the owner is killed without cleanup
    child.kill("SIGKILL")
    const slot = await waiter
    expect(acquired).toBe(true)
    slot.release()
  }, 30000)

  it("never reaps an unreadable, malformed, foreign-host or pid-less owner record", () => {
    writeSlot("slot-0", "not json at all")
    mkdirSync(path.join(dir, "slot-1")) // directory without owner.json
    writeSlot("slot-2", { token: "t", pid: 999999, host: "some-other-host", startedAt: 1, procStart: "x" })
    writeSlot("slot-3", { token: "t", host: os.hostname(), startedAt: 1 })
    expect(reapStaleSlots(dir)).toEqual([])
    expect(slotNames().sort()).toEqual(["slot-0", "slot-1", "slot-2", "slot-3"])
    expect(existsSync(path.join(dir, "slot-0", "owner.json"))).toBe(true)
  })

  it("removes abandoned temp directories of dead processes but not of live ones", async () => {
    const dead = await deadPid()
    mkdirSync(path.join(dir, `.tmp-${dead.pid}-abcd`))
    mkdirSync(path.join(dir, `.tmp-${process.pid}-live`))
    expect(reapStaleSlots(dir)).toEqual([`.tmp-${dead.pid}-abcd`])
    expect(existsSync(path.join(dir, `.tmp-${process.pid}-live`))).toBe(true)
  })

  it("a reaper that judged a slot stale but finds a live owner after claiming it hands the slot back untouched", async () => {
    // The race: reaper R reads the stale owner of slot-0, then the slot is reaped by someone else
    // and re-taken by a live owner L, then R renames slot-0 away. R must re-check and give L's slot back.
    const dead = await deadPid()
    const staleRecord = { token: "old", pid: dead.pid, host: os.hostname(), startedAt: 1, procStart: dead.procStart }
    const live = await acquireSlot({ dir, slots: 1, owner: { label: "live" } })
    expect(reapSlot(dir, live.name, staleRecord)).toBe(false)
    expect(slotNames()).toEqual(["slot-0"])
    expect(JSON.parse(readFileSync(path.join(dir, "slot-0", "owner.json"), "utf8")).pid).toBe(process.pid)
    live.release()
    expect(slotNames()).toEqual([])
  })

  it("after a stale slot is reaped, a new owner can take that very index", async () => {
    const dead = await deadPid()
    writeSlot("slot-0", { token: "old", pid: dead.pid, host: os.hostname(), startedAt: 1, procStart: dead.procStart })
    expect(reapStaleSlots(dir)).toEqual(["slot-0"])
    const live = await acquireSlot({ dir, slots: 1 })
    expect(live.name).toBe("slot-0")
    expect(reapStaleSlots(dir)).toEqual([])
    live.release()
  })
})

describe("wait timeout", () => {
  it("rejects with SlotTimeoutError naming the live holder instead of waiting forever, and leaves no directory of its own behind", async () => {
    const live = await acquireSlot({ dir, slots: 1, owner: { label: "the holder" } })
    const started = Date.now()
    await expect(acquireSlot({ dir, slots: 1, timeoutMs: 400 })).rejects.toThrow(SlotTimeoutError)
    await expect(acquireSlot({ dir, slots: 1, timeoutMs: 100 })).rejects.toThrow(/the holder/)
    expect(Date.now() - started).toBeLessThan(10_000)
    expect(readdirSync(dir).sort()).toEqual(["slot-0"])
    live.release()
  })
  it("a free slot is taken at once even with timeoutMs 0", async () => {
    const slot = await acquireSlot({ dir, slots: 1, timeoutMs: 0 })
    expect(slot.name).toBe("slot-0")
    slot.release()
  })
})

describe("atLowWeight", () => {
  it.each<[string, string | undefined, boolean]>([["5", "5\n", true], ["20", "20\n", true], ["the usual 100", "100\n", false], ["0, which is idle", "0\n", false], ["no controller", undefined, false]])("a control group of weight %s", (_, weight, low) => {
    mkdirSync(path.join(dir, "a.slice"))
    writeFileSync(path.join(dir, "self"), "0::/a.slice\n")
    if (weight !== undefined) writeFileSync(path.join(dir, "a.slice", "cpu.weight"), weight)
    expect(atLowWeight(path.join(dir, "self"), dir)).toBe(low)
  })
  it("no control groups at all", () => {
    expect(atLowWeight(path.join(dir, "none"), dir)).toBe(false)
  })
})
