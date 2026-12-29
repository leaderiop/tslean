import { spawn, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { stripVTControlCharacters } from "node:util"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { describeLeft, endMarked, MARK, marked, newMark, NOT_LOOKED, readLeft } from "../scripts/lib/leftovers.mjs"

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
    const settings = (teardownTimeout: number) => writeFileSync(path.join(dir, "vitest.config.ts"), `export default { test: { teardownTimeout: ${teardownTimeout}, isolate: false, pool: "forks", maxWorkers: 1, globalSetup: [${lib("leftovers-global.mjs")}], projects: [{ extends: true, test: { name: "unit", include: ["tests/*.test.ts"], setupFiles: [${lib("leftovers-setup.mjs")}] } }] } }\n`)
    const test = (name: string, seconds: string, stdio = "ignore") =>
      writeFileSync(path.join(dir, `tests/${name}.test.ts`), `import { spawn } from "node:child_process"\nimport { readFileSync, writeFileSync } from "node:fs"\nimport { expect, it } from "vitest"\nit("t", () => {\n  const child = spawn("sleep", ["${seconds}"], { stdio: "${stdio}", detached: true })\n  child.unref()\n  writeFileSync("${name}.pid", String(child.pid))\n  expect(readFileSync("/proc/self/environ", "utf8"), "the worker is not what a test leaves").not.toContain(process.env.${MARK}.split(":")[0])\n})\n`)
    settings(60_000)
    const run = () => {
      const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(REPO, "node_modules/vitest/vitest.mjs"), "run"], { cwd: dir, encoding: "utf8" })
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
    // Vitest ends itself before the look has ended: not green. These two end by themselves.
    settings(1)
    test("one", "3")
    test("two", "3")
    const early = run()
    expect(early.out).toContain("Tests  2 passed")
    expect(early.out).toContain("close timed out after 1ms")
    expect(early.status).toBe(NOT_LOOKED)
  })
})

describe("the words", () => {
  it("the list of the tracer is read whole or not at all; a long command and a long list are cut", () => {
    const file = path.join(dir, "x.left")
    writeFileSync(file, "12 3 sleep 60\nsettled 5021\n")
    expect(readLeft(file)).toEqual({ left: [{ pid: 12, age: 3, command: "sleep 60" }], settledMs: 5021 })
    writeFileSync(file, "12 3 sleep 60\n")
    expect(() => readLeft(file)).toThrow("has no end")
    const text = describeLeft(Array.from({ length: 12 }, (_, pid) => ({ pid, age: 1, command: "x".repeat(400) })))
    expect(text).toContain("LEFT ALIVE 12 processes")
    expect(text).toContain("and 2 more")
    expect(text).not.toContain("x".repeat(301))
  })
})
