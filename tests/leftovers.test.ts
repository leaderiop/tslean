import { spawn } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { stripVTControlCharacters } from "node:util"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { describeLeft, endMarked, MARK, marked, newMark, readLeft } from "../scripts/lib/leftovers.mjs"
import { runCommand } from "./support/run-command.mjs"

/** What a test file leaves alive makes its run red (T-P6-452). The traced run has its rows in tests/test-record.test.ts. */
const REPO = path.resolve(import.meta.dirname, "..")
let dir: string
beforeEach(() => {
  dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-leftovers-")))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const lives = (pid: number) => existsSync(`/proc/${pid}/exe`)
/** The kernel needs a few milliseconds behind the signal. */
const isGone = (pid: number) => vi.waitFor(() => expect(lives(pid)).toBe(false), 10_000)

describe.runIf(process.platform === "linux")("processes with a mark", () => {
  it("found also behind a parent that has ended, in a session of its own, with the test file; ended after the grace, and no other", async () => {
    const mark = newMark()
    const child = spawn("sh", ["-c", "setsid sleep 600 & setsid sleep 0.3 & exit 0"], { env: { ...process.env, [MARK]: `${mark}:tests/x.test.ts` }, stdio: "ignore" })
    const other = spawn("sleep", ["600"], { env: { ...process.env, [MARK]: newMark() }, stdio: "ignore" })
    await new Promise((resolve) => child.on("exit", resolve))
    const left = await endMarked(mark, 1500)
    expect(left).toEqual([{ pid: expect.any(Number), age: expect.any(Number), command: "sleep 600", file: "tests/x.test.ts" }])
    expect(left[0]!.age).toBeGreaterThanOrEqual(1)
    expect(left[0]!.age).toBeLessThan(120)
    await isGone(left[0]!.pid)
    expect(lives(other.pid!)).toBe(true)
    other.kill("SIGKILL")
  })

  /** A folder in the place of /proc with one process, `pid`, a real one of this test: what is found there is ended. */
  const table = (pid: number, environ: string, cmdline: string, [state, parent] = ["R", 1], user = process.getuid!(), flags = 0) => {
    const proc = path.join(dir, "proc")
    mkdirSync(path.join(proc, String(pid)), { recursive: true })
    const put = (name: string, text: string) => writeFileSync(path.join(proc, String(pid), name), text)
    writeFileSync(path.join(proc, "uptime"), "100.00 1.00\n")
    put("stat", `${pid} (sleep) ${state} ${parent} 0 0 0 0 ${flags} ${"0 ".repeat(25)}`)
    put("status", `Name:\tsleep\nState:\t${state} (x)\nPid:\t${pid}\nPPid:\t${parent}\nTracerPid:\t0\nUid:\t${user}\t0\t0\t0\n`)
    put("environ", environ)
    put("cmdline", cmdline)
    return { proc, put }
  }
  it.each([["nothing", false], ["the environment and no command", true]])("one in the middle of its start is waited for: the kernel has %s of it yet", async (_, known) => {
    const mark = newMark()
    const child = spawn("sleep", ["600"], { stdio: "ignore" })
    const { proc, put } = table(child.pid!, known ? `${MARK}=${mark}\0` : "", "")
    child.on("exit", () => rmSync(path.join(proc, String(child.pid)), { recursive: true }))
    const left = endMarked(mark, 0, proc)
    setTimeout(() => {
      put("cmdline", "sleep\x00600\x00")
      put("environ", `${MARK}=${mark}\0`)
    }, 300)
    expect(await left).toMatchObject([{ pid: child.pid, command: "sleep 600" }])
    await isGone(child.pid!)
  })
  it("one that another starts while that one is ended is ended too", async () => {
    const mark = newMark()
    const [first, second] = [spawn("sleep", ["600"], { stdio: "ignore" }), spawn("sleep", ["601"], { stdio: "ignore" })]
    try {
      const { proc } = table(first.pid!, `${MARK}=${mark}\0`, "sleep\x00600\x00")
      first.on("exit", () => {
        table(second.pid!, `${MARK}=${mark}\0`, "sleep\x00601\x00")
        rmSync(path.join(proc, String(first.pid)), { recursive: true })
      })
      second.on("exit", () => rmSync(path.join(proc, String(second.pid)), { recursive: true }))
      expect(await endMarked(mark, 0, proc)).toMatchObject([{ pid: first.pid, command: "sleep 600" }])
      await isGone(second.pid!)
    } finally {
      for (const child of [first, second]) child.kill("SIGKILL")
    }
  })
  it("one that never gets through its start is named, and not ended: the answer is not that none is left", async () => {
    const child = spawn("sleep", ["600"], { stdio: "ignore" })
    try {
      const left = await endMarked(newMark(), 0, table(child.pid!, "", "").proc)
      expect(left).toEqual([{ pid: child.pid, unknown: true }])
      expect(describeLeft(left)).toBe(`NOT KNOWN whether something was left alive: 1 process of this user stood in the middle of a start for 5 s, and nobody can say whose. Not ended:\n    pid ${child.pid}`)
      expect(lives(child.pid!)).toBe(true)
    } finally {
      child.kill("SIGKILL")
    }
  }, 30_000)
  it.each<[string, string, [string, number], (number | undefined)?, number?]>([
    ["without any variable", "sleep\x00600\x00", ["S", 1]],
    ["dead", "", ["Z", 1]],
    ["a thread of the kernel", "", ["S", 2]],
    ["of somebody else", "", ["R", 1], 1],
    ["ending, its memory gone before it is dead", "", ["R", 1], undefined, 0x40000c],
  ])("one that has no environment for good is not waited for: %s", async (_, cmdline, state, user, flags) => {
    const { proc } = table(process.pid, "", cmdline, state, user, flags)
    const from = performance.now()
    expect(await endMarked(newMark(), 0, proc)).toEqual([])
    expect(performance.now() - from).toBeLessThan(3000)
  })

  it("nothing left: no wait for the grace", async () => {
    const from = performance.now()
    expect(await endMarked(newMark(), 60_000)).toEqual([])
    expect(performance.now() - from).toBeLessThan(30_000)
    expect(marked(newMark())).toEqual([])
  })

  it("a run of vitest: green when what it started ends, red with each file and command when not", async () => {
    symlinkSync(path.join(REPO, "node_modules"), path.join(dir, "node_modules"))
    mkdirSync(path.join(dir, "tests"))
    writeFileSync(path.join(dir, "package.json"), '{ "type": "module" }\n')
    const lib = (name: string) => JSON.stringify(path.join(REPO, "scripts/lib", name))
    // After this time vitest ends itself, but `vitest run` starts the clock only when the look and its workers have ended.
    writeFileSync(path.join(dir, "vitest.config.ts"), `export default { test: { teardownTimeout: 1, isolate: false, pool: "forks", maxWorkers: 1, globalSetup: [${lib("leftovers-global.mjs")}], projects: [{ extends: true, test: { name: "unit", include: ["tests/*.test.ts"], setupFiles: [${lib("leftovers-setup.mjs")}] } }] } }\n`)
    const test = (name: string, seconds: string, stdio = "ignore") =>
      writeFileSync(path.join(dir, `tests/${name}.test.ts`), `import { spawn } from "node:child_process"\nimport { readFileSync, writeFileSync } from "node:fs"\nimport { expect, it } from "vitest"\nit("t", () => {\n  const child = spawn("sleep", ["${seconds}"], { stdio: "${stdio}", detached: true })\n  child.unref()\n  writeFileSync("${name}.pid", String(child.pid))\n  expect(readFileSync("/proc/self/environ", "utf8"), "the worker is not what a test leaves").not.toContain(process.env.${MARK}.split(":")[0])\n})\n`)
    const run = () => {
      const { code: status, stdout, stderr } = runCommand(process.execPath, [path.join(REPO, "node_modules/vitest/vitest.mjs"), "run"], { cwd: dir })
      return { status, out: stripVTControlCharacters(stdout + stderr) } // colours, when this file runs alone
    }
    test("one", "1")
    test("two", "1")
    expect(run()).toMatchObject({ status: 0, out: expect.not.stringContaining("LEFT ALIVE") })
    test("one", "601")
    // It holds the output of the worker, for whose end vitest waits after the look for what is left.
    test("two", "602", "inherit")
    const { status, out } = run()
    expect(out).toContain("Tests  2 passed")
    expect(out).toContain("LEFT ALIVE 2 processes")
    expect(out, "what it cannot see").toContain("an environment made by hand")
    for (const [name, seconds] of [["one", "601"], ["two", "602"]] as const) {
      const pid = Number(readFileSync(path.join(dir, `${name}.pid`), "utf8"))
      expect(out).toMatch(new RegExp(`tests/${name}\\.test\\.ts: pid ${pid}, \\d+ s old: sleep ${seconds}`))
      await isGone(pid)
    }
    expect(status).toBe(1)
  })
})

describe("the words", () => {
  it("the list of the tracer is read whole or not at all; a long command and a long list are cut", () => {
    const file = path.join(dir, "x.left")
    writeFileSync(file, "12 3 sleep 60\nwaited 3 1500 900\nsettled 5021\n")
    expect(readLeft(file)).toEqual({ left: [{ pid: 12, age: 3, command: "sleep 60" }], settledMs: 5021, waited: { times: 3, ms: 1.5, longestMs: 0.9 } })
    for (const text of ["12 3 sleep 60\n", "12 3 sleep 60\nsettled 5021\n", "12 3 sleep 60\nwaited 3 1500 900\n"]) {
      writeFileSync(file, text)
      expect(() => readLeft(file), text).toThrow("has no end")
    }
    const text = describeLeft(Array.from({ length: 12 }, (_, pid) => ({ pid, age: 1, command: "x".repeat(400) })))
    expect(text).toContain("LEFT ALIVE 12 processes")
    expect(text).toContain("and 2 more")
    expect(text).not.toContain("x".repeat(301))
  })
})
