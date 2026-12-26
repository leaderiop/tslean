// The main-line mutation policy (T-P2-108, D-15 decisions 11 and 12): what check-step 67 enforces over the attestations
// on the orphan branch `mutation-ledger` (T-P2-96, written by the T-P2-101 runner). Nothing here writes: not to `main`,
// not to the ledger, not to a task file. A filing request is printed for the orchestrator, who files it under §5.
//
// (a) Red-package admission (decision 11). While a package's latest attestation is red (re-verified, strict
//     full-denominator score < 80), a merge that touches the package is admitted only if, for every task whose commits
//     touch it, either
//       - the task is the package's remediation task: a task file that cites the red filing request's ledger directory
//         (`filing-requests/<pkg>/red/<commit>/<input hash>`, the runner's requestDir; the orchestrator writes it into the
//         task it files from the request) of ANY attestation in the package's current red streak, or a task that such a
//         remediation task's handoff log names as part of it; or
//       - a cold PR-mode run (T-P2-66) at HEAD, given as TSL_MUTATION_PR_EVIDENCE (PR_EVIDENCE_FORMAT below), shows zero
//         new survivors among the selected mutants of the package, AND the merge neither removes nor modifies a test
//         file holding a test the latest red attestation's `killedBy` relies on.
//     The red streak (redStreak) is the package's re-verified red attestations after its last green one, in ledger
//     order. Any merge into `main` changes the input hash (it covers every tracked file outside the plan and docs), so
//     the runner (T-P2-101) re-attests a still-red package and files a new red request per attestation; the remediation
//     task filed from the first request must stay admitted through that churn, or its own merge deadlocks. A request
//     from before an intervening green attestation belongs to an earlier streak and admits nothing. A refused or broken
//     attestation carries no score claim: it neither extends nor ends a streak, so a refused latest attestation after a
//     red one keeps the package red for admission, and a refused one with no red streak behind it enforces nothing
//     (check-step 66 reports it).
//     Only a new green attestation restores green: an admitted merge leaves the package red.
//     The relied tests and the touching test files come from the newest red attestation of the streak (the latest one
//     itself when it is red), the newest score claim.
//     Task files are read at HEAD (taskFiles), because the handoff-named route needs the remediation's handoff as the
//     merge leaves it. So a branch could cite a red request in its own task file and admit itself as the remediation;
//     the mechanical rule does not guard that, the reviewer's diff review of the task file (PROTOCOL §9) does.
//     "Touches the package" (touchedPackage): a changed file under `packages/<pkg>/`, under the `src` of a workspace
//     dependency of the package (package.json `workspace:` dependencies, transitively), under the `src` of a package its
//     own files reach by a relative import (translate's tests import `../../front/src/…`), a test file of the latest
//     attestation's report, or a shared mutation input (MUTATION_CONFIG). It is narrower than the input hash
//     (inputHash covers every tracked file outside the plan and docs): the hash decides staleness, where hashing too much
//     costs a re-attestation; admission decides which merges a red package blocks, where blocking too much deadlocks
//     every unrelated merge, which the panel rejected. A change it misses is still caught by the next attestation.
//     The killedBy rule is applied per test FILE: Stryker attributes a test only by its start position, and an edit to a
//     file's prelude, helpers, imports or hooks changes its tests without touching their bodies (D-15 decision 7), so
//     any change to such a file, or its removal, counts as modifying a relied test.
//
// (b) Staleness (decision 12). The bound is STALENESS_TARGET_DAYS (7) when the committed audit-cycle projection
//     (T-P2-99, PROJECTION_PATH; T-P2-102's cost profile feeds it) fits it at every projected load, and none otherwise:
//     the step then binds no bound and prints the H-16 escalation (the owner's choice of dedicated runner capacity or the
//     frozen-input exit procedure) with the figures. The bound is never anything but the target or none, so it is never
//     loosened silently; a missing or unreadable projection fails the step. With a bound, an attestation older than it is
//     stale: the step prints a re-attestation filing request and the attestation cannot carry a phase exit.
//     Independently of time, an attestation whose input hash is not HEAD's is stale-by-input (staleness reasons name
//     what changed: the package's own src, a workspace dependency's src, tests, configuration); a change to a workspace
//     dependency's src makes every dependent's attestation stale, because the input hash covers it (T-P2-96).
//
// (c) Exits and releases (decision 12, as D-16 amends it for front). On a phase exit of T-P2-EXIT or a later phase
//     (EXIT_PHASES; the context is the branch `tsl/T-<phase>-EXIT-…` or a commit `T-<phase>-EXIT: …` in base..HEAD) and
//     on a release (TSL_MUTATION_RELEASE=1), every unit of EXIT_PACKAGES (tsir, translate, front-core) needs an
//     attestation on the ledger whose input hash equals HEAD's (frozen-input procedure: an exit commit is valid when it
//     equals an attested commit plus plan-only commits, which leave the input hash unchanged), re-verified green on the
//     audit profile, with intact ledger blobs, and not older than the bound when one is bound. front-core is a scoped
//     front attestation whose recorded scope is the committed front-core list at C (the verifier) and at HEAD (here: a
//     plan-only commit can change `.plan/mutation-scope.json` without changing the input hash); a whole-package front
//     measurement is not one. Then the front refusal-guard census (D-16 decision 2b) must be complete at HEAD
//     (censusProblem, scripts/mutation-guard-census.mjs, T-P2-155): a published guard-census job record of front on
//     the ledger at HEAD's front input hash, intact, whose census set is the selector's at HEAD and whose every mutant
//     is detected or a registered equivalent applicable at HEAD (100 %, KPI-GATES P2 row 11). A missing
//     attestation fails the step and prints a re-attestation filing request. front-rest (ADVISORY_PACKAGES) never
//     gates an exit, a release or a merge.
//
// (d) Scope coverage (D-16 decision 2, T-P2-154). Every tracked `packages/front/src/**\/*.ts` file at HEAD (not
//     `*.d.ts`) is in exactly one list of `.plan/mutation-scope.json` (SCOPE_PATH), and every listed file exists; a new
//     file goes to front-core. The step fails otherwise, and when the file is missing or invalid.
//
// Red admission for front (D-16): rule (a) is scoped to front-core. A change to a front-rest source file (the
// committed front-rest list at HEAD) does not touch front; every other file under `packages/front/` (core and unlisted
// sources, tests, support) still does.
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { PACKAGES, formatScore } from "../stryker.config.gate.mjs"
import { REGISTER_PATH } from "./mutation-equivalents.mjs"
import { CENSUS_PACKAGE, censusProblem as readCensus } from "./mutation-guard-census.mjs"
import { currentVersions } from "./mutation-incremental.mjs"
import {
  ATTESTED_SCOPE,
  LEDGER_BRANCH,
  LEDGER_REF,
  SCOPES,
  SCOPE_PATH,
  gitSource,
  inputHash,
  isInputPath,
  latestAttestations,
  ledgerHead,
  readAttestation,
  scopeCoverage,
  scopesAt,
} from "./mutation-ledger.mjs"

/** The staleness target of D-15 decision 12, in days. The bound is this or none; never a larger number. */
export const STALENESS_TARGET_DAYS = 7

/** The committed audit-cycle projection (T-P2-99) the bound is set from. */
export const PROJECTION_PATH = ".reports/tsl/mutation-pilot/projection.json"

/** The owner gate the staleness bound escalates to when the projection does not fit. */
export const STALENESS_GATE = "H-16"

/**
 * The units every exit and release needs attested at its input hash (D-15 decision 12 as D-16 amends it): tsir and
 * translate whole, and front-core, a scoped front attestation over `.plan/mutation-scope.json#front-core`.
 */
export const EXIT_PACKAGES = Object.freeze(["tsir", "translate", "front-core"])

/** The units measured and reported advisory only (D-16 decision 2c): they never gate a merge, an exit or a release. */
export const ADVISORY_PACKAGES = Object.freeze(["front-rest"])

/**
 * The ledger package and scope of a unit: a scope name of SCOPES is that scope of its package, anything else a whole
 * package with no scope. `{ package, scope }`.
 */
export const unitOf = (unit) => (Object.hasOwn(SCOPES, unit) ? { package: SCOPES[unit], scope: unit } : { package: unit, scope: null })

/** The task that delivers the front refusal-guard census record and its reader (D-16 decision 2b). */
export const CENSUS_TASK = "T-P2-155"

/**
 * The front refusal-guard census at an exit or release (D-16 decision 2b): null when the census is complete at `head`,
 * else why not. The reader is CENSUS_TASK's (scripts/mutation-guard-census.mjs `censusProblem`): a missing, broken,
 * stale-selection or incomplete record fails every exit and release (a failing exit, never a pass). `options` reach
 * the reader (`versions`, `hash`, `readSource`).
 */
export const censusProblem = (root, head, options = {}) => readCensus(root, head, options)

/** T-P2-EXIT and every later phase exit, in the PROTOCOL §2 phase order (M0 P0 P1 P2 P3 P4 PS P5 P6 P7 P8 P9 P10 P11 P12 P13 P14 P15). */
export const EXIT_PHASES = Object.freeze(["P2", "P3", "P4", "PS", "P5", "P6", "P7", "P8", "P9", "P10", "P11", "P12", "P13", "P14", "P15"])

/** Shared mutation inputs: a change to one touches every package (Stryker and vitest configs, skip list, register, lockfile). */
export const MUTATION_CONFIG = Object.freeze([
  "stryker.config.mjs",
  "stryker.config.gate.mjs",
  "stryker.config.skip.json",
  "stryker.config.vitest.mjs",
  "stryker.setup.vitest.mjs",
  "vitest.config.ts",
  "pnpm-lock.yaml",
  REGISTER_PATH,
])

/** The format tag of a cold PR-mode result (T-P2-66 writes it; this step reads it from TSL_MUTATION_PR_EVIDENCE). */
export const PR_EVIDENCE_FORMAT = "tsl-mutation-pr/1"

/** A task id (PROTOCOL §2 and .tasks ids) at the start of a commit subject or a branch name after `tsl/`. */
const TASK_ID = /^(T-[A-Z][A-Z0-9]*-(?:EXIT|\d+[a-z]?)(?:-F\d+)?)(?![\w])/

/** `requestDir` of scripts/mutation-runner.mjs for a red attestation (kept equal by a test). */
export const redRequestDir = (pkg, commit, hash) => `filing-requests/${pkg}/red/${commit}/${hash}`

const git = (root, args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024 })

const sameList = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, index) => value === b[index])

const tryGit = (root, args) => {
  try {
    return git(root, args)
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------------------------------------------
// (b) The staleness bound.

/**
 * The staleness bound from a projection (T-P2-99's projection.json): `{ bound, fits, figures, reason }`. It fits when
 * the central audit cycle of every package together takes at most `target` wall-days at every projected load; then
 * `bound` is `target`, else null. A projection without central cycle figures is an error (never a silent bound).
 */
export function stalenessBound(projection, target = STALENESS_TARGET_DAYS) {
  const atLoad = projection?.cycle?.central?.wallDaysAtLoad
  const entries = atLoad !== null && typeof atLoad === "object" ? Object.entries(atLoad) : []
  if (entries.length === 0 || entries.some(([load, days]) => !Number.isFinite(Number(load)) || typeof days !== "number" || !Number.isFinite(days))) {
    throw new Error("the projection has no central audit-cycle wall-days per load (cycle.central.wallDaysAtLoad)")
  }
  const sorted = entries.map(([load, days]) => [Number(load), days]).sort(([a], [b]) => a - b)
  const worst = sorted.reduce((max, entry) => (entry[1] > max[1] ? entry : max))
  const best = sorted.reduce((min, entry) => (entry[1] < min[1] ? entry : min))
  const low = projection.cycle?.low?.wallDaysAtLoad
  const figures = {
    machineH: projection.cycle.central.machineH ?? null,
    wallDaysAtLoad: Object.fromEntries(sorted.map(([load, days]) => [String(load), days])),
    lowWallDays: low !== null && typeof low === "object" ? Math.min(...Object.values(low).filter((v) => typeof v === "number")) : null,
  }
  const fits = worst[1] <= target
  const span = `${best[1]} to ${worst[1]} wall-days central at load ${sorted[0][0]} to ${sorted[sorted.length - 1][0]} (${figures.machineH} machine-h)`
  return fits
    ? { bound: target, fits, figures, reason: `the audit cycle fits ${target} days: ${span}` }
    : { bound: null, fits, figures, reason: `the audit cycle does not fit ${target} days: ${span}${figures.lowWallDays === null ? "" : `, low bracket from ${figures.lowWallDays}`}` }
}

/** The bound read from the committed projection in `root`; throws when it is missing or unreadable. */
export function readBound(root, target = STALENESS_TARGET_DAYS) {
  let projection
  try {
    projection = JSON.parse(readFileSync(path.join(root, PROJECTION_PATH), "utf8"))
  } catch (error) {
    throw new Error(`${PROJECTION_PATH} is missing or does not parse (${error.message}): the staleness bound is never set without it`)
  }
  return stalenessBound(projection, target)
}

/** Whole days from an ISO date (YYYY-MM-DD) to `now`. */
export const ageInDays = (date, now) => Math.floor((now.getTime() - Date.parse(`${date}T00:00:00Z`)) / 86_400_000)

/** Whether an attestation dated `date` is older than the bound (never, when no bound is bound). */
export const isTimeStale = (date, bound, now) => bound !== null && ageInDays(date, now) > bound

// ---------------------------------------------------------------------------------------------------------------
// Packages and what touches them.

/** The workspace packages at `commit`: Map short name (`packages/<name>`) => { name, deps: [short names] }. */
export function workspacePackages(root, commit) {
  const listing = git(root, ["ls-tree", "-r", "--name-only", commit, "--", "packages/"])
  const manifests = listing.split("\n").filter((file) => /^packages\/[^/]+\/package\.json$/.test(file))
  const byName = new Map()
  const raw = []
  for (const file of manifests) {
    const short = file.split("/")[1]
    const json = JSON.parse(git(root, ["show", `${commit}:${file}`]))
    raw.push([short, json])
    if (typeof json.name === "string") byName.set(json.name, short)
  }
  const packages = new Map()
  for (const [short, json] of raw) {
    const all = { ...json.dependencies, ...json.devDependencies, ...json.peerDependencies }
    const deps = Object.entries(all)
      .filter(([name, spec]) => typeof spec === "string" && spec.startsWith("workspace:") && byName.has(name))
      .map(([name]) => byName.get(name))
    packages.set(short, { name: json.name, deps })
  }
  return packages
}

/** The transitive workspace dependencies of `pkg` (short names, sorted, `pkg` excluded). */
export function dependenciesOf(packages, pkg) {
  const seen = new Set()
  const stack = [...(packages.get(pkg)?.deps ?? [])]
  while (stack.length > 0) {
    const next = stack.pop()
    if (next === pkg || seen.has(next)) continue
    seen.add(next)
    stack.push(...(packages.get(next)?.deps ?? []))
  }
  return [...seen].sort()
}

const IMPORT_SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'](\.{1,2}\/[^"']+)["']/

/**
 * The other packages whose `src` the files of `packages/<pkg>/` reach by a relative import at `commit` (static
 * specifiers only, one `git grep` over the commit's tree; a computed path is not seen, and the next attestation catches
 * what it misses). Short names, sorted.
 */
export function reachedPackages(root, commit, pkg) {
  const pattern = String.raw`(from|import|require)[[:space:]]*\(?[[:space:]]*["']\.\.?/[^"']+["']`
  const sources = ["*.ts", "*.mts", "*.cts", "*.tsx", "*.mjs", "*.js", "*.cjs"].map((glob) => `packages/${pkg}/**/${glob}`)
  // Exit status 1 is "no match".
  const out = tryGit(root, ["grep", "-I", "-o", "-E", pattern, commit, "--", ...sources]) ?? ""
  const reached = new Set()
  for (const line of out.split("\n")) {
    // `<commit>:<path>:<match>`
    const rest = line.slice(commit.length + 1)
    const colon = rest.indexOf(":")
    if (colon === -1) continue
    const file = rest.slice(0, colon)
    const spec = IMPORT_SPECIFIER.exec(rest.slice(colon + 1))?.[1] ?? /["'](\.{1,2}\/[^"']+)["']/.exec(rest.slice(colon + 1))?.[1]
    if (spec === undefined) continue
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec))
    const hit = /^packages\/([^/]+)\/src\//.exec(target)
    if (hit !== null && hit[1] !== pkg) reached.add(hit[1])
  }
  return [...reached].sort()
}

/**
 * Whether a changed file touches package `pkg` for the admission rule: its own directory, the `src` of `deps` (its
 * transitive workspace dependencies and the packages it reaches by relative imports), a file of `testFiles` (the
 * latest attestation report's test files), or a MUTATION_CONFIG file; never a file of `outside`, the package's source
 * files outside its attested scope (front-rest for front, D-16), whose change rule (a) does not judge.
 */
export function touchedPackage(file, pkg, deps, testFiles = [], outside = []) {
  if (outside.includes(file)) return false
  if (file.startsWith(`packages/${pkg}/`)) return true
  if (deps.some((dep) => file.startsWith(`packages/${dep}/src/`))) return true
  return testFiles.includes(file) || MUTATION_CONFIG.includes(file)
}

/** The test files the `killedBy` of a report's mutants relies on (test keys are `<file>@<line>:<column>\n<name>`). */
export function reliedTestFiles(report) {
  const files = new Set()
  for (const slot of Object.values(report?.files ?? {})) {
    for (const mutant of slot?.mutants ?? []) {
      for (const key of mutant.killedBy ?? []) {
        const at = typeof key === "string" ? key.lastIndexOf("@", key.indexOf("\n") === -1 ? key.length : key.indexOf("\n")) : -1
        if (at > 0) files.add(key.slice(0, at))
      }
    }
  }
  return [...files].sort()
}

// ---------------------------------------------------------------------------------------------------------------
// The merge: its range, its tasks, and the files each task changed.

/** The task id a branch name carries (`tsl/<id>-<slug>`), or null. */
export function taskOfBranch(branch) {
  if (typeof branch !== "string" || !branch.startsWith("tsl/")) return null
  return TASK_ID.exec(branch.slice("tsl/".length))?.[1] ?? null
}

/** The task id a commit subject starts with (`T-P2-108: …`), or null. */
export const taskOfSubject = (subject) => TASK_ID.exec(subject ?? "")?.[1] ?? null

/**
 * The commits of base..head with their task (subject prefix, else the branch's task, else null) and changed files
 * (renames split into a deletion and an addition): `[{ commit, task, files: [{ status, file }] }]`, oldest first.
 */
export function rangeCommits(root, base, head, branchTask = null) {
  const log = git(root, ["log", "--reverse", "--format=%H%x09%s", `${base}..${head}`])
  const commits = []
  for (const line of log.split("\n").filter((entry) => entry !== "")) {
    const tab = line.indexOf("\t")
    const commit = line.slice(0, tab)
    const fields = git(root, ["diff", "--name-status", "--no-renames", "-z", `${commit}^1`, commit, "--"]).split("\0")
    const files = []
    for (let i = 0; i + 1 < fields.length; i += 2) files.push({ status: fields[i], file: fields[i + 1] })
    commits.push({ commit, task: taskOfSubject(line.slice(tab + 1)) ?? branchTask, files })
  }
  return commits
}

/** The changed files of each task in a range: Map task id (or null for unattributed commits) => Set of files. */
export function filesByTask(commits) {
  const byTask = new Map()
  for (const { task, files } of commits) {
    const set = byTask.get(task) ?? new Set()
    for (const { file } of files) set.add(file)
    byTask.set(task, set)
  }
  return byTask
}

/** The exit contexts of a merge: the phase exits (EXIT_PHASES) its branch or commits name, sorted. */
export function exitsOf(tasks) {
  const exits = new Set()
  for (const task of tasks) {
    const match = /^T-([A-Z][A-Z0-9]*)-EXIT$/.exec(task ?? "")
    if (match !== null && EXIT_PHASES.includes(match[1])) exits.add(task)
  }
  return [...exits].sort()
}

// ---------------------------------------------------------------------------------------------------------------
// Remediation tasks.

/** Every task file at `commit`: `[{ id, path, text }]` (both roots, PROTOCOL §15). */
export function taskFiles(root, commit) {
  const listing = git(root, ["ls-tree", "-r", "--name-only", commit, "--", ".plan/phases/", ".tasks/epics/"])
  return listing
    .split("\n")
    .filter((file) => /\/tasks\/T-[^/]+\.md$/.test(file))
    .map((file) => {
      const text = git(root, ["show", `${commit}:${file}`])
      const id = /^id:\s*(\S+)\s*$/m.exec(text)?.[1] ?? null
      return { id, path: file, text }
    })
    .filter((task) => task.id !== null)
}

/** Every task id a text names (whole ids: `T-P2-10` is not named by `T-P2-108`). */
export const namedTasks = (text) => new Set([...text.matchAll(/(?<![\w-])T-[A-Z][A-Z0-9]*-(?:EXIT|\d+[a-z]?)(?:-F\d+)?(?![\w-])/g)].map((match) => match[0]))

/**
 * The remediation of a red package: the tasks whose file cites one of `requestDirs` (the red filing requests of the
 * package's current red streak), and the task ids their handoff logs (the text after
 * `## Handoff log`) name as part of it. Returns `{ remediation: [ids], admitted: Set of ids }`.
 */
export function remediationOf(tasks, requestDirs) {
  const remediation = tasks.filter((task) => requestDirs.some((dir) => task.text.includes(dir)))
  const admitted = new Set(remediation.map((task) => task.id))
  for (const task of remediation) {
    const at = task.text.indexOf("## Handoff log")
    if (at !== -1) for (const id of namedTasks(task.text.slice(at))) admitted.add(id)
  }
  return { remediation: remediation.map((task) => task.id).sort(), admitted }
}

// ---------------------------------------------------------------------------------------------------------------
// (a) The admission decision (pure).

/**
 * Whether a cold PR-mode result admits a merge at `head` into red package `pkg`: the format, package and head match,
 * the run was cold, and it lists zero new survivors. Returns null when it admits, else why not.
 */
export function prEvidenceProblem(evidence, pkg, head) {
  if (evidence === undefined || evidence === null) return "no cold PR-mode result (TSL_MUTATION_PR_EVIDENCE)"
  if (evidence.format !== PR_EVIDENCE_FORMAT) return `the PR-mode result is not a ${PR_EVIDENCE_FORMAT} record`
  if (evidence.package !== pkg) return `the PR-mode result is of package ${JSON.stringify(evidence.package)}, not ${pkg}`
  if (evidence.head !== head) return `the PR-mode result is at ${String(evidence.head).slice(0, 12)}, not HEAD ${head.slice(0, 12)}`
  if (evidence.cold !== true) return "the PR-mode run was not cold"
  if (!Array.isArray(evidence.newSurvivors)) return "the PR-mode result lists no newSurvivors"
  if (evidence.newSurvivors.length > 0) return `the PR-mode run shows ${evidence.newSurvivors.length} new survivor(s): ${evidence.newSurvivors.slice(0, 3).join(", ")}${evidence.newSurvivors.length > 3 ? ", …" : ""}`
  return null
}

/**
 * The admission of a merge into a red package (decision 11). `touching` maps each task (null: unattributed commits)
 * whose files touch the package to those files; `admitted` is the remediation's admitted task ids; `relied` the
 * killedBy-relied test files; `changed` every file the merge changes; `prProblem` prEvidenceProblem's answer.
 * Returns `{ admitted: boolean, lines: [string] }`.
 */
export function admission({ pkg, touching, admitted, remediation, relied, changed, prProblem }) {
  const lines = []
  const outsiders = [...touching.keys()].filter((task) => task === null || !admitted.has(task))
  if (outsiders.length === 0) {
    lines.push(`${pkg} is red; the merge's tasks touching it (${[...touching.keys()].join(", ")}) are its remediation (${remediation.join(", ") || "none filed"}) or named in its handoff`)
    return { admitted: true, lines }
  }
  const who = outsiders.map((task) => task ?? "unattributed commits").join(", ")
  const reliedChanged = relied.filter((file) => changed.has(file))
  if (prProblem === null && reliedChanged.length === 0) {
    lines.push(`${pkg} is red; ${who} admitted by a cold PR-mode run with zero new survivors that removes or modifies no killedBy-relied test`)
    return { admitted: true, lines }
  }
  const why = []
  why.push(remediation.length === 0 ? "no remediation task cites a red filing request of the current red streak" : `not the remediation (${remediation.join(", ")}) nor named in its handoff`)
  if (prProblem !== null) why.push(prProblem)
  if (reliedChanged.length > 0) why.push(`it removes or modifies killedBy-relied test file(s): ${reliedChanged.slice(0, 3).join(", ")}${reliedChanged.length > 3 ? ", …" : ""}`)
  lines.push(`${pkg} is red: the merge is not admitted for ${who}: ${why.join("; ")}`)
  return { admitted: false, lines }
}

// ---------------------------------------------------------------------------------------------------------------
// Staleness reasons.

/** Why an attestation at `commit` is stale-by-input at `head` for `pkg`: a short list of what changed, or []. */
export function inputChanges(root, commit, head, pkg, deps) {
  const changed = tryGit(root, ["diff", "--name-only", "--no-renames", commit, head, "--"])
  if (changed === null) return [`the attested commit ${commit.slice(0, 12)} is not in this repository`]
  const reasons = new Set()
  for (const file of changed.split("\n").filter((line) => line !== "" && isInputPath(line))) {
    if (file.startsWith(`packages/${pkg}/src/`)) reasons.add(`${pkg} src`)
    else if (deps.some((dep) => file.startsWith(`packages/${dep}/src/`))) reasons.add(`workspace dependency ${file.split("/")[1]} src`)
    else if (file.startsWith(`packages/${pkg}/`)) reasons.add(`${pkg} tests or support`)
    else if (MUTATION_CONFIG.includes(file)) reasons.add(`mutation configuration (${file})`)
    else reasons.add("other hashed inputs")
  }
  return [...reasons].sort()
}

// ---------------------------------------------------------------------------------------------------------------
// The ledger.

/** The attestation directories of `pkg` whose input hash is `hash` (any commit), from the ledger. */
export function attestationsAt(root, pkg, hash) {
  if (ledgerHead(root) === null) return []
  return git(root, ["ls-tree", "-r", "--name-only", LEDGER_REF, "--", `attestations/${pkg}/`])
    .split("\n")
    .filter((line) => line.endsWith(`/${hash}/manifest.json`))
    .map((line) => path.posix.dirname(line))
    .sort()
}

/** The attestation directories of `pkg` on the ledger, newest first (ledger order, as latestAttestations reads it). */
export function attestationHistory(root, pkg) {
  if (ledgerHead(root) === null) return []
  const log = git(root, ["log", "--format=", "--name-only", "--diff-filter=A", LEDGER_REF, "--", `attestations/${pkg}/`])
  // The pathspec limits the log to `pkg`'s attestations; the pattern keeps their manifests (one per attestation).
  return log
    .split("\n")
    .filter((line) => /^attestations\/[^/]+\/[0-9a-f]{40}\/[0-9a-f]{64}\/manifest\.json$/.test(line))
    .map((line) => path.posix.dirname(line))
}

/**
 * The current red streak of a package from its `history` (newest first): the re-verified red attestations after its
 * last green one, newest first, as `[{ dir, manifest, result }]`. A refused or broken attestation neither extends nor
 * ends it (it carries no score claim); the first green one ends it.
 */
export function redStreak(history, read) {
  const streak = []
  for (const dir of history) {
    const { manifest, result, integrity } = read(dir)
    if (integrity.length > 0 || result === null) continue
    if (result.verdict === "green") break
    if (result.verdict === "red") streak.push({ dir, manifest, result })
  }
  return streak
}

/** One re-attestation filing request line (printed; the orchestrator files it under PROTOCOL §5). */
export const reattestRequest = (pkg, head, hash, why) => `mutation policy: filing request: re-attest ${pkg} at ${head.slice(0, 12)} (input hash ${hash.slice(0, 12)}): ${why}`

// ---------------------------------------------------------------------------------------------------------------
// The policy over a repository.

/**
 * Runs the policy in `root` at HEAD. Options: `base` (default TSL_MUTATION_BASE or `main`), `branch` (default the
 * current branch), `release` (TSL_MUTATION_RELEASE=1), `prEvidence` (parsed TSL_MUTATION_PR_EVIDENCE), `versions`
 * (default the installed Node and Stryker), `now`, `read` (readAttestation), `packages` (default PACKAGES), `bound`
 * (default readBound), `readSource` ((commit, file) => text | null, default git show; reads SCOPE_PATH), `census`
 * ((root, head) => null | problem, default censusProblem). Returns `{ status, lines, errors }`.
 */
export function evaluate(root, options = {}) {
  const lines = []
  const errors = []
  const read = options.read ?? ((dir) => readAttestation(root, dir))
  const now = options.now ?? new Date()
  const packages = options.packages ?? PACKAGES
  const head = git(root, ["rev-parse", "HEAD"]).trim()

  let bound
  try {
    bound = options.bound ?? readBound(root)
  } catch (error) {
    errors.push(`mutation policy: staleness: ${error.message}`)
    return { status: 1, lines, errors }
  }
  lines.push(
    bound.bound === null
      ? `mutation policy: staleness: no bound is bound: ${bound.reason}; escalated to owner gate ${STALENESS_GATE} (dedicated runner capacity, or the frozen-input exit procedure: an exit commit is valid when it equals an attested commit plus plan-only commits); exits and releases need an attestation at their own input hash`
      : `mutation policy: staleness: bound ${bound.bound} days (${bound.reason})`,
  )

  // (d) Scope coverage (D-16): the committed scope file at HEAD covers every front source file exactly once.
  const readSource = options.readSource ?? gitSource(root)
  let scopes = null
  try {
    scopes = scopesAt(readSource, head)
  } catch (error) {
    errors.push(`mutation policy: scope: ${error.message}`)
  }
  if (scopes !== null) {
    const scoped = [...new Set(Object.values(SCOPES))].map((pkg) => `packages/${pkg}/src/`)
    const sources = git(root, ["ls-tree", "-r", "--name-only", head, "--", ...scoped]).split("\n").filter((line) => line !== "")
    const failures = scopeCoverage(scopes, sources)
    for (const failure of failures) errors.push(`mutation policy: scope: ${failure}`)
    if (failures.length === 0) lines.push(`mutation policy: scope: ${SCOPE_PATH} lists every front source file once (${Object.entries(scopes).map(([name, files]) => `${name} ${files.length}`).join(", ")}); ${ADVISORY_PACKAGES.join(", ")} is advisory and gates nothing (D-16)`)
  }

  const branch = options.branch ?? tryGit(root, ["rev-parse", "--abbrev-ref", "HEAD"])?.trim() ?? "HEAD"
  const branchTask = taskOfBranch(branch)
  const baseRef = options.base ?? process.env.TSL_MUTATION_BASE ?? "main"
  const base = tryGit(root, ["merge-base", baseRef, "HEAD"])?.trim() ?? null
  const commits = base === null ? [] : rangeCommits(root, base, head, branchTask)
  if (base === null) lines.push(`mutation policy: no merge base with ${baseRef}; the admission rule has no merge to judge`)
  const byTask = filesByTask(commits)
  const changed = new Set(commits.flatMap((c) => c.files.map((f) => f.file)))
  const tasks = new Set([...byTask.keys()].filter((task) => task !== null))
  if (branchTask !== null) tasks.add(branchTask)
  const exits = exitsOf(tasks)
  const release = options.release ?? process.env.TSL_MUTATION_RELEASE === "1"

  const latest = latestAttestations(root)
  if (latest.size === 0) lines.push(`mutation policy: no attestation on ${LEDGER_BRANCH}`)
  let workspace
  let taskList
  const versions = options.versions ?? currentVersions(root)
  const hashes = new Map()
  const hashOf = (pkg) => {
    if (!hashes.has(pkg)) hashes.set(pkg, inputHash(root, head, pkg, versions))
    return hashes.get(pkg)
  }

  for (const pkg of [...new Set([...packages, ...latest.keys()])]) {
    const entry = latest.get(pkg)
    if (entry === undefined) {
      lines.push(`mutation policy: ${pkg}: no attestation`)
      continue
    }
    const { manifest, result, integrity } = read(entry.dir)
    if (integrity.length > 0 || result === null) {
      lines.push(`mutation policy: ${pkg}: the latest attestation is broken (check-step 66 reports it); no claim to enforce`)
      continue
    }
    workspace ??= workspacePackages(root, head)
    const deps = [...new Set([...dependenciesOf(workspace, pkg), ...reachedPackages(root, head, pkg)])].sort()
    const at = `${manifest.commit.slice(0, 12)} (${manifest.date})`
    const stale = []
    if (manifest.inputHash !== hashOf(pkg)) stale.push(`stale by input since ${at}: ${inputChanges(root, manifest.commit, head, pkg, deps).join(", ") || "versions"}`)
    if (isTimeStale(manifest.date, bound.bound, now)) {
      stale.push(`older than ${bound.bound} days`)
      lines.push(reattestRequest(pkg, head, hashOf(pkg), `the latest attestation (${at}) is ${ageInDays(manifest.date, now)} days old (> ${bound.bound})`))
    }
    const verdict = result.verdict === "refused" ? `refused at ${at}` : `${result.verdict} at ${at}, strict ${formatScore(result.score.strict)} %`
    lines.push(`mutation policy: ${pkg}: ${verdict}${stale.length > 0 ? `; ${stale.join("; ")}` : "; fresh"}`)
    if (result.verdict === "green" || base === null) continue

    // (a) The red package's admission rule. A refused latest attestation keeps a red streak behind it (redStreak).
    let streak = null
    let enforcing = result.verdict === "red" ? { manifest, result } : null
    if (enforcing === null) {
      streak = redStreak(attestationHistory(root, pkg), read)
      if (streak.length === 0) {
        lines.push(`mutation policy: ${pkg}: no red attestation since the last green one; no admission rule to enforce`)
        continue
      }
      enforcing = streak[0]
      lines.push(`mutation policy: ${pkg}: the latest re-verified verdict is red at ${enforcing.manifest.commit.slice(0, 12)} (${enforcing.manifest.date}); a ${result.verdict} attestation does not end a red streak`)
    }
    const testFiles = Object.keys(enforcing.result.merged?.testFiles ?? {})
    // D-16: rule (a) of a scoped package judges its attested scope only; its other scopes' sources do not touch it.
    const outside = ATTESTED_SCOPE[pkg] === undefined || scopes === null ? [] : Object.entries(SCOPES).filter(([name, owner]) => owner === pkg && name !== ATTESTED_SCOPE[pkg]).flatMap(([name]) => scopes[name])
    const touching = new Map()
    for (const [task, files] of byTask) {
      const hit = [...files].filter((file) => touchedPackage(file, pkg, deps, testFiles, outside))
      if (hit.length > 0) touching.set(task, hit)
    }
    if (touching.size === 0) {
      lines.push(`mutation policy: ${pkg} is red; the merge does not touch it`)
      continue
    }
    streak ??= redStreak(attestationHistory(root, pkg), read)
    taskList ??= taskFiles(root, head)
    const requests = streak.map((red) => redRequestDir(pkg, red.manifest.commit, red.manifest.inputHash))
    const { remediation, admitted } = remediationOf(taskList, requests)
    const decision = admission({
      pkg,
      touching,
      admitted,
      remediation,
      relied: reliedTestFiles(enforcing.result.merged),
      changed,
      prProblem: prEvidenceProblem(options.prEvidence, pkg, head),
    })
    for (const line of decision.lines) (decision.admitted ? lines : errors).push(`mutation policy: ${line}`)
    if (decision.admitted) lines.push(`mutation policy: ${pkg} stays red until a new green attestation`)
  }

  // (c) Exits and releases.
  const contexts = [...exits, ...(release ? ["release"] : [])]
  for (const context of contexts) {
    for (const name of EXIT_PACKAGES) {
      const unit = unitOf(name)
      const hash = hashOf(unit.package)
      const candidates = attestationsAt(root, unit.package, hash)
      const problems = []
      let ok = null
      for (const dir of candidates) {
        const { manifest, result, integrity } = read(dir)
        const scope = result?.scope ?? null
        if (integrity.length > 0 || result === null) problems.push(`${dir}: broken ledger entry`)
        else if (manifest.profile !== "audit") problems.push(`${dir}: profile ${manifest.profile}, not audit`)
        else if (result.verdict !== "green") problems.push(`${dir}: ${result.verdict}${result.score ? ` (strict ${formatScore(result.score.strict)} %)` : ""}`)
        else if ((scope?.name ?? null) !== unit.scope) problems.push(`${dir}: ${scope === null ? "records no scope (a whole-package measurement)" : `records the scope ${scope.name}`}, not ${unit.scope ?? "the whole package"}`)
        else if (unit.scope !== null && (scopes === null || !sameList(scope.files, scopes[unit.scope]))) problems.push(`${dir}: its ${unit.scope} scope (${scope.files?.length ?? 0} file(s)) is not ${SCOPE_PATH}#${unit.scope} at HEAD${scopes === null ? " (unreadable)" : ` (${scopes[unit.scope].length} file(s))`}`)
        else if (isTimeStale(manifest.date, bound.bound, now)) problems.push(`${dir}: older than ${bound.bound} days`)
        else {
          ok = { dir, manifest, result }
          break
        }
      }
      if (ok !== null) {
        lines.push(`mutation policy: ${context}: ${name} attested at the exit's input hash ${hash.slice(0, 12)} (${ok.manifest.commit.slice(0, 12)}, ${ok.manifest.date}, strict ${formatScore(ok.result.score.strict)} %)`)
        continue
      }
      errors.push(`mutation policy: ${context}: ${name} has no green audit attestation at the exit's input hash ${hash.slice(0, 12)}${problems.length > 0 ? ` (${problems.join("; ")})` : ""}`)
      lines.push(reattestRequest(name, head, hash, `${context} needs it (frozen-input exit procedure)`))
    }
    const census = (options.census ?? ((at, commit) => censusProblem(at, commit, { versions, hash: hashOf(CENSUS_PACKAGE), readSource })))(root, head)
    if (census === null) lines.push(`mutation policy: ${context}: the front refusal-guard census is complete at ${head.slice(0, 12)} (D-16)`)
    else errors.push(`mutation policy: ${context}: ${census}`)
  }
  if (contexts.length === 0) lines.push("mutation policy: not a phase exit or release; no exit attestation is required")
  return { status: errors.length > 0 ? 1 : 0, lines, errors }
}
