#!/usr/bin/env node
// The mutation plan enumerator (T-P2-94, D-15 decision 3): every mutant Stryker would run for a package, keyed by
// (file, mutator, location, replacement), with its static / hybrid / only-static class, using the real run's options.
//
//   node scripts/mutation-enumerate.mjs --package translate [--mutate <spec>] [--json] [--timing]
//                                       [--overlap <file>:<l1>-<l2>[,…]] [--outside <file>:<l1>-<l2>[,…]]
//                                       [--plan <saved enumeration.json>]
//
// How it works. The CLI starts this file again as a worker (`--worker <out>`), which runs Stryker in-process from
// stryker.config.mjs (the same file, the same TSL_STRYKER_PACKAGE / TSL_STRYKER_MUTATE environment, so the same
// `mutate`, skip list, `ignoreStatic` table and `coverageAnalysis` as the real run) with this file added as a reporter
// plugin. Stryker instruments, runs its dry run (which must be green; the plan needs its per-test coverage), plans
// every mutant and announces the plan (`onMutationTestingPlanReady`). The reporter copies the plan and empties the
// array Stryker is about to execute (MutantTestPlanner.makePlan returns the array it announced), so no mutant runs.
// The options overridden for that are only the ones that cannot change the mutant set (ENUMERATION_OVERRIDES).
//
// Output is canonical JSON (sorted keys, two-space indent, trailing newline): no clock, no absolute path, files and
// mutants in a fixed order, so two runs at one commit are byte-identical. `--timing` adds the summed covering-test
// time (Stryker's `netTime`, measured by the dry run: a clock reading, so never byte-stable).
//
// Exports used by later tasks (T-P2-95, T-P2-96, T-P2-66, T-P2-109): mutantKey, enumerate, overlapping, outside,
// parseHunks, buildPlan, canonicalJson.
import "./lib/handed-over.mjs"
import { spawn } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { PACKAGES } from "../stryker.config.gate.mjs"

/** Where a command writes: the streams of the process, or a test's own.
 * @typedef {{ readonly stdout: { write(text: string): unknown }, readonly stderr: { write(text: string): unknown } }} Io */
/** @typedef {{ line: number, column: number }} Position */
/** A plan entry as the reporter keeps it: the positions are Stryker's, from 0.
 * @typedef {{ fileName: string, mutatorName: string, replacement: string, location: { start: Position, end: Position }, static: boolean, tests: number, plan: string, status?: string | undefined, netTime: number }} Snapshot */
/** @typedef {{ total: number, static: number, hybrid: number, onlyStatic: number }} Counts */
/** A mutant of an enumeration: its positions are the report schema's, from 1.
 * @typedef {{ key: string, mutator: string, replacement: string, location: { start: Position, end: Position }, static: boolean, tests: number, plan: string, status?: string }} PlannedMutant */
/** @typedef {{ format: string, package: string, mutate: readonly string[], ignoreStatic: boolean, counts: Counts, files: Record<string, { counts: Counts, mutants: PlannedMutant[], netTime?: number }>, netTime?: number }} Plan */

/** The format tag of an enumeration. */
export const FORMAT = "tsl-mutation-plan/1"

/** The reporter plugin's name, as `reporters` lists it. */
export const REPORTER = "tsl-mutation-plan"

/** The sandbox of an enumeration, beside (never on) the real run's `.reports/tmp/stryker/<pkg>/sandbox`. */
export const sandboxOf = (pkg) => `.reports/tmp/stryker/${pkg}/enumerate-sandbox`

/**
 * The options an enumeration sets over stryker.config.mjs, and why none of them can change which mutants exist or how
 * they are planned: `plugins` and `reporters` add the plan reporter and drop the real run's report writers (a json
 * reporter would overwrite the real report with an empty one); `incremental: false` makes the plan cold (an
 * incremental file would turn reused mutants into early results); `tempDirName` keeps the sandbox apart from a real
 * run's; `thresholds.break: null` because the emptied run has no score; `concurrency: 1` because only the dry run's
 * one test runner does any work (the planner reads coverage, not the pool size).
 */
export const ENUMERATION_OVERRIDES = ["plugins", "reporters", "incremental", "tempDirName", "thresholds", "concurrency"]

/** The options that decide the mutant set and its plan: an enumeration never overrides them. */
export const MUTANT_SET_OPTIONS = [
  "mutate",
  "mutator",
  "ignoreStatic",
  "coverageAnalysis",
  "testRunner",
  "vitest",
  "ignorePatterns",
  "disableTypeChecks",
  "ignorers",
  "testFiles",
]

/** The Stryker CLI options of an enumeration: the config file itself plus ENUMERATION_OVERRIDES, nothing else. */
export function enumerationOptions(base, pkg, pluginPath) {
  return {
    configFile: "stryker.config.mjs",
    plugins: [...(base.plugins ?? []), pluginPath],
    reporters: [REPORTER],
    incremental: false,
    tempDirName: sandboxOf(pkg),
    thresholds: { ...(base.thresholds ?? {}), break: null },
    concurrency: 1,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The reporter (runs inside Stryker, in the worker process).

/** What the reporter saw: the plan snapshot, and how many mutants were tested anyway (must stay 0).
 * @type {{ plans: Snapshot[] | undefined, tested: number }} */
export const captured = { plans: undefined, tested: 0 }

/** A plan entry reduced to what the enumeration keeps; Stryker's own 0-based location. */
function snapshot(plan) {
  const { mutant } = plan
  return {
    fileName: mutant.fileName,
    mutatorName: mutant.mutatorName,
    replacement: mutant.replacement,
    location: { start: { ...mutant.location.start }, end: { ...mutant.location.end } },
    static: mutant.static === true,
    tests: (mutant.coveredBy ?? []).length,
    plan: plan.plan,
    status: plan.plan === "EarlyResult" ? mutant.status : undefined,
    netTime: plan.plan === "Run" ? plan.netTime : 0,
  }
}

/**
 * Copies the announced plan and empties it. MutantTestPlanner.makePlan announces `{ mutantPlans }` and then returns
 * that same array to the executor, so after this no mutant is checked or run (tests/mutation-enumerate.test.ts pins the
 * installed planner's source).
 */
export function capturePlan(event, into = captured) {
  if (into.plans !== undefined) throw new Error("the mutation plan was announced twice")
  into.plans = event.mutantPlans.map(snapshot)
  event.mutantPlans.length = 0
}

class PlanReporter {
  static inject = []
  onMutationTestingPlanReady(event) {
    capturePlan(event)
  }
  onMutantTested() {
    captured.tested++
  }
}

/** The plugin declaration (the shape `declareClassPlugin(PluginKind.Reporter, …)` of @stryker-mutator/api returns). */
export const strykerPlugins = [{ kind: "Reporter", name: REPORTER, injectableClass: PlanReporter }]

// ---------------------------------------------------------------------------------------------------------------
// Keys, plans and queries (pure).

/**
 * The key of a mutant: `<file>:<line>:<col>-<line>:<col> <mutator> <replacement as JSON>`, with the 1-based
 * positions of the mutation-testing report schema and the file relative to the repository root (`/`-separated). A
 * report's mutant, keyed with its `files` key, gets the same key as the enumerated one.
 */
export function mutantKey(file, mutant) {
  const { start, end } = mutant.location
  return `${file}:${start.line}:${start.column}-${end.line}:${end.column} ${mutant.mutatorName} ${JSON.stringify(mutant.replacement)}`
}

const relativeFile = (fileName, root) => path.relative(root, fileName).split(path.sep).join("/")

/** A Stryker 0-based position as the report schema's 1-based one. */
const schemaPosition = (pos) => ({ line: pos.line + 1, column: pos.column + 1 })

/** Orders mutants by start, then end, then key. */
function compareMutants(a, b) {
  const { start: as, end: ae } = a.location
  const { start: bs, end: be } = b.location
  return as.line - bs.line || as.column - bs.column || ae.line - be.line || ae.column - be.column || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
}

const zeroCounts = () => ({ total: 0, static: 0, hybrid: 0, onlyStatic: 0 })

function count(counts, mutant) {
  counts.total++
  if (!mutant.static) return
  counts.static++
  if (mutant.tests > 0) counts.hybrid++
  else counts.onlyStatic++
}

/**
 * An enumeration from the reporter's snapshot: per file (relative to `root`), the mutants in order with their keys,
 * the counts { total, static, hybrid, onlyStatic } (hybrid = covered at load time and by a test; only-static = at load
 * time only) and, with `timing`, the summed `netTime` of the run plans. A duplicate key is an error: D-15 merges
 * evidence by key.
 * @param {{ pkg: string, mutate: readonly string[], ignoreStatic: boolean, snapshots: readonly Snapshot[], root: string, timing?: boolean }} run
 * @returns {Plan}
 */
export function buildPlan({ pkg, mutate, ignoreStatic, snapshots, root, timing = false }) {
  const files = {}
  const counts = zeroCounts()
  let netTime = 0
  const seen = new Set()
  for (const entry of snapshots) {
    const file = relativeFile(entry.fileName, root)
    const location = { start: schemaPosition(entry.location.start), end: schemaPosition(entry.location.end) }
    const mutant = { mutator: entry.mutatorName, replacement: entry.replacement, location, static: entry.static, tests: entry.tests, plan: entry.plan }
    if (entry.status !== undefined) mutant.status = entry.status
    mutant.key = mutantKey(file, { mutatorName: entry.mutatorName, replacement: entry.replacement, location })
    if (seen.has(mutant.key)) throw new Error(`duplicate mutant key ${mutant.key}`)
    seen.add(mutant.key)
    const slot = (files[file] ??= { counts: zeroCounts(), mutants: [], netTime: 0 })
    slot.mutants.push(mutant)
    count(slot.counts, mutant)
    count(counts, mutant)
    slot.netTime += entry.netTime
    netTime += entry.netTime
  }
  for (const slot of Object.values(files)) {
    slot.mutants.sort(compareMutants)
    if (!timing) delete slot.netTime
  }
  const plan = { format: FORMAT, package: pkg, mutate, ignoreStatic, counts, files }
  if (timing) plan.netTime = netTime
  return plan
}

/** Every mutant of an enumeration with its file. */
function* mutantsOf(plan) {
  for (const [file, slot] of Object.entries(plan.files)) for (const mutant of slot.mutants) yield { file, mutant }
}

const sortedKeys = (entries) => entries.map(({ mutant }) => mutant.key).sort()

/**
 * The keys of the mutants whose location overlaps a hunk: the mutant's lines [start, end] intersect the hunk's
 * [start, end] in the same file, so an enclosing `if`, block or function body containing a changed line is selected
 * (Stryker's `locationIncluded` would need the whole node inside the range).
 */
export function overlapping(plan, hunks) {
  const hit = [...mutantsOf(plan)].filter(({ file, mutant }) =>
    hunks.some((hunk) => hunk.file === file && mutant.location.start.line <= hunk.end && mutant.location.end.line >= hunk.start),
  )
  return sortedKeys(hit)
}

/**
 * The keys of the mutants of the ranges' files that no range includes the way a Stryker mutate range
 * (`<file>:<l1>-<l2>`) does: `locationIncluded`, the whole node from line l1 column 0 to line l2's end. These are
 * the cut-spanning mutants a set of line-range slices never runs.
 */
export function outside(plan, ranges) {
  const files = new Set(ranges.map((range) => range.file))
  const missed = [...mutantsOf(plan)].filter(
    ({ file, mutant }) =>
      files.has(file) && !ranges.some((range) => range.file === file && mutant.location.start.line >= range.start && mutant.location.end.line <= range.end),
  )
  return sortedKeys(missed)
}

/**
 * Parses `<file>:<l1>-<l2>[,…]`: each comma-separated item is `<file>:<l1>[-<l2>]`, or `<l1>[-<l2>]` for another
 * hunk of the previous item's file. Lines are 1-based and inclusive.
 */
export function parseHunks(spec) {
  const hunks = []
  let file
  for (const item of spec.split(",").map((part) => part.trim())) {
    const match = /^(?:(.+):)?(\d+)(?:-(\d+))?$/.exec(item)
    if (match === null) throw new Error(`malformed hunk "${item}" (expected <file>:<l1>-<l2>)`)
    file = match[1] ?? file
    if (file === undefined) throw new Error(`hunk "${item}" names no file`)
    const start = Number(match[2])
    const end = Number(match[3] ?? match[2])
    if (start < 1 || end < start) throw new Error(`hunk "${item}" is not a line range l1-l2 with 1 <= l1 <= l2`)
    hunks.push({ file, start, end })
  }
  return hunks
}

/** JSON with every object's keys sorted, two-space indent and a trailing newline. */
export function canonicalJson(value) {
  const sort = (v) =>
    Array.isArray(v) ? v.map(sort) : v !== null && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v
  return `${JSON.stringify(sort(value), null, 2)}\n`
}

// ---------------------------------------------------------------------------------------------------------------
// Running Stryker.

const SELF = fileURLToPath(import.meta.url)
const ROOT = path.resolve(path.dirname(SELF), "..")

/** The `mutate` patterns of a run: the narrowed spec, or the package default stryker.config.mjs uses. */
const mutateOf = (base) => base.mutate

/**
 * Enumerates a package: starts the worker (Stryker's log goes to this process's stderr), waits for it, and returns the
 * enumeration. `options.mutate` narrows the run like TSL_STRYKER_MUTATE (comma-separated globs, files or ranges).
 */
export async function enumerate(pkg, options = {}) {
  if (!PACKAGES.includes(pkg)) throw new Error(`--package must be one of ${PACKAGES.join(", ")}; got "${pkg}"`)
  const root = options.root ?? ROOT
  // The worker's hand-over file lives under the OS temp root, never in the repository (the sandbox copies the repository).
  const dir = mkdtempSync(path.join(tmpdir(), "tsl-enumerate-"))
  const out = path.join(dir, "plan.json")
  try {
    const env = workerEnv(process.env, pkg, options.mutate)
    const status = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [SELF, "--worker", out], { cwd: root, env, stdio: ["ignore", 2, 2] })
      child.on("error", reject)
      child.on("exit", (code, signal) => resolve(signal ? 1 : code))
    })
    if (status !== 0) throw new Error(`the enumeration worker exited ${status}: Stryker failed (see its log above; the dry run must be green)`)
    const raw = JSON.parse(readFileSync(out, "utf8"))
    return buildPlan({ ...raw, pkg, root, timing: options.timing === true })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * The worker's environment: the caller's, with the package selected and `TSL_STRYKER_MUTATE` set to `mutate` or
 * removed (an ambient narrowing must not leak into a whole-package enumeration); `TSL_STRYKER_INCREMENTAL` removed.
 */
export function workerEnv(base, pkg, mutate) {
  const env = { ...base, TSL_STRYKER_PACKAGE: pkg }
  delete env.TSL_STRYKER_MUTATE
  delete env.TSL_STRYKER_INCREMENTAL
  if (mutate) env.TSL_STRYKER_MUTATE = mutate
  return env
}

/** Throws unless the reporter captured a plan and no mutant ran (the worker's last check).
 * @param {{ plans: Snapshot[] | undefined, tested: number }} state */
export function assertCaptured(state) {
  if (state.plans === undefined) throw new Error("Stryker announced no mutation plan (the reporter plugin did not run, or nothing was mutated)")
  if (state.tested !== 0) throw new Error(`${state.tested} mutant(s) ran: the plan was not emptied`)
}

/** The worker: Stryker in-process with the plan reporter; writes the snapshot to `out`. */
async function worker(out) {
  const pkg = process.env.TSL_STRYKER_PACKAGE
  const base = (await import(pathToFileURL(path.resolve("stryker.config.mjs")).href)).default
  const { Stryker } = await import("@stryker-mutator/core")
  await new Stryker(enumerationOptions(base, pkg, SELF)).runMutationTest()
  assertCaptured(captured)
  writeFileSync(out, JSON.stringify({ mutate: mutateOf(base), ignoreStatic: base.ignoreStatic === true, snapshots: captured.plans }))
}

// ---------------------------------------------------------------------------------------------------------------
// CLI.

const USAGE =
  "usage: node scripts/mutation-enumerate.mjs (--package <tsir|front|translate> [--mutate <spec>] | --plan <file>) [--json] [--timing] [--overlap <file>:<l1>-<l2>[,…]] [--outside <file>:<l1>-<l2>[,…]]"

/** The CLI's options; throws on an unknown or incomplete flag. */
export function parseArgs(argv) {
  const args = { json: false, timing: false }
  const valued = { "--package": "package", "--mutate": "mutate", "--overlap": "overlap", "--outside": "outside", "--plan": "plan" }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if (flag === "--json") args.json = true
    else if (flag === "--timing") args.timing = true
    else if (flag in valued) {
      if (i + 1 >= argv.length) throw new Error(`${flag} needs a value`)
      args[valued[flag]] = argv[++i]
    } else throw new Error(`unknown argument "${flag}"`)
  }
  if ((args.package === undefined) === (args.plan === undefined)) throw new Error("give exactly one of --package and --plan")
  if (args.plan !== undefined && (args.mutate !== undefined || args.timing)) throw new Error("--mutate and --timing need a Stryker run (--package), not --plan")
  if (args.overlap !== undefined && args.outside !== undefined) throw new Error("give at most one of --overlap and --outside")
  return args
}

/** The CLI's output for an enumeration: the plan, or the answer to one query. */
export function render(plan, args) {
  if (args.overlap !== undefined || args.outside !== undefined) {
    const query = args.overlap !== undefined ? "overlap" : "outside"
    const spec = args[query]
    const ranges = parseHunks(spec)
    const keys = query === "overlap" ? overlapping(plan, ranges) : outside(plan, ranges)
    return args.json ? canonicalJson({ format: FORMAT, package: plan.package, query, ranges, mutants: keys }) : keys.map((key) => `${key}\n`).join("")
  }
  if (args.json) return canonicalJson(plan)
  const rows = Object.entries(plan.files)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([file, { counts }]) => `${file}: ${counts.total} mutants (${counts.static} static: ${counts.hybrid} hybrid, ${counts.onlyStatic} only-static)`)
  const { counts } = plan
  return `${[...rows, `${plan.package}: ${counts.total} mutants (${counts.static} static: ${counts.hybrid} hybrid, ${counts.onlyStatic} only-static)`].join("\n")}\n`
}

/** The command: resolves to its exit code.
 * @param {readonly string[]} argv @param {Io} [io] */
export async function main(argv, io = { stdout: process.stdout, stderr: process.stderr }) {
  let args
  try {
    args = parseArgs(argv)
    if (args.overlap !== undefined) parseHunks(args.overlap)
    if (args.outside !== undefined) parseHunks(args.outside)
  } catch (error) {
    io.stderr.write(`mutation-enumerate: ${error.message}\n${USAGE}\n`)
    return 2
  }
  try {
    const plan = args.plan !== undefined ? JSON.parse(readFileSync(args.plan, "utf8")) : await enumerate(args.package, args)
    if (plan.format !== FORMAT) throw new Error(`${args.plan} is not a ${FORMAT} enumeration`)
    io.stdout.write(render(plan, args))
    return 0
  } catch (error) {
    io.stderr.write(`mutation-enumerate: ${error.message}\n`)
    return 1
  }
}

const invoked = process.argv[1] !== undefined && path.resolve(process.argv[1]) === SELF
if (invoked && process.argv[2] === "--worker") {
  worker(process.argv[3]).then(
    () => process.exit(0),
    (error) => {
      console.error(`mutation-enumerate worker: ${error.stack ?? error}`)
      process.exit(1)
    },
  )
} else if (invoked) {
  main(process.argv.slice(2)).then((status) => process.exit(status))
}
