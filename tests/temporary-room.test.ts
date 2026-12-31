import { spawn, spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { clearRuns, goesWithRun, littleRoom, NO_ROOM, noRoom, ownFolder } from "../scripts/lib/temporary-room.mjs"
import { runCommand } from "./support/run-command.mjs"
import { branchOf, joint, started, world } from "./support/gate-world.ts"

/** T-P6-482: /tmp had no free file entries, and what ran at that moment looked red. Nothing starts then, and it says why. */

const GIB = 2 ** 30
/** A file system of `size` GiB with `free` of them, and `entries`, `[free, all]`. */
const disk = (size: number, free: number, [ffree, files]: readonly [number, number] = [900, 1000]) => ({ bsize: GIB, blocks: size, bavail: free, bfree: free, files, ffree })
const on = (disks: Record<string, ReturnType<typeof disk>>, env: Record<string, string> = {}) => noRoom({ folders: Object.keys(disks), statfs: (folder: string) => disks[folder]!, env })

describe("what is short (T-P6-482)", () => {
  it("nothing, with a twentieth of both free", () => {
    expect(on({ "/t": disk(40, 2, [50, 1000]) })).toBeNull()
  })

  it("the entries, whatever space is free", () => {
    expect(on({ "/t": disk(47, 32, [49, 1000]) })).toMatch(/^no room for temporary files, nothing was started: \/t has 49 of 1000 file entries left \(4\.9 %; 5 % are needed\)/)
    expect(on({ "/t": disk(47, 32, [0, 1000]) }, { TSL_MIN_FREE_GB: "0" })).toContain("0 of 1000 file entries")
  })

  it("the space, whatever entries are free; 5 GiB are enough on a large disk", () => {
    expect(on({ "/t": disk(40, 1.9) })).toContain("/t has 1.9 of 40.0 GiB free, and 2.0 GiB are needed")
    expect(on({ "/t": disk(2000, 5) })).toBeNull()
    expect(on({ "/t": disk(2000, 4.9) })).toContain("5.0 GiB are needed")
  })

  it("no entries where the file system has no fixed number of them", () => {
    expect(on({ "/t": disk(2000, 300, [0, 0]) })).toBeNull()
  })

  it("the second folder too, and it is named", () => {
    expect(on({ "/work": disk(2000, 300, [0, 0]), "/t": disk(47, 32, [1, 1000]) })).toContain("/t has 1 of 1000")
  })

  it("`TSL_MIN_FREE_GB` is another amount of space, 0 none; what is no amount is said", () => {
    expect(on({ "/t": disk(40, 6) }, { TSL_MIN_FREE_GB: "7" })).toContain("7.0 GiB are needed")
    expect(on({ "/t": disk(40, 0) }, { TSL_MIN_FREE_GB: "0" })).toBeNull()
    expect(on({ "/t": disk(40, 6) }, { TSL_MIN_FREE_GB: "x" })).toMatch(/^it cannot be told whether .* nothing was started: .*got "x"$/)
  })

  it("a folder that is not there is not short; another failure is not hidden", () => {
    const failing = (code: string) => () => {
      throw Object.assign(new Error(code), { code })
    }
    expect(noRoom({ folders: ["/none"], statfs: failing("ENOENT"), env: {} })).toBeNull()
    expect(noRoom({ folders: ["/none"], statfs: failing("EACCES"), env: {} })).toMatch(/^it cannot be told whether .*EACCES$/)
  })

  it("asks the folder of this run and /tmp", () => {
    const asked: string[] = []
    noRoom({ statfs: (folder: string) => (asked.push(folder), disk(40, 40)), env: {} })
    expect(asked).toEqual([...new Set([os.tmpdir(), "/tmp"])])
  })
})

describe("what will be short soon (T-P6-707)", () => {
  const soon = (one: ReturnType<typeof disk>) => littleRoom({ folders: ["/t"], statfs: () => one, held: (folder: string, options: string[], unit: (n: number) => string) => `${folder} ${options[0]} ${unit(3 * 2 ** 20)}` })

  it("says so below 15 % of the entries or of the space, where 5 % still lets everything start", () => {
    expect(soon(disk(40, 6, [150, 1000]))).toBeNull()
    expect(soon(disk(40, 6, [149, 1000]))).toBe("/t fills up: 14.9 % of its file entries are left, and below 5 % nothing starts; /t --inodes 3145728")
    expect(soon(disk(40, 5.9))).toBe("/t fills up: 5.9 of 40.0 GiB are free; /t -k 3.0 GiB")
    for (const one of [disk(40, 6, [50, 1000]), disk(40, 2)]) expect([on({ "/t": one }), soon(one)]).toEqual([null, expect.stringContaining("fills up")])
    expect(on({ "/t": disk(40, 6, [49, 1000]) })).toContain("5 % are needed")
  })

  it("15 GiB are enough on a large disk, and one without a number of entries is not short of them", () => {
    expect(soon(disk(2000, 15, [0, 0]))).toBeNull()
    expect(soon(disk(2000, 14.9, [0, 0]))).toContain("14.9 of 2000.0 GiB")
  })

  it("names the kinds of folders that hold the most, each with its number", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "tsl-room-"))
    try {
      for (const [name, files] of [["kind-a1", 3], ["kind-b2", 4], ["alone-x", 5], ["small-y", 1], ["none-z", 0]] as const) {
        mkdirSync(path.join(dir, name))
        for (let i = 0; i < files; i++) writeFileSync(path.join(dir, name, `${i}`), "")
      }
      expect(littleRoom({ folders: [dir], statfs: () => disk(40, 40, [100, 1000]) })).toMatch(/the most: kind\* \(2\) 9, alone-x 6, small-y 2$/)
    } finally {
      rmSync(dir, { recursive: true })
    }
  })

  it("a folder that cannot be asked is not short soon", () => {
    expect(littleRoom({ folders: ["/none"], statfs: () => { throw new Error("no") } })).toBeNull()
  })
})

describe.runIf(process.platform === "linux")("the folder of a run (T-P6-707)", () => {
  // In /tmp itself: a run that is in the folder of another one makes none, and these rows can be in one.
  let base: string
  beforeEach(() => {
    base = realpathSync(mkdtempSync("/tmp/tsl-room-"))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    rmSync(base, { recursive: true, force: true })
  })
  const gone = () => spawnSync("true", [], { timeout: 100_000, killSignal: "SIGKILL" }).pid
  const names = () => readdirSync(base).sort()
  const none = (line: string) => expect(line).toBe("")
  /** Clears again until it is done, as the next runs do: a program that `systemd --user` starts cannot be asked for its first milliseconds (measured: 0.1 to
   * 132 ms, about ten in 40 s), and a look at that moment leaves everything. */
  const until = (done: () => boolean, clear = () => clearRuns(base, none)) => {
    for (let tries = 0; tries < 20; tries++) {
      clear()
      if (done()) return
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100)
    }
  }

  it("what a run of this user left goes, all three kinds; what has another name, is a file or a link, has no `t` in it, or is of another user stays", () => {
    const pid = gone()
    const others = ["tsl-walled-x", `x-tr${pid}-aaaaaa`, `tr${pid}`, "tr-1-aaaaaa", "tr0-aaaaaa", `tr${pid}-a`, `tr${pid}-report-x`, `tr${pid}-aaaaaaa`]
    for (const name of [`tr${pid}-aaaaaa`, `tm${pid}-aaaaaa`, `tsl-measure-${pid}-aaaaaa`, ...others]) mkdirSync(path.join(base, name, "t"), { recursive: true })
    for (const kind of ["tr", "tm", "tsl-measure-"]) others.push(`${kind}${pid}-notest`)
    for (const name of others.slice(-3)) mkdirSync(path.join(base, name))
    writeFileSync(path.join(base, `tr${pid}-afile1`), "")
    symlinkSync(path.join(base, "tsl-walled-x"), path.join(base, `tr${pid}-alink1`))
    const all = names()
    vi.spyOn(process, "getuid").mockReturnValue(process.getuid!() + 1)
    clearRuns(base, none)
    expect(names()).toEqual(all)
    vi.restoreAllMocks()
    until(() => names().length === others.length + 2)
    expect(names()).toEqual([...others, `tr${pid}-afile1`, `tr${pid}-alink1`].sort())
  })

  it("in any doubt it stays: a number that lives, in a container too; a process that names it or works in it; an odd time of birth", async () => {
    const left = (name = `tr${gone()}-aaaaaa`) => (mkdirSync(path.join(base, name, "t"), { recursive: true }), name)
    const stays = (name: string, why: string) => {
      clearRuns(base, none)
      expect(names(), why).toEqual([name])
      rmSync(path.join(base, name), { recursive: true })
    }
    const during = async (command: string, args: string[], options: object, look: (pid: number) => void) => {
      const child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"], ...options })
      try {
        await new Promise((resolve) => child.stdout!.once("data", resolve))
        look(child.pid!)
      } finally {
        child.kill("SIGKILL")
      }
    }
    const says = ["-c", "echo up; exec sleep 600"]
    stays(left(`tr${process.pid}-aaaaaa`), "this process")
    stays(left("tr1-aaaaaa"), "a process of another user")
    // The highest number of a container that has started a few hundred: here it is of nobody.
    const inside = `for i in $(seq 1 700); do (:) & done; wait; sh -c 'echo $$; exec sleep 600'`
    let number = 0
    const box = spawn("bwrap", ["--dev-bind", "/", "/", "--unshare-pid", "--proc", "/proc", "--die-with-parent", "sh", "-c", inside], { stdio: ["ignore", "pipe", "ignore"] })
    try {
      number = await new Promise<number>((resolve) => box.stdout.once("data", (text) => resolve(Number(text))))
      stays(left(`tm${number}-aaaaaa`), "a process of a container")
    } finally {
      box.kill("SIGKILL")
    }
    const name = left()
    await during("sh", says, { env: { PATH: process.env.PATH, TMPDIR: path.join(base, name, "t") } }, () => clearRuns(base, none))
    expect(names(), "a child that outlived its run has it as TMPDIR").toEqual([name])
    await during("sh", says, { cwd: path.join(base, name) }, () => clearRuns(base, none))
    expect(names(), "a child works in it").toEqual([name])

    // The births are those of the files; the machine's times are read, so here they are moved instead.
    const stat = (seconds: number) => readFileSync("/proc/stat", "utf8").replace(/^btime (\d+)$/m, (_, began) => `btime ${Number(began) + seconds}`)
    const program = `
      import fs from "node:fs"
      import { syncBuiltinESMExports } from "node:module"
      const [, base, stat, birth, closed] = process.argv
      const { readFileSync, lstatSync } = fs
      fs.readFileSync = (file, ...rest) => {
        if (file === "/proc/" + closed + "/environ") throw Object.assign(new Error("closed"), { code: "EACCES" })
        if (file === "/proc/uptime" && stat === "UPTIME") throw new Error("a system without it")
        return file === "/proc/stat" && stat !== "UPTIME" && stat !== "" ? stat : readFileSync(file, ...rest)
      }
      if (birth !== "") fs.lstatSync = (...args) => Object.assign(lstatSync(...args), { birthtimeMs: Number(birth) })
      syncBuiltinESMExports()
      const { clearRuns } = await import(${JSON.stringify(path.resolve("scripts/lib/temporary-room.mjs"))})
      clearRuns(base, console.log)`
    const under = (moved: string, birth = "", closed = 0) => expect(runCommand(process.execPath, ["--input-type=module", "-e", program, base, moved, birth, String(closed)], {})).toEqual({ code: 0, stdout: "", stderr: "" })
    const days = 1000 * 86_400
    for (const [why, moved, birth] of [["born before the machine started", stat(days), ""], ["born in the future", stat(-days), ""], ["no time of birth", "", "0"], ["a time that is no number", "", "NaN"], ["no start of the machine", "cpu 1\n", ""], ["no time since the start", "UPTIME", ""]] as const) {
      under(moved, birth)
      expect(names(), why).toEqual([name])
    }
    await during("sh", says, {}, (pid) => under("", "", pid))
    expect(names(), "a process that cannot be asked began after it").toEqual([name])
    // Under the date of a measurement nothing is different (test-record-clock.mjs).
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 1000 * days })
    const live = left(`tr${process.pid}-bbbbbb`)
    until(() => names().length === 1)
    expect(names(), "and without a doubt it goes").toEqual([live])
  })

  it("no test clears the real folders, nor does what it starts", () => {
    const tree = path.resolve(".tmp")
    for (const folder of ["/tmp", "/tmp/", tree]) expect(() => clearRuns(folder, none)).toThrow(`a test does not clear ${folder}`)
    symlinkSync("/tmp", path.join(base, "link"))
    expect(() => clearRuns(path.join(base, "link"), none)).toThrow("a test does not clear")
    const left = mkdtempSync(`/tmp/tr${gone()}-`)
    mkdirSync(path.join(left, "t"))
    try {
      for (const folder of [base, "/tmp"]) {
        vi.stubEnv("TMPDIR", folder)
        ownFolder(none)!()
        expect(existsSync(left)).toBe(true)
      }
      const program = `import { ownFolder } from ${JSON.stringify(path.resolve("scripts/lib/temporary-room.mjs"))}; ownFolder(console.log)()`
      expect(runCommand(process.execPath, ["--input-type=module", "-e", program], { env: { ...process.env, TMPDIR: base } })).toEqual({ code: 0, stdout: "", stderr: "" })
      expect(existsSync(left)).toBe(true)
    } finally {
      rmSync(left, { recursive: true })
    }
  })

  it("a folder that nobody may read goes too when it is of this user; else it stays, and that is said", () => {
    const place = path.join(base, `tr${gone()}-aaaaaa`)
    const closed = path.join(place, "t/0/work")
    const close = () => {
      mkdirSync(path.join(closed, "in"), { recursive: true })
      chmodSync(closed, 0)
    }
    close()
    until(() => names().length === 0)
    expect(names()).toEqual([])
    close()
    // Of this user are the processes, the folder of the run and what is above the closed one; the closed one is not.
    const mine = process.getuid!()
    const said: string[] = []
    until(() => said.length > 0, () => {
      const asked = vi.spyOn(process, "getuid").mockReturnValue(mine + 1)
      for (let above = 0; above < 6; above++) asked.mockReturnValueOnce(mine)
      clearRuns(base, (line: string) => said.push(line))
      vi.restoreAllMocks()
    })
    expect(said).toEqual([expect.stringMatching(new RegExp(`^what a killed run left cannot be removed and stays: ${place}: EACCES`))])
    expect(existsSync(closed)).toBe(true)
    chmodSync(closed, 0o700)
  })

  it("a process that sees not all others removes nothing and makes no folder", () => {
    mkdirSync(path.join(base, `tr${gone()}-aaaaaa/t`), { recursive: true })
    const before = names()
    const program = `import { clearRuns, ownFolder } from ${JSON.stringify(path.resolve("scripts/lib/temporary-room.mjs"))}; clearRuns(process.env.TMPDIR, console.log); console.log(String(ownFolder()))`
    const { code, stdout } = runCommand("bwrap", ["--dev-bind", "/", "/", "--unshare-pid", "--proc", "/proc", process.execPath, "--input-type=module", "-e", program], { env: { ...process.env, TMPDIR: base } })
    expect({ code, stdout }).toEqual({ code: 0, stdout: "undefined\n" })
    expect(names()).toEqual(before)
  })

  it("no second folder in that of a run or of a check, and TMPDIR is as before at the end", () => {
    vi.stubEnv("TMPDIR", base)
    const remove = ownFolder(none)!
    const own = path.dirname(os.tmpdir())
    expect(names()).toEqual([path.basename(own)])
    expect(path.basename(own)).toMatch(new RegExp(`^tr${process.pid}-`))
    expect(ownFolder(none)).toBeUndefined()
    for (const inside of ["check-12", "tm12-aaaaaa/t"]) {
      vi.stubEnv("TMPDIR", path.join(base, inside))
      expect(ownFolder(none)).toBeUndefined()
    }
    vi.stubEnv("TMPDIR", path.join(own, "t"))
    mkdirSync(path.join(own, "closed/in"), { recursive: true })
    chmodSync(path.join(own, "closed"), 0o500)
    remove()
    expect({ names: names(), tmp: os.tmpdir() }).toEqual({ names: [], tmp: base })
  })

  it("only folders that vitest names, beside that of the run, go with it", () => {
    vi.stubEnv("TMPDIR", base)
    const [mine, other] = ["a".repeat(21), "b".repeat(21)]
    for (const name of [mine, other, "tsl-a"]) mkdirSync(path.join(base, name, "x"), { recursive: true })
    const remove = ownFolder(none)!
    goesWithRun([mine, "tsl-a", "not-there"].map((name) => path.join(base, name)).concat(path.join(base, "tsl-a", other)))
    goesWithRun([undefined])
    remove()
    expect(names()).toEqual([other, "tsl-a"])
  })

  it("a run of vitest that ends well, one that is red and one that is killed: nothing is left after the next one", async () => {
    const dir = path.join(base, "project")
    const temporary = path.join(base, "t")
    for (const folder of [dir, temporary]) mkdirSync(folder)
    symlinkSync(path.resolve("node_modules"), path.join(dir, "node_modules"))
    writeFileSync(path.join(dir, "package.json"), '{ "type": "module" }\n')
    // Two projects: each has a folder that vitest names.
    writeFileSync(path.join(dir, "vitest.config.ts"), `export default { test: { isolate: false, pool: "forks", maxWorkers: 1, globalSetup: [${JSON.stringify(path.resolve("scripts/lib/stand-back.mjs"))}], projects: ["a", "b"].map((name) => ({ extends: true, test: { name, include: [name + ".test.ts"] } })) } }\n`)
    const test = (name: string, then: string) => writeFileSync(path.join(dir, `${name}.test.ts`), `import { mkdtempSync, writeFileSync } from "node:fs"\nimport { tmpdir } from "node:os"\nimport { expect, it } from "vitest"\nit("t", async () => {\n  writeFileSync("${name}.txt", mkdtempSync(tmpdir() + "/left-"))\n  ${then}\n}, 100_000)\n`)
    const env = { ...process.env, TMPDIR: temporary, GITHUB_ACTIONS: "true" } // the scope with a limit is no part of this
    const args = [path.resolve("node_modules/vitest/vitest.mjs"), "run"]
    const used = () => ["a", "b"].map((name) => path.relative(temporary, readFileSync(path.join(dir, `${name}.txt`), "utf8")).split(path.sep))
    const run = () => runCommand(process.execPath, args, { cwd: dir, env }).code

    test("a", "expect(1).toBe(1)")
    test("b", "expect(1).toBe(1)")
    expect(run()).toBe(0)
    const [a, b] = used()
    expect(a).toEqual([expect.stringMatching(/^tr\d+-/), "t", expect.stringMatching(/^left-/)])
    expect(b![0], "one folder for all projects").toBe(a![0])
    expect(readdirSync(temporary)).toEqual([])

    test("a", "expect(1).toBe(2)")
    expect(run()).toBe(1)
    expect(readdirSync(temporary)).toEqual([])

    rmSync(path.join(dir, "b.txt"))
    test("b", "await new Promise((resolve) => setTimeout(resolve, 90_000))")
    const killed = spawn(process.execPath, args, { cwd: dir, env, stdio: "ignore", detached: true })
    const ended = new Promise((resolve) => killed.on("exit", resolve))
    try {
      await vi.waitFor(() => expect(readFileSync(path.join(dir, "b.txt"), "utf8")).not.toBe(""), 60_000)
    } finally {
      process.kill(-killed.pid!, "SIGKILL")
    }
    await ended
    const left = readdirSync(temporary)
    expect(left.filter((name) => name.startsWith(`tr${killed.pid}-`))).toHaveLength(1)
    expect(left.length, "vitest has made folders of its own beside it").toBeGreaterThan(1)
    for (const name of ["a", "b"]) test(name, "expect(1).toBe(1)")
    until(() => readdirSync(temporary).length === 0, () => expect(run()).toBe(0))
    expect(readdirSync(temporary)).toEqual([])
  })
})

/** More than any disk has. */
const NONE_IS_ENOUGH = { TSL_MIN_FREE_GB: "1e12" }

describe("heavy.mjs and the gate start nothing then", { timeout: 60_000 }, () => {
  const dirs: string[] = []
  afterEach(() => {
    vi.unstubAllEnvs()
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
  })

  it("heavy.mjs ends with 5, before it waits, and leaves nothing in the queue", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "room-"))
    dirs.push(dir)
    const env = { ...process.env, TSL_SLOT_DIR: path.join(dir, "slots"), TSL_CHECK_SLOT_HELD: "", TSL_HEAVY_TOKEN: "", ...NONE_IS_ENOUGH }
    const { status, stderr } = spawnSync(process.execPath, ["scripts/heavy.mjs", "--kind", "suite", "--", "touch", path.join(dir, "started")], { encoding: "utf8", timeout: 30_000, killSignal: "SIGKILL", env })
    expect(stderr).toContain("heavy: no room for temporary files, nothing was started: ")
    expect({ status, started: existsSync(path.join(dir, "started")) }).toEqual({ status: NO_ROOM, started: false })
    expect(existsSync(env.TSL_SLOT_DIR) ? readdirSync(env.TSL_SLOT_DIR).filter((name) => name !== "gate") : []).toEqual([])
  })

  it("heavy.mjs does not end like a red test when it cannot be told", () => {
    const env = { ...process.env, TSL_CHECK_SLOT_HELD: "", TSL_HEAVY_TOKEN: "", TSL_MIN_FREE_GB: "x" }
    const { status, stderr } = spawnSync(process.execPath, ["scripts/heavy.mjs", "--kind", "suite", "--", "true"], { encoding: "utf8", timeout: 30_000, killSignal: "SIGKILL", env })
    expect({ status, stderr }).toEqual({ status: NO_ROOM, stderr: expect.stringContaining('nothing was started: TSL_MIN_FREE_GB must be a number >= 0, got "x"') })
  })

  it("the gate refuses, and runs no check", () => {
    vi.stubEnv("TSL_MIN_FREE_GB", NONE_IS_ENOUGH.TSL_MIN_FREE_GB)
    const { gate, ran } = world()
    const { status, out } = gate()
    expect(out).toContain("gate: REFUSED: no room for temporary files, nothing was started: ")
    expect({ status, ran: ran() }).toEqual({ status: 3, ran: [] })
  })

  it("the gate says early that the folder fills up, and goes on (T-P6-707)", () => {
    const { dir, gate, ran } = world()
    writeFileSync(path.join(dir, "soon"), "")
    const { status, out } = gate()
    expect(status).toBe(0)
    expect(out).toContain("gate: /t fills up: the file soon")
    expect(ran()).not.toEqual([])
    expect(gate().out, "nothing is left to run").not.toContain("fills up")
  })

  it("a check that finds the folder full is not red: the gate refuses and keeps no result of it; a check that is red beside it counts", () => {
    const { dir, gate, ran } = world({ "a/x": "1", "b/x": "1" })
    writeFileSync(path.join(dir, "no-room-b"), "")
    const first = gate()
    expect(first.out).toContain("NO RESULT, the folder of temporary files is full  b")
    expect(first.out).toContain("run the gate again")
    expect(first.status).toBe(3)
    ran()
    rmSync(path.join(dir, "no-room-b"))
    expect(gate().status).toBe(0)
    expect(ran()).toEqual(["start b", "end b"])

    const both = world({ "a/x": "1", "b/x": "1" })
    writeFileSync(path.join(both.dir, "no-room-b"), "")
    writeFileSync(path.join(both.dir, "red-a"), "")
    expect(both.gate().status).toBe(1)
  })

  const noResultOfA = { status: 3, out: expect.stringContaining("NO RESULT, the folder of temporary files is full  a") }

  it("the folder fills up during the gate: a later check does not start, and one that was red in it has no result", () => {
    const { dir, gate, ran } = world({ "a/x": "1", "lean/x": "1" })
    writeFileSync(path.join(dir, "fills-lean-build"), "0") // it is green, and `a` comes after it
    expect(gate()).toEqual(noResultOfA)
    expect(started(ran())).not.toContain("a")
    rmSync(path.join(dir, "full"))
    writeFileSync(path.join(dir, "fills-a"), "1")
    expect(gate()).toEqual(noResultOfA)
    expect(started(ran())).toEqual(["a"])
    for (const file of ["full", "fills-a"]) rmSync(path.join(dir, file))
    expect(gate().status).toBe(0)
    expect(started(ran())).toEqual(["a"])
  })

  it("the gate of several branches puts none of them out for it", () => {
    const { dir, together } = joint([{ task: "T-P0-02", commits: [{ "a/x": "1" }] }, { task: "T-P0-03", commits: [{ "b/x": "1" }] }])
    writeFileSync(path.join(dir, "fills-a"), "1")
    const { status, out } = together(branchOf("T-P0-02"), branchOf("T-P0-03"))
    expect({ status, out }).toEqual(noResultOfA)
    expect(out).not.toContain("alone, on")
  })

  it("a stress part that ends at once without a result: the gate does not wait for it, and has none either", () => {
    vi.stubEnv("TSL_GATE_STRESS_START_MS", "50000")
    const { dir, gate, ran } = world({ "front/x": "1" })
    for (const file of ["first-is-enough", "no-room-stress", "quick-stress"]) writeFileSync(path.join(dir, file), "")
    const { status, out } = gate()
    // The gate can also have seen it running, and then goes on.
    if (status === 0) expect(started(ran())).toContain("stress")
    else expect({ status, out }).toEqual({ status: 3, out: expect.stringContaining("no result: the stress part of the front suite ended without one") })
  })

  it("a stress part that never begins: the gate stops it at the limit, and is neither green nor red", () => {
    vi.stubEnv("TSL_GATE_STRESS_START_MS", "1500")
    const { dir, gate, ran } = world({ "front/x": "1" })
    for (const file of ["first-is-enough", "stress-never-begins"]) writeFileSync(path.join(dir, file), "")
    expect(gate()).toEqual({ status: 3, out: expect.stringContaining("no result: the stress part of the front suite did not begin within") })
    expect(ran()).toEqual([])
  })
})
