#!/usr/bin/env node
// The dedicated mutation runner (T-P2-101, D-15 decisions 2, 6 and 11): attests `main` package by package into the
// orphan branch `mutation-ledger`, from a clean worktree it owns, never from an agent session.
//
// One run (`run`):
//   1. takes the runner lock <state>/runner.lock (one run at a time; a lock whose pid is dead is stale and replaced);
//      it never takes `.git/tsl-main.lock` and never switches, edits or commits in the primary checkout;
//   2. pins C = refs/heads/main of the local repository (no fetch; the only network operation is the ledger push of
//      step 5) and adds a detached worktree at C in <state>/worktrees/<C> (`git worktree add --detach`), then
//      `pnpm install --offline --frozen-lockfile` there;
//   3. for each unit (default EXIT_PACKAGES of scripts/mutation-policy.mjs: tsir, translate, front-core, in that order,
//      D-16; front-core is a scoped front attestation over `.plan/mutation-scope.json#front-core`, the worker mutating
//      exactly that list): computes the T-P2-96 input hash at C; skips
//      the package when the ledger already holds an attestation at that input hash; otherwise, each Stryker stage after
//      the load back-off (waitForSlot): the T-P2-94 enumeration at C, then the audit profile (D-15 decision 8, T-P2-100:
//      auditRuns, TSL_STRYKER_PROFILE=audit): Phase A, a cold full-scope non-incremental run, and, when Phase A set
//      `ignoreStatic` (translate), Phase B (its only-static mutants) and Phase C (its hybrid Killed or Timeout mutants),
//      each a seeded full-scope re-run with `ignoreStatic` off; every phase run waits for its own slot and runs at the
//      concurrency of the load that admitted it. Then, after one more wait, `attest` (scripts/mutation-ledger.mjs: the
//      T-P2-98 timeout re-confirmation through the seeded primitive, then verify and publish to `mutation-ledger`). No
//      package is skipped for `ignoreStatic`: the evidence carries every phase run, each recording its phase;
//   4. files requests: a red attestation (strict full-denominator score < 80) appends a filing request with its
//      survivors file to the ledger; a package that could not be attested while its latest attestation is older than
//      STALE_DAYS appends a stale request (once per stale attestation). The orchestrator turns a request into a §5-locked
//      plan commit; the runner never edits `main`, a task file or a tracker;
//   5. pushes the ledger (T-P4-20): `git push <remote> refs/heads/mutation-ledger:refs/heads/mutation-ledger` from the
//      repository, fast-forward only (never --force, never a `+` refspec, never another ref), so the nightly liveness
//      check, which reads origin's ledger, sees each attestation, heartbeat and filing request of the run. It runs after
//      the package loop whether the packages were attested, skipped with a heartbeat or failed; a busy run pushes
//      nothing. <remote> is $TSL_LEDGER_REMOTE, default origin; TSL_LEDGER_PUSH=0 disables the step (`ledger push:
//      disabled`, for an operator who pushes by hand). It never prompts (GIT_TERMINAL_PROMPT=0, and GIT_SSH_COMMAND
//      defaults to `ssh -o BatchMode=yes` plus ssh's own connect and keep-alive bounds, LEDGER_SSH_OPTIONS, when
//      neither GIT_SSH_COMMAND nor GIT_SSH is set), so a missing credential fails fast. It is bounded in time (T-P4-21):
//      git runs in a process group of its own, and a push still running after $TSL_LEDGER_PUSH_TIMEOUT seconds (default
//      LEDGER_PUSH_TIMEOUT_S, 300) is killed with that whole group, ssh included, and reported as `ledger push failed:
//      … timed out …`, so a stalled connection never holds the runner lock or the oneshot unit (TimeoutStartSec=infinity)
//      for ever. A failed push (`ledger push failed: …`, e.g. a remote ledger that diverged, or the time bound) makes
//      `run` exit 1, still releases the lock and removes the worktree, and is retried by the next run, because every run
//      pushes;
//   6. removes the worktree (also on failure; a worktree a killed run left behind is removed at the next start).
//
// Saved Phase A (T-P4-25): Phase A of a full package takes about a day (translate: 27 h), and a failure after it used
// to lose it with the worktree. Before Phase B starts, the runner saves the Phase A run with its package, commit, input
// hash and versions to <state>/phase-a/<pkg>/<commit>/phase-a.json (written in chunks, outside the worktree). A later
// run of the same package at the same commit and input hash resumes from it at Phase B instead of re-running Phase A;
// the resumed run must still be what auditRuns records for Phase A (isResumablePhaseA: cold, full scope, dry run green,
// not incremental), and the evidence is verified as before. The saved run is removed once the package is attested (or
// skipped as already attested), and every saved run of a commit that is no longer the pinned main is removed at the
// start of a run. A failure logs the error's stack, not only its message.
//
// Heartbeat (T-P4-16): a package skipped because the ledger already attests main's input hash posts a heartbeat,
// `heartbeat/<pkg>.json` on the ledger (the date, main's commit, the input hash and the attestation it confirms), at
// most once per package, day and input hash. The nightly liveness check (`liveness`, read by .github/workflows/nightly.yml)
// accepts a package whose newest attestation is older than STALE_DAYS when a heartbeat within the bound confirms that
// attestation's input hash: a live runner whose main inputs have not changed attests nothing new, and is still live.
// A heartbeat alone is never liveness: a package with no attestation fails.
//
// front-rest (D-16 decision 2c) is advisory: never attested, never in liveness, never a filing request. It is measured
// only in an idle slot: after a run whose every exit unit was skipped as already attested, when the operator opted in
// with TSL_RUNNER_ADVISORY=1 (a front-rest cold run takes days and would hold the runner, so the next attestation of a
// new main; a front-rest survey can instead be a spool job, T-P2-156), or when named in `--packages`. The measurement
// is one cold run over the committed front-rest list, scored against the enumeration restricted to it, and posted as a
// non-attestation summary `advisory/<unit>/<commit>/<input hash>/summary.json`, logged as "front-rest: N at <sha>
// (advisory, D-16)".
//
// The job spool (T-P2-156, D-16 decision 3): only this runner starts Stryker-class processes, so the area surveys and
// the guard census that agents used to start themselves are jobs it runs. The request format is a committed spool,
// JOBS_PATH (`.plan/mutation-jobs.json`, `{ "format": "tsl-mutation-jobs/1", "jobs": [ … ] }`), appended only by
// §5-locked plan commits on `main` (the orchestrator files a job like a task): chosen over a filing request on the
// ledger because agents then never write the ledger, a job is reviewed and ordered like any plan change, and the
// runner still never writes `main` (it reads the spool at refs/heads/main). A job names `id`, `kind` (`survey` |
// `guard-census`), `package`, `commit` (any commit in the repository's object store, e.g. an area branch head: the
// runner never fetches), `requester` (a task id) and `stopLine` (machine-hours); a survey adds `scope` (the source
// files it mutates); a census may add `mutants` (else the runner selects them at the job's commit with T-P2-155's
// selector, scripts/mutation-guard-census.mjs) and `seed` (ledger reports at the same commit; without one, every
// mutant of the package runs, and the projection counts them).
// `jobs` (the second systemd unit, tsl-mutation-jobs) takes its own lock `<state>/jobs.lock` and runs each job without a
// record, in request order, in a detached worktree `<state>/job-worktrees/<id>`. Before each job it re-pins
// refs/heads/main and re-reads the spool (T-P4-27): the next job is the first one in request order that is in the spool
// as it stands then, has no record and has not run in this pass, so a job withdrawn during a pass never runs, a
// retargeted job (commit, scope, stop line) runs only in its current form, and a job appended during a pass runs in it.
// A job that is withdrawn or changed while it runs is not stopped; the log names it. A survey enumerates the scope with
// covering-test time, publishes a projection record and runs nothing when the projection (D-20's calibrated cost model,
// costProjection at admissionK) is above the stop line, else runs it cold (profile iterate) and checks byte-equality
// and the mutant set; a census runs the seeded primitive at full scope. Every Stryker stage of a job is metered
// (D-20 decision 1): elapsed time × the stage's concurrency, sampled each minute; when the job's measured worker-h
// reach its stop line the stage's Stryker worker is killed and the record is `aborted-over-budget`, with no report
// and no score. Every record carries `measured { wallMs, concurrencySamples, workerH, k }`. Each job publishes `jobs/<id>/manifest.json` (`attestation: false`, `kind`, the outcome, the score or the
// census outcomes, the report sha256) with `report.json.gz` and `evidence.json.gz` on the ledger, never under
// `attestations/`: a job record is progress evidence only (D-15 decision 1), the verifier refuses it (its `format`
// clause) and steps 66 and 67 never count it. Slots: of the §14 cap of 2, one is the attestation run's and one the job
// run's (slotAdmits over strykerRunsByOwner, the runs under each lock holder's pid plus everyone else's): an
// attestation stage never waits for a job beyond the job's current stage, and a job stage leaves a slot free for
// attestations unless no attestation is queued or running (no live holder of the runner lock): then it may borrow the
// attestation slot (D-20 decision 2), the sum still under the cap; all with the load-24 back-off. `status` lists the
// jobs: queued, running, finished with their measured worker-h, k and report sha256.
//
// Incremental reuse (D-15 decision 7, T-P2-97) is limited to what the T-P2-96 verifier accepts: an identical input hash
// (the package is already attested: skipped). A seed from an earlier commit is not a run of the evidence at C, so the
// verifier's `kind` clause refuses it (seedFrom must name earlier runs of the same evidence); any other change runs cold.
//
// Install (systemd --user, timer-driven continuous mode; units in scripts/mutation-runner/):
//   printf 'TSL_REPO=%s\nPATH=%s\n' "$PWD" "$PATH" > ~/.config/tsl-mutation-runner.env     # from the primary checkout
//   mkdir -p ~/.config/systemd/user
//   ln -sf "$PWD"/scripts/mutation-runner/tsl-mutation-{runner,jobs}.{service,timer} ~/.config/systemd/user/
//   systemctl --user daemon-reload && systemctl --user enable --now tsl-mutation-runner.timer tsl-mutation-jobs.timer
// Push access (step 5): the user service pushes mutation-ledger to origin without a prompt, so it needs an SSH key it
//   can use with no passphrase prompt: add GIT_SSH_COMMAND (e.g. `ssh -i ~/.ssh/<key> -o BatchMode=yes`) or
//   SSH_AUTH_SOCK (a running agent's socket) to ~/.config/tsl-mutation-runner.env. The runner's GIT_SSH_COMMAND default
//   overrides any `core.sshCommand` of the repository's git config, so configure ssh in that env file, not in git config;
//   an own GIT_SSH_COMMAND or GIT_SSH replaces the default whole (keep `-o BatchMode=yes` in it; the push's time bound
//   still applies). TSL_LEDGER_PUSH_TIMEOUT=<seconds> in the same file changes the push's time bound. Check it after a run:
//   journalctl --user -u tsl-mutation-runner | grep 'ledger push'   (`ledger push: <old>..<new>` or `up to date`;
//   `ledger push failed: …` means no access or a diverged remote ledger: the run exits 1 until it is fixed).
// Start now:   systemctl --user start tsl-mutation-runner.service   (or by hand: nice -n 19 ionice -c3 node scripts/mutation-runner.mjs run)
//              systemctl --user start tsl-mutation-jobs.service     (the spool; by hand: nice -n 19 ionice -c3 node scripts/mutation-runner.mjs jobs)
// Stop:        systemctl --user stop tsl-mutation-runner.service    (kills its Stryker workers; disable the timer to stop for good:
//              systemctl --user disable --now tsl-mutation-runner.timer); by hand: kill the pid in <state>/runner.lock/owner
// Status:      node scripts/mutation-runner.mjs status   (lock holders, latest attestation per package, filing requests, jobs)
//              systemctl --user status tsl-mutation-runner.service tsl-mutation-runner.timer
// Logs:        <state>/runner.log (the runner's own lines) and journalctl --user -u tsl-mutation-runner (everything,
//              Stryker's output included). <state> is $TSL_MUTATION_RUNNER_STATE, else $XDG_STATE_HOME/tsl-mutation-runner,
//              else ~/.local/state/tsl-mutation-runner: outside the primary checkout.
//
// PROTOCOL §14: a run counts as one of the agent slots while it holds the runner lock, and its Stryker workers
// (`mutation-ledger.mjs --worker`, `mutation-enumerate.mjs --worker`) count against the machine-wide cap of 2 runs.
// Before each Stryker stage (the enumeration, each audit phase run A, B and C, and the attest stage with its
// re-confirmation run; a job's enumeration and run) it waits until the 1-minute load is at most 24 and its slot is
// free (slotAdmits; strykerRunsByOwner counts runs, not the shells that wrap them or the workers they start, and the
// sum of its counts is the combined `pgrep` count of PROTOCOL §14). Every Phase B and C run is a Stryker run of its own
// under that cap.
import "./lib/handed-over.mjs"
import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { homedir, loadavg, tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { gunzipSync, gzipSync } from "node:zlib"
import { canonicalJson, enumerate as enumeratePackage } from "./mutation-enumerate.mjs"
import { currentVersions } from "./mutation-incremental.mjs"
import { ADVISORY_PACKAGES, EXIT_PACKAGES, unitOf } from "./mutation-policy.mjs"
import { CENSUS_PACKAGE, censusVerdict, equivalentKeys, registerAt, selectGuardMutants, sourcesAt } from "./mutation-guard-census.mjs"
import {
  EVIDENCE_FORMAT,
  JOB_KINDS,
  LEDGER_BRANCH,
  LEDGER_CAS_ATTEMPTS,
  LEDGER_REF,
  LOAD_LIMIT,
  MUTATE_ENV,
  SCOPE_ENV,
  scopeMutate,
  attest as attestEvidence,
  auditRuns,
  casUpdateRef,
  coldRun,
  gitSource,
  inputHash,
  isFlakyOnlyKill,
  isResumablePhaseA,
  latestAttestations,
  ledgerHead,
  mergeReports,
  normalizeReport,
  parseJson,
  readAttestation,
  readJsonFile,
  reportKeys,
  seededRerun,
  stackFrames,
  writeJsonFile,
} from "./mutation-ledger.mjs"
import { BREAK, HIT_LIMIT_REASON, PACKAGES, formatScore, fullDenominatorScore } from "../stryker.config.gate.mjs"

const SELF = fileURLToPath(import.meta.url)
const ROOT = path.resolve(path.dirname(SELF), "..")

/** The format tag of a filing request on the ledger. */
export const REQUEST_FORMAT = "tsl-mutation-filing-request/1"

/** Machine-wide cap on concurrent Stryker runs (PROTOCOL §14). */
export const STRYKER_CAP = 2

/**
 * Whether a process's argv is a Stryker run: an agent's run (argv[0] relabelled `exec stryker run …`, PROTOCOL §14, or
 * the Stryker CLI `… stryker run …`), or a ledger or enumeration worker (`node …/mutation-ledger.mjs --worker …`,
 * `node …/mutation-enumerate.mjs --worker …`). A shell whose script merely mentions such a command is not one.
 */
export function isStrykerProcess(argv) {
  if (!Array.isArray(argv) || argv.length === 0) return false
  if (argv[0].startsWith("exec stryker run")) return true
  const script = argv[1] ?? ""
  if (/(^|\/)mutation-(ledger|enumerate)\.mjs$/.test(script) && argv[2] === "--worker") return true
  return /(^|\/)stryker(\.js)?$/.test(script) && argv[2] === "run"
}

/** The process table of Linux, from /proc: `[{ pid, ppid, argv }]` (processes that vanish while read are left out). */
export function processTable(proc = "/proc") {
  const table = []
  for (const name of readdirSync(proc)) {
    if (!/^\d+$/.test(name)) continue
    try {
      const argv = readFileSync(path.join(proc, name, "cmdline"), "utf8").split("\0").filter((arg) => arg !== "")
      const stat = readFileSync(path.join(proc, name, "stat"), "utf8")
      const ppid = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1])
      table.push({ pid: Number(name), ppid, argv })
    } catch {
      // the process exited while it was read
    }
  }
  return table
}

/**
 * The number of Stryker runs on the machine (PROTOCOL §14's cap): the Stryker processes (isStrykerProcess) none of whose
 * ancestors is one, so a run and the worker it started count once, and wrapper shells not at all.
 */
export function strykerRunning(table = processTable()) {
  const { attestation, job, other } = strykerRunsByOwner(table)
  return attestation + job + other
}

/**
 * The Stryker runs on the machine (as strykerRunning counts them) by slot (T-P2-156, D-16 decision 3): `attestation`,
 * the runs under the process `owners.attestation` (the pid holding the runner lock), `job`, the runs under
 * `owners.job` (the pid holding the job lock), and `other`, every other run (an agent's). A run belongs to the owner
 * that is the run itself or its nearest owner ancestor. Returns `{ attestation, job, other }`; their sum is the
 * combined count of `pgrep -fc 'exec stryker run'` and `pgrep -fc 'mutation-(ledger|enumerate)\.mjs --worker'`, a
 * run and the worker it started counted once.
 */
export function strykerRunsByOwner(table = processTable(), owners = {}) {
  const byPid = new Map(table.map((entry) => [entry.pid, entry]))
  const matches = new Set(table.filter((entry) => isStrykerProcess(entry.argv)).map((entry) => entry.pid))
  const slotOf = (pid) => (pid === owners.attestation ? "attestation" : pid === owners.job ? "job" : null)
  const runs = { attestation: 0, job: 0, other: 0 }
  for (const pid of matches) {
    let parent = byPid.get(pid)?.ppid
    let nested = false
    let slot = slotOf(pid)
    for (let depth = 0; parent !== undefined && parent > 1 && depth < 64; depth++) {
      if (matches.has(parent)) {
        nested = true
        break
      }
      slot ??= slotOf(parent)
      parent = byPid.get(parent)?.ppid
    }
    if (!nested) runs[slot ?? "other"]++
  }
  return runs
}

/**
 * Whether a Stryker stage of slot `kind` (`attestation` or `job`) may start with `running` Stryker runs on the machine
 * (PROTOCOL §14 cap `cap`, D-16 decision 3: one slot for attestations, one for spool jobs; D-20 decision 2: a job may
 * borrow the attestation slot while no attestation is queued or running). `running` is a number (the plain count:
 * fewer than `cap`) or strykerRunsByOwner's `{ attestation, job, other }`, optionally with `attestationIdle` (true only
 * when no attestation run holds the runner lock, i.e. none is queued, waiting or running; slotOf sets it), whose sum
 * must stay below `cap` in both slots. An attestation stage needs no attestation run of its own live; it never waits
 * for a job beyond the job's current stage, which holds at most one slot. A job stage needs no job run live; it leaves
 * one slot free for attestations (the job runs plus every run of neither slot, an agent's, stay below `cap - 1`),
 * unless `attestationIdle` is true and no attestation run is live: then it may take the idle attestation slot, still
 * under the cap, and a later attestation waits only for that stage to end (the job's next stage sees the runner lock
 * and stops borrowing).
 */
export function slotAdmits(kind, running, cap = STRYKER_CAP) {
  if (typeof running === "number") return running < cap
  const total = running.attestation + running.job + running.other
  if (total >= cap) return false
  if (kind === "job") {
    if (running.job !== 0) return false
    if (running.attestationIdle === true && running.attestation === 0) return true
    return running.job + running.other < cap - 1
  }
  return running.attestation === 0
}

const describeRunning = (running) => (typeof running === "number" ? `${running} Stryker run(s)` : `${running.attestation + running.job + running.other} Stryker run(s) (attestation ${running.attestation}, job ${running.job}, other ${running.other}${running.attestationIdle === true ? ", attestation slot idle" : ""})`)

/** The Stryker runs on the machine: their number, or by slot (strykerRunsByOwner).
 * @typedef {number | { attestation: number, job: number, other: number, attestationIdle?: boolean }} Running */
/** @typedef {(line: string) => unknown} Log */
/** What a run asks of the machine and of the clock; a test gives its own.
 * @typedef {{
 *   sampleLoad?: () => number, countRunning?: () => Running, sleep?: (ms: number) => Promise<unknown>,
 *   limit?: number, cap?: number, interval?: number, now?: () => number,
 *   every?: (ms: number, tick: () => void) => () => void, sampleEvery?: number,
 * }} Slot */
/** Every stage of a run, whatever each takes: who runs one package calls them as they come.
 * @typedef {{ [stage in keyof typeof DEFAULT_STAGES]: (...given: never[]) => unknown }} Stages */
/** What one package, or one job of the spool, came to.
 * @typedef {{ id?: string, package?: string, outcome: string, verdict?: string, dir?: string, strict?: number | null, request?: string, reason?: string, error?: string, heartbeat?: string | null, heartbeatError?: string, ledgerCommit?: string }} UnitResult */
/** What a run that held its lock came to.
 * @typedef {{ busy?: undefined, commit: string, results: UnitResult[], push?: string | null, pushError?: string, error?: string }} Pass */
/** @typedef {{ busy: true }} Busy */
/** @typedef {{ commit: string, error: string, busy?: undefined }} NoSpool */
/** @typedef {{ repo?: string | undefined, stateDir?: string | undefined, packages?: readonly string[] | undefined, ref?: string, stages?: Partial<Stages>, slot?: Slot, log?: Log, now?: () => Date, env?: Record<string, string | undefined> }} RunOptions */

/** The concurrency of a cold run at a 1-minute load of at most IDLE_LOAD (D-20 decision 2). */
export const MAX_CONCURRENCY = 6

/** The concurrency cap above IDLE_LOAD, up to a load of 12 (stryker.config.mjs's default; D-20 decision 2: "as now"). */
export const BUSY_CONCURRENCY = 4

/** The 1-minute load at or below which a run may use MAX_CONCURRENCY workers (D-20 decision 2). */
export const IDLE_LOAD = 6

/** The age (days) after which an attestation that could not be renewed is stale (D-15 decision 12's target; T-P2-108 binds it). */
export const STALE_DAYS = 7

/** The runner's state directory (worktrees, lock, log, temporary files): outside the primary checkout. */
export function stateDirOf(env = process.env) {
  if (env.TSL_MUTATION_RUNNER_STATE) return path.resolve(env.TSL_MUTATION_RUNNER_STATE)
  return path.join(env.XDG_STATE_HOME || path.join(homedir(), ".local/state"), "tsl-mutation-runner")
}

const git = (cwd, args, options = {}) =>
  execFileSync("git", args, { cwd, encoding: "utf8", input: options.input, env: options.env === undefined ? process.env : { ...process.env, ...options.env }, maxBuffer: 256 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"] }).trim()

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// ---------------------------------------------------------------------------------------------------------------
// Load back-off (PROTOCOL §14).

/**
 * The concurrency of a cold run started at 1-minute load `load` (D-20 decision 2): up to MAX_CONCURRENCY (6) at a load
 * of at most IDLE_LOAD (6), up to BUSY_CONCURRENCY (4) above it, and one worker less for every 3 load points above 12,
 * never below 1. A load above `limit` never gets here (waitForSlot waits first). Loads 0, 6, 6.5, 12, 15, 24 give
 * 6, 6, 4, 4, 3, 1.
 */
export function concurrencyFor(load, { max = MAX_CONCURRENCY, busy = BUSY_CONCURRENCY, idle = IDLE_LOAD, limit = LOAD_LIMIT } = {}) {
  if (!Number.isFinite(load) || load < 0) return 1
  return Math.max(1, Math.min(load <= idle ? max : Math.min(busy, max), Math.floor((limit - load) / 3)))
}

/**
 * Waits, with no time limit, until the 1-minute load is at most `limit` (24) and slotAdmits admits a stage of slot
 * `kind` (`attestation`, the default, or `job`) under the cap `cap` (2) with the runs `countRunning()` returns,
 * re-checking every `interval` ms (PROTOCOL §14: wait rather than start anyway). Returns the samples
 * `[{ load, running }]`, the last one admitting the run.
 * @param {Slot & { kind?: string, log?: Log }} [slot]
 * @returns {Promise<{ load: number, running: Running | null }[]>} */
export async function waitForSlot({ limit = LOAD_LIMIT, cap = STRYKER_CAP, kind = "attestation", sampleLoad = () => loadavg()[0], countRunning = strykerRunning, sleep = pause, interval = 60_000, log = () => {} } = {}) {
  const samples = []
  for (;;) {
    const load = sampleLoad()
    const running = load > limit ? null : countRunning()
    samples.push({ load, running })
    if (load <= limit && slotAdmits(kind, running, cap)) return samples
    log(`backing off${kind === "job" ? " (job slot)" : ""}: 1-minute load ${load}${running === null ? "" : `, ${describeRunning(running)}`} (limit ${limit}, cap ${cap})`)
    await sleep(interval)
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The systemd units (parsed by the test; the runner itself never reads them).

/** Parses a systemd unit file into `{ <Section>: { <Key>: [values] } }` (comments and blank lines dropped).
 * @param {string} text @returns {Record<string, Record<string, string[]>>} */
export function parseUnit(text) {
  const unit = {}
  let section
  for (const raw of text.split("\n")) {
    const line = raw.trim()
    if (line === "" || line.startsWith("#") || line.startsWith(";")) continue
    const header = /^\[(.+)\]$/.exec(line)
    if (header !== null) {
      section = unit[header[1]] ??= {}
      continue
    }
    const eq = line.indexOf("=")
    if (section === undefined || eq < 1) throw new Error(`not a unit-file line: ${raw}`)
    const key = line.slice(0, eq).trim()
    ;(section[key] ??= []).push(line.slice(eq + 1).trim())
  }
  return unit
}

// ---------------------------------------------------------------------------------------------------------------
// The runner lock and the worktree.

const pidAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}

/** The lock of the attestation runs (`run`). */
export const RUNNER_LOCK = "runner.lock"

/** The lock of the job spool runs (`jobs`, T-P2-156): a second process, independent of the attestation run. */
export const JOBS_LOCK = "jobs.lock"

/** The holder of the runner lock (or of the lock `name`), `{ pid, since, alive }`, or null when it is free. */
export function lockHolder(stateDir, name = RUNNER_LOCK) {
  const owner = path.join(stateDir, name, "owner")
  if (!existsSync(path.join(stateDir, name))) return null
  const [pid, since] = (existsSync(owner) ? readFileSync(owner, "utf8") : "").trim().split(" ")
  return { pid: Number(pid), since: since ?? null, alive: Number(pid) > 0 && pidAlive(Number(pid)) }
}

/**
 * Takes the runner lock (a directory, created atomically) and returns its release function, or null when a live run
 * holds it. A lock whose pid is dead (a killed run) is the runner's own and is replaced.
 */
export function takeLock(stateDir, pid = process.pid, name = RUNNER_LOCK) {
  const dir = path.join(stateDir, name)
  mkdirSync(stateDir, { recursive: true })
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      mkdirSync(dir)
      writeFileSync(path.join(dir, "owner"), `${pid} ${new Date().toISOString()}\n`)
      return () => rmSync(dir, { recursive: true, force: true })
    } catch (error) {
      if (error.code !== "EEXIST") throw error
      const holder = lockHolder(stateDir, name)
      if (holder?.alive) return null
      rmSync(dir, { recursive: true, force: true })
    }
  }
  return null
}

/** The pinned commit: refs/heads/main of `repo` (the local ref; the runner never fetches). */
export const pinnedMain = (repo, ref = "refs/heads/main") => git(repo, ["rev-parse", "--verify", `${ref}^{commit}`])

/**
 * Adds a detached worktree of `repo` at `commit` under `<stateDir>/<base>/<name>` (default `worktrees/<commit>`; a
 * job's is `job-worktrees/<job id>`, so the two runs never remove each other's); returns its path.
 */
export function addWorktree(repo, stateDir, commit, base = "worktrees", name = commit) {
  const dir = path.join(stateDir, base, name)
  mkdirSync(path.dirname(dir), { recursive: true })
  git(repo, ["worktree", "add", "--detach", dir, commit])
  return dir
}

/** Removes a runner worktree (forced: its node_modules and reports are untracked) and prunes the worktree list. */
export function removeWorktree(repo, dir) {
  try {
    git(repo, ["worktree", "remove", "--force", "--force", dir])
  } catch {
    rmSync(dir, { recursive: true, force: true })
  }
  git(repo, ["worktree", "prune"])
}

/** Removes every worktree a killed run left under `<stateDir>/<sub>` (default `worktrees`). Returns the removed paths. */
export function removeStaleWorktrees(repo, stateDir, sub = "worktrees") {
  const base = path.join(stateDir, sub)
  if (!existsSync(base)) return []
  const removed = readdirSync(base).map((name) => path.join(base, name))
  for (const dir of removed) removeWorktree(repo, dir)
  return removed
}

/** The default install stage: the worktree's own node_modules, offline, from the lockfile. */
export function pnpmInstall(dir) {
  execFileSync("pnpm", ["install", "--offline", "--frozen-lockfile"], { cwd: dir, stdio: ["ignore", 2, 2] })
}

// ---------------------------------------------------------------------------------------------------------------
// The saved Phase A (T-P4-25).

/** The format tag of a saved Phase A. */
export const SAVED_PHASE_A_FORMAT = "tsl-mutation-saved-phase-a/1"

/** The directory of the saved Phase A runs of a package, and of one commit. */
export const savedPhaseADir = (stateDir, pkg, commit) => (commit === undefined ? path.join(stateDir, "phase-a", pkg) : path.join(stateDir, "phase-a", pkg, commit))

/** The file of the saved Phase A of a package at a commit. */
export const savedPhaseAFile = (stateDir, pkg, commit) => path.join(savedPhaseADir(stateDir, pkg, commit), "phase-a.json")

/** Saves the Phase A run of `pkg` at `commit` (input hash `inputHash`, `versions`); returns the file. */
export function savePhaseA(stateDir, { pkg, commit, inputHash: hash, versions, run }) {
  const file = savedPhaseAFile(stateDir, pkg, commit)
  mkdirSync(path.dirname(file), { recursive: true })
  writeJsonFile(file, { format: SAVED_PHASE_A_FORMAT, package: pkg, commit, inputHash: hash, versions, run })
  return file
}

/**
 * The saved Phase A of `pkg` at `commit`: null when there is none, `{ file, run }` when it can be resumed at input hash
 * `inputHash` with `versions`, or `{ file, refusal }` when it cannot (unreadable, another package, commit, input hash or
 * versions, or a run isResumablePhaseA refuses).
 */
export function loadPhaseA(stateDir, { pkg, commit, inputHash: hash, versions }) {
  const file = savedPhaseAFile(stateDir, pkg, commit)
  if (!existsSync(file)) return null
  let saved
  try {
    saved = readJsonFile(file)
  } catch (error) {
    return { file, refusal: `it does not parse (${String(error?.message ?? error).split("\n")[0]})` }
  }
  if (saved?.format !== SAVED_PHASE_A_FORMAT) return { file, refusal: `it is not a ${SAVED_PHASE_A_FORMAT} record` }
  if (saved.package !== pkg || saved.commit !== commit) return { file, refusal: `it is of ${saved.package} at ${saved.commit}, not ${pkg} at ${commit}` }
  if (saved.inputHash !== hash) return { file, refusal: `it is of input hash ${saved.inputHash}, not ${hash}` }
  if (saved.versions?.stryker !== versions?.stryker || saved.versions?.node !== versions?.node) return { file, refusal: `it ran Stryker ${saved.versions?.stryker} on Node ${saved.versions?.node}, not Stryker ${versions?.stryker} on Node ${versions?.node}` }
  const refusal = isResumablePhaseA(saved.run)
  return refusal === null ? { file, run: saved.run } : { file, refusal }
}

/** Removes every saved Phase A of `pkg`; returns whether there was one. */
export function removeSavedPhaseA(stateDir, pkg) {
  const dir = savedPhaseADir(stateDir, pkg)
  if (!existsSync(dir)) return false
  rmSync(dir, { recursive: true, force: true })
  return true
}

/** Removes every saved Phase A of a commit other than `commit` (no longer the pinned main); returns the removed paths. */
export function pruneSavedPhaseA(stateDir, commit) {
  const base = path.join(stateDir, "phase-a")
  if (!existsSync(base)) return []
  const removed = []
  for (const pkg of readdirSync(base)) {
    for (const name of readdirSync(path.join(base, pkg))) {
      if (name === commit) continue
      rmSync(path.join(base, pkg, name), { recursive: true, force: true })
      removed.push(path.join(base, pkg, name))
    }
  }
  return removed
}

// ---------------------------------------------------------------------------------------------------------------
// The ledger: what is attested, and filing requests.

/** The attestation directories of `pkg` at input hash `hash` on the ledger (any commit). */
export function attestedAt(root, pkg, hash) {
  if (ledgerHead(root) === null) return []
  const listing = git(root, ["ls-tree", "-r", "--name-only", LEDGER_REF, "--", `attestations/${pkg}/`])
  return listing
    .split("\n")
    .filter((line) => line.endsWith(`/${hash}/manifest.json`))
    .map((line) => path.posix.dirname(line))
}

/** The ledger directory of a filing request: one per (package, kind, attestation). */
export const requestDir = (pkg, kind, commit, hash) => `filing-requests/${pkg}/${kind}/${commit}/${hash}`

/**
 * Every mutant of a verified attestation that its strict full-denominator score counts undetected, as `{ key, status,
 * statusReason }` sorted by key: anything but a Killed mutant (unless killed only by known-flaky tests), a Hit-limit
 * Timeout, or a time-based Timeout the re-confirmation confirmed (T-P2-95, T-P2-98). Register equivalents are listed too.
 */
export function undetectedOf(merged, reconfirmation) {
  const confirmed = new Set((reconfirmation?.outcomes ?? []).filter((o) => o.reason === "time-based-timeout" && o.detected && o.after === "Timeout").map((o) => o.key))
  const out = []
  for (const [file, slot] of Object.entries(merged?.files ?? {})) {
    for (const mutant of slot.mutants ?? []) {
      const key = mutant.id
      const hitLimit = mutant.status === "Timeout" && typeof mutant.statusReason === "string" && mutant.statusReason.startsWith(HIT_LIMIT_REASON)
      const detected = (mutant.status === "Killed" && !isFlakyOnlyKill(mutant)) || hitLimit || (mutant.status === "Timeout" && confirmed.has(key))
      if (!detected) out.push({ key, file, status: mutant.status, statusReason: mutant.statusReason ?? null })
    }
  }
  return out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}

/**
 * Appends a filing request to the ledger as one commit (git plumbing on a private index and a compare-and-swap ref
 * update, like publish): `<dir>/request.json` and any extra `files` (name => JSON value). A request already on the
 * ledger at `dir` is not written again (returns null). Never touches HEAD, the index, the working tree or `main`.
 */
export function appendRequest(root, dir, request, files = {}) {
  const parent = ledgerHead(root)
  if (parent === null) throw new Error(`no ${LEDGER_BRANCH} branch to append a filing request to`)
  const entries = Object.fromEntries(Object.entries({ "request.json": request, ...files }).map(([name, value]) => [`${dir}/${name}`, value]))
  return commitToLedger(root, parent, entries, `filing request: ${request.package} ${request.kind} at ${request.commit.slice(0, 12)}\n\n${request.reason}`, (env) => git(root, ["ls-files", "--", `${dir}/request.json`], { env }) === "")
}

/**
 * One ledger commit on top of `parent` writing `entries` (ledger path => JSON value, or a Buffer written as is; added
 * or replaced), through git plumbing on a private index and a compare-and-swap ref update. `wanted(env)`, asked with
 * the parent's tree in the private index, may refuse the commit (returns null). When the compare-and-swap loses to
 * another ledger writer (the attestation run and the job run write from two processes, T-P2-156), the commit is
 * rebuilt on the new head, at most LEDGER_CAS_ATTEMPTS times; a ref that did not move is a real failure, thrown at
 * once. `beforeSwap(attempt)` is called just before each compare-and-swap (a test moves the ledger there). Never
 * touches HEAD, the index, the working tree or `main`.
 * @param {string} root @param {string} parent @param {Record<string, unknown>} entries @param {string} message
 * @param {(env: Record<string, string>) => boolean} [wanted] @param {(attempt: number) => void} [beforeSwap] */
export function commitToLedger(root, parent, entries, message, wanted = () => true, beforeSwap = () => {}) {
  const scratch = mkdtempSync(path.join(tmpdir(), "tsl-runner-index-"))
  const env = { GIT_INDEX_FILE: path.join(scratch, "index") }
  try {
    for (let attempt = 1, base = parent; ; attempt++, base = ledgerHead(root)) {
      git(root, ["read-tree", base], { env })
      if (!wanted(env)) return null
      for (const [file, value] of Object.entries(entries)) {
        const blob = git(root, ["hash-object", "-w", "--stdin"], { input: Buffer.isBuffer(value) ? value : canonicalJson(value) })
        git(root, ["update-index", "--add", "--cacheinfo", `100644,${blob},${file}`], { env })
      }
      const tree = git(root, ["write-tree"], { env })
      const commit = git(root, ["commit-tree", tree, "-p", base, "-m", message])
      beforeSwap(attempt)
      try {
        casUpdateRef(root, LEDGER_REF, commit, base)
        return commit
      } catch (error) {
        if (attempt >= LEDGER_CAS_ATTEMPTS || ledgerHead(root) === base) throw error
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The heartbeat and the nightly liveness check (T-P4-16).

/** The format tag of a heartbeat on the ledger. */
export const HEARTBEAT_FORMAT = "tsl-mutation-heartbeat/1"

/** The ledger path of a package's heartbeat (one file per package, replaced by each new heartbeat). */
export const heartbeatPath = (pkg) => `heartbeat/${pkg}.json`

/** The heartbeat of `pkg` on the ledger, or null when it has none. Throws on a heartbeat that is not JSON. */
export function readHeartbeat(root, pkg) {
  let text
  try {
    text = git(root, ["show", `${LEDGER_REF}:${heartbeatPath(pkg)}`])
  } catch {
    return null
  }
  return JSON.parse(text)
}

/**
 * Posts the heartbeat of a package skipped at main's commit `commit` because `attestation` already attests its input
 * hash `inputHash`: one ledger commit replacing `heartbeat/<pkg>.json`. Returns the ledger commit, or null when the
 * ledger's heartbeat of `pkg` already confirms `inputHash` on `date` (at most one heartbeat per package, day and hash).
 */
export function postHeartbeat(root, { pkg, commit, inputHash: hash, attestation, date }) {
  const parent = ledgerHead(root)
  if (parent === null) throw new Error(`no ${LEDGER_BRANCH} branch to post a heartbeat to`)
  let previous = null
  try {
    previous = readHeartbeat(root, pkg)
  } catch {
    // an unreadable heartbeat is replaced
  }
  if (previous?.date === date && previous?.inputHash === hash) return null
  const heartbeat = { format: HEARTBEAT_FORMAT, package: pkg, date, commit, inputHash: hash, attestation }
  return commitToLedger(root, parent, { [heartbeatPath(pkg)]: heartbeat }, `heartbeat: ${pkg} at ${commit.slice(0, 12)} (${date})\n\nmain's inputs are attested at input hash ${hash} (${attestation}).`)
}

/** Whether `date` is a real YYYY-MM-DD date. */
const isDate = (date) => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().startsWith(date)

/**
 * Why the heartbeat of `pkg` does not confirm its newest attestation (input hash `hash`) within STALE_DAYS of `now`, or
 * null when it does (then `confirmed` describes it).
 */
function heartbeatVerdict(root, pkg, hash, now) {
  let heartbeat
  try {
    heartbeat = readHeartbeat(root, pkg)
  } catch {
    return { refusal: "the heartbeat is not JSON" }
  }
  if (heartbeat === null) return { refusal: "no heartbeat" }
  if (heartbeat?.format !== HEARTBEAT_FORMAT || heartbeat.package !== pkg) return { refusal: `the heartbeat is not a ${HEARTBEAT_FORMAT} heartbeat of ${pkg}` }
  if (heartbeat.inputHash !== hash) return { refusal: `the heartbeat confirms input hash ${String(heartbeat.inputHash).slice(0, 12)}, not ${hash.slice(0, 12)}` }
  if (!isDate(heartbeat.date)) return { refusal: "the heartbeat has no YYYY-MM-DD date" }
  const age = ageInDays(heartbeat.date, now)
  if (age > STALE_DAYS) return { refusal: `the heartbeat of ${heartbeat.date} is ${age} days old` }
  return { confirmed: `confirmed by the heartbeat of ${heartbeat.date} (${age} days old, <= ${STALE_DAYS}) at main ${String(heartbeat.commit).slice(0, 12)}` }
}

/**
 * The nightly liveness check of the runner (D-15, T-P4-08, T-P4-16): for each unit of `packages` (default
 * EXIT_PACKAGES: tsir, translate, front-core; D-16), the newest attestation of its ledger package on the ledger at
 * `root` is at most STALE_DAYS old, or a heartbeat within the bound confirms its input hash. Fails on a missing ledger,
 * a unit with no attestation, a manifest with no readable date, and a scoped unit whose newest attestation records
 * another scope. Advisory units (front-rest) are never read. Reads the ledger only (git log, ls-tree and show); never
 * runs Stryker. Returns `{ lines, failed }`.
 */
export function liveness(root, { now = new Date(), packages = EXIT_PACKAGES } = {}) {
  const lines = []
  if (ledgerHead(root) === null) {
    lines.push(`liveness: FAIL: no ${LEDGER_BRANCH} branch: the mutation runner has posted nothing`)
    return { lines, failed: true }
  }
  let failed = false
  const latest = latestAttestations(root)
  for (const pkg of packages) {
    const unit = unitOf(pkg)
    const entry = latest.get(unit.package)
    if (entry === undefined) {
      lines.push(`${pkg}: MISSING: no attestation on ${LEDGER_BRANCH}`)
      failed = true
      continue
    }
    const [, , commit, hash] = entry.dir.split("/")
    let date
    let scope
    try {
      const manifest = JSON.parse(git(root, ["show", `${LEDGER_REF}:${entry.dir}/manifest.json`]))
      date = manifest.date
      scope = manifest.scope?.name ?? null
    } catch {
      date = undefined
    }
    if (date !== undefined && scope !== unit.scope) {
      lines.push(`${pkg}: UNSCOPED: the newest ${unit.package} attestation ${commit.slice(0, 12)} records ${scope === null ? "no scope" : `the scope ${scope}`}, not ${unit.scope ?? "the whole package"} (D-16)`)
      failed = true
      continue
    }
    if (!isDate(date)) {
      lines.push(`${pkg}: UNREADABLE: the manifest of ${commit.slice(0, 12)} has no YYYY-MM-DD date`)
      failed = true
      continue
    }
    const age = ageInDays(date, now)
    const newest = `newest attestation ${commit.slice(0, 12)} of ${date} is ${age} days old`
    if (age <= STALE_DAYS) {
      lines.push(`${pkg}: ok: ${newest} (<= ${STALE_DAYS})`)
      continue
    }
    const { confirmed, refusal } = heartbeatVerdict(root, unit.package, hash, now)
    if (confirmed !== undefined) {
      lines.push(`${pkg}: ok: ${newest} (> ${STALE_DAYS}), ${confirmed}`)
    } else {
      lines.push(`${pkg}: STALE: ${newest} (> ${STALE_DAYS}); ${refusal}`)
      failed = true
    }
  }
  lines.push(failed ? "liveness: FAIL: the mutation runner is not keeping its attestations fresh" : "liveness: PASS")
  return { lines, failed }
}

/** The filing requests on the ledger: `[{ dir, request }]`, oldest first. */
export function filingRequests(root) {
  if (ledgerHead(root) === null) return []
  const listing = git(root, ["ls-tree", "-r", "--name-only", LEDGER_REF, "--", "filing-requests/"])
  return listing
    .split("\n")
    .filter((line) => line.endsWith("/request.json"))
    .map((line) => ({ dir: path.posix.dirname(line), request: JSON.parse(git(root, ["show", `${LEDGER_REF}:${line}`])) }))
    .sort((a, b) => (a.request.date < b.request.date ? -1 : a.request.date > b.request.date ? 1 : 0))
}

/** Whole days from an ISO date (YYYY-MM-DD) to `now`. */
export const ageInDays = (date, now) => Math.floor((now.getTime() - Date.parse(`${date}T00:00:00Z`)) / 86_400_000)

/**
 * The stale request of a package that could not be attested at `commit`: null when its latest attestation is younger
 * than STALE_DAYS or it has none (absence is T-P2-108's to enforce); otherwise the request, keyed by that attestation.
 */
export function staleRequest(root, pkg, commit, reason, now) {
  const latest = latestAttestations(root).get(pkg)
  if (latest === undefined) return null
  const manifest = JSON.parse(git(root, ["show", `${LEDGER_REF}:${latest.dir}/manifest.json`]))
  const age = ageInDays(manifest.date, now)
  if (age <= STALE_DAYS) return null
  return {
    dir: requestDir(pkg, "stale", manifest.commit, manifest.inputHash),
    request: {
      format: REQUEST_FORMAT,
      kind: "stale",
      package: pkg,
      commit,
      date: now.toISOString().slice(0, 10),
      attestation: latest.dir,
      score: { strict: manifest.score?.strict ?? null, standard: manifest.score?.standard ?? null },
      survivors: null,
      reason: `${pkg}: the latest attestation (${manifest.commit.slice(0, 12)}, ${manifest.date}) is ${age} days old (> ${STALE_DAYS}) and the run at ${commit.slice(0, 12)} produced none: ${reason}`,
    },
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The ledger push (T-P4-20).

/** The refspec of the ledger push: the ledger branch only, onto itself, fast-forward only (no `+`). */
export const LEDGER_PUSH_REFSPEC = `${LEDGER_REF}:${LEDGER_REF}`

/** The default time bound of the ledger push, in seconds (TSL_LEDGER_PUSH_TIMEOUT overrides it). */
export const LEDGER_PUSH_TIMEOUT_S = 300

/**
 * ssh's own bounds in the default GIT_SSH_COMMAND: no prompt, a connection that is not up within 30 s fails, and an
 * established one whose server stops answering is dropped after 4 unanswered keep-alives 15 s apart (about a minute).
 */
export const LEDGER_SSH_OPTIONS = ["BatchMode=yes", "ConnectTimeout=30", "ServerAliveInterval=15", "ServerAliveCountMax=4"]

/**
 * The push's time bound in milliseconds: TSL_LEDGER_PUSH_TIMEOUT (seconds, a positive number) of `env`, else
 * LEDGER_PUSH_TIMEOUT_S. Throws on any other value: a typo must not silently fall back to the default.
 */
export function pushTimeoutMs(env = process.env) {
  const raw = env.TSL_LEDGER_PUSH_TIMEOUT
  if (raw === undefined || raw === "") return LEDGER_PUSH_TIMEOUT_S * 1000
  const seconds = Number(raw)
  if (!/^\s*[0-9.]+\s*$/.test(raw) || !Number.isFinite(seconds) || seconds <= 0) throw new Error(`TSL_LEDGER_PUSH_TIMEOUT must be a positive number of seconds, not ${JSON.stringify(raw)}`)
  return Math.round(seconds * 1000)
}

/**
 * Pushes the local ledger of `repo` to `remote` (a remote name or URL): `git push --porcelain <remote>
 * LEDGER_PUSH_REFSPEC`, never forced, never another ref, never prompting (GIT_TERMINAL_PROMPT=0; GIT_SSH_COMMAND
 * defaults to `ssh` with LEDGER_SSH_OPTIONS when `env` sets neither GIT_SSH_COMMAND nor GIT_SSH), and bounded in time
 * (pushTimeoutMs): git runs as the leader of a new process group, and when the bound passes git is killed and so is
 * the rest of its group (ssh and anything ssh started), so the call returns within the bound even when the ssh
 * program holds git's pipes. Returns `<old>..<new>` (`(none)..<new>` when the remote had no ledger), `up to date`, or
 * null when `repo` has no ledger to push. Throws with git's reason (the rejected ref's summary, else the first line of
 * its error) when the push is refused or fails, and with `timed out after <n> s` when the bound passed.
 */
export function pushLedger(repo, remote, env = process.env) {
  const local = ledgerHead(repo)
  if (local === null) return null
  const timeout = pushTimeoutMs(env)
  const pushEnv = { ...env, GIT_TERMINAL_PROMPT: "0" }
  if (env.GIT_SSH_COMMAND === undefined && env.GIT_SSH === undefined) pushEnv.GIT_SSH_COMMAND = ["ssh", ...LEDGER_SSH_OPTIONS.flatMap((option) => ["-o", option])].join(" ")
  // detached: git leads a new process group (setsid), so the group can be killed whole; SIGKILL, because a git or ssh
  // stuck in a write may never act on SIGTERM.
  const result = spawnSync("git", ["push", "--porcelain", remote, LEDGER_PUSH_REFSPEC], { cwd: repo, encoding: "utf8", env: pushEnv, stdio: ["ignore", "pipe", "pipe"], detached: true, timeout, killSignal: "SIGKILL", maxBuffer: 16 * 1024 * 1024 })
  if (result.error?.code === "ETIMEDOUT") {
    // spawnSync killed git only; its ssh child is still in the group.
    try {
      process.kill(-result.pid, "SIGKILL")
    } catch {
      // ESRCH: the group is already gone.
    }
    throw new Error(`git push ${remote}: timed out after ${timeout / 1000} s (TSL_LEDGER_PUSH_TIMEOUT)`)
  }
  if (result.error !== undefined || result.status !== 0) {
    const rejected = /^!\t[^\t]*\t(.*)$/m.exec(String(result.stdout ?? ""))
    const reason = rejected !== null ? `${LEDGER_REF} ${rejected[1]}` : (String(result.stderr ?? "").split("\n").find((line) => line.trim() !== "") ?? String(result.error?.message ?? `exit ${result.status ?? result.signal}`).split("\n")[0])
    throw new Error(`git push ${remote}: ${reason.trim()}`)
  }
  const stdout = result.stdout
  const line = /^(.)\t[^\t]*\t(.*)$/m.exec(stdout)
  if (line === null) throw new Error(`git push ${remote}: no status line for ${LEDGER_REF}`)
  const [, flag, summary] = line
  if (flag === "=") return "up to date"
  if (flag === "*") return `(none)..${local.slice(0, 12)}`
  if (flag === " ") return summary.trim()
  throw new Error(`git push ${remote}: unexpected status ${JSON.stringify(flag)} (${summary.trim()})`)
}

// ---------------------------------------------------------------------------------------------------------------
// One package, one run.

/**
 * The real stages; a test passes its own for any of them. `audit` makes the runs of the audit profile (auditRuns) from
 * the run functions it is given (`options.cold`, `options.seeded`), which attestPackage builds from `cold` and `seeded`
 * behind a slot wait each.
 */
export const DEFAULT_STAGES = {
  install: pnpmInstall,
  enumerate: (pkg, options) => enumeratePackage(pkg, options),
  audit: (options) => auditRuns(options),
  cold: (options) => coldRun(options),
  seeded: (seed, targets, options) => seededRerun(seed, targets, options),
  attest: (evidence, options) => attestEvidence(evidence, options),
  heartbeat: (root, heartbeat) => postHeartbeat(root, heartbeat),
  push: (repo, remote, env) => pushLedger(repo, remote, env),
}

/** The scope a ledger manifest at `dir` records (D-16), or null when it records none or cannot be read. */
function manifestScope(root, dir) {
  try {
    return JSON.parse(git(root, ["show", `${LEDGER_REF}:${dir}/manifest.json`])).scope ?? null
  } catch {
    return null
  }
}

const sameFiles = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((file, index) => file === b[index])

/**
 * Attests one unit (`pkg`: tsir, translate or front-core, D-16) in the worktree `root` checked out at `commit` under
 * the audit profile (Phases A to C, see the header). A scoped unit (front-core) is its ledger package (front) measured
 * over the committed scope list in `root`: the enumeration and every run mutate exactly that list, and the evidence
 * records it; an attestation at the same input hash counts as already there only when it records that same list (the
 * scope file is outside the input hash). Returns `{ package, outcome, … }` (package: the unit) where outcome is
 * `attested` (with `verdict`, `dir`, `strict`, and `request` when red), `skipped` (with `reason`) or `failed` (with
 * `error`, and `request` when the latest attestation is stale; the error's stack is logged). With `stateDir`, Phase A
 * is saved there before Phase B and resumed from there (see the header, "Saved Phase A"), keyed by the unit.
 * @param {{ root: string, pkg: string, commit: string, stages?: Stages, slot?: Slot, log?: Log, now?: (() => Date) | undefined, stateDir?: string }} run
 * @returns {Promise<UnitResult>} */
export async function attestPackage({ root, pkg, commit, stages = DEFAULT_STAGES, slot = {}, log = () => {}, now = () => new Date(), stateDir }) {
  const unit = unitOf(pkg)
  const ledgerPkg = unit.package
  const versions = currentVersions(root)
  const hash = inputHash(root, commit, ledgerPkg, versions)
  let files
  try {
    files = unit.scope === null ? null : scopeMutate(root, unit.scope)
  } catch (error) {
    const message = String(error?.message ?? error).split("\n")[0]
    log(`${pkg}: error: ${message}`)
    return { package: pkg, outcome: "failed", error: message }
  }
  const already = attestedAt(root, ledgerPkg, hash).filter((dir) => {
    const scope = manifestScope(root, dir)
    return unit.scope === null ? scope === null : scope?.name === unit.scope && sameFiles(scope.files, files)
  })
  if (already.length > 0) {
    if (stateDir !== undefined && removeSavedPhaseA(stateDir, pkg)) log(`${pkg}: removed its saved Phase A: already attested`)
    const result = { package: pkg, outcome: "skipped", reason: `already attested at input hash ${hash.slice(0, 12)} (${already[0]})` }
    // The heartbeat (T-P4-16): the runner is alive and main's inputs are attested, though nothing new was attested.
    try {
      result.heartbeat = await stages.heartbeat(root, { pkg: ledgerPkg, commit, inputHash: hash, attestation: already[0], date: now().toISOString().slice(0, 10) })
    } catch (error) {
      result.heartbeatError = String(error?.message ?? error).split("\n")[0]
    }
    return result
  }
  const scopeEnv = unit.scope === null ? {} : { [SCOPE_ENV]: unit.scope }
  /** Waits for a slot (PROTOCOL §14) and returns the concurrency of the load that admitted the stage. */
  const admit = async () => {
    const samples = await waitForSlot({ ...slot, log })
    return concurrencyFor(samples[samples.length - 1].load)
  }
  /** The run options with the package and the concurrency of the stage's own admission (never an earlier one). */
  const admitted = async (what, options) => {
    const concurrency = await admit()
    log(`${pkg}: ${what} at concurrency ${concurrency}`)
    return { ...options, env: { ...options?.env, ...scopeEnv, TSL_STRYKER_PACKAGE: ledgerPkg, TSL_STRYKER_CONCURRENCY: String(concurrency) } }
  }
  try {
    await admit()
    log(`${pkg}: enumerating at ${commit.slice(0, 12)}`)
    const enumeration = await stages.enumerate(ledgerPkg, files === null ? { root } : { root, mutate: files.join(",") })
    let saved = stateDir === undefined ? null : loadPhaseA(stateDir, { pkg, commit, inputHash: hash, versions })
    if (saved?.refusal !== undefined) {
      log(`${pkg}: phase-A: the saved Phase A ${saved.file} cannot be resumed (${saved.refusal}); removed, Phase A runs again`)
      rmSync(saved.file, { force: true })
      saved = null
    } else if (saved !== null) log(`${pkg}: phase-A: resumed from the saved Phase A ${saved.file}; Phase A is not run again`)
    const onPhaseA =
      stateDir === undefined
        ? undefined
        : (run) => {
            // Best effort: a Phase A that cannot be saved still goes on to Phase B.
            try {
              log(`${pkg}: phase-A: saved to ${savePhaseA(stateDir, { pkg, commit, inputHash: hash, versions, run })}`)
            } catch (error) {
              log(`${pkg}: phase-A: could not be saved (${String(error?.message ?? error).split("\n")[0]}); going on`)
            }
          }
    const runs = await stages.audit({
      root,
      env: { TSL_STRYKER_PACKAGE: ledgerPkg, ...scopeEnv },
      phaseA: saved?.run,
      onPhaseA,
      cold: async (options) => stages.cold(await admitted(`${options?.id ?? "cold"}: cold full-scope run`, options)),
      seeded: async (seed, targets, options) => stages.seeded(seed, targets, await admitted(`${options?.id ?? "seeded"}: seeded full-scope re-run of ${targets.length} mutant(s)`, options)),
    })
    const evidence = { format: EVIDENCE_FORMAT, package: ledgerPkg, commit, profile: "audit", versions, inputHash: hash, enumeration, runs, ...(files === null ? {} : { scope: { name: unit.scope, files } }) }
    const { env } = await admitted("attest", {})
    log(`${pkg}: timeout re-confirmation, verify and publish`)
    const published = await stages.attest(evidence, { root, env, sampleLoad: slot.sampleLoad, sleep: slot.sleep, date: now().toISOString().slice(0, 10) })
    const { manifest, dir } = published
    if (stateDir !== undefined && removeSavedPhaseA(stateDir, pkg)) log(`${pkg}: removed its saved Phase A: attested`)
    const result = { package: pkg, outcome: "attested", verdict: manifest.verdict, dir, strict: manifest.score.strict }
    if (manifest.verdict === "red") {
      const { result: verified } = readAttestation(root, dir)
      const survivors = undetectedOf(verified.merged, verified.reconfirmation)
      const where = requestDir(ledgerPkg, "red", commit, hash)
      const request = {
        format: REQUEST_FORMAT,
        kind: "red",
        package: ledgerPkg,
        commit,
        date: now().toISOString().slice(0, 10),
        attestation: dir,
        score: { strict: manifest.score.strict, standard: manifest.score.standard },
        survivors: `${where}/survivors.json`,
        reason: `${pkg} at ${commit.slice(0, 12)}: strict full-denominator ${formatScore(manifest.score.strict)} % < ${BREAK}: ${survivors.length} undetected mutant(s)`,
      }
      appendRequest(root, where, request, { "survivors.json": survivors })
      result.request = where
    }
    return result
  } catch (error) {
    const message = String(error?.message ?? error).split("\n")[0]
    const stack = stackFrames(error)
    // The stack, not only the message (T-P4-25: "Invalid string length" alone named no call).
    log(`${pkg}: error: ${message}${stack === "" ? " (no stack)" : `\n${stack.trimEnd()}`}`)
    const result = { package: pkg, outcome: "failed", error: message }
    const stale = staleRequest(root, ledgerPkg, commit, message, now())
    if (stale !== null && appendRequest(root, stale.dir, stale.request) !== null) result.request = stale.dir
    return result
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Advisory units (D-16 decision 2c): measured, reported, never attested.

/** The format tag of an advisory summary on the ledger. */
export const ADVISORY_FORMAT = "tsl-mutation-advisory/1"

/** The ledger directory of an advisory summary: one per (unit, commit, input hash), never under `attestations/`. */
export const advisoryDir = (unit, commit, hash) => `advisory/${unit}/${commit}/${hash}`

/** The report line of an advisory summary (D-16: "front-rest: N at <sha> (advisory, D-16)"). */
export const advisoryLine = (summary) => `${summary.unit}: ${formatScore(summary.score?.strict ?? null)} at ${String(summary.commit).slice(0, 12)} (advisory, D-16)`

/** The newest advisory summary of `unit` on the ledger, or null. */
export function latestAdvisory(root, unit) {
  if (ledgerHead(root) === null) return null
  const log = git(root, ["log", "--format=", "--name-only", "--diff-filter=A", LEDGER_REF, "--", `advisory/${unit}/`])
  const newest = log.split("\n").find((line) => line.endsWith("/summary.json"))
  return newest === undefined ? null : JSON.parse(git(root, ["show", `${LEDGER_REF}:${newest}`]))
}

/**
 * Measures an advisory unit (front-rest) in the worktree `root` at `commit`: after a slot wait, the enumeration over
 * the committed scope list, one cold run (audit Phase A settings) mutating exactly that list, and its strict
 * full-denominator score against the enumeration (no verify: an advisory figure is never an attestation). Posts the
 * summary to `advisory/<unit>/<commit>/<input hash>/summary.json` and logs advisoryLine. Skipped when that summary is
 * already on the ledger. Returns `{ package, outcome: "advisory" | "skipped", … }`: a failure is logged and returned as
 * `skipped` with the reason `advisory measurement failed: …`, so it never makes the run fail (advisory, D-16).
 * @param {{ root: string, pkg: string, commit: string, stages?: Stages, slot?: Slot, log?: Log, now?: (() => Date) | undefined }} run
 * @returns {Promise<UnitResult>} */
export async function measureAdvisory({ root, pkg, commit, stages = DEFAULT_STAGES, slot = {}, log = () => {}, now = () => new Date() }) {
  const unit = unitOf(pkg)
  try {
    if (!ADVISORY_PACKAGES.includes(pkg) || unit.scope === null) throw new Error(`${pkg} is not an advisory unit (${ADVISORY_PACKAGES.join(", ")})`)
    const versions = currentVersions(root)
    const hash = inputHash(root, commit, unit.package, versions)
    const dir = advisoryDir(pkg, commit, hash)
    if (git(root, ["ls-tree", "-r", "--name-only", LEDGER_REF, "--", `${dir}/summary.json`]) !== "") return { package: pkg, outcome: "skipped", reason: `already measured at input hash ${hash.slice(0, 12)} (${dir})` }
    const files = scopeMutate(root, unit.scope)
    const concurrencyOf = async () => {
      const samples = await waitForSlot({ ...slot, log })
      return concurrencyFor(samples[samples.length - 1].load)
    }
    await concurrencyOf()
    log(`${pkg}: enumerating ${files.length} file(s) at ${commit.slice(0, 12)} (advisory)`)
    const enumeration = await stages.enumerate(unit.package, { root, mutate: files.join(",") })
    const concurrency = await concurrencyOf()
    log(`${pkg}: advisory cold run at concurrency ${concurrency}`)
    const env = { TSL_STRYKER_PACKAGE: unit.package, [SCOPE_ENV]: unit.scope, TSL_STRYKER_PROFILE: "audit", TSL_STRYKER_PHASE: "A", TSL_STRYKER_CONCURRENCY: String(concurrency) }
    const run = await stages.cold({ root, id: "advisory", env })
    const members = new Set(files)
    const enumerated = new Set(Object.entries(enumeration?.files ?? {}).filter(([file]) => members.has(file)).flatMap(([, slotOf]) => (slotOf?.mutants ?? []).map((mutant) => mutant.key)))
    const score = fullDenominatorScore(run.report, { enumerated })
    const summary = {
      format: ADVISORY_FORMAT,
      unit: pkg,
      package: unit.package,
      commit,
      date: now().toISOString().slice(0, 10),
      inputHash: hash,
      versions,
      attestation: false,
      decision: "D-16",
      files,
      dryRun: run.dryRun,
      score: { strict: score.strict, standard: score.standard, break: BREAK },
      statusCounts: score.counts,
    }
    const parent = ledgerHead(root)
    if (parent === null) throw new Error(`no ${LEDGER_BRANCH} branch to post an advisory summary to`)
    commitToLedger(root, parent, { [`${dir}/summary.json`]: summary }, `advisory: ${pkg} at ${commit.slice(0, 12)}: strict ${formatScore(score.strict)} % (advisory, D-16; not an attestation)`)
    log(advisoryLine(summary))
    return { package: pkg, outcome: "advisory", dir, strict: score.strict }
  } catch (error) {
    const message = String(error?.message ?? error).split("\n")[0]
    log(`${pkg}: advisory measurement failed (advisory, D-16; the run does not fail): ${message}`)
    return { package: pkg, outcome: "skipped", reason: `advisory measurement failed: ${message}` }
  }
}

/**
 * One run of the runner (see the header). `options`: `repo` (default this checkout), `stateDir`, `packages`, `ref`
 * (the ref to pin, default refs/heads/main), `stages`, `slot` (waitForSlot options), `log`, `now`, `env` (where
 * TSL_LEDGER_PUSH, TSL_LEDGER_REMOTE and TSL_LEDGER_PUSH_TIMEOUT are read, default process.env).
 * Returns `{ commit, results, push }` (push: the ledger push's summary, `disabled`, or null when there was no ledger to
 * push) or `{ commit, results, pushError }` when the push failed, or `{ busy: true }` when another run holds the lock.
 * @param {RunOptions} [options]
 * @returns {Promise<Pass | Busy>} */
export async function runOnce(options = {}) {
  const repo = options.repo ?? ROOT
  const stateDir = options.stateDir ?? stateDirOf()
  const stages = { ...DEFAULT_STAGES, ...options.stages }
  const packages = options.packages ?? EXIT_PACKAGES
  mkdirSync(stateDir, { recursive: true })
  const logFile = path.join(stateDir, "runner.log")
  const log = (line) => {
    const stamped = `${new Date().toISOString()} mutation-runner: ${line}`
    appendFileSync(logFile, `${stamped}\n`)
    ;(options.log ?? ((text) => process.stderr.write(`${text}\n`)))(stamped)
  }
  const release = takeLock(stateDir)
  if (release === null) {
    log(`another run holds ${path.join(stateDir, "runner.lock")}; nothing to do`)
    return { busy: true }
  }
  let worktree
  try {
    for (const dir of removeStaleWorktrees(repo, stateDir)) log(`removed a worktree a killed run left: ${dir}`)
    const commit = pinnedMain(repo, options.ref)
    log(`pinned ${options.ref ?? "refs/heads/main"} at ${commit}`)
    for (const dir of pruneSavedPhaseA(stateDir, commit)) log(`removed a saved Phase A of a commit that is no longer main's: ${dir}`)
    worktree = addWorktree(repo, stateDir, commit)
    await stages.install(worktree)
    const results = []
    const env = options.env ?? process.env
    // The attestation slot (D-16 decision 3): its stages never wait for a spool job, which holds at most the other one.
    const slot = { ...slotOf(stateDir, options.slot), kind: "attestation" }
    // The idle slot (D-16 decision 2c): every exit unit already attested, and the operator opted in.
    const idle = (done) => options.packages === undefined && env.TSL_RUNNER_ADVISORY === "1" && done.length > 0 && done.every((result) => result.outcome === "skipped")
    const units = [...packages]
    const requested = units.length
    for (let index = 0; index < units.length; index++) {
      const pkg = units[index]
      const result = ADVISORY_PACKAGES.includes(pkg)
        ? await measureAdvisory({ root: worktree, pkg, commit, stages, slot, log, now: options.now })
        : await attestPackage({ root: worktree, pkg, commit, stages, slot, log, now: options.now, stateDir })
      log(`${pkg}: ${result.outcome}${result.verdict ? ` ${result.verdict} (strict ${formatScore(result.strict)} %) ${result.dir}` : ""}${result.reason ? `: ${result.reason}` : ""}${result.error ? `: ${result.error}` : ""}${result.request ? `; filing request ${result.request}` : ""}${result.heartbeat ? `; heartbeat ${result.heartbeat.slice(0, 12)}` : ""}${result.heartbeatError ? `; heartbeat failed: ${result.heartbeatError}` : ""}`)
      results.push(result)
      if (index === requested - 1 && idle(results)) {
        log(`idle: every exit unit is attested at main's input hash; measuring ${ADVISORY_PACKAGES.join(", ")} (advisory, D-16)`)
        units.push(...ADVISORY_PACKAGES)
      }
    }
    // The ledger push (T-P4-20): every run that held the lock, whatever its packages' outcomes; a failure is retried
    // by the next run.
    const outcome = { commit, results }
    if (env.TSL_LEDGER_PUSH === "0") {
      outcome.push = "disabled"
      log("ledger push: disabled")
    } else {
      try {
        outcome.push = await stages.push(repo, env.TSL_LEDGER_REMOTE || "origin", env)
        log(outcome.push === null ? `ledger push: no ${LEDGER_BRANCH} branch to push` : `ledger push: ${outcome.push}`)
      } catch (error) {
        outcome.pushError = String(error?.message ?? error).split("\n")[0]
        log(`ledger push failed: ${outcome.pushError}`)
      }
    }
    return outcome
  } finally {
    if (worktree !== undefined) removeWorktree(repo, worktree)
    release()
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The job spool (T-P2-156, D-16 decision 3): narrowed cold surveys and guard-census runs, in the second §14 slot.

/** The committed spool: appended only by §5-locked plan commits on `main`; the runner reads it at refs/heads/main. */
export const JOBS_PATH = ".plan/mutation-jobs.json"

/** The format tag of the spool file. */
export const JOBS_FORMAT = "tsl-mutation-jobs/1"

/** The format tag of a job record on the ledger (`jobs/<id>/manifest.json`): never an attestation manifest. */
export const JOB_RECORD_FORMAT = "tsl-mutation-job/1"

/** The ledger directory of a job's record: outside `attestations/`, so no attestation reader ever lists it. */
export const jobDir = (id) => `jobs/${id}`

/** The directory, under the state directory, of the job worktrees (`<id>`): apart from the attestation run's. */
export const JOB_WORKTREES = "job-worktrees"

/**
 * The calibrated cost model of a job run (D-20 decision 1, replacing SURVEY_COST_FACTOR = 2): worker-hours =
 * netTime-hours × k, with k = base + slope × σ, where netTime is the covering-test time Stryker's dry run measured for the
 * job's mutants and σ the share of the cost carried by survivors (fitted on T-P2-151's published cold run: 9.66
 * predicted against 9.57 measured mutant-h). Admission uses σ = 0.3 (k ≈ 0.355). A projection, never a measurement: the
 * in-run budget (meteredStage) bounds any model error with measured worker-h.
 */
export const COST_MODEL = Object.freeze({ base: 0.155, slope: 0.665, sigma: 0.3 })

/** The model k at survivor share `sigma` (default COST_MODEL.sigma, admission): base + slope × σ.
 * @param {number} [sigma] */
export const modelK = (sigma = COST_MODEL.sigma) => COST_MODEL.base + COST_MODEL.slope * sigma

/**
 * The observed-k floor (D-20 decision 1): once a measured survey's k reaches OBSERVED_K_TRIGGER, admission uses at least
 * the largest observed k × OBSERVED_K_MARGIN while fewer than OBSERVED_K_P90_AFTER surveys are measured, then at least
 * the p90 of the observed k (nearest rank).
 */
export const OBSERVED_K_TRIGGER = 0.45
export const OBSERVED_K_MARGIN = 1.25
export const OBSERVED_K_P90_AFTER = 3

/** The p90 of `values` by nearest rank (the value at rank ceil(0.9 n) in ascending order); null when empty. */
export function p90(values) {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil(0.9 * sorted.length) - 1)]
}

/**
 * The measured k of the published surveys among the job records `records` (jobRecords' Map id => manifest): every
 * survey record with `outcome: "published"` and a finite positive `measured.k`, as `[{ id, k }]` by id. An aborted,
 * paused, refused or failed record, or a census, is no measurement of a whole survey and is left out.
 */
export function observedKs(records) {
  const observed = []
  for (const [id, record] of records ?? new Map()) {
    const k = record?.measured?.k
    if (record?.kind === "survey" && record.outcome === "published" && typeof k === "number" && Number.isFinite(k) && k > 0) observed.push({ id, k })
  }
  return observed.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/**
 * The k a job is admitted at, and where it came from (D-20 decision 1): the model's k at σ = COST_MODEL.sigma, raised
 * to the observed-k floor when some observed k (observedKs) is at least OBSERVED_K_TRIGGER: the largest observed k ×
 * OBSERVED_K_MARGIN with fewer than OBSERVED_K_P90_AFTER measured surveys, else their p90. Returns `{ k, source }`;
 * `source` names the rule (`model`, `max-observed-x1.25` or `p90-observed`), the model k and σ, the floor (or null) and
 * the observed values it read.
 */
export function admissionK(observed = []) {
  const model = modelK()
  const ks = observed.map((entry) => (typeof entry === "number" ? entry : entry.k))
  const source = { rule: "model", model, sigma: COST_MODEL.sigma, floor: null, observed }
  if (!ks.some((k) => k >= OBSERVED_K_TRIGGER)) return { k: model, source }
  const few = ks.length < OBSERVED_K_P90_AFTER
  const floor = few ? Math.max(...ks) * OBSERVED_K_MARGIN : p90(ks)
  source.floor = floor
  if (floor <= model) return { k: model, source }
  return { k: floor, source: { ...source, rule: few ? "max-observed-x1.25" : "p90-observed" } }
}

const JOB_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const TASK_ID = /^T-[A-Z][A-Z0-9]*-(?:EXIT|\d+[a-z]?)(?:-F\d+)?$/
const SEED_DIR = /^(?:attestations\/[a-z][a-z0-9-]*\/[0-9a-f]{40}\/[0-9a-f]{64}|jobs\/[A-Za-z0-9][A-Za-z0-9._-]{0,63})$/
const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value)
const sha256Of = (bytes) => createHash("sha256").update(bytes).digest("hex")
const firstLine = (error) => String(error?.message ?? error).split("\n")[0]

/**
 * The jobs of a spool file's text, in request order. Throws when the file is not a JOBS_FORMAT spool, or a job has no
 * usable id (a record is keyed by it) or repeats one; a job that is wrong in any other way is returned as it is, and
 * the runner records it as refused (jobProblem).
 */
export function parseJobs(text) {
  let spool
  try {
    spool = JSON.parse(text)
  } catch (error) {
    throw new Error(`${JOBS_PATH} does not parse (${firstLine(error)})`)
  }
  if (!isPlainObject(spool) || spool.format !== JOBS_FORMAT) throw new Error(`${JOBS_PATH} is not a ${JOBS_FORMAT} spool`)
  if (!Array.isArray(spool.jobs)) throw new Error(`${JOBS_PATH}: jobs must be an array`)
  const seen = new Set()
  for (const job of spool.jobs) {
    if (!isPlainObject(job) || typeof job.id !== "string" || !JOB_ID.test(job.id)) throw new Error(`${JOBS_PATH}: every job needs an id matching ${JOB_ID} (got ${JSON.stringify(job?.id)})`)
    if (seen.has(job.id)) throw new Error(`${JOBS_PATH}: job id ${job.id} is listed twice`)
    seen.add(job.id)
  }
  return spool.jobs
}

/**
 * Why a job of the spool cannot run, or null. Every job names its `kind` (JOB_KINDS), `package` (a measured package),
 * `commit` (a full sha), `requester` (a task id) and `stopLine` (machine-hours, > 0). A survey names its `scope`: the
 * source files it mutates, each `packages/<package>/src/….ts`, no glob. A guard census may name its `mutants` (mutant
 * keys; absent, the runner selects them at the job's commit with T-P2-155's selector, which only a census of front
 * can) and its `seed` (ledger directories of reports at the same commit, merged into the seed of the seeded
 * primitive; absent, there is no seed). `packages`: the measured packages (default PACKAGES; a test passes its
 * fixture's).
 */
export function jobProblem(job, packages = PACKAGES) {
  if (!JOB_KINDS.includes(job.kind)) return `kind must be one of ${JOB_KINDS.join(", ")}; got ${JSON.stringify(job.kind)}`
  if (!packages.includes(job.package)) return `package must be one of ${packages.join(", ")}; got ${JSON.stringify(job.package)}`
  if (typeof job.commit !== "string" || !/^[0-9a-f]{40}$/.test(job.commit)) return `commit must be a full sha; got ${JSON.stringify(job.commit)}`
  if (typeof job.requester !== "string" || !TASK_ID.test(job.requester)) return `requester must be a task id; got ${JSON.stringify(job.requester)}`
  if (typeof job.stopLine !== "number" || !Number.isFinite(job.stopLine) || job.stopLine <= 0) return `stopLine must be a positive number of machine-hours; got ${JSON.stringify(job.stopLine)}`
  if (job.kind === "survey") {
    if (!Array.isArray(job.scope) || job.scope.length === 0) return "a survey needs a non-empty scope (the source files it mutates)"
    for (const file of job.scope) {
      if (typeof file !== "string" || !file.startsWith(`packages/${job.package}/src/`) || !file.endsWith(".ts") || file.endsWith(".d.ts") || /[*?[\]{}!,]|\.\.|\/\//.test(file)) return `scope entry ${JSON.stringify(file)} is not a source file packages/${job.package}/src/….ts (no glob, no ..)`
    }
    if (new Set(job.scope).size !== job.scope.length) return "the scope lists a file twice"
  } else {
    if (job.mutants === undefined) {
      if (job.package !== CENSUS_PACKAGE) return `a guard census without mutants is selected by T-P2-155's selector, which selects in ${CENSUS_PACKAGE} only; got ${JSON.stringify(job.package)}`
    } else {
      if (!Array.isArray(job.mutants) || job.mutants.length === 0 || job.mutants.some((key) => typeof key !== "string" || key === "")) return "a guard census needs a non-empty list of mutant keys (mutants), or none (the selector chooses them)"
      if (new Set(job.mutants).size !== job.mutants.length) return "mutants lists a key twice"
    }
    if (job.seed !== undefined && (!Array.isArray(job.seed) || job.seed.length === 0 || job.seed.some((dir) => typeof dir !== "string" || !SEED_DIR.test(dir)))) return "a guard census needs its seed: ledger directories (attestations/<pkg>/<commit>/<hash> or jobs/<id>) of reports at its commit"
  }
  return null
}

/** The jobs of the spool at `commit` of `repo` (`[]` when the commit has no spool); throws as parseJobs does. */
export function readSpool(repo, commit) {
  let text
  try {
    text = git(repo, ["show", `${commit}:${JOBS_PATH}`])
  } catch {
    return []
  }
  return parseJobs(text)
}

/** The job records on the ledger: a Map id => manifest (a manifest that does not parse maps to null). */
export function jobRecords(root) {
  const records = new Map()
  if (ledgerHead(root) === null) return records
  const listing = git(root, ["ls-tree", "-r", "--name-only", LEDGER_REF, "--", "jobs/"])
  for (const line of listing.split("\n")) {
    const match = /^jobs\/([^/]+)\/manifest\.json$/.exec(line)
    if (match === null) continue
    try {
      records.set(match[1], JSON.parse(git(root, ["show", `${LEDGER_REF}:${line}`])))
    } catch {
      records.set(match[1], null)
    }
  }
  return records
}

/** Creates the ledger (an empty-tree root commit, compare-and-swap from nothing) when there is none; returns its head. */
function ensureLedger(root) {
  const head = ledgerHead(root)
  if (head !== null) return head
  const empty = git(root, ["mktree"], { input: "" })
  const created = git(root, ["commit-tree", empty, "-m", "mutation-ledger: created (D-15 evidence store, T-P2-96)"])
  // A concurrent creation makes this throw: the job is then unpublished and stays queued for the next run.
  casUpdateRef(root, LEDGER_REF, created, "0".repeat(40))
  return created
}

/**
 * Publishes a job record: `jobs/<id>/manifest.json`, plus `report.json.gz` (the run's report) and `evidence.json.gz`
 * (the non-attestation evidence) when the job ran, as one ledger commit; the manifest carries both sha256. A record is
 * immutable: one already on the ledger for the id is not written again (returns null). Returns the ledger commit.
 */
export function publishJob(root, manifest, { report, evidence } = {}) {
  const dir = jobDir(manifest.id)
  const files = {}
  const record = { ...manifest, reportSha256: null, evidenceSha256: null }
  if (report !== undefined) {
    files[`${dir}/report.json.gz`] = gzipSync(Buffer.from(canonicalJson(report)))
    record.reportSha256 = sha256Of(files[`${dir}/report.json.gz`])
  }
  if (evidence !== undefined) {
    files[`${dir}/evidence.json.gz`] = gzipSync(Buffer.from(canonicalJson(evidence)))
    record.evidenceSha256 = sha256Of(files[`${dir}/evidence.json.gz`])
  }
  const parent = ensureLedger(root)
  const what = record.outcome === "published" ? `${record.kind === "survey" ? `strict ${formatScore(record.score?.strict ?? null)} %` : `${record.census?.detected}/${record.census?.targets} detected`}` : record.outcome
  return commitToLedger(
    root,
    parent,
    { [`${dir}/manifest.json`]: record, ...files },
    `job ${manifest.id}: ${manifest.kind} ${manifest.package} at ${String(manifest.commit).slice(0, 12)} for ${manifest.requester}: ${what}\n\nNot an attestation (D-15 decision 1, D-16 decision 3, T-P2-156).`,
    (env) => git(root, ["ls-files", "--", `${dir}/manifest.json`], { env }) === "",
  )
}

/**
 * The projected cost of a survey from its enumeration (with `timing`): the scope's mutants and the summed covering-test
 * time Stryker's dry run measured for them (`netTime`, ms), times `k` (default the model's admission k, COST_MODEL), in
 * machine-hours (worker-hours). `kSource` (admissionK's `source`) is recorded with it, so the projection names the k
 * used and where it came from. With `targets` (a guard census), only those mutants: each file's time is shared evenly
 * among its mutants. Throws when the enumeration has no covering-test time (it was made without `timing`).
 */
export function costProjection(enumeration, { files, targets, k, kSource } = {}) {
  const admitted = k === undefined ? admissionK() : { k, source: kSource ?? null }
  const members = files === undefined ? null : new Set(files)
  const wanted = targets === undefined ? null : new Set(targets)
  let mutants = 0
  let netTimeMs = 0
  for (const [file, slot] of Object.entries(enumeration?.files ?? {})) {
    if (members !== null && !members.has(file)) continue
    const all = slot?.mutants ?? []
    const counted = wanted === null ? all.length : all.filter((mutant) => wanted.has(mutant.key)).length
    if (counted === 0) continue
    if (typeof slot.netTime !== "number" || !Number.isFinite(slot.netTime)) throw new Error(`the enumeration has no covering-test time for ${file} (enumerate with timing)`)
    mutants += counted
    netTimeMs += (slot.netTime * counted) / all.length
  }
  return { mutants, netTimeMs, k: admitted.k, kSource: admitted.source, machineH: (netTimeMs * admitted.k) / 3_600_000 }
}

// ---------------------------------------------------------------------------------------------------------------
// The in-run budget (D-20 decision 1): measured worker-hours, and the stop at the job's stop line.

/** How often a metered stage samples its elapsed worker-hours (ms). */
export const METER_SAMPLE_MS = 60_000

/** The default periodic timer of a meter: calls `tick` every `ms` until the returned stop function is called. */
const everyInterval = (ms, tick) => {
  const timer = setInterval(tick, ms)
  timer.unref?.()
  return () => clearInterval(timer)
}

/**
 * A work meter of one job: the wall time from its first metered stage to its last, and the worker time of its Stryker
 * stages (elapsed time × the stage's live concurrency, summed at each sample; a wait for a slot runs no worker and
 * counts none). `now` is the clock (ms). `begin(concurrency, stage)` starts a stage, `sample()` adds the time since the
 * last sample, `end()` closes the stage, `workerH()` is the sum so far, `measured(netTimeMs)` the manifest's `measured`
 * field: `{ wallMs, concurrencySamples, workerH, k }` with k = workerH ÷ netTime-hours (null with no netTime).
 */
export function workMeter({ now = Date.now } = {}) {
  let first = null
  let lastEnd = null
  let current = null
  let workerMs = 0
  const samples = []
  const sample = () => {
    if (current === null) return workerMs / 3_600_000
    const t = now()
    workerMs += Math.max(0, t - current.last) * current.concurrency
    current.last = t
    samples.push({ atMs: t - first, stage: current.stage, concurrency: current.concurrency })
    return workerMs / 3_600_000
  }
  return {
    begin(concurrency, stage) {
      const t = now()
      first ??= t
      current = { stage, concurrency, last: t }
      samples.push({ atMs: t - first, stage, concurrency })
    },
    sample,
    end() {
      if (current === null) return
      sample()
      lastEnd = current.last
      current = null
    },
    workerH: () => workerMs / 3_600_000,
    measured(netTimeMs) {
      const workerH = workerMs / 3_600_000
      const netH = typeof netTimeMs === "number" && Number.isFinite(netTimeMs) && netTimeMs > 0 ? netTimeMs / 3_600_000 : null
      return { wallMs: first === null ? 0 : (lastEnd ?? now()) - first, concurrencySamples: [...samples], workerH, k: netH === null ? null : workerH / netH }
    },
  }
}

/** The error of a job stage stopped (or not started) because the job's measured worker-hours reached its stop line. */
export class BudgetExceeded extends Error {
  constructor(workerH, budgetH, stage, started = true) {
    super(`measured ${workerH.toFixed(2)} worker-h reached the stop line of ${budgetH} machine-h ${started ? `during ${stage}: the run was stopped` : `before ${stage}: it was not started`}`)
    this.name = "BudgetExceeded"
    this.workerH = workerH
    this.budgetH = budgetH
    this.stage = stage
  }
}

/**
 * Runs one Stryker stage of a job under the in-run budget (D-20 decision 1): `start(signal)` starts it and returns its
 * promise; the meter samples every `sampleEvery` ms (`every`, a periodic timer, default setInterval) and, when the job's
 * measured worker-hours reach `budgetH`, aborts `signal` (the stage's Stryker worker is killed) and throws
 * BudgetExceeded once the stage settles, whatever it returned: no status of a stopped run is used. A job whose
 * worker-hours already reached the budget starts no further stage. A stage that settles before a sample reaches the
 * budget stands.
 */
export async function meteredStage(meter, { concurrency, stage, budgetH, start, every = everyInterval, sampleEvery = METER_SAMPLE_MS }) {
  if (budgetH !== undefined && meter.workerH() >= budgetH) throw new BudgetExceeded(meter.workerH(), budgetH, stage, false)
  const controller = new AbortController()
  let over = false
  meter.begin(concurrency, stage)
  const stop = every(sampleEvery, () => {
    const workerH = meter.sample()
    if (!over && budgetH !== undefined && workerH >= budgetH) {
      over = true
      controller.abort(new BudgetExceeded(workerH, budgetH, stage))
    }
  })
  try {
    const result = await start(controller.signal)
    if (over) throw controller.signal.reason
    return result
  } catch (error) {
    if (over) throw controller.signal.reason
    throw error
  } finally {
    stop()
    meter.end()
  }
}

/**
 * The checks of a job's run against its commit: a green dry run, a cold run that was not incremental (survey), every
 * mutated source and every test file byte-equal to `git show <commit>:<file>` (`readSource(commit, file)`, null when
 * absent), and, with `files`, no source mutated outside them. Returns the failures (empty when it passes).
 */
export function runFailures(run, commit, readSource, { files, cold = false } = {}) {
  const failures = []
  if (run?.dryRun !== "green") failures.push(`dry-run: the dry run is ${JSON.stringify(run?.dryRun)}, not green`)
  if (cold && run?.report?.config?.incremental === true) failures.push("cold: the survey run was incremental")
  const members = files === undefined ? null : new Set(files)
  for (const [file, slot] of Object.entries(run?.report?.files ?? {})) {
    if (members !== null && !members.has(file)) failures.push(`scope: ${file} was mutated but is not in the job's scope`)
    const atC = readSource(commit, file)
    if (atC === null) failures.push(`source: ${file} does not exist at ${commit}`)
    else if (slot?.source !== atC) failures.push(`source: ${file} differs from git show ${commit}:${file}`)
  }
  for (const [file, slot] of Object.entries(run?.report?.testFiles ?? {})) {
    if (file === "") {
      failures.push("source: the report has tests without a test file, which cannot be compared with the commit")
      continue
    }
    const atC = readSource(commit, file)
    if (atC === null) failures.push(`source: test file ${file} does not exist at ${commit}`)
    else if (slot?.source !== atC) failures.push(`source: test file ${file} differs from git show ${commit}:${file}`)
  }
  return failures
}

/** The keys of an enumeration's mutants in `files` (all files when omitted). */
const enumeratedIn = (enumeration, files) => {
  const members = files === undefined ? null : new Set(files)
  return Object.entries(enumeration?.files ?? {})
    .filter(([file]) => members === null || members.has(file))
    .flatMap(([, slot]) => (slot?.mutants ?? []).map((mutant) => mutant.key))
}

/** The report of a ledger directory (an attestation, or a published job) at `commit`, for a census seed. */
function seedReport(root, dir, commit) {
  let manifest
  try {
    manifest = JSON.parse(git(root, ["show", `${LEDGER_REF}:${dir}/manifest.json`]))
  } catch {
    throw new Error(`seed ${dir}: no manifest on ${LEDGER_BRANCH}`)
  }
  if (manifest?.commit !== commit) throw new Error(`seed ${dir} is of commit ${manifest?.commit}, not the job's ${commit}`)
  if (manifest.format === JOB_RECORD_FORMAT && manifest.outcome !== "published") throw new Error(`seed ${dir} is a job record with no report (${manifest.outcome})`)
  const bytes = execFileSync("git", ["show", `${LEDGER_REF}:${dir}/report.json.gz`], { cwd: root, maxBuffer: 1024 * 1024 * 1024 })
  return parseJson(gunzipSync(bytes))
}

/**
 * Runs one job (`job`, already checked by jobProblem) in the job worktree `root` checked out at its commit; returns the
 * fields of its record and the files to publish: `{ record, report?, evidence? }`. Every Stryker stage (the
 * enumeration and the run) first waits for the job slot (waitForSlot, kind `job`), then runs metered (meteredStage,
 * `meter`, D-20 decision 1): the enumeration's dry run at concurrency 1, the run at the concurrency of the load that
 * admitted it. When the job's measured worker-hours reach its stop line the stage is stopped and the record is
 * `aborted-over-budget`, with no report and no score.
 *
 * Admission (D-20 decision 1): the projection uses the calibrated k (admissionK over the measured surveys on the
 * ledger, observedKs of `records`), recorded in the projection with its source.
 *
 * survey: the enumeration at the commit narrowed to the scope, with covering-test time; its cost projection; a
 * projection above the stop line is the record (`projection-above-stop-line`) and no run starts. Otherwise one cold,
 * non-incremental run of profile iterate (Phase A settings) mutating exactly the scope (MUTATE_ENV), checked
 * (runFailures: byte-equality, scope) and compared with the enumeration (no mutant missing, none extra), scored strict
 * full-denominator against the enumeration (fullDenominatorScore).
 *
 * guard-census: the enumeration at full scope; the targets R are the job's `mutants`, or else the T-P2-155 selection
 * at the job's commit over that enumeration (selectGuardMutants; R empty is refused), and every target must be one of
 * its mutants; the projection of what the run will execute (R plus every enumerated mutant the seed does not hold:
 * the seeded primitive runs those too) against the stop line, recorded with R's own share (`targetsProjection`);
 * then the seeded primitive over the merged seed (none without `seed`) minus R, at full scope with ignoreStatic off
 * (profile audit, phase C): each target's status, detected when Killed (not by known-flaky tests only) or a Hit-limit
 * Timeout. A target the run did not re-execute is a failure. The record carries R (`mutants`), the selection's
 * per-site table and its sites with no guard mutant (`selection`), and the T-P2-155 verdict (`verdict`: complete,
 * detected, registered equivalents applicable at the commit, survivors by key, per-site counts).
 */
export async function executeJob({ root, repo = root, job, stages = DEFAULT_STAGES, slot = {}, log = () => {}, meter = workMeter({ now: slot.now }), records = jobRecords(repo) }) {
  const admit = async () => {
    const samples = await waitForSlot({ ...slot, kind: "job", log })
    return concurrencyFor(samples[samples.length - 1].load)
  }
  /** One metered Stryker stage of the job under its stop line. */
  const metered = (concurrency, stage, start) => meteredStage(meter, { concurrency, stage, budgetH: job.stopLine, start, every: slot.every, sampleEvery: slot.sampleEvery })
  const { k, source: kSource } = admissionK(observedKs(records))
  const readSource = gitSource(root)
  const versions = currentVersions(root)
  const hash = inputHash(root, job.commit, job.package, versions)
  const base = { versions, inputHash: hash }
  let projection
  let concurrency
  try {
    if (job.kind === "survey") {
      const files = job.scope
      const absent = files.filter((file) => readSource(job.commit, file) === null)
      if (absent.length > 0) return { record: { ...base, outcome: "refused", reason: `the scope names file(s) absent at ${job.commit}: ${absent.join(", ")}` } }
      await admit()
      log(`job ${job.id}: enumerating ${files.length} file(s) of ${job.package} at ${job.commit.slice(0, 12)}`)
      const enumeration = await metered(1, "enumeration", (signal) => stages.enumerate(job.package, { root, mutate: files.join(","), timing: true, signal }))
      projection = costProjection(enumeration, { files, k, kSource })
      meter.netTimeMs = projection.netTimeMs
      if (projection.machineH > job.stopLine) {
        return { record: { ...base, outcome: "projection-above-stop-line", projection, reason: `projected ${projection.machineH.toFixed(1)} machine-h for ${projection.mutants} mutant(s), above the stop line of ${job.stopLine} machine-h: no run started` } }
      }
      concurrency = await admit()
      log(`job ${job.id}: cold survey run at concurrency ${concurrency} (projected ${projection.machineH.toFixed(1)} machine-h at k ${projection.k.toFixed(3)}, ${projection.kSource.rule})`)
      const run = await metered(concurrency, "survey run", (signal) => stages.cold({ root, id: "survey", env: { TSL_STRYKER_PACKAGE: job.package, [MUTATE_ENV]: files.join(","), TSL_STRYKER_PROFILE: "iterate", TSL_STRYKER_PHASE: "A", TSL_STRYKER_CONCURRENCY: String(concurrency) }, signal }))
      const enumerated = enumeratedIn(enumeration, files)
      const score = fullDenominatorScore(run.report, { enumerated })
      const failures = runFailures(run, job.commit, readSource, { files, cold: true })
      if (score.counts.missing > 0 || score.counts.extra > 0) failures.push(`enumeration: the run's mutants are not the enumeration's (${score.counts.missing} missing, ${score.counts.extra} extra)`)
      if (failures.length > 0) return { record: { ...base, outcome: "failed", projection, concurrency, failures, reason: failures[0] } }
      const evidence = { format: EVIDENCE_FORMAT, attestation: false, kind: "survey", package: job.package, commit: job.commit, profile: "iterate", versions, inputHash: hash, enumeration, runs: [run], scope: { name: `job:${job.id}`, files } }
      return {
        record: { ...base, outcome: "published", projection, concurrency, enumerated: enumerated.length, score: { strict: score.strict, standard: score.standard, break: BREAK }, statusCounts: score.counts, timeouts: score.timeouts },
        report: run.report,
        evidence,
      }
    }
    // guard-census
    const seedDirs = job.seed ?? []
    const seed = mergeReports(seedDirs.map((dir) => seedReport(repo, dir, job.commit)))
    await admit()
    log(`job ${job.id}: enumerating ${job.package} at ${job.commit.slice(0, 12)} for a census of ${job.mutants === undefined ? "the selected" : job.mutants.length} mutant(s)`)
    const enumeration = await metered(1, "enumeration", (signal) => stages.enumerate(job.package, { root, timing: true, signal }))
    let selection = null
    let targets = job.mutants
    if (targets === undefined) {
      selection = selectGuardMutants({ enumeration, sources: sourcesAt(root, job.commit, readSource) })
      targets = selection.mutants
      if (targets.length === 0) return { record: { ...base, outcome: "refused", reason: `the selector chose no guard mutant of ${job.package} at ${job.commit}`, selection } }
    }
    const census = { mutants: targets, ...(selection === null ? {} : { selection }) }
    const known = new Set(enumeratedIn(enumeration))
    const unknown = targets.filter((key) => !known.has(key))
    if (unknown.length > 0) return { record: { ...base, ...census, outcome: "refused", reason: `${unknown.length} census mutant(s) are not mutants of ${job.package} at ${job.commit}: ${unknown.slice(0, 5).join(", ")}` } }
    // The seeded primitive re-runs R and runs every mutant its seed does not hold: the projection counts both.
    const seeded = new Set(reportKeys(seed))
    const runs = [...new Set([...targets, ...[...known].filter((key) => !seeded.has(key))])]
    projection = costProjection(enumeration, { targets: runs, k, kSource })
    const targetsProjection = costProjection(enumeration, { targets, k, kSource })
    meter.netTimeMs = projection.netTimeMs
    if (projection.machineH > job.stopLine) {
      return {
        record: {
          ...base,
          ...census,
          outcome: "projection-above-stop-line",
          projection,
          targetsProjection,
          reason: `projected ${projection.machineH.toFixed(1)} machine-h for ${projection.mutants} mutant(s) (${targets.length} census mutant(s), ${targetsProjection.machineH.toFixed(1)} machine-h of them, and ${projection.mutants - targets.length} the seed does not hold), above the stop line of ${job.stopLine} machine-h: no run started`,
        },
      }
    }
    concurrency = await admit()
    log(`job ${job.id}: seeded census run of ${targets.length} mutant(s) at concurrency ${concurrency}`)
    const run = await metered(concurrency, "census run", (signal) => stages.seeded(seed, targets, { root, id: "guard-census", seedFrom: seedDirs, env: { TSL_STRYKER_PACKAGE: job.package, TSL_STRYKER_PROFILE: "audit", TSL_STRYKER_PHASE: "C", TSL_STRYKER_CONCURRENCY: String(concurrency) }, signal }))
    const failures = runFailures(run, job.commit, readSource)
    const executed = new Set(run.executed ?? [])
    const stale = targets.filter((key) => !executed.has(key))
    if (stale.length > 0) failures.push(`seeded: ${stale.length} census mutant(s) were not re-run (their result is the seed's): ${stale.slice(0, 5).join(", ")}`)
    if (failures.length > 0) return { record: { ...base, ...census, outcome: "failed", projection, targetsProjection, concurrency, failures, reason: failures[0] } }
    const results = normalizeReport(run.report).mutants
    const outcomes = targets.map((key) => {
      const mutant = results.get(key)?.mutant
      const status = mutant?.status ?? "Missing"
      const hitLimit = status === "Timeout" && typeof mutant.statusReason === "string" && mutant.statusReason.startsWith(HIT_LIMIT_REASON)
      return { key, status, statusReason: mutant?.statusReason ?? null, detected: (status === "Killed" && !isFlakyOnlyKill(mutant)) || hitLimit }
    })
    const detected = outcomes.filter((outcome) => outcome.detected).length
    const evidence = { format: EVIDENCE_FORMAT, attestation: false, kind: "guard-census", package: job.package, commit: job.commit, profile: "audit", versions, inputHash: hash, enumeration, runs: [run] }
    // The T-P2-155 verdict, when the selector chose R: step 67 re-derives it at the exit commit (censusProblem).
    const verdict = selection === null ? undefined : censusVerdict({ selection, results: new Map([...results].map(([key, entry]) => [key, entry.mutant])), equivalents: equivalentKeys(registerAt(readSource, job.commit), job.commit, readSource) })
    return {
      record: { ...base, ...census, outcome: "published", projection, targetsProjection, concurrency, census: { targets: outcomes.length, detected, undetected: outcomes.length - detected, outcomes }, ...(verdict === undefined ? {} : { verdict }) },
      report: run.report,
      evidence,
    }
  } catch (error) {
    if (!(error instanceof BudgetExceeded)) throw error
    log(`job ${job.id}: ${error.message}`)
    return { record: { ...base, outcome: "aborted-over-budget", ...(projection === undefined ? {} : { projection }), ...(concurrency === undefined ? {} : { concurrency }), reason: error.message } }
  }
}

/**
 * Runs one job of the spool and publishes its record: a job jobProblem refuses, or whose commit is not in the
 * repository's object store (the runner never fetches), is recorded `refused` without a worktree; otherwise the job
 * runs (executeJob) in `<stateDir>/job-worktrees/<id>`, a detached worktree at its commit, removed afterwards. A
 * failure of the job (Stryker, a check) is recorded `failed`. Returns `{ id, outcome, … }`; `outcome: "unpublished"`
 * (with `error`) when even the record could not be written: the job stays queued for the next run.
 */
export async function runJob({ repo, stateDir, job, stages = DEFAULT_STAGES, slot = {}, log = () => {}, now = () => new Date(), packages = PACKAGES }) {
  const manifest = {
    format: JOB_RECORD_FORMAT,
    attestation: false,
    decision: "D-16",
    id: job.id,
    kind: job.kind,
    package: job.package,
    commit: job.commit,
    requester: job.requester,
    stopLine: job.stopLine,
    ...(job.kind === "survey" ? { scope: job.scope } : { mutants: job.mutants, seed: job.seed }),
  }
  let outcome
  const meter = workMeter({ now: slot.now })
  const problem = jobProblem(job, packages)
  let known = false
  if (problem === null) {
    try {
      git(repo, ["cat-file", "-e", `${job.commit}^{commit}`])
      known = true
    } catch {
      // absent from the object store
    }
  }
  if (problem !== null) outcome = { record: { outcome: "refused", reason: problem } }
  else if (!known) outcome = { record: { outcome: "refused", reason: `commit ${job.commit} is not in the repository's object store (the runner never fetches)` } }
  else {
    let worktree
    try {
      worktree = addWorktree(repo, stateDir, job.commit, JOB_WORKTREES, job.id)
      await stages.install(worktree)
      outcome = await executeJob({ root: worktree, repo, job, stages, slot, log, meter })
    } catch (error) {
      const stack = stackFrames(error)
      log(`job ${job.id}: error: ${firstLine(error)}${stack === "" ? "" : `\n${stack.trimEnd()}`}`)
      outcome = { record: { outcome: "failed", reason: firstLine(error) } }
    } finally {
      if (worktree !== undefined) removeWorktree(repo, worktree)
    }
  }
  // What the job really cost (D-20 decision 1), for every record: published, aborted, failed and refused alike.
  const record = { ...manifest, ...outcome.record, measured: meter.measured(meter.netTimeMs), date: now().toISOString().slice(0, 10) }
  try {
    const ledgerCommit = publishJob(repo, record, { report: outcome.report, evidence: outcome.evidence })
    return { id: job.id, outcome: record.outcome, reason: record.reason, ledgerCommit, strict: record.score?.strict }
  } catch (error) {
    return { id: job.id, outcome: "unpublished", error: firstLine(error) }
  }
}

/** The pids holding the attestation and the job locks (alive only), for strykerRunsByOwner. */
export function slotOwners(stateDir) {
  const pidOf = (name) => {
    const holder = lockHolder(stateDir, name)
    return holder?.alive ? holder.pid : null
  }
  return { attestation: pidOf(RUNNER_LOCK), job: pidOf(JOBS_LOCK) }
}

/**
 * The runs on the machine by slot (strykerRunsByOwner under the two locks of `stateDir`) with `attestationIdle`: true
 * when no live process holds the runner lock, so no attestation is queued, waiting for its slot or running (a run holds
 * the lock from its start to its end), and a job stage may borrow the attestation slot (slotAdmits, D-20 decision 2).
 */
export function slotCounts(stateDir, table = processTable()) {
  const owners = slotOwners(stateDir)
  return { ...strykerRunsByOwner(table, owners), attestationIdle: owners.attestation === null }
}

/**
 * The slot options of a run: the classified counter (slotCounts) unless `given` (a test's) replaces it. The slot kind
 * is set by the caller: runOnce's stages wait in the attestation slot, executeJob's in the job slot.
 */
const slotOf = (stateDir, given = {}) => ({ countRunning: () => slotCounts(stateDir), ...given })

/**
 * One run of the job spool (`jobs`, T-P2-156): takes the job lock `<state>/jobs.lock` (independent of the attestation
 * run's lock, so the two run at once, one §14 slot each), pins refs/heads/main, reads the spool JOBS_PATH there, and
 * runs every job without a record on the ledger, in request order, one at a time (runJob); before each job after the
 * first it re-pins refs/heads/main and re-reads the spool (T-P4-27), so the next job is the first of the spool as it
 * stands then with no record that has not run in this pass. The running job's id is in `<state>/jobs.lock/job`. Then
 * pushes the ledger as `run` does, when a record was written. `options` as for runOnce, except `packages`: the measured
 * packages a job may name (default PACKAGES). Returns `{ commit, results, push | pushError }` (`commit`: the first pin;
 * with `error` too when a re-read spool cannot be read, which ends the pass), `{ busy: true }` when another job run
 * holds the lock, or `{ commit, error }` when the spool cannot be read at the first pin.
 * @param {RunOptions} [options]
 * @returns {Promise<Pass | Busy | NoSpool>} */
export async function runJobs(options = {}) {
  const repo = options.repo ?? ROOT
  const stateDir = options.stateDir ?? stateDirOf()
  const stages = { ...DEFAULT_STAGES, ...options.stages }
  mkdirSync(stateDir, { recursive: true })
  const logFile = path.join(stateDir, "jobs.log")
  const log = (line) => {
    const stamped = `${new Date().toISOString()} mutation-runner jobs: ${line}`
    appendFileSync(logFile, `${stamped}\n`)
    ;(options.log ?? ((text) => process.stderr.write(`${text}\n`)))(stamped)
  }
  const release = takeLock(stateDir, process.pid, JOBS_LOCK)
  if (release === null) {
    log(`another job run holds ${path.join(stateDir, JOBS_LOCK)}; nothing to do`)
    return { busy: true }
  }
  try {
    for (const dir of removeStaleWorktrees(repo, stateDir, JOB_WORKTREES)) log(`removed a job worktree a killed run left: ${dir}`)
    const ref = options.ref ?? "refs/heads/main"
    // The spool as it stands now: re-pinned and re-read before every job (T-P4-27), so a job withdrawn or retargeted
    // by a plan commit during the pass runs only in its current form, and a job appended during the pass runs in it.
    const spoolNow = () => {
      const at = pinnedMain(repo, options.ref)
      try {
        return { at, jobs: readSpool(repo, at) }
      } catch (error) {
        log(`the spool at ${at.slice(0, 12)} cannot be read: ${firstLine(error)}`)
        return { at, error: firstLine(error) }
      }
    }
    let spool = spoolNow()
    const commit = spool.at
    if (spool.error !== undefined) return { commit, error: spool.error }
    const queuedIn = (jobs, attempted) => {
      const records = jobRecords(repo)
      return jobs.filter((job) => !records.has(job.id) && !attempted.has(job.id))
    }
    const first = queuedIn(spool.jobs, new Set())
    log(`pinned ${ref} at ${commit}: ${spool.jobs.length} job(s) in ${JOBS_PATH}, ${first.length} queued`)
    const slot = slotOf(stateDir, options.slot)
    const results = []
    const outcome = { commit, results }
    // A job runs at most once per pass (an unpublished one stays queued for the next pass, not this one).
    const attempted = new Set()
    const current = path.join(stateDir, JOBS_LOCK, "job")
    let job = first[0]
    while (job !== undefined) {
      attempted.add(job.id)
      writeFileSync(current, `${job.id}\n`)
      const result = await runJob({ repo, stateDir, job, stages, slot, log, now: options.now, packages: options.packages })
      rmSync(current, { force: true })
      log(`job ${job.id}: ${result.outcome}${result.strict !== undefined ? ` (strict ${formatScore(result.strict)} %)` : ""}${result.reason ? `: ${result.reason}` : ""}${result.error ? `: ${result.error}` : ""}`)
      results.push(result)
      const ran = job
      const before = spool.at
      spool = spoolNow()
      if (spool.error !== undefined) {
        outcome.error = spool.error
        break
      }
      const now = spool.jobs.find((entry) => entry.id === ran.id)
      if (now === undefined) log(`job ${ran.id} was withdrawn from ${JOBS_PATH} while it ran (a running job is not stopped)`)
      else if (canonicalJson(now) !== canonicalJson(ran)) log(`job ${ran.id} was changed in ${JOBS_PATH} while it ran (a running job is not stopped; its record is of the form it ran in)`)
      const queue = queuedIn(spool.jobs, attempted)
      if (spool.at !== before) log(`re-pinned ${ref} at ${spool.at}: ${spool.jobs.length} job(s) in ${JOBS_PATH}, ${queue.length} queued`)
      job = queue[0]
    }
    const env = options.env ?? process.env
    if (!results.some((result) => result.ledgerCommit !== undefined)) return outcome
    if (env.TSL_LEDGER_PUSH === "0") {
      outcome.push = "disabled"
      log("ledger push: disabled")
    } else {
      try {
        outcome.push = await stages.push(repo, env.TSL_LEDGER_REMOTE || "origin", env)
        log(outcome.push === null ? `ledger push: no ${LEDGER_BRANCH} branch to push` : `ledger push: ${outcome.push}`)
      } catch (error) {
        outcome.pushError = firstLine(error)
        log(`ledger push failed: ${outcome.pushError}`)
      }
    }
    return outcome
  } finally {
    release()
  }
}

/** A record's measured cost for `status` (D-20 decision 1): `, <worker-h> worker-h, k <k>`; empty for an older record. */
const measuredText = (measured) => {
  if (typeof measured?.workerH !== "number") return ""
  return `, ${measured.workerH.toFixed(2)} worker-h, k ${typeof measured.k === "number" ? measured.k.toFixed(3) : "n/a"}`
}

/**
 * The status lines of the job spool: the job lock, then every job of the spool at refs/heads/main as `queued`,
 * `running` (the id in the live job lock) or its record's outcome, date, score, measured worker-h and k (D-20), and report
 * sha256.
 */
export function jobStatusLines({ repo = ROOT, stateDir = stateDirOf(), ref = "refs/heads/main" } = {}) {
  const lines = []
  const holder = lockHolder(stateDir, JOBS_LOCK)
  let running = null
  if (holder?.alive) {
    const file = path.join(stateDir, JOBS_LOCK, "job")
    running = existsSync(file) ? readFileSync(file, "utf8").trim() : null
  }
  lines.push(holder === null ? "jobs: idle" : `jobs: ${holder.alive ? `running${running === null ? "" : ` ${running}`}` : "stale lock"} (pid ${holder.pid} since ${holder.since})`)
  let jobs
  try {
    jobs = readSpool(repo, pinnedMain(repo, ref))
  } catch (error) {
    lines.push(`jobs: the spool cannot be read: ${firstLine(error)}`)
    return lines
  }
  const records = jobRecords(repo)
  for (const job of jobs) {
    const what = `${job.kind} ${job.package} at ${String(job.commit).slice(0, 12)} for ${job.requester}`
    const record = records.get(job.id)
    if (record === undefined) {
      lines.push(`job ${job.id}: ${job.id === running ? "running" : "queued"} (${what})`)
      continue
    }
    if (record === null) {
      lines.push(`job ${job.id}: finished, record unreadable (${what})`)
      continue
    }
    const score = record.score !== undefined ? `, strict ${formatScore(record.score.strict)} % (not an attestation)` : ""
    const census = record.census !== undefined ? `, ${record.census.detected}/${record.census.targets} detected` : ""
    const sha = record.reportSha256 ? `, report sha256 ${record.reportSha256}` : ""
    lines.push(`job ${job.id}: ${record.outcome} ${record.date} (${what})${score}${census}${measuredText(record.measured)}${sha}${record.outcome === "published" ? "" : `: ${record.reason}`}`)
  }
  return lines
}

/** The status lines: the lock holder, the latest attestation of each package, the filing requests, the job spool, the logs. */
export function statusLines({ repo = ROOT, stateDir = stateDirOf() } = {}) {
  const lines = []
  const holder = lockHolder(stateDir)
  lines.push(holder === null ? "runner: idle" : `runner: ${holder.alive ? "running" : "stale lock"} (pid ${holder.pid} since ${holder.since})`)
  const latest = latestAttestations(repo)
  for (const pkg of EXIT_PACKAGES) {
    const entry = latest.get(unitOf(pkg).package)
    if (entry === undefined) {
      lines.push(`${pkg}: no attestation`)
      continue
    }
    const manifest = JSON.parse(git(repo, ["show", `${LEDGER_REF}:${entry.dir}/manifest.json`]))
    lines.push(`${pkg}: ${manifest.verdict} at ${manifest.commit.slice(0, 12)} (${manifest.date}), strict ${formatScore(manifest.score.strict)} %`)
  }
  for (const pkg of ADVISORY_PACKAGES) {
    const summary = latestAdvisory(repo, pkg)
    lines.push(summary === null ? `${pkg}: not measured (advisory, D-16)` : advisoryLine(summary))
  }
  for (const { dir, request } of filingRequests(repo)) lines.push(`filing request: ${dir} (${request.date}): ${request.reason}`)
  lines.push(...jobStatusLines({ repo, stateDir }))
  lines.push(`log: ${path.join(stateDir, "runner.log")}, ${path.join(stateDir, "jobs.log")}; journalctl --user -u tsl-mutation-runner -u tsl-mutation-jobs`)
  return lines
}

// ---------------------------------------------------------------------------------------------------------------
// CLI.

const USAGE = "usage: node scripts/mutation-runner.mjs run [--packages tsir,translate,front-core[,front-rest]] [--state-dir <dir>] [--repo <dir>] | jobs [--state-dir <dir>] [--repo <dir>] | status [--state-dir <dir>] [--repo <dir>]"

export function parseArgs(argv) {
  const [command, ...rest] = argv
  const args = { command }
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i]
    const value = rest[i + 1]
    if (value === undefined) throw new Error(`${flag} needs a value`)
    if (flag === "--packages") args.packages = value.split(",").map((p) => p.trim()).filter((p) => p !== "")
    else if (flag === "--state-dir") args.stateDir = path.resolve(value)
    else if (flag === "--repo") args.repo = path.resolve(value)
    else throw new Error(`unknown argument "${flag}"`)
    i++
  }
  if (command !== "run" && command !== "jobs" && command !== "status") throw new Error(`unknown command ${JSON.stringify(command)}`)
  if (command !== "run" && args.packages !== undefined) throw new Error("--packages is an option of run")
  const units = [...EXIT_PACKAGES, ...ADVISORY_PACKAGES]
  for (const pkg of args.packages ?? []) {
    if (pkg === "front") throw new Error(`--packages: front is attested as front-core (a scoped attestation, D-16); front-rest is measured advisory`)
    if (!units.includes(pkg)) throw new Error(`--packages: "${pkg}" is not one of ${units.join(", ")}`)
  }
  return args
}

/**
 * The CLI. Exit status (systemd and the operator read it): 2 for a bad command line; for `run`, 1 when a package failed,
 * a heartbeat could not be posted, the ledger push failed or the run threw, 0 when another run holds the lock or every
 * package was attested or skipped and the ledger push did not fail. `run` is the one-run function (default runOnce; a test passes its own).
 * For `jobs` (T-P2-156), 1 when the spool cannot be read, a job record could not be written (the job stays queued),
 * the ledger push failed or the run threw, else 0: a job recorded `failed`, `refused` or above its stop line is a
 * finished job, shown by `status`. `jobs` is its one-run function (default runJobs).
 * @param {readonly string[]} argv @param {import("./mutation-enumerate.mjs").Io} [io]
 * @param {(options: RunOptions) => Promise<Pass | Busy>} [run] @param {(options: RunOptions) => Promise<Pass | Busy | NoSpool>} [jobs] */
export async function main(argv, io = { stdout: process.stdout, stderr: process.stderr }, run = runOnce, jobs = runJobs) {
  let args
  try {
    args = parseArgs(argv)
  } catch (error) {
    io.stderr.write(`mutation-runner: ${error.message}\n${USAGE}\n`)
    return 2
  }
  try {
    if (args.command === "status") {
      io.stdout.write(`${statusLines({ repo: args.repo, stateDir: args.stateDir }).join("\n")}\n`)
      return 0
    }
    const stateDir = args.stateDir ?? stateDirOf()
    // Every temporary file of the run (Stryker's hand-over files, private indexes) under the runner's own directory.
    const tmp = path.join(stateDir, "tmp")
    mkdirSync(tmp, { recursive: true })
    process.env.TMPDIR = tmp
    if (args.command === "jobs") {
      const outcome = await jobs({ repo: args.repo, stateDir })
      if (outcome.busy) return 0
      return outcome.error === undefined && outcome.pushError === undefined && outcome.results.every((r) => r.outcome !== "unpublished") ? 0 : 1
    }
    const outcome = await run({ repo: args.repo, stateDir, packages: args.packages })
    if (outcome.busy) return 0
    return outcome.pushError === undefined && outcome.results.every((r) => r.outcome !== "failed" && r.heartbeatError === undefined) ? 0 : 1
  } catch (error) {
    io.stderr.write(`mutation-runner: ${error?.message ?? error}\n${stackFrames(error)}`)
    return 1
  }
}

const invoked = process.argv[1] !== undefined && path.resolve(process.argv[1]) === SELF
if (invoked) main(process.argv.slice(2)).then((status) => process.exit(status))
