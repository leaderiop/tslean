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
// new main, until the T-P2-156 job spool gives it a slot of its own), or when named in `--packages`. The measurement
// is one cold run over the committed front-rest list, scored against the enumeration restricted to it, and posted as a
// non-attestation summary `advisory/<unit>/<commit>/<input hash>/summary.json`, logged as "front-rest: N at <sha>
// (advisory, D-16)".
//
// Incremental reuse (D-15 decision 7, T-P2-97) is limited to what the T-P2-96 verifier accepts: an identical input hash
// (the package is already attested: skipped). A seed from an earlier commit is not a run of the evidence at C, so the
// verifier's `kind` clause refuses it (seedFrom must name earlier runs of the same evidence); any other change runs cold.
//
// Install (systemd --user, timer-driven continuous mode; units in scripts/mutation-runner/):
//   printf 'TSL_REPO=%s\nPATH=%s\n' "$PWD" "$PATH" > ~/.config/tsl-mutation-runner.env     # from the primary checkout
//   mkdir -p ~/.config/systemd/user
//   ln -sf "$PWD"/scripts/mutation-runner/tsl-mutation-runner.{service,timer} ~/.config/systemd/user/
//   systemctl --user daemon-reload && systemctl --user enable --now tsl-mutation-runner.timer
// Push access (step 5): the user service pushes mutation-ledger to origin without a prompt, so it needs an SSH key it
//   can use with no passphrase prompt: add GIT_SSH_COMMAND (e.g. `ssh -i ~/.ssh/<key> -o BatchMode=yes`) or
//   SSH_AUTH_SOCK (a running agent's socket) to ~/.config/tsl-mutation-runner.env. The runner's GIT_SSH_COMMAND default
//   overrides any `core.sshCommand` of the repository's git config, so configure ssh in that env file, not in git config;
//   an own GIT_SSH_COMMAND or GIT_SSH replaces the default whole (keep `-o BatchMode=yes` in it; the push's time bound
//   still applies). TSL_LEDGER_PUSH_TIMEOUT=<seconds> in the same file changes the push's time bound. Check it after a run:
//   journalctl --user -u tsl-mutation-runner | grep 'ledger push'   (`ledger push: <old>..<new>` or `up to date`;
//   `ledger push failed: …` means no access or a diverged remote ledger: the run exits 1 until it is fixed).
// Start now:   systemctl --user start tsl-mutation-runner.service   (or by hand: nice -n 19 ionice -c3 node scripts/mutation-runner.mjs run)
// Stop:        systemctl --user stop tsl-mutation-runner.service    (kills its Stryker workers; disable the timer to stop for good:
//              systemctl --user disable --now tsl-mutation-runner.timer); by hand: kill the pid in <state>/runner.lock/owner
// Status:      node scripts/mutation-runner.mjs status   (lock holder, latest attestation per package, filing requests)
//              systemctl --user status tsl-mutation-runner.service tsl-mutation-runner.timer
// Logs:        <state>/runner.log (the runner's own lines) and journalctl --user -u tsl-mutation-runner (everything,
//              Stryker's output included). <state> is $TSL_MUTATION_RUNNER_STATE, else $XDG_STATE_HOME/tsl-mutation-runner,
//              else ~/.local/state/tsl-mutation-runner: outside the primary checkout.
//
// PROTOCOL §14: a run counts as one of the agent slots while it holds the runner lock, and its Stryker workers
// (`mutation-ledger.mjs --worker`, `mutation-enumerate.mjs --worker`) count against the machine-wide cap of 2 runs.
// Before each Stryker stage (the enumeration, each audit phase run A, B and C, and the attest stage with its
// re-confirmation run) it waits until the 1-minute load is at most 24 and fewer than 2 Stryker runs are on the machine
// (strykerRunning: runs, not the shells that wrap them or the workers they start). Every Phase B and C run is a Stryker
// run of its own under that cap.
import { execFileSync, spawnSync } from "node:child_process"
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { homedir, loadavg, tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { canonicalJson, enumerate as enumeratePackage } from "./mutation-enumerate.mjs"
import { currentVersions } from "./mutation-incremental.mjs"
import { ADVISORY_PACKAGES, EXIT_PACKAGES, unitOf } from "./mutation-policy.mjs"
import {
  EVIDENCE_FORMAT,
  LEDGER_BRANCH,
  LEDGER_REF,
  LOAD_LIMIT,
  SCOPE_ENV,
  scopeMutate,
  attest as attestEvidence,
  auditRuns,
  casUpdateRef,
  coldRun,
  inputHash,
  isFlakyOnlyKill,
  isResumablePhaseA,
  latestAttestations,
  ledgerHead,
  readAttestation,
  readJsonFile,
  seededRerun,
  stackFrames,
  writeJsonFile,
} from "./mutation-ledger.mjs"
import { BREAK, HIT_LIMIT_REASON, formatScore, fullDenominatorScore } from "../stryker.config.gate.mjs"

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
  const byPid = new Map(table.map((entry) => [entry.pid, entry]))
  const matches = new Set(table.filter((entry) => isStrykerProcess(entry.argv)).map((entry) => entry.pid))
  let runs = 0
  for (const pid of matches) {
    let parent = byPid.get(pid)?.ppid
    let nested = false
    for (let depth = 0; parent !== undefined && parent > 1 && depth < 64; depth++) {
      if (matches.has(parent)) {
        nested = true
        break
      }
      parent = byPid.get(parent)?.ppid
    }
    if (!nested) runs++
  }
  return runs
}

/** The concurrency of a cold run at load 0 (stryker.config.mjs's default). */
export const MAX_CONCURRENCY = 4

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
 * The concurrency of a cold run started at 1-minute load `load`: MAX_CONCURRENCY with headroom, one worker less for
 * every 3 load points above 12, never below 1. A load above `limit` never gets here (waitForSlot waits first).
 */
export function concurrencyFor(load, { max = MAX_CONCURRENCY, limit = LOAD_LIMIT } = {}) {
  if (!Number.isFinite(load) || load < 0) return 1
  return Math.max(1, Math.min(max, Math.floor((limit - load) / 3)))
}

/**
 * Waits, with no time limit, until the 1-minute load is at most `limit` (24) and fewer than `cap` (2) Stryker runs are
 * on the machine, re-checking every `interval` ms (PROTOCOL §14: wait rather than start anyway). Returns the samples
 * `[{ load, running }]`, the last one admitting the run.
 */
export async function waitForSlot({ limit = LOAD_LIMIT, cap = STRYKER_CAP, sampleLoad = () => loadavg()[0], countRunning = strykerRunning, sleep = pause, interval = 60_000, log = () => {} } = {}) {
  const samples = []
  for (;;) {
    const load = sampleLoad()
    const running = load > limit ? null : countRunning()
    samples.push({ load, running })
    if (load <= limit && running < cap) return samples
    log(`backing off: 1-minute load ${load}${running === null ? "" : `, ${running} Stryker run(s)`} (limit ${limit}, cap ${cap})`)
    await sleep(interval)
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The systemd units (parsed by the test; the runner itself never reads them).

/** Parses a systemd unit file into `{ <Section>: { <Key>: [values] } }` (comments and blank lines dropped). */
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

/** The holder of the runner lock, `{ pid, since, alive }`, or null when it is free. */
export function lockHolder(stateDir) {
  const owner = path.join(stateDir, "runner.lock", "owner")
  if (!existsSync(path.join(stateDir, "runner.lock"))) return null
  const [pid, since] = (existsSync(owner) ? readFileSync(owner, "utf8") : "").trim().split(" ")
  return { pid: Number(pid), since: since ?? null, alive: Number(pid) > 0 && pidAlive(Number(pid)) }
}

/**
 * Takes the runner lock (a directory, created atomically) and returns its release function, or null when a live run
 * holds it. A lock whose pid is dead (a killed run) is the runner's own and is replaced.
 */
export function takeLock(stateDir, pid = process.pid) {
  const dir = path.join(stateDir, "runner.lock")
  mkdirSync(stateDir, { recursive: true })
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      mkdirSync(dir)
      writeFileSync(path.join(dir, "owner"), `${pid} ${new Date().toISOString()}\n`)
      return () => rmSync(dir, { recursive: true, force: true })
    } catch (error) {
      if (error.code !== "EEXIST") throw error
      const holder = lockHolder(stateDir)
      if (holder?.alive) return null
      rmSync(dir, { recursive: true, force: true })
    }
  }
  return null
}

/** The pinned commit: refs/heads/main of `repo` (the local ref; the runner never fetches). */
export const pinnedMain = (repo, ref = "refs/heads/main") => git(repo, ["rev-parse", "--verify", `${ref}^{commit}`])

/** Adds a detached worktree of `repo` at `commit` under `<stateDir>/worktrees/<commit>`; returns its path. */
export function addWorktree(repo, stateDir, commit) {
  const dir = path.join(stateDir, "worktrees", commit)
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

/** Removes every worktree a killed run left under `<stateDir>/worktrees`. Returns the removed paths. */
export function removeStaleWorktrees(repo, stateDir) {
  const base = path.join(stateDir, "worktrees")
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
 * One ledger commit on top of `parent` writing `entries` (ledger path => JSON value, added or replaced), through git
 * plumbing on a private index and a compare-and-swap ref update. `wanted(env)`, asked with the parent's tree in the
 * private index, may refuse the commit (returns null). Never touches HEAD, the index, the working tree or `main`.
 */
function commitToLedger(root, parent, entries, message, wanted = () => true) {
  const scratch = mkdtempSync(path.join(tmpdir(), "tsl-runner-index-"))
  const env = { GIT_INDEX_FILE: path.join(scratch, "index") }
  try {
    git(root, ["read-tree", parent], { env })
    if (!wanted(env)) return null
    for (const [file, value] of Object.entries(entries)) {
      const blob = git(root, ["hash-object", "-w", "--stdin"], { input: canonicalJson(value) })
      git(root, ["update-index", "--add", "--cacheinfo", `100644,${blob},${file}`], { env })
    }
    const tree = git(root, ["write-tree"], { env })
    const commit = git(root, ["commit-tree", tree, "-p", parent, "-m", message])
    casUpdateRef(root, LEDGER_REF, commit, parent)
    return commit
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
 */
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
 */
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
 */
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
    // The idle slot (D-16 decision 2c): every exit unit already attested, and the operator opted in.
    const idle = (done) => options.packages === undefined && env.TSL_RUNNER_ADVISORY === "1" && done.length > 0 && done.every((result) => result.outcome === "skipped")
    const units = [...packages]
    const requested = units.length
    for (let index = 0; index < units.length; index++) {
      const pkg = units[index]
      const result = ADVISORY_PACKAGES.includes(pkg)
        ? await measureAdvisory({ root: worktree, pkg, commit, stages, slot: options.slot, log, now: options.now })
        : await attestPackage({ root: worktree, pkg, commit, stages, slot: options.slot, log, now: options.now, stateDir })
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

/** The status lines: the lock holder, the latest attestation of each package, the filing requests, the log. */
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
  lines.push(`log: ${path.join(stateDir, "runner.log")}; journalctl --user -u tsl-mutation-runner`)
  return lines
}

// ---------------------------------------------------------------------------------------------------------------
// CLI.

const USAGE = "usage: node scripts/mutation-runner.mjs run [--packages tsir,translate,front-core[,front-rest]] [--state-dir <dir>] [--repo <dir>] | status [--state-dir <dir>] [--repo <dir>]"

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
  if (command !== "run" && command !== "status") throw new Error(`unknown command ${JSON.stringify(command)}`)
  if (command === "status" && args.packages !== undefined) throw new Error("--packages is an option of run")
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
 */
export async function main(argv, io = { stdout: process.stdout, stderr: process.stderr }, run = runOnce) {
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
