import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

/**
 * The order of the full check (scripts/run-check.mjs, T-P6-493), and what a red step does to the work beside it: the real script in a small folder of its
 * own, where everything it starts is a stand-in. Each of these writes into `log` when it starts and when it ends.
 */
const RUN_CHECK = path.resolve(import.meta.dirname, "../scripts/run-check.mjs")
const JUDGED = "tests/judged.test.ts"

let dir: string
let root: string
const put = (file: string, text: string, mode = 0o644) => {
  const target = path.join(root, file)
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, text, { mode })
}
/** A program with `say(word)`, `until(word)`, which waits until that was said, and `pid()`, which writes down its process. */
const program = (body: string) => `
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
const log = ${JSON.stringify(path.join(dir, "log"))}
const say = (word) => appendFileSync(log, word + "\\n")
const said = () => (existsSync(log) ? readFileSync(log, "utf8").split("\\n") : [])
const until = (word, ms = 20_000) => { for (const end = Date.now() + ms; !said().includes(word); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)) if (Date.now() > end) throw new Error("nobody said " + word) }
const pid = () => writeFileSync(${JSON.stringify(path.join(dir, "pid"))}, String(process.pid))
${body}
`
const step = (name: string, body: string, head = "") => put(`scripts/check-steps/${name}.mjs`, program(`export const title = "x"\n${head}\nexport const run = () => { say("start ${name}"); ${body}; say("end ${name}"); return 0 }`))
/** The stand-in for vitest: it does `body` and leaves a green report of `file`. */
const vitest = (body = "", file = JUDGED) =>
  put("node_modules/.bin/vitest", `#!${process.execPath}\n${program(`
say("start vitest"); ${body}
const report = process.argv.find((arg) => arg.startsWith("--outputFile.json=")).slice(18)
writeFileSync(report, JSON.stringify({ numTotalTests: 1, numFailedTests: 0, testResults: [{ name: process.cwd() + "/${file}", status: "passed", assertionResults: [{ status: "passed", fullName: "t", title: "t", ancestorTitles: [] }] }] }))
writeFileSync(process.env.TSL_VITEST_ERRORS_FILE, '{ "errors": [] }')
say("end vitest")`)}`, 0o755)

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "tsl-order-"))
  root = path.join(dir, "tree")
  for (const [, file] of readFileSync(RUN_CHECK, "utf8").matchAll(/"((?:spec|scripts)\/[\w/.-]+\.(?:mjs|ts))"/g)) put(file!, "")
  put("package.json", '{ "type": "module" }\n')
  put("src/cli.ts", "")
  put("fixtures/apps/.keep", "")
  put("known.json", "[]")
  put("stand-in-for-lake", "#!/bin/sh\nexit 0\n", 0o755)
  put(JUDGED, "")
  mkdirSync(path.join(root, "scripts/check-steps"), { recursive: true })
  vitest()
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const check = (extra: Record<string, string> = {}) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [RUN_CHECK], {
    cwd: root, encoding: "utf8", timeout: 100_000, killSignal: "SIGKILL",
    env: {
      ...process.env, GITHUB_ACTIONS: "", TSL_CHECK_PROFILE: "local", TSL_CHECK_FRESH: "", TSL_CHECK_JOBS: "4", TSL_CHECK_SLOT_HELD: "", TSL_HEAVY_TOKEN: "", TSL_SLOT_DIR: path.join(dir, "slots"), TSL_HEAVY_MAX_LOAD: "1000000",
      TSL_HEAVY_SETTLE_MS: "0", TSL_HEAVY_POLL_MS: "50", TSL_LAKE: path.join(root, "stand-in-for-lake"), TSL_KNOWN_FAILURES_FILE: "known.json", XDG_CACHE_HOME: path.join(dir, "cache"), ...extra,
    },
  })
  return { status, out: `${stdout}${stderr}`, log: existsSync(path.join(dir, "log")) ? readFileSync(path.join(dir, "log"), "utf8").trim().split("\n") : [] }
}
/** What wrote down its process runs no more. It was killed by the check, which is over; by itself it would go on for a minute. */
const isGone = () => {
  const file = `/proc/${readFileSync(path.join(dir, "pid"), "utf8")}/stat`
  return !existsSync(file) || / Z /.test(readFileSync(file, "utf8"))
}

describe.runIf(process.platform === "linux")("the full check", () => {
  it("runs the lanes side by side: beside the builds, then beside the tests, which wait for the builds", () => {
    step("50-build", 'until("start 60-free")')
    step("60-free", 'until("start 50-build")', 'export const lane = "beside-builds"')
    step("51-build", "")
    step("90-reads", 'until("start vitest")', 'export const lane = "beside-tests"')
    step("89-judged", 'throw new Error("not a second time")', `export const judgedBy = "${JUDGED}"`)
    vitest('until("start 90-reads");')
    const { status, out, log } = check()
    expect(status, out).toBe(0)
    expect(log).toHaveLength(10)
    const at = (word: string) => log.indexOf(word)
    expect(at("end 50-build")).toBeLessThan(at("start 51-build"))
    expect(at("end 51-build")).toBeLessThan(Math.min(at("start vitest"), at("start 90-reads")))
    expect(out).toContain(`> check-step 89-judged.mjs: ${JUDGED} was green in the tests above`)
  }, 110_000)

  it("with TSL_CHECK_JOBS=1 runs one after the other", () => {
    step("50-build", "")
    step("60-free", "", 'export const lane = "beside-builds"')
    step("90-reads", "", 'export const lane = "beside-tests"')
    const { status, out, log } = check({ TSL_CHECK_JOBS: "1" })
    expect(status, out).toBe(0)
    expect(log).toEqual(["50-build", "60-free", "vitest", "90-reads"].flatMap((name) => [`start ${name}`, `end ${name}`]))
  }, 110_000)

  it("a step that goes red ends the tests that run beside it", async () => {
    step("90-red", 'until("start vitest"); until("pid"); return 7', 'export const lane = "beside-tests"')
    vitest('pid(); say("pid"); until("never", 60_000);')
    const { status, out, log } = check()
    expect(status, out).toBe(7)
    await expect.poll(isGone, { timeout: 5000 }).toBe(true)
    expect(log).not.toContain("end vitest")
    expect(out).toContain("STEP 90-red ")
  }, 110_000)

  it.each([
    ["an older step", () => put("src/cli.ts", program('pid(); say("pid"); until("never", 60_000)'))],
    ["a step of the other lane", () => step("60-long", 'pid(); say("pid"); until("never", 60_000)', 'export const lane = "beside-builds"')],
  ])("a build that goes red ends %s that runs beside it, and no test starts", async (_, start) => {
    start()
    step("50-red", 'until("pid"); return 7')
    const { status, out, log } = check()
    expect(status, out).toBe(7)
    await expect.poll(isGone, { timeout: 5000 }).toBe(true)
    expect(log).not.toContain("start vitest")
  }, 110_000)

  it("a step that the tests judge is red when they pass without its file", () => {
    step("89-judged", "", `export const judgedBy = "${JUDGED}"`)
    vitest("", "tests/other.test.ts")
    const { status, out } = check()
    expect(status, out).toBe(1)
    expect(out).toContain(`> check-step 89-judged.mjs: the tests of this check did not find ${JUDGED} green`)
  }, 110_000)

  it("a forced check takes no record in any lane, says so at its end by count, and each step sees that it is forced (T-P6-589)", () => {
    put("src/input", "")
    const lanes = { "50-build": "", "60-free": "beside-builds", "90-reads": "beside-tests" }
    for (const [name, lane] of Object.entries(lanes)) step(name, `say("${name} fresh=" + process.env.TSL_CHECK_FRESH)`, `export const inputs = { files: ["src/input"] }\n${lane === "" ? "" : `export const lane = "${lane}"`}`)
    vitest('say("tests fresh=" + process.env.TSL_CHECK_FRESH);')
    const ran = (log: string[]) => Object.keys(lanes).map((name) => log.filter((word) => word === `end ${name}`).length)
    const first = check({ TSL_CHECK_PROFILE: "ci" })
    expect(first.status, first.out).toBe(0)
    const second = check({ TSL_CHECK_PROFILE: "ci" })
    expect(ran(second.log), "each has a record").toEqual([1, 1, 1])
    expect(second.out).not.toContain("this check reuses nothing")
    const forced = check({ TSL_CHECK_PROFILE: "ci", TSL_CHECK_FRESH: "1" })
    expect(forced.status, forced.out).toBe(0)
    expect(forced.out).not.toContain("REUSED")
    expect(ran(forced.log)).toEqual([2, 2, 2])
    expect(forced.out).toContain("run-check: this check reuses nothing: it took 0 steps, 0 suites, 0 test files from records\n")
    expect(forced.log.filter((word) => word.endsWith("fresh=1"))).toEqual(expect.arrayContaining(Object.keys(lanes).map((name) => `${name} fresh=1`)))
    expect(forced.log.filter((word) => word.startsWith("tests fresh=")), "no business of the tests").toEqual(Array.from({ length: 3 }, () => expect.stringMatching(/=(?:undefined)?$/)))
    // This profile reuses nothing, without the variable.
    const local = check({ TSL_CHECK_PROFILE: "local" })
    expect(local.out).toContain("run-check: this check reuses nothing: it took 0 steps, 0 suites, 0 test files from records\n")
    expect(ran(local.log)).toEqual([3, 3, 3])
  }, 330_000)
})
