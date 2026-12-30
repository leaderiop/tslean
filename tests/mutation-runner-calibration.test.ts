/**
 * T-P2-159 (D-20 decisions 1 and 2): the mutation runner's calibrated cost model, the observed-k floor, the measured
 * manifest fields, the hard in-run budget (`aborted-over-budget`), the load-tiered concurrency and the job's use of an
 * idle attestation slot.
 *
 * No Stryker run: every Stryker stage is a fake, the clock, the periodic timer, the load samples and the run counters
 * are the test's. The job runs use a throwaway git repository with a front source file, a test file and the spool
 * committed on main (as the T-P2-156 tests in tests/mutation-runner.test.ts). In SPAWNING_TESTS: it starts git.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import {
  BudgetExceeded,
  COST_MODEL,
  JOBS_FORMAT,
  JOBS_PATH,
  JOB_RECORD_FORMAT,
  MAX_CONCURRENCY,
  OBSERVED_K_MARGIN,
  STRYKER_CAP,
  admissionK,
  concurrencyFor,
  costProjection,
  jobDir,
  jobStatusLines,
  meteredStage,
  modelK,
  observedKs,
  p90,
  publishJob,
  runJobs,
  slotAdmits,
  slotCounts,
  takeLock,
  waitForSlot,
  workMeter,
} from "../scripts/mutation-runner.mjs"
import { LEDGER_REF, spawnWorker, stopWorker } from "../scripts/mutation-ledger.mjs"
import { mutantKey } from "../scripts/mutation-enumerate.mjs"
import { outputOf } from "./support/run-command.mjs"
import { present } from "./support/present.ts"

type Json = any

/** What a run that held its lock came to: one that found the lock taken, or no spool, fails the row. */
async function passOf(run: ReturnType<typeof runJobs>) {
  const pass = await run
  if (pass.busy) throw new Error("another run holds the lock")
  if (!("results" in pass)) throw new Error(pass.error)
  return pass
}
const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" }
const git = (root: string, ...args: string[]): string => outputOf("git", args, { cwd: root, env: GIT_ENV }).trim()
const commitAll = (root: string, message: string): string => {
  git(root, "add", "-A")
  git(root, "commit", "-q", "-m", message)
  return git(root, "rev-parse", "HEAD")
}
const H = 3_600_000
const MIN = 60_000

const A = "packages/front/src/a.ts"
const T = "packages/front/test/a.test.ts"
const SOURCES: Record<string, string> = { [A]: "export const a = (x: number) => x > 0\n", [T]: 'it("a", () => {})\n' }
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})
const mutant = (line: number, status: string) => ({ id: String(line), mutatorName: "BooleanLiteral", replacement: "false", location: { start: { line, column: 1 }, end: { line, column: 5 } }, status, ...(status === "Killed" ? { killedBy: ["t1"], coveredBy: ["t1"] } : {}) })
const REPORT = {
  schemaVersion: "1",
  thresholds: { high: 80, low: 60 },
  config: { incremental: false },
  files: { [A]: { language: "typescript", source: SOURCES[A], mutants: ["Killed", "Survived", "Killed", "Killed"].map((status, index) => mutant(index + 1, status)) } },
  testFiles: { [T]: { source: SOURCES[T], tests: [{ id: "t1", name: "a" }] } },
}
const KEYS = REPORT.files[A].mutants.map((m: Json) => mutantKey(A, m))
const planOf = (netTime: number) => ({ format: "tsl-mutation-plan/1", package: "front", files: { [A]: { mutants: KEYS.map((key: string) => ({ key })), netTime } } })

function spoolRepo(jobs: (commit: string) => Json[]): { repo: string; state: string; commit: string } {
  const repo = mkdtempSync(path.join(tmpdir(), "tsl-calib-jobs-"))
  const state = mkdtempSync(path.join(tmpdir(), "tsl-calib-state-"))
  dirs.push(repo, state)
  for (const [file, text] of Object.entries(SOURCES)) {
    mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
    writeFileSync(path.join(repo, file), text)
  }
  git(repo, "init", "-q", "-b", "main")
  git(repo, "config", "user.name", "t")
  git(repo, "config", "user.email", "t@t")
  const area = commitAll(repo, "area")
  mkdirSync(path.join(repo, ".plan"), { recursive: true })
  writeFileSync(path.join(repo, JOBS_PATH), JSON.stringify({ format: JOBS_FORMAT, jobs: jobs(area) }, null, 2))
  commitAll(repo, "plan: jobs")
  return { repo, state, commit: area }
}
const survey = (commit: string, extra: Json = {}) => ({ id: "S-1", kind: "survey", package: "front", scope: [A], commit, requester: "T-P2-124", stopLine: 10, ...extra })
const manifestOf = (repo: string, id: string) => JSON.parse(git(repo, "show", `${LEDGER_REF}:${jobDir(id)}/manifest.json`))
const ledgerFiles = (repo: string) => git(repo, "ls-tree", "-r", "--name-only", LEDGER_REF).split("\n")

/**
 * A fake clock and periodic timer: `advance(ms)` moves the clock by `step`s and fires every registered tick after each
 * step, as the runner's one-minute sampler would.
 */
function fakeTime(step = 10 * MIN) {
  let t = 0
  const ticks = new Set<() => void>()
  return {
    now: () => t,
    every: (_ms: number, tick: () => void) => {
      ticks.add(tick)
      return () => void ticks.delete(tick)
    },
    advance(ms: number, signal?: AbortSignal) {
      for (let left = ms; left > 0 && !signal?.aborted; left -= step) {
        t += Math.min(step, left)
        for (const tick of [...ticks]) tick()
      }
    },
    get ticking() {
      return ticks.size
    },
  }
}

/**
 * Fake stages: the enumeration takes `enumerateMs`, the cold run `runMs` on the fake clock (it stops early when its
 * signal aborts, and throws the signal's reason like the real worker unless `ignoreAbort`).
 */
function fakeStages(clock: ReturnType<typeof fakeTime>, { netTime = H, enumerateMs = 0, runMs = 30 * MIN, ignoreAbort = false, calls = [] as Json[] } = {}) {
  return {
    install: () => {},
    enumerate: (_pkg: string, options: Json) => {
      calls.push({ stage: "enumerate", options })
      clock.advance(enumerateMs, options.signal)
      return planOf(netTime)
    },
    cold: async (options: Json) => {
      calls.push({ stage: "cold", options })
      clock.advance(runMs, options.signal)
      if (options.signal?.aborted && !ignoreAbort) throw options.signal.reason
      return { id: options.id, kind: "cold", scope: "full", dryRun: "green", report: REPORT, sampledLoad: [1, 1] }
    },
    push: () => "up to date",
  }
}
const quietSlot = (clock: ReturnType<typeof fakeTime>, extra: Json = {}) => ({ sampleLoad: () => 0, countRunning: () => ({ attestation: 0, job: 0, other: 0 }), sleep: async () => {}, now: clock.now, every: clock.every, ...extra })
const jobsRun = (repo: string, state: string, stages: Json, slot: Json) => runJobs({ repo, stateDir: state, stages, slot, log: () => {}, now: () => new Date("2026-12-16T12:00:00Z"), env: { TSL_LEDGER_PUSH: "0" } })

describe("the calibrated cost model (D-20 decision 1)", () => {
  it("k = 0.155 + 0.665 σ; σ 0.3 admits T-P2-151's netTime at about 13.9 machine-h", () => {
    expect(COST_MODEL).toEqual({ base: 0.155, slope: 0.665, sigma: 0.3 })
    expect(modelK()).toBeCloseTo(0.3545, 10)
    expect(modelK(0.14)).toBeCloseTo(0.2481, 10)
    // T-P2-151-survey-1: netTimeMs 140,714,164 (39.1 h) over 610 mutants.
    const plan = { files: { "packages/front/src/trust.ts": { mutants: Array.from({ length: 610 }, (_, i) => ({ key: `m${i}` })), netTime: 140_714_164 } } }
    const projection = costProjection(plan)
    expect(projection.mutants).toBe(610)
    expect(projection.netTimeMs).toBe(140_714_164)
    expect(projection.machineH).toBeCloseTo(13.86, 2)
    expect(projection.machineH.toFixed(1)).toBe("13.9")
    // The record names the k and where it came from.
    expect(projection.k).toBeCloseTo(0.3545, 10)
    expect(projection.kSource).toEqual({ rule: "model", model: modelK(), sigma: 0.3, floor: null, observed: [] })
    // Under the old factor of 2 the same survey projected 78.17 machine-h.
    expect((140_714_164 * 2) / H).toBeCloseTo(78.17, 2)
  })

  it("the observed-k floor: one k of 0.5 admits at 0.625; three measured surveys admit at their p90; below 0.45 the model stands", () => {
    expect(admissionK([]).k).toBe(modelK())
    expect(admissionK([{ id: "a", k: 0.27 }])).toEqual({ k: modelK(), source: { rule: "model", model: modelK(), sigma: 0.3, floor: null, observed: [{ id: "a", k: 0.27 }] } })
    // 0.44 does not trigger the floor (0.44 × 1.25 = 0.55 would be above the model).
    expect(admissionK([{ id: "a", k: 0.44 }]).k).toBe(modelK())
    const one = admissionK([{ id: "a", k: 0.5 }])
    expect(one.k).toBeCloseTo(0.625, 10)
    expect(one.source).toMatchObject({ rule: "max-observed-x1.25", floor: 0.5 * OBSERVED_K_MARGIN })
    expect(admissionK([{ id: "a", k: 0.5 }, { id: "b", k: 0.27 }]).k).toBeCloseTo(0.625, 10)
    // The largest observed k sets the floor wherever it sorts (by id): [0.3, 0.5] admits at 0.5 x 1.25, not 0.3 x 1.25.
    const later = admissionK([{ id: "a", k: 0.3 }, { id: "b", k: 0.5 }])
    expect(later.k).toBeCloseTo(0.625, 12)
    expect(later.source).toMatchObject({ rule: "max-observed-x1.25" })
    expect(later.source.floor).toBeCloseTo(0.625, 12)
    // Three measured: their p90 (nearest rank), no margin.
    const three = admissionK([{ id: "a", k: 0.3 }, { id: "b", k: 0.5 }, { id: "c", k: 0.4 }])
    expect(three).toMatchObject({ k: 0.5, source: { rule: "p90-observed", floor: 0.5 } })
    const ten = admissionK([0.1, 0.2, 0.3, 0.46, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((k, i) => ({ id: `j${i}`, k })))
    expect(ten).toMatchObject({ k: 0.9, source: { rule: "p90-observed", floor: 0.9 } })
    // A floor below the model keeps the model: admission is max(model k, p90), never the lower floor.
    const below = admissionK([{ id: "a", k: 0.46 }, { id: "b", k: 0.1 }, { id: "c", k: 0.1 }, { id: "d", k: 0.1 }, { id: "e", k: 0.1 }, { id: "f", k: 0.1 }, { id: "g", k: 0.1 }, { id: "h", k: 0.1 }, { id: "i", k: 0.1 }, { id: "j", k: 0.1 }, { id: "k", k: 0.1 }])
    expect(below.source).toMatchObject({ rule: "model", floor: 0.1 })
    expect(below.k).toBe(modelK())
    // The trigger is inclusive (D-20: "k >= 0.45"): an observed k of exactly 0.45 sets the floor at 0.45 x 1.25.
    const boundary = admissionK([{ id: "b", k: 0.45 }])
    expect(boundary.source).toMatchObject({ rule: "max-observed-x1.25" })
    expect(boundary.k).toBeCloseTo(0.5625, 12)
    expect(boundary.source.floor).toBeCloseTo(0.5625, 12)
    expect([p90([]), p90([3, 1, 2]), p90([5])]).toEqual([null, 3, 5])
  })

  it("observedKs reads only the published surveys' measured k", () => {
    const records = new Map<string, Json>([
      ["S-2", { kind: "survey", outcome: "published", measured: { k: 0.5 } }],
      ["S-1", { kind: "survey", outcome: "published", measured: { k: 0.27 } }],
      ["S-3", { kind: "survey", outcome: "aborted-over-budget", measured: { k: 0.9 } }],
      ["S-4", { kind: "survey", outcome: "published" }],
      ["S-5", null],
      ["C-1", { kind: "guard-census", outcome: "published", measured: { k: 0.8 } }],
      ["S-6", { kind: "survey", outcome: "published", measured: { k: null } }],
    ])
    expect(observedKs(records)).toEqual([
      { id: "S-1", k: 0.27 },
      { id: "S-2", k: 0.5 },
    ])
    expect(observedKs(new Map())).toEqual([])
  })

  it("a job is admitted at the observed-k floor of the ledger's measured surveys, and its projection record names that k and its source", async () => {
    const clock = fakeTime()
    // 1 h of covering-test time: 0.3545 machine-h at the model, 0.625 at the floor; stop line 0.5 lies between them.
    const { repo, state, commit } = spoolRepo((at) => [survey(at, { id: "S-2", stopLine: 0.5 })])
    publishJob(repo, { format: JOB_RECORD_FORMAT, attestation: false, id: "S-1", kind: "survey", package: "front", commit, requester: "T-P2-151", stopLine: 100, outcome: "published", measured: { wallMs: 1, concurrencySamples: [], workerH: 0.5, k: 0.5 } })
    const calls: Json[] = []
    const outcome = await passOf(jobsRun(repo, state, fakeStages(clock, { calls }), quietSlot(clock)))
    expect(outcome.results).toMatchObject([{ id: "S-2", outcome: "projection-above-stop-line" }])
    const record = manifestOf(repo, "S-2")
    expect(record.projection.k).toBeCloseTo(0.625, 10)
    expect(record.projection.machineH).toBeCloseTo(0.625, 10)
    expect(record.projection.kSource).toMatchObject({ rule: "max-observed-x1.25", observed: [{ id: "S-1", k: 0.5 }] })
    expect(calls.map((call) => call.stage)).toEqual(["enumerate"])
    // With no measured survey on the ledger the model admits the same job.
    const fresh = spoolRepo((at) => [survey(at, { id: "S-2", stopLine: 0.5 })])
    expect((await passOf(jobsRun(fresh.repo, fresh.state, fakeStages(fakeTime()), quietSlot(fakeTime())))).results).toMatchObject([{ id: "S-2", outcome: "published" }])
    expect(manifestOf(fresh.repo, "S-2").projection).toMatchObject({ k: modelK(), kSource: { rule: "model" } })
  })
})

describe("measured fields and the hard in-run budget (D-20 decision 1)", () => {
  it("a published run's manifest carries measured { wallMs, concurrencySamples, workerH, k }", async () => {
    const clock = fakeTime()
    const { repo, state } = spoolRepo((at) => [survey(at)])
    // Enumeration 30 min at concurrency 1, then the run 30 min at concurrency 6 (load 0): 0.5 + 3 = 3.5 worker-h.
    const outcome = await passOf(jobsRun(repo, state, fakeStages(clock, { enumerateMs: 30 * MIN, runMs: 30 * MIN, netTime: 2 * H }), quietSlot(clock)))
    expect(outcome.results).toMatchObject([{ id: "S-1", outcome: "published" }])
    const record = manifestOf(repo, "S-1")
    expect(record.concurrency).toBe(MAX_CONCURRENCY)
    expect(Object.keys(record.measured).sort()).toEqual(["concurrencySamples", "k", "wallMs", "workerH"])
    expect(record.measured.wallMs).toBe(60 * MIN)
    expect(record.measured.workerH).toBeCloseTo(3.5, 10)
    expect(record.measured.k).toBeCloseTo(1.75, 10)
    expect(record.measured.concurrencySamples[0]).toEqual({ atMs: 0, stage: "enumeration", concurrency: 1 })
    expect(record.measured.concurrencySamples).toContainEqual({ atMs: 40 * MIN, stage: "survey run", concurrency: 6 })
    expect(record.measured.concurrencySamples.at(-1)).toEqual({ atMs: 60 * MIN, stage: "survey run", concurrency: 6 })
    // No sampler is left running after the job.
    expect(clock.ticking).toBe(0)
    // status shows each job's worker-h and k.
    expect(jobStatusLines({ repo, stateDir: state }).find((line) => line.startsWith("job S-1:"))).toMatch(/, 3\.50 worker-h, k 1\.750, report sha256 [0-9a-f]{64}$/)
  })

  it("a run whose measured worker-h reach its stop line is stopped and publishes aborted-over-budget with measured fields and no score", async () => {
    const clock = fakeTime()
    const { repo, state } = spoolRepo((at) => [survey(at, { stopLine: 2 })])
    // At concurrency 6 every 10-minute sample adds 1 worker-h: the second sample reaches 2 and stops the 10 h run.
    const calls: Json[] = []
    const outcome = await passOf(jobsRun(repo, state, fakeStages(clock, { runMs: 10 * H, netTime: 60_000, calls }), quietSlot(clock)))
    expect(outcome.results).toMatchObject([{ id: "S-1", outcome: "aborted-over-budget" }])
    const cold = calls.find((call) => call.stage === "cold")
    expect(cold.options.signal.aborted).toBe(true)
    expect(cold.options.signal.reason).toBeInstanceOf(BudgetExceeded)
    const record = manifestOf(repo, "S-1")
    expect(record).toMatchObject({ outcome: "aborted-over-budget", concurrency: 6, reportSha256: null, evidenceSha256: null })
    expect(record.score).toBeUndefined()
    expect(record.statusCounts).toBeUndefined()
    expect(record.reason).toBe("measured 2.00 worker-h reached the stop line of 2 machine-h during survey run: the run was stopped")
    expect(record.measured.workerH).toBeCloseTo(2, 10)
    expect(record.measured.wallMs).toBe(20 * MIN)
    expect(record.measured.k).toBeCloseTo(2 / (60_000 / H), 6)
    expect(record.projection.machineH).toBeLessThan(2)
    expect(ledgerFiles(repo)).toEqual([`${jobDir("S-1")}/manifest.json`])
    expect(jobStatusLines({ repo, stateDir: state }).find((line) => line.startsWith("job S-1:"))).toMatch(/aborted-over-budget .*, 2\.00 worker-h, k 120\.000: measured 2\.00 worker-h/)
  })

  it("a stage that ignores the stop still publishes no status, and a job whose budget the enumeration used up starts no run", async () => {
    const clock = fakeTime()
    const { repo, state } = spoolRepo((at) => [survey(at, { stopLine: 2 })])
    expect((await passOf(jobsRun(repo, state, fakeStages(clock, { runMs: 10 * H, netTime: 60_000, ignoreAbort: true }), quietSlot(clock)))).results).toMatchObject([{ id: "S-1", outcome: "aborted-over-budget" }])
    expect(manifestOf(repo, "S-1").score).toBeUndefined()
    const clock2 = fakeTime()
    const used = spoolRepo((at) => [survey(at, { stopLine: 0.5 })])
    const calls: Json[] = []
    // 40 min of enumeration at concurrency 1 reach 0.5 worker-h.
    expect((await passOf(jobsRun(used.repo, used.state, fakeStages(clock2, { enumerateMs: 40 * MIN, netTime: 60_000, calls }), quietSlot(clock2)))).results).toMatchObject([{ id: "S-1", outcome: "aborted-over-budget" }])
    expect(calls.map((call) => call.stage)).toEqual(["enumerate"])
    expect(manifestOf(used.repo, "S-1").reason).toMatch(/during enumeration/)
  })

  it("meteredStage: no stage starts once the budget is reached; a stage that ends before the stop line stands", async () => {
    const clock = fakeTime()
    const meter = workMeter({ now: clock.now })
    expect(await meteredStage(meter, { concurrency: 2, stage: "a", budgetH: 1, every: clock.every, start: async () => (clock.advance(20 * MIN), "done") })).toBe("done")
    expect(meter.workerH()).toBeCloseTo(40 / 60, 10)
    await expect(meteredStage(meter, { concurrency: 2, stage: "b", budgetH: 1, every: clock.every, start: async () => (clock.advance(60 * MIN), "late") })).rejects.toBeInstanceOf(BudgetExceeded)
    let started = false
    await expect(meteredStage(meter, { concurrency: 2, stage: "c", budgetH: 1, every: clock.every, start: async () => void (started = true) })).rejects.toThrow(/before c/)
    expect(started).toBe(false)
    // An error that is not the budget's passes through.
    await expect(meteredStage(workMeter({ now: clock.now }), { concurrency: 1, stage: "d", budgetH: 1, every: clock.every, start: async () => Promise.reject(new Error("stryker failed")) })).rejects.toThrow("stryker failed")
    expect(workMeter().measured(undefined)).toEqual({ wallMs: 0, concurrencySamples: [], workerH: 0, k: null })
  })

  it("meteredStage: a stage that ends between two sample ticks counts its tail, and the next stage starts from the full total", async () => {
    // A clock whose periodic tick fires only on whole 60 s samples, so the stage's last 30 s are measured by end() alone.
    let t = 0
    const ticks = new Set<() => void>()
    const every = (_ms: number, tick: () => void) => (ticks.add(tick), () => void ticks.delete(tick))
    const run = (ms: number) => {
      for (let left = ms; left > 0; left -= 60_000) {
        t += Math.min(60_000, left)
        if (left >= 60_000) for (const tick of [...ticks]) tick()
      }
    }
    const meter = workMeter({ now: () => t })
    // 90 s at concurrency 6 with 60 s samples: 90 × 6 = 540 worker-s = 0.15 worker-h (0.10 if the 30 s tail were lost).
    expect(await meteredStage(meter, { concurrency: 6, stage: "a", budgetH: 1, every, sampleEvery: 60_000, start: async () => (run(90_000), "done") })).toBe("done")
    expect(ticks.size).toBe(0)
    expect(meter.workerH()).toBeCloseTo(0.15, 12)
    expect(meter.measured(undefined)).toMatchObject({ wallMs: 90_000, workerH: expect.closeTo(0.15, 12) })
    // The next stage starts from 0.15: at a stop line of 0.15 it is not started (from 0.10 it would be).
    let started = false
    await expect(meteredStage(meter, { concurrency: 6, stage: "b", budgetH: 0.15, every, sampleEvery: 60_000, start: async () => void (started = true) })).rejects.toThrow(/before b/)
    expect(started).toBe(false)
    // Under a higher stop line it runs on from the full total: 0.15 + 30 s × 2 = 0.15 + 1/60 worker-h, wall 120 s.
    expect(await meteredStage(meter, { concurrency: 2, stage: "c", budgetH: 1, every, sampleEvery: 60_000, start: async () => (run(30_000), "ok") })).toBe("ok")
    expect(meter.workerH()).toBeCloseTo(0.15 + 1 / 60, 12)
    expect(meter.measured(undefined).wallMs).toBe(120_000)
  })

  it("stopWorker signals the worker's whole process group, then kills it unless it exited", () => {
    const sent: Json[] = []
    let later: (() => void) | undefined
    stopWorker(4242, { kill: (pid: number, signal: string) => void sent.push([pid, signal]), exited: () => false, later: (fn: () => void) => void (later = fn) })
    expect(sent).toEqual([[-4242, "SIGTERM"]])
    later?.()
    expect(sent).toEqual([
      [-4242, "SIGTERM"],
      [-4242, "SIGKILL"],
    ])
    const quiet: Json[] = []
    stopWorker(7, { kill: (pid: number, signal: string) => void quiet.push([pid, signal]), exited: () => true, later: (fn: () => void) => fn() })
    expect(quiet).toEqual([[-7, "SIGTERM"]])
    // A group that is already gone is not an error.
    expect(() => stopWorker(8, { kill: () => { throw new Error("ESRCH") }, later: (fn: () => void) => fn() })).not.toThrow()
  })
})

describe("the stop of a worker's process group (D-20 decision 1)", () => {
  // A plain node child stands for the Stryker worker (no Stryker run): it starts a grandchild (a test runner), writes the
  // grandchild's pid to the file argv[1], and waits for ever.
  const LINGER = 'const g = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" }); require("node:fs").writeFileSync(process.argv[1], g.pid + "\\n"); setInterval(() => {}, 1000)'
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  it("an aborted signal stops the worker's whole group, its grandchild included, and resolves aborted; without one the exit status stands", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-calib-worker-"))
    dirs.push(dir)
    const pidFile = path.join(dir, "grandchild")
    const controller = new AbortController()
    const stops: number[] = []
    const running = spawnWorker(process.execPath, ["-e", LINGER, pidFile], { signal: controller.signal, stop: (pid: number, options: Json) => (stops.push(pid), stopWorker(pid, { ...options, grace: 2000 })) })
    const pids: number[] = []
    // Whatever fails from here on, the worker does not go on: it has a group of its own, and one that was left ran for 26 hours (T-P6-723).
    try {
      const written = () => existsSync(pidFile) && readFileSync(pidFile, "utf8").endsWith("\n") // The file is there before its text (T-P6-641).
      for (let i = 0; i < 400 && !written(); i++) await pause(50) // Shorter than the limit of the row, which would leave no time for what follows.
      const grandchild = Number(readFileSync(pidFile, "utf8"))
      pids.push(grandchild)
      expect(alive(grandchild)).toBe(true)
      // The worker is the grandchild's parent.
      const stat = readFileSync(`/proc/${grandchild}/stat`, "utf8")
      const worker = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1])
      pids.push(worker)
      controller.abort(new Error("over budget"))
      // Bounded: a stop that missed the worker would leave it running for ever.
      const status = await Promise.race([running, pause(5000).then(() => "still running")])
      expect(status).toBe("aborted")
      expect(stops).toEqual([worker])
      for (let i = 0; i < 40 && alive(grandchild); i++) await pause(50)
      expect(alive(grandchild)).toBe(false)
    } finally {
      controller.abort(new Error("the row has ended"))
      await Promise.race([running, pause(3000)])
      for (const pid of pids) {
        try {
          process.kill(pid, "SIGKILL")
        } catch {
          // gone
        }
      }
    }
    // An already aborted signal spawns nothing (a command that does not exist would fail to spawn).
    expect(await spawnWorker("/nonexistent/tsl-worker", [], { signal: controller.signal })).toBe("aborted")
    expect(await spawnWorker(process.execPath, ["-e", "process.exit(3)"])).toBe(3)
    expect(await spawnWorker(process.execPath, ["-e", "process.exit(0)"], { signal: new AbortController().signal })).toBe(0)
  }, 30_000)
})

describe("throughput (D-20 decision 2)", () => {
  it("concurrencyFor: 6 up to load 6, 4 up to load 12, then the back-off", () => {
    expect([0, 6, 6.5, 12, 15, 24].map((load) => concurrencyFor(load))).toEqual([6, 6, 4, 4, 3, 1])
  })

  it("a job takes the idle attestation slot while no attestation is queued or running, never a third run", () => {
    // An agent's run holds one slot: with no attestation queued the job borrows the attestation slot ...
    expect(slotAdmits("job", { attestation: 0, job: 0, other: 1, attestationIdle: true })).toBe(true)
    // ... but not while an attestation run holds the runner lock (queued, waiting or running).
    expect(slotAdmits("job", { attestation: 0, job: 0, other: 1, attestationIdle: false })).toBe(false)
    expect(slotAdmits("job", { attestation: 0, job: 0, other: 1 })).toBe(false)
    expect(slotAdmits("job", { attestation: 0, job: 0, other: 2, attestationIdle: true })).toBe(false)
    expect(slotAdmits("job", { attestation: 0, job: 1, other: 0, attestationIdle: true })).toBe(false)
    // Exhaustively: whatever is live, an admitted stage keeps the sum at most 2 (the combined pgrep count) and one run
    // per slot; a job leaves the attestation slot free unless the attestation slot is idle.
    for (let a = 0; a <= 2; a++) {
      for (let j = 0; j <= 2; j++) {
        for (let o = 0; o <= 3; o++) {
          for (const attestationIdle of [true, false, undefined]) {
            const running = { attestation: a, job: j, other: o, attestationIdle }
            if (slotAdmits("attestation", running)) expect([a + j + o + 1 <= STRYKER_CAP, a]).toEqual([true, 0])
            if (slotAdmits("job", running)) {
              expect([a + j + o + 1 <= STRYKER_CAP, j]).toEqual([true, 0])
              if (attestationIdle !== true) expect(o).toBe(0)
            }
          }
        }
      }
    }
  })

  it("slotCounts: the attestation slot is idle only while no live process holds the runner lock", () => {
    const state = mkdtempSync(path.join(tmpdir(), "tsl-calib-slots-"))
    dirs.push(state)
    const table = [{ pid: 300, ppid: 1, argv: ["exec stryker run T-1 x"] }]
    expect(slotCounts(state, table)).toEqual({ attestation: 0, job: 0, other: 1, attestationIdle: true })
    const release = takeLock(state) as () => void
    try {
      expect(slotCounts(state, table)).toEqual({ attestation: 0, job: 0, other: 1, attestationIdle: false })
    } finally {
      release()
    }
  })

  it("a job stage borrows the idle slot, waits once an attestation is queued, and never starts at load above 24", async () => {
    const loads = [30, 24.5, 10, 25, 10, 10]
    const running = [
      { attestation: 0, job: 0, other: 1, attestationIdle: false },
      { attestation: 0, job: 0, other: 1, attestationIdle: true },
    ]
    let counted = 0
    const samples = await waitForSlot({
      kind: "job",
      sampleLoad: () => loads.shift() as number,
      countRunning: () => (counted++, present(running.shift())),
      sleep: async () => {},
    })
    expect(samples.map((sample: Json) => [sample.load, sample.running === null])).toEqual([
      [30, true],
      [24.5, true],
      [10, false],
      [25, true],
      [10, false],
    ])
    // The run counter is never read at a load above 24; the job is admitted only on the idle sample.
    expect(counted).toBe(2)
    expect(present(samples.at(-1)).running).toEqual({ attestation: 0, job: 0, other: 1, attestationIdle: true })
  })

  it("runJobs runs a survey in the borrowed slot at the load's concurrency", async () => {
    const clock = fakeTime()
    const { repo, state } = spoolRepo((at) => [survey(at)])
    const calls: Json[] = []
    const outcome = await passOf(jobsRun(repo, state, fakeStages(clock, { calls }), quietSlot(clock, { sampleLoad: () => 6, countRunning: () => ({ attestation: 0, job: 0, other: 1, attestationIdle: true }) })))
    expect(outcome.results).toMatchObject([{ id: "S-1", outcome: "published" }])
    expect(calls.find((call) => call.stage === "cold").options.env.TSL_STRYKER_CONCURRENCY).toBe("6")
  })
})
