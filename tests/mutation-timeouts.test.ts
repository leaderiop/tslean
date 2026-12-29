/**
 * T-P2-98 (D-15 decision 9): the timeout re-confirmation inside the attestation, scripts/mutation-ledger.mjs
 * reconfirmTimeouts and verify's `timeouts` clause. Before an attestation is published, every time-based Timeout and
 * every mutant killed only by a known-flaky test is re-run through the seeded primitive, at full scope, with
 * timeoutFactor x2, once the 1-minute load is at most 24; a repeat timeout or a kill by a non-flaky test is detected,
 * anything else undetected, and the manifest records each re-run and why.
 *
 * The evidence is real: beforeAll copies tests/fixtures/mutation-timeouts/repo (one package, `demo`, of one file whose
 * `settle` mutants never settle a promise, and whose `double` is tested only by a file this test lists as flaky) into a
 * throwaway git repository and runs Stryker on it (a cold run and the re-confirmation run). Load-induced timeouts are
 * not reproducible on demand, so the cold report is doctored the way load doctors it: a survivor and a killed mutant
 * become time-based Timeouts, and one more killed mutant's killer becomes the flaky test. In SPAWNING_TESTS: it starts
 * git and Stryker workers.
 */
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
  EVIDENCE_FORMAT,
  FLAKY_TESTS,
  LEDGER_BRANCH,
  LOAD_LIMIT,
  RECONFIRM_RUN,
  VERIFY_CLAUSES,
  attest,
  baseTimeoutFactor,
  coldRun,
  inputHash,
  isFlakyOnlyKill,
  isFlakyTest,
  isTimeBasedTimeout,
  judgeReconfirmation,
  ledgerHead,
  main,
  normalizeReport,
  publish,
  readAttestation,
  reconfirmTargets,
  reconfirmTimeouts,
  reportKeys,
  seededOptions,
  verify,
  waitForLoad,
} from "../scripts/mutation-ledger.mjs"
import { HIT_LIMIT_REASON, fullDenominatorScore } from "../stryker.config.gate.mjs"
import { outputOf } from "./support/run-command.mjs"
import { present } from "./support/present.ts"

const REPO = path.resolve(import.meta.dirname, "..")
const FIXTURE = path.join(REPO, "tests/fixtures/mutation-timeouts/repo")
const FILE = "packages/demo/src/calc.ts"
const TEST_FILE = "packages/demo/test/calc.spec.ts"
const FLAKY_FILE = "packages/demo/test/flaky.spec.ts"
const FLAKY = [{ file: FLAKY_FILE, reason: "the fixture's known-flaky file" }]
const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "advice.detachedHead", GIT_CONFIG_VALUE_0: "false" }

type Json = any
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value))
const git = (root: string, ...args: string[]): string => outputOf("git", args, { cwd: root, env: GIT_ENV }).trim()

/** A throwaway git repository holding the fixture, with node_modules linked in (Stryker and vitest resolve from it). */
function fixtureRepo(): string {
  const root = mkdtempSync(path.join(tmpdir(), "tsl-timeouts-test-"))
  cpSync(FIXTURE, root, { recursive: true })
  symlinkSync(path.join(REPO, "node_modules"), path.join(root, "node_modules"))
  writeFileSync(path.join(root, ".gitignore"), "node_modules\n.reports/\n")
  git(root, "init", "-q", "-b", "main")
  git(root, "config", "user.name", "t")
  git(root, "config", "user.email", "t@t")
  git(root, "add", "-A")
  git(root, "commit", "-q", "-m", "fixture")
  return root
}

let root: string
let C: string
let cold: Json // the real cold run
let doctored: Json // the cold run as load would have left it
let evidence0: Json // evidence before the re-confirmation
let reconfirmed: Json // evidence after it
let keys: string[]
let versions: { stryker: string; node: string }
let realTimeouts: string[] // the `settle` mutants that never settle: they time out again
let flakyKills: string[] // the `double` mutants, killed only by the flaky file
let fakeSurvivor: string // a survivor turned into a time-based Timeout: it does not time out again
let fakeKilledTimeout: string // a killed mutant turned into a time-based Timeout: a non-flaky test kills it again
let fakeFlakyKill: string // a killed mutant whose killer was turned into the flaky test: a non-flaky test kills it again
let samplesSeen: number[]
let sleeps: number

const enumerationOf = (all: string[]) => ({ format: "tsl-mutation-plan/1", package: "demo", files: { [FILE]: { mutants: all.map((key) => ({ key })) } } })

/** Evidence of the fixture at C from `runs`. */
function evidenceOf(runs: Json[], extra: Record<string, unknown> = {}): Json {
  return clone({ format: EVIDENCE_FORMAT, package: "demo", commit: C, profile: "audit", versions, inputHash: inputHash(root, C, "demo", versions), enumeration: enumerationOf(keys), runs, ...extra })
}

const mutantsOf = (report: Json) => normalizeReport(report).mutants
const verifyOf = (evidence: Json) => verify(evidence, C, { root, flakyTests: FLAKY })
const timeoutFailures = (evidence: Json) => verifyOf(evidence).failures.filter((failure: string) => failure.startsWith("timeouts: "))

/** Sets the status of the mutant `key` in a report (raw ids), as load would have left it. */
function setResult(report: Json, key: string, change: Json): void {
  const mutant = report.files[FILE].mutants.find((m: Json) => reportKeys({ files: { [FILE]: { mutants: [m] } } })[0] === key)
  for (const field of ["statusReason", "killedBy"]) delete mutant[field]
  Object.assign(mutant, change)
}

beforeAll(async () => {
  root = fixtureRepo()
  C = git(root, "rev-parse", "HEAD")
  cold = await coldRun({ root, id: "cold" })
  keys = reportKeys(cold.report).sort()
  versions = { stryker: cold.report.framework.version, node: process.version }
  const all = [...mutantsOf(cold.report)]
  const line = (key: string) => Number(key.slice(FILE.length + 1).split(":")[0])
  realTimeouts = all.filter(([, { mutant }]) => isTimeBasedTimeout(mutant)).map(([key]) => key)
  flakyKills = all.filter(([, { mutant }]) => isFlakyOnlyKill(mutant, FLAKY)).map(([key]) => key)
  const clampKilled = all.filter(([key, { mutant }]) => line(key) >= 12 && mutant.status === "Killed").map(([key]) => key)
  fakeSurvivor = all.find(([key, { mutant }]) => line(key) >= 12 && mutant.status === "Survived")?.[0] as string
  ;[fakeKilledTimeout, fakeFlakyKill] = clampKilled
  doctored = clone(cold)
  const flakyTestId = doctored.report.testFiles[FLAKY_FILE].tests[0].id
  setResult(doctored.report, fakeSurvivor, { status: "Timeout" })
  setResult(doctored.report, fakeKilledTimeout, { status: "Timeout" })
  setResult(doctored.report, fakeFlakyKill, { status: "Killed", killedBy: [flakyTestId] })
  evidence0 = evidenceOf([doctored])
  const loads = [31, 26.5, 12]
  samplesSeen = []
  sleeps = 0
  reconfirmed = await reconfirmTimeouts(evidence0, {
    root,
    flakyTests: FLAKY,
    sampleLoad: () => {
      const load = loads.shift() as number
      samplesSeen.push(load)
      return load
    },
    sleep: async () => {
      sleeps++
    },
  })
}, 300_000)

afterAll(() => {
  if (root !== undefined) rmSync(root, { recursive: true, force: true })
})

describe("the fixture (real Stryker results)", () => {
  it("has real time-based Timeouts, real flaky-only kills, and the doctored mutants", () => {
    expect(realTimeouts.length).toBeGreaterThanOrEqual(2)
    expect(flakyKills.length).toBeGreaterThanOrEqual(1)
    for (const key of realTimeouts) expect(key.startsWith(`${FILE}:5:`)).toBe(true)
    for (const key of [fakeSurvivor, fakeKilledTimeout, fakeFlakyKill]) expect(typeof key).toBe("string")
    expect(new Set([fakeSurvivor, fakeKilledTimeout, fakeFlakyKill]).size).toBe(3)
    expect(cold.report.config.timeoutFactor).toBe(1.5)
  })
})

describe("the attestation is refused while a time-based timeout is unconfirmed (D-15 decision 9)", () => {
  it("verify refuses evidence holding time-based Timeouts with no re-confirmation run, and publish writes nothing", () => {
    expect(VERIFY_CLAUSES).toContain("timeouts")
    const result = verifyOf(evidence0)
    expect(result.verdict).toBe("refused")
    expect(result.score).toBeNull()
    const failures = timeoutFailures(evidence0)
    expect(failures[0]).toMatch(new RegExp(`^timeouts: ${realTimeouts.length + 2} time-based Timeout\\(s\\) are unconfirmed`))
    expect(failures[1]).toMatch(/^timeouts: \d+ mutant\(s\) killed only by known-flaky tests are not re-verified/)
    expect(() => publish(evidence0, { root, flakyTests: FLAKY })).toThrow(/refused evidence is not published[\s\S]*timeouts: /)
    expect(ledgerHead(root)).toBeNull()
  })

  it("the real cold run alone is refused too: its own time-based Timeouts are unconfirmed (default flaky list)", () => {
    const failures = verify(evidenceOf([cold]), C, { root }).failures
    expect(failures).toEqual([expect.stringMatching(new RegExp(`^timeouts: ${realTimeouts.length} time-based Timeout\\(s\\) are unconfirmed`))])
  })

  it("a flaky-only kill alone, with no timeout, is refused until re-verified", () => {
    const noTimeouts = clone(cold)
    const calcTest = noTimeouts.report.testFiles[TEST_FILE].tests[0].id
    for (const key of realTimeouts) setResult(noTimeouts.report, key, { status: "Killed", killedBy: [calcTest] })
    const failures = timeoutFailures(evidenceOf([noTimeouts]))
    expect(failures).toEqual([expect.stringMatching(new RegExp(`^timeouts: ${flakyKills.length} mutant\\(s\\) killed only by known-flaky tests`))])
    // with the default flaky list the fixture's flaky file is an ordinary file: nothing to re-confirm
    expect(verify(evidenceOf([noTimeouts]), C, { root }).failures).toEqual([])
  })

  it("a Hit-limit Timeout needs no re-confirmation", () => {
    const hit = clone(cold)
    for (const key of realTimeouts) setResult(hit.report, key, { status: "Timeout", statusReason: `${HIT_LIMIT_REASON} (101/100)` })
    expect(verify(evidenceOf([hit]), C, { root }).failures).toEqual([])
  })

  it("refuses a re-confirmation run that is not the one the stage makes", () => {
    const variant = (edit: (evidence: Json) => void) => {
      const evidence = clone(reconfirmed)
      edit(evidence)
      return timeoutFailures(evidence)
    }
    // R not re-run in full: one time-based Timeout left out of the targets
    expect(variant((e) => (e.runs[1].targets = e.runs[1].targets.filter((key: string) => key !== realTimeouts[0])))[0]).toMatch(/targets .* not R = /)
    // not x2
    expect(variant((e) => (e.runs[1].report.config.timeoutFactor = 1.5))[0]).toMatch(/used timeoutFactor 1\.5, not x2 the earlier runs' 1\.5/)
    // started above the load limit
    expect(variant((e) => (e.reconfirmation.loadSamples = [30, 25]))[0]).toMatch(new RegExp(`started at 1-minute load 25, above ${LOAD_LIMIT}`))
    expect(variant((e) => (e.reconfirmation.loadSamples = []))[0]).toMatch(/no load samples/)
    // not the last run
    expect(variant((e) => (e.reconfirmation.run = "cold"))[0]).toMatch(/must name the evidence's last run/)
    // not seeded from every earlier run
    expect(variant((e) => (e.runs = [e.runs[0], { ...e.runs[0], id: "again" }, e.runs[1]]))[0]).toMatch(/seeded from every earlier run/)
    // the earlier runs disagree on the factor
    expect(variant((e) => (e.runs = [e.runs[0], { ...clone(e.runs[0]), id: "again", report: { ...clone(e.runs[0].report), config: { ...e.runs[0].report.config, timeoutFactor: 3 } } }, { ...e.runs[1], seedFrom: ["cold", "again"] }])).join("\n")).toMatch(/not one positive factor/)
    // not a full-scope seeded run (the scope clause refuses it first) and not a seeded run
    const narrowed = clone(reconfirmed)
    narrowed.runs[1].scope = [FILE]
    expect(verifyOf(narrowed).failures[0]).toMatch(/^scope: /)
    narrowed.runs[1].report.config.mutate = [FILE]
    expect(timeoutFailures(narrowed)).toEqual([expect.stringMatching(/must be a full-scope seeded run/)])
    const coldKind = clone(reconfirmed)
    coldKind.runs[1].kind = "cold"
    expect(verifyOf(coldKind).verdict).toBe("refused")
    expect(timeoutFailures(reconfirmed)).toEqual([])
  })
})

describe("the re-confirmation stage (seeded primitive, load <= 24, timeoutFactor x2)", () => {
  it("waits for a load sample at most 24, recording every sample", () => {
    expect(samplesSeen).toEqual([31, 26.5, 12])
    expect(sleeps).toBe(2)
    expect(reconfirmed.reconfirmation).toEqual({ run: RECONFIRM_RUN, loadLimit: 24, loadSamples: [31, 26.5, 12], factor: 2 })
  })

  it("re-runs R = every time-based Timeout plus every flaky-only kill, at full scope, seeded from every run, with timeoutFactor x2", () => {
    const run = reconfirmed.runs.at(-1)
    const R = [...realTimeouts, fakeSurvivor, fakeKilledTimeout, ...flakyKills, fakeFlakyKill].sort()
    expect(run).toMatchObject({ id: RECONFIRM_RUN, kind: "seeded", scope: "full", dryRun: "green", seedFrom: ["cold"], targets: R })
    expect(reconfirmTargets(doctored.report, FLAKY).targets).toEqual(R)
    for (const key of R) expect(run.executed).toContain(key)
    expect(run.report.config.timeoutFactor).toBe(3)
    expect(run.report.config.incremental).toBe(true)
    expect(seededOptions({}, "c.mjs", "s.json", "p.mjs").timeoutFactor).toBeUndefined()
    expect(seededOptions({}, "c.mjs", "s.json", "p.mjs", 3).timeoutFactor).toBe(3)
  })

  it("waitForLoad starts at once at load 24 exactly, and keeps waiting above it", async () => {
    let slept = 0
    expect(await waitForLoad({ sample: () => 24, sleep: async () => void slept++ })).toEqual([24])
    const loads = [24.01, 70, 3]
    expect(await waitForLoad({ sample: () => loads.shift() as number, sleep: async (ms: number) => void (slept += ms) })).toEqual([24.01, 70, 3])
    expect(slept).toBe(120_000)
  })

  it("returns the evidence unchanged when R is empty, and refuses a second stage or a checkout at another commit", async () => {
    const hit = clone(cold)
    for (const key of realTimeouts) setResult(hit.report, key, { status: "Timeout", statusReason: `${HIT_LIMIT_REASON} (101/100)` })
    const plain = evidenceOf([hit])
    expect(await reconfirmTimeouts(plain, { root, sampleLoad: () => 99 })).toBe(plain)
    await expect(reconfirmTimeouts(reconfirmed, { root, flakyTests: FLAKY })).rejects.toThrow(/already holds a re-confirmation run/)
    await expect(reconfirmTimeouts({ ...evidence0, commit: "0".repeat(40) }, { root, flakyTests: FLAKY, sampleLoad: () => 0 })).rejects.toThrow(/not the evidence's commit/)
    const mixed = evidenceOf([doctored, { ...clone(doctored), id: "again", report: { ...clone(doctored.report), config: { ...doctored.report.config, timeoutFactor: 2 } } }])
    await expect(reconfirmTimeouts(mixed, { root, flakyTests: FLAKY, sampleLoad: () => 0 })).rejects.toThrow(/not one positive factor/)
  })
})

describe("outcomes: a repeat timeout or a non-flaky kill is detected, anything else undetected", () => {
  const outcome = (key: string) => present(verifyOf(reconfirmed).reconfirmation).outcomes.find((o: Json) => o.key === key)

  it("a repeated timeout counts as detected; a non-repeating one as undetected", () => {
    const result = verifyOf(reconfirmed)
    expect(result.verdict).not.toBe("refused")
    for (const key of realTimeouts) expect(outcome(key)).toMatchObject({ reason: "time-based-timeout", before: "Timeout", after: "Timeout", detected: true, why: "timed out again at timeoutFactor x2" })
    expect(outcome(fakeSurvivor)).toMatchObject({ reason: "time-based-timeout", before: "Timeout", after: "Survived", detected: false, why: "Survived in the re-run: the timeout did not repeat" })
    expect(outcome(fakeKilledTimeout)).toMatchObject({ reason: "time-based-timeout", before: "Timeout", after: "Killed", detected: true })
    expect(present(outcome(fakeKilledTimeout)).why).toMatch(/^killed in the re-run by a test that is not known-flaky/)
    expect(present(result.score).timeouts).toEqual({ hitLimit: 0, timeBased: realTimeouts.length, confirmed: realTimeouts.length })
  })

  it("a flaky-only kill is re-verified: killed again only by the flaky test is undetected, killed by another test is detected", () => {
    const result = verifyOf(reconfirmed)
    for (const key of flakyKills) expect(outcome(key)).toMatchObject({ reason: "flaky-only-kill", before: "Killed", after: "Killed", detected: false, why: "killed again only by known-flaky tests" })
    expect(outcome(fakeFlakyKill)).toMatchObject({ reason: "flaky-only-kill", before: "Killed", after: "Killed", detected: true })
    expect(present(result.score).kills).toEqual({ unconfirmed: flakyKills.length })
  })

  it("the strict score counts exactly the detected outcomes, from the re-run's statuses", () => {
    const result = verifyOf(reconfirmed)
    const merged = mutantsOf(result.merged)
    const expected = [...merged].filter(([key, { mutant }]) => (mutant.status === "Killed" && !flakyKills.includes(key)) || (mutant.status === "Timeout" && realTimeouts.includes(key))).length
    expect(present(result.score).counts.detected).toBe(expected)
    expect(present(result.score).counts.total).toBe(keys.length)
    // the same evidence judged with no flaky list: the `double` kills count, and the stage's R is then not R
    expect(verify(reconfirmed, C, { root }).failures.join("\n")).toMatch(/timeouts: .* not R = /)
  })

  it("judgeReconfirmation decides each re-run result", () => {
    const flakyKey = `${FLAKY_FILE}@5:1\ndoubles`
    const solidKey = `${TEST_FILE}@9:3\nclamp raises`
    const judge = (reason: string, after: Json) => judgeReconfirmation(reason, after, FLAKY)
    expect(judge("time-based-timeout", undefined)).toEqual({ detected: false, why: "the re-run's report does not hold the mutant" })
    expect(judge("time-based-timeout", { status: "Timeout" }).detected).toBe(true)
    expect(judge("flaky-only-kill", { status: "Timeout" }).detected).toBe(false)
    expect(judge("flaky-only-kill", { status: "Timeout", statusReason: `${HIT_LIMIT_REASON} (9/8)` }).detected).toBe(true)
    expect(judge("time-based-timeout", { status: "Timeout", statusReason: `${HIT_LIMIT_REASON} (9/8)` }).why).toMatch(/Hit limit/)
    expect(judge("flaky-only-kill", { status: "Killed", killedBy: [flakyKey, solidKey] }).detected).toBe(true)
    expect(judge("flaky-only-kill", { status: "Killed", killedBy: [flakyKey] }).detected).toBe(false)
    expect(judge("time-based-timeout", { status: "Killed", killedBy: [flakyKey] }).detected).toBe(false)
    expect(judge("flaky-only-kill", { status: "Killed", killedBy: [] }).detected).toBe(true)
    expect(judge("flaky-only-kill", { status: "NoCoverage" })).toEqual({ detected: false, why: "NoCoverage in the re-run: the flaky-only kill did not repeat" })
  })
})

describe("the manifest records each re-run (key, load samples, factor, outcome)", () => {
  it("attest re-confirms and publishes; the manifest holds the stage, and the stored attestation re-verifies", async () => {
    // attest on already re-confirmed evidence would refuse; attest the doctored evidence with no load to wait for
    const { manifest, dir } = await attest(evidence0, { root, flakyTests: FLAKY, sampleLoad: () => 1 })
    expect(manifest.reconfirmation.run).toBe(RECONFIRM_RUN)
    expect(manifest.reconfirmation.loadSamples).toEqual([1])
    expect(manifest.reconfirmation.loadLimit).toBe(24)
    expect(manifest.reconfirmation.factor).toBe(2)
    expect(manifest.reconfirmation.timeoutFactor).toEqual({ base: 1.5, rerun: 3 })
    const byKey = new Map(manifest.reconfirmation.outcomes.map((o: Json) => [o.key, o]))
    expect(byKey.size).toBe(reconfirmed.runs[1].targets.length)
    expect(byKey.get(fakeSurvivor)).toMatchObject({ detected: false, before: "Timeout", after: "Survived" })
    expect(byKey.get(realTimeouts[0])).toMatchObject({ detected: true })
    expect(manifest.timeouts.confirmed).toBe(realTimeouts.length)
    expect(manifest.kills).toEqual({ unconfirmed: flakyKills.length })
    expect(manifest.provenance.at(-1)).toMatchObject({ id: RECONFIRM_RUN, kind: "seeded", seedFrom: ["cold"] })
    const read = readAttestation(root, dir, { flakyTests: FLAKY })
    expect(read.integrity).toEqual([])
    expect(present(read.result).verdict).toBe(manifest.verdict)
    expect(present(present(read.result).reconfirmation).outcomes).toEqual(manifest.reconfirmation.outcomes)
    expect(git(root, "rev-parse", "HEAD")).toBe(C)
  }, 180_000)

  it("a manifest with nothing to re-confirm records null; the CLI attest command publishes it", async () => {
    const hit = clone(cold)
    for (const key of realTimeouts) setResult(hit.report, key, { status: "Timeout", statusReason: `${HIT_LIMIT_REASON} (101/100)` })
    const evidence = evidenceOf([hit])
    const file = path.join(root, ".reports", "hit.json")
    mkdirSync(path.dirname(file), { recursive: true })
    // a second attestation at the same commit and input hash would be refused: publish it on a fresh ledger
    git(root, "update-ref", "-d", `refs/heads/${LEDGER_BRANCH}`)
    writeFileSync(file, JSON.stringify(evidence))
    const out: string[] = []
    const status = await main(["attest", file, "--root", root], { stdout: { write: (s: string) => out.push(s) }, stderr: { write: (s: string) => out.push(s) } } as Json)
    expect(out.join("")).toMatch(/^mutation-ledger: published attestations\/demo\//)
    expect(status).toBe(0)
    const dir = out.join("").split(" ")[2]
    expect(JSON.parse(git(root, "show", `${LEDGER_BRANCH}:${dir}/manifest.json`)).reconfirmation).toBeNull()
    // attest runs the stage before publish: evidence that already holds one is refused by the stage itself
    const again = path.join(root, ".reports", "again.json")
    writeFileSync(again, JSON.stringify(reconfirmed))
    const err: string[] = []
    expect(await main(["attest", again, "--root", root], { stdout: { write: (s: string) => err.push(s) }, stderr: { write: (s: string) => err.push(s) } } as Json)).toBe(1)
    expect(err.join("")).toMatch(/^mutation-ledger: the evidence already holds a re-confirmation run/)
  }, 60_000)
})

describe("pure parts", () => {
  it("a test of a flaky-list file is flaky; a kill naming no test is not flaky-only", () => {
    expect(isFlakyTest(`${FLAKY_FILE}@1:1\nx`, FLAKY)).toBe(true)
    expect(isFlakyTest(`${FLAKY_FILE}x@1:1\nx`, FLAKY)).toBe(false)
    expect(isFlakyTest(`${TEST_FILE}@1:1\nx`, FLAKY)).toBe(false)
    expect(isFlakyOnlyKill({ status: "Killed", killedBy: [] }, FLAKY)).toBe(false)
    expect(isFlakyOnlyKill({ status: "Killed" }, FLAKY)).toBe(false)
    expect(isFlakyOnlyKill({ status: "Survived", killedBy: [`${FLAKY_FILE}@1:1\nx`] }, FLAKY)).toBe(false)
    expect(isTimeBasedTimeout({ status: "Timeout", statusReason: "Hit limit reached (5/4)" })).toBe(false)
    expect(isTimeBasedTimeout({ status: "Killed" })).toBe(false)
    for (const entry of FLAKY_TESTS) expect(entry.file).toMatch(/^packages\/[a-z]+\/test\/[a-z-]+\.test\.ts$/)
  })

  it("the earlier runs' timeoutFactor is one positive factor, Stryker's default when unrecorded", () => {
    const run = (factor?: number) => ({ report: { config: factor === undefined ? {} : { timeoutFactor: factor } } })
    expect(baseTimeoutFactor([run(), run(1.5)])).toEqual({ factor: 1.5 })
    expect(baseTimeoutFactor([run(2), run(1.5)]).error).toMatch(/not one positive factor/)
    expect(baseTimeoutFactor([run(0)]).error).toMatch(/not one positive factor/)
  })

  it("fullDenominatorScore counts a Killed mutant in unconfirmedKills as undetected, without touching the standard score", () => {
    const report = {
      files: {
        "a.ts": {
          mutants: [1, 2, 3, 4].map((line) => ({ id: String(line), mutatorName: "M", replacement: "r", status: "Killed", location: { start: { line, column: 1 }, end: { line, column: 2 } } })),
        },
      },
    }
    const [k1] = reportKeys(report)
    const base = fullDenominatorScore(report)
    const score = fullDenominatorScore(report, { unconfirmedKills: [k1, "nowhere"] })
    expect([base.strict, score.strict]).toEqual([100, 75])
    expect(score.standard).toBe(base.standard)
    expect([base.kills, score.kills]).toEqual([{ unconfirmed: 0 }, { unconfirmed: 1 }])
  })
})
