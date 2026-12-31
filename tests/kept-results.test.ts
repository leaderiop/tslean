import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { counts, mark, unmark } from "../scripts/lib/marks.mjs"
import { markerIn } from "../scripts/lib/run-marks.mjs"
import { greenSuites } from "../scripts/lib/suite-record.mjs"
import { keyMaker, markable, readRecord, sharedPart, worktree, writeRecord } from "../scripts/lib/test-record.mjs"
import { offReason, turnOn } from "../scripts/lib/test-reuse.mjs"
import { ALL, commit, DATA, dir, environment, green, install, LEAF, LEAN, linux, names, node, out, put, recorded, REPO, root, start, store, useRepository } from "./support/reuse-repository.ts"

/**
 * What is kept after a run that reuses nothing and does not end green (T-P6-589): each command, with each way to end. The rows of the steps, of
 * the answers of Lean and of the compared outputs are in the test files of these stores.
 */

/** Many processes per row, on a machine that may be busy with other checks: a bound on a hang only. */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
useRepository()

const SUITE = ["scripts/heavy.mjs", "--kind", "suite"]
const VITEST = ["--", "npx", "vitest", "run", "packages/p"]
const COMMANDS = {
  "heavy --fresh": [[...SUITE, "--fresh", ...VITEST], {}],
  "test-record run --fresh": [["scripts/test-record.mjs", "run", "--fresh", "packages/p"], {}],
  "a forced check": [["scripts/run-check.mjs", "--tests-only"], { TSL_CHECK_FRESH: "1", TSL_PARTIAL_OK: "1" }],
} as const
type Command = keyof typeof COMMANDS

const QUEUE = () => ({ TSL_SLOT_DIR: path.join(dir, "slots"), TSL_HEAVY_MAX_LOAD: "1000000", TSL_HEAVY_SETTLE_MS: "0", TSL_HEAVY_POLL_MS: "50", TSL_HEAVY_NO_SCOPE: "1", TSL_MIN_FREE_GB: "0" })
const suite = () => node([...SUITE, ...VITEST], QUEUE())
const reached = () => path.join(dir, "reached")
/** LEAF is green, but in a run that reuses nothing it does what `how` in the folder of the row says. */
const steer = (how: string) => {
  rmSync(path.join(dir, "data-ran"), { force: true })
  writeFileSync(path.join(dir, "how"), how)
}
const HOW: Record<string, string> = {
  red: "expect(1).toBe(2)",
  // Once DATA has ended: its mark is there before its first line, and is gone after a green end.
  // It ends by itself when the row takes its folder away, since nobody is left to end it after a SIGKILL of what started it.
  hang: `while (!fs.existsSync("DATA-RAN") || fs.readdirSync("MARKS").length !== 1) await new Promise((resolve) => setTimeout(resolve, 20))\n    fs.writeFileSync(${JSON.stringify("REACHED")}, "")\n    while (fs.existsSync(${JSON.stringify("REACHED")})) await new Promise((resolve) => setTimeout(resolve, 50))\n    expect("the row is over").toBe("red, so that the mark stays")`,
  // Vitest calls the run red and every file green.
  stray: `void Promise.reject(new Error("nobody waits for it"))\n    await new Promise((resolve) => setTimeout(resolve, 200))`,
  "stray and red": `void Promise.reject(new Error("nobody waits for it"))\n    await new Promise((resolve) => setTimeout(resolve, 200))\n    expect(1).toBe(2)`,
}
const prepare = (how = "") => {
  steer("")
  // The queue keeps no record of a suite that leaves what it does not know, as this small Lake does.
  rmSync(path.join(root, LEAN))
  const cases = Object.entries(HOW).map(([how, body]) => `  if (how === ${JSON.stringify(how)}) {\n    ${body.replaceAll('"REACHED"', JSON.stringify(reached())).replace('"DATA-RAN"', JSON.stringify(path.join(dir, "data-ran"))).replace('"MARKS"', JSON.stringify(path.join(store, "marks")))}\n  }`).join("\n")
  put(LEAF, `import fs from "node:fs"\nimport { expect, it } from "vitest"\nit("t", { timeout: 200_000 }, async () => {\n  expect(process.env.TSL_TEST_MARKS).toBeUndefined()\n  const how = process.env.${how === "red alone" ? "TSL_TEST_FRESH === \"1\"" : "TSL_LEAN_PROBE_CACHE === \"again\""} ? fs.readFileSync(${JSON.stringify(path.join(dir, "how"))}, "utf8") : ""\n${cases}\n})\n`)
  put(DATA, readFileSync(path.join(root, DATA), "utf8").replace("() => {\n", `() => {\n  fs.writeFileSync(${JSON.stringify(path.join(dir, "data-ran"))}, "")\n`))
  // A vitest that is ended in the middle of LEAF, by the shell that started it, and leaves no report.
  put("tests/known-failures.json", "[]")
  // As this repository has it: what a killed check leaves there is no change.
  put(".gitignore", `${readFileSync(path.join(root, ".gitignore"), "utf8")}.reports/tmp/\n`)
  install()
  for (const file of [path.join(dir, "bin/npx"), path.join(root, "node_modules/.bin/vitest")]) {
    const text = readFileSync(file, "utf8")
    writeFileSync(file, text.replace(/^exec (.*)$/m, `if [ -e ${JSON.stringify(path.join(dir, "ends-red"))} ]; then $1; exit 1; fi\nif [ ! -e ${JSON.stringify(path.join(dir, "no-report"))} ]; then exec $1; fi\n$1 &\nchild=$!\nwhile [ ! -e ${JSON.stringify(reached())} ] && kill -0 $child; do sleep 0.1; done\nsleep 1\nkill -s KILL $child\nwait $child\nexit 1`))
  }
}
const count = (folder: string) => (existsSync(folder) ? readdirSync(folder).length : 0)
const marks = () => count(path.join(store, "marks"))
/** What the marks are on, by the hash that their names begin with: the record of a file, or all that were made of it up to then (`dropRecord`). */
const nameable = new Map<string, string>()
const noteNames = () => {
  const note = (name: string, said: string) => nameable.set(createHash("sha256").update(name).digest("hex"), said)
  const tree = worktree(root)
  for (const file of ALL) {
    note(file, `all of ${file}`)
    for (const { name } of markable(store, file, tree, keyMaker(tree, sharedPart(root, environment())))) note(name, `the record of ${file}`)
  }
}
const marked = () => [...new Set(readdirSync(path.join(store, "marks")).map((name) => nameable.get(name.split(".")[0]!) ?? name))].sort()
/** Starts it, waits until LEAF runs and is the only file that does, and ends it through its own handle. */
const endInTheMiddle = async ([args, extra]: readonly [readonly string[], Record<string, string>], signal: NodeJS.Signals) => {
  const child = spawn(process.execPath, args, { cwd: root, stdio: "ignore", env: environment({ PATH: `${path.join(dir, "bin")}:${environment().PATH}`, ...QUEUE(), ...extra }) })
  const ended = new Promise((resolve) => child.on("exit", resolve))
  await expect.poll(() => existsSync(reached()), { timeout: 200_000, interval: 100 }).toBe(true)
  child.kill(signal)
  await ended
  rmSync(reached())
}
/** In the next suite LEAF ran, and DATA, which the forced run did not find red, was not measured again. */
const expectMeasuredAgain = () => {
  const { status, text } = suite()
  expect(status, text).toBe(0)
  expect(text, "the record of the suite").not.toContain("heavy: REUSED")
  expect(text).toContain("no record counts for 1 files: 1 × a run that did it again has not ended green")
  expect(text).toMatch(/✓ \|unit\| packages\/p\/test\/leaf\.test\.ts .*alone/)
  expect(text).toMatch(/= \|unit\| packages\/p\/test\/data\.test\.ts .*reused/)
}

describe.runIf(linux)("no record of a file counts after a forced run that did not see it green", () => {
  it.each((Object.keys(COMMANDS) as Command[]).flatMap((command) => (["SIGTERM", "SIGKILL"] as const).map((signal) => [command, signal] as const)))("%s, ended by %s", async (command, signal) => {
    prepare()
    expect(suite().text).toContain("heavy: RECORDED")
    expect(suite().text).toContain("heavy: REUSED")
    steer("hang")
    await endInTheMiddle(COMMANDS[command], signal)
    steer("")
    expectMeasuredAgain()
    expect(suite().text).toContain("heavy: REUSED")
  })

  it.each(Object.keys(COMMANDS) as Command[])("%s, when vitest dies without a report", (command) => {
    prepare()
    suite()
    steer("hang")
    writeFileSync(path.join(dir, "no-report"), "")
    const [args, extra] = COMMANDS[command]
    const died = node([...args], { ...QUEUE(), ...extra })
    expect(died.status, died.text).not.toBe(0)
    rmSync(path.join(dir, "no-report"))
    rmSync(reached(), { force: true })
    steer("")
    expectMeasuredAgain()
  })

  it.each(Object.keys(COMMANDS) as Command[])("%s, when a file is red: the record was wrong, and the reuse is off", (command) => {
    prepare()
    suite()
    steer("red")
    const [args, extra] = COMMANDS[command]
    const red = node([...args], { ...QUEUE(), ...extra })
    expect(red.status, red.text).toBe(1)
    expect(red.text).toContain("A RECORD WAS WRONG")
    expect(red.text).toContain(`${LEAF}: recorded 1 passed`)
    steer("")
    expect(suite().text).toContain("THE REUSE IS OFF")
  })

  it.each(Object.keys(COMMANDS) as Command[])("%s, when a file is red only where the tests share no work: the reuse stays on, and the file runs again", (command) => {
    prepare("red alone")
    suite()
    steer("red")
    const [args, extra] = COMMANDS[command]
    const red = node([...args], { ...QUEUE(), ...extra })
    expect(red.status, red.text).toBe(1)
    expect(red.text).toContain("RED ONLY WHERE THE TESTS SHARE NO WORK")
    expect(offReason(store)).toBeNull()
    expectMeasuredAgain()
  })

  it.each(Object.keys(COMMANDS) as Command[])("%s, when it is red for an error of no file: no file of the run counts", (command) => {
    prepare()
    suite()
    steer("stray")
    const [args, extra] = COMMANDS[command]
    const red = node([...args], { ...QUEUE(), ...extra })
    expect(red.status, red.text).toBe(1)
    expect(red.text).toContain("the run is red for a reason that belongs to no test file")
    const { status, text } = suite()
    expect(status, text).toBe(0)
    expect(text).toContain("2 test files: 0 reused, 2 ran alone")
  })

  it.each(Object.keys(COMMANDS) as Command[])("%s, when vitest ends red and names nothing: no file of the run counts", (command) => {
    prepare()
    suite()
    writeFileSync(path.join(dir, "ends-red"), "")
    const [args, extra] = COMMANDS[command]
    const red = node([...args], { ...QUEUE(), ...extra })
    rmSync(path.join(dir, "ends-red"))
    expect(red.status, red.text).toBe(1)
    expect(red.text).toContain("the run is red for a reason that belongs to no test file")
    expect(suite().text).toContain("2 test files: 0 reused, 2 ran alone")
  })

  it("a red file does not explain an error of no file: no file of the run counts", () => {
    prepare()
    suite()
    steer("stray and red")
    const red = node([...SUITE, "--fresh", ...VITEST], QUEUE())
    expect(red.status, red.text).toBe(1)
    expect(red.text).toContain("A RECORD WAS WRONG")
    expect(red.text).toContain("the run is red for a reason that belongs to no test file")
  })
})

describe.runIf(linux)("a forced run that is green", () => {
  it("compares with the records also when the queue's script is that of another worktree, and finds the suites of this commit only", () => {
    prepare()
    suite()
    const suites = path.join(dir, "cache", "tslean", "suite-record")
    const [record] = greenSuites(suites, root)
    expect(record).toMatchObject({ folders: ["packages/p/"] })
    const forced = node([path.join(REPO, SUITE[0]!), ...SUITE.slice(1), "--fresh", ...VITEST], QUEUE())
    expect([forced.status, forced.text]).toEqual([0, expect.stringContaining("test-reuse:")])
    put("notes.txt", "another commit")
    commit("another commit")
    expect(greenSuites(suites, root)).toEqual([])
  })

  it.each(Object.keys(COMMANDS) as Command[])("%s leaves the records as they were, and no mark", (command) => {
    prepare()
    suite()
    const text = () => readdirSync(path.join(store, LEAF.replaceAll("/", "__"))).sort().map((name) => [name, readFileSync(path.join(store, LEAF.replaceAll("/", "__"), name), "utf8")])
    const before = text()
    const [args, extra] = COMMANDS[command]
    const forced = node([...args], { ...QUEUE(), ...extra })
    expect(forced.status, forced.text).toBe(0)
    expect(text()).toEqual(before)
    expect([marks(), count(path.join(dir, "cache/tslean/suite-record-marks"))]).toEqual([0, 0])
    expect(suite().text).toContain("heavy: REUSED")
    put("packages/q/new.ts", "")
    commit("another key for the suite")
    expect(suite().text).toContain("2 test files: 2 reused")
  })
})

const RED = { green: false, counts: { passed: 0, failed: 1, skipped: 0 } }
const ONE = { passed: 1, failed: 0, skipped: 0 }

describe.runIf(linux)("the marks of a run", () => {
  /** A forced run that has begun, and its reporter. */
  const forced = async () => {
    await recorded()
    noteNames()
    const run = await start({ fresh: "--fresh" })
    return { ...run, reporter: markerIn(root, run.env)! }
  }
  const reusedNow = async () => names((await start()).reused)!
  /** The same after a red file whose record says green, which also turns the reuse off. */
  const reusedWhenOn = () => {
    rmSync(path.join(store, "OFF"), { force: true })
    return reusedNow()
  }

  it("a file that the run did not reach keeps its record", async () => {
    const { reporter } = await forced()
    reporter.starts(LEAF)
    const reused = await reusedNow()
    expect(reused).not.toContain(LEAF)
    expect(reused).toContain(DATA)
  })

  it.each([["red", RED], ["red with the counts of its record", { green: false, counts: ONE }], ["green with another number of tests", { green: true, counts: { ...ONE, passed: 2 } }]])("a file that ended %s has its mark until the end of the run judges it", async (_, result) => {
    const { reporter } = await forced()
    reporter.starts(LEAF)
    reporter.ends(LEAF, result)
    expect(await reusedNow()).not.toContain(LEAF)
  })

  it("a file that ended green as recorded counts at once, unless the run had an error of no file before", async () => {
    const { reporter } = await forced()
    for (const file of [LEAF, DATA]) reporter.starts(file)
    reporter.ends(LEAF, { green: true, counts: ONE })
    reporter.stray()
    reporter.ends(DATA, { green: true, counts: ONE })
    const reused = await reusedNow()
    expect(reused).toContain(LEAF)
    expect(reused).not.toContain(DATA)
  })

  it.each([["with a report", () => green()], ["with a report that has a red file too", () => green({ [DATA]: RED })], ["without a report", () => null]])("an error of no file ends also the records of the files that had ended, %s", async (_, results) => {
    const { reporter, settle } = await forced()
    reporter.starts(LEAF)
    reporter.ends(LEAF, { green: true, counts: ONE })
    expect(marks()).toBe(0)
    reporter.stray()
    const all = results()
    await settle(all, { red: true })
    // Each file that the run has seen. A red one is not what its record says, so what other runs have of it by now goes too.
    const red = [...(all ?? [])].filter(([, result]) => !result.green).map(([file]) => `all of ${file}`)
    expect(marked()).toEqual([...red, ...[...(all?.keys() ?? [LEAF])].map((file) => `the record of ${file}`)].sort())
    const reused = await reusedWhenOn()
    if (all === null) expect(reused).not.toContain(LEAF)
    else expect(reused).toEqual([])
  })

  it("so does a red run without a red file", async () => {
    const { settle } = await forced()
    await settle(green(), { red: true })
    expect(await reusedNow()).toEqual([])
  })

  it("but one with a red file, or excused by its load, ends no record of the others", async () => {
    const one = await forced()
    await one.settle(green({ [DATA]: RED }), { red: true, excused: true })
    expect(await reusedNow()).toEqual(expect.arrayContaining([LEAF, DATA]))
    const other = await forced()
    await other.settle(green(), { red: true, excused: true })
    expect(await reusedNow()).toEqual(expect.arrayContaining([LEAF, DATA]))
    expect(marks()).toBe(0)
    await (await forced()).settle(green({ [DATA]: RED }), { red: true })
    expect(marked(), "nothing of another file").toEqual([`all of ${DATA}`, `the record of ${DATA}`])
    const reused = await reusedWhenOn()
    expect(reused).toContain(LEAF)
    expect(reused).not.toContain(DATA)
  })

  it("a run that began before the mark leaves a record that does not count, one that began later leaves one that does", async () => {
    const { reporter, settle } = await forced()
    const record = readRecord(store, LEAF)!
    reporter.starts(LEAF)
    writeRecord(store, { ...record, endedAt: Date.now() + 5 })
    expect(await reusedNow()).not.toContain(LEAF)
    writeRecord(store, { ...record, startedAt: Date.now() + 5, endedAt: Date.now() + 10 })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(await reusedNow()).toContain(LEAF)
    // The red end takes that one too.
    await settle(green({ [LEAF]: RED }), { red: true })
    expect(readRecord(store, LEAF)).toBeNull()
  })

  it("the red end of a file whose record did not count at the start ends the one that another run has made since", async () => {
    // A forced run that was ended left its mark, so the next one finds no record of LEAF to compare with.
    const ended = await forced()
    ended.reporter.starts(LEAF)
    const { env, settle } = await start({ fresh: "--fresh" })
    markerIn(root, env)!.starts(LEAF)
    await new Promise((resolve) => setTimeout(resolve, 5))
    writeRecord(store, { ...readRecord(store, LEAF)!, startedAt: Date.now(), endedAt: Date.now() })
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(await reusedNow()).toContain(LEAF)
    await settle(green({ [LEAF]: RED }), { red: true })
    expect(await reusedNow()).not.toContain(LEAF)
  })

  it("two forced runs: the green end of one leaves the mark of the other", async () => {
    const one = await forced()
    const other = await start({ fresh: "--fresh" })
    const reporter = markerIn(root, other.env)!
    one.reporter.starts(LEAF)
    reporter.starts(LEAF)
    one.reporter.ends(LEAF, { green: true, counts: ONE })
    expect(await reusedNow()).not.toContain(LEAF)
    reporter.ends(LEAF, { green: true, counts: ONE })
    expect(await reusedNow()).toContain(LEAF)
  })

  it("a mark that is dropped for its age leaves one on all results up to its time, so a result that is kept longer does not count again", () => {
    const [marks, day] = [path.join(dir, "old-marks"), 24 * 3_600_000]
    mark(marks, "ended", "one", 0)
    mark(marks, "ended too", "two", day)
    mark(marks, "next", "three", 14 * day)
    expect(counts(marks, "other", 1), "no mark is older than 14 days").toBe(true)
    mark(marks, "next", "four", 16 * day)
    unmark(marks, "next", "four")
    expect(readdirSync(marks)).toHaveLength(2)
    expect([0, day, day + 1].map((startedAt) => counts(marks, "ended", startedAt))).toEqual([false, false, true])
    mark(marks, "last", "five", 40 * day)
    expect(readdirSync(marks)).toHaveLength(2)
    expect([14 * day, 14 * day + 1].map((startedAt) => counts(marks, "other", startedAt))).toEqual([false, true])
    expect(counts(path.join(dir, "no-marks"), "other", undefined), "a result that does not say when its run began").toBe(false)
  })

  it("a run of another worktree, or one that no script started, places none", async () => {
    const { env } = await forced()
    expect(markerIn(path.join(root, "packages"), env)).toBeNull()
    expect(markerIn(root, {})).toBeNull()
  })

  it.each([["with a report", green], ["without one", () => null]])("a kept answer of Lean that was wrong turns the reuse off, %s, and `on` drops the answers", async (_, results) => {
    const { settle } = await forced()
    const answers = path.join(path.dirname(store), "lean-probe")
    mkdirSync(answers, { recursive: true })
    writeFileSync(path.join(answers, "a.json"), "{}")
    writeFileSync(path.join(answers, "OFF"), JSON.stringify({ why: "the kept answer a of Lean was another" }))
    expect(await settle(results(), { red: true })).toEqual([expect.stringMatching(/^A RECORD WAS WRONG.*the kept answer a of Lean was another$/)])
    expect(offReason(store)).toContain("the kept answer a of Lean was another")
    rmSync(path.join(store, "OFF"))
    expect(offReason(store), "also when the run was ended before it could say so").toContain("the kept answer a of Lean was another")
    expect((await start()).vitest).toBeNull()
    expect(out.join("\n")).toContain("THE REUSE IS OFF")
    turnOn(store)
    expect(offReason(store)).toBeNull()
    expect(readdirSync(answers)).toEqual([])
  })
})
