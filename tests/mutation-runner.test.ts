/**
 * T-P2-101 (D-15 decisions 2, 6 and 11): the dedicated mutation runner, scripts/mutation-runner.mjs, and its systemd
 * --user units (scripts/mutation-runner/).
 *
 * The end-to-end runs are real: beforeAll copies tests/fixtures/mutation-ledger/repo (T-P2-96's one-package fixture,
 * `demo`) into a throwaway git repository with a task file and both trackers, and runs the runner on it: a detached
 * worktree at refs/heads/main, a real cold Stryker run, the real attest (re-confirmation, verify, publish). Only the
 * install (node_modules linked), the enumeration (the fixture is not a measured package, so T-P2-94's enumerator
 * refuses it: the keys of a cold run at the same source) and the load sampler are the test's. In SPAWNING_TESTS: it
 * starts git, node and Stryker workers.
 *
 * The ledger push (T-P4-20): every fixture repository has a local bare repository as its `origin` (no network), and
 * the runs are given an environment with no TSL_LEDGER_* variable, so they push to that origin.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { gunzipSync } from "node:zlib"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
  DEFAULT_STAGES,
  HEARTBEAT_FORMAT,
  REQUEST_FORMAT,
  STRYKER_CAP,
  SAVED_PHASE_A_FORMAT,
  STALE_DAYS,
  ageInDays,
  ADVISORY_FORMAT,
  advisoryDir,
  attestPackage,
  postHeartbeat,
  pushLedger,
  pushTimeoutMs,
  LEDGER_PUSH_TIMEOUT_S,
  LEDGER_SSH_OPTIONS,
  concurrencyFor,
  MAX_CONCURRENCY,
  filingRequests,
  isStrykerProcess,
  liveness,
  lockHolder,
  main,
  parseArgs,
  parseUnit,
  processTable,
  readHeartbeat,
  loadPhaseA,
  pruneSavedPhaseA,
  requestDir,
  runOnce,
  savePhaseA,
  savedPhaseAFile,
  staleRequest,
  stateDirOf,
  strykerRunning,
  statusLines,
  takeLock,
  undetectedOf,
  waitForSlot,
  JOBS_FORMAT,
  JOBS_LOCK,
  JOBS_PATH,
  JOB_RECORD_FORMAT,
  JOB_WORKTREES,
  modelK,
  commitToLedger,
  costProjection,
  jobDir,
  jobProblem,
  jobStatusLines,
  parseJobs,
  publishJob,
  runJobs,
  slotAdmits,
  slotOwners,
  strykerRunsByOwner,
} from "../scripts/mutation-runner.mjs"
import { censusProblem, censusRecords, lineStarts, positionOf, recordProblem } from "../scripts/mutation-guard-census.mjs"
import { LEDGER_CAS_ATTEMPTS, LEDGER_REF, MUTATE_ENV, workerEnv as ledgerWorkerEnv, workerMutate, SCOPE_ENV, auditTargets, coldRun, inputHash, latestAttestations, publish as publishAttestation, readAttestation, readJsonFile, reportKeys, seededRerun, verify } from "../scripts/mutation-ledger.mjs"
import { mutantKey } from "../scripts/mutation-enumerate.mjs"
import { currentVersions } from "../scripts/mutation-incremental.mjs"
import { STATIC_REASON } from "../stryker.config.gate.mjs"
import { run as runStep } from "../scripts/check-steps/66-mutation-attestation.mjs"
import { LIMIT_MS, outputOf, runCommand } from "./support/run-command.mjs"
import { present } from "./support/present.ts"

const REPO = path.resolve(import.meta.dirname, "..")
const FIXTURE = path.join(REPO, "tests/fixtures/mutation-ledger/repo")
const TEST_FILE = "packages/demo/test/calc.spec.ts"
const TASK_FILE = ".plan/phases/P9-demo/tasks/T-P9-01-demo.md"
const TRACKERS = [".plan/TRACKER.md", ".tasks/TRACKER.md"]
const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" }
/** The runs' environment: this process's, without any TSL_LEDGER_* setting of the caller's shell (push to origin). */
const RUN_ENV = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("TSL_LEDGER_")))

type Json = any

/** What a run that held its lock came to: one that found the lock taken, or no spool, fails the row. */
async function passOf(run: ReturnType<typeof runOnce> | ReturnType<typeof runJobs>) {
  const pass = await run
  if (pass.busy) throw new Error("another run holds the lock")
  if (!("results" in pass)) throw new Error(pass.error)
  return pass
}
const git = (root: string, ...args: string[]): string => outputOf("git", args, { cwd: root, env: GIT_ENV }).trim()

/** A throwaway bare repository: a remote reached by its local path, no network. */
const bareRepos: string[] = []
function bareRepo(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "tsl-runner-remote-"))
  git(dir, "init", "-q", "--bare")
  bareRepos.push(dir)
  return dir
}

/** The `origin` of each fixture repository (a bare repository). */
const origins = new Map<string, string>()

/** The refs of a remote, `<refname> <sha>` per line. */
const remoteRefs = (remote: string): string[] => git(remote, "for-each-ref", "--format=%(refname) %(objectname)").split("\n").filter((line) => line !== "")

/**
 * The fixture copied into a throwaway git repository, with a bare repository as its `origin`; `files` (path => text)
 * are written over it before the commit.
 */
function fixtureRepo(files: Record<string, string> = {}): string {
  const root = mkdtempSync(path.join(tmpdir(), "tsl-runner-test-"))
  cpSync(FIXTURE, root, { recursive: true })
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
  symlinkSync(path.join(REPO, "node_modules"), path.join(root, "node_modules"))
  writeFileSync(path.join(root, ".gitignore"), "node_modules\n.reports/\n")
  for (const file of [TASK_FILE, ...TRACKERS]) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), `# ${file}\nstatus: todo\n`)
  }
  git(root, "init", "-q", "-b", "main")
  git(root, "config", "user.name", "t")
  git(root, "config", "user.email", "t@t")
  git(root, "add", "-A")
  git(root, "commit", "-q", "-m", "fixture")
  const origin = bareRepo()
  git(root, "remote", "add", "origin", origin)
  origins.set(root, origin)
  return root
}

const commitAll = (root: string, message: string): string => {
  git(root, "add", "-A")
  git(root, "commit", "-q", "-m", message)
  return git(root, "rev-parse", "HEAD")
}

/**
 * What a runner must never change: every ref but the ledger (and its remote-tracking ref, which the ledger push
 * updates), HEAD, the index and working tree, the plan files.
 */
function untouchable(root: string): Json {
  return {
    refs: git(root, "for-each-ref", "--format=%(refname) %(objectname)").split("\n").filter((line) => !line.startsWith(`${LEDGER_REF} `) && !line.startsWith("refs/remotes/origin/mutation-ledger ")),
    head: git(root, "symbolic-ref", "HEAD"),
    status: git(root, "status", "--porcelain"),
    worktrees: git(root, "worktree", "list", "--porcelain"),
    files: Object.fromEntries([TASK_FILE, ...TRACKERS].map((file) => [file, readFileSync(path.join(root, file), "utf8")])),
  }
}

const day = (iso: string) => () => new Date(`${iso}T12:00:00Z`)
const quiet = { sampleLoad: () => 0, countRunning: () => 0, sleep: async () => {} }

let root: string
let stateDir: string
let keys: string[]
let C1: string
let C2: string
let C3: string
const logs: string[] = []
const before: Json = {}
const after: Json = {}
const outcomes: Json = {}
const calls = { cold: 0, seeded: 0 }

/** The enumeration stage of a fixture: the plan of `files` (path => mutant keys). */
const enumerationOf = (files: Record<string, string[]>) => (pkg: string) => ({
  format: "tsl-mutation-plan/1",
  package: pkg,
  files: Object.fromEntries(Object.entries(files).map(([file, list]) => [file, { mutants: list.map((key) => ({ key })) }])),
})

/**
 * The runner's stages for the fixture: linked node_modules, the enumeration from `keys`, the real audit stage
 * (DEFAULT_STAGES: auditRuns over the real cold and seeded runs, counted here) and the real attest.
 */
const stages = (extra: Json = {}) => ({
  ...DEFAULT_STAGES,
  install: (dir: string) => symlinkSync(path.join(REPO, "node_modules"), path.join(dir, "node_modules")),
  enumerate: (pkg: string) => enumerationOf({ "packages/demo/src/calc.ts": keys })(pkg),
  cold: (options: Json) => {
    calls.cold++
    return coldRun(options)
  },
  seeded: (seed: Json, targets: string[], options: Json) => {
    calls.seeded++
    return seededRerun(seed, targets, options)
  },
  ...extra,
})

const runner = (now: () => Date, extra: Json = {}, env: Json = RUN_ENV) => runOnce({ repo: root, stateDir, packages: ["demo"], stages: stages(extra), slot: quiet, log: (line: string) => logs.push(line), now, env })

/** The ledger pushes of the end-to-end runs: per run, the local ledger and the remote's refs after it. */
const pushed: Record<string, { local: string; remote: string[] }> = {}
const recordPush = (name: string) => {
  pushed[name] = { local: git(root, "rev-parse", LEDGER_REF), remote: remoteRefs(origins.get(root) as string) }
}

beforeAll(async () => {
  root = fixtureRepo()
  stateDir = mkdtempSync(path.join(tmpdir(), "tsl-runner-state-"))
  C1 = git(root, "rev-parse", "HEAD")
  keys = reportKeys((await coldRun({ root, id: "keys" })).report).sort()

  before.green = untouchable(root)
  outcomes.green = await runner(day("2026-01-01"))
  recordPush("green")
  after.green = untouchable(root)
  outcomes.greenLedger = git(root, "rev-parse", LEDGER_REF)
  const coldBefore = calls.cold
  before.again = untouchable(root)
  outcomes.again = await runner(day("2026-01-01"))
  recordPush("again")
  outcomes.againCold = calls.cold - coldBefore
  // The heartbeat (T-P4-16): a second skip the same day posts none, a skip the next day posts a new one.
  outcomes.sameDayLedger = git(root, "rev-parse", LEDGER_REF)
  outcomes.sameDay = await runner(day("2026-01-01"))
  recordPush("sameDay")
  outcomes.sameDayLedgerAfter = git(root, "rev-parse", LEDGER_REF)
  outcomes.nextDay = await runner(day("2026-01-02"))
  recordPush("nextDay")
  after.again = untouchable(root)
  // C1's attestation (2026-01-01) is past the bound on 2026-01-09; the heartbeat of 2026-01-02 is not, until 2026-01-10.
  outcomes.liveHeartbeat = liveness(root, { now: day("2026-01-09")(), packages: ["demo"] })
  outcomes.deadHeartbeat = liveness(root, { now: day("2026-01-10")(), packages: ["demo"] })

  // C2: most tests removed, so most mutants survive: a red attestation and its filing request.
  writeFileSync(path.join(root, TEST_FILE), 'import { expect, it } from "vitest"\nimport { clamp } from "../src/calc.ts"\n\nit("raises a value below the range", () => expect(clamp(-5, 0, 10)).toBe(0))\n')
  C2 = commitAll(root, "fewer tests")
  before.red = untouchable(root)
  outcomes.red = await runner(day("2026-01-02"))
  recordPush("red")
  after.red = untouchable(root)

  // C3: a run that cannot attest, first while C2's attestation is fresh, then twice after it went stale.
  writeFileSync(path.join(root, "packages/demo/src/extra.ts"), "export const one = 1\n")
  C3 = commitAll(root, "a new source file")
  const boom = { cold: () => Promise.reject(new Error("Stryker failed (boom)")) }
  outcomes.freshFail = await runner(day("2026-01-05"), boom)
  recordPush("freshFail")
  outcomes.staleFail = await runner(day("2026-02-15"), boom)
  recordPush("staleFail")
  outcomes.staleAgain = await runner(day("2026-02-16"), boom)
  recordPush("staleAgain")

  // A worktree a killed run left behind is removed at the next start.
  git(root, "worktree", "add", "--detach", path.join(stateDir, "worktrees", "left-by-a-killed-run"), C1)
  outcomes.killed = await runner(day("2026-02-16"), boom)
  recordPush("killed")
  after.killed = untouchable(root)
  // C2's red attestation (2026-01-02) is now the newest; the heartbeat still confirms C1's input hash.
  outcomes.otherHash = liveness(root, { now: day("2026-02-16")(), packages: ["demo"] })
  // A skip at C2 the day the heartbeat of C1's input hash was posted: another input hash, so a new heartbeat.
  outcomes.c2SameDay = await attestPackage({ root, pkg: "demo", commit: C2, stages: stages(), slot: quiet, now: day("2026-01-02") })
}, 300_000)

afterAll(() => {
  if (root !== undefined) rmSync(root, { recursive: true, force: true })
  if (stateDir !== undefined) rmSync(stateDir, { recursive: true, force: true })
  for (const dir of bareRepos) rmSync(dir, { recursive: true, force: true })
})

describe("one run attests the pinned main into the ledger and writes nothing else", () => {
  it("publishes a green attestation of the pinned commit that check-step 66 verifies", () => {
    expect(outcomes.green.commit).toBe(C1)
    expect(outcomes.green.results).toEqual([expect.objectContaining({ package: "demo", outcome: "attested", verdict: "green" })])
    const dir = outcomes.green.results[0].dir
    expect(dir).toMatch(new RegExp(`^attestations/demo/${C1}/[0-9a-f]{64}$`))
    const { manifest, result, integrity } = readAttestation(root, dir)
    expect(integrity).toEqual([])
    expect(present(result).verdict).toBe("green")
    expect(manifest.profile).toBe("audit")
    // A package whose Phase A does not set ignoreStatic: Phase A, a cold run, is the whole audit.
    expect(manifest.provenance).toEqual([{ id: "phase-A", kind: "cold" }])
    expect(manifest.phases).toEqual({ runs: [{ id: "phase-A", phase: "A" }], results: { A: keys.length }, keys: {} })
    expect(manifest.date).toBe("2026-01-01")
  })

  it("leaves main's ref, HEAD, the working tree, the task file and both trackers unchanged; the worktree is removed", () => {
    expect(after.green).toEqual(before.green)
    expect(after.red).toEqual(before.red)
    expect(readdirSync(path.join(stateDir, "worktrees"))).toEqual([])
    expect(lockHolder(stateDir)).toBeNull()
  })

  it("adds commits only to the ledger branch, each on top of the last (append-only)", () => {
    const ledger = git(root, "log", "--format=%s", LEDGER_REF).split("\n")
    expect(ledger.at(-1)).toMatch(/^mutation-ledger: created/)
    expect(ledger.filter((subject) => subject.startsWith("attest demo"))).toHaveLength(2)
    expect(git(root, "rev-list", "--count", "main")).toBe("3")
  })

  it("skips a package already attested at its input hash, with no Stryker run", () => {
    expect(outcomes.again.results).toEqual([expect.objectContaining({ outcome: "skipped", reason: expect.stringMatching(/^already attested at input hash/) })])
    expect(outcomes.againCold).toBe(0)
  })

  it("removes a worktree a killed run left behind", () => {
    expect(logs.filter((line) => line.includes("removed a worktree a killed run left"))).toEqual([expect.stringContaining("left-by-a-killed-run")])
    expect(outcomes.killed.results).toEqual([expect.objectContaining({ outcome: "failed", error: "Stryker failed (boom)" })])
    expect(after.killed.worktrees.split("\n").filter((line: string) => line.startsWith("worktree "))).toEqual([`worktree ${root}`])
    expect(readdirSync(path.join(stateDir, "worktrees"))).toEqual([])
  })
})

describe("the heartbeat (T-P4-16): a skipped package posts one, and the liveness check accepts it", () => {
  const greenDir = () => outcomes.green.results[0].dir as string

  it("a package skipped at an attested input hash posts heartbeat/<pkg>.json confirming that attestation", () => {
    const [result] = outcomes.again.results
    expect(result).toMatchObject({ package: "demo", outcome: "skipped", heartbeat: expect.stringMatching(/^[0-9a-f]{40}$/) })
    expect(result.heartbeatError).toBeUndefined()
    const heartbeat = JSON.parse(git(root, "show", `${result.heartbeat}:heartbeat/demo.json`))
    expect(heartbeat).toEqual({ format: HEARTBEAT_FORMAT, package: "demo", date: "2026-01-01", commit: C1, inputHash: greenDir().split("/")[3], attestation: greenDir() })
    expect(git(root, "log", "-1", "--format=%s", result.heartbeat)).toBe(`heartbeat: demo at ${C1.slice(0, 12)} (2026-01-01)`)
    expect(logs.some((line) => line.endsWith(`demo: skipped: ${result.reason}; heartbeat ${result.heartbeat.slice(0, 12)}`))).toBe(true)
  })

  it("on the ledger only, appended on top of the attestation, changing nothing else", () => {
    const [result] = outcomes.again.results
    expect(git(root, "rev-parse", `${result.heartbeat}^`)).toBe(outcomes.greenLedger)
    expect(git(root, "log", "-1", "--format=%s", `${result.heartbeat}^`)).toMatch(/^attest demo/)
    expect(after.again).toEqual(before.again)
  })

  it("at most one per package, day and input hash: a second skip the same day posts none, the next day posts again", () => {
    expect(outcomes.sameDay.results).toEqual([expect.objectContaining({ outcome: "skipped", heartbeat: null })])
    expect(outcomes.sameDayLedgerAfter).toBe(outcomes.sameDayLedger)
    const [next] = outcomes.nextDay.results
    expect(next.heartbeat).toMatch(/^[0-9a-f]{40}$/)
    expect(git(root, "rev-parse", `${next.heartbeat}^`)).toBe(outcomes.sameDayLedger)
    expect(JSON.parse(git(root, "show", `${next.heartbeat}:heartbeat/demo.json`))).toMatchObject({ date: "2026-01-02", commit: C1, inputHash: greenDir().split("/")[3] })
  })

  it("the same day, a skip at another input hash posts a new heartbeat for that hash", () => {
    const newest = latestAttestations(root).get("demo").dir
    expect(outcomes.c2SameDay).toMatchObject({ outcome: "skipped", heartbeat: expect.stringMatching(/^[0-9a-f]{40}$/) })
    expect(JSON.parse(git(root, "show", `${outcomes.c2SameDay.heartbeat}:heartbeat/demo.json`))).toMatchObject({ date: "2026-01-02", commit: C2, inputHash: newest.split("/")[3], attestation: newest })
  })

  it("replaces a heartbeat that is not JSON; refuses to post where there is no ledger", () => {
    const repo = mkdtempSync(path.join(tmpdir(), "tsl-runner-heartbeat-"))
    try {
      git(repo, "init", "-q", "-b", "mutation-ledger")
      git(repo, "config", "user.name", "t")
      git(repo, "config", "user.email", "t@t")
      mkdirSync(path.join(repo, "heartbeat"))
      writeFileSync(path.join(repo, "heartbeat/demo.json"), "{ not json")
      git(repo, "add", "-A")
      git(repo, "commit", "-q", "-m", "created")
      expect(() => readHeartbeat(repo, "demo")).toThrow()
      const posted = postHeartbeat(repo, { pkg: "demo", commit: "c".repeat(40), inputHash: "d".repeat(64), attestation: "a/demo/c/d", date: "2026-05-05" })
      expect(posted).toBe(git(repo, "rev-parse", LEDGER_REF))
      expect(readHeartbeat(repo, "demo")).toEqual({ format: HEARTBEAT_FORMAT, package: "demo", date: "2026-05-05", commit: "c".repeat(40), inputHash: "d".repeat(64), attestation: "a/demo/c/d" })
      git(repo, "branch", "-q", "-m", "mutation-ledger", "other")
      expect(() => postHeartbeat(repo, { pkg: "demo", commit: "c".repeat(40), inputHash: "d".repeat(64), attestation: "x", date: "2026-05-06" })).toThrow(/no mutation-ledger branch to post a heartbeat to/)
    } finally {
      rmSync(repo, { recursive: true, force: true })
    }
  })

  it("liveness accepts a stale newest attestation while the runner's heartbeat confirms its input hash within the bound", () => {
    expect(outcomes.liveHeartbeat.failed).toBe(false)
    expect(outcomes.liveHeartbeat.lines).toEqual([`demo: ok: newest attestation ${C1.slice(0, 12)} of 2026-01-01 is 8 days old (> ${STALE_DAYS}), confirmed by the heartbeat of 2026-01-02 (7 days old, <= ${STALE_DAYS}) at main ${C1.slice(0, 12)}`, "liveness: PASS"])
    expect(outcomes.deadHeartbeat.failed).toBe(true)
    expect(outcomes.deadHeartbeat.lines[0]).toBe(`demo: STALE: newest attestation ${C1.slice(0, 12)} of 2026-01-01 is 9 days old (> ${STALE_DAYS}); the heartbeat of 2026-01-02 is 8 days old`)
  })

  it("liveness refuses a heartbeat that confirms an older attestation's input hash, not the newest one's", () => {
    const newest = latestAttestations(root).get("demo").dir.split("/")[3]
    expect(outcomes.otherHash.failed).toBe(true)
    expect(outcomes.otherHash.lines[0]).toMatch(new RegExp(`^demo: STALE: newest attestation ${C2.slice(0, 12)} of 2026-01-02 is 45 days old \\(> ${STALE_DAYS}\\); the heartbeat confirms input hash ${present(greenDir().split("/")[3]).slice(0, 12)}, not ${newest.slice(0, 12)}$`))
  })

  it("liveness fails on a repository with no ledger and on a package with no attestation", () => {
    const empty = mkdtempSync(path.join(tmpdir(), "tsl-runner-noledger-"))
    try {
      git(empty, "init", "-q", "-b", "main")
      expect(liveness(empty, { packages: ["demo"] })).toEqual({ failed: true, lines: ["liveness: FAIL: no mutation-ledger branch: the mutation runner has posted nothing"] })
      expect(readHeartbeat(empty, "demo")).toBeNull()
    } finally {
      rmSync(empty, { recursive: true, force: true })
    }
    expect(liveness(root, { now: day("2026-01-03")(), packages: ["never"] })).toEqual({ failed: true, lines: ["never: MISSING: no attestation on mutation-ledger", "liveness: FAIL: the mutation runner is not keeping its attestations fresh"] })
    expect(readHeartbeat(root, "never")).toBeNull()
  })

  it("a heartbeat that cannot be posted leaves the package skipped, records the error, and fails the CLI run", async () => {
    const result = await attestPackage({ root, pkg: "demo", commit: C1, stages: stages({ heartbeat: () => { throw new Error("cannot lock ref\ndetail") } }), slot: quiet, now: day("2026-03-01") })
    expect(result).toEqual({ package: "demo", outcome: "skipped", reason: expect.stringMatching(/^already attested at input hash/), heartbeatError: "cannot lock ref" })
    const io = { stdout: { write: () => true }, stderr: { write: () => true } }
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-runner-cli-"))
    const saved = process.env.TMPDIR
    try {
      const cli = (results: Json[]) => main(["run", "--state-dir", dir, "--repo", root], io as Json, async () => ({ commit: "c", results }))
      expect(await cli([{ package: "tsir", outcome: "skipped", heartbeat: null }, { package: "front", outcome: "skipped", heartbeatError: "x" }])).toBe(1)
      expect(await cli([{ package: "tsir", outcome: "skipped", heartbeat: null }, { package: "front", outcome: "skipped", heartbeat: "abc" }])).toBe(0)
    } finally {
      if (saved === undefined) delete process.env.TMPDIR
      else process.env.TMPDIR = saved
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("the ledger push (T-P4-20): every run that held the lock pushes mutation-ledger to origin, fast-forward only", () => {
  const ledgerOnly = (name: string) => [`${LEDGER_REF} ${present(pushed[name]).local}`]

  it("a run that attests leaves the remote's mutation-ledger equal to the local one (a new remote branch)", () => {
    expect(outcomes.green.push).toBe(`(none)..${present(pushed.green).local.slice(0, 12)}`)
    expect(outcomes.green.pushError).toBeUndefined()
    expect(present(pushed.green).remote).toEqual(ledgerOnly("green"))
    expect(present(pushed.red).remote).toEqual(ledgerOnly("red"))
    expect(outcomes.red.push).toMatch(/^[0-9a-f]{7,}\.\.[0-9a-f]{7,}$/)
    expect(logs.some((line) => line.endsWith(`ledger push: ${outcomes.red.push}`))).toBe(true)
  })

  it("a run that posts a heartbeat leaves the remote's mutation-ledger equal to the local one", () => {
    expect(outcomes.again.results[0].heartbeat).toBe(present(pushed.again).local)
    expect(outcomes.again.push).toMatch(/^[0-9a-f]{7,}\.\.[0-9a-f]{7,}$/)
    expect(present(pushed.again).remote).toEqual(ledgerOnly("again"))
    expect(present(pushed.nextDay).remote).toEqual(ledgerOnly("nextDay"))
  })

  it("a second run with nothing new logs up to date", () => {
    expect(outcomes.sameDay.push).toBe("up to date")
    expect(pushed.sameDay).toEqual(pushed.again)
    expect(outcomes.staleAgain.push).toBe("up to date")
    expect(logs.filter((line) => line.endsWith("ledger push: up to date")).length).toBeGreaterThanOrEqual(2)
  })

  it("a failed package still pushes what the run wrote (a filing request)", () => {
    expect(outcomes.staleFail.results[0]).toMatchObject({ outcome: "failed", request: expect.any(String) })
    expect(outcomes.staleFail.push).toMatch(/^[0-9a-f]{7,}\.\.[0-9a-f]{7,}$/)
    expect(present(pushed.staleFail).remote).toEqual(ledgerOnly("staleFail"))
    const request = JSON.parse(git(origins.get(root) as string, "show", `${LEDGER_REF}:${outcomes.staleFail.results[0].request}/request.json`))
    expect(request).toMatchObject({ kind: "stale", package: "demo", commit: C3 })
    expect(outcomes.freshFail.push).toBe("up to date")
  })

  it("the remote never receives main or any ref but mutation-ledger", () => {
    for (const name of Object.keys(pushed)) expect(present(pushed[name]).remote).toEqual(ledgerOnly(name))
    expect(Object.keys(pushed)).toEqual(["green", "again", "sameDay", "nextDay", "red", "freshFail", "staleFail", "staleAgain", "killed"])
  })

  it("a remote mutation-ledger that diverged is not overwritten: the run fails with ledger push failed and the remote ref is unchanged", async () => {
    const remote = bareRepo()
    git(root, "push", "-q", remote, `${LEDGER_REF}:${LEDGER_REF}`)
    // A commit on the remote ledger that the local one lacks.
    const tree = git(remote, "rev-parse", `${LEDGER_REF}^{tree}`)
    const foreign = outputOf("git", ["commit-tree", tree, "-p", LEDGER_REF, "-m", "written elsewhere"], { cwd: remote, env: { ...GIT_ENV, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } }).trim()
    git(remote, "update-ref", LEDGER_REF, foreign)
    const lines: string[] = []
    const outcome = await passOf(runOnce({ repo: root, stateDir, packages: ["demo"], stages: stages({ cold: () => Promise.reject(new Error("boom")) }), slot: quiet, log: (line: string) => lines.push(line), now: day("2026-02-16"), env: { ...RUN_ENV, TSL_LEDGER_REMOTE: remote } }))
    expect(outcome.push).toBeUndefined()
    expect(outcome.pushError).toMatch(/^git push .*: refs\/heads\/mutation-ledger \[rejected\]/)
    expect(lines.filter((line) => line.includes("ledger push"))).toEqual([expect.stringContaining(`ledger push failed: ${outcome.pushError}`)])
    expect(remoteRefs(remote)).toEqual([`${LEDGER_REF} ${foreign}`])
    // The CLI exit status of such a run.
    const io = { stdout: { write: () => true }, stderr: { write: () => true } }
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-runner-cli-"))
    const saved = process.env.TMPDIR
    try {
      expect(await main(["run", "--state-dir", dir, "--repo", root], io as Json, async () => outcome)).toBe(1)
    } finally {
      if (saved === undefined) delete process.env.TMPDIR
      else process.env.TMPDIR = saved
      rmSync(dir, { recursive: true, force: true })
    }
    // pushLedger itself: refused, never forced.
    expect(() => pushLedger(root, remote, RUN_ENV)).toThrow(/\[rejected\]/)
    expect(remoteRefs(remote)).toEqual([`${LEDGER_REF} ${foreign}`])
  })

  it("TSL_LEDGER_PUSH=0 pushes nothing (logged as disabled)", async () => {
    const remote = bareRepo()
    const lines: string[] = []
    const outcome = await passOf(runOnce({ repo: root, stateDir, packages: ["demo"], stages: stages({ cold: () => Promise.reject(new Error("boom")) }), slot: quiet, log: (line: string) => lines.push(line), now: day("2026-02-16"), env: { ...RUN_ENV, TSL_LEDGER_PUSH: "0", TSL_LEDGER_REMOTE: remote } }))
    expect(outcome.push).toBe("disabled")
    expect(lines.filter((line) => line.includes("ledger push"))).toEqual([expect.stringMatching(/ledger push: disabled$/)])
    expect(remoteRefs(remote)).toEqual([])
  })

  it("TSL_LEDGER_REMOTE names the remote; an unreachable one fails without prompting", async () => {
    const remote = bareRepo()
    const outcome = await passOf(runOnce({ repo: root, stateDir, packages: ["demo"], stages: stages({ cold: () => Promise.reject(new Error("boom")) }), slot: quiet, log: () => {}, now: day("2026-02-16"), env: { ...RUN_ENV, TSL_LEDGER_REMOTE: remote } }))
    expect(outcome.push).toBe(`(none)..${git(root, "rev-parse", LEDGER_REF).slice(0, 12)}`)
    expect(remoteRefs(remote)).toEqual([`${LEDGER_REF} ${git(root, "rev-parse", LEDGER_REF)}`])
    const gone = path.join(tmpdir(), "tsl-runner-no-such-remote", "x.git")
    expect(() => pushLedger(root, gone, RUN_ENV)).toThrow(/^git push .*does not appear to be a git repository/)
  })

  it("the push never prompts: GIT_TERMINAL_PROMPT=0, and ssh in batch mode unless the environment names its own ssh", () => {
    // A fake ssh first on PATH records its argv and the prompt setting and fails: no network.
    const bin = mkdtempSync(path.join(tmpdir(), "tsl-runner-ssh-"))
    try {
      const record = path.join(bin, "calls")
      writeFileSync(path.join(bin, "ssh"), `#!/bin/sh\necho "$GIT_TERMINAL_PROMPT $*" >> "${record}"\nexit 255\n`, { mode: 0o755 })
      writeFileSync(path.join(bin, "own-ssh"), `#!/bin/sh\necho "own $GIT_TERMINAL_PROMPT $*" >> "${record}"\nexit 255\n`, { mode: 0o755 })
      const { GIT_SSH_COMMAND: _command, GIT_SSH: _ssh, ...base } = RUN_ENV
      const env = { ...base, PATH: `${bin}:${process.env.PATH}`, GIT_TERMINAL_PROMPT: "1" }
      expect(() => pushLedger(root, "ssh://git@example.invalid/x.git", env)).toThrow(/^git push ssh:\/\/git@example\.invalid\/x\.git: /)
      expect(() => pushLedger(root, "ssh://git@example.invalid/x.git", { ...env, GIT_SSH_COMMAND: path.join(bin, "own-ssh") })).toThrow()
      // git may first probe the ssh variant (`ssh -G <host>`); the connection attempts are the ones that name the repository.
      const calls = readFileSync(record, "utf8").trim().split("\n").filter((line) => line.includes("x.git"))
      expect(calls).toHaveLength(2)
      expect(calls[0]).toMatch(/^0 -o BatchMode=yes .*git@example\.invalid/)
      expect(calls[1]).toMatch(/^own 0 .*git@example\.invalid/)
      expect(calls[1]).not.toContain("BatchMode")
    } finally {
      rmSync(bin, { recursive: true, force: true })
    }
  })

  it("an own GIT_SSH (GIT_SSH_COMMAND unset) replaces the batch-mode default too: git runs it, never the default ssh", () => {
    // Kills the GIT_SSH half of the default's condition: were GIT_SSH ignored, the default GIT_SSH_COMMAND would win
    // over it (git prefers GIT_SSH_COMMAND) and the PATH ssh would run with BatchMode.
    const bin = mkdtempSync(path.join(tmpdir(), "tsl-runner-ssh-"))
    try {
      const record = path.join(bin, "calls")
      writeFileSync(path.join(bin, "ssh"), `#!/bin/sh\necho "default $*" >> "${record}"\nexit 255\n`, { mode: 0o755 })
      writeFileSync(path.join(bin, "own-ssh"), `#!/bin/sh\necho "own $GIT_TERMINAL_PROMPT $*" >> "${record}"\nexit 255\n`, { mode: 0o755 })
      const { GIT_SSH_COMMAND: _command, GIT_SSH: _ssh, ...base } = RUN_ENV
      const env = { ...base, PATH: `${bin}:${process.env.PATH}`, GIT_SSH: path.join(bin, "own-ssh") }
      expect(() => pushLedger(root, "ssh://git@example.invalid/x.git", env)).toThrow(/^git push ssh:\/\/git@example\.invalid\/x\.git: /)
      const calls = readFileSync(record, "utf8").trim().split("\n").filter((line) => line.includes("x.git"))
      expect(calls).toHaveLength(1)
      expect(calls[0]).toMatch(/^own 0 .*git@example\.invalid/)
      expect(calls[0]).not.toContain("BatchMode")
    } finally {
      rmSync(bin, { recursive: true, force: true })
    }
  })

  it("the default ssh command carries ssh's own connect and keep-alive bounds", () => {
    const bin = mkdtempSync(path.join(tmpdir(), "tsl-runner-ssh-"))
    try {
      const record = path.join(bin, "calls")
      writeFileSync(path.join(bin, "ssh"), `#!/bin/sh\necho "$*" >> "${record}"\nexit 255\n`, { mode: 0o755 })
      const { GIT_SSH_COMMAND: _command, GIT_SSH: _ssh, ...base } = RUN_ENV
      expect(() => pushLedger(root, "ssh://git@example.invalid/x.git", { ...base, PATH: `${bin}:${process.env.PATH}` })).toThrow()
      const call = readFileSync(record, "utf8").trim().split("\n").find((line) => line.includes("x.git"))
      expect(LEDGER_SSH_OPTIONS).toEqual(["BatchMode=yes", "ConnectTimeout=30", "ServerAliveInterval=15", "ServerAliveCountMax=4"])
      expect(call).toMatch(/^-o BatchMode=yes -o ConnectTimeout=30 -o ServerAliveInterval=15 -o ServerAliveCountMax=4 .*git@example\.invalid/)
    } finally {
      rmSync(bin, { recursive: true, force: true })
    }
  })

  it("the push's time bound: TSL_LEDGER_PUSH_TIMEOUT seconds, default 300; any other value is refused", () => {
    expect(LEDGER_PUSH_TIMEOUT_S).toBe(300)
    expect(pushTimeoutMs({})).toBe(300_000)
    expect(pushTimeoutMs({ TSL_LEDGER_PUSH_TIMEOUT: "" })).toBe(300_000)
    expect(pushTimeoutMs({ TSL_LEDGER_PUSH_TIMEOUT: "2" })).toBe(2000)
    expect(pushTimeoutMs({ TSL_LEDGER_PUSH_TIMEOUT: "0.5" })).toBe(500)
    for (const bad of ["0", "-1", "abc", "1e3", "0x10", "."]) expect(() => pushTimeoutMs({ TSL_LEDGER_PUSH_TIMEOUT: bad })).toThrow(/^TSL_LEDGER_PUSH_TIMEOUT must be a positive number of seconds/)
  })

  it("a push that hangs is cut off within the bound, its ssh killed with it; the run exits 1 with the lock and the worktree released", async () => {
    // A fake ssh that records its pid and sleeps far past the bound while holding git's stderr: no network.
    const bin = mkdtempSync(path.join(tmpdir(), "tsl-runner-ssh-"))
    try {
      const pids = path.join(bin, "pids")
      writeFileSync(path.join(bin, "hang-ssh"), `#!/bin/sh\necho $$ >> "${pids}"\nexec sleep 120\n`, { mode: 0o755 })
      const env = { ...RUN_ENV, GIT_SSH_COMMAND: path.join(bin, "hang-ssh"), TSL_LEDGER_REMOTE: "ssh://git@example.invalid/x.git", TSL_LEDGER_PUSH_TIMEOUT: "1" }
      const lines: string[] = []
      const started = Date.now()
      const outcome = await passOf(runOnce({ repo: root, stateDir, packages: ["demo"], stages: stages({ cold: () => Promise.reject(new Error("boom")) }), slot: quiet, log: (line: string) => lines.push(line), now: day("2026-02-16"), env }))
      const elapsed = Date.now() - started
      expect(outcome.push).toBeUndefined()
      expect(outcome.pushError).toBe("git push ssh://git@example.invalid/x.git: timed out after 1 s (TSL_LEDGER_PUSH_TIMEOUT)")
      expect(lines.filter((line) => line.includes("ledger push"))).toEqual([expect.stringContaining(`ledger push failed: ${outcome.pushError}`)])
      // The whole run (a failing cold stage, the push, the worktree removal) ends well before the fake ssh's 120 s.
      expect(elapsed).toBeLessThan(30_000)
      // Every ssh git started is gone: the bound killed git's process group, not git alone.
      const sshPids = readFileSync(pids, "utf8").trim().split("\n").map(Number)
      expect(sshPids.length).toBeGreaterThanOrEqual(1)
      for (const pid of sshPids) expect(() => process.kill(pid, 0)).toThrow(/ESRCH/)
      expect(readdirSync(path.join(stateDir, "worktrees"))).toEqual([])
      expect(lockHolder(stateDir)).toBeNull()
      const io = { stdout: { write: () => true }, stderr: { write: () => true } }
      const dir = mkdtempSync(path.join(tmpdir(), "tsl-runner-cli-"))
      const saved = process.env.TMPDIR
      try {
        expect(await main(["run", "--state-dir", dir, "--repo", root], io as Json, async () => outcome)).toBe(1)
      } finally {
        if (saved === undefined) delete process.env.TMPDIR
        else process.env.TMPDIR = saved
        rmSync(dir, { recursive: true, force: true })
      }
      // An invalid bound is a push failure too, never a silent default.
      const invalid = await passOf(runOnce({ repo: root, stateDir, packages: ["demo"], stages: stages({ cold: () => Promise.reject(new Error("boom")) }), slot: quiet, log: () => {}, now: day("2026-02-16"), env: { ...env, TSL_LEDGER_PUSH_TIMEOUT: "soon" } }))
      expect(invalid.pushError).toBe('TSL_LEDGER_PUSH_TIMEOUT must be a positive number of seconds, not "soon"')
    } finally {
      rmSync(bin, { recursive: true, force: true })
    }
  })

  it("the push stage is called once, after the package loop, with the repository, the remote and the environment", async () => {
    const order: string[] = []
    const env = { ...RUN_ENV, TSL_LEDGER_REMOTE: "elsewhere" }
    const outcome = await passOf(runOnce({
      repo: root,
      stateDir,
      packages: ["demo"],
      stages: stages({ cold: () => (order.push("cold"), Promise.reject(new Error("boom"))), push: (repo: string, remote: string, seen: Json) => (order.push(`push ${repo === root} ${remote} ${seen === env}`), "a..b") }),
      slot: quiet,
      log: () => {},
      now: day("2026-02-16"),
      env,
    }))
    expect(order).toEqual(["cold", "push true elsewhere true"])
    expect(outcome.push).toBe("a..b")
    const thrown = await passOf(runOnce({ repo: root, stateDir, packages: ["demo"], stages: stages({ cold: () => Promise.reject(new Error("boom")), push: () => { throw new Error("no access\ndetail") } }), slot: quiet, log: () => {}, now: day("2026-02-16"), env: RUN_ENV }))
    expect(thrown.pushError).toBe("no access")
    expect(readdirSync(path.join(stateDir, "worktrees"))).toEqual([])
    expect(lockHolder(stateDir)).toBeNull()
  })
})

describe("an ignoreStatic package (translate's Phase A) is attested through the audit profile's Phases A, B and C", () => {
  // The fixture's Stryker config sets ignoreStatic in Phase A only, as the profile table does for translate
  // (ignoreStaticOf: TSL_STRYKER_PHASE, default A). limits.ts adds an only-static mutant (`+ 1` in LIMIT's initialiser,
  // run at module load and by no test) and hybrid ones (scale's body: run at load for LIMIT and by a test).
  const FIXTURE_FILES = {
    "stryker.config.mjs": readFileSync(path.join(FIXTURE, "stryker.config.mjs"), "utf8").replace(
      "  coverageAnalysis:",
      '  ignoreStatic: (process.env.TSL_STRYKER_PHASE || "A") === "A",\n  coverageAnalysis:',
    ),
    "packages/demo/src/limits.ts": "export function scale(value: number): number {\n  return value * 2\n}\n\nexport const LIMIT = scale(5) + 1\n",
    "packages/demo/test/limits.spec.ts": 'import { expect, it } from "vitest"\nimport { LIMIT, scale } from "../src/limits.ts"\n\nit("scales", () => expect(scale(3)).toBe(6))\nit("limits", () => expect(LIMIT).toBe(11))\n',
  }
  let staticRoot: string
  let staticState: string
  let allKeys: string[]
  let outcome: Json
  let evidence: Json
  let attestation: Json
  const ran = { cold: 0, seeded: 0 }

  beforeAll(async () => {
    staticRoot = fixtureRepo(FIXTURE_FILES)
    staticState = mkdtempSync(path.join(tmpdir(), "tsl-runner-static-"))
    // The enumeration stand-in: every key of a full-activation run at the same source (Phase B's setting).
    allKeys = reportKeys((await coldRun({ root: staticRoot, id: "keys", env: { TSL_STRYKER_PHASE: "B" } })).report).sort()
    const [cold, seeded] = [calls.cold, calls.seeded]
    outcome = await runOnce({
      repo: staticRoot,
      stateDir: staticState,
      packages: ["demo"],
      stages: stages({ enumerate: (pkg: string) => ({ format: "tsl-mutation-plan/1", package: pkg, files: { all: { mutants: allKeys.map((key) => ({ key })) } } }) }),
      slot: quiet,
      log: () => {},
      now: day("2026-03-01"),
      env: RUN_ENV,
    })
    Object.assign(ran, { cold: calls.cold - cold, seeded: calls.seeded - seeded })
    const dir = outcome.results[0]?.dir
    if (dir !== undefined) {
      attestation = readAttestation(staticRoot, dir)
      evidence = JSON.parse(gunzipSync(execFileSync("git", ["show", `${LEDGER_REF}:${dir}/evidence.json.gz`], { cwd: staticRoot, env: GIT_ENV, timeout: LIMIT_MS, killSignal: "SIGKILL" })).toString("utf8"))
    }
  }, 300_000)

  afterAll(() => {
    if (staticRoot !== undefined) rmSync(staticRoot, { recursive: true, force: true })
    if (staticState !== undefined) rmSync(staticState, { recursive: true, force: true })
  })

  it("attests it (green), not skips it: one Phase A cold run and two seeded runs, B and C", () => {
    expect(outcome.results).toEqual([expect.objectContaining({ package: "demo", outcome: "attested", verdict: "green" })])
    expect(ran).toEqual({ cold: 1, seeded: 2 })
    expect(attestation.integrity).toEqual([])
    expect(attestation.result.verdict).toBe("green")
  })

  it("the evidence carries the phase runs in order, each recording its phase; only Phase A set ignoreStatic", () => {
    expect(evidence.profile).toBe("audit")
    expect(evidence.runs.map((run: Json) => [run.id, run.phase, run.kind, run.report.config.ignoreStatic])).toEqual([
      ["phase-A", "A", "cold", true],
      ["phase-B", "B", "seeded", false],
      ["phase-C", "C", "seeded", false],
    ])
    // Phase B re-measures exactly Phase A's only-static mutants, Phase C its hybrid Killed or Timeout ones (auditTargets).
    const targets = auditTargets(evidence.runs[0].report)
    expect(targets.B).toEqual([expect.stringContaining('ArithmeticOperator "scale(5) - 1"')])
    expect(targets.C.length).toBeGreaterThan(0)
    expect(targets.C.every((key: string) => key.startsWith("packages/demo/src/limits.ts:"))).toBe(true)
    expect([evidence.runs[1].targets, evidence.runs[2].targets]).toEqual([targets.B, targets.C])
  })

  it("its manifest records the phases of the runs and of the results; nothing stays Ignored for ignoreStatic", () => {
    const { manifest } = attestation
    expect(manifest.provenance).toEqual([
      { id: "phase-A", kind: "cold" },
      expect.objectContaining({ id: "phase-B", kind: "seeded", seedFrom: ["phase-A"], targets: evidence.runs[1].targets.length }),
      expect.objectContaining({ id: "phase-C", kind: "seeded", seedFrom: ["phase-A", "phase-B"], targets: evidence.runs[2].targets.length }),
    ])
    expect(manifest.phases.runs).toEqual([
      { id: "phase-A", phase: "A" },
      { id: "phase-B", phase: "B" },
      { id: "phase-C", phase: "C" },
    ])
    expect(manifest.phases.keys.B).toEqual(expect.arrayContaining(evidence.runs[1].targets))
    expect(manifest.phases.keys.C).toEqual(expect.arrayContaining(evidence.runs[2].targets))
    expect(Object.values(manifest.phases.results).reduce((a: number, b: Json) => a + b, 0)).toBe(allKeys.length)
    const merged = Object.values(attestation.result.merged.files).flatMap((slot: Json) => slot.mutants)
    expect(merged.filter((m: Json) => m.statusReason === STATIC_REASON)).toEqual([])
  })

  it("check-step 66 verifies the attestation", () => {
    const out: string[] = []
    expect(runStep({ root: staticRoot, log: (line: string) => out.push(line), error: (line: string) => out.push(line) })).toBe(0)
    expect(out.find((line) => line.startsWith("mutation attestation: demo:"))).toMatch(/^mutation attestation: demo: >= 80 attested at /)
  })
})

describe("filing requests", () => {
  it("a red attestation appends a filing request with its survivors file to the ledger", () => {
    const [result] = outcomes.red.results
    expect(result).toMatchObject({ package: "demo", outcome: "attested", verdict: "red" })
    expect(result.strict).toBeLessThan(80)
    expect(result.request).toBe(requestDir("demo", "red", C2, result.dir.split("/")[3]))
    const request = JSON.parse(git(root, "show", `${LEDGER_REF}:${result.request}/request.json`))
    expect(request).toMatchObject({ format: REQUEST_FORMAT, kind: "red", package: "demo", commit: C2, date: "2026-01-02", attestation: result.dir, survivors: `${result.request}/survivors.json` })
    expect(request.score.strict).toBe(result.strict)
    const survivors = JSON.parse(git(root, "show", `${LEDGER_REF}:${request.survivors}`))
    const { result: verified } = readAttestation(root, result.dir)
    expect(survivors.length).toBe(present(present(verified).score).counts.total - present(present(verified).score).counts.detected)
    expect(survivors.length).toBeGreaterThan(0)
    expect(survivors.every((s: Json) => s.status !== "Killed")).toBe(true)
  })

  it("a run that cannot attest files nothing while the latest attestation is fresh", () => {
    expect(outcomes.freshFail.results).toEqual([{ package: "demo", outcome: "failed", error: "Stryker failed (boom)" }])
  })

  it("a run that cannot attest files one stale request per stale attestation", () => {
    const [result] = outcomes.staleFail.results
    expect(result.outcome).toBe("failed")
    const latest = latestAttestations(root).get("demo")
    expect(result.request).toBe(requestDir("demo", "stale", C2, latest.dir.split("/")[3]))
    expect(outcomes.staleAgain.results[0].request).toBeUndefined()
    const stale = filingRequests(root).filter(({ request }: Json) => request.kind === "stale")
    expect(stale).toHaveLength(1)
    expect(present(stale[0]).request).toMatchObject({ kind: "stale", package: "demo", commit: C3, attestation: latest.dir, survivors: null })
    expect(present(stale[0]).request.reason).toMatch(/44 days old .*boom/)
  })

  it("an attestation exactly STALE_DAYS old is not stale; one day older is", () => {
    const latest = latestAttestations(root).get("demo")
    const { manifest } = readAttestation(root, latest.dir)
    const daysAfter = (days: number) => new Date(Date.parse(`${manifest.date}T12:00:00Z`) + days * 86_400_000)
    expect(ageInDays(manifest.date, daysAfter(STALE_DAYS))).toBe(STALE_DAYS)
    expect(staleRequest(root, "demo", C3, "no run", daysAfter(STALE_DAYS))).toBeNull()
    const stale = present(staleRequest(root, "demo", C3, "no run", daysAfter(STALE_DAYS + 1)))
    expect(stale).toMatchObject({ dir: requestDir("demo", "stale", manifest.commit, manifest.inputHash), request: { format: REQUEST_FORMAT, kind: "stale", package: "demo", commit: C3, attestation: latest.dir } })
    expect(stale.request.reason).toMatch(new RegExp(`is ${STALE_DAYS + 1} days old .*no run$`))
  })

  it("a package that was never attested files no stale request when its run fails", async () => {
    const result = await attestPackage({ root, pkg: "never", commit: C3, stages: stages({ cold: () => Promise.reject(new Error("no run")) }), slot: quiet, now: day("2027-01-01") })
    expect(result).toEqual({ package: "never", outcome: "failed", error: "no run" })
  })

  it("status lists the latest attestation and the requests; check-step 66 reports the red attestation", () => {
    const lines = statusLines({ repo: root, stateDir })
    expect(lines[0]).toBe("runner: idle")
    expect(lines.filter((line: string) => line.startsWith("filing request: "))).toHaveLength(2)
    const out: string[] = []
    expect(runStep({ root, log: (line: string) => out.push(line), error: (line: string) => out.push(line) })).toBe(0)
    expect(out.find((line) => line.startsWith("mutation attestation: demo:"))).toMatch(/red \(below 80\) at /)
  })
})

describe("load back-off (PROTOCOL §14)", () => {
  it("waits while the load is above 24 or 2 Stryker runs are on the machine, and never gives up", async () => {
    const loads = [30, 24.5, 10, 10, 10, 3]
    const running = [3, 2, 1]
    let slept = 0
    const samples = await waitForSlot({ sampleLoad: () => loads.shift() as number, countRunning: () => running.shift() as number, sleep: async () => void slept++ })
    expect(samples).toEqual([
      { load: 30, running: null },
      { load: 24.5, running: null },
      { load: 10, running: 3 },
      { load: 10, running: 2 },
      { load: 10, running: 1 },
    ])
    expect(slept).toBe(4)
  })

  it("admits a run at exactly the limit with 1 run on the machine", async () => {
    expect(await waitForSlot({ sampleLoad: () => 24, countRunning: () => 1, sleep: async () => expect.unreachable() })).toEqual([{ load: 24, running: 1 }])
  })

  it("the default cap is 2 (PROTOCOL §14, 2026-12-14): waits while 2 runs are live and admits at 1 (T-P4-26)", async () => {
    expect(STRYKER_CAP).toBe(2)
    const running = [2, 2, 1]
    const logged: string[] = []
    let slept = 0
    const samples = await waitForSlot({ sampleLoad: () => 5, countRunning: () => running.shift() as number, sleep: async () => void slept++, log: (line: string) => void logged.push(line) })
    expect(samples).toEqual([
      { load: 5, running: 2 },
      { load: 5, running: 2 },
      { load: 5, running: 1 },
    ])
    expect(slept).toBe(2)
    expect(logged).toEqual([
      "backing off: 1-minute load 5, 2 Stryker run(s) (limit 24, cap 2)",
      "backing off: 1-minute load 5, 2 Stryker run(s) (limit 24, cap 2)",
    ])
  })

  it("counts Stryker runs, not the shells that wrap them or the workers they start", () => {
    const table = [
      { pid: 10, ppid: 1, argv: ["/usr/bin/bash", "-c", "(exec -a \"exec stryker run T-1 $1\" node run.mjs)"] },
      { pid: 11, ppid: 10, argv: ["exec stryker run T-1 phase", "--id", "x"] },
      { pid: 12, ppid: 11, argv: ["/usr/bin/node", "/w/scripts/mutation-ledger.mjs", "--worker", "seeded", "c.mjs"] },
      { pid: 20, ppid: 1, argv: ["/usr/bin/node", "/w/node_modules/.bin/../@stryker-mutator/core/bin/stryker.js", "run", "stryker.config.mjs"] },
      { pid: 21, ppid: 20, argv: ["/usr/bin/node", "/w/node_modules/@stryker-mutator/core/dist/src/child-proxy/child-process-proxy-worker.js"] },
      { pid: 30, ppid: 1, argv: ["/usr/bin/node", "/r/scripts/mutation-runner.mjs", "run"] },
      { pid: 31, ppid: 30, argv: ["/usr/bin/node", "/r/scripts/mutation-enumerate.mjs", "--worker", "/tmp/plan.json"] },
      { pid: 40, ppid: 1, argv: ["pgrep", "-fc", "exec stryker run"] },
      { pid: 41, ppid: 1, argv: ["/usr/bin/node", "/r/scripts/mutation-ledger.mjs", "verify", "e.json"] },
      { pid: 42, ppid: 1, argv: ["/usr/bin/node", "/w/node_modules/@stryker-mutator/core/bin/stryker.js", "--version"] },
    ]
    expect(table.map(({ argv }) => isStrykerProcess(argv))).toEqual([false, true, true, true, false, false, true, false, false, false])
    expect(strykerRunning(table)).toBe(3)
    expect(strykerRunning(table.filter(({ pid }) => pid !== 11))).toBe(3)
    expect(strykerRunning([])).toBe(0)
    expect(isStrykerProcess([])).toBe(false)
  })

  it("attestPackage waits for a slot before the enumeration, before each audit phase run (A, B, C) and before attest, each at its own admitting load's concurrency", async () => {
    // Enumeration: load 30 (sleep), load 21 with 3 Stryker runs (sleep), load 21 with 0 runs (admits it).
    // Phase A: load 26 (sleep), load 15 (admits the cold run at concurrencyFor(15) = 3, not the enumeration's 1).
    // Phase B: load 21 with 3 Stryker runs (sleep), load 12 (concurrency 4). Phase C: load 25 (sleep), load 18 (2).
    // Attest (the re-confirmation run is a Stryker run too): load 20 (1).
    const loads = [30, 21, 21, 26, 15, 21, 12, 25, 18, 20]
    const running = [3, 0, 0, 3, 0, 0, 0]
    const events: string[] = []
    const slot = { sampleLoad: () => loads.shift() as number, countRunning: () => running.shift() as number, sleep: async () => void events.push("sleep") }
    const envOf = (options: Json) => `${options.env.TSL_STRYKER_PACKAGE} ${options.env.TSL_STRYKER_PHASE} ${options.env.TSL_STRYKER_CONCURRENCY}`
    const result = await attestPackage({
      root,
      pkg: "never",
      commit: C3,
      slot,
      stages: {
        enumerate: async () => (events.push("enumerate"), { format: "tsl-mutation-plan/1", package: "never", files: {} }),
        // The fake audit: Phase A, then B and C, through the run functions the runner hands it (auditRuns's contract).
        audit: async (options: Json) => {
          events.push(`audit ${options.root === root} ${options.env.TSL_STRYKER_PACKAGE}`)
          const runs = [{ ...(await options.cold({ id: "phase-A", env: { ...options.env, TSL_STRYKER_PHASE: "A" } })), phase: "A" }]
          for (const phase of ["B", "C"]) runs.push({ ...(await options.seeded({ seed: phase }, [`${phase}1`], { id: `phase-${phase}`, seedFrom: runs.map((run) => run.id), env: { ...options.env, TSL_STRYKER_PHASE: phase } })), phase })
          return runs
        },
        cold: async (options: Json) => (events.push(`cold ${options.id} ${envOf(options)}`), { id: options.id, kind: "cold" }),
        seeded: async (seed: Json, targets: string[], options: Json) => (events.push(`seeded ${options.id} ${seed.seed} ${targets} ${options.seedFrom} ${envOf(options)}`), { id: options.id, kind: "seeded" }),
        attest: async (evidence: Json, options: Json) => (
          events.push(`attest ${evidence.profile} ${evidence.runs.map((run: Json) => `${run.id}:${run.phase}`)} ${options.env.TSL_STRYKER_PACKAGE} ${options.env.TSL_STRYKER_CONCURRENCY}`),
          { manifest: { verdict: "green", score: { strict: 100, standard: 100 } }, dir: "attestations/never/x" }
        ),
      } as Json,
      now: day("2026-03-01"),
    })
    expect(result).toEqual({ package: "never", outcome: "attested", verdict: "green", dir: "attestations/never/x", strict: 100 })
    expect(events).toEqual([
      "sleep",
      "sleep",
      "enumerate",
      "audit true never",
      "sleep",
      "cold phase-A never A 3",
      "sleep",
      "seeded phase-B B B1 phase-A never B 4",
      "sleep",
      "seeded phase-C C C1 phase-A,phase-B never C 2",
      "attest audit phase-A:A,phase-B:B,phase-C:C never 1",
    ])
    expect(loads).toEqual([])
    expect(running).toEqual([])
    expect([21, 15, 12, 18, 20].map((load) => concurrencyFor(load))).toEqual([1, 3, 4, 2, 1])
  })

  it("processTable reads the real /proc: this process, its parent and its argv", () => {
    const table = processTable()
    const self = table.find((entry) => entry.pid === process.pid)
    expect(self?.ppid).toBe(process.ppid)
    expect(self?.argv).toEqual(readFileSync("/proc/self/cmdline", "utf8").split("\0").filter((arg) => arg !== ""))
    expect(self?.argv[0]).toMatch(/node/)
    expect(table.some((entry) => entry.pid === process.ppid)).toBe(true)
  })

  it("lowers the cold run's concurrency as the load rises", () => {
    expect([0, 6, 6.5, 12, 12.5, 15, 18, 21, 24, Number.NaN, -1].map((load) => concurrencyFor(load))).toEqual([6, 6, 4, 4, 3, 3, 2, 1, 1, 1, 1])
  })
})

describe("the systemd --user units", () => {
  const unit = (name: string) => parseUnit(readFileSync(path.join(REPO, "scripts/mutation-runner", name), "utf8"))

  it("the service runs the runner once, at nice 19 and the idle I/O class, without a start timeout", () => {
    const { Service } = unit("tsl-mutation-runner.service")
    expect(present(Service).Type).toEqual(["oneshot"])
    expect(present(Service).Nice).toEqual(["19"])
    expect(present(Service).IOSchedulingClass).toEqual(["idle"])
    expect(present(Service).CPUSchedulingPolicy).toEqual(["batch"])
    expect(present(Service).TimeoutStartSec).toEqual(["infinity"])
    expect(present(Service).ExecStart).toEqual([`/bin/sh -c 'exec node "$TSL_REPO/scripts/mutation-runner.mjs" run'`])
  })

  it("the timer starts the service an hour after each run ends", () => {
    const { Timer, Install } = unit("tsl-mutation-runner.timer")
    expect(present(Timer).Unit).toEqual(["tsl-mutation-runner.service"])
    expect(present(Timer).OnUnitInactiveSec).toEqual(["1h"])
    expect(present(Install).WantedBy).toEqual(["timers.target"])
  })

  it("parseUnit keeps repeated keys and refuses a line outside a section", () => {
    expect(parseUnit("# c\n[A]\nK=1\nK = 2\n\n[B]\nX=a=b\n")).toEqual({ A: { K: ["1", "2"] }, B: { X: ["a=b"] } })
    expect(() => parseUnit("K=1\n")).toThrow(/not a unit-file line/)
    expect(() => parseUnit("[A]\nnot a line\n")).toThrow(/not a unit-file line/)
  })
})

describe("the runner lock, the state directory, the CLI", () => {
  it("one run at a time; a lock whose pid is dead is replaced", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-runner-lock-"))
    try {
      const release = takeLock(dir)
      expect(release).toBeTypeOf("function")
      expect(lockHolder(dir)).toMatchObject({ pid: process.pid, alive: true })
      expect(takeLock(dir)).toBeNull()
      release?.()
      expect(lockHolder(dir)).toBeNull()
      mkdirSync(path.join(dir, "runner.lock"))
      writeFileSync(path.join(dir, "runner.lock", "owner"), "2147483646 2026-01-01T00:00:00Z\n")
      expect(lockHolder(dir)).toMatchObject({ alive: false })
      const again = takeLock(dir)
      expect(again).toBeTypeOf("function")
      expect(lockHolder(dir)).toMatchObject({ pid: process.pid })
      again?.()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("a busy lock makes a run do nothing: no worktree, no ledger push", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-runner-busy-"))
    try {
      const release = takeLock(dir)
      const remote = bareRepo()
      const lines: string[] = []
      expect(await runOnce({ repo: root, stateDir: dir, packages: ["demo"], stages: stages(), slot: quiet, log: (line: string) => lines.push(line), env: { ...RUN_ENV, TSL_LEDGER_REMOTE: remote } })).toEqual({ busy: true })
      expect(existsSync(path.join(dir, "worktrees"))).toBe(false)
      expect(remoteRefs(remote)).toEqual([])
      expect(lines.filter((line) => line.includes("ledger push"))).toEqual([])
      release?.()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("pins refs/heads/main while HEAD is on another branch at another commit, and moves neither", async () => {
    const repo = fixtureRepo()
    const state = mkdtempSync(path.join(tmpdir(), "tsl-runner-pin-"))
    try {
      const mainSha = git(repo, "rev-parse", "refs/heads/main")
      git(repo, "switch", "-q", "-c", "other")
      writeFileSync(path.join(repo, "packages/demo/src/other.ts"), "export const two = 2\n")
      const otherSha = commitAll(repo, "on another branch")
      const pinned: string[] = []
      const lines: string[] = []
      const outcome = await passOf(runOnce({ repo, stateDir: state, packages: ["demo"], stages: stages({ audit: async (options: Json) => (pinned.push(git(options.root, "rev-parse", "HEAD")), Promise.reject(new Error("probe only"))) }), slot: quiet, log: (line: string) => lines.push(line), env: RUN_ENV }))
      expect(otherSha).not.toBe(mainSha)
      expect(outcome.commit).toBe(mainSha)
      // No ledger was ever written: the push has nothing to push, and that is not a failure (no other ref is pushed).
      expect(outcome.push).toBeNull()
      expect(outcome.pushError).toBeUndefined()
      expect(lines.filter((line) => line.includes("ledger push"))).toEqual([expect.stringMatching(/ledger push: no mutation-ledger branch to push$/)])
      expect(remoteRefs(origins.get(repo) as string)).toEqual([])
      expect(pinned).toEqual([mainSha])
      expect(git(repo, "symbolic-ref", "HEAD")).toBe("refs/heads/other")
      expect(git(repo, "rev-parse", "refs/heads/other")).toBe(otherSha)
      expect(git(repo, "rev-parse", "refs/heads/main")).toBe(mainSha)
      expect(git(repo, "status", "--porcelain")).toBe("")
    } finally {
      rmSync(repo, { recursive: true, force: true })
      rmSync(state, { recursive: true, force: true })
    }
  })

  it("run exits 1 when a package failed, the ledger push failed or the run threw, 0 when busy or every package was attested or skipped", async () => {
    const err: string[] = []
    const io = { stdout: { write: () => true }, stderr: { write: (text: string) => err.push(text) } }
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-runner-cli-"))
    const saved = process.env.TMPDIR
    const seen: Json[] = []
    const returning = (outcome: Json) => async (options: Json) => (seen.push(options), outcome)
    const cli = (run: Json) => main(["run", "--state-dir", dir, "--repo", root, "--packages", "tsir,front-core"], io as Json, run)
    try {
      expect(await cli(returning({ commit: "c", results: [{ package: "tsir", outcome: "attested" }, { package: "front", outcome: "failed", error: "x" }] }))).toBe(1)
      expect(await cli(returning({ commit: "c", results: [{ package: "tsir", outcome: "failed", error: "x" }] }))).toBe(1)
      expect(await cli(returning({ commit: "c", results: [{ package: "tsir", outcome: "attested" }, { package: "front", outcome: "skipped" }] }))).toBe(0)
      expect(await cli(returning({ busy: true }))).toBe(0)
      // The ledger push (T-P4-20): a failed push fails the run even when every package was attested or skipped.
      expect(await cli(returning({ commit: "c", results: [{ package: "tsir", outcome: "attested" }], pushError: "git push origin: refs/heads/mutation-ledger [rejected] (fetch first)" }))).toBe(1)
      expect(await cli(returning({ commit: "c", results: [{ package: "tsir", outcome: "attested" }], push: "up to date" }))).toBe(0)
      expect(await cli(async () => { throw new Error("no refs/heads/main") })).toBe(1)
      // The message, then the error's stack frames (T-P4-25).
      expect(err.join("")).toMatch(/^mutation-runner: no refs\/heads\/main\n(?: {4}at .+\n)+$/)
      expect(seen).toHaveLength(6)
      expect(seen[0]).toEqual({ repo: root, stateDir: dir, packages: ["tsir", "front-core"] })
    } finally {
      if (saved === undefined) delete process.env.TMPDIR
      else process.env.TMPDIR = saved
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("the state directory is outside the checkout", () => {
    expect(stateDirOf({ TSL_MUTATION_RUNNER_STATE: "/x/y" })).toBe("/x/y")
    expect(stateDirOf({ XDG_STATE_HOME: "/s" })).toBe("/s/tsl-mutation-runner")
    expect(stateDirOf({})).toMatch(/\/\.local\/state\/tsl-mutation-runner$/)
  })

  it("parses run and status and refuses the rest", () => {
    expect(parseArgs(["run", "--packages", "tsir,front-core"])).toEqual({ command: "run", packages: ["tsir", "front-core"] })
    expect(parseArgs(["run", "--packages", "translate,front-rest"])).toEqual({ command: "run", packages: ["translate", "front-rest"] })
    // D-16: front is attested only as front-core.
    expect(() => parseArgs(["run", "--packages", "tsir,front"])).toThrow("--packages: front is attested as front-core (a scoped attestation, D-16); front-rest is measured advisory")
    expect(parseArgs(["status", "--state-dir", "/tmp/s"])).toEqual({ command: "status", stateDir: "/tmp/s" })
    expect(() => parseArgs(["run", "--packages", "demo"])).toThrow(/not one of/)
    expect(() => parseArgs(["status", "--packages", "tsir"])).toThrow(/option of run/)
    expect(() => parseArgs(["go"])).toThrow(/unknown command/)
    expect(() => parseArgs(["run", "--x", "1"])).toThrow(/unknown argument/)
    expect(() => parseArgs(["run", "--packages"])).toThrow(/needs a value/)
  })

  it("the CLI prints the status, and refuses a bad command with exit 2", async () => {
    const out: string[] = []
    const err: string[] = []
    const io = { stdout: { write: (text: string) => out.push(text) }, stderr: { write: (text: string) => err.push(text) } }
    expect(await main(["status", "--repo", root, "--state-dir", stateDir], io as Json)).toBe(0)
    expect(out.join("")).toMatch(/^runner: idle\n/)
    expect(await main(["bogus"], io as Json)).toBe(2)
    expect(err.join("")).toMatch(/unknown command "bogus"\nusage: /)
  })

  it("ages and undetected mutants", () => {
    expect(ageInDays("2026-01-01", new Date("2026-01-08T23:00:00Z"))).toBe(STALE_DAYS)
    const merged = {
      files: {
        f: {
          mutants: [
            { id: "a", status: "Killed", killedBy: ["t@1:1\nx"] },
            { id: "b", status: "Survived" },
            { id: "c", status: "Timeout", statusReason: "Hit limit reached (1/1)" },
            { id: "d", status: "Timeout" },
            { id: "e", status: "Timeout" },
            { id: "g", status: "NoCoverage" },
            { id: "h", status: "Killed", killedBy: ["packages/front/test/scale-sweep.test.ts@1:1\nx"] },
          ],
        },
      },
    }
    const reconfirmation = { outcomes: [{ key: "d", reason: "time-based-timeout", detected: true, after: "Timeout" }] }
    expect(undetectedOf(merged, reconfirmation).map((m: Json) => m.key)).toEqual(["b", "e", "g", "h"])
    expect(undetectedOf(merged, null).map((m: Json) => m.key)).toEqual(["b", "d", "e", "g", "h"])
  })
})

describe("the saved Phase A (T-P4-25): a failure after Phase A keeps it, and the next run resumes at Phase B", () => {
  // In memory only: the runs are fakes built here, never Stryker (owner decision 2026-12-13: no mutation testing in CI).
  const FILE = "packages/demo/src/calc.ts"
  const location = (line: number) => ({ start: { line, column: 1 }, end: { line, column: 5 } })
  /** Translate's Phase A in miniature: ignoreStatic set, one only-static mutant (Phase B's target), one Killed. */
  const phaseARun = () => ({
    id: "phase-A",
    kind: "cold",
    scope: "full",
    dryRun: "green",
    phase: "A",
    sampledLoad: [1, 2],
    report: {
      schemaVersion: "2",
      config: { ignoreStatic: true, incremental: false, mutate: ["packages/demo/src/**/*.ts"] },
      framework: { name: "StrykerJS", version: "10.1.1" },
      files: {
        [FILE]: {
          language: "typescript",
          source: "export const x = 1\n",
          mutants: [
            { id: "1", mutatorName: "ArithmeticOperator", replacement: "-", location: location(1), status: "Ignored", statusReason: STATIC_REASON, static: true },
            { id: "2", mutatorName: "BlockStatement", replacement: "{}", location: location(2), status: "Killed", killedBy: ["0"], coveredBy: ["0"], static: false },
          ],
        },
      },
      testFiles: { [TEST_FILE]: { source: "", tests: [{ id: "0", name: "clamps", location: { start: { line: 1, column: 1 } } }] } },
    },
  })
  const seen = { cold: 0, seeded: [] as Json[], attested: [] as Json[] }
  const fakeStages = (seeded: (seed: Json, targets: string[], options: Json) => Promise<Json>) =>
    stages({
      enumerate: (pkg: string) => enumerationOf({ [FILE]: [] })(pkg),
      cold: async (options: Json) => {
        seen.cold++
        return { ...phaseARun(), id: options.id }
      },
      seeded: async (seed: Json, targets: string[], options: Json) => {
        seen.seeded.push({ seed, targets, options })
        return seeded(seed, targets, options)
      },
      attest: async (evidence: Json) => {
        seen.attested.push(evidence)
        return { dir: "attestations/demo/fake", manifest: { verdict: "green", score: { strict: 100, standard: 100 } } }
      },
    })
  const failingB = async () => {
    throw new RangeError("Invalid string length")
  }
  const passingB = async (_seed: Json, targets: string[], options: Json) => ({ id: options.id, kind: "seeded", scope: "full", dryRun: "green", seedFrom: options.seedFrom, targets, executed: targets, report: phaseARun().report })
  let state: string
  let commit: string
  const lines: string[] = []
  const attempt = (seeded: (seed: Json, targets: string[], options: Json) => Promise<Json>, at = commit) =>
    attestPackage({ root, pkg: "demo", commit: at, stages: fakeStages(seeded), slot: quiet, log: (line: string) => lines.push(line), now: day("2026-03-01"), stateDir: state })

  beforeAll(() => {
    state = mkdtempSync(path.join(tmpdir(), "tsl-runner-phase-a-"))
    // A commit never attested on the fixture ledger (C3 only ever failed), so attestPackage runs the audit.
    commit = C3
  })
  afterAll(() => rmSync(state, { recursive: true, force: true }))

  it("a Phase B failure keeps Phase A on disk, and the failure is logged with its stack", async () => {
    const result = await attempt(failingB)
    expect(result).toEqual({ package: "demo", outcome: "failed", error: "Invalid string length" })
    expect(seen.cold).toBe(1)
    const file = savedPhaseAFile(state, "demo", commit)
    expect(lines).toContain(`demo: phase-A: saved to ${file}`)
    const saved = readJsonFile(file)
    expect(saved).toMatchObject({ format: SAVED_PHASE_A_FORMAT, package: "demo", commit })
    expect(saved.run).toEqual(phaseARun())
    // The stack, not only the message: the error line, then the frames of the call that threw.
    const failure = lines.find((line) => line.startsWith("demo: error: Invalid string length")) as string
    expect(failure).toMatch(/^demo: error: Invalid string length\n {4}at .*failingB/)
  })

  it("the next run at the same package and commit resumes from it: no Phase A run, Phase B seeded from it", async () => {
    const result = await attempt(passingB)
    expect(result).toMatchObject({ package: "demo", outcome: "attested", verdict: "green" })
    expect(seen.cold).toBe(1)
    expect(lines.some((line) => line.startsWith(`demo: phase-A: resumed from the saved Phase A ${savedPhaseAFile(state, "demo", commit)}`))).toBe(true)
    const phaseB = seen.seeded.at(-1)
    expect(phaseB.options).toMatchObject({ id: "phase-B", seedFrom: ["phase-A"] })
    expect(phaseB.targets).toEqual(auditTargets(phaseARun().report).B)
    // The evidence carries the saved Phase A run as it was, then Phase B.
    const evidence = seen.attested.at(-1)
    expect(evidence.runs.map((run: Json) => run.id)).toEqual(["phase-A", "phase-B"])
    expect(evidence.runs[0]).toEqual(phaseARun())
  })

  it("the saved Phase A is removed once the package is attested", () => {
    expect(existsSync(savedPhaseAFile(state, "demo", commit))).toBe(false)
    expect(lines).toContain("demo: removed its saved Phase A: attested")
  })

  it("a saved Phase A that does not match (input hash, versions, phase) is refused, removed, and Phase A runs again", async () => {
    const versions = { node: process.version, stryker: JSON.parse(readFileSync(path.join(REPO, "node_modules/@stryker-mutator/core/package.json"), "utf8")).version }
    const base = { pkg: "demo", commit, versions, inputHash: "h" }
    savePhaseA(state, { ...base, run: phaseARun() })
    expect(loadPhaseA(state, { ...base, inputHash: "other" })).toEqual({ file: savedPhaseAFile(state, "demo", commit), refusal: "it is of input hash h, not other" })
    expect(loadPhaseA(state, { ...base, versions: { ...versions, stryker: "0" } })?.refusal).toMatch(/^it ran Stryker .* not Stryker 0 on Node/)
    expect(loadPhaseA(state, { ...base, versions: { ...versions, node: "v0" } })?.refusal).toMatch(/not Stryker .* on Node v0$/)
    expect(loadPhaseA(state, { ...base, pkg: "demo", commit: "f".repeat(40) })).toBeNull()
    expect(loadPhaseA(state, base)).toEqual({ file: savedPhaseAFile(state, "demo", commit), run: phaseARun() })
    savePhaseA(state, { ...base, run: { ...phaseARun(), dryRun: "not green (error)" } })
    expect(loadPhaseA(state, base)?.refusal).toBe('its dry run is "not green (error)", not green')
    writeFileSync(savedPhaseAFile(state, "demo", commit), "{ not json")
    expect(loadPhaseA(state, base)?.refusal).toMatch(/^it does not parse/)
    writeFileSync(savedPhaseAFile(state, "demo", commit), JSON.stringify({ format: "other" }))
    expect(loadPhaseA(state, base)?.refusal).toBe(`it is not a ${SAVED_PHASE_A_FORMAT} record`)
    writeFileSync(savedPhaseAFile(state, "demo", commit), JSON.stringify({ format: SAVED_PHASE_A_FORMAT, package: "tsir", commit }))
    expect(loadPhaseA(state, base)?.refusal).toBe(`it is of tsir at ${commit}, not demo at ${commit}`)
    // In a run: the saved input hash "h" is not the commit's, so it is refused and removed, and Phase A runs again.
    savePhaseA(state, { ...base, run: phaseARun() })
    const cold = seen.cold
    expect(await attempt(failingB)).toMatchObject({ outcome: "failed" })
    expect(seen.cold).toBe(cold + 1)
    expect(lines.some((line) => /^demo: phase-A: the saved Phase A .* cannot be resumed \(it is of input hash h, not [0-9a-f]{64}\); removed, Phase A runs again$/.test(line))).toBe(true)
    // The new Phase A replaced it.
    expect(readJsonFile(savedPhaseAFile(state, "demo", commit)).inputHash).toMatch(/^[0-9a-f]{64}$/)
  })

  it("a run removes every saved Phase A of a commit that is no longer main's, and keeps main's", async () => {
    const main = git(root, "rev-parse", "refs/heads/main")
    const versions = { node: process.version, stryker: "x" }
    savePhaseA(state, { pkg: "demo", commit: "f".repeat(40), inputHash: "h", versions, run: phaseARun() })
    savePhaseA(state, { pkg: "other", commit: main, inputHash: "h", versions, run: phaseARun() })
    expect(pruneSavedPhaseA(state, main)).toEqual([path.join(state, "phase-a", "demo", "f".repeat(40))])
    savePhaseA(state, { pkg: "demo", commit: "e".repeat(40), inputHash: "h", versions, run: phaseARun() })
    const runLines: string[] = []
    // No Stryker: the cold stage of this run fails at once.
    await runOnce({ repo: root, stateDir: state, packages: ["demo"], stages: stages({ cold: () => Promise.reject(new Error("no Stryker here")) }), slot: quiet, log: (line: string) => runLines.push(line), now: day("2026-03-01"), env: { ...RUN_ENV, TSL_LEDGER_PUSH: "0" } })
    expect(runLines.filter((line) => line.includes("saved Phase A of a commit"))).toEqual([expect.stringContaining(path.join(state, "phase-a", "demo", "e".repeat(40)))])
    expect(existsSync(savedPhaseAFile(state, "other", main))).toBe(true)
    expect(existsSync(path.join(state, "phase-a", "demo", "e".repeat(40)))).toBe(false)
  })

  it("a package skipped as already attested removes its saved Phase A", async () => {
    savePhaseA(state, { pkg: "demo", commit: C1, inputHash: "h", versions: {}, run: phaseARun() })
    const skipLines: string[] = []
    const result = await attestPackage({ root, pkg: "demo", commit: C1, stages: stages(), slot: quiet, log: (line: string) => skipLines.push(line), now: day("2026-03-02"), stateDir: state })
    expect(result.outcome).toBe("skipped")
    expect(skipLines).toContain("demo: removed its saved Phase A: already attested")
    expect(existsSync(path.join(state, "phase-a", "demo"))).toBe(false)
    // With nothing saved, nothing is removed and nothing logged.
    const again: string[] = []
    await attestPackage({ root, pkg: "demo", commit: C1, stages: stages(), slot: quiet, log: (line: string) => again.push(line), now: day("2026-03-02"), stateDir: state })
    expect(again.filter((line) => line.includes("saved Phase A"))).toEqual([])
  })

  it("a Phase A that cannot be saved still goes on to Phase B", async () => {
    const blocked = mkdtempSync(path.join(tmpdir(), "tsl-runner-phase-a-blocked-"))
    try {
      // phase-a is a file, so the save's mkdir fails.
      writeFileSync(path.join(blocked, "phase-a"), "")
      const before = seen.seeded.length
      const blockedLines: string[] = []
      const result = await attestPackage({ root, pkg: "demo", commit, stages: fakeStages(passingB), slot: quiet, log: (line: string) => blockedLines.push(line), now: day("2026-03-01"), stateDir: blocked })
      expect(result).toMatchObject({ outcome: "attested" })
      expect(seen.seeded.length).toBe(before + 1)
      expect(blockedLines.some((line) => /^demo: phase-A: could not be saved \(.+\); going on$/.test(line))).toBe(true)
    } finally {
      rmSync(blocked, { recursive: true, force: true })
    }
  })
})

describe("D-16 (T-P2-154): the runner's units are tsir, translate and front-core; front-rest is advisory and only in an idle slot", () => {
  // No Stryker run: every stage is a fake, the repository a throwaway one with front-core a.ts and front-rest b.ts.
  const A = "packages/front/src/a.ts"
  const B = "packages/front/src/b.ts"
  const dirs: string[] = []
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
  })
  const unitsRepo = (): { repo: string; state: string; commit: string } => {
    const repo = mkdtempSync(path.join(tmpdir(), "tsl-runner-d16-"))
    const state = mkdtempSync(path.join(tmpdir(), "tsl-runner-d16-state-"))
    dirs.push(repo, state)
    const files: Record<string, string> = {
      [A]: "export const a = true\n",
      [B]: "export const b = true\n",
      "packages/tsir/src/t.ts": "export const t = 1\n",
      "packages/translate/src/x.ts": "export const x = 1\n",
      ".plan/mutation-scope.json": JSON.stringify({ "front-core": [A], "front-rest": [B] }),
    }
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
      writeFileSync(path.join(repo, file), text)
    }
    git(repo, "init", "-q", "-b", "main")
    git(repo, "config", "user.name", "t")
    git(repo, "config", "user.email", "t@t")
    return { repo, state, commit: commitAll(repo, "units") }
  }
  /** Writes ledger manifests (git plumbing) for `entries` [[pkg, manifest extra]] at `commit`, dated `date`. */
  const ledgerOf = (repo: string, commit: string, entries: [string, Json][], date: string, extraFiles: Record<string, Json> = {}) => {
    const index = path.join(mkdtempSync(path.join(tmpdir(), "tsl-runner-d16-index-")), "index")
    dirs.push(path.dirname(index))
    const env = { ...process.env, GIT_INDEX_FILE: index }
    const run = (args: string[], input?: string) => outputOf("git", args, { cwd: repo, env, input }).trim()
    const versions = currentVersions(repo)
    const files: Record<string, Json> = { ...extraFiles }
    for (const [pkg, extra] of entries) {
      const hash = inputHash(repo, commit, pkg, versions)
      files[`attestations/${pkg}/${commit}/${hash}/manifest.json`] = { format: "tsl-mutation-attestation/1", package: pkg, commit, date, inputHash: hash, verdict: "green", score: { strict: 90, standard: 90 }, ...extra }
    }
    for (const [file, value] of Object.entries(files)) run(["update-index", "--add", "--cacheinfo", `100644,${run(["hash-object", "-w", "--stdin"], JSON.stringify(value))},${file}`])
    const tree = run(["write-tree"])
    run(["update-ref", LEDGER_REF, run(["commit-tree", tree, "-m", "ledger"])])
  }
  const CORE = { scope: { name: "front-core", files: [A] } }
  /** Fake stages recording what each unit ran. */
  const fakeStages = (seen: Json[]) => ({
    ...DEFAULT_STAGES,
    install: () => {},
    enumerate: (pkg: string, options: Json) => {
      seen.push({ stage: "enumerate", pkg, mutate: options.mutate })
      const files = options.mutate === undefined ? [] : options.mutate.split(",")
      return { format: "tsl-mutation-plan/1", package: pkg, files: Object.fromEntries(files.map((file: string) => [file, { mutants: [{ key: `${file}:1:18-1:22 BooleanLiteral "false"` }] }])) }
    },
    audit: (options: Json) => {
      seen.push({ stage: "audit", pkg: options.env.TSL_STRYKER_PACKAGE, scope: options.env[SCOPE_ENV] })
      return []
    },
    cold: (options: Json) => {
      seen.push({ stage: "cold", pkg: options.env.TSL_STRYKER_PACKAGE, scope: options.env[SCOPE_ENV] })
      const file = B
      return {
        dryRun: "green",
        report: { files: { [file]: { mutants: [{ id: "1", mutatorName: "BooleanLiteral", replacement: "false", location: { start: { line: 1, column: 18 }, end: { line: 1, column: 22 } }, status: "Killed" }] } } },
      }
    },
    attest: (evidence: Json) => {
      seen.push({ stage: "attest", pkg: evidence.package, scope: evidence.scope })
      return { manifest: { verdict: "green", score: { strict: 90 } }, dir: `attestations/${evidence.package}/x` }
    },
    heartbeat: () => null,
    push: () => "up to date",
  })
  const NOW = () => new Date("2026-12-14T12:00:00Z")

  it("the default run attests tsir, translate, then front-core, front over exactly the committed front-core list", async () => {
    const { repo, state } = unitsRepo()
    const seen: Json[] = []
    const outcome = await passOf(runOnce({ repo, stateDir: state, stages: fakeStages(seen), slot: quiet, log: () => {}, now: NOW, env: { TSL_LEDGER_PUSH: "0", TSL_RUNNER_ADVISORY: "1" } }))
    expect(outcome.results.map((result: Json) => [result.package, result.outcome])).toEqual([
      ["tsir", "attested"],
      ["translate", "attested"],
      ["front-core", "attested"],
    ])
    expect(seen.filter((entry) => entry.stage === "audit")).toEqual([
      { stage: "audit", pkg: "tsir", scope: undefined },
      { stage: "audit", pkg: "translate", scope: undefined },
      { stage: "audit", pkg: "front", scope: "front-core" },
    ])
    expect(seen.filter((entry) => entry.stage === "enumerate").map((entry) => entry.mutate)).toEqual([undefined, undefined, A])
    expect(seen.filter((entry) => entry.stage === "attest").map((entry) => entry.scope)).toEqual([undefined, undefined, { name: "front-core", files: [A] }])
    // Not idle (something was attested): front-rest is not measured.
    expect(seen.some((entry) => entry.stage === "cold")).toBe(false)
  })

  it("front-core is already attested only by a manifest recording the same committed list; a stale list re-attests", async () => {
    const { repo, state, commit } = unitsRepo()
    ledgerOf(repo, commit, [["tsir", {}], ["translate", {}], ["front", { scope: { name: "front-core", files: [A, B] } }]], "2026-12-14")
    const seen: Json[] = []
    const outcome = await passOf(runOnce({ repo, stateDir: state, stages: fakeStages(seen), slot: quiet, log: () => {}, now: NOW, env: { TSL_LEDGER_PUSH: "0" } }))
    expect(outcome.results.map((result: Json) => result.outcome)).toEqual(["skipped", "skipped", "attested"])
  })

  it("an idle run (every exit unit attested) measures front-rest only when TSL_RUNNER_ADVISORY=1, and posts a non-attestation summary", async () => {
    const { repo, state, commit } = unitsRepo()
    ledgerOf(repo, commit, [["tsir", {}], ["translate", {}], ["front", CORE]], "2026-12-14")
    const seen: Json[] = []
    const off = await passOf(runOnce({ repo, stateDir: state, stages: fakeStages(seen), slot: quiet, log: () => {}, now: NOW, env: { TSL_LEDGER_PUSH: "0" } }))
    expect(off.results.map((result: Json) => result.outcome)).toEqual(["skipped", "skipped", "skipped"])
    expect(seen.some((entry) => entry.stage === "cold")).toBe(false)

    const lines: string[] = []
    const on = await passOf(runOnce({ repo, stateDir: state, stages: fakeStages(seen), slot: quiet, log: (line: string) => lines.push(line), now: NOW, env: { TSL_LEDGER_PUSH: "0", TSL_RUNNER_ADVISORY: "1" } }))
    expect(on.results.map((result: Json) => [result.package, result.outcome])).toEqual([
      ["tsir", "skipped"],
      ["translate", "skipped"],
      ["front-core", "skipped"],
      ["front-rest", "advisory"],
    ])
    expect(seen.filter((entry) => entry.stage === "cold")).toEqual([{ stage: "cold", pkg: "front", scope: "front-rest" }])
    expect(lines.some((line) => line.endsWith(`front-rest: 100.00 at ${commit.slice(0, 12)} (advisory, D-16)`))).toBe(true)
    const hash = inputHash(repo, commit, "front", currentVersions(repo))
    const summary = JSON.parse(git(repo, "show", `${LEDGER_REF}:${advisoryDir("front-rest", commit, hash)}/summary.json`))
    expect(summary).toMatchObject({ format: ADVISORY_FORMAT, unit: "front-rest", package: "front", commit, attestation: false, decision: "D-16", files: [B], score: { strict: 100 } })
    // Never an attestation: the ledger's front attestation is still the front-core one.
    expect(latestAttestations(repo).get("front").dir.startsWith(`attestations/front/${commit}/`)).toBe(true)
    expect(git(repo, "ls-tree", "-r", "--name-only", LEDGER_REF, "--", "attestations/").split("\n").some((line) => line.includes("front-rest"))).toBe(false)
    // Measured once per input hash.
    const again = await passOf(runOnce({ repo, stateDir: state, stages: fakeStages([]), slot: quiet, log: () => {}, now: NOW, env: { TSL_LEDGER_PUSH: "0", TSL_RUNNER_ADVISORY: "1" } }))
    expect(again.results[3]).toMatchObject({ package: "front-rest", outcome: "skipped" })
    expect(statusLines({ repo, stateDir: state })).toContain(`front-rest: 100.00 at ${commit.slice(0, 12)} (advisory, D-16)`)
  })

  it("an explicit --packages run whose units are all attested is not an idle slot, even with TSL_RUNNER_ADVISORY=1", async () => {
    const { repo, state, commit } = unitsRepo()
    ledgerOf(repo, commit, [["tsir", {}], ["translate", {}], ["front", CORE]], "2026-12-14")
    const seen: Json[] = []
    const lines: string[] = []
    const outcome = await passOf(runOnce({ repo, stateDir: state, packages: ["tsir"], stages: fakeStages(seen), slot: quiet, log: (line: string) => lines.push(line), now: NOW, env: { TSL_LEDGER_PUSH: "0", TSL_RUNNER_ADVISORY: "1" } }))
    expect(outcome.results.map((result: Json) => [result.package, result.outcome])).toEqual([["tsir", "skipped"]])
    expect(seen.filter((entry) => entry.stage === "enumerate" || entry.stage === "cold")).toEqual([])
    expect(lines.some((line) => line.includes("idle:"))).toBe(false)
    expect(git(repo, "ls-tree", "-r", "--name-only", LEDGER_REF, "--", "advisory/")).toBe("")
  })

  it("the advisory score counts only the enumeration's mutants in the front-rest list", async () => {
    const { repo, state, commit } = unitsRepo()
    ledgerOf(repo, commit, [["tsir", {}], ["translate", {}], ["front", CORE]], "2026-12-14")
    const seen: Json[] = []
    const stages = fakeStages(seen)
    // An enumeration that also returns a front-core file (outside the list): its mutant is not in the cold report, so
    // counting it would score it missing (50 %).
    const enumerate = (pkg: string, options: Json) => {
      const plan = stages.enumerate(pkg, options)
      plan.files[A] = { mutants: [{ key: `${A}:1:18-1:22 BooleanLiteral "false"` }] }
      return plan
    }
    const outcome = await passOf(runOnce({ repo, stateDir: state, packages: ["front-rest"], stages: { ...stages, enumerate }, slot: quiet, log: () => {}, now: NOW, env: { TSL_LEDGER_PUSH: "0" } }))
    expect(outcome.results).toEqual([expect.objectContaining({ package: "front-rest", outcome: "advisory", strict: 100 })])
    const hash = inputHash(repo, commit, "front", currentVersions(repo))
    const summary = JSON.parse(git(repo, "show", `${LEDGER_REF}:${advisoryDir("front-rest", commit, hash)}/summary.json`))
    expect(summary.score.strict).toBe(100)
    expect(summary.statusCounts).toMatchObject({ total: 1, missing: 0 })
  })

  it("liveness labels a scoped unit's manifest with no readable date UNREADABLE, not UNSCOPED", () => {
    const { repo, commit } = unitsRepo()
    // A front manifest with neither a date nor a scope.
    ledgerOf(repo, commit, [["tsir", {}], ["translate", {}], ["front", { date: undefined }]], "2026-12-14")
    const live = liveness(repo, { now: NOW() })
    expect(live.failed).toBe(true)
    expect(live.lines).toContain(`front-core: UNREADABLE: the manifest of ${commit.slice(0, 12)} has no YYYY-MM-DD date`)
    expect(live.lines.some((line) => line.includes("UNSCOPED"))).toBe(false)
  })

  it("liveness reads tsir, translate and front-core only: a front-rest summary or its absence changes nothing", () => {
    const { repo, commit } = unitsRepo()
    ledgerOf(repo, commit, [["tsir", {}], ["translate", {}], ["front", CORE]], "2026-12-14", { [`advisory/front-rest/${commit}/h/summary.json`]: { format: ADVISORY_FORMAT, unit: "front-rest", date: "2020-01-01" } })
    const live = liveness(repo, { now: NOW() })
    expect(live.failed).toBe(false)
    expect(live.lines.map((line) => line.split(":")[0])).toEqual(["tsir", "translate", "front-core", "liveness"])
    expect(live.lines.some((line) => line.includes("front-rest"))).toBe(false)
    // A whole-front attestation as front's newest is not front-core: liveness fails.
    const { repo: whole, commit: at } = unitsRepo()
    ledgerOf(whole, at, [["tsir", {}], ["translate", {}], ["front", {}]], "2026-12-14")
    const unscoped = liveness(whole, { now: NOW() })
    expect(unscoped.failed).toBe(true)
    expect(unscoped.lines).toContain(`front-core: UNSCOPED: the newest front attestation ${at.slice(0, 12)} records no scope, not front-core (D-16)`)
    // A stale front-core attestation is confirmed by the runner's heartbeat of its ledger package, heartbeat/front.json.
    const { repo: beat, commit: b } = unitsRepo()
    const hash = inputHash(beat, b, "front", currentVersions(beat))
    ledgerOf(beat, b, [["tsir", {}], ["translate", {}], ["front", CORE]], "2026-11-01", { "heartbeat/front.json": { format: HEARTBEAT_FORMAT, package: "front", date: "2026-12-14", commit: b, inputHash: hash, attestation: "x" } })
    const beats = liveness(beat, { now: NOW() }).lines
    expect(beats.find((line) => line.startsWith("front-core:"))).toMatch(/^front-core: ok: .*confirmed by the heartbeat of 2026-12-14/)
    expect(beats.find((line) => line.startsWith("tsir:"))).toMatch(/^tsir: STALE/)
    // And without translate.
    const { repo: partial, commit: c } = unitsRepo()
    ledgerOf(partial, c, [["tsir", {}], ["front", CORE]], "2026-12-14")
    expect(liveness(partial, { now: NOW() }).lines).toContain("translate: MISSING: no attestation on mutation-ledger")
  })
})

describe("T-P2-156 (D-16 decision 3): the job spool, surveys and guard-census runs in the second §14 slot", () => {
  // No Stryker run: every Stryker stage is a fake; the repository is a throwaway one with front source a.ts, a test
  // file and the spool .plan/mutation-jobs.json committed on main.
  const A = "packages/front/src/a.ts"
  const B = "packages/front/src/b.ts"
  const T = "packages/front/test/a.test.ts"
  const FLAKY = "packages/front/test/scale-sweep.test.ts"
  const SOURCES: Record<string, string> = { [A]: "export const a = (x: number) => x > 0\n", [B]: "export const b = 2\n", [T]: 'it("a", () => {})\n', [FLAKY]: 'it("sweep", () => {})\n' }
  const dirs: string[] = []
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
  })
  const mutant = (line: number, status: string, extra: Json = {}) => ({ id: String(line), mutatorName: "BooleanLiteral", replacement: "false", location: { start: { line, column: 1 }, end: { line, column: 5 } }, status, ...extra })
  /** A fake Stryker report over a.ts: `statuses` per mutant (line 1, 2, …), the sources as given (default: the commit's). */
  const testFilesOf = (sources: Record<string, string>): Record<string, { source: string | undefined; tests: { id: string; name: string }[] }> => ({ [T]: { source: sources[T] ?? SOURCES[T], tests: [{ id: "t1", name: "a" }] } })
  const reportOf = (statuses: string[], sources: Record<string, string> = {}) => ({
    schemaVersion: "1",
    thresholds: { high: 80, low: 60 },
    config: { incremental: false },
    files: { [A]: { language: "typescript", source: sources[A] ?? SOURCES[A], mutants: statuses.map((status, index) => mutant(index + 1, status, status === "Killed" ? { killedBy: ["t1"], coveredBy: ["t1"] } : {})) } },
    testFiles: testFilesOf(sources),
  })
  const keysOf = (report: Json) => Object.entries(report.files).flatMap(([file, slot]: [string, Json]) => slot.mutants.map((m: Json) => mutantKey(file, m)))
  const planOf = (keys: string[], netTime: number) => ({ format: "tsl-mutation-plan/1", package: "front", files: { [A]: { mutants: keys.map((key) => ({ key })), netTime } } })
  const spoolRepo = (jobs: (commit: string) => Json[]): { repo: string; state: string; commit: string } => {
    const repo = mkdtempSync(path.join(tmpdir(), "tsl-runner-jobs-"))
    const state = mkdtempSync(path.join(tmpdir(), "tsl-runner-jobs-state-"))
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
  /** Fake stages: the enumeration and the cold and seeded runs are recorded in `calls` and never start Stryker. */
  const fakeStages = (calls: Json[], { report = reportOf(["Killed", "Survived", "Killed", "Killed"]), plan, netTime = 1000, seeded }: Json = {}) => ({
    install: () => {},
    enumerate: (pkg: string, options: Json) => {
      calls.push({ stage: "enumerate", pkg, options })
      return plan ?? planOf(keysOf(report), netTime)
    },
    cold: (options: Json) => {
      calls.push({ stage: "cold", options })
      return { id: options.id, kind: "cold", scope: "full", dryRun: "green", report, sampledLoad: [1, 1] }
    },
    seeded: (seed: Json, targets: string[], options: Json) => {
      calls.push({ stage: "seeded", seed, targets, options })
      return seeded(seed, targets, options)
    },
    push: () => "up to date",
  })
  // A fixed meter clock (T-P2-159): the measured worker-h of these runs are 0, whatever the test's speed.
  const quietJobs = { sampleLoad: () => 0, countRunning: () => ({ attestation: 0, job: 0, other: 0 }), sleep: async () => {}, now: () => 0 }
  const jobsRun = (repo: string, state: string, stages: Json, extra: Json = {}) => runJobs({ repo, stateDir: state, stages, slot: quietJobs, log: () => {}, now: () => new Date("2026-12-15T12:00:00Z"), env: { TSL_LEDGER_PUSH: "0" }, ...extra })
  const ledgerFile = (repo: string, file: string) => execFileSync("git", ["show", `${LEDGER_REF}:${file}`], { cwd: repo, maxBuffer: 64 * 1024 * 1024, timeout: LIMIT_MS, killSignal: "SIGKILL" })
  const manifestOf = (repo: string, id: string) => JSON.parse(ledgerFile(repo, `${jobDir(id)}/manifest.json`).toString("utf8"))

  describe("slots: one for attestations, one for jobs, their sum never above the cap of 2", () => {
    it("classifies the runs by the lock holder above them; their sum is the combined pgrep count", () => {
      const table = [
        { pid: 100, ppid: 1, argv: ["node", "/r/scripts/mutation-runner.mjs", "run"] },
        { pid: 101, ppid: 100, argv: ["node", "/w/scripts/mutation-ledger.mjs", "--worker", "cold", "c.mjs"] },
        { pid: 102, ppid: 101, argv: ["node", "/w/node_modules/@stryker-mutator/core/dist/src/child-proxy/child-process-proxy-worker.js"] },
        { pid: 200, ppid: 1, argv: ["node", "/r/scripts/mutation-runner.mjs", "jobs"] },
        { pid: 201, ppid: 200, argv: ["node", "/w/scripts/mutation-enumerate.mjs", "--worker", "/tmp/p.json"] },
        { pid: 300, ppid: 1, argv: ["exec stryker run T-1 x"] },
        { pid: 301, ppid: 300, argv: ["node", "/w/scripts/mutation-ledger.mjs", "--worker", "seeded", "c.mjs"] },
      ]
      expect(strykerRunsByOwner(table, { attestation: 100, job: 200 })).toEqual({ attestation: 1, job: 1, other: 1 })
      expect(strykerRunsByOwner(table, { attestation: 100, job: null })).toEqual({ attestation: 1, job: 0, other: 2 })
      expect(strykerRunsByOwner(table, { attestation: 101, job: 201 })).toEqual({ attestation: 1, job: 1, other: 1 })
      expect(strykerRunsByOwner(table)).toEqual({ attestation: 0, job: 0, other: 3 })
      expect(strykerRunning(table)).toBe(3)
      // Nested owners: a run belongs to its nearest owner ancestor, not a farther one.
      const nested = [
        { pid: 500, ppid: 1, argv: ["node", "/r/scripts/mutation-runner.mjs", "run"] },
        { pid: 510, ppid: 500, argv: ["node", "/r/scripts/mutation-runner.mjs", "jobs"] },
        { pid: 511, ppid: 510, argv: ["node", "/w/scripts/mutation-ledger.mjs", "--worker", "cold", "c.mjs"] },
      ]
      expect(strykerRunsByOwner(nested, { attestation: 500, job: 510 })).toEqual({ attestation: 0, job: 1, other: 0 })
      expect(strykerRunsByOwner(nested, { attestation: 510, job: 500 })).toEqual({ attestation: 1, job: 0, other: 0 })
    })

    it("an attestation never waits behind a job, a job leaves the attestation slot free, and no admission takes the sum above 2", () => {
      // The independence of the two slots.
      expect(slotAdmits("attestation", { attestation: 0, job: 1, other: 0 })).toBe(true)
      expect(slotAdmits("job", { attestation: 1, job: 0, other: 0 })).toBe(true)
      expect(slotAdmits("attestation", { attestation: 0, job: 0, other: 0 })).toBe(true)
      expect(slotAdmits("job", { attestation: 0, job: 0, other: 0 })).toBe(true)
      // One run per slot; a job never takes the slot an attestation would wait for (an agent's run holds the other).
      expect(slotAdmits("attestation", { attestation: 1, job: 0, other: 0 })).toBe(false)
      expect(slotAdmits("job", { attestation: 0, job: 1, other: 0 })).toBe(false)
      expect(slotAdmits("job", { attestation: 0, job: 0, other: 1 })).toBe(false)
      expect(slotAdmits("attestation", { attestation: 0, job: 0, other: 1 })).toBe(true)
      expect(slotAdmits("attestation", { attestation: 0, job: 1, other: 1 })).toBe(false)
      // Exhaustively: whatever is live, an admitted stage keeps the sum at most 2, and each slot at most 1.
      for (let a = 0; a <= 2; a++) {
        for (let j = 0; j <= 2; j++) {
          for (let o = 0; o <= 3; o++) {
            const running = { attestation: a, job: j, other: o }
            if (slotAdmits("attestation", running)) expect([a + j + o + 1 <= STRYKER_CAP, a]).toEqual([true, 0])
            if (slotAdmits("job", running)) expect([a + j + o + 1 <= STRYKER_CAP, j, o]).toEqual([true, 0, 0])
            // A job alone (with no agent run) never blocks an attestation.
            if (a === 0 && o === 0 && j <= 1) expect(slotAdmits("attestation", running)).toBe(true)
          }
        }
      }
      // Under a larger cap a job still needs its own slot free and leaves one for attestations.
      expect([slotAdmits("job", { attestation: 0, job: 1, other: 0 }, 3), slotAdmits("job", { attestation: 0, job: 0, other: 1 }, 3), slotAdmits("job", { attestation: 1, job: 0, other: 1 }, 3)]).toEqual([false, true, true])
      expect(slotAdmits("job", { attestation: 0, job: 0, other: 2 }, 3)).toBe(false)
      // A plain count keeps the old rule (fewer than the cap).
      expect([slotAdmits("job", 1), slotAdmits("job", 2)]).toEqual([true, false])
    })

    it("a job waits at load above 24 and while its slot is taken, and never gives up", async () => {
      const loads = [30, 24.5, 10, 10, 10]
      const running = [
        { attestation: 0, job: 0, other: 1 },
        { attestation: 1, job: 0, other: 1 },
        { attestation: 1, job: 0, other: 0 },
      ]
      const logged: string[] = []
      let slept = 0
      const samples = await waitForSlot({ kind: "job", sampleLoad: () => loads.shift() as number, countRunning: () => running.shift() as Json, sleep: async () => void slept++, log: (line: string) => void logged.push(line) })
      expect(samples.map((sample: Json) => sample.load)).toEqual([30, 24.5, 10, 10, 10])
      expect(present(samples[0]).running).toBeNull()
      expect(slept).toBe(4)
      expect(logged[0]).toBe("backing off (job slot): 1-minute load 30 (limit 24, cap 2)")
      expect(logged[2]).toBe("backing off (job slot): 1-minute load 10, 1 Stryker run(s) (attestation 0, job 0, other 1) (limit 24, cap 2)")
    })

    it("runJobs waits for the job slot before the enumeration and before the run; the attestation run's slot is the other one", async () => {
      const { repo, state } = spoolRepo((commit) => [survey(commit)])
      const calls: Json[] = []
      const loads = [30, 5, 26, 5]
      const events: string[] = []
      const slot = {
        sampleLoad: () => {
          const load = loads.shift() as number
          events.push(`load ${load}`)
          return load
        },
        countRunning: () => ({ attestation: 1, job: 0, other: 0 }),
        sleep: async () => void events.push("sleep"),
      }
      const stages = fakeStages(calls)
      const traced = { ...stages, enumerate: (pkg: string, options: Json) => (events.push("enumerate"), stages.enumerate(pkg, options)), cold: (options: Json) => (events.push("cold"), stages.cold(options)) }
      const outcome = await passOf(jobsRun(repo, state, traced, { slot }))
      expect(outcome.results.map((r: Json) => r.outcome)).toEqual(["published"])
      expect(events).toEqual(["load 30", "sleep", "load 5", "enumerate", "load 26", "sleep", "load 5", "cold"])
      // While the job runs, the slot counter sees its own lock holder as the job slot.
      expect(lockHolder(state, JOBS_LOCK)).toBeNull()
    })

    it("a guard-census job waits for the job slot before its enumeration and before its seeded run", async () => {
      const report = reportOf(["Killed", "Survived", "Killed", "Killed"])
      const keys = keysOf(report)
      const { repo, state } = spoolRepo((at) => [survey(at), { id: "C-1", kind: "guard-census", package: "front", commit: at, requester: "T-P2-155", stopLine: 5, mutants: [keys[1]], seed: ["jobs/S-1"] }])
      const calls: Json[] = []
      const events: string[] = []
      // The survey (seed of the census) is admitted at once; then the census enumeration is held back once by a running
      // job and the census run once by the load.
      const loads = [5, 5, 5, 5, 26, 20]
      const counts = [{ job: 0 }, { job: 0 }, { job: 1 }, { job: 0 }, { job: 0 }]
      const slot = {
        sampleLoad: () => {
          const load = loads.shift() as number
          events.push(`load ${load}`)
          return load
        },
        countRunning: () => {
          const { job } = counts.shift() as { job: number }
          events.push(`job ${job}`)
          return { attestation: 1, job, other: 0 }
        },
        sleep: async () => void events.push("sleep"),
      }
      const seeded = (seed: Json, targets: string[], options: Json) => ({ id: options.id, kind: "seeded", scope: "full", dryRun: "green", report, seedFrom: options.seedFrom, targets, executed: [...targets], sampledLoad: [1, 1] })
      const stages = fakeStages(calls, { report, seeded })
      const traced = {
        ...stages,
        enumerate: (pkg: string, options: Json) => (events.push("enumerate"), stages.enumerate(pkg, options)),
        cold: (options: Json) => (events.push("cold"), stages.cold(options)),
        seeded: (seed: Json, targets: string[], options: Json) => (events.push("seeded"), stages.seeded(seed, targets, options)),
      }
      const outcome = await passOf(jobsRun(repo, state, traced, { slot }))
      expect(outcome.results.map((r: Json) => [r.id, r.outcome])).toEqual([
        ["S-1", "published"],
        ["C-1", "published"],
      ])
      expect(events).toEqual([
        ...["load 5", "job 0", "enumerate", "load 5", "job 0", "cold"],
        ...["load 5", "job 1", "sleep", "load 5", "job 0", "enumerate"],
        ...["load 26", "sleep", "load 20", "job 0", "seeded"],
      ])
      expect([loads, counts]).toEqual([[], []])
      // The census run is at the concurrency of the load that admitted it (20), not a fixed one.
      expect(calls[3].options.env.TSL_STRYKER_CONCURRENCY).toBe(String(concurrencyFor(20)))
      expect(concurrencyFor(20)).not.toBe(MAX_CONCURRENCY)
    })

    it("runOnce and runJobs hold separate locks: a job run is not busy while an attestation run holds its lock", async () => {
      const { repo, state } = spoolRepo(() => [])
      const release = takeLock(state) as () => void
      try {
        expect(slotOwners(state)).toEqual({ attestation: process.pid, job: null })
        const outcome = await passOf(jobsRun(repo, state, fakeStages([])))
        expect(outcome.busy).toBeUndefined()
        expect(outcome.results).toEqual([])
      } finally {
        release()
      }
      const jobLock = takeLock(state, process.pid, JOBS_LOCK) as () => void
      try {
        expect(await jobsRun(repo, state, fakeStages([]))).toEqual({ busy: true })
      } finally {
        jobLock()
      }
    })
  })

  describe("surveys", () => {
    it("a survey above its stop line publishes a projection record and starts no run", async () => {
      const { repo, state, commit } = spoolRepo((at) => [survey(at, { stopLine: 1 })])
      const calls: Json[] = []
      // 4 mutants whose covering tests take 4 h in all: 1.418 machine-h at the model's k (D-20: 0.155 + 0.665 × 0.3),
      // above the stop line of 1 (T-P2-159: was 1 h, 2 machine-h at the retired SURVEY_COST_FACTOR 2).
      const outcome = await passOf(jobsRun(repo, state, fakeStages(calls, { netTime: 4 * 3_600_000 })))
      expect(outcome.results).toMatchObject([{ id: "S-1", outcome: "projection-above-stop-line" }])
      expect(calls.map((call) => call.stage)).toEqual(["enumerate"])
      expect(calls[0].options).toMatchObject({ mutate: A, timing: true })
      const record = manifestOf(repo, "S-1")
      expect(record).toMatchObject({ format: JOB_RECORD_FORMAT, attestation: false, kind: "survey", outcome: "projection-above-stop-line", commit, requester: "T-P2-124", stopLine: 1, reportSha256: null })
      expect(record.projection).toEqual({ mutants: 4, netTimeMs: 4 * 3_600_000, k: modelK(), kSource: { rule: "model", model: modelK(), sigma: 0.3, floor: null, observed: [] }, machineH: 4 * modelK() })
      expect(record.reason).toMatch(/projected 1\.4 machine-h for 4 mutant\(s\), above the stop line of 1 machine-h: no run started/)
      expect(git(repo, "ls-tree", "-r", "--name-only", LEDGER_REF)).toBe(`${jobDir("S-1")}/manifest.json`)
      // At the stop line exactly, the run starts.
      const { repo: at, state: atState } = spoolRepo((c) => [survey(c, { stopLine: 4 * modelK() })])
      const atCalls: Json[] = []
      expect(present((await passOf(jobsRun(at, atState, fakeStages(atCalls, { netTime: 4 * 3_600_000 })))).results[0]).outcome).toBe("published")
      expect(atCalls.map((call) => call.stage)).toEqual(["enumerate", "cold"])
    })

    it("a survey runs cold over exactly its scope, publishes the gzipped report with a non-attestation manifest and its sha256, and the attestation verifier refuses it", async () => {
      const { repo, state, commit } = spoolRepo((at) => [survey(at)])
      const before = { refs: git(repo, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads/main"), status: git(repo, "status", "--porcelain"), head: git(repo, "rev-parse", "HEAD") }
      const calls: Json[] = []
      const outcome = await passOf(jobsRun(repo, state, fakeStages(calls)))
      expect(outcome.results).toMatchObject([{ id: "S-1", outcome: "published", strict: 75 }])
      expect(outcome.push).toBe("disabled")
      const cold = calls.find((call) => call.stage === "cold")
      // The job worktree is apart from the attestation run's worktrees/, which runOnce clears at its start.
      expect([JOB_WORKTREES, cold.options.root]).toEqual(["job-worktrees", path.join(state, "job-worktrees", "S-1")])
      expect(cold.options.env).toEqual({ TSL_STRYKER_PACKAGE: "front", [MUTATE_ENV]: A, TSL_STRYKER_PROFILE: "iterate", TSL_STRYKER_PHASE: "A", TSL_STRYKER_CONCURRENCY: "6" })
      const record = manifestOf(repo, "S-1")
      expect(record).toMatchObject({ format: JOB_RECORD_FORMAT, attestation: false, decision: "D-16", kind: "survey", package: "front", scope: [A], commit, outcome: "published", date: "2026-12-15", enumerated: 4 })
      expect(record.score).toEqual({ strict: 75, standard: 75, break: 80 })
      const gz = ledgerFile(repo, `${jobDir("S-1")}/report.json.gz`)
      expect(record.reportSha256).toBe(createHash("sha256").update(gz).digest("hex"))
      expect(JSON.parse(gunzipSync(gz).toString("utf8")).files[A].source).toBe(SOURCES[A])
      const evidenceGz = ledgerFile(repo, `${jobDir("S-1")}/evidence.json.gz`)
      expect(record.evidenceSha256).toBe(createHash("sha256").update(evidenceGz).digest("hex"))
      const evidence = JSON.parse(gunzipSync(evidenceGz).toString("utf8"))
      expect(evidence).toMatchObject({ attestation: false, kind: "survey", commit })
      // The attestation verifier refuses it, so publish never turns it into an attestation; the readers never list it.
      const verdict = verify(evidence, commit, { root: repo })
      expect(verdict.verdict).toBe("refused")
      expect(verdict.failures).toEqual([`format: a survey record is not an attestation (attestation: false, D-16, T-P2-156)`])
      expect(verify({ ...evidence, kind: undefined }, commit, { root: repo }).failures).toEqual([`format: a non-attestation record is not an attestation (attestation: false, D-16, T-P2-156)`])
      expect(verify({ ...evidence, attestation: undefined }, commit, { root: repo }).failures).toEqual([`format: a survey record is not an attestation (attestation: undefined, D-16, T-P2-156)`])
      expect(() => publishAttestation(evidence, { root: repo })).toThrow(/refused evidence is not published:\n {2}format: a survey record is not an attestation/)
      expect(readAttestation(repo, jobDir("S-1")).integrity).toContain(`${jobDir("S-1")}/manifest.json is not a tsl-mutation-attestation/1 manifest`)
      expect(latestAttestations(repo).size).toBe(0)
      // main, HEAD and the working tree are untouched; the job worktree is gone.
      expect({ refs: git(repo, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads/main"), status: git(repo, "status", "--porcelain"), head: git(repo, "rev-parse", "HEAD") }).toEqual(before)
      expect(existsSync(path.join(state, JOB_WORKTREES, "S-1"))).toBe(false)
      // A second run finds the record and runs nothing.
      const again: Json[] = []
      const ledger = git(repo, "rev-parse", LEDGER_REF)
      const idle = await jobsRun(repo, state, { ...fakeStages(again), push: () => expect.unreachable() }, { env: {} })
      expect(idle).toEqual({ commit: git(repo, "rev-parse", "main"), results: [] })
      expect([again, git(repo, "rev-parse", LEDGER_REF)]).toEqual([[], ledger])
    })

    it("a survey whose run is not byte-equal to its commit, mutates outside its scope, was incremental or misses mutants is recorded failed, with no report", async () => {
      const cases: [string, Json, RegExp][] = [
        ["source", { report: reportOf(["Killed"], { [A]: "export const a = 1\n" }) }, new RegExp(`^source: ${A} differs from git show [0-9a-f]{40}:${A}$`)],
        ["test", { report: reportOf(["Killed"], { [T]: "it.skip()\n" }) }, new RegExp(`^source: test file ${T} differs`)],
        ["missing", { report: reportOf(["Killed"]), plan: planOf([...keysOf(reportOf(["Killed"])), "packages/front/src/a.ts:9:1-9:5 BooleanLiteral \"false\""], 1000) }, /^enumeration: the run's mutants are not the enumeration's \(1 missing, 0 extra\)$/],
        ["extra", { report: reportOf(["Killed", "Killed"]), plan: planOf(keysOf(reportOf(["Killed"])), 1000) }, /^enumeration: the run's mutants are not the enumeration's \(0 missing, 1 extra\)$/],
        ["incremental", { report: { ...reportOf(["Killed"]), config: { incremental: true } } }, /^cold: the survey run was incremental$/],
        ["outside", { report: { ...reportOf(["Killed"]), files: { ...reportOf(["Killed"]).files, [B]: { source: SOURCES[B], mutants: [] } } } }, new RegExp(`^scope: ${B} was mutated but is not in the job's scope$`)],
      ]
      for (const [name, options, failure] of cases) {
        const { repo, state } = spoolRepo((at) => [survey(at)])
        const outcome = await passOf(jobsRun(repo, state, fakeStages([], options)))
        expect([name, present(outcome.results[0]).outcome]).toEqual([name, "failed"])
        const record = manifestOf(repo, "S-1")
        expect(record.failures.some((line: string) => failure.test(line))).toBe(true)
        expect([name, record.reportSha256, git(repo, "ls-tree", "-r", "--name-only", LEDGER_REF)]).toEqual([name, null, `${jobDir("S-1")}/manifest.json`])
      }
      // A dry run that is not green.
      const { repo, state } = spoolRepo((at) => [survey(at)])
      const stages = fakeStages([])
      await jobsRun(repo, state, { ...stages, cold: (options: Json) => ({ ...stages.cold(options), dryRun: "not green (error)" }) })
      expect(manifestOf(repo, "S-1").failures[0]).toBe('dry-run: the dry run is "not green (error)", not green')
    })

    it("refuses a job the spool names wrongly, or at a commit outside the object store, without a worktree; a Stryker failure is recorded failed", async () => {
      const { repo, state } = spoolRepo((at) => [
        survey(at, { id: "bad-requester", requester: "someone" }),
        survey(at, { id: "bad-scope", scope: ["packages/front/src/*.ts"] }),
        survey(at, { id: "bad-stop", stopLine: 0 }),
        survey(at, { id: "bad-kind", kind: "attest" }),
        survey(at, { id: "absent-commit", commit: "f".repeat(40) }),
        survey(at, { id: "absent-file", scope: ["packages/front/src/zz.ts"] }),
        survey(at, { id: "boom" }),
      ])
      const calls: Json[] = []
      const stages = { ...fakeStages(calls), cold: () => Promise.reject(new Error("Stryker failed (boom)")) }
      const outcome = await passOf(jobsRun(repo, state, stages))
      expect(outcome.results.map((r: Json) => [r.id, r.outcome])).toEqual([
        ["bad-requester", "refused"],
        ["bad-scope", "refused"],
        ["bad-stop", "refused"],
        ["bad-kind", "refused"],
        ["absent-commit", "refused"],
        ["absent-file", "refused"],
        ["boom", "failed"],
      ])
      expect(manifestOf(repo, "bad-requester").reason).toBe('requester must be a task id; got "someone"')
      expect(manifestOf(repo, "bad-kind").reason).toBe('kind must be one of survey, guard-census; got "attest"')
      expect(manifestOf(repo, "bad-scope").reason).toMatch(/is not a source file packages\/front\/src\/….ts \(no glob, no \.\.\)/)
      expect(manifestOf(repo, "absent-commit").reason).toBe(`commit ${"f".repeat(40)} is not in the repository's object store (the runner never fetches)`)
      expect(manifestOf(repo, "absent-file").reason).toMatch(/^the scope names file\(s\) absent at [0-9a-f]{40}: packages\/front\/src\/zz.ts$/)
      expect(manifestOf(repo, "boom").reason).toBe("Stryker failed (boom)")
      // Only the last job reached a Stryker stage.
      expect(calls.map((call) => call.stage)).toEqual(["enumerate"])
      expect(existsSync(path.join(state, JOB_WORKTREES))).toBe(true)
      expect(readdirSync(path.join(state, JOB_WORKTREES))).toEqual([])
    })

    it("jobProblem and parseJobs", () => {
      const ok = survey("a".repeat(40))
      expect(jobProblem(ok)).toBeNull()
      expect(jobProblem({ ...ok, package: "demo" })).toBe('package must be one of tsir, front, translate; got "demo"')
      expect(jobProblem({ ...ok, package: "demo", scope: ["packages/demo/src/x.ts"] }, ["demo"])).toBeNull()
      expect(jobProblem({ ...ok, commit: "abc" })).toBe('commit must be a full sha; got "abc"')
      expect(jobProblem({ ...ok, stopLine: Number.POSITIVE_INFINITY })).toMatch(/^stopLine must be a positive number/)
      expect(jobProblem({ ...ok, stopLine: "5" })).toMatch(/^stopLine must be a positive number/)
      expect(jobProblem({ ...ok, scope: [] })).toBe("a survey needs a non-empty scope (the source files it mutates)")
      expect(jobProblem({ ...ok, scope: [A, A] })).toBe("the scope lists a file twice")
      for (const bad of ["packages/tsir/src/a.ts", "packages/front/src/../x.ts", "packages/front/src/a.d.ts", "packages/front/src/a.js", "packages/front/src/a.ts,b.ts", 7]) expect(jobProblem({ ...ok, scope: [bad] })).toMatch(/^scope entry/)
      const census = { id: "C-1", kind: "guard-census", package: "front", commit: "a".repeat(40), requester: "T-P2-155", stopLine: 5, mutants: ["k1"], seed: [`attestations/front/${"a".repeat(40)}/${"b".repeat(64)}`] }
      expect(jobProblem(census)).toBeNull()
      expect(jobProblem({ ...census, seed: ["jobs/S-1"] })).toBeNull()
      expect(jobProblem({ ...census, mutants: [] })).toMatch(/needs a non-empty list of mutant keys/)
      expect(jobProblem({ ...census, mutants: ["k1", "k1"] })).toBe("mutants lists a key twice")
      expect(jobProblem({ ...census, seed: [] })).toMatch(/needs its seed/)
      expect(jobProblem({ ...census, seed: ["heartbeat/front.json"] })).toMatch(/needs its seed/)
      expect(parseJobs(JSON.stringify({ format: JOBS_FORMAT, jobs: [ok] }))).toEqual([ok])
      expect(() => parseJobs("{")).toThrow(/does not parse/)
      expect(() => parseJobs(JSON.stringify({ format: "x", jobs: [] }))).toThrow(/is not a tsl-mutation-jobs\/1 spool/)
      expect(() => parseJobs(JSON.stringify({ format: JOBS_FORMAT }))).toThrow(/jobs must be an array/)
      expect(() => parseJobs(JSON.stringify({ format: JOBS_FORMAT, jobs: [ok, ok] }))).toThrow(/job id S-1 is listed twice/)
      expect(() => parseJobs(JSON.stringify({ format: JOBS_FORMAT, jobs: [{ ...ok, id: "../x" }] }))).toThrow(/every job needs an id/)
      // The committed spool of this repository parses, and every job in it is runnable (no job would be refused).
      // (It was empty when T-P2-156 landed; plan commits have filed jobs into it since, T-P4-27.)
      const committed = parseJobs(readFileSync(path.join(REPO, JOBS_PATH), "utf8"))
      expect(Array.isArray(committed)).toBe(true)
      expect(committed.map((job: Json) => [job.id, jobProblem(job)]).filter(([, problem]: Json) => problem !== null)).toEqual([])
    })

    it("costProjection: the scope's covering-test time times k (D-20's model unless given); a census counts its targets' share; no timing is an error", () => {
      const plan = { files: { [A]: { mutants: [{ key: "a1" }, { key: "a2" }, { key: "a3" }, { key: "a4" }], netTime: 7_200_000 }, [B]: { mutants: [{ key: "b1" }], netTime: 3_600_000 } } }
      // T-P2-159: k replaces the factor 2 (machine-h were 4, 6 and 3 under it).
      expect(costProjection(plan, { files: [A] })).toMatchObject({ mutants: 4, netTimeMs: 7_200_000, k: modelK(), machineH: 2 * modelK() })
      expect(costProjection(plan)).toMatchObject({ mutants: 5, netTimeMs: 10_800_000, k: modelK(), machineH: 3 * modelK() })
      expect(costProjection(plan, { targets: ["a1", "b1"] })).toMatchObject({ mutants: 2, netTimeMs: 5_400_000, k: modelK(), machineH: 1.5 * modelK() })
      expect(costProjection(plan, { files: [A], k: 0.5, kSource: { rule: "test" } })).toEqual({ mutants: 4, netTimeMs: 7_200_000, k: 0.5, kSource: { rule: "test" }, machineH: 1 })
      expect(() => costProjection({ files: { [A]: { mutants: [{ key: "a1" }] } } }, { files: [A] })).toThrow(/has no covering-test time for packages\/front\/src\/a.ts \(enumerate with timing\)/)
    })
  })

  describe("guard-census jobs, request order and status", () => {
    it("runs the census mutants through the seeded primitive at full scope over the seed at its commit, and records each one's outcome", async () => {
      const report = reportOf(["Killed", "Survived", "Killed", "Timeout", "Timeout", "Killed"])
      const keys = keysOf(report)
      const { repo, state, commit } = spoolRepo((at) => [
        survey(at),
        { id: "C-1", kind: "guard-census", package: "front", commit: at, requester: "T-P2-155", stopLine: 5, mutants: [keys[0], keys[1], keys[3], keys[4], keys[5]], seed: ["jobs/S-1"] },
      ])
      const calls: Json[] = []
      const census = reportOf(["Killed", "Survived", "Killed", "Timeout", "Timeout", "Killed"])
      census.files[A].mutants[3].statusReason = "Hit limit reached (5/5)"
      census.files[A].mutants[4].statusReason = "timed out"
      // Killed only by a known-flaky test (FLAKY_TESTS): not detected.
      census.testFiles[FLAKY] = { source: SOURCES[FLAKY], tests: [{ id: "f1", name: "sweep" }] }
      census.files[A].mutants[5].killedBy = ["f1"]
      const seeded = (seed: Json, targets: string[], options: Json) => ({ id: options.id, kind: "seeded", scope: "full", dryRun: "green", report: census, seedFrom: options.seedFrom, targets, executed: [...targets], sampledLoad: [1, 1] })
      const outcome = await passOf(jobsRun(repo, state, fakeStages(calls, { report, seeded })))
      expect(outcome.results.map((r: Json) => [r.id, r.outcome])).toEqual([
        ["S-1", "published"],
        ["C-1", "published"],
      ])
      // Request order: the survey first, then the census, which seeds from the survey's report.
      expect(calls.map((call) => call.stage)).toEqual(["enumerate", "cold", "enumerate", "seeded"])
      // T-P2-159: every Stryker stage of a job gets the in-run budget's AbortSignal.
      expect(calls[2].options).toEqual({ root: path.join(state, JOB_WORKTREES, "C-1"), timing: true, signal: expect.any(AbortSignal) })
      const run = calls[3]
      expect(run.targets).toEqual([keys[0], keys[1], keys[3], keys[4], keys[5]])
      expect(keysOf(run.seed)).toEqual(keys)
      expect(run.options).toMatchObject({ id: "guard-census", seedFrom: ["jobs/S-1"], env: { TSL_STRYKER_PACKAGE: "front", TSL_STRYKER_PROFILE: "audit", TSL_STRYKER_PHASE: "C" } })
      expect(run.options.env[MUTATE_ENV]).toBeUndefined()
      const record = manifestOf(repo, "C-1")
      expect(record).toMatchObject({ format: JOB_RECORD_FORMAT, attestation: false, kind: "guard-census", commit, outcome: "published", seed: ["jobs/S-1"] })
      expect(record.census).toEqual({
        targets: 5,
        detected: 2,
        undetected: 3,
        outcomes: [
          { key: keys[0], status: "Killed", statusReason: null, detected: true },
          { key: keys[1], status: "Survived", statusReason: null, detected: false },
          { key: keys[3], status: "Timeout", statusReason: "Hit limit reached (5/5)", detected: true },
          { key: keys[4], status: "Timeout", statusReason: "timed out", detected: false },
          { key: keys[5], status: "Killed", statusReason: null, detected: false },
        ],
      })
      expect(record.reportSha256).toBe(createHash("sha256").update(ledgerFile(repo, `${jobDir("C-1")}/report.json.gz`)).digest("hex"))
      const evidence = JSON.parse(gunzipSync(ledgerFile(repo, `${jobDir("C-1")}/evidence.json.gz`)).toString("utf8"))
      expect(verify(evidence, commit, { root: repo }).failures).toEqual(["format: a guard-census record is not an attestation (attestation: false, D-16, T-P2-156)"])
    })

    it("refuses a census whose mutants are not mutants at its commit or whose seed is of another commit; fails one whose targets were not re-run", async () => {
      const report = reportOf(["Killed", "Survived"])
      const keys = keysOf(report)
      const census = (at: string, extra: Json) => ({ id: "C-1", kind: "guard-census", package: "front", commit: at, requester: "T-P2-155", stopLine: 5, mutants: [keys[0]], seed: ["jobs/S-1"], ...extra })
      const seeded = (executed: (targets: string[]) => string[]) => (seed: Json, targets: string[], options: Json) => ({ id: options.id, kind: "seeded", scope: "full", dryRun: "green", report, seedFrom: options.seedFrom, targets, executed: executed(targets), sampledLoad: [1, 1] })
      const unknown = spoolRepo((at) => [survey(at), census(at, { mutants: ["packages/front/src/a.ts:9:9-9:9 X \"y\""] })])
      await jobsRun(unknown.repo, unknown.state, fakeStages([], { report, seeded: seeded((t) => t) }))
      expect(manifestOf(unknown.repo, "C-1")).toMatchObject({ outcome: "refused", reason: expect.stringMatching(/^1 census mutant\(s\) are not mutants of front at/) })
      const stale = spoolRepo((at) => [survey(at), census(at, {})])
      await jobsRun(stale.repo, stale.state, fakeStages([], { report, seeded: seeded(() => []) }))
      expect(manifestOf(stale.repo, "C-1")).toMatchObject({ outcome: "failed", reason: `seeded: 1 census mutant(s) were not re-run (their result is the seed's): ${keys[0]}` })
      const other = spoolRepo((at) => [census(at, { seed: [`attestations/front/${"a".repeat(40)}/${"b".repeat(64)}`] })])
      await jobsRun(other.repo, other.state, fakeStages([], { report, seeded: seeded((t) => t) }))
      expect(manifestOf(other.repo, "C-1")).toMatchObject({ outcome: "failed", reason: expect.stringMatching(/^seed attestations\/front\/a+\/b+: no manifest on mutation-ledger$/) })
      const elsewhere = spoolRepo((at) => [survey(at, { id: "S-0", commit: "f".repeat(40) }), census(at, { seed: ["jobs/S-0"] })])
      await jobsRun(elsewhere.repo, elsewhere.state, fakeStages([], { report, seeded: seeded((t) => t) }))
      expect(manifestOf(elsewhere.repo, "C-1")).toMatchObject({ outcome: "failed", reason: `seed jobs/S-0 is of commit ${"f".repeat(40)}, not the job's ${elsewhere.commit}` })
      const empty = spoolRepo((at) => [survey(at, { id: "S-0", requester: "x" }), census(at, { seed: ["jobs/S-0"] })])
      await jobsRun(empty.repo, empty.state, fakeStages([], { report, seeded: seeded((t) => t) }))
      expect(manifestOf(empty.repo, "C-1")).toMatchObject({ outcome: "failed", reason: "seed jobs/S-0 is a job record with no report (refused)" })
      const above = spoolRepo((at) => [survey(at), census(at, { stopLine: 0.001 })])
      const calls: Json[] = []
      await jobsRun(above.repo, above.state, fakeStages(calls, { report, netTime: 3_600_000, seeded: seeded((t) => t) }))
      expect(manifestOf(above.repo, "C-1")).toMatchObject({ outcome: "projection-above-stop-line", projection: { mutants: 1, machineH: 0.5 * modelK() } })
      expect(calls.map((call) => call.stage)).toEqual(["enumerate", "cold", "enumerate"])
    })

    it("T-P2-155: a census naming no mutants and no seed selects R at its commit, projects every unseeded mutant, records the per-site verdict, and step 67's reader re-derives it", async () => {
      const C = "packages/front/src/census.ts"
      const text = 'export function census(x: number): string | undefined {\n  if (x > 1) {\n    return "TSL-E101"\n  }\n  return undefined\n}\n'
      const at = (snippet: string) => {
        const index = text.indexOf(snippet)
        const starts = lineStarts(text)
        return { start: positionOf(starts, index), end: positionOf(starts, index + snippet.length) }
      }
      const mutantAt = (snippet: string, mutatorName: string, replacement: string) => ({ mutatorName, replacement, location: at(snippet) })
      const cond = mutantAt("x > 1", "ConditionalExpression", "false")
      const block = mutantAt('{\n    return "TSL-E101"\n  }', "BlockStatement", "{}")
      const string = mutantAt('"TSL-E101"', "StringLiteral", '""')
      const R = [mutantKey(C, block), mutantKey(C, cond)].sort()
      const all = [cond, block, string].map((x) => mutantKey(C, x))
      const enumeration = { format: "tsl-mutation-plan/1", package: "front", files: { [C]: { mutants: [cond, block, string].map((x) => ({ key: mutantKey(C, x), mutator: x.mutatorName, replacement: x.replacement, location: x.location })), netTime: 3 * 3_600_000 } } }
      /** A census run: the block mutant Killed only when `kills` (its one killing test is present), the condition always Killed. */
      const runReport = (kills: boolean) => ({
        schemaVersion: "1",
        thresholds: { high: 80, low: 60 },
        config: { incremental: true },
        files: {
          [C]: {
            language: "typescript",
            source: text,
            mutants: [
              { id: "1", ...cond, status: "Killed", killedBy: ["t1"], coveredBy: ["t1"] },
              { id: "2", ...block, status: kills ? "Killed" : "Survived", ...(kills ? { killedBy: ["t1"] } : {}), coveredBy: ["t1"] },
              { id: "3", ...string, status: "Survived", coveredBy: ["t1"] },
            ],
          },
        },
        testFiles: { [T]: { source: SOURCES[T], tests: [{ id: "t1", name: "a" }] } },
      })
      const censusRepo = (stopLine: number) => {
        const made = spoolRepo(() => [])
        writeFileSync(path.join(made.repo, C), text)
        const commit = commitAll(made.repo, "census source")
        writeFileSync(path.join(made.repo, JOBS_PATH), JSON.stringify({ format: JOBS_FORMAT, jobs: [{ id: "C-1", kind: "guard-census", package: "front", commit, requester: "T-P2-155", stopLine }] }, null, 2))
        commitAll(made.repo, "plan: census job")
        return { ...made, commit }
      }
      const seededFake = (kills: boolean) => (seed: Json, targets: string[], options: Json) => ({ id: options.id, kind: "seeded", scope: "full", dryRun: "green", report: runReport(kills), seedFrom: options.seedFrom, targets, executed: [...all], sampledLoad: [1, 1] })
      const versions = { node: process.version, stryker: null }

      // The census with the killing test: R selected, the run seeded with nothing, the verdict complete.
      const green = censusRepo(1000)
      const calls: Json[] = []
      await jobsRun(green.repo, green.state, fakeStages(calls, { plan: enumeration, seeded: seededFake(true) }))
      expect(calls.map((call) => call.stage)).toEqual(["enumerate", "seeded"])
      expect(calls[1].targets).toEqual(R)
      expect(reportKeys(calls[1].seed)).toEqual([])
      expect(calls[1].options.seedFrom).toEqual([])
      const record = manifestOf(green.repo, "C-1")
      expect(record).toMatchObject({ kind: "guard-census", outcome: "published", mutants: R, census: { targets: 2, detected: 2, undetected: 0 } })
      expect(record.seed).toBeUndefined()
      // With no seed every enumerated mutant runs: the projection counts all three, R's own share two.
      expect(record.projection).toMatchObject({ mutants: 3, netTimeMs: 3 * 3_600_000 })
      expect(record.targetsProjection).toMatchObject({ mutants: 2, netTimeMs: 2 * 3_600_000 })
      expect(record.selection.sites).toEqual([{ id: `${C}:3:12 TSL-E101`, file: C, line: 3, column: 12, code: "TSL-E101", function: "census", mutants: R }])
      expect(record.selection.failures).toEqual([])
      expect(record.verdict).toMatchObject({ complete: true, targets: 2, detected: 2, equivalent: 0, survivors: [], failures: [] })
      expect(censusProblem(green.repo, green.commit, { versions })).toBeNull()
      // The reader re-verifies the record: its blobs' sha256, its evidence, its census set against the selection at HEAD.
      const [entry] = censusRecords(green.repo)
      expect(entry).toMatchObject({ dir: "jobs/C-1", manifest: { id: "C-1" } })
      const read = (commit: string, file: string) => {
        const { code, stdout } = runCommand("git", ["show", `${commit}:${file}`], { cwd: green.repo })
        return code === 0 ? stdout : null
      }
      const problem = (manifest: Json) => recordProblem(green.repo, { dir: present(entry).dir, manifest }, green.commit, read)
      expect(problem(present(entry).manifest)).toBeNull()
      expect(problem({ ...present(entry).manifest, reportSha256: "0".repeat(64) })).toBe("jobs/C-1: report.json.gz does not hash to the record's reportSha256")
      expect(problem({ ...present(entry).manifest, evidenceSha256: "0".repeat(64) })).toBe("jobs/C-1: evidence.json.gz does not hash to the record's evidenceSha256")
      expect(problem({ ...present(entry).manifest, commit: "f".repeat(40) })).toBe(`jobs/C-1: its evidence is not the guard-census evidence of front at ${"f".repeat(40)}`)
      expect(problem({ ...present(entry).manifest, mutants: [mutantKey(C, cond)] })).toBe(`jobs/C-1: its census set (1 mutant(s)) is not the selection at ${green.commit.slice(0, 12)} (2; 1 selected mutant(s) not censused, e.g. ${mutantKey(C, block)})`)
      // A set of the same size but other content is refused too (the comparison is by key, not by count).
      expect(problem({ ...present(entry).manifest, mutants: [mutantKey(C, cond), mutantKey(C, string)] })).toBe(`jobs/C-1: its census set (2 mutant(s)) is not the selection at ${green.commit.slice(0, 12)} (2; 1 selected mutant(s) not censused, e.g. ${mutantKey(C, block)})`)
      expect(problem({ ...present(entry).manifest, mutants: [...R, mutantKey(C, string)] })).toMatch(/its census set \(3 mutant\(s\)\) is not the selection at [0-9a-f]{12} \(2; 0 selected mutant\(s\) not censused\)$/)
      expect(censusRecords(green.state)).toEqual([])
      // A later commit that changes the census package's input is not covered by the record.
      writeFileSync(path.join(green.repo, B), "export const b = 3\n")
      const later = commitAll(green.repo, "change front")
      expect(censusProblem(green.repo, later, { versions })).toMatch(/^the front refusal-guard census is missing: no published guard-census record of front on mutation-ledger at the input hash [0-9a-f]{12}/)

      // The planted test deletion: the block mutant survives, the census and step 67's reader fail on it.
      const red = censusRepo(1000)
      await jobsRun(red.repo, red.state, fakeStages([], { plan: enumeration, seeded: seededFake(false) }))
      expect(manifestOf(red.repo, "C-1").verdict).toMatchObject({ complete: false, survivors: [mutantKey(C, block)] })
      expect(censusProblem(red.repo, red.commit, { versions })).toBe(
        `the front refusal-guard census is not complete at the input hash ${inputHash(red.repo, red.commit, "front", versions).slice(0, 12)}: jobs/C-1: the census at ${red.commit.slice(0, 12)} is 1/2, not 100 %: guard mutant ${mutantKey(C, block)} is neither detected nor a registered equivalent`,
      )

      // The projection of everything the unseeded run executes stops the job above its stop line, R recorded.
      const above = censusRepo(2.5 * modelK())
      const aboveCalls: Json[] = []
      await jobsRun(above.repo, above.state, fakeStages(aboveCalls, { plan: enumeration, seeded: seededFake(true) }))
      expect(aboveCalls.map((call) => call.stage)).toEqual(["enumerate"])
      expect(manifestOf(above.repo, "C-1")).toMatchObject({ outcome: "projection-above-stop-line", mutants: R, projection: { mutants: 3 }, targetsProjection: { mutants: 2 } })
      expect(manifestOf(above.repo, "C-1").reason).toMatch(/^projected [0-9.]+ machine-h for 3 mutant\(s\) \(2 census mutant\(s\), [0-9.]+ machine-h of them, and 1 the seed does not hold\), above the stop line/)
    })

    it("T-P2-155: a census naming no mutants refuses a package the selector does not cover, and one whose selection is empty", async () => {
      expect(jobProblem({ id: "C-1", kind: "guard-census", package: "translate", commit: "a".repeat(40), requester: "T-P2-155", stopLine: 5 }, ["front", "translate"])).toBe(
        'a guard census without mutants is selected by T-P2-155\'s selector, which selects in front only; got "translate"',
      )
      expect(jobProblem({ id: "C-1", kind: "guard-census", package: "front", commit: "a".repeat(40), requester: "T-P2-155", stopLine: 5 })).toBeNull()
      // a.ts emits no TSL-E code: the selector chooses nothing, and the census is refused before any run.
      const { repo, state, commit } = spoolRepo((at) => [{ id: "C-1", kind: "guard-census", package: "front", commit: at, requester: "T-P2-155", stopLine: 5 }])
      const calls: Json[] = []
      await jobsRun(repo, state, fakeStages(calls))
      expect(calls.map((call) => call.stage)).toEqual(["enumerate"])
      expect(manifestOf(repo, "C-1")).toMatchObject({ outcome: "refused", reason: `the selector chose no guard mutant of front at ${commit}` })
    })

    it("status lists queued, running and finished jobs with the report sha256", async () => {
      const { repo, state, commit } = spoolRepo((at) => [survey(at), survey(at, { id: "S-2", stopLine: 0.0001 }), survey(at, { id: "S-3" })])
      expect(jobStatusLines({ repo, stateDir: state })).toEqual([
        "jobs: idle",
        `job S-1: queued (survey front at ${commit.slice(0, 12)} for T-P2-124)`,
        `job S-2: queued (survey front at ${commit.slice(0, 12)} for T-P2-124)`,
        `job S-3: queued (survey front at ${commit.slice(0, 12)} for T-P2-124)`,
      ])
      // Run S-1 and S-2 only (S-3 is filed after them on main).
      const spool = JSON.parse(readFileSync(path.join(repo, JOBS_PATH), "utf8"))
      const [, , third] = spool.jobs
      writeFileSync(path.join(repo, JOBS_PATH), JSON.stringify({ ...spool, jobs: spool.jobs.slice(0, 2) }))
      commitAll(repo, "plan: S-3 not yet")
      await jobsRun(repo, state, fakeStages([], { netTime: 3_600_000 / 4 }))
      writeFileSync(path.join(repo, JOBS_PATH), JSON.stringify({ ...spool, jobs: [...spool.jobs.slice(0, 2), third] }))
      commitAll(repo, "plan: S-3")
      const release = takeLock(state, process.pid, JOBS_LOCK) as () => void
      writeFileSync(path.join(state, JOBS_LOCK, "job"), "S-3\n")
      try {
        const sha = manifestOf(repo, "S-1").reportSha256
        const lines = jobStatusLines({ repo, stateDir: state })
        expect(lines[0]).toMatch(new RegExp(`^jobs: running S-3 \\(pid ${process.pid} since `))
        expect(lines.slice(1)).toEqual([
          `job S-1: published 2026-12-15 (survey front at ${commit.slice(0, 12)} for T-P2-124), strict 75.00 % (not an attestation), 0.00 worker-h, k 0.000, report sha256 ${sha}`,
          `job S-2: projection-above-stop-line 2026-12-15 (survey front at ${commit.slice(0, 12)} for T-P2-124), 0.00 worker-h, k 0.000: projected 0.1 machine-h for 4 mutant(s), above the stop line of 0.0001 machine-h: no run started`,
          `job S-3: running (survey front at ${commit.slice(0, 12)} for T-P2-124)`,
        ])
        expect(statusLines({ repo, stateDir: state })).toEqual(expect.arrayContaining([`job S-3: running (survey front at ${commit.slice(0, 12)} for T-P2-124)`]))
      } finally {
        release()
      }
      // An unreadable spool is reported, not thrown.
      writeFileSync(path.join(repo, JOBS_PATH), "{")
      commitAll(repo, "plan: broken spool")
      expect(jobStatusLines({ repo, stateDir: state })[1]).toMatch(/^jobs: the spool cannot be read: .*does not parse/)
      expect(await jobsRun(repo, state, fakeStages([]))).toMatchObject({ error: expect.stringMatching(/does not parse/) })
    })

    it("the CLI runs the spool with `jobs`; its exit status", async () => {
      expect(parseArgs(["jobs", "--state-dir", "/x"])).toEqual({ command: "jobs", stateDir: "/x" })
      expect(() => parseArgs(["jobs", "--packages", "tsir"])).toThrow("--packages is an option of run")
      const io = () => ({ out: "", err: "", stdout: { write(this: Json, s: string) { this.out += s } }, stderr: { write(s: string) { void s } } })
      const state = mkdtempSync(path.join(tmpdir(), "tsl-runner-jobs-cli-"))
      dirs.push(state)
      const never = async () => expect.unreachable()
      const exit = (outcome: Json) => main(["jobs", "--state-dir", state], io() as Json, never as Json, (async () => outcome) as Json)
      // main points TMPDIR at the state directory (removed after this file): restore it for the files after this one.
      const saved = process.env.TMPDIR
      try {
        expect(await exit({ busy: true })).toBe(0)
        expect(await exit({ commit: "c", results: [{ outcome: "published" }, { outcome: "failed" }, { outcome: "refused" }] })).toBe(0)
        expect(await exit({ commit: "c", results: [{ outcome: "unpublished" }] })).toBe(1)
        expect(await exit({ commit: "c", error: "spool" })).toBe(1)
        expect(await exit({ commit: "c", results: [], pushError: "x" })).toBe(1)
        expect(process.env.TMPDIR).toBe(path.join(state, "tmp"))
      } finally {
        if (saved === undefined) delete process.env.TMPDIR
        else process.env.TMPDIR = saved
      }
    })

    it("the jobs units run `jobs` as a nice, idle-class guest under their own timer", () => {
      const unit = (name: string) => parseUnit(readFileSync(path.join(REPO, "scripts/mutation-runner", name), "utf8"))
      const { Service } = unit("tsl-mutation-jobs.service")
      expect(present(Service).ExecStart).toEqual([`/bin/sh -c 'exec node "$TSL_REPO/scripts/mutation-runner.mjs" jobs'`])
      expect(Service).toMatchObject({ Type: ["oneshot"], Nice: ["19"], IOSchedulingClass: ["idle"], TimeoutStartSec: ["infinity"], KillMode: ["control-group"], EnvironmentFile: ["%h/.config/tsl-mutation-runner.env"] })
      const { Timer, Install } = unit("tsl-mutation-jobs.timer")
      expect(present(Timer).Unit).toEqual(["tsl-mutation-jobs.service"])
      expect(present(Install).WantedBy).toEqual(["timers.target"])
    })

    it("a job whose record cannot be written is unpublished and stays queued", async () => {
      const { repo, state } = spoolRepo((at) => [survey(at, { stopLine: 0.00001 })])
      const lock = path.join(repo, ".git", `${LEDGER_REF}.lock`)
      mkdirSync(path.dirname(lock), { recursive: true })
      writeFileSync(lock, "")
      let outcome: Json
      try {
        outcome = await jobsRun(repo, state, fakeStages([]))
      } finally {
        rmSync(lock, { force: true })
      }
      expect(outcome.results).toMatchObject([{ id: "S-1", outcome: "unpublished", error: expect.stringMatching(/^Command failed: git update-ref refs\/heads\/mutation-ledger /) }])
      expect(outcome.push).toBeUndefined()
      expect((await passOf(jobsRun(repo, state, fakeStages([])))).results).toMatchObject([{ id: "S-1", outcome: "projection-above-stop-line" }])
    })

    it("runOnce's stages wait in the attestation slot: a running job never holds them back", async () => {
      const state = mkdtempSync(path.join(tmpdir(), "tsl-runner-jobs-att-"))
      dirs.push(state)
      // Even a slot option naming the job kind cannot move the attestation run into the job slot.
      const slot = { kind: "job", sampleLoad: () => 1, countRunning: () => ({ attestation: 0, job: 1, other: 0 }), sleep: async () => Promise.reject(new Error("waited behind a job")) }
      const outcome = await passOf(runOnce({ repo: root, stateDir: state, packages: ["demo"], stages: stages({ cold: () => Promise.reject(new Error("boom")) }), slot, log: () => {}, now: day("2026-02-16"), env: { ...RUN_ENV, TSL_LEDGER_PUSH: "0" } }))
      expect(outcome.results).toMatchObject([{ package: "demo", outcome: "failed", error: "boom" }])
    })

    it("a worker's mutate: the scoped list, the survey list, never both; the caller's shell never sets either", () => {
      expect(workerMutate({ [MUTATE_ENV]: `${A},${B}` }, "/nowhere")).toEqual([A, B])
      expect(workerMutate({ [MUTATE_ENV]: "" }, "/nowhere")).toBeUndefined()
      expect(workerMutate({}, "/nowhere")).toBeUndefined()
      expect(() => workerMutate({ [MUTATE_ENV]: A, [SCOPE_ENV]: "front-core" }, "/nowhere")).toThrow(/are exclusive/)
      const { repo } = spoolRepo(() => [])
      writeFileSync(path.join(repo, ".plan/mutation-scope.json"), JSON.stringify({ "front-core": [A], "front-rest": [B] }))
      expect(workerMutate({ [SCOPE_ENV]: "front-core", [MUTATE_ENV]: "" }, repo)).toEqual([A])
      expect(ledgerWorkerEnv({ [MUTATE_ENV]: A, KEEP: "1" })).toEqual({ KEEP: "1" })
      expect(ledgerWorkerEnv({ [MUTATE_ENV]: A }, { [MUTATE_ENV]: B })).toEqual({ [MUTATE_ENV]: B })
    })

    it("an attestation publish that loses its compare-and-swap to a job record is rebuilt on the new head, not lost", () => {
      // The fixture's real green attestation at C1 (beforeAll), published again into a clone with no ledger.
      const dir = outcomes.green.results[0].dir as string
      const evidence = JSON.parse(gunzipSync(execFileSync("git", ["show", `${LEDGER_REF}:${dir}/evidence.json.gz`], { cwd: root, maxBuffer: 64 * 1024 * 1024, timeout: LIMIT_MS, killSignal: "SIGKILL" })).toString("utf8"))
      const clone = mkdtempSync(path.join(tmpdir(), "tsl-runner-jobs-clone-"))
      dirs.push(clone)
      git(clone, "clone", "-q", "--no-checkout", root, ".")
      let job: string | undefined
      let swaps = 0
      const published = publishAttestation(evidence, {
        root: clone,
        date: "2026-12-15",
        beforeSwap: (attempt: number) => {
          swaps++
          if (attempt === 1) job = publishJob(clone, { format: JOB_RECORD_FORMAT, attestation: false, id: "S-9", kind: "survey", package: "demo", commit: C1, requester: "T-P2-124", outcome: "refused", reason: "r" }) as string
        },
      })
      expect(swaps).toBe(2)
      expect(git(clone, "rev-parse", LEDGER_REF)).toBe(published.ledgerCommit)
      expect(git(clone, "rev-parse", `${published.ledgerCommit}^`)).toBe(job)
      expect(git(clone, "ls-tree", "-r", "--name-only", LEDGER_REF).split("\n").sort()).toEqual([`${dir}/evidence.json.gz`, `${dir}/manifest.json`, `${dir}/report.json.gz`, "jobs/S-9/manifest.json"].sort())
      // A swap on a ledger nobody moved (its ref locked) is a real failure, thrown at once.
      const locked = mkdtempSync(path.join(tmpdir(), "tsl-runner-jobs-clone-"))
      dirs.push(locked)
      git(locked, "clone", "-q", "--no-checkout", root, ".")
      let tries = 0
      const lock = path.join(locked, ".git", `${LEDGER_REF}.lock`)
      try {
        expect(() => publishAttestation(evidence, { root: locked, beforeSwap: () => void (tries++, writeFileSync(lock, "")) })).toThrow(/cannot lock ref/)
      } finally {
        rmSync(lock, { force: true })
      }
      expect(tries).toBe(1)
      // A publish that keeps losing to another writer gives up after exactly LEDGER_CAS_ATTEMPTS swaps.
      const contended = mkdtempSync(path.join(tmpdir(), "tsl-runner-jobs-clone-"))
      dirs.push(contended)
      git(contended, "clone", "-q", "--no-checkout", root, ".")
      let lost = 0
      expect(() =>
        publishAttestation(evidence, {
          root: contended,
          date: "2026-12-15",
          beforeSwap: (attempt: number) => {
            lost++
            publishJob(contended, { format: JOB_RECORD_FORMAT, attestation: false, id: `S-${attempt}`, kind: "survey", package: "demo", commit: C1, requester: "T-P2-124", outcome: "refused", reason: "r" })
          },
        }),
      ).toThrow(/cannot lock ref/)
      expect(lost).toBe(LEDGER_CAS_ATTEMPTS)
      expect(git(contended, "ls-tree", "-r", "--name-only", LEDGER_REF).split("\n").filter((file) => file.startsWith(dir))).toEqual([])
    })

    it("a ledger write that loses its compare-and-swap to the other runner process is rebuilt on the new head", () => {
      const { repo, commit } = spoolRepo(() => [])
      const head = publishJob(repo, { format: JOB_RECORD_FORMAT, attestation: false, id: "X-0", kind: "survey", package: "front", commit, requester: "T-P2-1", outcome: "refused", reason: "r" }) as string
      // Another writer moves the ledger just before the swap of the first attempt.
      let moved: string | null = null
      const written = commitToLedger(repo, head, { "jobs/X-1/manifest.json": { id: "X-1" } }, "x-1", () => true, (attempt: number) => {
        if (attempt === 1) moved = commitToLedger(repo, head, { "heartbeat/front.json": { id: "beat" } }, "beat")
      })
      expect(git(repo, "rev-parse", LEDGER_REF)).toBe(written)
      expect(git(repo, "rev-parse", `${written}^`)).toBe(moved)
      expect(git(repo, "ls-tree", "-r", "--name-only", LEDGER_REF).split("\n")).toEqual(["heartbeat/front.json", "jobs/X-0/manifest.json", "jobs/X-1/manifest.json"])
      // A swap that fails on a ledger nobody moved (here: its ref is locked) is a real failure, not retried.
      const current = git(repo, "rev-parse", LEDGER_REF)
      const refLock = path.join(repo, ".git", `${LEDGER_REF}.lock`)
      let attempts = 0
      try {
        expect(() => commitToLedger(repo, current, { "jobs/X-2/manifest.json": { id: "X-2" } }, "x-2", () => true, () => void (attempts++, writeFileSync(refLock, "")))).toThrow(/cannot lock ref/)
      } finally {
        rmSync(refLock, { force: true })
      }
      expect([attempts, git(repo, "rev-parse", LEDGER_REF)]).toEqual([1, current])
      // A writer that keeps losing gives up after LEDGER_CAS_ATTEMPTS swaps.
      let lost = 0
      expect(() => commitToLedger(repo, current, { "jobs/X-3/manifest.json": { id: "X-3" } }, "x-3", () => true, () => void (lost++, commitToLedger(repo, git(repo, "rev-parse", LEDGER_REF), { [`heartbeat/n${lost}.json`]: {} }, "beat")))).toThrow(/cannot lock ref/)
      expect(lost).toBe(LEDGER_CAS_ATTEMPTS)
      // A record is immutable: the same id is not written twice.
      expect(publishJob(repo, { format: JOB_RECORD_FORMAT, attestation: false, id: "X-0", kind: "survey", package: "front", commit, requester: "T-P2-1", outcome: "refused", reason: "again" })).toBeNull()
    })
  })

  describe("T-P4-27: the jobs pass re-reads the spool at refs/heads/main before each job", () => {
    /** Commits a new spool on main: `edit` maps the jobs of the committed spool to the new list. */
    const respool = (repo: string, edit: (jobs: Json[]) => Json[]) => {
      const spool = JSON.parse(readFileSync(path.join(repo, JOBS_PATH), "utf8"))
      writeFileSync(path.join(repo, JOBS_PATH), JSON.stringify({ ...spool, jobs: edit(spool.jobs) }, null, 2))
      return commitAll(repo, "plan: jobs changed")
    }
    /** Fake stages whose enumeration calls `during(id)` while the job `id` runs (a plan commit lands mid-pass). */
    const duringStages = (calls: Json[], during: (id: string) => void) => {
      const stages = fakeStages(calls)
      return {
        ...stages,
        enumerate: (pkg: string, options: Json) => {
          during(path.basename(options.root))
          return stages.enumerate(pkg, options)
        },
      }
    }
    const ranIds = (outcome: Json) => outcome.results.map((r: Json) => [r.id, r.outcome])

    it("(a) a job withdrawn between two jobs is skipped and gets no record", async () => {
      const { repo, state } = spoolRepo((at) => [survey(at), survey(at, { id: "S-2" }), survey(at, { id: "S-3" })])
      const lines: string[] = []
      const outcome = await passOf(jobsRun(repo, state, duringStages([], (id) => id === "S-1" && respool(repo, (jobs) => jobs.filter((job) => job.id !== "S-2"))), { log: (line: string) => lines.push(line) }))
      expect(ranIds(outcome)).toEqual([
        ["S-1", "published"],
        ["S-3", "published"],
      ])
      expect(() => manifestOf(repo, "S-2")).toThrow()
      expect(lines.some((line) => / re-pinned refs\/heads\/main at [0-9a-f]{40}: 2 job\(s\) in \.plan\/mutation-jobs\.json, 1 queued$/.test(line))).toBe(true)
    })

    it("(b) a retargeted job runs at its new commit with its new stop line, never in the form the pass began with", async () => {
      const { repo, state, commit } = spoolRepo((at) => [survey(at), survey(at, { id: "S-2" })])
      const target = git(repo, "rev-parse", "HEAD")
      expect(target).not.toBe(commit)
      const calls: Json[] = []
      const outcome = await passOf(jobsRun(repo, state, duringStages(calls, (id) => id === "S-1" && respool(repo, (jobs) => jobs.map((job) => (job.id === "S-2" ? { ...job, commit: target, stopLine: 0.00001 } : job))))))
      expect(ranIds(outcome)).toEqual([
        ["S-1", "published"],
        ["S-2", "projection-above-stop-line"],
      ])
      expect(manifestOf(repo, "S-2")).toMatchObject({ commit: target, stopLine: 0.00001, outcome: "projection-above-stop-line" })
      expect(manifestOf(repo, "S-1")).toMatchObject({ commit })
    })

    it("(c) a job appended during the pass runs in the same pass", async () => {
      const { repo, state, commit } = spoolRepo((at) => [survey(at)])
      const outcome = await passOf(jobsRun(repo, state, duringStages([], (id) => id === "S-1" && respool(repo, (jobs) => [...jobs, survey(commit, { id: "S-2" })]))))
      expect(ranIds(outcome)).toEqual([
        ["S-1", "published"],
        ["S-2", "published"],
      ])
      expect(outcome.commit).not.toBe(git(repo, "rev-parse", "HEAD"))
    })

    it("(d) request order is unchanged otherwise; a job withdrawn while it runs is not stopped and the log names it", async () => {
      const { repo, state } = spoolRepo((at) => [survey(at), survey(at, { id: "S-2" }), survey(at, { id: "S-3" })])
      const order: string[] = []
      const quiet = await passOf(jobsRun(repo, state, duringStages([], (id) => void order.push(id))))
      expect(ranIds(quiet).map(([id]: string[]) => id)).toEqual(["S-1", "S-2", "S-3"])
      expect(order).toEqual(["S-1", "S-2", "S-3"])
      // A second pass starts at the first job with no record: here none, so it runs nothing.
      expect((await passOf(jobsRun(repo, state, duringStages([], (id) => void order.push(id))))).results).toEqual([])
      expect(order).toEqual(["S-1", "S-2", "S-3"])
      // Appended jobs run after the queued ones, in their request order; S-4 is withdrawn while it runs.
      const again = spoolRepo((at) => [survey(at), survey(at, { id: "S-2" })])
      const lines: string[] = []
      const appended = await jobsRun(
        again.repo,
        again.state,
        duringStages([], (id) => {
          if (id === "S-1") respool(again.repo, (jobs) => [...jobs, survey(again.commit, { id: "S-4" }), survey(again.commit, { id: "S-3" })])
          if (id === "S-4") respool(again.repo, (jobs) => jobs.filter((job) => job.id !== "S-4"))
        }),
        { log: (line: string) => lines.push(line) },
      )
      expect(ranIds(appended).map(([id]: string[]) => id)).toEqual(["S-1", "S-2", "S-4", "S-3"])
      expect(manifestOf(again.repo, "S-4")).toMatchObject({ outcome: "published" })
      expect(lines.filter((line) => line.includes("while it ran"))).toEqual([expect.stringMatching(/job S-4 was withdrawn from \.plan\/mutation-jobs\.json while it ran \(a running job is not stopped\)$/)])
    })

    it("a job changed while it runs is logged; an unpublished job is not retried in the same pass; an unreadable re-read ends the pass", async () => {
      const changed = spoolRepo((at) => [survey(at), survey(at, { id: "S-2" })])
      const lines: string[] = []
      await jobsRun(changed.repo, changed.state, duringStages([], (id) => id === "S-1" && respool(changed.repo, (jobs) => jobs.map((job) => (job.id === "S-1" ? { ...job, stopLine: 3 } : job)))), { log: (line: string) => lines.push(line) })
      expect(lines.filter((line) => line.includes("while it ran"))).toEqual([expect.stringMatching(/job S-1 was changed in \.plan\/mutation-jobs\.json while it ran/)])
      // The ledger ref is locked for the whole pass: S-1 is unpublished once, not retried in a loop; S-2 too.
      const locked = spoolRepo((at) => [survey(at, { stopLine: 0.00001 }), survey(at, { id: "S-2", stopLine: 0.00001 })])
      const lock = path.join(locked.repo, ".git", `${LEDGER_REF}.lock`)
      mkdirSync(path.dirname(lock), { recursive: true })
      writeFileSync(lock, "")
      let outcome: Json
      let attempts = 0
      try {
        // A pass that retried an unpublished job would loop while the lock stays: after two attempts it is removed.
        outcome = await jobsRun(locked.repo, locked.state, duringStages([], () => void (++attempts > 2 && rmSync(lock, { force: true }))))
      } finally {
        rmSync(lock, { force: true })
      }
      expect(ranIds(outcome).map(([id, result]: string[]) => `${id} ${result}`)).toEqual(["S-1 unpublished", "S-2 unpublished"])
      expect(attempts).toBe(2)
      // A spool that stops parsing mid-pass ends it with the error; the records already written stay.
      const broken = spoolRepo((at) => [survey(at), survey(at, { id: "S-2" })])
      const ended = await passOf(jobsRun(
        broken.repo,
        broken.state,
        duringStages([], (id) => {
          if (id !== "S-1") return
          writeFileSync(path.join(broken.repo, JOBS_PATH), "{")
          commitAll(broken.repo, "plan: broken spool")
        }),
      ))
      expect(ranIds(ended)).toEqual([["S-1", "published"]])
      expect(ended.error).toMatch(/does not parse/)
      expect(ended.commit).toBe(git(broken.repo, "rev-parse", "HEAD~1"))
    })
  })
})
