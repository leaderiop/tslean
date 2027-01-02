/**
 * `pnpm check`'s own orchestrator — replaces a single giant `&&`-chained
 * package.json string with a real script, so adding a CCR round's fixture
 * no longer means hand-splicing a shell one-liner.
 *
 * Two zones:
 *
 * - EARLY_STEPS: the fixed early sequence (svc-0 goldens, the
 *   payment/ledger/authorization batch, `lake build`, the `--prelude`
 *   checks, and the static/report gates interleaved among them). It is an
 *   explicit, hand-maintained list. The `check(...)` entries are independent
 *   of each other and of `lake build EffectLean` (a `--prelude` check
 *   concatenates the prelude text and runs plain `lean`; verified in T-TRK-02
 *   with `.lake` moved away), so they run through a bounded pool
 *   (`TSL_CHECK_JOBS`). `contract` steps run first, in order.
 * - TAIL: every OTHER `fixtures/apps/*.ts` file, auto-discovered by
 *   globbing and paired with `proof/Proof/<PascalCase>.lean` by naming
 *   convention — the actual growth path every CCR round in this project's
 *   history has followed. A fixture that already fits the convention
 *   needs ZERO changes here: drop the two files in and `pnpm check` picks
 *   them up. TAIL_EXCEPTIONS/SKIP exist only for the handful that don't.
 *
 * A fixture found in TAIL with no matching proof and no exceptions-table
 * entry is a HARD failure (never silently skipped) — "refuse, never
 * guess," the same posture the extractor itself takes on ambiguous input.
 *
 * Order (cheap gates first; every step prints `STEP <name> <ms>` as it ends and a sorted table is printed at the end,
 * also on failure):
 *   1. check-steps 10-19 and STATIC_PRE
 *   2. under one machine-wide slot (scripts/lib/check-slots.mjs) and the free-disk guard, side by side: `lake build
 *      EffectLean` and the check-steps that build, in numeric order; the legacy chain (contracts, pooled `check(...)`
 *      steps, scripts); the check-steps of the lane "beside-builds" (scripts/lib/step-lanes.mjs)
 *   3. vitest, and beside it the check-steps of the lane "beside-tests". Vitest stays AFTER the Lake builds:
 *      packages/translate/test/oracle.test.ts and packages/cli/test/drt-gate.test.ts run `lake build tsl-oracle` themselves.
 *   4. the check-steps that only name a test file: vitest has judged it
 * TSL_CHECK_JOBS=1 runs everything one after the other. A red step ends the check, and with it what runs beside it.
 *
 * Vitest runs with the JSON reporter and is judged by the strict known-failures
 * ratchet (tests/known-failures.json, scripts/lib/known-failures.mjs): an
 * unexpected failure fails, and so does a listed test that now passes or did
 * not run. Still-failing listed tests print `KNOWN-FAILURE <id>` on every run.
 *
 * A failing test file is then re-run alone, once: when it failed at a 1-minute load above the start guard and passes
 * alone it is a load flake (scripts/lib/load-flakes.mjs, T-P6-124). A run whose only failures are load flakes exits 0,
 * prints a LOAD-FLAKES block for the handoff and ends with "passed with load flakes". Never on GitHub CI.
 *
 * A test file that was green with exactly the inputs it has now does not run again (scripts/lib/test-reuse.mjs, T-P6-375);
 * the output says for each file whether it ran, or from which commit its result is. The first check of a commit of main in
 * a day reuses nothing, no check-step either, and compares; GitHub CI, TSL_CHECK_PROFILE=local and TSL_CHECK_FRESH=1 never reuse, nor does --vitest-only.
 *
 * TMPDIR of every child is `<worktree>/.reports/tmp/check-<pid>`, removed at
 * the end of the run, green or red. Knobs: scripts/check-steps/README.md.
 *
 * The check profile (scripts/lib/check-profile.mjs, T-P4-22, owner decision 2026-12-13 "do not run mutation tests on
 * ci"): under the `ci` profile (TSL_CHECK_PROFILE=ci, or GITHUB_ACTIONS=true when it is unset) the check-steps in
 * CI_SKIPPED_STEPS are skipped, each with one line, in the full run and in `--step`; vitest.config.ts excludes the
 * Stryker-launching test files, which this script names before the vitest phase. The summary counts both apart from
 * the steps that ran. While mutation testing is deferred (MUTATION_DEFERRED, D-21 item 6, T-TRK-46) an unset
 * TSL_CHECK_PROFILE skips the same locally, naming D-21. Under TSL_CHECK_PROFILE=local nothing is skipped.
 *
 * A slow check-step that declares its inputs (`export const inputs`, scripts/lib/step-record.mjs, T-P6-118) is reused in
 * the full run when it was green on the same inputs: `REUSED <step> <hash> <recorded at>`, counted apart in the summary.
 * GitHub CI, TSL_CHECK_PROFILE=local and TSL_CHECK_FRESH=1 run every step, and `--step` always runs what it names,
 * but with `--kept`, which the gate gives for a step that makes committed files again: it takes a record, and when it is red it says how to take the new files (T-P6-684).
 *
 * Usage: node scripts/run-check.mjs
 *        node scripts/run-check.mjs --ratchet-report <vitest.json> [--errors <file>]   (PARTIAL: judge a saved report only)
 *        node scripts/run-check.mjs --vitest-only [file...]          (PARTIAL: the vitest phase under the ratchet only)
 *        node scripts/run-check.mjs --tests-only [file|folder/...]   (PARTIAL: the vitest phase of the full check, with its records,
 *                                                                      of these test files; the daily run is never one of them)
 *        node scripts/run-check.mjs --step <name>...  (PARTIAL: the named steps only: a module of check-steps/, or a name of --list
 *                                                      with a colon; `check:` alone is every step of that kind)
 *        node scripts/run-check.mjs --list           (the steps of the full check in their order; runs nothing)
 * Another argument ends it at once with exit 2: a mistyped option must not start the full check.
 *
 * A PARTIAL run that succeeds exits 3, not 0, and prints a PARTIAL RUN banner: a green partial
 * run must never be read as `pnpm check` passing. TSL_PARTIAL_OK=1 turns that exit into 0 (agents' acceptance
 * commands use it); a failing partial run still exits non-zero.
 */
import "./lib/handed-over.mjs"
import { spawn } from "node:child_process"
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statfsSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { checkJobs, runPool } from "./lib/check-pool.mjs"
import { acquireSlot, capTestWorkers, defaultSlotDir, heldAdmission, slotCapacity, SlotTimeoutError, testFilesAtATime } from "./lib/check-slots.mjs"
import { belowGate, belowLanding, describeDeath, describeUse, enterScope, harmSince, LIVE_DIR, liveFiles, MEMORY_LIMITS } from "./lib/memory-scope.mjs"
import { CI_SKIPPED_STEPS, checkProfile, excludedTests, skipLine, skipsMutation, skipsStep } from "./lib/check-profile.mjs"
import { reportLeanRun } from "./lib/lean-run.mjs"
import { lineCapper } from "./lib/line-cap.mjs"
import { endRunning, greenFiles, judgeByTests, runApart, STEP_LANES, tracked } from "./lib/step-lanes.mjs"
import { takenResults } from "./lib/marks.mjs"
import { begunOf, doneOf, STOP } from "./lib/run-marks.mjs"
import { freshReason, openRecord } from "./lib/step-record.mjs"
import { clearLeft } from "./lib/left-files.mjs"
import { offer } from "./take-made.mjs"
import { evaluateRatchet, formatRatchet, loadKnownFailures, ratchetVitestArgs, readHookErrors } from "./lib/known-failures.mjs"
import { recordDirectory, testFiles } from "./lib/test-record.mjs"
import { withoutTools } from "./lib/required-tools.mjs"
import { redBefore } from "./lib/red-before.mjs"
import { dailyReason, isOfMain, listedFiles, resultsOf, startReuse } from "./lib/test-reuse.mjs"
import { editedSince, readTimes, recordLoadFlakes, rerunLoadFlakes, sampleLoad } from "./lib/load-flakes.mjs"


// ---------------------------------------------------------------------------
// STATIC_PRE — the fast, fail-fast doc/spec-consistency gates (DoD 1-4, 10)
// ---------------------------------------------------------------------------

const STATIC_PRE = [
  "spec/scripts/check-subset-rules.mjs",
  "spec/scripts/check-registries.mjs",
  "spec/scripts/check-links.mjs",
  "spec/scripts/check-doc-examples.mjs",
  "spec/scripts/check-ccr.mjs",
]

// ---------------------------------------------------------------------------
// EARLY_STEPS — fixed, ordered, hand-maintained (see doc comment above)
// ---------------------------------------------------------------------------

const check = (fixture, proof, prelude) => ({ kind: "check", fixture, proof, prelude })
const contract = (fixture) => ({ kind: "contract", fixture })
const script = (file, strip = false, extraArgs = []) => ({ kind: "script", file, strip, extraArgs })

const EARLY_STEPS = [
  check("permission-key.ts", "PermissionKey.lean"),
  check("policy-field-options.ts", "PolicyFieldOptions.lean"),
  check("policy-history-options.ts", "PolicyHistoryOptions.lean"),
  check("security-label.ts", "SecurityLabel.lean"),
  check("field-path-shape.ts", "FieldPathShape.lean"),
  contract("payment-port.ts"),
  contract("service-port.ts"),
  check("payment-port.ts", "PaymentPort.lean"),
  check("service-port.ts", "ServicePort.lean"),
  check("class-service-port.ts", "ClassServicePort.lean"),
  check("payment-service.ts", "PaymentIdempotency.lean"),
  check("ledger-service.ts", "TransferSafety.lean"),
  check("authorization-service.ts", "AuthorizationSafety.lean"),
  check("ledger-service.ts", "LedgerAccounting.lean", "lean/EffectLean/Core.lean"),
  script("spec/scripts/check-source-maps.mjs"),
  script("spec/scripts/check-ir-doc.mjs"),
  script("spec/scripts/extraction-dashboard.ts", true),
  check("label-lattice.ts", "LabelLattice.lean", "lean/EffectLean/Core.lean"),
  check("decisions-fail-closed.ts", "DecisionsFailClosed.lean", "lean/EffectLean/Core.lean"),
  check("combining-algorithms.ts", "CombiningAlgorithms.lean", "lean/EffectLean/Core.lean"),
  check("evaluator-kernels.ts", "EvaluatorKernels.lean", "lean/EffectLean/Core.lean"),
  check("predicate-agreement.ts", "PredicateAgreement.lean", "lean/EffectLean/Core.lean"),
  script("spec/scripts/check-contracts.mjs"),
  script("spec/scripts/verification-report.ts", true, ["--validate"]),
]

// Fixtures EARLY_STEPS already covers — excluded from TAIL auto-discovery.
const EARLY_FIXTURES = new Set(
  EARLY_STEPS.filter((s) => s.kind === "check" || s.kind === "contract").map((s) => s.fixture),
)

// fixtures/apps/*.ts with no proof pairing at all yet — a pre-existing gap,
// not something this refactor is scoped to close. Flagged explicitly
// (never silently invisible) so it stays a visible, intentional decision.
const SKIP = new Map([
  ["identity-schema.ts", "no proof/Proof pairing wired yet (pre-existing gap, not in the prior check script either)"],
  ["permission-support.ts", "no proof/Proof pairing wired yet (pre-existing gap, not in the prior check script either)"],
  ["spec-claims.ts", "T-CLAIM-10: a claim-level exhibit whose levels are its //@ specs (BOUNDED(N), and a REFUTED on purpose), judged by analyze and check step 90; a legacy proof pairing would prove a false ensures"],
  ["json-keys.ts", "T-P5-06: the JSON adapter's corpus example (TsLean.Json, `JSON.stringify` of numbers, strings, booleans, null, arrays and tuples); no legacy proof pairing: the TSIR pipeline verifies it (TSIR goldens, Lean corpus, the corpus report, the DRT gate)"],
  ["json-parse.ts", "T-P5-09: the JSON adapter's `JSON.parse` corpus example (TsLean.Json.parse, a guarded `unknown` result and the ASSUMED cast `JSON.parse(s) as T`); no legacy proof pairing: the legacy pipeline refuses `any` and `unknown`, and the TSIR pipeline verifies it (TSIR goldens, Lean corpus, the corpus report, the DRT gate)"],
  ["unknown-questions.ts", "T-P6-434: each question the subset admits of an `unknown` value, one function for each (`TsLean.Unknown`); no legacy proof pairing: the legacy pipeline refuses `unknown`, and the TSIR pipeline verifies it (TSIR goldens, Lean corpus, the corpus report, the DRT gate)"],
  ["workflow-effect-rows.ts", "T-BLT-22: the Effect adapter's rows as a corpus module (every `pkg:effect/Effect` libCall row, the `form: null` evidence the test-only adapter goldens held before T-P5-03b lifted TSL-E400); no legacy proof pairing: the TSIR pipeline verifies it (TSIR goldens, Lean corpus, the corpus report; the DRT gate lists its Effect-valued functions as not run, EL-COMP-011 §2)"],
  ["volume-quote.ts", "T-P5-05: the async adapter's corpus example (EL-COMP-011 §11); the legacy pipeline refuses async functions (a deterministic refusal in check-step 14), so no legacy proof pairing can exist: the TSIR pipeline verifies it (TSIR goldens, Lean corpus, the corpus report, the DRT gate)"],
])

// The one TAIL fixture whose proof basename doesn't match its own PascalCase.
const TAIL_EXCEPTIONS = new Map([["policy-trees.ts", "ChainSafety.lean"]])

// ---------------------------------------------------------------------------
// TAIL — auto-discovered
// ---------------------------------------------------------------------------

const pascalCase = (kebab) =>
  kebab
    .split("-")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join("")

function discoverTail() {
  const files = readdirSync("fixtures/apps")
    .filter((f) => f.endsWith(".ts"))
    .sort()
  const steps = []
  for (const file of files) {
    if (EARLY_FIXTURES.has(file) || SKIP.has(file)) continue
    const base = file.replace(/\.ts$/, "")
    const proofName = TAIL_EXCEPTIONS.get(file) ?? `${pascalCase(base)}.lean`
    const proofPath = path.join("proof/Proof", proofName)
    if (!existsSync(proofPath)) {
      console.error(
        `run-check: fixtures/apps/${file} has no ${proofPath} and no TAIL_EXCEPTIONS/SKIP entry in scripts/run-check.mjs.\n` +
          `  Either add proof/Proof/${pascalCase(base)}.lean, or add an explicit entry (TAIL_EXCEPTIONS for a different proof name/prelude, SKIP with a reason if this fixture intentionally has none yet).`,
      )
      finish(4)
    }
    steps.push(check(file, proofName))
  }
  return steps
}

// ---------------------------------------------------------------------------
// CHECK_STEPS — append-only extension modules
// ---------------------------------------------------------------------------

const CHECK_STEPS_DIR = path.join("scripts", "check-steps")
const CHECK_STEP_NAME = /^(\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*\.mjs$/
const CHECK_STEP_BANDS = [
  [10, 19],
  [40, 49],
  [50, 59],
  [60, 69],
  [70, 79],
  [80, 89],
  [90, 99],
]

async function discoverCheckSteps(dir = CHECK_STEPS_DIR) {
  const moduleNames = readdirSync(dir)
    .filter((name) => name.endsWith(".mjs"))
    .sort()

  const steps = []
  for (const file of moduleNames) {
    const match = CHECK_STEP_NAME.exec(file)
    if (match === null) {
      throw new Error(`check-steps: invalid module name ${file}; expected NN-<slug>.mjs`)
    }
    const number = Number(match[1])
    if (!CHECK_STEP_BANDS.some(([first, last]) => number >= first && number <= last)) {
      throw new Error(`check-steps: ${file} is outside the documented numeric bands`)
    }

    const modulePath = path.resolve(dir, file)
    const step = await import(pathToFileURL(modulePath).href)
    if (typeof step.title !== "string" || step.title.length === 0 || typeof step.run !== "function") {
      throw new Error(`check-steps: ${file} must export a non-empty title and a run() function`)
    }

    if (step.lane !== undefined && !STEP_LANES.includes(step.lane)) throw new Error(`check-steps: ${file}: no lane is called ${step.lane}, only ${STEP_LANES.join(" and ")}`)
    if (step.judgedBy !== undefined && !existsSync(step.judgedBy)) throw new Error(`check-steps: ${file}: there is no test file ${step.judgedBy}`)

    steps.push({ file, number, title: step.title, run: step.run, inputs: step.inputs, lane: step.lane, judgedBy: step.judgedBy, path: modulePath })
  }
  return steps
}

/**
 * Resolve `--step` names to discovered modules. A name matches a module by its file name with or without
 * `.mjs` (`72-tsir-goldens`), or by its slug without the number (`tsir-goldens`) when exactly one module
 * has that slug. A bare number is refused: 71 and 80 are each shared by two modules.
 * Returns `{ steps }` or `{ problems }` (nothing may run when there is a problem).
 */
function resolveNamedSteps(names, steps) {
  const problems = []
  if (names.length === 0) problems.push("--step needs at least one module name")
  const resolved = []
  for (const name of names) {
    const base = name.replace(/\.mjs$/, "")
    const exact = steps.find((step) => step.file === `${base}.mjs`)
    if (exact !== undefined) {
      resolved.push(exact)
      continue
    }
    if (/^\d+$/.test(base)) {
      problems.push(`"${name}": a bare number is ambiguous (two modules share 71, two share 80); name the module`)
      continue
    }
    const bySlug = steps.filter((step) => step.file.replace(/^\d{2}-/, "").replace(/\.mjs$/, "") === base)
    if (bySlug.length === 1) resolved.push(bySlug[0])
    else if (bySlug.length === 0) problems.push(`"${name}": no such check-step module`)
    else problems.push(`"${name}" matches ${bySlug.length} modules (${bySlug.map((step) => step.file).join(", ")}); name one with its number`)
  }
  return problems.length > 0 ? { problems } : { steps: resolved }
}

// ---------------------------------------------------------------------------
// Runner: timings, exit paths, per-worktree TMPDIR
// ---------------------------------------------------------------------------

const KNOWN_FAILURES_FILE = process.env.TSL_KNOWN_FAILURES_FILE ?? "tests/known-failures.json" // the override is for the ratchet tests
/** Exit code of a PARTIAL run that succeeded: green output must not be mistaken for `pnpm check` passing. */
const PARTIAL_EXIT = 3
const partialOk = process.env.TSL_PARTIAL_OK === "1"
const ROOT = process.cwd()
const timings = []
/** Check-steps the profile skipped, and test files it excluded: counted apart from the steps that ran. */
const skippedSteps = []
const excludedFiles = []
/** Check-steps whose green result on the same inputs was reused: they did not run either. */
const reusedSteps = []
/** What the tests get another way than the rest of the check. */
let testVariables = {}
/** Why this check reuses nothing, or null. Decided once, before the first step; the environment is another one later. */
let fresh = null
const cleanups = []
/** Test files whose failure was a load flake. A green run that has any never prints "all steps passed". */
let loadFlakes = 0
/** What the reuse notes when the whole check has ended with 0: a complete one fills the net of the day (T-P6-817). A part of a check has no such end. */
let checkEndsGreen = () => {}
let isWholeCheck = false
let finished = false
/** The scope of this check with its limit on memory (T-P6-444), or null: heavy.mjs has made one around it, or the user has no systemd. */
let memoryScope = null
let liveDir = null
/** Another limit is read only with a private slot directory, as the knobs of heavy.mjs are. */
const memoryLimit = (process.env.TSL_SLOT_DIR && Number(process.env.TSL_HEAVY_MEMORY_LIMIT)) || MEMORY_LIMITS.full
/** Exit code of a check a process of which the kernel ended for its memory, as after a SIGKILL. */
const OUT_OF_MEMORY = 137

function printSummary() {
  const taken = takenResults()
  if (fresh !== null) {
    const none = Object.values(taken).every((count) => count === 0)
    console.log(`\nrun-check: this check reuses nothing: it took ${Object.entries(taken).map(([kind, count]) => `${count} ${kind}`).join(", ")} from records${none ? "" : ": THAT IS NOT NOTHING, so it is red"}`)
  }
  if (timings.length === 0 && skippedSteps.length === 0 && reusedSteps.length === 0) return
  const sorted = [...timings].sort((a, b) => b.ms - a.ms)
  const width = Math.max(0, ...sorted.map((t) => t.name.length))
  const total = timings.reduce((sum, t) => sum + t.ms, 0)
  const skipped = skippedSteps.length > 0 || excludedFiles.length > 0 ? `; ${skippedSteps.length} step(s) skipped and ${excludedFiles.length} test file(s) excluded ${profile === "deferred" ? "while mutation testing is deferred (D-21)" : "on CI"}` : ""
  console.log(`\nSTEP-SUMMARY (${timings.length} steps, ${(total / 1000).toFixed(1)} s of step time, slowest first${skipped}${reusedSteps.length > 0 ? `; ${reusedSteps.length} step(s) reused, not run` : ""})`)
  for (const t of sorted) console.log(`  ${t.name.padEnd(width)}  ${String(t.ms).padStart(8)} ms  ${t.status === 0 ? "ok" : `FAILED (${t.status})`}`)
  for (const line of reusedSteps) console.log(`  ${line}`)
  for (const name of skippedSteps) console.log(`  ${skipLine(name, profile)}`)
  for (const file of excludedFiles) console.log(`  ${skipLine(file, profile)}`)
}

/** The only exit path: summary, then cleanup (slot, TMPDIR), then exit. Idempotent. */
function finish(code) {
  if (finished) return
  finished = true
  const kills = memoryScope?.kills() ?? 0
  const use = memoryScope?.stop() ?? null
  if (use !== null) console.error(`run-check: ${describeUse(use, memoryLimit)}`)
  if (kills > 0) {
    console.error(`run-check: ${describeDeath({ limit: memoryLimit, peak: null, live: liveFiles(liveDir) })} The kernel ended ${kills} of its processes.`)
    code = OUT_OF_MEMORY
  }
  // Counted where they are taken: that a forced check reuses nothing is no promise only. It is the count of this process. What a program that it starts takes from
  // a record (a step that opens one of its own, `heavy.mjs`, an answer of Lean in a test) is not in it; these say so themselves.
  if ((code === 0 || code === PARTIAL_EXIT) && fresh !== null && Object.values(takenResults()).some((count) => count > 0)) code = 1
  try {
    if (isWholeCheck && code === 0) checkEndsGreen()
  } catch (error) {
    console.error(`run-check: the net could not be noted as full, so the next check of main may reuse nothing: ${error instanceof Error ? error.message : String(error)}`)
  }
  printSummary()
  endRunning() // before the cleanups, which remove its folder and give the slot back
  for (const cleanup of cleanups.splice(0).reverse()) {
    try {
      cleanup()
    } catch (error) {
      console.error(`run-check: cleanup failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  const withFlakes = `passed with load flakes: ${loadFlakes} test file(s) failed under load and passed alone (quote the LOAD-FLAKES block in the handoff)`
  if (code === 0) console.log(`\nrun-check: ${loadFlakes > 0 ? withFlakes : "all steps passed"}`)
  else console.log(code === PARTIAL_EXIT ? partialBanner(loadFlakes > 0 ? withFlakes : "the partial run passed") : `\nrun-check: FAILED (exit ${code})`)
  process.exit(code)
}

function partialBanner(what) {
  return `\nrun-check: PARTIAL RUN: ${what}; this is NOT \`pnpm check\` passing. Exit ${PARTIAL_EXIT} (set TSL_PARTIAL_OK=1 to exit 0).`
}

/** Exit code of a partial run: its own verdict if it failed, else PARTIAL_EXIT unless TSL_PARTIAL_OK=1. */
const partialCode = (code) => (code !== 0 || partialOk ? code : PARTIAL_EXIT)

async function timed(name, work) {
  const started = Date.now()
  let status
  try {
    status = await work()
  } catch (error) {
    console.error(`run-check: ${name} threw: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`)
    status = 1
  }
  if (typeof status !== "number") status = 0
  const ms = Date.now() - started
  timings.push({ name, ms, status })
  console.log(`STEP ${name} ${ms}`)
  return status
}

async function mustPass(name, work) {
  const status = await timed(name, work)
  if (status !== 0) finish(status)
}

/** Spawn one child. `capture` buffers stdout+stderr (arrival order) instead of inheriting them. */
function spawnChild(cmd, args, { capture = false } = {}) {
  return new Promise((resolve) => {
    const chunks = []
    const child = tracked(spawn(cmd, args, { stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit", env: process.env }))
    if (capture) {
      child.stdout.on("data", (chunk) => chunks.push(chunk))
      child.stderr.on("data", (chunk) => chunks.push(chunk))
    }
    child.on("error", (error) => {
      console.error(`run-check: failed to spawn "${cmd}": ${error.message}`)
      finish(4)
    })
    child.on("close", (status, signal) => resolve({ status: status ?? (signal === null ? 1 : 128), output: Buffer.concat(chunks) }))
  })
}

const run = async (cmd, args) => {
  // Printed whole at its end: other work may write beside it.
  const { status, output } = await spawnChild(cmd, args, { capture: true })
  process.stdout.write(`> ${cmd} ${args.join(" ")}\n`)
  await new Promise((resolve) => process.stdout.write(output, resolve))
  return status
}

/** `lake build <targets>` in the worktree through the LeanToolchain port (D-12 L1): lake's own exit code, its output
 * printed when it fails. The port runs lake in its own process group, so an interrupted run has to kill it: `finish`
 * aborts the call. A lake that cannot run throws, which `timed` reports as a failed step. */
async function lakeBuild(targets) {
  console.log(`> lake build ${targets.join(" ")}`)
  const interrupt = new AbortController()
  cleanups.push(() => interrupt.abort())
  return reportLeanRun(await processToolchain(resolveLake()).buildAsync(ROOT, targets, { signal: interrupt.signal }), `lake build ${targets.join(" ")} failed`)
}

const stepName = (step) => step.file.replace(/\.mjs$/, "")

/** `reuse: false` (`--step` without `--kept`) runs the step whatever is recorded; its result is recorded like any other. `apart`: other work goes on beside it.
 * `offers`: a red step says how the files that it made can be taken (scripts/take-made.mjs). */
async function runCheckStep(step, { reuse = true, apart = false, offers = false } = {}) {
  const name = stepName(step)
  if (!apart) console.log(`> check-step ${step.file}: ${step.title}`)
  if (skipsStep(profile, name)) {
    console.log(skipLine(name, profile))
    skippedSteps.push(name)
    return
  }
  const record = openRecord(step, { root: ROOT, read: reuse && fresh === null })
  if (record.reused !== null) {
    const line = `REUSED ${name} ${record.reused.hash} ${record.reused.recordedAt}`
    console.log(line)
    reusedSteps.push(line)
    return
  }
  if (record.note !== null) console.log(`run-check: ${name} is not recorded: ${record.note}`)
  if (offers) clearLeft(ROOT, name)
  let returned
  const harm = harmSince()
  const status = await timed(name, async () => {
    if (!apart) return (returned = await step.run())
    const ended = await runApart(step.path)
    console.log(`> check-step ${step.file}: ${step.title}`)
    // Waited for: a red step ends the check at once.
    await new Promise((resolve) => process.stdout.write(ended.output, resolve))
    returned = ended.returned
    return ended.status
  })
  // Only an explicit 0 is recorded: a step that threw, returned nothing or set an exit code is not known to be green.
  const green = returned === 0 && !process.exitCode
  const harmed = harm()
  record.settle(green && harmed === null)
  if (green && harmed !== null) console.log(`run-check: ${name}: no record: ${harmed}`)
  if (offers && status !== 0) offer(name, ROOT)
  if (status !== 0) finish(status)
}

const scriptArgs = (step) => [...(step.strip ? ["--experimental-strip-types"] : []), step.file, ...(step.extraArgs ?? [])]
const checkArgs = (step) => {
  const args = ["--experimental-strip-types", "src/cli.ts", "check", `fixtures/apps/${step.fixture}`, "--proof", `proof/Proof/${step.proof}`]
  if (step.prelude !== undefined) args.push("--prelude", step.prelude)
  return args
}
const checkName = (step) => `check:${step.fixture.replace(/\.ts$/, "")}+${step.proof.replace(/\.lean$/, "")}`

/** The steps that are no module of scripts/check-steps/, by the name the full check prints. Those of `check:` are `legacyChecks`: they run side by side. */
const legacySteps = () => {
  const early = (kind) => EARLY_STEPS.filter((step) => step.kind === kind)
  const base = (file) => path.basename(file).replace(/\.(mjs|ts)$/, "")
  return [
    ...STATIC_PRE.map((file) => ({ name: `static:${base(file)}`, work: () => run("node", [file]) })),
    { name: "static:spec-changes", work: () => run("node", ["scripts/spec-changes.mjs", "--check"]) },
    ...early("contract").map(({ fixture }) => ({ name: `contract:${base(fixture)}`, work: () => run("node", ["--experimental-strip-types", "src/cli.ts", "contract", `fixtures/apps/${fixture}`]) })),
    ...early("script").map((step) => ({ name: `script:${base(step.file)}`, work: () => run("node", scriptArgs(step)) })),
    { name: "lake-build:EffectLean", work: () => lakeBuild(["EffectLean"]) },
  ]
}
const legacyChecks = () => [...EARLY_STEPS, ...discoverTail()].filter((step) => step.kind === "check")
const runLegacy = async (group) => {
  for (const { name, work } of legacySteps()) if (name.startsWith(group)) await mustPass(name, work)
}

/** The `check(...)` steps are independent: run them through the bounded pool, output kept per step. */
async function runChecksPooled(steps) {
  const { failed, statuses } = await runPool(steps, checkJobs(), async (step) => {
    const started = Date.now()
    const { status, output } = await spawnChild("node", checkArgs(step), { capture: true })
    const ms = Date.now() - started
    timings.push({ name: checkName(step), ms, status })
    process.stdout.write(`> node ${checkArgs(step).join(" ")}\n`)
    process.stdout.write(output)
    console.log(`STEP ${checkName(step)} ${ms}`)
    return status
  })
  if (failed.length > 0) {
    console.error(`run-check: ${failed.length} check step(s) failed: ${failed.map(checkName).join(", ")}`)
    finish(statuses[0] || 1)
  }
}

// --- per-worktree TMPDIR ----------------------------------------------------

function pidAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}

/** Point every child (and the in-process steps) at `<worktree>/.reports/tmp/check-<pid>`; remove it at the end. */
function setUpRunTmp() {
  const base = path.join(ROOT, ".reports", "tmp")
  mkdirSync(base, { recursive: true })
  for (const name of readdirSync(base)) {
    const pid = /^check-(\d+)$/.exec(name)?.[1]
    if (pid !== undefined && Number(pid) !== process.pid && !pidAlive(Number(pid))) rmSync(path.join(base, name), { recursive: true, force: true })
  }
  const dir = path.join(base, `check-${process.pid}`)
  mkdirSync(dir, { recursive: true })
  process.env.TMPDIR = dir
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

// --- heavy phase: free-disk guard + machine-wide slot ------------------------

function freeGiB(dir) {
  const stats = statfsSync(dir)
  return (stats.bavail * stats.bsize) / 2 ** 30
}

/**
 * `kind: "full"` (the whole `pnpm check`) takes the full-check slot of the heavy-run queue; the partial runs take a plain
 * slot. Under `scripts/heavy.mjs` the slot is already held: it is used, never taken twice.
 */
async function enterHeavyPhase(runTmp, originalTmp, slotDir, kind = null) {
  const minFree = Number(process.env.TSL_MIN_FREE_GB ?? 5)
  if (!Number.isFinite(minFree) || minFree < 0) {
    console.error(`run-check: TSL_MIN_FREE_GB must be a number >= 0, got "${process.env.TSL_MIN_FREE_GB}"`)
    finish(4)
  }
  for (const dir of new Set([runTmp, originalTmp])) {
    const free = freeGiB(dir)
    if (free < minFree) {
      console.error(
        `run-check: refusing to start the heavy phase: ${free.toFixed(1)} GiB free on the volume of ${dir}, need TSL_MIN_FREE_GB=${minFree}.\n` +
          `  Stale vitest/lake temp directories are the usual cause (an earlier run left ~31 GB in the user temp dir).\n` +
          `  Sweep them yourself (this script never deletes outside the worktree): find "${originalTmp}" -maxdepth 1 -name 'tsl-*' -mtime +1 -print`,
      )
      finish(5)
    }
  }
  const held = Number(process.env.TSL_CHECK_SLOT_HELD)
  if (Number.isInteger(held) && held >= 1 && held !== process.pid && pidAlive(held)) {
    console.error(
      `run-check: refusing to start a nested heavy phase: this process runs inside pid ${held}, which already holds a check slot.\n` +
        `  Waiting for a second slot could deadlock (with TSL_SLOTS=1 it always would). Run the nested command without \`pnpm check\`, or after the outer one.`,
    )
    finish(6)
  }
  if (admission !== null) {
    process.env.TSL_CHECK_SLOT_HELD = String(process.pid)
    await mustPass("slot-wait", async () => 0) // no wait: heavy.mjs waited
    console.log(`run-check: heavy phase runs in ${admission.name} of ${slotDir}, held by heavy.mjs (pid ${admission.pid})`)
    return
  }
  const slots = slotCapacity()
  const waitMin = Number(process.env.TSL_SLOT_WAIT_MIN ?? 120)
  if (!Number.isFinite(waitMin) || waitMin < 0) {
    console.error(`run-check: TSL_SLOT_WAIT_MIN must be a number >= 0, got "${process.env.TSL_SLOT_WAIT_MIN}"`)
    finish(4)
  }
  let slot
  const standsBack = kind === null && !belowLanding() // a single step by hand: nobody waits for it
  await mustPass("slot-wait", async () => {
    try {
      slot = await acquireSlot({
        dir: slotDir,
        ...(kind === null ? { slots, low: standsBack } : { kind }),
        timeoutMs: waitMin * 60_000,
        owner: { label: `${kind === null ? `run-check.mjs ${process.argv.slice(2).join(" ").slice(0, 200)}${belowGate() ? ", of a gate," : ""}` : "pnpm check"} in ${ROOT}`, task: path.basename(ROOT) },
        log: (message) => console.error(`run-check: ${message}`),
      })
    } catch (error) {
      if (!(error instanceof SlotTimeoutError)) throw error
      console.error(`run-check: ${error.message}. Raise TSL_SLOT_WAIT_MIN (now ${waitMin}) or free a slot.`)
      return 6
    }
    return 0
  })
  process.env.TSL_CHECK_SLOT_HELD = String(process.pid) // children inherit it: a nested heavy run fails fast (above)
  cleanups.push(() => slot.release())
  if (kind !== null) capTestWorkers(process.env, kind)
  liveDir = path.join(runTmp, "live")
  process.env[LIVE_DIR] = liveDir
  memoryScope = enterScope(memoryLimit, { low: standsBack })
  if (memoryScope === null) console.error("run-check: no scope of systemd here: nothing limits the memory of this check")
  else if (!memoryScope.inside) console.error("run-check: systemd has not moved this check into its scope in 10 s: what starts before that has no limit on its memory")
  console.log(`run-check: heavy phase holds ${slot.name}${kind === null ? ` of ${slots}` : ""} in ${slotDir}`)
}

// --- vitest under the known-failures ratchet --------------------------------

function runVitestCaptured(args) {
  return new Promise((resolve) => {
    let text = ""
    // Not through pnpm: that asks its registry once a day whether there is a newer pnpm. What it puts before the PATH the tests may need.
    const env = { ...process.env, ...testVariables, PATH: `${path.join(ROOT, "node_modules/.bin")}:${process.env.PATH}` }
    const child = tracked(spawn(path.join(ROOT, "node_modules/.bin/vitest"), args.slice(1), { stdio: ["ignore", "pipe", "pipe"], env }))
    // The echo caps each line at ECHO_LINE_MAX characters (scripts/lib/line-cap.mjs: a 2 MB line stalled the GitHub
    // log pipeline for an hour, T-P4-22); `text` (the unhandled-error scan) and the JSON report stay whole.
    const echoes = [lineCapper((line) => process.stdout.write(line)), lineCapper((line) => process.stderr.write(line))]
    const keep = (echo) => (chunk) => {
      echo.write(chunk)
      if (text.length < 16 * 2 ** 20) text += chunk.toString("utf8")
    }
    child.stdout.on("data", keep(echoes[0]))
    child.stderr.on("data", keep(echoes[1]))
    child.on("error", (error) => {
      console.error(`run-check: failed to start vitest: ${error.message}`)
      finish(4)
    })
    child.on("close", (status) => {
      for (const echo of echoes) echo.end()
      resolve({ status: status ?? 1, text })
    })
  })
}

/**
 * Judge a parsed vitest report plus the vitest exit status, and print the verdict. `sound` is false when vitest itself
 * failed or left no usable record: then `ok` is false whatever the tests did.
 */
function judgeVitest(report, vitestStatus, text = "", errorsFile = null, list = loadKnownFailures(KNOWN_FAILURES_FILE), gaveWay = false) {
  let hookErrors = []
  let sound = true
  if (errorsFile === null) {
    console.log("ratchet: no error record given: suite/file-level hook errors are NOT checked in this mode")
  } else {
    const record = readHookErrors(errorsFile)
    if ("problem" in record) {
      console.error(`ratchet: ${record.problem}`)
      sound = false
    } else hookErrors = record.errors
  }
  const verdict = evaluateRatchet(report, list, ROOT, hookErrors)
  for (const line of formatRatchet(verdict, KNOWN_FAILURES_FILE)) console.log(line)
  const failedTests = verdict.known.length + verdict.unexpected.length
  if (/⎯ Unhandled (Errors?|Rejections?) ⎯/.test(text)) {
    console.error("ratchet: vitest reported unhandled errors: they fail the run even when every test passed")
    sound = false
  }
  if (vitestStatus === 0 && failedTests > 0) {
    console.error("ratchet: vitest exited 0 but the report contains failing tests; the report cannot be trusted")
    sound = false
  }
  // Each is named above with its test file (scripts/lib/leftovers-global.mjs).
  const left = /LEFT ALIVE \d+ process(?:es)?|NOT KNOWN whether something was left alive/.exec(text)?.[0]
  if (vitestStatus !== 0 && left !== undefined) {
    console.error(`ratchet: ${left} at the end of the vitest run: that fails the run even when every test passed`)
    sound = false
  } else if (vitestStatus !== 0 && failedTests === 0 && verdict.fileFailures.length === 0 && !gaveWay) {
    console.error(`ratchet: vitest exited ${vitestStatus} with no failing test in its report (crash, timeout or unhandled error)`)
    sound = false
  }
  const ok = sound && verdict.ok
  console.log(
    `ratchet: ${report.numTotalTests ?? "?"} tests, ${verdict.unexpected.length} unexpected failure(s), ${verdict.known.length} known failure(s) still failing, ` +
      `${verdict.passing.length} listed test(s) now passing, ${verdict.missing.length} listed test(s) missing: ${ok ? "OK" : "FAILED"}`,
  )
  return { ok, sound, verdict }
}

/**
 * A load to judge by instead of the real one, for tests/load-flakes.test.ts: read only in the partial `--vitest-only`
 * mode with a private TSL_SLOT_DIR, never in a full check.
 */
const LOAD_FOR_TESTS =
  process.argv.includes("--vitest-only") && process.env.TSL_SLOT_DIR && process.env.TSL_LOAD_FOR_TESTS ? () => Number(process.env.TSL_LOAD_FOR_TESTS) : undefined

/** What the tests of the full check found green, once they ran. */
let green = new Set()

/** A step that only names a test file: vitest has run it, so its result is the one of that file. */
async function judgeCheckStep(step) {
  await mustPass(stepName(step), async () => {
    const problem = judgeByTests(step.judgedBy, green, loadKnownFailures(KNOWN_FAILURES_FILE))
    console.log(`> check-step ${step.file}: ${problem ?? `${step.judgedBy} was green in the tests above`}`)
    return problem === null ? 0 : 1
  })
}

/** The vitest phase of a full check: the files that have no current record, then what the reuse has to say about it. Only `named` ones, if any. */
async function runTests(runTmp, named = []) {
  const isNamed = (file, name) => file === name || (name.endsWith("/") && file.startsWith(name))
  const files = named.length === 0 ? [] : [...(await testFiles(ROOT)).keys()]
  // Vitest would leave it out unsaid.
  const unknown = named.filter((name) => !files.some((file) => isNamed(file, name)))
  if (unknown.length > 0) {
    console.error(`run-check: --tests-only: no test file of this profile is ${unknown.join(", ")}`)
    finish(2)
  }
  const interrupt = new AbortController()
  cleanups.push(() => interrupt.abort())
  // How this script ends (`partialOk`) is no business of the tests, and would be in the key of every record.
  delete process.env.TSL_PARTIAL_OK
  // Said once at the start of the check, in `fresh`, and no business of the tests: some of them start this check, or the queue, to see what is
  // reused. The steps beside the tests still see the variable (T-P6-589: they took records in a check that said it reuses nothing).
  testVariables = { TSL_CHECK_FRESH: undefined }
  const jobs = testFilesAtATime(testsOnly !== -1 && belowLanding(), process.env.TSL_VITEST_WORKERS)
  console.log(`run-check: ${jobs} test files at a time`)
  const reuse = await startReuse({
    root: ROOT,
    env: Object.fromEntries(Object.entries(process.env).filter(([name]) => !Object.hasOwn(testVariables, name))),
    directory: recordDirectory(),
    jobs,
    fresh,
    ...(named.length === 0 ? { ofMain: isOfMain(ROOT) } : { select: (file) => named.some((name) => isNamed(file, name)) }),
    // The ratchet has to see that a listed test still fails.
    always: listedFiles(loadKnownFailures(KNOWN_FAILURES_FILE)),
    signal: interrupt.signal,
    stop: netStop,
    // The check of the scripts in a gate has no first stage: what was red in a long check before runs first in it (T-P6-885).
    ...(testsOnly === -1 ? {} : { likely: redBefore(ROOT).files }),
  })
  // Also for the second run of a load flake.
  Object.assign(testVariables, reuse.env)
  let last = null
  const status = reuse.vitest?.length === 0 ? 0 : await runVitest(runTmp, reuse.vitest ?? named, (run) => (last = run), reuse.gaveWay)
  const report = last?.report ?? null
  const results = report === null ? new Map() : resultsOf(report, ROOT)
  green = greenFiles({ reused: reuse.reused, alone: reuse.alone, results, flakes: loadFlakes > 0 })
  const problems = await reuse.settle(report === null ? null : resultsOf(report, ROOT), { excused: loadFlakes > 0, red: status !== 0 })
  checkEndsGreen = reuse.endsGreen ?? checkEndsGreen
  for (const problem of problems) console.error(`run-check: ${problem}`)
  return status !== 0 ? status : problems.length > 0 ? 1 : 0
}

async function runVitest(runTmp, extraArgs = [], onFirst = () => {}, gaveWay = () => false) {
  // vitest.config.ts applies the exclusion (same environment, same profile); this names each file once.
  for (const file of excludedTests(profile)) {
    console.log(skipLine(file, profile))
    excludedFiles.push(file)
  }
  const startedAt = Date.now()
  const load = sampleLoad(LOAD_FOR_TESTS)
  try {
    const first = await vitestRun(runTmp, extraArgs, loadKnownFailures(KNOWN_FAILURES_FILE), gaveWay)
    onFirst(first)
    if (first.ok) return 0
    loadFlakes = await rerunLoadFlakes({
      first,
      samples: load.samples,
      runAlone: (file) => vitestRun(runTmp, aloneArgs(file, extraArgs), loadKnownFailures(KNOWN_FAILURES_FILE).filter(({ id }) => id.startsWith(`${file} > `))),
      edited: () => editedSince(startedAt, ROOT),
      github: process.env.GITHUB_ACTIONS === "true",
      record: (flakes) => recordLoadFlakes(slotDir, flakes),
    })
    return loadFlakes > 0 ? 0 : first.report === null ? first.status || 1 : 1
  } finally {
    load.stop()
  }
}

/** The arguments that run `file` alone: the options of the first run (`--name=value`) without its file filters. */
const aloneArgs = (file, extraArgs) => [...extraArgs.filter((arg) => arg.startsWith("-")), path.resolve(ROOT, file)]

/** One vitest run under the ratchet, judged against `list`. `gaveWay`: did it end early because it was asked to? Its exit code is 1 then, and says nothing (T-P6-749). */
async function vitestRun(runTmp, extraArgs, list, gaveWay = () => false) {
  const reportPath = path.join(runTmp, "vitest-report.json")
  const errorsPath = path.join(runTmp, "vitest-errors.json")
  const timesPath = path.join(runTmp, "vitest-times.json")
  for (const file of [reportPath, errorsPath, timesPath]) rmSync(file, { force: true }) // what an earlier run left must not be judged
  process.env.TSL_VITEST_ERRORS_FILE = errorsPath // read by scripts/lib/vitest-error-reporter.mjs in the vitest process
  process.env.TSL_VITEST_TIMES_FILE = timesPath // read by the reporter of scripts/lib/load-flakes.mjs there
  const args = ratchetVitestArgs(reportPath, ["--reporter=./scripts/lib/load-flakes.mjs", ...extraArgs])
  console.log(`> ${args.join(" ")}`)
  const { status, text } = await runVitestCaptured(args)
  let report
  try {
    report = JSON.parse(readFileSync(reportPath, "utf8"))
  } catch (error) {
    console.error(`ratchet: no readable vitest JSON report at ${reportPath} (${error instanceof Error ? error.message : String(error)}); vitest exited ${status}`)
    return { root: ROOT, status, ok: false, sound: false, report: null, verdict: null, times: null }
  }
  return { root: ROOT, status, report, times: readTimes(timesPath), ...judgeVitest(report, status, text, errorsPath, list, gaveWay()) }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

/** What is wrong with the arguments, or null. `--vitest-only` hands all that follows it to vitest, which knows its own options. */
function argumentProblem([mode, ...rest]) {
  if (mode === undefined || mode === "--vitest-only") return null
  if (mode === "--list") return rest.length === 0 ? null : `--list takes no argument, got ${rest[0]}`
  if (mode === "--step" || mode === "--tests-only") {
    const option = rest.find((name, at) => name.startsWith("-") && !(mode === "--step" && at === 0 && name === "--kept"))
    return option === undefined ? null : `${mode} takes names, not the option ${option}`
  }
  if (mode === "--ratchet-report") return rest[0] !== undefined && (rest.length === 1 || (rest.length === 3 && rest[1] === "--errors")) ? null : "--ratchet-report takes <vitest.json> [--errors <file>]"
  return `unknown argument ${mode}`
}
const badArgument = argumentProblem(process.argv.slice(2))
if (badArgument !== null) {
  console.error(`run-check: ${badArgument}; nothing was run\nusage: node scripts/run-check.mjs [--list | --step [--kept] <name>... | --tests-only [file|folder/...] | --vitest-only [vitest argument...] | --ratchet-report <vitest.json> [--errors <file>]]`)
  process.exit(2)
}

if (process.argv[2] === "--list") {
  const modules = await discoverCheckSteps()
  const nameOf = (step) => step.file.replace(/\.mjs$/, "")
  const legacy = (group) => legacySteps().map(({ name }) => name).filter((name) => name.startsWith(group))
  const names = [
    ...modules.filter(({ number }) => number >= 10 && number <= 19).map(nameOf),
    ...legacy("static:"),
    ...legacy("contract:"),
    ...legacyChecks().map(checkName),
    ...legacy("script:"),
    ...legacy("lake-build:"),
    ...modules.filter(({ number }) => number < 10 || number > 19).map(nameOf),
    "vitest",
    "gate-readers",
  ]
  console.log(names.join("\n"))
  process.exit(0)
}

const ratchetOnly = process.argv.indexOf("--ratchet-report")
if (ratchetOnly !== -1) {
  // Judge a saved vitest JSON report against tests/known-failures.json and exit (used by the ratchet test).
  // `--errors <file>` adds the error reporter's record (scripts/lib/vitest-error-reporter.mjs).
  console.log("run-check: PARTIAL RUN (--ratchet-report): no gate runs; this judges one saved report")
  const reportFile = process.argv[ratchetOnly + 1]
  const errorsAt = process.argv.indexOf("--errors")
  const errorsFile = errorsAt === -1 ? null : (process.argv[errorsAt + 1] ?? null)
  const report = JSON.parse(readFileSync(reportFile, "utf8"))
  const vitestStatus = Number(process.env.TSL_RATCHET_VITEST_STATUS ?? (report.numFailedTests > 0 ? 1 : 0))
  const code = partialCode(judgeVitest(report, vitestStatus, process.env.TSL_RATCHET_VITEST_TEXT ?? "", errorsFile).ok ? 0 : 1)
  if (code === PARTIAL_EXIT) console.log(partialBanner("the saved report was judged OK"))
  process.exit(code)
}

process.on("SIGINT", () => finish(130))
process.on("SIGTERM", () => finish(143))

let profile
try {
  profile = checkProfile()
  fresh = freshReason()
  const noTools = withoutTools()
  if (noTools !== null) throw new Error(noTools)
} catch (error) {
  console.error(`run-check: ${error.message}`)
  finish(2)
}
const profileReason =
  profile === "deferred"
    ? "profile deferred (the default): mutation testing is deferred (D-21; TSL_CHECK_PROFILE=local runs everything)"
    : `profile ci (${process.env.TSL_CHECK_PROFILE ? "TSL_CHECK_PROFILE=ci" : "GITHUB_ACTIONS=true"}): no mutation testing on CI (owner decision 2026-12-13)`
console.log(
  skipsMutation(profile)
    ? `run-check: ${profileReason}: skips ${CI_SKIPPED_STEPS.join(", ")} and excludes ${excludedTests(profile).length} Stryker-launching test file(s)`
    : "run-check: profile local: nothing is skipped",
)

if (fresh !== null) console.log(`run-check: every check-step runs, none is reused (${fresh})`)

const originalTmp = os.tmpdir()
/** A part of the net gives way when this file is there: a new commit of main waits for its check (scripts/net.mjs, T-P6-749). No child sees the variable. */
const netStop = process.env[STOP] ?? null
delete process.env[STOP]
const slotDir = defaultSlotDir()
const admission = heldAdmission() // the slot heavy.mjs holds for this run, if it started it
const runTmp = setUpRunTmp()

const stepOnly = process.argv.indexOf("--step")
if (stepOnly !== -1) {
  // PARTIAL RUN: exactly the named check-step modules, in the order given, judged by mustPass as in `pnpm check`;
  // the heavy ones (number < 10 or > 19) after the heavy-phase slot and disk guard. No legacy chain, no vitest.
  // TSL_CHECK_STEPS_DIR (read by this mode only, never by the full run) points it at a scratch directory for the tests.
  const kept = process.argv[stepOnly + 1] === "--kept"
  const names = process.argv.slice(stepOnly + (kept ? 2 : 1))
  console.log(`run-check: PARTIAL RUN (--step ${names.join(" ")}): only the named check-step modules run; this is not \`pnpm check\``)
  // A name with a colon is a step of the older chain; one that ends with it is all of its kind (`check:`).
  const older = names.filter((name) => name.includes(":"))
  const meant = (given) => (name) => name === given || (given.endsWith(":") && name.startsWith(given))
  const steps = legacySteps()
  const checks = older.length === 0 ? [] : legacyChecks()
  const unknown = older.filter((given) => ![...steps.map(({ name }) => name), ...checks.map(checkName)].some(meant(given)))
  if (unknown.length > 0) {
    console.error(`run-check: --step: no step is called ${unknown.join(", ")}; --list names them`)
    finish(2)
  }
  const available = await discoverCheckSteps(process.env.TSL_CHECK_STEPS_DIR || CHECK_STEPS_DIR)
  const modules = names.filter((name) => !name.includes(":"))
  const named = modules.length === 0 && older.length > 0 ? { steps: [] } : resolveNamedSteps(modules, available)
  if ("problems" in named) {
    for (const problem of named.problems) console.error(`run-check: --step ${problem}`)
    console.error(`run-check: the check-step modules are:\n${available.map((step) => `  ${step.file.replace(/\.mjs$/, "")}`).join("\n")}`)
    finish(2)
  }
  let heavy = false
  /** What was green is written down for the net; and it ends here when it has to give way. */
  const ended = (...green) => {
    if (netStop === null) return
    appendFileSync(doneOf(netStop), green.map((name) => `${name}\n`).join(""))
    if (!existsSync(netStop)) return
    console.log("run-check: GAVE WAY: the other steps did not run")
    finish(partialCode(0))
  }
  if (netStop !== null) writeFileSync(begunOf(netStop), "")
  for (const { name, work } of steps.filter(({ name }) => older.some((given) => meant(given)(name)))) {
    if (!heavy && name.startsWith("lake-build:")) {
      await enterHeavyPhase(runTmp, originalTmp, slotDir)
      heavy = true
    }
    await mustPass(name, work)
    ended(name)
  }
  const wanted = checks.filter((step) => older.some((given) => meant(given)(checkName(step))))
  if (wanted.length > 0) {
    await runChecksPooled(wanted)
    ended(...wanted.map(checkName))
  }
  for (const step of named.steps) {
    if (!heavy && (step.number < 10 || step.number > 19)) {
      await enterHeavyPhase(runTmp, originalTmp, slotDir)
      heavy = true
    }
    await runCheckStep(step, { reuse: kept, offers: kept })
    ended(step.file.replace(/\.mjs$/, ""))
  }
  finish(partialCode(0))
}

const vitestOnly = process.argv.indexOf("--vitest-only")
if (vitestOnly !== -1) {
  // PARTIAL RUN, not a substitute for `pnpm check`: only the vitest phase under the ratchet, optionally
  // narrowed by vitest file filters (`--vitest-only <file>...`). Used to prove the ratchet against real vitest.
  console.log("run-check: PARTIAL RUN (--vitest-only): no other gate runs; this is not `pnpm check`")
  await enterHeavyPhase(runTmp, originalTmp, slotDir)
  await mustPass("vitest", () => runVitest(runTmp, process.argv.slice(vitestOnly + 1)))
  finish(partialCode(0))
}

const testsOnly = process.argv.indexOf("--tests-only")
const named = testsOnly === -1 ? [] : process.argv.slice(testsOnly + 1)
if (fresh === null && named.length === 0) {
  // The daily run is the net under every record, so the check-steps run too (scripts/lib/step-record.mjs keeps theirs for a week).
  fresh = dailyReason({ root: ROOT, directory: recordDirectory() })
  if (fresh !== null) {
    process.env.TSL_CHECK_FRESH = "1"
    console.log(`run-check: every check-step runs, none is reused (${fresh})`)
  }
}

if (testsOnly !== -1) {
  // PARTIAL RUN: the vitest phase exactly as the full check runs it, reuse and daily run included. To time and to test it.
  console.log("run-check: PARTIAL RUN (--tests-only): no other gate runs; this is not `pnpm check`")
  await enterHeavyPhase(runTmp, originalTmp, slotDir)
  await mustPass("vitest", () => runTests(runTmp, named))
  finish(partialCode(0))
}

if (admission !== null && admission.kind !== "full") {
  console.error(`run-check: refusing to run the full check in ${admission.name}: start it with \`node scripts/heavy.mjs --kind full -- pnpm check\``)
  finish(6)
}
const checkSteps = await discoverCheckSteps()
console.log(`check-steps: ${checkSteps.length} modules`)
const staticSteps = checkSteps.filter((step) => step.number >= 10 && step.number <= 19)
const heavySteps = checkSteps.filter((step) => step.number > 19 || step.number < 10)
const judged = heavySteps.filter((step) => step.judgedBy !== undefined)
const inLane = (lane) => heavySteps.filter((step) => step.judgedBy === undefined && step.lane === lane)

// With TSL_CHECK_JOBS=1 nothing runs beside anything else.
const apart = checkJobs() > 1
const together = async (...works) => {
  if (apart) await Promise.all(works.map((work) => work()))
  else for (const work of works) await work()
}
/** Steps of a lane, `width` at a time. A red one ends the check, and with it what runs beside it. */
const steps = async (lane, width = 1) => {
  const { errors } = await runPool(inLane(lane), apart ? width : 1, async (step) => ((await runCheckStep(step, { apart })), 0))
  if (errors.length > 0) throw errors[0]
}

// 1. static band, spec gates
for (const step of staticSteps) await runCheckStep(step)
await runLegacy("static:")
const checks = legacyChecks() // before the contracts: a fixture without its proof is said at once

// 2. slot + disk guard; then the Lake builds in numeric order, and beside them the legacy chain and the steps that neither read nor write a build
await enterHeavyPhase(runTmp, originalTmp, slotDir, "full")
await together(
  async () => {
    await runLegacy("lake-build:")
    await steps(undefined)
  },
  async () => {
    await runLegacy("contract:")
    await runChecksPooled(checks)
    await runLegacy("script:")
  },
  () => steps("beside-builds", 2),
)

// 3. the tests, which read the builds, and beside them the steps that do
await together(
  () => mustPass("vitest", () => runTests(runTmp)),
  () => steps("beside-tests"),
)
for (const step of judged) await judgeCheckStep(step)
// The tests have just written what they read: does the gate before a merge choose each reader of a data file? (T-P6-480)
await mustPass("gate-readers", () => run("node", ["scripts/check-gate-readers.mjs"]))

isWholeCheck = true
finish(0)
