import { type ChildProcess, spawn, spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { describeHolder, processStart, scopeLeftBy } from "../scripts/lib/check-slots.mjs"
import { NO_ROOM } from "../scripts/lib/temporary-room.mjs"
import { useCompileCache } from "./support/compile-cache.ts"
import { useUserSystemd } from "./support/user-systemd.ts"

useCompileCache()

/** What a run of the queue leaves when it is killed outright, and what a late reader gets of its output (T-P6-723). With real processes and a private slot directory. */

const HEAVY = path.resolve("scripts/heavy.mjs")
const HAS_SYSTEMD = useUserSystemd()

let dir: string
let slots: string
const children: ChildProcess[] = []
const left: number[] = []
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "tsl-killed-test-"))
  slots = path.join(dir, "slots")
})
afterEach(async () => {
  for (const pid of left.splice(0)) if (alive(pid)) process.kill(pid, "SIGKILL")
  for (const child of children.splice(0)) {
    child.stdout?.destroy()
    child.stderr?.destroy()
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM")
    await exited(child)
  }
  rmSync(dir, { recursive: true, force: true })
})
const exited = (child: ChildProcess) => new Promise<number | null>((resolve) => (child.exitCode !== null || child.signalCode !== null ? resolve(child.exitCode) : child.on("exit", (code) => resolve(code))))
/** Does it run? One that has ended and that nobody has collected does not. */
const alive = (pid: number) => {
  try {
    return !/^\d+ \(.*\) Z/s.test(readFileSync(`/proc/${pid}/stat`, "utf8"))
  } catch {
    return false
  }
}
const start = (args: string[], extra: Record<string, string> = {}) => {
  const env = {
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
  }
  const child = spawn(process.execPath, [HEAVY, ...args], { env, cwd: dir, stdio: ["ignore", "pipe", "pipe"] })
  children.push(child)
  return child
}
/** Reads what the child has printed, from now on. */
const read = (child: ChildProcess) => {
  const said = { out: "", err: "" }
  child.stdout!.on("data", (chunk) => (said.out += chunk))
  child.stderr!.on("data", (chunk) => (said.err += chunk))
  return said
}
/** Reads one of the outputs alone; the other one stays unread. */
const readable = (stream: NodeJS.ReadableStream) => {
  const said = { text: "" }
  stream.on("data", (chunk) => (said.text += chunk))
  return said
}
const until = <T>(check: () => T) => vi.waitFor(check, { timeout: 25_000, interval: 20 })
const slotNames = () => (existsSync(slots) ? readdirSync(slots).filter((name) => name.startsWith("slot-")) : [])
const number = (file: string) => until(() => Number(/^\d+\n/.exec(readFileSync(path.join(dir, file), "utf8"))![0]))

describe("which scope may be ended: only the one of a run that is proven dead", () => {
  const gone = spawnSync(process.execPath, ["-e", ""], { timeout: 30_000, killSignal: "SIGKILL" }).pid
  const owner = (extra: object = {}) => ({ token: "t", host: os.hostname(), pid: gone, procStart: "Thu Jan  1 00:00:00 1970", unit: `tsl-low-${gone}-0123abcd.scope`, ...extra })
  const me = { pid: process.pid, unit: `tsl-low-${process.pid}-0123abcd.scope` }
  it("that of a run whose heavy.mjs is gone", () => {
    expect(scopeLeftBy(owner())).toBe(`tsl-low-${gone}-0123abcd.scope`)
    expect(scopeLeftBy(owner({ unit: `tsl-run-${gone}-0123abcd.scope` }))).toBe(`tsl-run-${gone}-0123abcd.scope`)
  })
  it.each<[string, object | null]>([
    ["its heavy.mjs lives", { ...me, procStart: processStart(process.pid) }],
    ["another process has its number now", me],
    ["it recorded no scope", { unit: undefined }],
    ["it recorded no start", { procStart: null }],
    ["the scope is of another run", { unit: `tsl-low-${gone! + 1}-0123abcd.scope` }],
    ["the scope is none of the queue", { unit: `session-${gone}.scope` }],
    ["more stands behind the name", { unit: `tsl-low-${gone}-0123abcd.scope app.slice` }],
    ["it ran on another machine", { host: "another" }],
    ["its record cannot be read", null],
  ])("none when %s", (_title, extra) => {
    expect(scopeLeftBy(extra === null ? null : owner(extra))).toBeNull()
  })
})

/** A run that is live with a child in its group and one with a group of its own, all of them stopped if asked for; the numbers of both and of the watchdog. */
async function liveRun(extra: Record<string, string>, stopped: boolean) {
  const child = start(["--kind", "full", "--", "sh", "-c", `sleep 600 & echo $! > "${dir}/child"; setsid sleep 600 & echo $! > "${dir}/apart"; wait`], extra)
  read(child)
  const pids = [await number("child"), await number("apart")]
  const owner = await until(() => {
    const found = JSON.parse(readFileSync(path.join(slots, "slot-full-0", "owner.json"), "utf8"))
    expect(found.group).toBeGreaterThan(1)
    return found
  })
  left.push(...pids, owner.group)
  const dog = await until(() => {
    const row = spawnSync("ps", ["-o", "pid=,args=", "--ppid", String(child.pid)], { encoding: "utf8", timeout: 10_000, killSignal: "SIGKILL" }).stdout.split("\n").find((line) => line.includes("read _; kill"))
    expect(row).toBeDefined()
    return Number.parseInt(row!, 10)
  })
  if (stopped) for (const pid of [owner.group, ...pids]) process.kill(pid, "SIGSTOP")
  return { child, owner, pids, dog }
}

describe("heavy.mjs is killed outright", () => {
  it.runIf(HAS_SYSTEMD)("and its watchdog too, its processes are stopped: a run that waits ends its scope, and starts", async () => {
    const { child, owner, pids, dog } = await liveRun({}, true)
    expect(owner.unit).toMatch(new RegExp(`^tsl-\\w+-${child.pid}-[0-9a-f]{8}\\.scope$`))
    process.kill(dog, "SIGKILL")
    child.kill("SIGKILL")
    await exited(child)
    const next = start(["--kind", "full", "--", "true"], { TSL_HEAVY_LEFT_MS: "300" })
    const said = read(next)
    expect(await exited(next)).toBe(0)
    expect(said.err).toContain(`slot-full-0: its heavy.mjs (pid ${child.pid}) was killed and its command went on: ended ${owner.unit}`)
    await until(() => expect(pids.filter(alive)).toEqual([]))
  }, 60_000)

  it.runIf(HAS_SYSTEMD)("alone: its watchdog ends a child with a group of its own too", async () => {
    const { child, pids } = await liveRun({}, false)
    child.kill("SIGKILL")
    await until(() => expect(pids.filter(alive)).toEqual([]))
  }, 60_000)

  it("and no scope is known: nothing is ended, and a run that waits says what holds the slot and how it gets free", async () => {
    const { child, owner, pids, dog } = await liveRun({ TSL_HEAVY_NO_SCOPE: "1" }, true)
    process.kill(dog, "SIGKILL")
    child.kill("SIGKILL")
    await exited(child)
    const next = start(["--kind", "full", "--", "true"], { TSL_HEAVY_LEFT_MS: "100", TSL_HEAVY_NAME_HOLDERS_MS: "800" })
    const said = read(next)
    await until(() => expect(said.err).toContain("Its heavy.mjs is gone"))
    // test-record.mjs runs this file under a tracer, and there a stopped process has a state of its own
    expect(said.err).toMatch(new RegExp(`slot-full-0: pid ${child.pid} sh -c [^]*: 2 stopped(?: by a tracer)?\\. [^]*nothing is ended here\\. To free the slot, look at these processes and end them: (?:${owner.group} ${pids[0]}|${pids[0]} ${owner.group})\\n`))
    expect(pids.filter(alive)).toEqual(pids)
    expect(slotNames()).toEqual(["slot-full-0"])
    for (const pid of [owner.group, ...pids]) process.kill(pid, "SIGKILL")
    expect(await exited(next)).toBe(0)
  }, 60_000)

  it("a run that waits names a live run too, once, and ends nothing of it", async () => {
    const { owner, pids } = await liveRun({}, false)
    const next = start(["--kind", "full", "--", "true"], { TSL_HEAVY_LEFT_MS: "0", TSL_HEAVY_NAME_HOLDERS_MS: "300" })
    const said = read(next)
    await until(() => expect(said.err).toMatch(/slot-full-0: pid \d+ sh -c [^]*: \d sleeping\n/))
    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(said.err.match(/ sleeping\n/g)).toHaveLength(1)
    expect(said.err).not.toContain("ended tsl-")
    expect([owner.group, ...pids].filter(alive)).toHaveLength(3)
  }, 60_000)

  it("a slot whose record cannot be read is named, and how it gets free", () => {
    expect(describeHolder("slot-full-0", null)).toMatch(/^slot-full-0: its record cannot be read, so it counts as live/)
  })
})

describe.runIf(process.platform === "linux")("the output of a suite through heavy.mjs, whose reader is late", () => {
  const LINES = 5000
  /** A stand-in for npx: it prints `LINES` lines and, once they have left it, does `then`. Ended before that, it takes with it what its pipe had no room for. */
  const suite = (then: string, extra: Record<string, string> = {}) => {
    const bin = path.join(dir, "bin")
    mkdirSync(bin)
    writeFileSync(path.join(bin, "npx"), `#!${process.execPath}\nfor (let i = 1; i <= ${LINES}; i++) console.log("line " + i + " of the usual length in a report, so that a pipe is soon full of them")\nprocess.stdout.write("", () => {\nprocess.getBuiltinModule("node:fs").writeFileSync(${JSON.stringify(path.join(dir, "printed"))}, "")\n${then}\n})\n`)
    chmodSync(path.join(bin, "npx"), 0o755)
    return start(["--kind", "suite", "--", "npx", "vitest", "run", "packages/demo"], { PATH: `${bin}:${process.env.PATH}`, XDG_CACHE_HOME: path.join(dir, "cache"), GITHUB_ACTIONS: "", TSL_HEAVY_NO_SCOPE: "1", ...extra })
  }
  /** The command has ended and its slot is free. This process is still there for its reader: what a child printed that ended unread, Node throws away. */
  const commandEnded = async (child: ChildProcess) => {
    await until(() => expect(existsSync(path.join(dir, "printed"))).toBe(true))
    await until(() => expect(slotNames()).toEqual([]))
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(child.exitCode, "it waits for its reader").toBeNull()
  }
  /** A landing that has waited for a minute, as it stands in the queue; its ticket. */
  const landingWaits = () => {
    const ticket = path.join(dir, "next")
    mkdirSync(ticket)
    writeFileSync(path.join(ticket, "owner.json"), JSON.stringify({ host: os.hostname(), pid: process.pid, procStart: processStart(process.pid), kind: "suite", train: true, stress: false, low: false, ages: true, token: "made-up", startedAt: Date.now() - 61_000 }))
    const place = path.join(slots, "wait-made-up")
    renameSync(ticket, place)
    return place
  }
  const lines = (text: string) => text.split("\n").filter((line) => /^line \d+ of .* them$/.test(line)).length
  /** Both outputs to their ends, and the exit code. */
  const all = async (child: ChildProcess) => {
    const said = read(child)
    const code = await new Promise<number | null>((resolve) => child.on("close", (status) => resolve(status)))
    return { ...said, code }
  }

  it.each([0, 1])("every line and its own last line arrive, and the exit code %i stays", async (code) => {
    const child = suite(`process.exitCode = ${code}`)
    await commandEnded(child)
    const said = await all(child)
    expect({ code: said.code, lines: lines(said.out) }).toEqual({ code, lines: LINES })
    expect(said.err.trim().split("\n").at(-1)).toMatch(/^heavy: no record of this run: /)
  }, 60_000)

  it("a signal ends it while nobody reads", async () => {
    const child = suite("")
    await commandEnded(child)
    child.kill("SIGTERM")
    expect(await exited(child)).toBe(143)
  }, 60_000)

  it("it still ends a command at its limit of memory", async () => {
    const child = suite("const all = []; const more = () => { all.push(Buffer.alloc(5e7, 1)); if (all.length < 60) setTimeout(more, 10) }; more()", { TSL_HEAVY_MEMORY_LIMIT: "0.4" })
    await commandEnded(child)
    const said = await all(child)
    expect({ code: said.code, lines: lines(said.out) }).toEqual({ code: 137, lines: LINES })
    expect(said.err).toContain("heavy: RED, ended for its memory")
  }, 60_000)

  it("it still gives way to a landing", async () => {
    const child = suite("setInterval(() => {}, 1000)", { TSL_HEAVY_YIELD_LOOK_MS: "50" })
    await until(() => expect(existsSync(path.join(dir, "printed"))).toBe(true))
    landingWaits()
    await until(() => expect(slotNames()).toEqual([]))
    const said = read(child)
    await until(() => expect(said.err).toContain("gave way 1 time(s) so far"))
    await until(() => expect(lines(said.out)).toBe(LINES))
  }, 60_000)

  it("one that gave way and may not start again, as it has no room, holds no slot while it waits for its reader", async () => {
    const room = path.join(dir, "room")
    mkdirSync(path.join(room, "t"), { recursive: true })
    const child = suite("setInterval(() => {}, 1000)", { TSL_HEAVY_YIELD_LOOK_MS: "50", TMPDIR: path.join(room, "t") })
    const err = readable(child.stderr!)
    await until(() => expect(existsSync(path.join(dir, "printed"))).toBe(true))
    const ticket = landingWaits()
    await until(() => expect(err.text).toContain("gave way 1 time(s) so far"))
    // From now on nobody can tell whether there is room.
    renameSync(room, path.join(dir, "gone"))
    writeFileSync(room, "")
    rmSync(ticket, { recursive: true })
    await until(() => expect(err.text).toContain("it cannot be told whether there is room for temporary files"))
    expect(slotNames()).toEqual([])
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(child.exitCode, "it waits for its reader").toBeNull()
    const said = await all(child)
    expect([lines(said.out), said.code]).toEqual([LINES, NO_ROOM])
  }, 60_000)
})
