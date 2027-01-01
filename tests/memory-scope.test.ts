import { type ChildProcess, spawn, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { whenRead } from "../scripts/lib/last-words.mjs"
import { belowGate, belowLanding, belowPreparation, describeDeath, describeRun, enterScope, killOrder, killTree, limitHere, machineMemory, liveFiles, LOW_SLICE, mayGoFirst, mayMove, MEMORY_LIMITS, memoryOfTree, noteLive, reportsLive, scoped, sliceOfRuns, STAND_BACK_WEIGHT, TEST_SLICE, watchTree } from "../scripts/lib/memory-scope.mjs"
import { ANSWER_MAX_MS, FULL_WEIGHT, readLowWeight } from "../scripts/lib/check-slots.mjs"
import setupStandBack, { limitFor } from "../scripts/lib/stand-back.mjs"
import { ratchetVitestArgs } from "../scripts/lib/known-failures.mjs"
import { hasGrown } from "../scripts/lib/test-reuse.mjs"
import { requireOwnQueue } from "./support/own-queue.ts"
import { useCompileCache } from "./support/compile-cache.ts"
import { outputOf, runCommand } from "./support/run-command.mjs"
import { useUserSystemd } from "./support/user-systemd.ts"

useCompileCache()

/** The limit on the memory of one run (T-P6-444), with real processes that take more than a small limit of their own. */

const HEAVY = path.resolve("scripts/heavy.mjs")
const HAS_SYSTEMD = useUserSystemd()

let dir: string
const children: ChildProcess[] = []
const slots = process.env.TSL_SLOT_DIR
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "tsl-memory-test-"))
  // Also for the runs that this process starts itself: with a queue of its own a run is in `TEST_SLICE`, never in the slice of the real ones.
  process.env.TSL_SLOT_DIR = path.join(dir, "slots")
  requireOwnQueue(process.env.TSL_SLOT_DIR, dir)
})
afterEach(async () => {
  for (const child of children.splice(0)) {
    child.stdin?.destroy()
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL")
    await ended(child)
  }
  if (slots === undefined) delete process.env.TSL_SLOT_DIR
  else process.env.TSL_SLOT_DIR = slots
  rmSync(dir, { recursive: true, force: true })
})

const ended = (child: ChildProcess) => new Promise<number | null>((resolve) => (child.exitCode !== null || child.signalCode !== null ? resolve(child.exitCode) : child.on("exit", (code) => resolve(code))))
const environment = (extra: Record<string, string>) => ({
  ...process.env,
  NO_COLOR: "1",
  FORCE_COLOR: undefined,
  TSL_SLOT_DIR: path.join(dir, "slots"),
  TSL_CHECK_SLOT_HELD: "",
  TSL_HEAVY_TOKEN: "",
  TSL_HEAVY_LIVE_DIR: "",
  TSL_HEAVY_MAX_LOAD: "1000000",
  TSL_HEAVY_SETTLE_MS: "0",
  TSL_HEAVY_POLL_MS: "50",
  TSL_HEAVY_MEMORY_LIMIT: "0.4",
  ...extra,
})
/** A run of the queue, its output and how it ended. */
const run = (command: string[], extra: Record<string, string> = {}, options: { cwd?: string } = {}) => {
  const child = spawn(process.execPath, [HEAVY, "--kind", "suite", "--", ...command], { env: environment(extra), stdio: ["ignore", "pipe", "pipe"], ...options })
  children.push(child)
  let out = ""
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (out += chunk))
  // Its rows read the output at the end, and what a killed run had started can have the pipe for a while.
  return { child, ended: new Promise<number | null>((resolve) => whenRead(child, resolve)), out: () => out }
}
/** Takes memory without end, 50 MB at a time, for 20 s at most, and is green if nothing stops it. */
const EATS = "const all = []; const end = Date.now() + 20000; const more = () => { all.push(Buffer.alloc(5e7, 1)); if (Date.now() < end && all.length < 60) setTimeout(more, 10) }; more()"
const eats = [process.execPath, "-e", EATS]
const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return !/^\d+ \(.*\) Z/.test(readFileSync(`/proc/${pid}/stat`, "utf8"))
  } catch {
    return false
  }
}

const WAYS: [string, Record<string, string>][] = [
  [HAS_SYSTEMD ? "in a scope of systemd" : "as this machine can", {}],
  ["watched, without systemd", { TSL_HEAVY_NO_SCOPE: "1" }],
]
describe.each(WAYS)("a run that needs more than its limit, %s", (_way, way) => {
  it("dies alone: a run beside it ends normally", async () => {
    const beside = run(["sh", "-c", `echo in > "${dir}/in"; while [ ! -e "${dir}/go" ]; do sleep 0.05; done; echo done`], way)
    await vi.waitFor(() => expect(existsSync(path.join(dir, "in"))).toBe(true), { timeout: 20_000 })
    const big = run(eats, way)
    expect(await big.ended).toBe(137)
    expect(big.out()).toMatch(/heavy: RED, ended for its memory: the limit is 0\.4 GiB, its peak was (?:0\.[3-9]|1\.\d) GiB\. No test file is known to have been live\. Nothing of this run counts as green\./)
    expect(readdirSync(path.join(dir, "slots")).filter((name) => name.startsWith("slot-"))).toHaveLength(1)
    const unit = /tsl-low-\S+\.scope/.exec(big.out())?.[0]
    expect(unit === undefined, "the two ways").toBe(!HAS_SYSTEMD || "TSL_HEAVY_NO_SCOPE" in way)
    if (unit !== undefined) expect(spawnSync("systemctl", ["--user", "show", unit, "-p", "ActiveState", "--value"], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" }).stdout.trim(), "the dead scope is not left behind as failed").toBe("inactive")
    writeFileSync(path.join(dir, "go"), "")
    expect(await beside.ended).toBe(0)
    expect(beside.out()).toContain("done")
    expect(beside.out()).not.toContain("RED")
  })
  it("is red also when only a child took it and the command says that all is well", async () => {
    const both = run(["sh", "-c", `sleep 30 & echo $! > "${dir}/other"; (sleep 30 & echo $! > "${dir}/orphan"); "${process.execPath}" -e '${EATS}'; echo fine; exit 0`], way)
    expect(await both.ended).toBe(137)
    expect(both.out()).toContain("RED, ended for its memory")
    for (const left of ["other", "orphan"]) await vi.waitFor(() => expect(alive(Number(readFileSync(path.join(dir, left), "utf8"))), left).toBe(false), { timeout: 5000 })
  })
  it("a child with a group of its own dies with it", async () => {
    const child = `const { spawn } = require("node:child_process"); const one = spawn(process.execPath, ["-e", ${JSON.stringify(`${EATS}; setInterval(() => {}, 1000)`)}], { detached: true, stdio: "ignore" }); require("node:fs").writeFileSync(${JSON.stringify(path.join(dir, "eater"))}, String(one.pid)); setTimeout(() => {}, 15000)`
    const both = run([process.execPath, "-e", child], way)
    expect(await both.ended).toBe(137)
    const eater = Number(readFileSync(path.join(dir, "eater"), "utf8"))
    try {
      await vi.waitFor(() => expect(alive(eater)).toBe(false), { timeout: 5000 })
    } finally {
      if (alive(eater)) process.kill(eater, "SIGKILL")
    }
  })
  it("the command has the keys of its records as without a run of the queue, each time", async () => {
    const code = `
      const { sharedPart } = await import(${JSON.stringify(path.resolve("scripts/lib/test-record.mjs"))})
      const { stepHash } = await import(${JSON.stringify(path.resolve("scripts/lib/step-record.mjs"))})
      const root = process.cwd()
      console.log("KEYS", JSON.stringify(sharedPart(root)), stepHash({ file: "x", path: "package.json", inputs: { files: ["package.json"] } }, { root }), process.env.INVOCATION_ID ?? "")`
    const command = [process.execPath, "--input-type=module", "-e", code]
    const keys = (text: string) => /KEYS .*/.exec(text)?.[0]
    const plain = keys(spawnSync(command[0]!, command.slice(1), { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL", env: { ...environment(way), INVOCATION_ID: undefined } }).stdout)
    expect(plain).toMatch(/^KEYS "(?:[^" ]+ [0-9a-f]{64}(?:\\n|(?="))){10,}" [0-9a-f]{64} $/)
    for (const _ of [1, 2]) {
      const queued = run(command, { ...way, INVOCATION_ID: "of a unit around the queue" })
      expect(await queued.ended, queued.out()).toBe(0)
      expect(keys(queued.out())).toBe(plain)
    }
  })
  it("says how much memory a green run took", async () => {
    const green = run([process.execPath, "-e", "const a = Buffer.alloc(2e8, 1); setTimeout(() => a, 2500)"], way)
    expect(await green.ended).toBe(0)
    expect(green.out()).toMatch(/heavy: (?:at most 0\.[2-3] GiB of memory counted, 0\.[2-3] of it held|its processes held at most 0\.[2-3] GiB of memory), limit 0\.4\n/)
  })
  it("starts the command as it is written, and says when there is none", async () => {
    const said = run([process.execPath, "-e", "console.log(process.argv.slice(1).join('|'))", "$HOME", "$$", "a  b", "${PATH}", "%n", "*"], way)
    expect(await said.ended).toBe(0)
    expect(said.out()).toContain("\n$HOME|$$|a  b|${PATH}|%n|*\n")
    expect(await run(["no-such-command-here"], way).ended).toBe(127)
  })
  it("names the test files that were live, and not those that had ended", async () => {
    symlinkSync(path.resolve("node_modules"), path.join(dir, "node_modules"))
    const test = (name: string, body: string) => writeFileSync(path.join(dir, name), `import { it } from "vitest"\nit("x", async () => { ${body} }, 60000)\n`)
    writeFileSync(path.join(dir, "vitest.config.mjs"), `export default { test: { fileParallelism: false, pool: "threads" } }\n`)
    test("quick.test.mjs", `/* the larger file runs first: ${"x".repeat(5000)} */`)
    test("big.test.mjs", "const all = []; for (let i = 0; i < 80; i++) { all.push(Buffer.alloc(5e7, 1)); await new Promise((r) => setTimeout(r, 20)) }")
    symlinkSync(path.resolve("scripts"), path.join(dir, "scripts"))
    for (const command of [["npx", "vitest", "run"], ["npx", ...ratchetVitestArgs(path.join(dir, "report.json"))]]) {
      // Else npx asks its registry for a newer npm, and writes into the cache of the user.
      const both = run(command, { ...way, TSL_HEAVY_MEMORY_LIMIT: "1.5", npm_config_update_notifier: "false", npm_config_cache: path.join(dir, "npm") }, { cwd: dir })
      expect(await both.ended).toBe(137)
      expect(both.out()).toMatch(/✓ quick\.test\.mjs/)
      expect(both.out(), command.length === 3 ? "a suite" : "as the full check starts it").toContain("Live test files: big.test.mjs. Nothing")
    }
  })
})

describe("scripts/lib/memory-scope.mjs", () => {
  /** A shell and below it a program with 300 MB, which ends when this process closes its input or is gone, however that happens. */
  const holder = async () => {
    const script = 'const a = Buffer.alloc(3e8, 1); console.log(process.pid); process.stdin.resume().on("close", () => process.exit(a.length === 0 ? 1 : 0))'
    const child = spawn("sh", ["-c", `"${process.execPath}" -e '${script}'; :`], { stdio: ["pipe", "pipe", "ignore"] })
    children.push(child)
    return { child, below: Number(await new Promise<string>((resolve) => child.stdout.once("data", (data: Buffer) => resolve(data.toString())))) }
  }
  it("adds up a process and all below it", async () => {
    const { child } = await holder()
    expect(memoryOfTree(child.pid!)).toBeGreaterThan(0.27)
    let over = 0
    const stop = watchTree(child.pid!, { limit: 0.1, over: () => over++, everyMs: 10 })
    await vi.waitFor(() => expect(over).toBe(1))
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(over, "told once").toBe(1)
    expect(stop()).toBeGreaterThan(0.27)
  })
  it("the program of the row above does not outlive it, also when only the shell is ended: one ran for three hours after a run that was stopped", async () => {
    const { child, below } = await holder()
    child.kill("SIGKILL")
    await ended(child)
    expect(alive(below)).toBe(true)
    child.stdin!.destroy()
    await vi.waitFor(() => expect(alive(below)).toBe(false), 10_000)
  })
  it("a note of a live file lasts until it is taken away", () => {
    const live = path.join(dir, "live")
    const [first, second] = [noteLive("b.test.ts", live), noteLive("a.test.ts", live)]
    expect(liveFiles(live)).toEqual(["a.test.ts", "b.test.ts"])
    first()
    expect(liveFiles(live)).toEqual(["a.test.ts"])
    second()
    expect(liveFiles(live)).toEqual([])
    expect(liveFiles(path.join(dir, "none"))).toEqual([])
    expect(describeDeath({ limit: 16, peak: null, live: ["a", "b"] })).toBe("RED, ended for its memory: the limit is 16 GiB. Live test files: a, b. Nothing of this run counts as green.")
    expect(describeDeath({ limit: 16, peak: 3, live: [] })).toMatch(/^RED, ended for the memory of the machine, not for its own: the limit is 16 GiB, its peak was 3\.0 GiB\./)
  })
  it("names a test file that takes a gigabyte and twice what it took", () => {
    expect([hasGrown(1024, 512), hasGrown(1024, 513), hasGrown(1023, 100), hasGrown(9000, undefined)]).toEqual([true, false, false, false])
  })
  it.each<[string, string[], number]>([
    ["npx vitest", ["npx", "vitest", "run", "packages/front"], 2],
    ["its program", ["node_modules/.bin/vitest", "run"], 2],
    ["another command", ["node", "scripts/record-tsir.mjs", "vitest", "run"], 0],
    ["one that is no run", ["npx", "vitest", "list"], 0],
    ["one with reporters of its own", ["npx", "vitest", "run", "--reporter=json"], 0],
  ])("adds the reporter to vitest and to nothing else: %s", (_title, command, added) => {
    expect(reportsLive(command)).toHaveLength(added)
  })
})

/** The processes with `mark` among their words that still run. */
const marked = (mark: string): number[] =>
  readdirSync("/proc").filter((name) => /^\d+$/.test(name)).map(Number).filter((pid) => {
    try {
      return readFileSync(`/proc/${pid}/cmdline`, "utf8").includes(mark) && alive(pid)
    } catch {
      return false
    }
  })

/** Each starts processes until it is ended. Were it not, it would stop by its count, and what it started ends after 30 s. */
const STARTERS: [string, (mark: string) => string, { rounds: number; from: number }?][] = [
  // A second starter in a session of its own, and everything it starts in another one.
  ["with sessions of their own", (mark) => `L='i=0; while [ $i -lt 1500 ]; do i=$((i+1)); setsid sleep 30.${mark} & done; sleep 30.${mark}'; setsid sh -c "$L" & eval "$L"`],
  // The end of the first shell wakes the last one, which has a group of its own in the same session: it needs several rounds to show.
  ["by a shell that the kernel wakes", (mark) => `for i in $(seq 200); do sleep 30.${mark} & done; set -m; bash -c 'trap "" HUP; i=0; while [ $i -lt 1500 ]; do i=$((i+1)); setsid sleep 30.${mark} & sleep 0.002; done' & sleep 30.${mark}`, { rounds: 5, from: 220 }],
  // The same for one whose parent has ended, when the leader of its group is killed before it.
  ["by a shell without a parent that the kernel wakes", (mark) => `export S='trap "" HUP; i=0; while [ $i -lt 1500 ]; do i=$((i+1)); setsid sleep 30.${mark} & sleep 0.002; done'; set -m; bash -c '(bash -c "$S" &); exec sleep 30.${mark}' & set +m; for i in $(seq 200); do sleep 30.${mark} & done; sleep 30.${mark}`, { rounds: 5, from: 220 }],
  // Each starts the next one and ends, so that none is there for long and none has a parent.
  ["one after the other", (mark) => `: ${mark}; f() { [ $1 -gt 0 ] && f $(($1-1)) & }; f 30000; f 30000; sleep 30.${mark}`],
]
describe.runIf(process.platform === "linux").each([["in a scope", true], ["without systemd", false]] as const)("killTree while the run starts processes, %s (T-P6-510)", (_way, inScope) => {
  const once = async (script: (mark: string) => string, from: number) => {
    const mark = `${process.pid}${Math.random().toString().slice(2, 12)}`
    const beside = [false, true].map((detached) => spawn("sleep", ["30"], { stdio: "ignore", detached }))
    const scope = inScope ? scoped(4)! : null
    const words = [...(scope?.words ?? []), "bash", "-c", script(mark)]
    const child = spawn(words[0]!, words.slice(1), { stdio: "ignore", detached: true })
    children.push(...beside, child)
    try {
      // Those of all looks together: of processes that each start the next one and end, one look on a busy machine seldom meets three. No longer than
      // what the script started lives, 30 s, else there would be nothing left to end.
      const seen = new Set<number>()
      await vi.waitFor(() => {
        for (const pid of marked(mark)) seen.add(pid)
        expect(seen.size).toBeGreaterThan(from)
      }, { timeout: 27_000, interval: 5 })
      await new Promise((resolve) => setTimeout(resolve, 100))
      killTree(child.pid!)
      await ended(child)
      await vi.waitFor(() => expect(marked(mark)).toEqual([]), { timeout: 5000 })
      await new Promise((resolve) => setTimeout(resolve, 100))
      expect(marked(mark)).toEqual([])
      expect(beside.map((one) => alive(one.pid!))).toEqual([true, true])
      // Not the kernel, for the memory of the scope.
      if (scope !== null) expect(spawnSync("systemctl", ["--user", "show", scope.unit, "-p", "Result"], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" }).stdout).toBe("Result=success\n")
    } finally {
      for (let left = marked(mark); left.length > 0; left = marked(mark)) for (const pid of left) if (alive(pid)) process.kill(pid, "SIGKILL")
    }
  }
  it.runIf(HAS_SYSTEMD || !inScope).each(STARTERS)("nothing is left of those %s, and what is beside it goes on", async (_title, script, { rounds, from } = { rounds: 1, from: 2 }) => {
    for (let round = 0; round < rounds; round++) await once(script, from)
  }, 180_000)
})

it.runIf(HAS_SYSTEMD)("killTree ends with the scope what has no parent, group or session of the run any more (T-P6-510)", async () => {
  const words = [...scoped(1)!.words, "sh", "-c", `setsid sh -c 'setsid sleep 30 & echo $! > "${dir}/lost"'; sleep 30`]
  const child = spawn(words[0]!, words.slice(1), { stdio: "ignore", detached: true })
  children.push(child)
  const lost = await vi.waitFor(() => Number(/^\d+\n/.exec(readFileSync(path.join(dir, "lost"), "utf8"))![0]), { timeout: 20_000 })
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(alive(lost)).toBe(true)
  killTree(child.pid!)
  await vi.waitFor(() => expect(alive(lost)).toBe(false), { timeout: 5000 })
}, 60_000)

it.runIf(HAS_SYSTEMD)("a run that is interrupted leaves no child with a session of its own (T-P6-510)", async () => {
  const both = run(["sh", "-c", `setsid sleep 30 & echo $! > "${dir}/apart"; wait`])
  const apart = await vi.waitFor(() => Number(/^\d+\n/.exec(readFileSync(path.join(dir, "apart"), "utf8"))![0]), { timeout: 20_000 })
  expect(alive(apart)).toBe(true)
  both.child.kill("SIGTERM")
  await both.ended
  await vi.waitFor(() => expect(alive(apart)).toBe(false), { timeout: 5000 })
}, 60_000)

/** `killTree` on a machine that is only a table: nothing real is signalled. The run is 100, this process 50, whoever started it 40. */
describe("killTree and the processes of others, on a made-up table (T-P6-510)", () => {
  type Row = { parent: number; group: number; session: number; start: string; stopped?: boolean; neverStops?: boolean; in?: string }
  const machine = (table: Record<number, Row>, afterLook: (look: number, all: Map<number, Row>) => void = () => {}, beforeLook: (look: number, all: Map<number, Row>) => void = () => {}) => {
    const all = new Map(Object.entries(table).map(([pid, row]) => [Number(pid), row]))
    const signalled: string[] = []
    const ended: string[] = []
    const said: string[] = []
    let looks = 0
    let time = 0
    const hit = (pid: number, signal: string) => {
      const row = all.get(pid)
      if (row === undefined) return
      signalled.push(`${pid}/${row.start} ${signal}`)
      if (signal === "SIGKILL") all.delete(pid)
      else row.stopped = row.neverStops !== true
    }
    return {
      signalled, ended, said,
      say: (message: string) => void said.push(message),
      self: 50,
      processes: () => {
        beforeLook(looks + 1, all)
        const seen = new Map([...all].map(([pid, row]) => [pid, { ...row }]))
        afterLook(++looks, all)
        return seen
      },
      processOf: (pid: number) => all.get(pid) ?? null,
      isStill: (pid: number) => all.get(pid)?.stopped ?? true,
      send: (pid: number, signal: string) => (pid > 0 ? hit(pid, signal) : [...all].filter(([, row]) => row.group === -pid).forEach(([one]) => hit(one, signal))),
      groupOf: (pid: number) => `0::${all.get(pid)?.in ?? "/session.service"}\n`,
      endScope: (scope: string) => void ended.push(scope),
      now: () => (time += 0.5),
      pause: () => void (time += 1),
    }
  }
  const own = { 40: { parent: 1, group: 40, session: 40, start: "a" }, 50: { parent: 40, group: 40, session: 40, start: "a" } }
  const run = { ...own, 100: { parent: 50, group: 100, session: 100, start: "a" }, 101: { parent: 100, group: 101, session: 101, start: "a" } }
  const stranger = { parent: 1, group: 101, session: 101, start: "b" }

  it("ends the run and nothing around it", () => {
    const table = machine(structuredClone({ ...run, 60: { parent: 50, group: 40, session: 40, start: "a" }, 70: { parent: 1, group: 70, session: 70, start: "a" } }))
    killTree(100, table)
    expect([...new Set(table.signalled)].sort()).toEqual(["100/a SIGKILL", "100/a SIGSTOP", "101/a SIGKILL", "101/a SIGSTOP"])
  })
  // The number 101 goes to another process, which leads a group and has a child: after the look that found it, and after a later one.
  it.each([1, 2, 3])("a number that has another process since look %i is not signalled, nor its group, nor what that one started", (since) => {
    const table = machine(structuredClone(run), (look, all) => {
      if (look !== since) return
      all.set(101, { ...stranger })
      all.set(102, { parent: 101, group: 101, session: 101, start: "b" })
    })
    killTree(100, table)
    expect(table.signalled.filter((one) => one.includes("/b"))).toEqual([])
    expect(table.signalled).toContain("100/a SIGKILL")
  })
  // The end of a parent wakes a stopped group below it.
  it("a process is killed before the one that started it, and one that was woken is stopped again", () => {
    const deep = Object.fromEntries([102, 103, 104].map((pid) => [pid, { parent: pid - 1, group: 100, session: 100, start: "a" }]))
    const table = machine(structuredClone({ ...run, ...deep, 99: { parent: 104, group: 99, session: 100, start: "a" } }), undefined, (look, all) => {
      if (look !== 2) return
      all.get(99)!.stopped = false
      all.set(105, { parent: 1, group: 100, session: 100, start: "a" }) // so that it looks once more
    })
    killTree(100, table)
    expect(table.signalled.filter((one) => one.endsWith("SIGKILL"))).toEqual([99, 104, 103, 102, 101, 100, 105].map((pid) => `${pid}/a SIGKILL`))
    expect(table.signalled.filter((one) => one === "99/a SIGSTOP").length).toBeGreaterThan(1)
    expect(table.said).toEqual([])
  })
  it.each<[string, Record<number, [parent: number, group: number, session: number]>, [before: number, after: number][]]>([
    ["one without a parent before the leader of its group", { 100: [50, 100, 100], 101: [100, 101, 100], 102: [1, 101, 100] }, [[102, 101], [101, 100]]],
    ["what it started before it", { 100: [50, 100, 100], 101: [100, 101, 100], 102: [1, 101, 100], 103: [102, 101, 100], 104: [102, 104, 100] }, [[103, 102], [104, 102], [102, 101], [101, 100]]],
    ["it also when the leader has ended and another member ties the group", { 100: [50, 100, 100], 105: [100, 105, 100], 106: [105, 101, 100], 102: [1, 101, 100] }, [[102, 106], [106, 105], [105, 100]]],
    ["one whose parent is in another session", { 100: [50, 100, 100], 101: [100, 101, 100], 107: [100, 107, 107], 102: [107, 101, 100] }, [[102, 101], [102, 107], [101, 100], [107, 100]]],
    ["every process once also where no order is right", { 100: [50, 100, 100], 102: [1, 101, 100], 103: [102, 103, 100], 104: [103, 101, 100] }, [[104, 100]]],
  ])("kills %s", (_title, rows, order) => {
    const got = killOrder(100, new Map(Object.entries(rows).map(([pid, [parent, group, session]]) => [Number(pid), { parent, group, session }])))
    expect([...got].sort()).toEqual(Object.keys(rows).map(Number).sort())
    for (const [before, after] of order) expect(got.indexOf(before), `${before} before ${after} in ${got.join(" ")}`).toBeLessThan(got.indexOf(after))
  })
  it("gives up waiting after 5 s, says so, and ends also what the last look found", () => {
    let next = 200
    const table = machine(structuredClone({ ...run, 101: { ...run[101], neverStops: true } }), undefined, (_look, all) => void all.set(next++, { parent: 101, group: 101, session: 101, start: "a" }))
    killTree(100, table)
    expect(table.said).toEqual([expect.stringMatching(/^killTree: after 5 s not every process below 100 was stopped; \d+ are ended/)])
    expect(table.signalled).toContain(`${next - 1}/a SIGKILL`)
  })
  it.each<[string, string, string, string[]]>([
    ["made for the run by this process", "/app.slice/tsl-run-50-ab.scope", "/session.service", ["/app.slice/tsl-run-50-ab.scope"]],
    ["made by a process of the run", "/app.slice/tsl-check-100-ab.scope", "/session.service", ["/app.slice/tsl-check-100-ab.scope"]],
    ["of a run that stands back (T-P6-447)", "/app.slice/tsl-low-50-ab.scope", "/session.service", ["/app.slice/tsl-low-50-ab.scope"]],
    ["that this process is in too", "/app.slice/tsl-run-50-ab.scope", "/app.slice/tsl-run-50-ab.scope", []],
    ["of the run around it, which this process has left", "/app.slice/tsl-run-40-ab.scope", "/app.slice/tsl-check-50-cd.scope", []],
    ["of the session", "/app.slice/hc-hold-50-ab.scope", "/session.service", []],
  ])("a scope %s", (_title, ofRun, ofSelf, ended) => {
    const table = machine(structuredClone({ ...run, 50: { ...own[50], in: ofSelf }, 100: { ...run[100], in: ofRun } }))
    killTree(100, table)
    expect(table.ended).toEqual(ended)
    expect(table.signalled).toContain("101/a SIGKILL")
  })
})

describe("a package suite (T-P6-444)", () => {
  it.skipIf(!HAS_SYSTEMD)("that dies of its memory in a scope after a green summary has no record, and one that lives has", async () => {
    const root = path.join(dir, "tree")
    const bin = path.join(dir, "elan/bin")
    const put = (file: string, text: string, mode = 0o644) => {
      mkdirSync(path.dirname(file), { recursive: true })
      writeFileSync(file, text, { mode })
    }
    put(path.join(root, "packages/demo/a.ts"), "export const a = 1\n")
    put(path.join(root, "pnpm-lock.yaml"), "lock\n")
    put(path.join(root, ".gitignore"), "node_modules/\n.tmp/\n")
    put(path.join(root, "node_modules/.pnpm/lock.yaml"), "lock\n")
    for (const name of ["node", "lake", "lean", "z3"]) put(path.join(bin, name), "#!/bin/sh\necho version 1\n", 0o755)
    put(path.join(bin, "npx"), `#!/bin/sh\nprintf ' Test Files  1 passed (1)\\n      Tests  7 passed (7)\\n'\n[ -e "${dir}/calm" ] || "${process.execPath}" -e '${EATS}'\nexit 0\n`, 0o755)
    const git = (...args: string[]) => expect(spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: root, timeout: 60_000, killSignal: "SIGKILL" }).status).toBe(0)
    git("init", "-q")
    git("add", "-A")
    git("commit", "-qm", "x")
    const suite = async () => {
      const one = run(["npx", "vitest", "run", "packages/demo"], { PATH: `${bin}:${process.env.PATH}`, HOME: dir, ELAN_HOME: path.join(dir, "elan"), XDG_CACHE_HOME: path.join(dir, "cache"), TMPDIR: path.join(root, ".tmp"), GITHUB_ACTIONS: "" }, { cwd: root })
      return { code: await one.ended, out: one.out() }
    }
    const dead = await suite()
    expect(dead).toMatchObject({ code: 137, out: expect.stringContaining("heavy: RED, ended for its memory") })
    expect(dead.out).not.toMatch(/RECORDED|no scope of systemd here/)
    writeFileSync(path.join(dir, "calm"), "")
    expect((await suite()).out).toContain("RECORDED")
    expect((await suite()).out).toContain("REUSED")
  })
})

describe("a check nobody put into a scope", () => {
  it.skipIf(!HAS_SYSTEMD)("enters one, outlives the process the kernel ends in it, and knows of it", () => {
    mkdirSync(path.join(dir, "x"))
    const script = `
      import { spawnSync } from "node:child_process"
      import { enterScope } from ${JSON.stringify(path.resolve("scripts/lib/memory-scope.mjs"))}
      const scope = enterScope(0.4)
      const before = scope.kills()
      const { signal } = spawnSync(process.execPath, ["-e", ${JSON.stringify(EATS)}])
      console.log(JSON.stringify([before, signal, scope.kills(), scope.inside, scope.stop().peak > 0.3]))`
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", timeout: 30_000, killSignal: "SIGKILL" })
    expect(JSON.parse(result.stdout)).toEqual([0, "SIGKILL", 1, true, true])
  })
  it.skipIf(!HAS_SYSTEMD)("cannot say that nothing died when it was moved to another scope in between: the counts are of two groups", () => {
    const script = `
      import { enterScope, harmSince } from ${JSON.stringify(path.resolve("scripts/lib/memory-scope.mjs"))}
      const answers = []
      enterScope(1)
      const [across, within] = [harmSince(), harmSince()]
      answers.push(within())
      enterScope(1)
      console.log(JSON.stringify([...answers, across()]))`
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", timeout: 30_000, killSignal: "SIGKILL" })
    expect(JSON.parse(result.stdout), result.stderr).toEqual([null, expect.stringMatching(/^nobody can tell here/)])
  })
  it.skipIf(!HAS_SYSTEMD)("is red also when its step overlooks the death of a child, and that step has no record", () => {
    const steps = path.join(dir, "steps")
    mkdirSync(steps)
    writeFileSync(path.join(steps, "70-eats.mjs"), `
      import { spawnSync } from "node:child_process"
      import { existsSync } from "node:fs"
      export const title = "eats"
      export const inputs = { files: ["package.json"] }
      export function run() { if (!existsSync(${JSON.stringify(path.join(dir, "calm"))})) console.log("RAN", spawnSync(process.execPath, ["-e", ${JSON.stringify(EATS)}]).signal); return 0 }`)
    const check = () => {
      const { status, stdout, stderr } = spawnSync(process.execPath, ["scripts/run-check.mjs", "--step", "70-eats"], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL", env: environment({ TSL_CHECK_STEPS_DIR: steps, TSL_PARTIAL_OK: "1", TSL_CHECK_FRESH: "", GITHUB_ACTIONS: "", XDG_CACHE_HOME: path.join(dir, "cache") }) })
      return { status, out: `${stdout}${stderr}` }
    }
    const records = () => (existsSync(path.join(dir, "cache/tslean/check-steps")) ? readdirSync(path.join(dir, "cache/tslean/check-steps")) : [])
    const { status, out } = check()
    expect(out).toContain("RAN SIGKILL")
    expect(out).toContain("run-check: RED, ended for its memory: the limit is 0.4 GiB")
    expect(out).toContain("run-check: 70-eats: no record: the kernel ended a process for its memory while it ran")
    expect(out).not.toContain("all steps passed")
    expect(status).toBe(137)
    expect(records()).toEqual([])
    writeFileSync(path.join(dir, "calm"), "")
    expect(check().status).toBe(0)
    expect(records(), "a step that ends well has one").toHaveLength(1)
  })
})

/** T-P6-447: what nobody waits for stands back. */
describe("the weight of a run", () => {
  const LIB = JSON.stringify(path.resolve("scripts/lib/memory-scope.mjs"))
  const WHERE = `const { readFileSync } = require("node:fs"); const group = readFileSync("/proc/self/cgroup", "utf8").trim().slice(3); console.log("AT " + group.split("/").slice(group.includes("${TEST_SLICE}") ? -2 : -1).join("/") + " " + readFileSync("/sys/fs/cgroup" + group + "/cpu.weight", "utf8").trim())`
  const heavy = (kind: string, ...flags: string[]) => {
    const { code, stdout, stderr } = runCommand(process.execPath, [HEAVY, "--kind", kind, ...flags, "--", process.execPath, "-e", WHERE], { env: environment({}) })
    expect(code, stderr).toBe(0)
    return /AT (.*)/.exec(stdout)?.[1]
  }
  it.skipIf(!HAS_SYSTEMD)("a suite has a low one; one of a landing, and a full check, have the normal one", () => {
    expect(heavy("suite")).toMatch(new RegExp(`^${TEST_SLICE}/tsl-low-.* ${STAND_BACK_WEIGHT}$`))
    expect(heavy("suite", "--train")).toMatch(/^tsl-run-.* 100$/)
    expect(heavy("full")).toMatch(/^tsl-run-.* 100$/)
  })
  it.skipIf(!HAS_SYSTEMD)("a full check has half of it while the last answer about main is young, and the whole when that gets old during the run (T-P6-799)", () => {
    const answered = (ago: number) => writeFileSync(path.join(dir, "slots", "main-answer.json"), JSON.stringify({ at: Date.now() - ago }))
    mkdirSync(path.join(dir, "slots"), { recursive: true })
    answered(60_000)
    expect(heavy("full")).toMatch(new RegExp(`^tsl-run-.* ${FULL_WEIGHT}$`))
    answered(60_000)
    expect(heavy("full", "--train"), "a landing waits for this one").toMatch(/^tsl-run-.* 100$/)
    answered(ANSWER_MAX_MS)
    expect(heavy("full")).toMatch(/^tsl-run-.* 100$/)
    // Writes each weight once, until the whole one is there.
    const follow = `const fs = require("node:fs"); const file = "/sys/fs/cgroup" + fs.readFileSync("/proc/self/cgroup", "utf8").trim().slice(3) + "/cpu.weight"; let last; setInterval(() => { const now = fs.readFileSync(file, "utf8").trim(); if (now !== last) console.log("WEIGHT " + (last = now)); if (now === "100") process.exit() }, 20)`
    answered(ANSWER_MAX_MS - 5000)
    const { code, stdout, stderr } = runCommand(process.execPath, [HEAVY, "--kind", "full", "--", process.execPath, "-e", follow], { env: environment({ TSL_HEAVY_YIELD_LOOK_MS: "50" }), limitMs: 40_000 })
    expect([code, stdout.match(/WEIGHT \d+/g)], stderr).toEqual([0, [`WEIGHT ${FULL_WEIGHT}`, "WEIGHT 100"]])
    expect(stderr).toMatch(/this full check has the weight 50 of 100, until \d\d:\d\d at the latest\n[^]*this full check has the weight of a landing now, 100\n/)
  }, 60_000)

  /**
   * Runs a command that has none of our own starters above it: a gate may wait for these rows themselves, and a scope keeps the parents. The shell that
   * starts the command ends first, and init or the user's systemd takes the command over. As a service of systemd it would be outside the view and the record of this file.
   */
  const adopted = (command: string[], env: Record<string, string | undefined> = environment({})) => {
    const starts = `(while kill -0 $$ 2>/dev/null; do sleep 0.02; done; "$@" > "$TO/out" 2> "$TO/err" < /dev/null; echo $? > "$TO/part"; mv "$TO/part" "$TO/code") > /dev/null 2>&1 &`
    const waits = `sh -c "$0" sh "$@"; until [ -e "$TO/code" ]; do sleep 0.02; done; cat "$TO/out"; cat "$TO/err" >&2; exit "$(cat "$TO/code")"`
    return runCommand("sh", ["-c", waits, starts, ...command], { env: { ...env, TO: mkdtempSync(path.join(dir, "adopted-")) } })
  }
  const written = (script: string, file = "x.mjs") => {
    const at = path.join(dir, file)
    mkdirSync(path.dirname(at), { recursive: true })
    writeFileSync(at, script)
    return at
  }
  /** Runs `script` in a scope with this weight, or in the group of a check that somebody waits for. A scope of its own first: these rows may themselves run in one of the queue. */
  const node = (script: string, file?: string, scope: string[] = []) => adopted(["systemd-run", "--user", "--scope", "--quiet", ...scope, process.execPath, written(script, file)])
  const ASIDE = `import { createRequire } from "node:module"\nimport { limitHere } from ${LIB}\nconst require = createRequire(import.meta.url)\nconsole.log(await limitHere(2), await limitHere(1))\n${WHERE}`
  it.skipIf(!HAS_SYSTEMD)("a run outside the queue moves once, for a low weight and a limit; not one that has a limit, or one of the queue; below a gate it keeps the normal weight (T-P6-706)", () => {
    expect(node(ASIDE).stdout).toMatch(new RegExp(`^true false\nAT ${TEST_SLICE}/tsl-low-.* ${STAND_BACK_WEIGHT}\n$`))
    expect(node(ASIDE, "x.mjs", ["-p", "CPUWeight=20"]).stdout).toMatch(new RegExp(`^true false\nAT ${TEST_SLICE}/tsl-low-.* 20\n$`))
    expect(node(ASIDE, "x.mjs", ["-p", "MemoryMax=4G"]).stdout, "it would lose the limit that somebody gave it").toMatch(/^false false\nAT run-.* 100\n$/)
    expect(node(ASIDE, "x.mjs", [`--unit=tsl-run-${process.pid}-row.scope`]).stdout).toMatch(/^false false\nAT tsl-run-.* 100\n$/)
    for (const gate of ["scripts/gate.mjs", "scripts/gate-together.mjs"]) expect(node(`import { spawnSync } from "node:child_process"\nprocess.stdout.write(spawnSync("sh", ["-c", "node " + ${JSON.stringify(path.join(dir, "x.mjs"))} + "; exit 0"]).stdout)`, gate).stdout, gate).toMatch(/^true false\nAT tsl-check-.* 100\n$/)
  })
  it.skipIf(!HAS_SYSTEMD)("a single step stands back, unless a gate runs it", () => {
    const steps = path.join(dir, "steps")
    mkdirSync(steps)
    writeFileSync(path.join(steps, "70-where.mjs"), `import { createRequire } from "node:module"\nexport const title = "where"\nexport function run() { const require = createRequire(import.meta.url); ${WHERE}; return 0 }`)
    const script = `import { spawnSync } from "node:child_process"\nconst { stdout, stderr } = spawnSync(process.execPath, ["scripts/run-check.mjs", "--step", "70-where"], { cwd: ${JSON.stringify(process.cwd())}, encoding: "utf8", env: { ...process.env, TSL_CHECK_STEPS_DIR: ${JSON.stringify(steps)}, TSL_CHECK_FRESH: "", GITHUB_ACTIONS: "" } })\nprocess.stdout.write(stdout + stderr)`
    expect(node(script).stdout).toMatch(new RegExp(`^AT ${TEST_SLICE}/tsl-low-.* ${STAND_BACK_WEIGHT}$`, "m"))
    expect(node(script, "scripts/gate.mjs").stdout).toMatch(/^AT tsl-check-.* 100$/m)
  })
  it("a gate is one of those that started the process, not a program that names it", () => {
    const asks = (file: string) => adopted([process.execPath, written(`import { belowGate } from ${LIB}\nconsole.log(belowGate())`, file)]).stdout
    expect(asks("x.mjs")).toBe("false\n")
    expect(asks("scripts/gate-other.mjs")).toBe("false\n")
    if (existsSync("/proc/self/status")) expect(asks("scripts/gate.mjs")).toBe("true\n")
  })
  it.skipIf(!HAS_SYSTEMD)("two runs that stand back are in one slice with that weight, which the queue takes for one that gives way; one that a landing waits for is beside it (T-P6-709)", async () => {
    const group = 'cut -d: -f3 /proc/self/cgroup'
    const waits = `${group} > "$0"; while [ ! -e "${dir}/go" ]; do sleep 0.05; done`
    const said = (file: string) => (existsSync(path.join(dir, file)) ? readFileSync(path.join(dir, file), "utf8").trim() : "")
    const start = (file: string, words: string[]) => {
      const child = spawn(words[0]!, [...words.slice(1), "sh", "-c", waits, path.join(dir, file)], { env: environment({}), stdio: "ignore" })
      children.push(child)
      return ended(child)
    }
    const all = [start("one", scoped(1, { low: true })!.words), start("two", [process.execPath, path.resolve("scripts/low.mjs"), "--"]), start("landing", scoped(1)!.words)]
    await vi.waitFor(() => expect(["one", "two", "landing"].map(said)).not.toContain(""), 20_000)
    const slice = path.dirname(said("one"))
    expect(path.basename(slice)).toBe(TEST_SLICE)
    expect(path.dirname(said("two"))).toBe(slice)
    expect(path.dirname(said("landing"))).toBe(path.dirname(slice))
    const beside = path.join("/sys/fs/cgroup", path.dirname(slice))
    expect(sliceOfRuns()).toBe(beside)
    expect(readLowWeight(beside).get(TEST_SLICE)?.weight).toBe(STAND_BACK_WEIGHT)
    writeFileSync(path.join(dir, "go"), "")
    expect(await Promise.all(all)).toEqual([0, 0, 0])
  })

  /** The files of `/proc` and `/sys` that decide, with this process in `group`; a file that is not named is not there. */
  type Started = Record<number, readonly [parent: number, ...words: string[]]>
  const machine = ({ group = "/user.slice/app.scope", weight, memory, started = {} }: { group?: string | null; weight?: string; memory?: string; started?: Started } = {}) => {
    const files = new Map<string, string>()
    if (group !== null) files.set("/proc/self/cgroup", `0::${group}\n`)
    if (weight !== undefined) files.set(`/sys/fs/cgroup${group}/cpu.weight`, `${weight}\n`)
    if (memory !== undefined) files.set(`/sys/fs/cgroup${group}/memory.max`, `${memory}\n`)
    for (const [pid, [parent, ...words]] of Object.entries(started)) {
      files.set(`/proc/${pid}/cmdline`, words.map((word) => `${word}\0`).join(""))
      files.set(`/proc/${pid}/status`, `Name:\tx\nPid:\t${pid}\nPPid:\t${parent}\nTracerPid:\t0\n`)
    }
    return (file: string) => files.get(file) ?? null
  }
  it("which run may move, and with which weight: one in a scope without a limit on its memory (T-P6-706)", () => {
    const low = { weight: STAND_BACK_WEIGHT }
    const below = (...gate: string[]) => ({ [process.pid]: [7, "node", "vitest"], 7: [1, "node", ...gate] }) as const
    expect(mayMove(machine())).toEqual(low)
    expect(mayMove(machine({ weight: "100", memory: "max" }))).toEqual(low)
    expect(mayMove(machine({ weight: "200" }))).toEqual(low)
    expect(mayMove(machine({ started: { [process.pid]: [7, "node", "vitest"], 7: [1, "sh"] } }))).toEqual(low)
    expect(mayMove(machine({ weight: "20" })), "a weight and no limit: so was the run that took 68 GiB").toEqual({ weight: 20 })
    expect(mayMove(machine({ started: below("scripts/gate.mjs") })), "a landing waits for it").toEqual({ weight: null })
    expect(mayMove(machine({ started: below("scripts/gate.mjs", "--only", "guards") })), "no landing waits for one check (T-P6-703)").toEqual(low)
    expect(mayMove(machine({ memory: "4294967296" })), "it has a limit").toBe(null)
    expect(mayMove(machine({ weight: "20", memory: "4294967296" })), "it has both").toBe(null)
    for (const kind of ["low", "run", "check"]) expect(mayMove(machine({ group: `/user.slice/tsl-${kind}-1-a.scope` })), kind).toBe(null)
    expect(mayMove(machine({ group: null })), "nobody can say").toBe(null)
  })
  it("which run a gate waits for: one that it started, over any number of others", () => {
    const below = (...gate: string[]) => belowGate(30, machine({ started: { 30: [20, "node", "run-check.mjs"], 20: [10, "sh", "-c", "x"], 10: [1, ...gate] } }))
    expect(below("node", "/home/x/scripts/gate.mjs", "--stress")).toBe(true)
    expect(below("node", "scripts/gate-together.mjs")).toBe(true)
    expect(below("node", "scripts/gate-other.mjs")).toBe(false)
    expect(below("node", "scripts/gate.mjs.bak")).toBe(false)
    expect(below("sh", "-c", "tail -f scripts/gate.mjs | cat"), "it only names it").toBe(false)
    expect(belowGate(30, machine({ started: { 30: [1, "node"], 40: [30, "node", "scripts/gate.mjs"] } })), "one that it started").toBe(false)
    expect(belowGate(30, machine({ started: { 30: [20, "node"] } })), "its parent has ended").toBe(false)
    expect(belowGate(30, machine({ started: { 30: [20, "node"], 20: [30, "node"] } })), "a number that was given again").toBe(false)
  })
  it("which run a landing waits for: that of a gate over a whole change, and that of one check only below the shared gate (T-P6-703)", () => {
    const below = (...gates: string[][]) => belowLanding(30, machine({ started: Object.fromEntries([["node", "scripts/heavy.mjs"], ...gates].map((words, at) => [30 - at, [29 - at, ...words] as const])) }))
    const only = ["node", "scripts/gate.mjs", "--task", "T-P6-1", "--only", "cli-suite", "--asked-by", "HEAD"]
    expect(below(["node", "scripts/gate.mjs", "--task", "T-P6-1"], ["bash", "land.sh"])).toBe(true)
    expect(below(["node", "scripts/gate.mjs", "--merge"])).toBe(true)
    expect(below(["node", "scripts/gate.mjs", "--stress"])).toBe(true)
    expect(below(only, ["bash", "check.sh"])).toBe(false)
    expect(below(["node", "scripts/gate.mjs", "--only=cli-suite"])).toBe(false)
    expect(below(["node", "scripts/gate.mjs", "--prepare"]), "what is run ahead of a gate (T-P6-794)").toBe(false)
    expect(below(only, ["node", "scripts/gate-together.mjs", "--merge", "tsl/a"])).toBe(true)
    expect(below(["node", "scripts/other.mjs"])).toBe(false)
  })
  it("what is run ahead of a gate is known by its command, that of its own process too (T-P6-794)", () => {
    const ahead = (...by: string[]) => belowPreparation(30, machine({ started: { 30: [20, "node", "scripts/heavy.mjs", "--kind", "suite", "--", "x"], 20: [1, ...by] } }))
    expect(ahead("node", "scripts/run-generators.mjs", "--long", "main")).toBe(true)
    expect(ahead("node", "scripts/gate.mjs", "--prepare")).toBe(true)
    expect(ahead("node", "scripts/run-generators.mjs")).toBe(false)
    expect(ahead("node", "scripts/gate.mjs", "--merge")).toBe(false)
    expect(belowPreparation(30, machine({ started: { 30: [1, "node", "scripts/heavy.mjs", "--", "node", "scripts/run-generators.mjs", "--long"] } }))).toBe(true)
  })
  it("which run may go before all others: that of a gate or of the watcher of main, and no run of a task", () => {
    const first = (...by: string[]) => mayGoFirst(30, machine({ started: { 30: [20, "node", "scripts/heavy.mjs"], 20: [10, "sh", "-c", "x"], 10: [1, ...by] } }))
    expect(first("node", "scripts/gate.mjs", "--task", "T-P6-447")).toBe(true)
    expect(first("node", "/home/x/scripts/gate-together.mjs")).toBe(true)
    expect(first("node", "scripts/gate.mjs", "--only", "drt-suite"), "one check by hand (T-P6-703)").toBe(false)
    expect(first("bash", "/home/x/.local/state/tslean-sentinel/sentinel.sh")).toBe(true)
    expect(first("node", "scripts/hand-mutants.mjs", "list.json")).toBe(false)
    expect(first("node", "scripts/compare-outputs.mjs")).toBe(false)
    expect(first("bash", "/home/x/sentinel.sh"), "another program of that name").toBe(false)
    expect(mayGoFirst(30, () => null), "nobody can say").toBe(false)
  })

  describe("what systemd is asked for, by stand-ins that write it down; that it does so is for the rows with a real scope", () => {
    const asked = () => (existsSync(path.join(dir, "asked")) ? readFileSync(path.join(dir, "asked"), "utf8").trim().split("\n") : [])
    beforeEach(() => {
      const bin = path.join(dir, "bin")
      mkdirSync(bin)
      writeFileSync(path.join(bin, "systemd-run"), `#!/bin/sh\necho "$*" >> "${dir}/asked"\nwhile [ "$1" != -- ]; do shift; done\nshift\nexec "$@"\n`, { mode: 0o755 })
      writeFileSync(path.join(bin, "systemctl"), `#!/bin/sh\necho "$*" >> "${dir}/slices"\n`, { mode: 0o755 })
      writeFileSync(path.join(bin, "busctl"), `#!/bin/sh\necho "$*" >> "${dir}/asked"\nexit 1\n`, { mode: 0o755 })
      vi.stubEnv("PATH", `${bin}:${process.env.PATH}`)
    })
    afterEach(() => void vi.unstubAllEnvs())

    it("a run of a test never touches the slice of the real runs, and no slice gets a cap: that would change the keys of the records (T-P6-709)", async () => {
      const slices = async () => {
        rmSync(path.join(dir, "slices"), { force: true })
        scoped(1, { low: true })
        enterScope(1, { low: true })
        await limitHere(() => 1, machine({ weight: "20" }))
        return [...new Set(readFileSync(path.join(dir, "slices"), "utf8").trim().split("\n"))]
      }
      const sets = (name: string) => `--user set-property --runtime ${name} CPUWeight=${STAND_BACK_WEIGHT}`
      expect(await slices()).toEqual([sets(TEST_SLICE)])
      expect(TEST_SLICE).not.toBe(LOW_SLICE)
      // Without a queue of its own it is a real one. Here a stand-in is asked, not systemd.
      vi.stubEnv("TSL_SLOT_DIR", undefined)
      expect(await slices()).toEqual([sets(LOW_SLICE)])
    })
    it("a scope: the limit on the memory always, the weight only for one that stands back", () => {
      const [normal, low] = [scoped(1)!, scoped(1, { low: true })!]
      for (const { words } of [normal, low]) expect(words).toEqual(expect.arrayContaining(["MemoryMax=1073741824", "MemorySwapMax=0", "OOMPolicy=kill"]))
      expect(normal.words.join(" ")).not.toContain("CPUWeight")
      expect(low.words.join(" ")).toContain(`--slice=${TEST_SLICE} -p CPUWeight=${STAND_BACK_WEIGHT} -- `)
      expect(normal.words.join(" ")).not.toContain("--slice")
      expect(normal.unit).toMatch(/^tsl-run-/)
      expect(low.unit).toMatch(/^tsl-low-/)
    })
    it("a process that moves: the same, and nothing for one that may not", async () => {
      expect([enterScope(1), enterScope(1, { low: true })]).toEqual([null, null])
      const landing = machine({ started: { [process.pid]: [7, "node", "vitest"], 7: [1, "node", "scripts/gate.mjs"] } })
      for (const read of [machine(), machine({ weight: "20" }), landing, machine({ memory: "1" })]) expect(await limitHere(() => 1, read)).toBe(false)
      const limit = `PIDs au 1 ${process.pid} Description s ${describeRun(process.argv.slice(1))} MemoryMax t 1073741824 MemorySwapMax t 0 OOMPolicy s continue`
      const calls = asked().map((line) => / StartTransientUnit \S+ (tsl-[a-z]+)-\S+ (.*)$/.exec(line)?.slice(1))
      expect(calls).toEqual([
        ["tsl-check", `fail 5 ${limit} 0`],
        ["tsl-low", `fail 7 ${limit} Slice s ${TEST_SLICE} CPUWeight t ${STAND_BACK_WEIGHT} 0`],
        ["tsl-low", `fail 7 ${limit} Slice s ${TEST_SLICE} CPUWeight t ${STAND_BACK_WEIGHT} 0`],
        ["tsl-low", `fail 7 ${limit} Slice s ${TEST_SLICE} CPUWeight t 20 0`],
        ["tsl-check", `fail 5 ${limit} 0`],
      ])
    })
    it("the journal gets the worktree and the command of a run, in one line (T-P6-791)", () => {
      const here = path.basename(path.resolve(import.meta.dirname, ".."))
      expect(describeRun(["a", "b\nc"], import.meta.dirname)).toBe(`in ${here}: a b c`)
      expect(describeRun(["a"], "/")).toBe("in : a")
      const { code: status, stderr } = runCommand(process.execPath, [path.resolve("scripts/low.mjs"), "--", "true", "one"], { env: environment({}) })
      expect(status, stderr).toBe(0)
      expect(asked().join("\n")).toContain(`--description=in ${here}: true one`)
    })
    it("a run of the queue: the weight for a suite, not for a landing or a full check", () => {
      const words = (kind: string, ...flags: string[]) => {
        rmSync(path.join(dir, "asked"), { force: true })
        const { code: status, stderr } = runCommand(process.execPath, [HEAVY, "--kind", kind, ...flags, "--", "true"], { env: environment({}) })
        expect(status, stderr).toBe(0)
        const said = asked().join("\n")
        expect(said).toContain("MemoryMax=")
        return said
      }
      expect(words("suite")).toContain(`CPUWeight=${STAND_BACK_WEIGHT}`)
      expect(words("suite", "--train")).not.toContain("CPUWeight")
      expect(words("full")).not.toContain("CPUWeight")
    })
    it("a single step: the weight, but not below a gate", () => {
      const steps = path.join(dir, "steps")
      mkdirSync(steps)
      writeFileSync(path.join(steps, "70-none.mjs"), 'export const title = "none"\nexport const run = () => 0\n')
      const words = (starter: string) => {
        rmSync(path.join(dir, "asked"), { force: true })
        const at = written('import { spawnSync } from "node:child_process"\nprocess.exitCode = spawnSync(process.execPath, ["scripts/run-check.mjs", "--step", "70-none"], { stdio: "inherit" }).status', starter)
        const { code: status, stdout, stderr } = adopted([process.execPath, at], { ...environment({ TSL_CHECK_STEPS_DIR: steps, TSL_CHECK_FRESH: "", TSL_PARTIAL_OK: "1" }), GITHUB_ACTIONS: undefined })
        expect(status, stdout + stderr).toBe(0)
        const said = asked().join("\n")
        expect(said).toContain("MemoryMax t ")
        return said
      }
      expect(words("start.mjs")).toContain(`CPUWeight t ${STAND_BACK_WEIGHT}`)
      expect(words("scripts/gate.mjs")).not.toContain("CPUWeight")
    })
  })
  it("a plain run of vitest stands back, but not on GitHub, where nobody else is", async () => {
    let times = 0
    const count = async () => ++times > 0
    try {
      vi.stubEnv("GITHUB_ACTIONS", undefined)
      await setupStandBack(undefined, count)
      expect(times).toBe(1)
      vi.stubEnv("GITHUB_ACTIONS", "true")
      await setupStandBack(undefined, count)
      expect(times).toBe(1)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it("a busy processor lets a landing start when our own runs that stand back have it, and holds back a run that can wait", async () => {
    const [stat, scopes] = [path.join(dir, "stat"), path.join(dir, "scopes")]
    mkdirSync(path.join(scopes, "tsl-low-1-a.scope"), { recursive: true })
    writeFileSync(path.join(scopes, "tsl-low-1-a.scope/cpu.weight"), `${STAND_BACK_WEIGHT}\n`)
    let ticks = 0
    const tick = () => {
      ticks += 100
      writeFileSync(`${stat}.new`, `cpu  ${ticks} 0 0 0 0 0 0 0 0 0\n`)
      renameSync(`${stat}.new`, stat)
      writeFileSync(path.join(scopes, "tsl-low-1-a.scope/cpu.stat"), `usage_usec ${(ticks / 2) * 10_000}\n`)
    }
    tick()
    const timer = setInterval(tick, 20)
    const guard = { TSL_HEAVY_MAX_LOAD: "", TSL_HEAVY_IDLE_WINDOW_MS: "200", TSL_HEAVY_STAT: stat, TSL_HEAVY_SLICE: scopes, TSL_HEAVY_NO_SCOPE: "1", TSL_HEAVY_MEMINFO: path.join(dir, "none"), TSL_HEAVY_PRESSURE: path.join(dir, "none") }
    try {
      // The first of each sort never waits for the processor.
      const hold = `while [ ! -e ${dir}/go ]; do sleep 0.05; done`
      const landing = (...command: string[]) => {
        const child = spawn(process.execPath, [HEAVY, "--kind", "suite", "--train", "--", ...command], { env: environment(guard), stdio: "ignore" })
        children.push(child)
        return child
      }
      const live = () => (existsSync(path.join(dir, "slots")) ? readdirSync(path.join(dir, "slots")).filter((name) => /^slot-(low-)?suite-/.test(name)).length : 0)
      const first = run(["sh", "-c", hold], guard)
      await vi.waitFor(() => expect(live()).toBe(1), 20_000)
      // Before the landings: beside one, a second run that stands back waits whatever the processor does (T-P6-662).
      const waiting = run(["true"], guard)
      // It says so at once when the kept readings of the first run cover the window, and else measures before.
      await vi.waitFor(() => expect(waiting.out()).toMatch(/measuring how much|0\.0 % of the processor was idle/), 20_000)
      await new Promise((resolve) => setTimeout(resolve, 1500)) // many windows
      expect(live()).toBe(1)
      const held = landing("sh", "-c", hold)
      await vi.waitFor(() => expect(live()).toBe(2), 20_000)
      expect(await ended(landing("true"))).toBe(0)
      expect(waiting.child.exitCode).toBe(null)
      writeFileSync(path.join(dir, "go"), "")
      expect([await first.ended, await ended(held), await waiting.ended]).toEqual([0, 0, 0])
    } finally {
      clearInterval(timer)
    }
  })

  it("a run whose worktree moved while it waited says so", async () => {
    const git = (...args: string[]) => outputOf("git", ["-C", dir, "-c", "user.name=x", "-c", "user.email=x", ...args])
    git("init", "-q")
    git("commit", "-q", "--allow-empty", "-m", "1")
    mkdirSync(path.join(dir, "slots"))
    const first = run(["sh", "-c", `while [ ! -e ${dir}/go ]; do sleep 0.05; done`], { TSL_HEAVY_MAX_LOAD: "1000000" }, { cwd: dir })
    await vi.waitFor(() => expect(first.out()).toContain("heavy: slot-low-suite-0"), 20_000)
    const second = run(["true"], { TSL_HEAVY_SETTLE_MS: "2500" }, { cwd: dir })
    await vi.waitFor(() => expect(second.out()).toContain("waiting"), 20_000)
    git("commit", "-q", "--allow-empty", "-m", "2")
    await second.ended
    expect(second.out()).toMatch(/THE WORKTREE HAS MOVED while this run waited, from \w+ to \w+/)
    writeFileSync(path.join(dir, "go"), "")
    await first.ended
    expect(first.out()).not.toContain("HAS MOVED")
  })
})

/** T-P6-706: on 2026-12-30 a script that somebody started in a scope with a weight alone took 68 GiB and 17 of swap. */
describe("a run outside the queue has a limit on its memory", () => {
  const LIB = JSON.stringify(path.resolve("scripts/lib/memory-scope.mjs"))
  const LOW = path.resolve("scripts/low.mjs")
  const SAYS = /memory: RED, ended for its memory: the limit is 0\.4 GiB, its peak was 0\.[34] GiB, processes ended by the kernel: [1-9]\d*\. Nothing of this run counts as green\./
  /** In a scope with a weight alone, whatever these rows run in. */
  const bare = (...command: string[]) => runCommand("systemd-run", ["--user", "--scope", "--quiet", "-p", "CPUWeight=20", ...command], { env: environment({}) })

  it("the limit of a run of vitest: twice what its largest files took, between 8 GiB and that of a suite, which it gets too when one is not known", () => {
    const suite = MEMORY_LIMITS.suite
    expect(limitFor([512, 100], 2), "the least").toBe(8)
    expect(limitFor([1024, 3072, 2048], 2)).toBe(10)
    expect(limitFor([1024, 3072, 2048], 3)).toBe(12)
    expect(limitFor([9000, 9000], 2)).toBe(suite)
    expect(limitFor([512, null], 2)).toBe(suite)
    expect(limitFor([], 2)).toBe(suite)
  })
  it.skipIf(!HAS_SYSTEMD)("it says so when the kernel ends what it started, and is red though it overlooks that", () => {
    const script = `import { spawnSync } from "node:child_process"\nimport { limitHere } from ${LIB}\nawait limitHere(0.4)\nconsole.log(spawnSync(process.execPath, ["-e", ${JSON.stringify(EATS)}]).signal)`
    const { code, stdout, stderr } = bare(process.execPath, "--input-type=module", "-e", script)
    expect(stdout).toBe("SIGKILL\n")
    expect(stderr).toMatch(SAYS)
    expect(code).toBe(137)
  })
  it.skipIf(!HAS_SYSTEMD)("it says so also when the kernel ends the process itself, as the one of 68 GiB", () => {
    const { code, stderr } = bare("sh", "-c", '"$@"; exit $?', "sh", process.execPath, "--input-type=module", "-e", `import { limitHere } from ${LIB}\nawait limitHere(0.4)\n${EATS}`)
    expect(stderr).toMatch(SAYS)
    expect(code).toBe(137)
  })
  it.skipIf(!HAS_SYSTEMD)("a calm one has the limit and no swap, says nothing and keeps its exit code", () => {
    const { code, stdout, stderr } = bare(process.execPath, "--input-type=module", "-e", `import { readFileSync } from "node:fs"\nimport { limitHere } from ${LIB}\nconst moved = await limitHere(0.5)\nconst own = (name) => readFileSync("/sys/fs/cgroup" + readFileSync("/proc/self/cgroup", "utf8").trim().slice(3) + "/" + name, "utf8").trim()\nconsole.log(moved, own("memory.max"), own("memory.swap.max"))\nprocess.exitCode = 3`)
    expect([code, stdout, stderr]).toEqual([3, `true ${2 ** 29} 0\n`, ""])
  })
  it.skipIf(!HAS_SYSTEMD)("scripts/low.mjs: a low weight, a limit, no swap, and the exit code of the command", () => {
    const { code, stdout, stderr } = runCommand(process.execPath, [LOW, "--memory", "1", "--", "sh", "-c", 'g=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup); cat $g/cpu.weight $g/memory.max $g/memory.swap.max; exit 3'], { env: environment({}) })
    expect(stdout, stderr).toBe(`${STAND_BACK_WEIGHT}\n1073741824\n0\n`)
    expect(code).toBe(3)
  })
  it.skipIf(!HAS_SYSTEMD)("scripts/low.mjs says why a command died at its limit, and only then", () => {
    const died = runCommand(process.execPath, [LOW, "--memory", "0.4", "--", process.execPath, "-e", EATS], { env: environment({}) })
    expect(died.stderr).toMatch(/^low: RED, ended for its memory: the limit is 0\.4 GiB, its peak was 0\.[34] GiB\. Nothing of this run counts as green\./m)
    expect(died.code).toBe(137)
    const other = runCommand(process.execPath, [LOW, "--", "sh", "-c", "kill -9 $$"], { env: environment({}) })
    expect([other.code, other.stderr]).toEqual([137, ""])
  }, 60_000)
  it.skipIf(!HAS_SYSTEMD)("scripts/test-record.mjs by hand has a limit too: it runs test files without the setup of vitest that gives one (T-P6-709)", () => {
    const script = path.resolve("scripts/test-record.mjs")
    const program = `import { readFileSync } from "node:fs"
      process.on("exit", () => console.log(readFileSync("/sys/fs/cgroup" + readFileSync("/proc/self/cgroup", "utf8").trim().slice(3) + "/memory.max", "utf8").trim()))
      process.argv[1] = ${JSON.stringify(script)}
      process.argv[2] = "no-such-command"
      await import(${JSON.stringify(script)})`
    expect(bare("env", "-u", "GITHUB_ACTIONS", process.execPath, "--input-type=module", "-e", program).stdout).toBe(`${Math.round(Math.min(MEMORY_LIMITS.suite, machineMemory()) * 2 ** 30)}\n`) // GitHub's machine has less than the limit
  })
  it("scripts/low.mjs refuses what it does not understand", () => {
    for (const args of [[], ["--"], ["true"], ["--memory", "0", "--", "true"], ["--memory", "x", "--", "true"], ["--memory", "41", "--", "true"], ["--swap", "--", "true"]]) {
      const { code, stderr } = runCommand(process.execPath, [LOW, ...args], { env: environment({}) })
      expect([code, stderr], args.join(" ")).toEqual([2, expect.stringContaining("usage: node scripts/low.mjs")])
    }
  })
})
