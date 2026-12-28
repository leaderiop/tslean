/**
 * T-P6-124: a full check re-runs alone the test files that failed under load, and excuses only those. The rules run on
 * plain values; "the real entry" drives scripts/run-check.mjs and the real vitest on scratch files.
 */
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import { MAX_START_LOAD } from "../scripts/lib/check-slots.mjs"
import { evaluateRatchet } from "../scripts/lib/known-failures.mjs"
import { MAX_RERUN_FILES, editedSince, loadsDuring, readTimes, recordLoadFlakes, rerunLoadFlakes, sampleLoad } from "../scripts/lib/load-flakes.mjs"
import { useCompileCache } from "./support/compile-cache.ts"
import { outputOf, runCommand } from "./support/run-command.mjs"

useCompileCache()

const ROOT = process.cwd()
const scratch = mkdtempSync(path.join(os.tmpdir(), "tsl-load-flakes-"))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

const A = "tests/a.test.ts"
const B = "tests/b.test.ts"
const HIGH = MAX_START_LOAD + 30
type Results = Record<string, Record<string, string>>
type Entry = { id: string; reason: string; owner: string; retiredBy: string }
type Overrides = { status?: number; sound?: boolean; hookErrors?: Array<{ where: string; message: string }>; times?: unknown; known?: Entry[] }

/** A judged vitest run in which each test of `results` ended as named. Every failure happened at time 100 to 200. */
function runOf(results: Results, { status, sound = true, hookErrors = [], times, known = [] }: Overrides = {}) {
  const testResults = Object.entries(results).map(([file, tests]) => ({
    name: path.join(ROOT, file),
    status: Object.values(tests).includes("failed") || hookErrors.some(({ where }) => where.startsWith(file)) ? "failed" : "passed",
    message: "",
    assertionResults: Object.entries(tests).map(([title, state]) => ({ ancestorTitles: ["suite"], title: title.replace(/#\d$/, ""), status: state, failureMessages: [] })),
  }))
  const report = { numTotalTests: testResults.flatMap((result) => result.assertionResults).length, testResults }
  const verdict = evaluateRatchet(report, known, ROOT, hookErrors)
  const windows = Object.fromEntries(verdict.unexpected.map(({ id }: { id: string }) => [id, [[100, 200]]]))
  const files = Object.fromEntries(Object.keys(results).map((file) => [file, [50, 300]]))
  return { root: ROOT, status: status ?? (verdict.ok ? 0 : 1), sound, report, verdict, times: times ?? { files, tests: windows } }
}
const crash = { root: ROOT, status: 1, sound: false, report: null, verdict: null, times: null }

const loads = (...values: Array<[number, number]>) => values.map(([at, load]) => ({ at, load }))
const HIGH_LOAD = loads([0, HIGH])

type Run = ReturnType<typeof runOf> | typeof crash
/** Judges `first`; `alone` gives the re-run of each file. */
async function judge(first: Run, alone: Record<string, Run>, options: Record<string, unknown> = {}) {
  const lines: string[] = []
  const rerun: string[] = []
  const flakes = await rerunLoadFlakes({
    first,
    samples: HIGH_LOAD,
    runAlone: async (file: string) => {
      rerun.push(file)
      return alone[file]
    },
    edited: () => null,
    log: (line: string) => lines.push(line),
    ...options,
  })
  return { flakes, rerun, out: lines.join("\n") }
}

const failed = runOf({ [A]: { one: "failed", two: "passed" } })
const passes = runOf({ [A]: { one: "passed", two: "passed" } })

describe("a load flake", () => {
  it("failed above the guard and passed alone: the block names file, test, both loads and both results", async () => {
    const { flakes, rerun, out } = await judge(failed, { [A]: passes }, { samples: [...HIGH_LOAD, { at: Date.now() + 3_600_000, load: 1 }] })
    expect(flakes).toBe(1)
    expect(rerun).toEqual([A])
    expect(out).toContain(`${A}: LOAD FLAKE`)
    expect(out).toContain(`failed at load ${HIGH}.0: ${A} > suite > one`)
    expect(out).toMatch(/alone at load unknown: passed, 2 test\(s\)/)
  })

  it("the load of the re-run is sampled too", async () => {
    const samples = [...HIGH_LOAD]
    const runAlone = async () => {
      samples.push({ at: Date.now() + 1, load: 7.5 })
      await new Promise((resolve) => setTimeout(resolve, 20))
      return passes
    }
    expect((await judge(failed, {}, { samples, runAlone })).out).toContain("alone at load 7.5: passed")
  })

  it("every failing file is re-run once, and one that is no flake keeps the check red", async () => {
    const first = runOf({ [A]: { one: "failed" }, [B]: { one: "failed" }, "tests/c.test.ts": { one: "passed" } })
    const good = { [A]: runOf({ [A]: { one: "passed" } }), [B]: runOf({ [B]: { one: "passed" } }) }
    expect(await judge(first, good)).toMatchObject({ flakes: 2, rerun: [A, B] })
    const mixed = await judge(first, { ...good, [B]: runOf({ [B]: { one: "failed" } }) })
    expect(mixed).toMatchObject({ flakes: 0, rerun: [A, B] })
    expect(mixed.out).toContain(`${A}: LOAD FLAKE`)
    expect(mixed.out).toContain(`${B}: STAYS RED: it fails alone too`)
  })

  it("a known failure of the same file may still fail alone", async () => {
    const known = [{ id: `${A} > suite > old`, reason: "r", owner: "o", retiredBy: "t" }]
    const first = runOf({ [A]: { old: "failed", one: "failed" } }, { known })
    expect((await judge(first, { [A]: runOf({ [A]: { old: "failed", one: "passed" } }, { known, status: 1 }) })).flakes).toBe(1)
  })

  it("a failed hook counts with the lowest load of its file, because its time is not known", async () => {
    const first = runOf({ [A]: { one: "skipped" } }, { hookErrors: [{ where: `${A} > suite`, message: "Hook timed out" }] })
    const alone = { [A]: runOf({ [A]: { one: "passed" } }) }
    const high = await judge(first, alone)
    expect(high.flakes).toBe(1)
    expect(high.out).toContain(`failed at load ${HIGH}.0: hook or module error in ${A} > suite`)
    expect(high.out.match(/failed at load/g)).toHaveLength(1)
    expect((await judge(first, alone, { samples: loads([0, HIGH], [250, 3]) })).flakes).toBe(0)
  })

  it("a file that vitest calls failed without a failed test or hook is judged like a failed hook", async () => {
    const report = { ...passes.report, testResults: passes.report.testResults.map((result) => ({ ...result, status: "failed" })) }
    const first = { ...passes, status: 1, report, verdict: evaluateRatchet(report, [], ROOT, []) }
    const { flakes, out } = await judge(first, { [A]: passes })
    expect(flakes).toBe(1)
    expect(out).toContain(`failed at load ${HIGH}.0: file-level failure of ${A}`)
  })
})

describe("the check stays red", () => {
  const red = async (first: Run, alone: Run, reason: string, options: Record<string, unknown> = {}) => {
    const { flakes, out } = await judge(first, { [A]: alone }, options)
    expect(out).toContain(`STAYS RED: ${reason}`)
    expect(flakes).toBe(0)
  }

  it("a failure at a load at or below the guard, though the file passes alone", async () => {
    await red(failed, passes, `the load was not above ${MAX_START_LOAD} when it failed (24.0)`, { samples: loads([0, MAX_START_LOAD]) })
    await red(failed, passes, "the load was not above", { samples: loads([0, HIGH], [90, 5], [250, HIGH]) }) // high before and after, not during
  })

  it("the block gives the result of the re-run apart from the verdict", async () => {
    expect((await judge(failed, { [A]: passes }, { samples: loads([0, 3]) })).out).toMatch(/failed at load 3\.0: .*\n {4}alone at load unknown: passed, 2 test\(s\)/)
    expect((await judge(failed, { [A]: failed })).out).toMatch(/alone at load unknown: failed, 2 test\(s\)/)
    expect((await judge(failed, { [A]: crash })).out).toMatch(/alone at load unknown: failed, 0 test\(s\)/)
  })

  it("one failure at a low load beside one at a high load", async () => {
    const id = (name: string) => `${A} > suite > ${name}`
    const first = runOf({ [A]: { one: "failed", two: "failed" } }, { times: { files: {}, tests: { [id("one")]: [[100, 200]], [id("two")]: [[400, 500]] } } })
    await red(first, passes, "the load was not above", { samples: loads([0, HIGH], [350, 2]) })
    // two failures under one title: the one at the lowest load counts
    const same = runOf({ [A]: { "one#1": "failed", "one#2": "failed" } }, { times: { files: {}, tests: { [id("one")]: [[400, 500], [100, 200]] } } })
    await red(same, runOf({ [A]: { "one#1": "passed", "one#2": "passed" } }), "the load was not above", { samples: loads([0, HIGH], [350, 2]) })
  })

  it("a failure whose load is not known: no time, no sample, or only a stale one", async () => {
    await red(runOf({ [A]: { one: "failed", two: "passed" } }, { times: { files: {}, tests: {} } }), passes, "the load was not above 24 when it failed (unknown)")
    await red(failed, passes, "the load was not above 24 when it failed (unknown)", { samples: loads([5_000, HIGH]) })
    await red(failed, passes, "the load was not above 24 when it failed (unknown)", { samples: loads([-60_000, HIGH]) })
    const hook = runOf({ [A]: { one: "skipped" } }, { hookErrors: [{ where: A, message: "boom" }], times: { files: { [A]: [50, null] }, tests: {} } })
    await red(hook, runOf({ [A]: { one: "passed" } }), "the load was not above 24 when it failed (unknown)")
  })

  it("a file that fails again, by the same test, another test or a hook", async () => {
    await red(failed, failed, "it fails alone too")
    await red(failed, runOf({ [A]: { one: "passed", two: "failed" } }), "it fails alone too")
    await red(failed, runOf({ [A]: { one: "passed", two: "passed" } }, { hookErrors: [{ where: A, message: "boom" }] }), "it fails alone too")
  })

  it("a re-run that collected or ran fewer tests than the first run", async () => {
    await red(failed, runOf({ [A]: { one: "passed" } }), `the re-run ran fewer tests: ${A} > suite > two`)
    await red(failed, runOf({ [A]: { one: "skipped", two: "passed" } }), `the re-run ran fewer tests: ${A} > suite > one`)
    await red(failed, runOf({ [A]: { one: "passed", other: "passed" } }), "the re-run ran fewer tests")
    const twice = runOf({ [A]: { "one#1": "failed", "one#2": "skipped" } })
    await red(twice, runOf({ [A]: { "one#1": "passed" } }), "the re-run ran fewer tests")
  })

  it("a file that failed before a test was collected", async () => {
    await red(runOf({ [A]: {} }, { hookErrors: [{ where: A, message: "cannot import" }] }), passes, "no test was collected when it failed")
  })

  it("a re-run of another file, or of more than this file", async () => {
    await red(failed, runOf({ [B]: { one: "passed", two: "passed" } }), "the re-run did not run this file alone")
    await red(failed, runOf({ [A]: { one: "passed", two: "passed" }, [B]: { one: "passed" } }), "the re-run did not run this file alone")
  })

  it("a crash of vitest in the re-run", async () => {
    await red(failed, crash, "vitest itself failed in the re-run")
    await red(failed, { ...passes, sound: false }, "vitest itself failed in the re-run")
    await red(failed, { ...passes, status: 137 }, "vitest itself failed in the re-run")
  })

  it("a file of the worktree that changed meanwhile", async () => {
    await red(failed, passes, "src/x.ts changed during the check", { edited: () => "src/x.ts" })
    await red(failed, failed, "it fails alone too", { edited: () => "src/x.ts" })
  })
})

describe("nothing is re-run", () => {
  const refused = async (first: Run, reason: string, options: Record<string, unknown> = {}) => {
    const result = await judge(first, { [A]: passes }, options)
    expect(result).toMatchObject({ flakes: 0, rerun: [] })
    expect(result.out).toContain(`nothing was re-run: ${reason}`)
  }

  it("on GitHub CI", () => refused(failed, "never on GitHub CI", { github: true }))

  it("when vitest itself crashed", async () => {
    await refused(crash, "vitest itself failed")
    await refused({ ...failed, sound: false }, "vitest itself failed")
    await refused({ ...failed, status: 134 }, "vitest itself failed")
  })

  it("when an error belongs to no test file", () =>
    refused(runOf({ [A]: { one: "failed", two: "passed" } }, { hookErrors: [{ where: "unhandled", message: "boom" }] }), 'an error belongs to no test file of the run ("unhandled")'))

  it("when a listed known failure passes, is missing or is malformed", async () => {
    const entry = (title: string) => ({ id: `${A} > suite > ${title}`, reason: "r", owner: "o", retiredBy: "t" })
    const results = { [A]: { one: "failed", two: "passed" } }
    for (const known of [[entry("two")], [entry("gone")], [{ ...entry("one"), reason: "" }]]) await refused(runOf(results, { known }), "the known-failures list does not match")
  })

  it("above the bound, and not at it", async () => {
    const files = Array.from({ length: MAX_RERUN_FILES + 1 }, (_, index) => `tests/f${index}.test.ts`)
    const run = (names: string[], state: string) => runOf(Object.fromEntries(names.map((file) => [file, { one: state }])))
    await refused(run(files, "failed"), `${MAX_RERUN_FILES + 1} files failed, more than ${MAX_RERUN_FILES}`)
    const alone = Object.fromEntries(files.map((file) => [file, run([file], "passed")]))
    expect((await judge(run(files.slice(1), "failed"), alone)).flakes).toBe(MAX_RERUN_FILES)
  })
})

describe("loads and times", () => {
  it("the loads in force: the last sample before the start and those until the end", () => {
    const samples = loads([0, 1], [90, 2], [150, 3], [200, 4], [210, 5])
    expect(loadsDuring(samples, [100, 200])).toEqual([2, 3, 4])
    expect(loadsDuring(samples, [90, 95])).toEqual([2])
    expect(loadsDuring(samples, undefined)).toEqual([])
  })

  it("samples at once and at every interval, until stopped", () => {
    vi.useFakeTimers()
    try {
      let load = 0
      const sampler = sampleLoad(() => ++load, 5_000)
      vi.advanceTimersByTime(10_000)
      sampler.stop()
      vi.advanceTimersByTime(10_000)
      expect(sampler.samples.map((sample) => sample.load)).toEqual([1, 2, 3])
      expect(sampler.samples[1]!.at - sampler.samples[0]!.at).toBe(5_000)
    } finally {
      vi.useRealTimers()
    }
  })

  it("an absent record of the times is no time at all", () => {
    expect(readTimes(path.join(scratch, "absent.json"))).toEqual({ files: {}, tests: {} })
  })
})

describe("editedSince", () => {
  it("sees an edit, a new file and a deletion, not the documents of the plan nor what git ignores", () => {
    const root = mkdtempSync(path.join(scratch, "tree-"))
    const git = (...args: string[]) => outputOf("git", args, { cwd: root })
    mkdirSync(path.join(root, ".plan"))
    for (const [file, text] of [["a.ts", "a"], [".plan/task.md", "t"], [".gitignore", "ignored\n"]] as const) writeFileSync(path.join(root, file), text)
    git("init", "-q")
    git("add", ".")
    const later = Date.now() + 60_000
    expect(editedSince(later, root)).toBeNull()
    expect(editedSince(0, root)).toBe(".gitignore")
    rmSync(path.join(root, "a.ts"))
    expect(editedSince(later, root)).toBe("a.ts")
    git("rm", "-q", "--cached", "a.ts", ".gitignore")
    rmSync(path.join(root, ".gitignore"))
    expect(editedSince(0, root)).toBeNull()
    writeFileSync(path.join(root, "new.ts"), "n")
    expect(editedSince(0, root)).toBe("new.ts")
    expect(editedSince(0, path.join(scratch, "no-such-directory"))).toBe("a file git cannot name")
  })
})

describe("the history of load flakes", () => {
  const flake = (file: string) => ({ file, failures: [{ what: "x", load: HIGH }], load: 3 })
  const DAY = 86_400_000

  it("counts each file over 14 days, skips half a line, and the block asks for a task at the third flake", async () => {
    const dir = path.join(scratch, "history")
    const now = 100 * DAY
    recordLoadFlakes(dir, [flake(A)], now - 15 * DAY)
    recordLoadFlakes(dir, [flake(A), flake(B)], now - 2 * DAY)
    appendFileSync(path.join(dir, "load-flakes.jsonl"), '{"at":1,"fi\n')
    const counts = recordLoadFlakes(dir, [flake(A)], now)
    expect([...counts]).toEqual([[A, 2], [B, 1]])
    const out = async (times: number) => (await judge(failed, { [A]: passes }, { record: () => new Map([[A, times]]) })).out
    expect(await out(2)).not.toContain("file a task")
    expect(await out(3)).toContain("flaked 3 times in 14 days on this machine: file a task for it")
  })

  it("keeps load flakes only, and an unusable directory does not change the verdict", async () => {
    const record = vi.fn(() => new Map())
    await judge(failed, { [A]: failed }, { record })
    expect(record).not.toHaveBeenCalled()
    const file = path.join(scratch, "a-file")
    writeFileSync(file, "")
    const silent = vi.spyOn(console, "error").mockImplementation(() => {})
    expect(recordLoadFlakes(file, [flake(A)]).size).toBe(0)
    expect(silent).toHaveBeenCalledOnce()
    silent.mockRestore()
  })
})

describe("the real entry: run-check.mjs --vitest-only on scratch files", () => {
  mkdirSync(path.join(ROOT, ".reports", "tmp"), { recursive: true })
  const marker = (dir: string) => JSON.stringify(path.join(dir, "ran-before"))
  /** Fails on its first run only. */
  const flaky = (dir: string) => `
    import { existsSync, writeFileSync } from "node:fs"
    import { expect, it } from "vitest"
    it("flaky", () => { const before = existsSync(${marker(dir)}); writeFileSync(${marker(dir)}, ""); expect(before).toBe(true) })`
  const healthy = `import { it } from "vitest"\nit("healthy", () => {})`

  function check(source: (dir: string) => string, env: Record<string, string> = {}, { other = healthy, known = (_dir: string): Entry[] => [], filters = [] as string[] } = {}) {
    const dir = mkdtempSync(path.join(ROOT, ".reports", "tmp", "load-flakes-"))
    try {
      const slots = path.join(dir, "slots")
      writeFileSync(path.join(dir, "probe.test.ts"), source(dir))
      writeFileSync(path.join(dir, "other.test.ts"), other)
      writeFileSync(path.join(dir, "known.json"), JSON.stringify(known(dir)))
      const result = runCommand(process.execPath, ["scripts/run-check.mjs", "--vitest-only", `--root=${dir}`, ...filters], {
        cwd: ROOT,
        env: { ...process.env, TSL_SLOT_DIR: slots, TSL_CHECK_SLOT_HELD: "", TSL_HEAVY_TOKEN: "", TSL_PARTIAL_OK: "", GITHUB_ACTIONS: "", TSL_KNOWN_FAILURES_FILE: path.join(dir, "known.json"), TSL_LOAD_FOR_TESTS: String(HIGH), ...env },
      })
      let history = ""
      try {
        history = readFileSync(path.join(slots, "load-flakes.jsonl"), "utf8")
      } catch {
        // no load flake
      }
      return { status: result.code, out: result.stdout, history }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it("a load flake passes with its own last line, never the plain one, and is kept in the history", () => {
    const { status, out, history } = check(flaky, { TSL_PARTIAL_OK: "1" })
    expect(out).toContain("probe.test.ts: LOAD FLAKE")
    expect(out).toMatch(/probe\.test\.ts > flaky\n {4}alone at load 54\.0: passed, 1 test\(s\)/)
    expect(out.trimEnd().split("\n").at(-1)).toMatch(/^run-check: passed with load flakes: 1 test file\(s\)/)
    expect(out).not.toContain("all steps passed")
    expect(status).toBe(0)
    expect(JSON.parse(history)).toMatchObject({ failures: [{ load: HIGH }], aloneAtLoad: HIGH })
  }, 120_000)

  it("a run without failures re-runs nothing and keeps the plain last line", () => {
    const { status, out } = check(() => healthy, { TSL_PARTIAL_OK: "1" })
    expect(status).toBe(0)
    expect(out).toContain("run-check: all steps passed")
    expect(out).not.toContain("LOAD-FLAKES")
  }, 120_000)

  it("the re-run takes the file alone: without the filters of the first run, and without the known failures of other files", () => {
    const { status, out } = check(flaky, { TSL_PARTIAL_OK: "1" }, {
      filters: ["other", "probe"],
      other: `import { expect, it } from "vitest"\nit("old", () => { expect(1).toBe(2) })`,
      known: (dir) => [{ id: `${path.relative(ROOT, dir)}/other.test.ts > old`, reason: "r", owner: "o", retiredBy: "t" }],
    })
    expect(out).toContain("KNOWN-FAILURE")
    expect(out).toContain("probe.test.ts: LOAD FLAKE")
    expect(status).toBe(0)
  }, 120_000)

  it("a vitest killed in the re-run leaves the check red", () => {
    const { status, out } = check((dir) => `${flaky(dir).replace("expect(before)", 'if (before) process.kill(process.pid, "SIGKILL"); expect(before)')}`)
    expect(out).toContain("STAYS RED: vitest itself failed in the re-run")
    expect(status).toBe(1)
  }, 120_000)

  it("a worktree that git cannot compare leaves the check red", () => {
    const { status, out } = check(flaky, { GIT_DIR: path.join(scratch, "no-repository") })
    expect(out).toContain("STAYS RED: a file git cannot name changed during the check")
    expect(status).toBe(1)
  }, 120_000)

  it("a partial run with a load flake still exits 3", () => {
    const { status, out } = check(flaky)
    expect(status).toBe(3)
    expect(out).toContain("PARTIAL RUN: passed with load flakes")
  }, 120_000)

  it("a file that fails again exits 1", () => {
    const { status, out, history } = check(() => `import { expect, it } from "vitest"\nit("broken", () => { expect(1).toBe(2) })`)
    expect(status).toBe(1)
    expect(out).toContain("STAYS RED: it fails alone too")
    expect(out).toContain("run-check: FAILED (exit 1)")
    expect(history).toBe("")
  }, 120_000)

  it("GitHub CI runs nothing again, whatever the profile", () => {
    for (const TSL_CHECK_PROFILE of ["ci", "local"]) {
      const { status, out } = check(flaky, { GITHUB_ACTIONS: "true", TSL_CHECK_PROFILE })
      expect(status).toBe(1)
      expect(out).toContain("nothing was re-run: never on GitHub CI")
    }
  }, 240_000)

  it("the local profile re-runs like the default", () => {
    expect(check(flaky, { TSL_CHECK_PROFILE: "local", TSL_PARTIAL_OK: "1" }).status).toBe(0)
  }, 120_000)

  it("the pretended load of these tests is read only with a private queue", () => {
    const state = mkdtempSync(path.join(scratch, "state-"))
    const { out } = check(flaky, { TSL_SLOT_DIR: "", XDG_STATE_HOME: state, TSL_LOAD_FOR_TESTS: "5432" })
    expect(out).toContain("1 file(s) failed and were re-run alone")
    expect(out).not.toContain("5432")
  }, 120_000)

  it("the reporter times each failed test and each file, also one whose hook failed", () => {
    const dir = mkdtempSync(path.join(scratch, "times-"))
    const target = path.join(dir, "times.json")
    writeFileSync(path.join(dir, "hook.test.ts"), `
      import { beforeAll, it } from "vitest"
      beforeAll(() => new Promise((_, reject) => setTimeout(() => reject(new Error("boom")), 300)))
      it("never runs", () => {})`)
    writeFileSync(path.join(dir, "each.test.ts"), `
      import { describe, expect, it } from "vitest"
      describe("outer", () => describe("inner", () => {
        it.each([1, 2])("same title", async () => { await new Promise((resolve) => setTimeout(resolve, 200)); expect(1).toBe(2) })
        it("healthy", () => {})
      }))`)
    const before = Date.now()
    const { code, stderr } = runCommand(path.join(ROOT, "node_modules/.bin/vitest"), ["run", "--reporter=default", `--reporter=${path.join(ROOT, "scripts/lib/load-flakes.mjs")}`], { cwd: dir, env: { ...process.env, TSL_VITEST_TIMES_FILE: target }, limitMs: 50_000 })
    expect(code, stderr).toBe(1)
    const { files, tests } = readTimes(target)
    const spans = (windows: Array<[number, number]>, least: number) => {
      for (const [start, end] of windows) {
        expect(start).toBeGreaterThanOrEqual(before)
        expect(end - start).toBeGreaterThanOrEqual(least)
        expect(end).toBeLessThanOrEqual(Date.now())
      }
    }
    expect(Object.keys(files).sort()).toEqual(["each.test.ts", "hook.test.ts"])
    spans(Object.values(files) as Array<[number, number]>, 250)
    expect(Object.keys(tests)).toEqual(["each.test.ts > outer > inner > same title"])
    expect(tests["each.test.ts > outer > inner > same title"]).toHaveLength(2)
    spans(tests["each.test.ts > outer > inner > same title"], 190)
  }, 60_000)
})
