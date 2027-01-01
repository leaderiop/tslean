import { spawn, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { dropRecord, endingOf, FIRST_RED, finished, marksOf, readRecord, readRecords, redOutputsOf, runAlone, testFiles, worktree, writeRecord } from "../scripts/lib/test-record.mjs"
import { mark, newRun } from "../scripts/lib/marks.mjs"
import { MAX_START_LOAD } from "../scripts/lib/check-slots.mjs"
import { startOf } from "../scripts/lib/memory-scope.mjs"
import { fitsBeside, LEAST_WORKERS, limitHere, MOST_PASSED, roomOf, sizes, workersFor } from "../scripts/lib/file-memory.mjs"
import { installedPackages } from "../scripts/lib/record-key.mjs"
import { CLEAR_MS, dailyReason, eachOf, isOfMain, FRESH_TESTS, NET_IS_OPEN, offReason, resultsOf, turnOn } from "../scripts/lib/test-reuse.mjs"
import { AGAIN_MS, isOverdue, LATE_MS, noteWrong, readNet, writeNet } from "../scripts/lib/net.mjs"
import { ALL, commit, DATA, dir, environment, GIT, git, green, LEAF, LEAN, linux, names, type Options, out, PACKAGE, pathWithTools, put, recorded, root, shape, start as startAs, store, test, useRepository } from "./support/reuse-repository.ts"
import { outputOf } from "./support/run-command.mjs"
import { useUserSystemd } from "./support/user-systemd.ts"

/**
 * What a check reuses (T-P6-375), in a small repository with its own packages, a Lean library and real runs of vitest. The danger
 * is a failure that is hidden by a record, so most rows plant one and expect the right file to be red. What ends a
 * record: tests/test-reuse-changes.test.ts. What changes beside a run: tests/test-reuse-during.test.ts. The commands: tests/test-reuse-commands.test.ts.
 * The modules translated once: tests/test-reuse-modules.test.ts.
 */

/** Many processes per row, on a machine that may be busy with other checks: a bound on a hang only. */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
useRepository()
const HAS_SYSTEMD = useUserSystemd()
/** A check of main decides at its start whether it is the complete one, as run-check.mjs does with `dailyReason`. */
const start = (options: Options = {}) => startAs({ ...(options.ofMain === true && isOverdue(store, options.now ?? Date.now()) ? { fresh: NET_IS_OPEN } : {}), ...options })
/** Not one that has ended and waits for its parent to collect it: that one runs no more. */
const runs = (pid: number) => {
  try {
    return !/^\d+ \(.*\) [ZX]/s.test(readFileSync(`/proc/${pid}/stat`, "utf8"))
  } catch {
    return false
  }
}
/** The process ends within a time that no busy machine needs. */
const ends = (pid: number) => expect.poll(() => runs(pid), { timeout: 60_000, interval: 20 }).toBe(false)
const written = async (file: string) => {
  await expect.poll(() => existsSync(file) && readFileSync(file, "utf8"), { timeout: 60_000, interval: 20 }).toMatch(/^\d+$/)
  return Number(readFileSync(file, "utf8"))
}

describe.runIf(linux)("what runs, and what is reused", () => {
  it("everything runs once; then only what can have no key; the output names each file, and the commit of a result", async () => {
    const first = git("rev-parse", "HEAD")
    const one = await start()
    expect(shape(one)).toEqual({ vitest: [], reused: [], alone: ALL })
    expect(out.at(-2)).toBe("test-reuse: no record counts for 5 files: 5 × it has no record")
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ ✓ \\|unit\\| ${LEAF} \\(1 tests\\) \\d+ms alone, [1-9]\\d+ MiB$`)))
    expect(readRecords(store, LEAF)[0]?.memory, "MiB, kept with the record").toBeGreaterThan(20)
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ ✓ \\|unit\\| ${GIT} \\(1 tests\\) \\d+ms alone, [1-9]\\d+ MiB, no key: asks git about this repository$`)))
    put("packages/q/src/new.ts", "export {}\n")
    commit("2")
    const two = await start()
    expect(shape(two)).toEqual({ vitest: [], reused: ALL.filter((file) => file !== GIT), alone: [GIT] })
    expect(two.reused.get(LEAF)).toMatchObject({ passed: 1, failed: 0 })
    expect(out).toContain(` = |unit| ${LEAF} (1 tests) reused from ${first}`)
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ \u2713 \\|unit\\| ${GIT} \\(1 tests\\) \\d+ms alone, .*no key: asks git about this repository$`)))
    expect(out.at(-1)).toBe("test-reuse: 5 test files: 4 reused, 1 ran alone, 0 run in vitest")
    expect(await two.settle(green())).toEqual([])
  })

  // Acceptance 1 of the task.
  it.each<readonly [string, string, () => void]>([
    ["a leaf file", LEAF, () => put("packages/p/src/deep.ts", "export const deep = 8\n")],
    ["a fixture", DATA, () => put("packages/p/test/fixtures/in.json", "8\n")],
    ["a new fixture in a folder that is listed", DATA, () => put("packages/p/test/fixtures/more.json", "8\n")],
    ["a Lean file", LEAN, () => put("lean/Seven.lean", "def seven : Nat := 8\ntheorem seven_eq : seven = 7 := rfl\n")],
    ["an installed package", PACKAGE, () => put("node_modules/dep/index.js", "export const seven = 8\n")],
  ])("a failure planted in %s makes the right test red, and nothing else; without it the old result counts again", async (_, file, plant) => {
    const at = git("rev-parse", "HEAD")
    await recorded()
    const dep = readFileSync(path.join(root, "node_modules/dep/index.js"), "utf8")
    plant()
    const after = await start()
    expect(after.vitest).toContain(file)
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ > \\|unit\\| ${file} runs in vitest: it was red alone after \\d+ms, its output is in [^:]*: FAIL .*Error: `)))
    // Every test shares the installed packages, also the reason of one that has no key; of the others only this one read the file.
    expect(after.vitest).toEqual([file])
    expect(after.alone.has(GIT)).toBe(true)
    if (file === PACKAGE) expect(after.reused.size).toBe(0)
    else expect(names(after.reused)).toEqual(ALL.filter((each) => each !== file && each !== GIT))
    git("checkout", "-q", ".")
    git("clean", "-fdq", "packages")
    put("node_modules/dep/index.js", dep)
    const back = await start()
    expect(back.reused.has(file)).toBe(true)
    expect(out).toContain(` = |unit| ${file} (1 tests) reused from ${at}`)
  })

  it.each<readonly [string, () => Options | void, string]>([
    ["a file", () => put("packages/p/src/deep.ts", "export const deep = 7 // seven\n"), "1 files: 1 × packages/p/src/deep.ts changed"],
    ["two files", () => (put("packages/p/src/deep.ts", "export const deep = 7 // seven\n"), put("packages/p/src/leaf.ts", 'import { deep } from "./deep.ts"\nexport const leaf = deep // seven\n')), "1 files: 1 × packages/p/src/deep.ts changed, and 1 more"],
    ["a file that was not there", () => put("packages/p/tsconfig.json", "{}\n"), "3 files: 3 × packages/p/tsconfig.json changed"],
    ["the names in a folder", () => put("packages/p/test/fixtures/more.json", "7\n"), "1 files: 1 × packages/p/test/fixtures/ changed"],
    ["the settings", () => put("vitest.config.ts", `${readFileSync(path.join(root, "vitest.config.ts"), "utf8")}export const again = 1\n`), "5 files: 5 × the settings changed"],
    ["an installed package", () => put("node_modules/dep/index.js", "export const seven = 7 // seven\n"), "5 files: 5 × the packages changed"],
    ["a variable", () => ({ env: environment({ QADI_PIN: "1" }) }), "5 files: 5 × the environment (QADI_PIN) changed"],
  ])("the log names what ended the records: %s", async (_, change, said) => {
    await recorded()
    const options = change() ?? {}
    const line = `test-reuse: no record counts for ${said}`
    // A run that compares everything says it too, and writes no record.
    const whole = await start({ ...options, fresh: "--fresh" })
    await whole.settle(green())
    expect(out.at(-1)).toBe(line)
    await start(options)
    expect(out.at(-2)).toBe(line)
  })

  it("the log holds a file against the newest record that was made here, not against one of a run in another time zone (T-P6-737)", async () => {
    await recorded()
    const [record] = readRecords(store, LEAF)
    const shared = record.marks.shared.split("\n").map((line: string) => (/^machine\b/.test(line) ? `${line}0` : line)).join("\n")
    expect(shared).not.toBe(record.marks.shared)
    const looks = [...record.looks, "packages/p/src/nobody.ts"]
    const elsewhere = { ...record, looks, key: "0".repeat(64), endedAt: Date.now(), root: "/w/other", marks: { ...record.marks, shared } }
    writeRecord(store, elsewhere)
    put("packages/p/src/deep.ts", "export const deep = 7 // seven\n")
    await (await start({ fresh: "--fresh" })).settle(green())
    expect(out.at(-1)).toBe("test-reuse: no record counts for 1 files: 1 × packages/p/src/deep.ts changed")
    // Without one that was made here, it says what is so: nothing of this machine has changed.
    rmSync(path.join(store, LEAF.replaceAll("/", "__")), { recursive: true })
    writeRecord(store, elsewhere)
    await (await start({ fresh: "--fresh" })).settle(green())
    expect(out.at(-1)).toBe("test-reuse: no record counts for 1 files: 1 × its newest record is of a run with another time zone, other processors or another system, in other")
  })

  it("a comment line in the settings ends no record (T-P6-699)", async () => {
    await recorded()
    put("vitest.config.ts", `// Why the project has these files.\n${readFileSync(path.join(root, "vitest.config.ts"), "utf8")}`)
    expect(names((await start()).reused)).toEqual(ALL.filter((each) => each !== GIT))
  })

  it("a record of another worktree with other content is not used", async () => {
    await recorded()
    const other = path.join(dir, "other")
    git("worktree", "add", "-q", "--detach", other)
    outputOf("cp", ["-r", path.join(root, "node_modules"), other])
    writeFileSync(path.join(other, "packages/p/src/deep.ts"), "export const deep = 8\n")
    const there = await start({ root: other })
    expect(there.reused.has(LEAF)).toBe(false)
    expect(there.vitest).toContain(LEAF)
    expect(there.reused.has(DATA)).toBe(true)
  })

  it("a test that is red alone runs in vitest every time, and one that is green there is not tried alone again until it changes", async () => {
    test(LEAF, "  expect(process.env.TSL_CHECK_PROFILE).toBe('ci')")
    const only = { select: (file: string) => file === LEAF }
    const one = await start(only)
    expect(shape(one)).toEqual({ vitest: [LEAF], reused: [], alone: [] })
    await one.settle(green({ [LEAF]: { green: false } }))
    expect(readRecord(store, LEAF)).toBeNull()
    await one.settle(null)
    expect(readRecord(store, LEAF)).toBeNull()
    // The process that ran it died: vitest reports the file as passed, with no test that ran.
    await one.settle(green({ [LEAF]: { counts: { passed: 0, failed: 0, skipped: 1 } } }))
    expect(readRecord(store, LEAF)).toBeNull()
    await one.settle(green())
    const two = await start(only)
    expect(two.vitest).toEqual([LEAF])
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ > \\|unit\\| ${LEAF} runs in vitest: red alone, green in vitest, its output is in /`)))
    test(LEAF, "  expect(1).toBe(1)")
    expect(shape(await start(only))).toEqual({ vitest: [], reused: [], alone: [LEAF] })
  })

  it("the whole output of a run alone that was red is kept in a file of its own, which the reports name (T-P6-603)", async () => {
    const only = { select: (file: string) => file === LEAF, loadNow: () => 3.5 }
    const kept = () => Object.fromEntries(readdirSync(redOutputsOf(store)).map((name) => [path.join(redOutputsOf(store), name), readFileSync(path.join(redOutputsOf(store), name), "utf8")]))
    // More than the end that the log shows.
    test(LEAF, "  console.log('the first line'.padEnd(9000, '.'))\n  expect(process.env.TSL_CHECK_PROFILE).toBe('ci')")
    const one = await start(only)
    const first = kept()
    const [[place, text]] = Object.entries(first) as [[string, string]]
    expect(path.basename(place)).toMatch(new RegExp(`^${LEAF.replaceAll("/", "__")}\\.${git("rev-parse", "HEAD").trim().slice(0, 12)}\\.\\d{4}-[^/]*\\.txt$`))
    expect(text).toMatch(new RegExp(`^${LEAF}, red alone after \\d+ ms\\ncommit: [0-9a-f]{40} with changes\\nload of the machine during the run: 3\\.5 to 3\\.5\\nend of the run: exit code 1\\n\\n[^]*the first line\\.{8000}[^]*to be 'ci'`))
    expect(out.join("\n")).not.toContain("the first line")
    expect(out).toContainEqual(expect.stringContaining(`, its output is in ${place}: FAIL`))
    await one.settle(green())
    const why = `red alone, green in vitest, its output is in ${place}`
    const record = readRecords(store, LEAF)[0]!
    // It names what the run alone read (T-P6-638).
    expect(record).toMatchObject({ none: why, looks: expect.arrayContaining([LEAF, "packages/p/package.json"]) })
    // A green run and a red one leave it as it is.
    test(LEAF, "  expect(1).toBe(1)")
    await start(only)
    expect(kept()).toEqual(first)
    test(LEAF, "  expect(1).toBe(2)")
    await start(only)
    expect(kept()).toMatchObject(first)
    expect(Object.keys(kept())).toHaveLength(2)
    // The check goes on when it cannot be kept.
    rmSync(redOutputsOf(store), { recursive: true })
    writeFileSync(redOutputsOf(store), "")
    test(LEAF, "  expect(1).toBe(3)")
    expect(shape(await start(only)).vitest).toEqual([LEAF])
    expect(out).toContainEqual(expect.stringMatching(/red alone after \d+ms, its output is not kept \(E[A-Z]+: /))
  })

  it.each([["an exit code", "process.exit(3)", "exit code 3"], ["a signal", 'process.kill(process.pid, "SIGKILL")', "signal SIGKILL"]])("a run alone that broke off before its totals is red, and the log and the kept output say how it ended: %s (T-P6-693)", async (_, last, ending) => {
    // Every test has passed when the process that would print the counts ends.
    const early = path.join(dir, "early.mjs")
    writeFileSync(early, `if (process.argv[1]?.endsWith("test-record-run.mjs")) {
  const { log } = console
  console.log = (text) => (String(text).startsWith('{"passed"') ? ${last} : log(text))
}
`)
    const run = await start({ select: (file: string) => file === LEAF, env: environment({ NODE_OPTIONS: `--import=${early}` }) })
    expect(shape(run)).toEqual({ vitest: [LEAF], reused: [], alone: [] })
    const said = `${ending}, BROKE OFF before its totals: no test is named as failed`
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`it was red alone after \\d+ms, its output is in [^:]*: ${said}$`)))
    const [name] = readdirSync(redOutputsOf(store))
    expect(readFileSync(path.join(redOutputsOf(store), name!), "utf8")).toMatch(new RegExp(`\\nend of the run: ${said}\\n\\n[^]*1 passed`))
  })

  it("a run alone that did not begin has its reason in the log, behind how it ended (T-P6-693)", async () => {
    const refuses = path.join(dir, "refuses.cjs")
    writeFileSync(refuses, `if (process.argv[1]?.endsWith("test-record-run.mjs")) {
  console.error("node: the option is not allowed")
  process.exit(9)
}
`)
    expect(shape(await start({ select: (file: string) => file === LEAF, env: environment({ NODE_OPTIONS: `--require=${refuses}` }) })).vitest).toEqual([LEAF])
    expect(out).toContainEqual(expect.stringMatching(/: exit code 9, BROKE OFF before its totals: no test is named as failed \| node: the option is not allowed$/))
    expect((await finished(path.join(dir, "no-such-program"), [], {})).status).toBe(128)
    expect(endingOf({ ended: 128, counts: null })).toBe("no exit code, it did not start or was stopped here, BROKE OFF before its totals: no test is named as failed")
  })

  it("what is remembered about a test that is red alone ends when a file that the red run read has changed, and not for another one (T-P6-638)", async () => {
    // Not in the text of the test: the script under test asks for what a run alone does not have.
    const asks = (text: string) => put("packages/p/src/deep.ts", `import fs from "node:fs"\n${text}\nexport const deep = 7\n`)
    const only = { select: (file: string) => file === LEAF }
    const remembered = expect.stringContaining(` > |unit| ${LEAF} runs in vitest: red alone, green in vitest, its output is in `)
    // A run alone has a clock that is ahead.
    asks(`if (Date.now() > ${Date.now() + 86_400_000}) throw new Error("the clock")`)
    const one = await start(only)
    expect(shape(one)).toEqual({ vitest: [LEAF], reused: [], alone: [] })
    expect(await one.settle(green())).toEqual([])
    expect(readRecord(store, LEAF)).toMatchObject({ none: expect.stringMatching(/^red alone, green in vitest, its output is in /), looks: expect.arrayContaining([LEAF, "packages/p/src/deep.ts", "packages/p/src/leaf.ts"]) })
    put("packages/q/src/new.ts", "export {}\n")
    put("packages/p/test/fixtures/in.json", "7 \n")
    expect(shape(await start(only)), "no input of this file").toEqual({ vitest: [LEAF], reused: [], alone: [] })
    expect(out).toContainEqual(remembered)
    const days = Date.now() + 3 * 86_400_000
    expect(shape(await start({ ...only, now: days + 60_000 })).vitest, "tried again after 3 days").toEqual([LEAF])
    expect(out).not.toContainEqual(remembered)
    asks("")
    expect(shape(await start(only)), "the script is repaired").toEqual({ vitest: [], reused: [], alone: [LEAF] })
    expect(shape(await start(only)).reused).toEqual([LEAF])
  })

  it("a script that is repaired before vitest has answered is no input of what is remembered; one that changes while the file runs alone leaves nothing to remember", async () => {
    const only = { select: (file: string) => file === LEAF }
    const late = `if (Date.now() > ${Date.now() + 86_400_000}) throw new Error("the clock")\n`
    const deep = (text: string) => put("packages/p/src/deep.ts", `${text}export const deep = 7\n`)
    deep(late)
    const one = await start(only)
    expect(one.vitest).toEqual([LEAF])
    deep("")
    await one.settle(green())
    expect(shape(await start(only)).alone).toEqual([LEAF])
    // The run itself changes what it has read.
    deep(`import fs from "node:fs"\nconst own = "packages/p/src/deep.ts"\nfs.appendFileSync(own, " ")\n${late}`)
    const two = await start(only)
    expect(two.vitest).toEqual([LEAF])
    const before = readRecord(store, LEAF)
    await two.settle(green())
    expect(readRecord(store, LEAF)).toEqual(before)
  })

  it.each<readonly [string, () => void, boolean]>([
    ["a new file", () => put("packages/p/test/fixtures/new.json", "7"), false],
    ["a new folder with a file", () => put("packages/p/test/fixtures/more/new.json", "7"), false],
    ["a file that goes", () => rmSync(path.join(root, "packages/p/test/fixtures/in.json")), false],
    ["a file that git ignores", () => put("packages/p/test/fixtures/.tmp/new.json", "7"), true],
  ])("a folder that a red run has listed when somebody changes it: %s", async (_, change, remembered) => {
    const only = { select: (file: string) => file === LEAF }
    const [begun, done] = ["begun", "done"].map((name) => path.join(dir, name)) as [string, string]
    put("packages/p/src/deep.ts", `import fs from "node:fs"
fs.readdirSync("packages/p/test/fixtures")
fs.writeFileSync(${JSON.stringify(begun)}, "")
while (!fs.existsSync(${JSON.stringify(done)})) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
if (Date.now() > ${Date.now() + 86_400_000}) throw new Error("the clock")
export const deep = 7
`)
    const running = start(only)
    await expect.poll(() => existsSync(begun), { timeout: 60_000, interval: 20 }).toBe(true)
    change()
    writeFileSync(done, "")
    const one = await running
    expect(one.vitest).toEqual([LEAF])
    await one.settle(green())
    if (remembered) expect(readRecord(store, LEAF)).toMatchObject({ none: expect.stringMatching(/^red alone, green in vitest, its output is in /), lists: expect.arrayContaining(["packages/p/test/fixtures"]) })
    else expect(readRecord(store, LEAF)).toBeNull()
  })

  it("the reason why a file has no key is in the code it runs: when that changes, the file is tried alone again and gets its key", async () => {
    const only = { select: (file: string) => file === LEAF }
    const asks = (text: string) => put("packages/p/src/deep.ts", `import fs from "node:fs"\n${text}\nexport const deep = 7\n`)
    const why = expect.stringMatching(/ alone, .*no key: reads how busy the machine is \(\/proc\/loadavg\)$/)
    /** Without the tracer: the record of the run that found the reason stays. */
    const measuredAt = () => readRecords(store, LEAF)[0]!.endedAt
    asks('fs.readFileSync("/proc/loadavg")')
    expect(shape(await start(only)).alone).toEqual([LEAF])
    const first = measuredAt()
    expect(shape(await start(only)), "the same inputs").toEqual({ vitest: [], reused: [], alone: [LEAF] })
    expect(out).toContainEqual(why)
    expect(measuredAt()).toBe(first)
    // Not an input of this file.
    put("packages/q/src/new.ts", "export {}\n")
    expect(shape(await start(only)).alone).toEqual([LEAF])
    expect(measuredAt()).toBe(first)
    asks('fs.readFileSync("/proc/loadavg", "utf8")')
    expect(shape(await start(only)).alone, "changed, and the reason is still there").toEqual([LEAF])
    const second = measuredAt()
    expect(second).toBeGreaterThan(first)
    expect(shape(await start(only)).alone).toEqual([LEAF])
    expect(measuredAt()).toBe(second)
    asks("fs.existsSync(\"package.json\")")
    expect(shape(await start(only)).alone).toEqual([LEAF])
    expect(readRecord(store, LEAF)).toMatchObject({ none: null, key: expect.any(String) })
    expect(shape(await start(only)).reused).toEqual([LEAF])
  })

  it("a key that a green run lost by chance comes back: the next check measures the file again (T-P6-747)", async () => {
    const only = { select: (file: string) => file === LEAF }
    await start(only)
    const { key, ...green } = readRecord(store, LEAF) as Record<string, unknown>
    const lost = "looks behind mounts at a file whose place here is not known (/w/0/.lake/build/ir)"
    const leaves = (none: string) => {
      rmSync(path.join(store, LEAF.replaceAll("/", "__")), { recursive: true })
      writeRecord(store, { ...green, key: null, none, inputs: key } as never)
    }
    for (const none of [lost, "read a build of Lean that is not made from the sources", "read a build of Lean that is not made from the sources (.lake/build/lib/lean/Gone.olean)", `${lost}; packages/p changed while it ran`]) {
      leaves(none)
      expect(shape(await start(only)), none).toEqual({ vitest: [], reused: [], alone: [LEAF] })
      expect(shape(await start(only)), none).toEqual({ vitest: [], reused: [LEAF], alone: [] })
    }
    // One reason that stays is enough: no second look at what the tracer has said.
    leaves(`${lost}; connects (family:2)`)
    expect(shape(await start(only)).alone).toEqual([LEAF])
    expect(shape(await start(only)).alone).toEqual([LEAF])
    // Green only in another way than a run alone is made here.
    for (const none of [FIRST_RED, "depends on the date", "a test was green only at a later try; connects (family:2)"]) {
      leaves(none)
      expect(shape(await start(only)), none).toEqual({ vitest: [LEAF], reused: [], alone: [] })
    }
  })

  it("a file without a key that is red now runs once: it was green alone with the same inputs (T-P6-747)", async () => {
    const quiet = { select: (file: string) => file === GIT, loadNow: () => 0 }
    test(GIT, '  expect(execFileSync("git", ["tag"], { encoding: "utf8" })).toBe("")')
    expect(shape(await start(quiet)).alone).toEqual([GIT])
    git("tag", "x")
    const now = await start(quiet)
    expect(shape(now)).toEqual({ vitest: [], reused: [], alone: [] })
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ × \\|unit\\| ${GIT} RED after \\d+ms alone, its output is in `)))
    expect(await now.settle(null)).toEqual([`${GIT} is red: it failed alone, see above`])
  })

  it("a file without a key that is green only at a second try says so in its line (T-P6-747)", async () => {
    const only = { select: (file: string) => file === GIT }
    test(GIT, `  expect(1).toBe(1)
})
it("luck", { retry: 1 }, () => {
  const tries = process.env.TMPDIR + "/tries"
  fs.appendFileSync(tries, "x")
  if (execFileSync("git", ["tag"], { encoding: "utf8" }) !== "") expect(fs.readFileSync(tries, "utf8")).toHaveLength(2)`)
    await start(only)
    git("tag", "x")
    expect(shape(await start(only)).alone).toEqual([GIT])
    expect(out).toContainEqual(expect.stringMatching(/ alone, .*no key: asks git about this repository; a test was green only at a later try$/))
    expect(readRecord(store, GIT)?.none, "without the tracer, so nothing is written").toBe("asks git about this repository")
  })

  it("the files without a key run in the same queue as the others: the longest first, and only beside what the memory allows (T-P6-747)", async () => {
    await recorded()
    const [asks] = readRecords(store, GIT)
    // As long as nothing else here, and as large as the room.
    writeRecord(store, { ...asks, key: null, ms: 900_000, memory: 3060 })
    put("packages/p/src/deep.ts", "export const deep = 7 // seven\n")
    put("packages/p/test/fixtures/more.json", "7\n")
    const began: string[] = []
    const run = await start({ jobs: 3, memoryLimit: 4, sayMs: 5, log: (line: string) => { out.push(line); if (line.startsWith("test-reuse: running alone: ")) began.push(line) } })
    expect(shape(run)).toMatchObject({ vitest: [], alone: [DATA, LEAF, GIT] })
    const withGit = began.filter((line) => line.includes(GIT))
    expect(withGit.length).toBeGreaterThan(0)
    for (const line of withGit) expect(line, "alone in the room").not.toMatch(/\), /)
    expect(began.findIndex((line) => line.includes(GIT))).toBe(0)
  })

  /** The files in the order in which a run, one place for all, said what they gave. */
  const order = () => out.flatMap((line) => /^ (?:✓|>|×) \|unit\| (\S+) /.exec(line)?.[1] ?? [])
  const lasted = (file: string, ms: number) => writeRecord(store, { ...readRecord(store, file)!, ms })
  /** What `LEAF` and `DATA` read has changed, and not their own texts. */
  const newInputs = () => {
    put("packages/p/src/deep.ts", "export const deep = 7 // seven\n")
    put("packages/p/test/fixtures/more.json", "7\n")
  }

  it("a file that was red alone and green in vitest goes by the time that it took (T-P6-765)", async () => {
    const only = { select: (file: string) => file === LEAF || file === DATA, jobs: 1 }
    test(LEAF, "  execFileSync('sleep', ['3'])\n  expect(leaf).toBe(process.env.TSL_CHECK_PROFILE === 'ci' ? 7 : 8)", 'import { leaf } from "../src/leaf.ts"')
    const one = await start(only)
    expect(shape(one)).toEqual({ vitest: [LEAF], reused: [], alone: [DATA] })
    await one.settle(green())
    lasted(DATA, 2000)
    newInputs()
    await start(only)
    expect(order()).toEqual([LEAF, DATA])
    // It is no time for the limits of the runs alone.
    expect(readRecord(store, LEAF)).toMatchObject({ ms: 0, aloneMs: expect.any(Number) })
  })

  it("the changed files go first, no more of them than there are places and the longest of them, and the rest by length; not in a check of main (T-P6-765)", async () => {
    await recorded()
    const only = { select: (file: string) => file === LEAF || file === DATA || file === LEAN, jobs: 1 }
    const again = async (options: Options = {}) => {
      lasted(LEAF, 900_000)
      lasted(LEAN, 60_000)
      lasted(DATA, 10)
      return start({ ...only, ...options })
    }
    const change = (file: string) => put(file, `${readFileSync(path.join(root, file), "utf8")}// changed\nexport {}\n`)
    newInputs()
    change(DATA)
    await again()
    expect(order()).toEqual([DATA, LEAF])
    expect(out).toContain(`test-reuse: first, because they changed: ${DATA}`)
    expect(out).toContainEqual(expect.stringMatching(/^test-reuse: the changed files at the front had their results \d+ s after the first file began$/))
    // Its text is known now, and its list of recordings is another.
    put("packages/p/src/deep.ts", "export const deep = 7 // 7\n")
    put("packages/p/test/fixtures/third.json", "7\n")
    put("packages/translate/test/recorded/requests/p/data.json", "[]\n")
    await again()
    expect(order()).toEqual([DATA, LEAF])
    // One place: the longer of two goes first, and the other one follows by length.
    put("packages/p/src/deep.ts", "export const deep = 7 // 07\n")
    change(DATA)
    change(LEAN)
    await again()
    expect(order()).toEqual([LEAN, LEAF, DATA])
    const now = Date.now()
    await (await start({ ofMain: true, now })).settle(green())
    put("packages/p/src/deep.ts", "export const deep = 7 // 007\n")
    change(DATA)
    await again({ ofMain: true, now })
    expect(order()).toEqual([LEAF, DATA])
  })

  it("a record that does not say with which inputs its reason was found counts for nothing: the file is tried alone once", async () => {
    const only = { select: (file: string) => file === GIT }
    await start(only)
    const { inputs, ...old } = readRecord(store, GIT) as Record<string, unknown>
    expect(inputs).toMatch(/^[0-9a-f]{64}$/)
    writeRecord(store, old as never)
    expect(readRecord(store, GIT)).not.toHaveProperty("inputs")
    expect(shape(await start(only)).alone).toEqual([GIT])
    expect(readRecord(store, GIT), "measured again").toHaveProperty("inputs")
  })

  it("the log names the files that run, while they run", async () => {
    const wait = "  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000)"
    for (const file of [DATA, LEAF]) test(file, wait)
    await start({ select: (file) => file === DATA || file === LEAF, jobs: 1, sayMs: 200 })
    const said = (file: string) => out.flatMap((line, at) => (line.startsWith("test-reuse: running alone: ") && line.includes(`${file} (`) ? [at] : []))
    const ended = (file: string) => out.findIndex((line) => line.includes(`${file} (1 tests)`))
    for (const file of [DATA, LEAF]) expect(said(file).length, file).toBeGreaterThan(0)
    for (const file of [DATA, LEAF]) expect(said(file).at(-1), file).toBeLessThan(ended(file))
  })

  it("a red run alone is the last word where only the change can be the reason; the next check asks vitest", async () => {
    const quiet = { select: (file: string) => file === LEAF, loadNow: () => MAX_START_LOAD }
    await start(quiet)
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    // Under load, the load rule of the caller has to see it fail.
    const loaded = await start({ ...quiet, loadNow: () => MAX_START_LOAD + 0.1 })
    expect(shape(loaded)).toEqual({ vitest: [LEAF], reused: [], alone: [] })
    expect(await loaded.settle(null)).toEqual([])
    const one = await start(quiet)
    expect(shape(one)).toEqual({ vitest: [], reused: [], alone: [] })
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ × \\|unit\\| ${LEAF} RED after \\d+ms alone, its output is in [^:]*: FAIL [^\\n]*Error: [^\\n]*\\n[^]*expected 8 to be 7`)))
    expect(out.at(-1)).toContain("0 run in vitest, 1 RED")
    expect(await one.settle(null)).toEqual([`${LEAF} is red: it failed alone, see above`])
    // The code may depend on the date since: then only vitest finds it green.
    const two = await start(quiet)
    expect(shape(two)).toEqual({ vitest: [LEAF], reused: [], alone: [] })
    expect(await two.settle(green())).toEqual([])
    put("packages/p/src/deep.ts", "export const deep = 7\n")
    expect(shape(await start(quiet))).toEqual({ vitest: [], reused: [LEAF], alone: [] })
  })

  it("a file that leaves a process alive is red at once, also one never seen before and on a busy machine: vitest is not asked, and there is no record (T-P6-452)", async () => {
    test(LEAF, '  const child = spawn("sleep", ["600"], { stdio: "ignore", detached: true })\n  child.unref()\n  expect(child.pid).toBeGreaterThan(0)', 'import { spawn } from "node:child_process"')
    const one = await start({ select: (file) => file === LEAF, loadNow: () => 1000 })
    expect(shape(one)).toEqual({ vitest: [], reused: [], alone: [] })
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`^ × \\|unit\\| ${LEAF} RED after \\d+ms alone, its output is in [^:]*: ${LEAF} LEFT ALIVE 1 process, [^]* s old: sleep 600`)))
    expect(await one.settle(null)).toEqual([`${LEAF} is red: it failed alone, see above`])
    expect(readRecords(store, LEAF).filter(({ key }) => key !== null)).toEqual([])
  })

  it("a red run alone of a test that was never green alone, or has another text now, is for vitest", async () => {
    const quiet = { select: (file: string) => file === LEAF, loadNow: () => 0 }
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    expect((await start(quiet)).vitest).toEqual([LEAF])
    put("packages/p/src/deep.ts", "export const deep = 7\n")
    await start(quiet)
    test(LEAF, "  expect(leaf).toBe(9)", 'import { leaf } from "../src/leaf.ts"')
    expect((await start(quiet)).vitest).toEqual([LEAF])
  })

  it("a test that is red runs alone once, not again with the real date: vitest does that", async () => {
    const runs = path.join(dir, "runs")
    test(LEAF, `  fs.appendFileSync(${JSON.stringify(runs)}, "x")\n  expect(new Date().getTime()).toBeLessThan(Date.UTC(2028, 0, 1))`)
    expect((await start({ select: (file) => file === LEAF })).vitest).toEqual([LEAF])
    expect(readFileSync(runs, "utf8")).toBe("x")
  })

  it("a file that was called red is measured again when it is repaired", async () => {
    const quiet = { select: (file: string) => file === LEAF, loadNow: () => 0 }
    await start(quiet)
    put("packages/p/src/deep.ts", "export const deep = 8\n")
    await start(quiet)
    put("packages/p/src/deep.ts", "export const deep = 3 + 4\n")
    expect(shape(await start(quiet))).toEqual({ vitest: [], reused: [], alone: [LEAF] })
  })

  it("a file with a known failure is never reused and never runs alone", async () => {
    await recorded()
    const two = await start({ always: new Set([LEAF]) })
    expect(two.vitest).toContain(LEAF)
    expect(out).toContain(` > |unit| ${LEAF} runs in vitest: it is in the list of known failures`)
  })

  it("another tree with the same content uses the records, with another caller's variables, also one nobody knows; one of the list ends them, and the log says that it alone does", async () => {
    await recorded()
    const other = path.join(dir, "other")
    git("worktree", "add", "-q", "--detach", other)
    outputOf("cp", ["-r", path.join(root, "node_modules"), other])
    // Both have built: whether `.lake` is there is a part of the names at the root only.
    const env = environment({ TSL_HEAVY_TOKEN: "x", TSL_VITEST_WORKERS: "8", npm_command: "run", MERGE: "--merge", PATH: pathWithTools(`${other}/node_modules/.bin`) })
    const there = await start({ root: other, env })
    expect(names(there.reused)).toEqual(ALL.filter((file) => file !== GIT))
    out.length = 0
    expect((await start({ env: environment({ QADI_PIN: "1" }) })).reused.size).toBe(0)
    expect(out).toContain(`test-reuse: ONLY the environment (QADI_PIN) differs: ${ALL.length - 1} files have a green record with the same inputs`)
  })

  it("a start script that names its program through a link or by its place, as pnpm happens to write it, is one installation; another program is not", () => {
    put("node_modules/.pnpm/tool/cli.js", "")
    put("node_modules/.pnpm/tool/other.js", "")
    mkdirSync(path.join(root, "node_modules/.pnpm/user"))
    symlinkSync("../tool", path.join(root, "node_modules/.pnpm/user/tool"))
    const installed = (to: string) => {
      put("node_modules/.pnpm/user/node_modules/.bin/tool", `#!/bin/sh\nexec node "$basedir/${to}" "$@"\n`)
      return installedPackages(root)
    }
    const one = installed("../../tool/cli.js")
    expect(installed("../../../tool/cli.js")).toBe(one)
    for (const other of ["../../tool/other.js", "../../tool/none.js", "../../../../../../outside.js"]) expect(installed(other), other).not.toBe(one)
    writeFileSync(path.join(dir, "outside.js"), "")
    expect(installed("../../../../../../outside.js")).not.toBe(one)
  })

  it("the files of the gherkin project run beside the others", async () => {
    const line = (name: string) => `  fs.appendFileSync(${JSON.stringify(path.join(dir, "order"))}, "${name}")\n  for (let turn = 0; turn < 200 && fs.readFileSync(${JSON.stringify(path.join(dir, "order"))}, "utf8").length < 3; turn++) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)\n  expect(fs.readFileSync(${JSON.stringify(path.join(dir, "order"))}, "utf8")).toHaveLength(3)`
    for (const name of ["a", "b"]) test(`features/${name}.test.ts`, line(name))
    test(LEAF, line("u"))
    put("vitest.config.ts", 'const of = (name, include) => ({ test: { name, include: [include], exclude: [], testTimeout: 30000 } })\nexport default { test: { isolate: false, pool: "forks", projects: [of("gherkin", "features/*.test.ts"), of("unit", "packages/p/test/leaf.test.ts")] } }\n')
    expect((await start({ jobs: 3 })).alone.size).toBe(3)
  })

  it("an interrupted check ends what it started and keeps nothing", async () => {
    test(LEAF, `  fs.writeFileSync(${JSON.stringify(path.join(dir, "pid"))}, String(process.pid))\n  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 120000)`)
    const interrupt = new AbortController()
    const startedAt = Date.now()
    const run = start({ signal: interrupt.signal, select: (file) => file === LEAF })
    const ended = expect(run).rejects.toThrow("aborted")
    const pid = await written(path.join(dir, "pid"))
    interrupt.abort()
    await ended
    expect(Date.now() - startedAt, "it does not wait for the end of the test").toBeLessThan(100_000)
    await ends(pid)
    expect(readRecord(store, LEAF)).toBeNull()
  })

  it("an interrupted check keeps the files that were green before (T-P6-662)", async () => {
    const [quick, slow] = [DATA, LEAF]
    test(quick, "  expect(1).toBe(1)")
    test(slow, "  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 120000)")
    const interrupt = new AbortController()
    const lines: string[] = []
    const run = start({ signal: interrupt.signal, jobs: 2, select: (file) => file === quick || file === slow, log: (text) => lines.push(text) })
    const ended = expect(run).rejects.toThrow("aborted")
    await vi.waitFor(() => expect(lines).toContainEqual(expect.stringMatching(new RegExp(`${quick} .*ms alone`))), 60_000)
    expect(readRecord(store, quick), "not yet: they are written once a minute").toBeNull()
    interrupt.abort()
    expect(readRecord(store, quick), "at once, for the caller ends right after the signal").not.toBeNull()
    await ended
    expect(readRecord(store, slow)).toBeNull()
  })

  it("a run that is interrupted has ended when the answer comes, and what it started ends too, also without the tracer", async () => {
    const child = path.join(dir, "child")
    test(LEAF, `  fs.writeFileSync(${JSON.stringify(child)}, String(spawn("sleep", ["150"], { detached: true, stdio: "ignore" }).pid))\n  fs.writeFileSync(${JSON.stringify(path.join(dir, "pid"))}, String(process.pid))\n  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150000)`, 'import { spawn } from "node:child_process"')
    const interrupt = new AbortController()
    const run = runAlone({ root, file: LEAF, settings: (await testFiles(root)).get(LEAF), env: environment(), signal: interrupt.signal })
    const [pid, started] = [await written(path.join(dir, "pid")), await written(child)]
    try {
      // The run is a child of this process, and its worker, which the test is in, is a child of the run: whoever inherits that one collects it later (T-P6-622).
      const alone = Number(/^\d+ \(.*\) \S (\d+)/s.exec(readFileSync(`/proc/${pid}/stat`, "utf8"))![1])
      expect(readFileSync(`/proc/${alone}/stat`, "utf8")).toMatch(new RegExp(`^${alone} \\(.*\\) \\S ${process.pid} `, "s"))
      expect([alone, pid, started].map(runs)).toEqual([true, true, true])
      interrupt.abort()
      expect(await run).toMatchObject({ green: false, ended: 128 })
      expect(existsSync(`/proc/${alone}`), "collected, not only told to end").toBe(false)
      // Not whether the worker is collected: its parent is gone, so that is done by systemd, at its time (T-P6-600).
      expect(runs(pid), "ended, not only told to end").toBe(false)
      await ends(started)
    } finally {
      if (runs(started)) process.kill(started, "SIGKILL")
    }
  })
})

describe.runIf(linux)("the end of a command", () => {
  /** Starts `body` with our own way to kill, which also notes the numbers it was called with. */
  const command = (body: string, options: { signal?: AbortSignal; limitMs?: number }, below = () => new Map<number, string | null>()) => {
    const killed: number[] = []
    const kill = (pid: number) => {
      killed.push(pid)
      if (runs(pid)) process.kill(pid, "SIGKILL")
      return below()
    }
    return { killed, answer: finished(process.execPath, ["-e", body], { ...options, kill }) }
  }

  it("a command that a signal ended by itself has the number that the tracer gives for it (T-P6-693)", async () => {
    expect(await finished(process.execPath, ["-e", 'process.kill(process.pid, "SIGTERM")'], {})).toMatchObject({ status: 143, stopped: false })
  })

  it("a command that has ended is not signalled, since its number can be that of another program; the answer does not wait for what holds the output", async () => {
    const [own, held] = [path.join(dir, "own"), path.join(dir, "held")]
    const interrupt = new AbortController()
    const { killed, answer } = command(`
      const { spawn } = require("node:child_process"), { writeFileSync } = require("node:fs")
      const child = spawn("sleep", ["150"], { detached: true, stdio: ["ignore", "inherit", "inherit"] })
      child.unref()
      writeFileSync(${JSON.stringify(held)}, String(child.pid))
      writeFileSync(${JSON.stringify(own)}, String(process.pid))`, { signal: interrupt.signal })
    const [pid, holder] = [await written(own), await written(held)]
    try {
      await expect.poll(() => existsSync(`/proc/${pid}`), { timeout: 60_000, interval: 20 }).toBe(false)
      interrupt.abort()
      // It ended by itself with 0, but nobody has its whole output: an interrupted run is never green (T-P6-564).
      expect(await answer).toMatchObject({ status: 128 })
      expect(killed).toEqual([])
      expect(runs(holder), "it was still there, so the answer did not wait for it").toBe(true)
    } finally {
      if (runs(holder)) process.kill(holder, "SIGKILL")
    }
  })

  it.each<readonly [string, (pid: number) => string | null, boolean]>([
    ["waits for a process below the command that takes a while to die", startOf, false],
    ["does not wait for another program that has the number now", () => "1", true],
    ["does not wait for ever", startOf, true],
  ])("the answer %s", async (_, start, goesOn) => {
    const [own, below] = [path.join(dir, "own"), path.join(dir, "below")]
    const interrupt = new AbortController()
    let pid = 0
    // Our way to kill leaves the process below alone: it ends later, as a large one does.
    const { answer } = command(`
      const { spawn } = require("node:child_process"), { writeFileSync } = require("node:fs")
      writeFileSync(${JSON.stringify(below)}, String(spawn("sleep", ["150"], { detached: true, stdio: "ignore" }).pid))
      writeFileSync(${JSON.stringify(own)}, String(process.pid))
      setInterval(() => {}, 1000)`, { signal: interrupt.signal }, () => new Map([[pid, start(pid)]]))
    await written(own)
    pid = await written(below)
    try {
      expect(runs(pid)).toBe(true)
      interrupt.abort()
      if (!goesOn) setTimeout(() => process.kill(pid, "SIGKILL"), 500)
      expect(await answer).toMatchObject({ status: 128 })
      expect(runs(pid)).toBe(goesOn)
    } finally {
      if (runs(pid)) process.kill(pid, "SIGKILL")
    }
  })

  it("the answer waits for what the first of two ends was told, when an interrupt comes after the limit", async () => {
    const below = spawn("sleep", ["150"], { stdio: "ignore" })
    const interrupt = new AbortController()
    let calls = 0
    // The command is still there after the first call. At the second one the process below is not in its tree any more.
    const kill = (pid: number): Map<number, string | null> => {
      if (++calls === 1) return new Map([[below.pid!, startOf(below.pid!)]])
      process.kill(pid, "SIGKILL")
      setTimeout(() => below.kill("SIGKILL"), 500)
      return new Map()
    }
    try {
      const answer = finished(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { signal: interrupt.signal, limitMs: 1, kill })
      await expect.poll(() => calls, { timeout: 60_000, interval: 5 }).toBe(1)
      interrupt.abort()
      expect(await answer).toMatchObject({ status: 128 })
      expect(calls).toBe(2)
      expect(runs(below.pid!)).toBe(false)
    } finally {
      below.kill("SIGKILL")
    }
  })

  it.each<readonly [string, () => { signal?: AbortSignal; limitMs?: number }]>([
    ["the limit", () => ({ limitMs: 1_000 })],
    ["an interrupt before it began", () => ({ signal: AbortSignal.abort() })],
  ])("a command that runs is ended once by %s", async (_, options) => {
    const { killed, answer } = command("setInterval(() => {}, 1000)", options())
    expect(await answer).toMatchObject({ status: 128 })
    expect(killed).toHaveLength(1)
    expect(existsSync(`/proc/${killed[0]}`)).toBe(false)
  })
})

describe.runIf(linux)("a run without reuse", () => {
  it.each<readonly [string, Options, string]>([
    ["asked for", { fresh: "TSL_CHECK_FRESH=1" }, "TSL_CHECK_FRESH=1"],
    ["where there are no records", { directory: null }, "there are no records on GitHub Actions and under TSL_CHECK_PROFILE=local"],
    ["with a compiler of unknown content", { env: { TSL_LAKE: "/x" } }, "no key can be made: TSL_LAKE names another lake"],
    ["for the order of the files", { env: { TSL_VITEST_SERIAL: "1" } }, "TSL_VITEST_SERIAL=1 asks for their order"],
  ])("%s: vitest gets no list", async (_, options, reason) => {
    const run = await start(options)
    expect(shape(run)).toEqual({ vitest: null, reused: [], alone: [] })
    expect(out).toEqual([`test-reuse: every test file runs in vitest: ${reason}`])
    expect(await run.settle(green())).toEqual([])
  })

  it("the check of main runs everything when the net is overdue; a check of another commit, one that left no report, and one that failed to compare do not count", async () => {
    await recorded()
    const now = Date.now()
    const daily = "test-reuse: every test file runs in vitest: the daily net has not been full for 36 hours, so this check of main reuses nothing"
    expect(await start({ now })).toMatchObject({ vitest: [], env: {} })
    const crashed = await start({ ofMain: true, now })
    expect([crashed.vitest, out]).toEqual([null, [daily]])
    expect(await crashed.settle(null)).toEqual([])
    const asked = await start({ fresh: "--fresh", now })
    await asked.settle(green())
    const whole = await start({ ofMain: true, now })
    expect(whole.vitest).toBeNull()
    expect(whole.env, "the tests share no work").toEqual({ TSL_TEST_FRESH: "1", TSL_LEAN_PROBE_CACHE: "again", TSL_TEST_MARKS: expect.any(String) })
    expect(await whole.settle(green())).toEqual([])
    expect(out).toContain("test-reuse: 4 records would have been used, 0 of them wrong")
    expect(readNet(store), "the check has not ended yet").not.toHaveProperty("full")
    whole.endsGreen!()
    expect(out.at(-1)).toBe("test-reuse: the net is FULL: 4 files were compared, and 1 without a usable record run in every check until a comparison held")
    expect((await start({ ofMain: true, now: now + LATE_MS - 1 })).vitest).toEqual([])
    expect((await start({ ofMain: true, now: now + LATE_MS })).vitest).toBeNull()
    writeFileSync(path.join(store, "net.json"), "damaged")
    expect((await start({ ofMain: true, now })).vitest).toBeNull()
  })

  /** A complete check of main whose steps are all green. */
  const complete = async (now: number, results = green(), how = {}) => {
    const run = await start({ ofMain: true, now })
    expect(run.vitest).toBeNull()
    expect(await run.settle(results, how)).toEqual([])
    run.endsGreen!()
  }

  it("only a green and complete check fills the net: not one that is red, that left a file out, or whose commit changed (T-P6-817)", async () => {
    await recorded()
    dropRecord(store, LEAF)
    const now = Date.now()
    const isFull = async (results = green(), how = {}, during = () => {}) => {
      rmSync(path.join(store, "net.json"), { force: true })
      const run = await start({ ofMain: true, now })
      during()
      await run.settle(results, how)
      run.endsGreen!()
      return readNet(store).full !== undefined
    }
    expect(await isFull()).toBe(true)
    const without = green()
    without.delete(LEAF)
    expect(await isFull(without), "a file did not run").toBe(false)
    expect(out.at(-1)).toContain("the net is NOT FULL: 1 files did not run; ")
    // Here and in the next one no file holds the net open, so only the guard that is meant says no.
    expect(await isFull(green(), {}, () => commit("another")), "on two commits").toBe(false)
    expect(out.at(-1)).toContain("the net is NOT FULL: the commit changed while it ran; 0 files were not compared")
    const red = new Map([...green(), [LEAF, { green: false, counts: { passed: 0, failed: 1, skipped: 0 } }]])
    expect(await isFull(red, { red: true }), "a file without a record is red").toBe(false)
    expect(out.at(-1)).toContain("the net is NOT FULL: the run is red; 0 files were not compared")
    // This one lets no record count any more.
    expect(await isFull(green(), { red: true }), "red for no file's sake").toBe(false)
  })

  it("a check that was not overdue at its start is an ordinary one, also when the hour comes before its tests: it fills no net, and the next is complete (T-P6-817)", async () => {
    await recorded()
    const now = Date.now()
    const net = { files: {}, full: now - LATE_MS, steps: now - 2 * LATE_MS }
    writeNet(store, (next) => Object.assign(next, net))
    const run = await start({ ofMain: true, now, fresh: null })
    expect(names(run.reused)).toEqual(ALL.filter((file) => file !== GIT))
    expect(await run.settle(green())).toEqual([])
    run.endsGreen?.()
    expect(readNet(store)).toEqual(net)
    expect((await start({ ofMain: true, now })).vitest).toBeNull()
  })

  it.each([
    ["a part noted a wrong record", () => noteWrong(store, DATA, Date.now()), `: ${DATA}`],
    ["the reuse was turned off", () => writeFileSync(path.join(store, "OFF"), ""), ""],
  ])("the net is not full when %s between the tests and the end of the check (T-P6-817)", async (_, happens, named) => {
    await recorded()
    const run = await start({ ofMain: true, now: Date.now() })
    await run.settle(green())
    happens()
    run.endsGreen!()
    expect(readNet(store).full).toBeUndefined()
    expect(out.at(-1)).toBe(`test-reuse: the net is NOT FULL: a record was wrong, seen while this check ended${named}`)
  })

  it("a file that was green only in the repeat keeps the time of its last comparison: the net is full while that is within 30 hours (T-P6-817)", async () => {
    await recorded()
    const now = Date.now()
    const flaky = () => new Map([...green(), [DATA, { green: false, counts: { passed: 0, failed: 1, skipped: 0 } }]])
    const before = (hours: number) => writeNet(store, (net: { files: object; full?: number; tried?: number }) => Object.assign(net, { files: { [DATA]: { at: now - hours * 3_600_000 } }, full: undefined, tried: undefined }))
    before(29)
    await complete(now, flaky(), { excused: true })
    expect(readNet(store)).toMatchObject({ full: now, files: { [DATA]: { at: now - 29 * 3_600_000 }, [LEAF]: { at: now } } })
    before(31)
    await complete(now, flaky(), { excused: true })
    expect(readNet(store).full).toBeUndefined()
    expect(out.at(-1)).toContain("the net is NOT FULL: 1 files were not compared")
    expect((await start({ now })).reused.has(DATA), "its record is right").toBe(true)
  })

  it("each check says how many files are on the list, and names with the reason who is there for more than 48 hours (T-P6-817)", async () => {
    await recorded()
    const now = Date.now()
    const since = (hours: number) => now - hours * 3_600_000
    writeNet(store, (net: { files: object }) => Object.assign(net, { files: { [DATA]: { runs: since(49) }, [LEAF]: { runs: since(48) }, "tests/gone.test.ts": { runs: since(99) } }, full: now }))
    dropRecord(store, DATA)
    await start({ now })
    expect(out).toContain("test-reuse: 2 of these files are on the list of the net: they run in every check until a comparison held")
    expect(out.filter((line) => line.includes("ON THE LIST"))).toEqual([`test-reuse: ON THE LIST FOR 49 h: ${DATA}: it has no record`])
  })

  it("a complete check without records to compare fills no net: the checks after it reuse, and write them (T-P6-749)", async () => {
    const now = Date.now()
    const empty = await start({ ofMain: true, now })
    expect(empty.vitest).toBeNull()
    expect(await empty.settle(green())).toEqual([])
    expect(out).toContain("test-reuse: 0 files compared with their records")
    expect(out.at(-1)).toContain("the net is NOT FULL: ")
    expect(readNet(store).full).toBeUndefined()
    expect((await start({ ofMain: true, now: now + AGAIN_MS - 1 })).vitest).not.toBeNull()
    expect((await start({ ofMain: true, now: now + AGAIN_MS })).vitest).toBeNull()
  })

  it("a file without a usable record when the net became full runs in every check, also in that of main, until a comparison held (T-P6-791)", async () => {
    await recorded()
    const now = Date.now()
    const change = (text: string) => put("packages/p/src/deep.ts", `export const deep = 7 // ${text}\n`)
    change("one")
    const whole = await start({ ofMain: true, now })
    expect(await whole.settle(green())).toEqual([])
    whole.endsGreen!()
    expect(readNet(store)).toMatchObject({ full: now, steps: now })
    expect(readNet(store).files[LEAF]).toEqual({ runs: now })
    // The same tree each time: from the second check on it has a record that counts, which nobody has compared.
    for (const ofMain of [true, false, true]) {
      const next = await start({ ofMain })
      expect(names(next.reused)).toEqual(ALL.filter((file) => file !== LEAF && file !== GIT))
      expect(next.alone.has(LEAF)).toBe(true)
    }
    const compares = await start({ fresh: "--fresh" })
    expect(await compares.settle(green())).toEqual([])
    expect(names((await start({ ofMain: true })).reused)).toEqual(ALL.filter((file) => file !== GIT))
  })

  it("while the net is open no file is noted as one without a record; the step that makes it full notes each (T-P6-791)", async () => {
    await recorded()
    const now = Date.now()
    put("packages/p/src/deep.ts", "export const deep = 7 // other\n")
    const record = readRecord(store, DATA)
    dropRecord(store, DATA)
    writeRecord(store, { ...record, startedAt: now - 4 * 24 * 3_600_000, endedAt: now - 4 * 24 * 3_600_000 })
    await complete(now)
    expect(readNet(store).full, "the record of DATA is too old").toBeUndefined()
    expect(readNet(store).files).not.toHaveProperty([LEAF])
    dropRecord(store, DATA)
    const later = now + AGAIN_MS
    await complete(later)
    expect(readNet(store)).toMatchObject({ full: later, files: { [LEAF]: { runs: later }, [DATA]: { runs: later } } })
  })

  it("a file whose record is too old, or was run again without a green end, holds the net open (T-P6-791)", async () => {
    await recorded()
    const now = Date.now()
    const isFull = async () => {
      rmSync(path.join(store, "net.json"), { force: true })
      await complete(now)
      return readNet(store).full !== undefined
    }
    expect(await isFull()).toBe(true)
    const record = readRecord(store, LEAF)
    dropRecord(store, LEAF)
    expect(await isFull(), "none at all").toBe(true)
    writeRecord(store, { ...record, startedAt: now - 4 * 24 * 3_600_000, endedAt: now - 4 * 24 * 3_600_000 })
    expect(await isFull(), "too old").toBe(false)
    expect(out.at(-1)).toContain("the net is NOT FULL: 1 files ")
    dropRecord(store, LEAF)
    mark(marksOf(store), DATA, newRun())
    expect(await isFull(), "begun again, and not ended green").toBe(false)
  })

  it("no file of a run that is red for no file's sake is noted as compared (T-P6-749)", async () => {
    await recorded()
    const run = await start({ fresh: "--fresh" })
    await run.settle(green(), { red: true })
    expect(out).toContain("test-reuse: 0 files compared with their records")
    expect(readNet(store).files).toEqual({})
  })

  it("only a file that held is noted as compared, also beside one whose record was wrong (T-P6-749)", async () => {
    await recorded()
    const now = Date.now()
    const run = await start({ fresh: "--fresh", now })
    expect(await run.settle(green({ [LEAF]: { green: false, counts: { passed: 0, failed: 1, skipped: 0 } } }), { red: true })).toHaveLength(1)
    const { files } = readNet(store)
    expect(Object.keys(files).sort()).toEqual(ALL.filter((file) => file !== GIT).sort())
    expect(files[LEAF], "wrong until a record of it holds (T-P6-791)").toEqual({ since: now, wrong: now })
    expect(files[DATA]).toEqual({ at: now })
  })

  it.each<readonly [string, Parameters<typeof green>[0], string]>([
    ["red", { [LEAF]: { green: false, counts: { passed: 0, failed: 1, skipped: 0 } } }, "now 0 passed, 1 failed"],
    ["red outside its tests", { [LEAF]: { green: false } }, "now 1 passed"],
    ["green with another number of tests", { [LEAF]: { counts: { passed: 1, failed: 0, skipped: 1 } } }, "now 1 passed, 1 skipped"],
    ["not there", { [LEAF]: undefined }, "now did not run"],
  ])("a file with a record that is %s turns the reuse off, until somebody turns it on", async (_, over, what) => {
    const at = git("rev-parse", "HEAD")
    await recorded()
    const whole = await start({ fresh: "--fresh" })
    const problems = await whole.settle(green(over))
    expect(problems).toHaveLength(1)
    expect(problems[0]).toBe(`A RECORD WAS WRONG, the reuse is now OFF on this machine, tell the owner: ${LEAF}: recorded 1 passed at ${at}, ${what}; again alone green (1 passed)`)
    expect(readRecord(store, LEAF)).toBeNull()
    const next = await start()
    expect(next.vitest).toBeNull()
    expect(out[0]).toContain("THE REUSE IS OFF, tell the owner. It was turned off at ")
    expect(out[0]).toContain(`${LEAF}: recorded 1 passed`)
    expect(await next.settle(green(over))).toEqual([])
    turnOn(store)
    expect(offReason(store)).toBeNull()
    expect(readdirSync(store).filter((name) => name.includes(".test.ts")), "every record is gone").toEqual([])
  })

  it("a load flake is named and is no difference; a red file without a record says nothing", async () => {
    await recorded()
    const red = { green: false, counts: { passed: 0, failed: 1, skipped: 0 } }
    const flaky = await start({ fresh: "--fresh" })
    expect(await flaky.settle(green({ [LEAF]: red }), { excused: true })).toEqual([])
    expect(out).toContainEqual(expect.stringContaining(`NO DIFFERENCE, red under load and green when it ran again alone: ${LEAF}`))
    const other = await start({ fresh: "--fresh" })
    expect(await other.settle(green({ [GIT]: red }))).toEqual([])
    const fewer = await start({ fresh: "--fresh" })
    expect(await fewer.settle(green({ [LEAF]: { counts: { passed: 0, failed: 0, skipped: 1 } } }), { excused: true }), "the load explains a red test, not a missing one").toHaveLength(1)
  })

  describe("a red file with a record is judged by its own second run, whatever else was red (T-P6-524)", () => {
    const BUSY = MAX_START_LOAD + 0.1
    const RED = { green: false, counts: { passed: 0, failed: 1, skipped: 0 } }
    /** A file whose next run is told by a file beside the repository: what no list holds, and no edit of the tree. */
    const steered = (file: string) =>
      put(file, `import fs from "node:fs"
import { expect, it } from "vitest"
const how = fs.existsSync(${JSON.stringify(path.join(dir, path.basename(file)))}) ? fs.readFileSync(${JSON.stringify(path.join(dir, path.basename(file)))}, "utf8") : ""
if (how === "not collected") throw new Error(how)
let tries = 0
it("t", { retry: 1 }, () => {
  tries += 1
  expect(how).not.toBe("red")
  if (how === "second try") expect(tries).toBe(2)
  if (how === "late") void Promise.reject(new Error(how))
})
if (how === "one more") it("one more", () => {})
`)
    const steer = (file: string, how: string) => writeFileSync(path.join(dir, path.basename(file)), how)
    /** A run without reuse at that load, with records of LEAF and DATA. */
    const whole = async (loadNow: () => number) => {
      await recorded()
      steered(LEAF)
      steered(DATA)
      commit("steered")
      expect(names((await start()).alone)).toEqual([DATA, LEAF, GIT])
      return start({ fresh: "--fresh", loadNow })
    }
    /** LEAF was red in the whole run, and another file for a real reason; `then` comes before LEAF runs again. */
    const judged = async ({ load = BUSY as number, during = undefined as [number, number] | undefined, leaf = RED as NonNullable<Parameters<typeof green>[0]>[string] | null, then = () => {} }) => {
      const { settle } = await whole(() => load)
      const now = Date.now()
      then()
      return settle(green({ [LEAF]: leaf === null ? undefined : { ...leaf, during: during ?? [now, now + 1] }, [GIT]: RED }))
    }

    it("red under load, green again with the counts of the record: no difference, named, and the record stays", async () => {
      expect(await judged({})).toEqual([])
      expect(out).toContainEqual(expect.stringMatching(/^test-reuse: NO DIFFERENCE, red under load .*leaf\.test\.ts: recorded 1 passed at [0-9a-f]+, now 0 passed, 1 failed; again alone green \(1 passed\); the load was 24\.1 or more while it ran, the guard is 24$/))
      expect(out).toContainEqual(expect.stringMatching(/^test-reuse: \d records would have been used, 0 of them wrong$/))
      expect(offReason(store)).toBeNull()
      expect(readRecord(store, LEAF)).not.toBeNull()
    })
    it("red again where the tests share no work, and green where they may: the record is right, the reuse stays on, and the check is red for it (T-P6-583)", async () => {
      await recorded()
      const lean = path.join(dir, "lean")
      test(LEAF, `  if (fs.existsSync(${JSON.stringify(lean)})) fs.appendFileSync(${JSON.stringify(lean)}, String(process.env.TSL_LEAN_PROBE_CACHE) + ",")\n  expect(process.env.TSL_TEST_FRESH).toBe(undefined)`)
      commit("about the reuse")
      expect(names((await start()).alone)).toEqual([LEAF, GIT])
      const now = Date.now()
      const { settle } = await start({ ofMain: true, now })
      writeFileSync(lean, "")
      const problems = await settle(green({ [LEAF]: { ...RED, during: [now, now + 1] } }))
      expect(problems).toEqual([expect.stringMatching(/^RED ONLY WHERE THE TESTS SHARE NO WORK .*leaf\.test\.ts: recorded 1 passed at [0-9a-f]+, now 0 passed, 1 failed; again alone red \(0 passed, 1 failed\); without the variable green/)])
      expect(offReason(store)).toBeNull()
      expect(readRecord(store, LEAF)).not.toBeNull()
      expect(readFileSync(lean, "utf8"), "Lean itself is asked in both repetitions").toBe("again,again,")
      expect((await start({ ofMain: true, now })).vitest, "the next check of main compares again").toBeNull()
    })
    it.each([
      ["with another number of tests", 'if (process.env.TSL_TEST_FRESH === undefined && fs.existsSync(how)) it("one more", () => {})', () => {}],
      ["only at a second try", 'let tries = 0\nit("late", { retry: 1 }, () => {\n  tries += 1\n  if (process.env.TSL_TEST_FRESH === undefined && fs.existsSync(how)) expect(tries).toBe(2)\n})', () => {}],
      ["on a tree that was edited", "", () => put("packages/p/src/deep.ts", "export const deep = 7 // repaired\n")],
    ])("but green there %s, it is a wrong record as before", async (_, more, then) => {
      await recorded()
      const how = path.join(dir, "how")
      put(LEAF, `import fs from "node:fs"\nimport { expect, it } from "vitest"\nconst how = ${JSON.stringify(how)}\nit("t", () => expect(process.env.TSL_TEST_FRESH).toBe(undefined))\n${more}\n`)
      commit("about the reuse")
      expect(names((await start()).alone)).toEqual([LEAF, GIT])
      const { settle } = await start({ fresh: "--fresh" })
      writeFileSync(how, "")
      then()
      expect(await settle(green({ [LEAF]: RED }))).toEqual([expect.stringMatching(/^A RECORD WAS WRONG/)])
      expect(offReason(store)).toContain("again alone red")
      expect(readRecord(store, LEAF)).toBeNull()
    })
    it("two such files are two judgements: the wrong record alone is dropped, and turns the reuse off", async () => {
      const { settle } = await whole(() => BUSY)
      const during = [Date.now(), Date.now() + 1]
      steer(DATA, "red")
      expect(await settle(green({ [LEAF]: { ...RED, during }, [DATA]: { ...RED, during } }))).toEqual([expect.stringContaining(`${DATA}: recorded 1 passed`)])
      expect(offReason(store)).not.toContain(LEAF)
      expect(readRecord(store, LEAF)).not.toBeNull()
      expect(readRecord(store, DATA)).toBeNull()
    })
    it("one calm moment while it ran, and the load explains nothing", async () => {
      const loads: number[] = []
      const { settle } = await whole(() => (loads.push(loads.length === 0 ? BUSY : 0), loads.at(-1)!))
      const from = Date.now()
      await vi.waitFor(() => expect(loads).toHaveLength(2), 15_000)
      expect(await settle(green({ [LEAF]: { ...RED, during: [from, Date.now()] } }))).toHaveLength(1)
      expect(offReason(store)).toContain("again alone green (1 passed)")
    })
    it.each<readonly [string, Parameters<typeof judged>[0], string]>([
      ["red again", { then: () => steer(LEAF, "red") }, "again alone red (0 passed, 1 failed)"],
      ["red again outside its tests, with the counts of the record", { then: () => steer(LEAF, "late") }, "again alone red (1 passed)"],
      ["green again with another number of tests", { then: () => steer(LEAF, "one more") }, "again alone green (2 passed)"],
      ["that has no second result", { then: () => steer(LEAF, "not collected") }, "again alone red"],
      ["green again only at a second try", { then: () => steer(LEAF, "second try") }, "again alone green (1 passed)"],
      ["green again on a tree that was edited", { then: () => put("packages/p/src/deep.ts", "export const deep = 7 // repaired\n") }, "again alone green (1 passed); packages/p/src/deep.ts changed during the check"],
      ["green again after an edit of the plan", { then: () => put(".plan/x.md", "") }, "again alone green (1 passed); .plan/x.md changed during the check"],
      ["red on a machine that was not overloaded", { load: MAX_START_LOAD }, "again alone green (1 passed)"],
      ["red at an unknown time", { during: [Number.NaN, Number.NaN] }, "again alone green (1 passed)"],
      ["red before the load was known", { during: [1, 2] }, "again alone green (1 passed)"],
      ["green under load with another number of tests", { leaf: { green: true, counts: { passed: 2, failed: 0, skipped: 0 } } }, "again alone green (1 passed)"],
      ["that did not run", { leaf: null }, "again alone green (1 passed)"],
    ])("a file %s turns the reuse off", async (_, how, again) => {
      expect(await judged(how)).toEqual([expect.stringMatching(/^A RECORD WAS WRONG/)])
      expect(offReason(store)).toContain(`${LEAF}: recorded 1 passed`)
      expect(offReason(store)).toContain(again)
      expect(readRecord(store, LEAF)).toBeNull()
    })
    it("the times come from the report of vitest, and only of a file with a red test: for another it gives the start of the run", () => {
      const outside = { name: "/r/b.test.ts", status: "failed", assertionResults: [{ status: "pending" }], startTime: 5, endTime: 5 }
      expect(resultsOf({ testResults: [outside] }, "/r").get("b.test.ts")).toEqual({ green: false, counts: { passed: 0, failed: 0, skipped: 1 } })
      expect(resultsOf({ testResults: [{ name: "/r/a.test.ts", status: "failed", assertionResults: [{ status: "failed" }], startTime: 5, endTime: 9 }] }, "/r").get("a.test.ts")).toEqual({ green: false, counts: { passed: 0, failed: 1, skipped: 0 }, during: [5, 9] })
    })
  })

  it("a check removes the records that are too old, once an hour (T-P6-849)", async () => {
    const old = path.join(store, "packages__p__test__gone.test.ts", "x.json")
    const age = () => {
      mkdirSync(path.dirname(old), { recursive: true })
      writeFileSync(old, "")
      utimesSync(old, 1, 1)
    }
    const left = async () => {
      await start({ select: () => false })
      return existsSync(old)
    }
    age()
    expect(await left()).toBe(false)
    age()
    expect(await left(), "done less than an hour ago").toBe(true)
    const note = path.join(store, "cleared")
    const before = (Date.now() - CLEAR_MS - 1000) / 1000
    utimesSync(note, before, before)
    expect(await left()).toBe(false)
    // A clock that was put back: the note of the future does not stop it for ever.
    age()
    utimesSync(note, before + 3 * CLEAR_MS / 1000, before + 3 * CLEAR_MS / 1000)
    expect(await left()).toBe(false)
  })

  it("a file OFF that nobody can read is off too", () => {
    mkdirSync(store, { recursive: true })
    expect(offReason(store)).toBeNull()
    writeFileSync(path.join(store, "OFF"), "")
    expect(offReason(store)).toContain("OFF is there")
  })
})

describe.runIf(linux)("a test file that was live when the kernel ended a process for its memory (T-P6-444)", () => {
  it.skipIf(!HAS_SYSTEMD)("is green and has no record, so the next check runs it again: the kernel really ends the child", () => {
    const eats = "const all = []; const more = () => { all.push(Buffer.alloc(5e7, 1)); if (all.length < 100) setTimeout(more, 5) }; more()"
    test(LEAF, `  spawnSync(process.execPath, ["-e", ${JSON.stringify(eats)}])\n  expect(leaf).toBe(7)`, 'import { spawnSync } from "node:child_process"\nimport { leaf } from "../src/leaf.ts"')
    // A process of its own, as a check is one: this one here must not move into a scope.
    const script = `
      import { enterScope } from ${JSON.stringify(path.resolve("scripts/lib/memory-scope.mjs"))}
      import { startReuse } from ${JSON.stringify(path.resolve("scripts/lib/test-reuse.mjs"))}
      const scope = enterScope(Number(process.argv[1]))
      if (scope?.inside !== true) throw new Error("no scope")
      const { reused, alone } = await startReuse({ root: process.cwd(), directory: ${JSON.stringify(store)}, jobs: 1, select: (file) => file === ${JSON.stringify(LEAF)}, log: () => {} })
      console.log(JSON.stringify({ reused: [...reused.keys()], alone: [...alone.keys()], ended: scope.kills() }))`
    const check = (limit: string) => {
      const { stdout, stderr } = spawnSync(process.execPath, ["--input-type=module", "-e", script, limit], { cwd: root, encoding: "utf8", env: environment() as NodeJS.ProcessEnv, timeout: 120_000, killSignal: "SIGKILL" })
      expect(stdout, stderr).not.toBe("")
      return JSON.parse(stdout) as { readonly ended: number }
    }
    // The kernel ends the child first. Until the memory of the child is free again, the next process that asks for some can be ended too: once it was vitest, in the same
    // second (2026-12-30). Then the file is red, and nothing is said about a green one, so it is tried again. With one process ended it has to be green at once.
    let first = check("1.5")
    for (let more = 0; more < 4 && first.ended > 1; more++) {
      expect(readRecord(store, LEAF), "no record, whoever was ended").toBeNull()
      first = check("1.5")
    }
    expect(first).toEqual({ reused: [], alone: [LEAF], ended: 1 })
    expect(check("8"), "the second check runs it again").toEqual({ reused: [], alone: [LEAF], ended: 0 })
    expect(check("8"), "and keeps that one").toEqual({ reused: [LEAF], alone: [], ended: 0 })
  })

  it("the others keep theirs, those that ended before and those that began after; the output says who has none and why", async () => {
    // It is asked once for the whole run, then at the start and at the end of each file: the fifth time at the end of the second one.
    let asked = 0
    const kills = () => ({ group: "here", count: ++asked >= 5 ? 1 : 0 })
    expect(names((await start({ jobs: 1, kills })).alone)).toEqual(ALL)
    expect(out).toContainEqual(expect.stringMatching(new RegExp(`${LEAF} .*no record: the kernel ended a process for its memory while it ran`)))
    expect(out.filter((line) => line.includes("no record: "))).toHaveLength(1)
    expect(shape(await start({ jobs: 1 }))).toEqual({ vitest: [], reused: ALL.filter((file) => file !== GIT && file !== LEAF), alone: [LEAF, GIT] })
  })

  it("nobody can count the deaths, or the group is another one at the end: no file has a record", async () => {
    let asked = 0
    for (const unknown of [() => null, () => ({ group: `${asked++}`, count: 0 })]) {
      expect(names((await start({ kills: unknown })).alone)).toEqual(ALL)
      expect(out.filter((line) => line.includes("no record: nobody can tell here whether"))).toHaveLength(ALL.length)
      expect(names((await start({ kills: unknown })).alone)).toEqual(ALL)
    }
  })

  it("a daily run with such a death is not the one of the day: the next check compares again", async () => {
    await recorded()
    let died = false
    const kills = () => ({ group: "here", count: died ? 1 : 0 })
    const run = await start({ ofMain: true, kills })
    died = true
    expect(await run.settle(green())).toEqual([])
    run.endsGreen!()
    expect(readNet(store)).toEqual({ files: {} })
    const next = await start({ ofMain: true, kills })
    expect(next.vitest).toBeNull()
    await next.settle(green())
    next.endsGreen!()
    expect(readNet(store).full).toBeGreaterThan(0)
  })
})

it("the daily run is for a commit of main, on a machine with records whose reuse is on", () => {
  mkdirSync(store, { recursive: true })
  const now = Date.now()
  const reason = (directory: string | null = store) => dailyReason({ root, directory, now })
  expect(reason()).toBe("the daily net has not been full for 36 hours, so this check of main reuses nothing")
  expect(reason(null)).toBeNull()
  writeFileSync(path.join(store, "net.json"), JSON.stringify({ files: {}, full: now - LATE_MS + 1 }))
  expect(reason()).toBeNull()
  writeFileSync(path.join(store, "net.json"), JSON.stringify({ files: {}, full: now - LATE_MS }))
  expect(reason()).not.toBeNull()
  writeFileSync(path.join(store, "OFF"), "")
  expect(reason()).toBeNull()
  rmSync(path.join(store, "OFF"))
  put("x", "")
  git("checkout", "-q", "--detach")
  commit("side")
  expect(reason()).toBeNull()
})

it("a commit of main is one that main has", () => {
  expect(isOfMain(root)).toBe(true)
  git("checkout", "-q", "--detach")
  expect(isOfMain(root)).toBe(true)
  put("x", "")
  commit("2")
  expect(isOfMain(root)).toBe(false)
})

it("a folder inside a worktree of main is no commit of main", () => {
  // The full check keeps the scratch projects of the tests inside its own worktree: git finds the repository above them.
  const inside = path.join(root, "scratch")
  mkdirSync(inside)
  expect(isOfMain(inside)).toBe(false)
  expect(dailyReason({ root: inside, directory: store, now: Date.now() })).toBeNull()
  expect(dailyReason({ root, directory: store, now: Date.now() })).not.toBeNull()
})

it("the results of a report: a file with a failed test or a failed hook is red; what did not run is skipped", () => {
  const file = (name: string, status: string, ...states: string[]) => ({ name: `/r/${name}`, status, assertionResults: states.map((state) => ({ status: state })) })
  expect([...resultsOf({ testResults: [file("a", "passed", "passed", "skipped", "todo", "pending"), file("b", "failed", "passed", "failed"), file("c", "failed", "passed")] }, "/r")]).toEqual([
    ["a", { green: true, counts: { passed: 1, failed: 0, skipped: 3 } }],
    ["b", { green: false, counts: { passed: 1, failed: 1, skipped: 0 } }],
    ["c", { green: false, counts: { passed: 1, failed: 0, skipped: 0 } }],
  ])
})

type Planted = { readonly name: string; readonly gib: number; readonly ms: number }

/** Runs planted files through `eachOf` on a clock of its own: which start in which order, and what ran together. */
async function played(files: readonly Planted[], jobs: number, limit: number | null) {
  const running = new Map<Planted, () => void>()
  const ends = new Map<Planted, number>()
  const started: string[] = []
  const together: string[][] = []
  let now = 0
  const all = eachOf(files, jobs, (file: Planted) => {
    ends.set(file, now + file.ms)
    started.push(file.name)
    return new Promise<void>((resolve) => running.set(file, resolve))
  }, (file: Planted, beside: Planted[]) => fitsBeside(beside.map(({ gib }) => gib), file.gib, roomOf(limit)))
  for (;;) {
    await new Promise(setImmediate) // all that can start has started
    if (running.size === 0) break
    together.push([...running.keys()].map(({ name }) => name))
    const [first] = [...running.keys()].sort((a, b) => ends.get(a)! - ends.get(b)!)
    now = ends.get(first!)!
    running.get(first!)!()
    running.delete(first!)
  }
  await all
  const gib = new Map(files.map((file) => [file.name, file.gib]))
  return { started, together, ms: now, most: Math.max(...together.map((names) => names.reduce((sum, name) => sum + gib.get(name)!, 0))) }
}

describe("a file starts only when its known memory fits beside those that run (T-P6-587)", () => {
  /** The four largest files of the cli suite on 2026-12-29, and small ones. */
  const LARGE = [["wall", 4.7, 400], ["library", 4.5, 390], ["verdict", 4.5, 380], ["axioms", 4.2, 370]].map(([name, gib, ms]) => ({ name, gib, ms }) as Planted)
  const small = (count: number, ms = 100) => Array.from({ length: count }, (_, at) => ({ name: `small ${at}`, gib: 0.5, ms }))

  it("of four large files never three run together, small ones pass them, and the run is no longer than without the rule", async () => {
    const files = [...LARGE, ...small(20)]
    const free = await played(files, 4, null)
    expect(free.together[0]).toEqual(LARGE.map(({ name }) => name))
    const kept = await played(files, 4, 16)
    expect(kept.started.toSorted()).toEqual(files.map(({ name }) => name).toSorted())
    for (const names of kept.together) expect(names.filter((name) => !name.startsWith("small")).length).toBeLessThan(3)
    expect(kept.most).toBeLessThanOrEqual(12)
    expect(kept.started.slice(0, 4)).toEqual(["wall", "library", "small 0", "small 1"])
    expect(kept.ms).toBeLessThanOrEqual(free.ms * 1.05)
  })

  it("a file larger than the limit runs, by itself, and what waits for it runs too", async () => {
    const { started, together } = await played([{ name: "huge", gib: 20, ms: 50 }, ...small(3), { name: "huge too", gib: 13, ms: 10 }], 4, 16)
    expect(together[0]).toEqual(["huge"])
    expect(together).toContainEqual(["huge too"])
    expect(started).toHaveLength(5)
  })

  it("a file that was passed often enough goes next: the small ones no longer keep its room taken", async () => {
    // Two at a time, and one always runs on: without an end the large file would never find the room.
    const steady = Array.from({ length: 3 * MOST_PASSED }, (_, at) => ({ name: `small ${at}`, gib: 5, ms: at === 0 ? 50 : 100 }))
    const { started } = await played([{ name: "first", gib: 5, ms: 100 }, { name: "large", gib: 11, ms: 10 }, ...steady], 2, 16)
    expect(started.indexOf("large")).toBe(MOST_PASSED + 1)
  })

  it("the first error ends it at once, and nothing starts after it", async () => {
    const started: number[] = []
    const run = eachOf([1, 2, 3, 4], 2, async (item: number) => {
      started.push(item)
      if (item === 1) throw new Error("red")
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    await expect(run).rejects.toThrow("red")
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(started).toEqual([1, 2])
    await eachOf([], 2, () => expect.unreachable())
  })

  it("a file without a known peak counts as the largest known one; nothing known takes no room", () => {
    const size = sizes()
    expect(size.of("new")).toBe(0)
    size.learn("a", 2048)
    size.learn("b", 512)
    size.learn("new", undefined)
    expect(["a", "b", "new"].map(size.of)).toEqual([2, 0.5, 2])
  })

  it.each<readonly [string, number[], number, number | null, number]>([
    ["the eight largest do not fit", [2, 2, 2, 2, 2, 2, 2, 2, 1], 8, 16, 6],
    ["never fewer than vitest.config.ts takes", [9, 9, 9, 9, 9, 9, 9, 9], 8, 16, LEAST_WORKERS],
    ["a smaller number of the caller stays", [9, 9, 9, 9], 2, 16, 2],
    ["they fit", [2, 2, 2, 2, 2], 4, 16, 4],
    ["there is no limit", [9, 9, 9, 9], 4, null, 4],
    ["the eight largest of a full check", [4.8, 4.5, 4.4, 4.4, 4.2, 2.9, 2.7, 2.6], 8, 40, 8],
    ["in a full check only as many fewer as it takes", [6, 6, 6, 6, 6, 6, 6, 6], 8, 40, 5],
  ])("the workers of a vitest, which nobody can steer: %s", (_, all, given, limit, workers) => {
    expect(workersFor(all, given, limit)).toBe(workers)
  })

  it("the limit is that of the group this process is in; none, or one that nobody can read, is null", () => {
    const membership = path.join(dir, "cgroup")
    writeFileSync(membership, "0::/a/run.scope\n")
    mkdirSync(path.join(dir, "groups/a/run.scope"), { recursive: true })
    const says = (max: string) => (writeFileSync(path.join(dir, "groups/a/run.scope/memory.max"), max), limitHere(membership, path.join(dir, "groups")))
    expect(says(`${16 * 2 ** 30}\n`)).toBe(16)
    expect(says("max\n")).toBeNull()
    expect(limitHere(membership, path.join(dir, "nowhere"))).toBeNull()
    expect(limitHere(path.join(dir, "nothing"))).toBeNull()
  })

  /** Gives the newest records of these files a peak, and makes the files run again. */
  const plant = async (mib: Record<string, number | undefined>) => {
    await recorded()
    for (const [file, memory] of Object.entries(mib)) {
      const { memory: _, ...record } = readRecord(store, file) as Record<string, unknown>
      writeRecord(store, { ...record, ...(memory === undefined ? {} : { memory }) } as never)
      test(file, "  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500)")
    }
  }
  const meet = (a: string, b: string) => {
    const [one, two] = [a, b].map((file) => readRecord(store, file) as unknown as { startedAt: number; endedAt: number })
    return one!.startedAt < two!.endedAt && two!.startedAt < one!.endedAt
  }
  const only = { select: (file: string) => file === LEAF || file === DATA, jobs: 2 }

  it.runIf(linux).each<readonly [string, number | undefined, number | null, boolean]>([
    ["both fit", 1024, 16, true],
    ["they do not fit", 3072, 6, false],
    ["the other one is not known", undefined, 6, false],
    ["the run has no limit", 3072, null, true],
  ])("the runner takes the peaks from the records: %s", async (_, other, memoryLimit, together) => {
    await plant({ [LEAF]: 3072, [DATA]: other })
    expect(shape(await start({ ...only, memoryLimit })).alone).toEqual([DATA, LEAF])
    expect(meet(LEAF, DATA)).toBe(together)
  })

  it.runIf(linux)("a vitest whose largest files do not fit together is told a smaller number, also the one of the day", async () => {
    await plant(Object.fromEntries(ALL.map((file) => [file, 3072])))
    const said = { TSL_VITEST_WORKERS: "4", TSL_VITEST_SPAWN_WORKERS: "4" }
    const fresh = { ...FRESH_TESTS, TSL_TEST_MARKS: expect.any(String) }
    expect((await start({ fresh: "--fresh", jobs: 8, memoryLimit: 12 })).env).toEqual({ ...fresh, ...said })
    expect((await start({ fresh: "--fresh", jobs: 8, memoryLimit: 100 })).env, "room for all eight").toEqual({ ...fresh, TSL_VITEST_WORKERS: "8", TSL_VITEST_SPAWN_WORKERS: "8" })
    expect((await start({ fresh: "--fresh", jobs: 4, memoryLimit: 100 })).env, "four is what vitest takes by itself").toEqual(fresh)
    expect((await start({ always: new Set(ALL), jobs: 8, memoryLimit: 12 })).env).toEqual(said)
  })
})
