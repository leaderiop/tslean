/**
 * Census v2 (T-P0-13): runs the NEW front-end pipeline (packages/front —
 * withProject → monomorphization → lowering → thrown-type/trust annotation)
 * over the real qadi core and aggregates per-declaration outcomes, the
 * refusal-code ranking, per-module timings, checker advisory diagnostics
 * (EV-20) and a comparison with the legacy extractor (src/extract.ts, the
 * shape scripts/qadi-census.mjs mirrors).
 *
 * Determinism: the canonical JSON (`.reports/tsl/census/qadi.json`) carries
 * NO wall-clock stamps (the T-M0-19 lesson), and the census measures ONE
 * pinned qadi commit (T-TRK-29): `scripts/qadi-pin.json` names it, and
 * `scripts/lib/qadi-snapshot.mjs` exports it from qadi's git object database
 * into a scratch directory under the OS temp root. The output is a function of (the
 * pin, this repository's code) alone; a dirty or moved `../qadi` prints a
 * note, and a pin absent from the checkout is a skip (exit 0). `QADI_SRC` /
 * `--qadi-src` still reads a directory as given (fixtures and tests).
 * Durations go to stdout and to bench-front.mjs, never into tracked artifacts.
 *
 * Refresh rule (T-TRK-29): qadi.json and .reports/pilot/qadi-census.json
 * change only (1) in a task that changes census output, regenerated in its
 * own diff against the UNCHANGED pin (`node scripts/tsl-census.mjs`, and
 * `node scripts/qadi-census.mjs --out .reports/pilot`), (2) in a pin-bump
 * task (`node scripts/qadi-pin.mjs <rev>`, then both regenerated; the pin and
 * the two files are one diff, never ridden along with a translator change),
 * or (3) in T-TRK-29 itself. A census `cmp` acceptance line regenerates and
 * runs `git diff --exit-code .reports/tsl/census/qadi.json` (or `cmp` against
 * `git show main:...`), never against a second run of the live `../qadi`.
 *
 * Panic honesty (probe, 2026-09-28): cold extraction of a qadi core file
 * can panic the native checker mid-lowering (7 of 8 sampled files on
 * main AND this branch; project open is always clean). One panic per
 * worker process; each file is therefore extracted in a fresh child
 * (`--worker`) so a panic degrades that ONE module row (recorded like the
 * legacy script's parse-level failures) instead of killing the census.
 * Same-session retries are intentionally NOT attempted: a caught panic can
 * desync the RPC channel (observed "name mismatch for response").
 * A worker is judged by its exit code and its result (lib/worker-result.mjs):
 * one that a signal, the memory or the time limit ended, or that has no whole
 * result, stops the census with exit 1 and no file (T-P6-446).
 *
 * Usage:
 *   node scripts/tsl-census.mjs [--corpus <name>] [--qadi-src <dir>] [--out <file>]
 *     env: QADI_ROOT (qadi checkout, default ../qadi), QADI_PIN (default scripts/qadi-pin.json),
 *          QADI_SRC (explicit mode: read this directory as given, no pin)
 *   node scripts/tsl-census.mjs --corpus generality [--check]              (T-P6-02: tsl-census-generality.mjs)
 *   node scripts/tsl-census.mjs --translate [--check]                      (the published number of qadi, T-P6-584: the whole core
 *     as one project, to `.reports/tsl/census/qadi-e2e.json` and the documents that print it; --check compares. Another
 *     source than the pinned commit is written to `.tmp/tsl-census-e2e/census.json`)
 *   node scripts/tsl-census.mjs --worker <tsconfig> <repoRoot> <relFile>   (internal)
 *   node scripts/tsl-census.mjs --bench                                    (delegates to bench-front.mjs)
 *
 * `--out <file>` writes the front census somewhere other than
 * `.reports/tsl/census/qadi.json` (tests/tsl-census-readonly.test.ts runs it
 * on a fixture and must not touch the tracked artifact).
 *
 * The qadi checkout is read-only (T-TRK-16, D-01): no mode of this script
 * creates, modifies or deletes a file under it. The per-file tsconfigs live in
 * a `tsl-census-run-*` scratch directory under the OS temp root (removed when
 * the run ends; a killed run's directory is swept by the next run once its
 * owner process is gone), and what `--translate` makes in the repository's
 * gitignored `.tmp/tsl-census-e2e`. Each tsconfig points back at the qadi tree
 * with absolute `extends`/`files` paths.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { abortIfInterrupted, interruptPoint, openQadi } from "./lib/qadi-snapshot.mjs"
import { WorkerStopped, watchServers, workerResult } from "./lib/worker-result.mjs"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..")
const CENSUS_VERSION = "tsl-census/0"
// One module takes seconds; at a load above 50 a worker passed 120 s (red sentinel of 164b6bb4e, 2026-12-25).
const WORKER_TIMEOUT_MS = 300_000

const args = process.argv.slice(2)

function argValue(flag) {
  const index = args.indexOf(flag)
  return index >= 0 ? args[index + 1] : undefined
}

// --- scratch directories (T-TRK-16, D-01: the qadi checkout is read-only) ---

const RUN_PREFIX = "tsl-census-run-"
const OWNER_FILE = "owner.pid"
/** A run directory without an owner file is left alone this long (its run may be between mkdtemp and the owner write). */
const OWNERLESS_GRACE_MS = 60_000

function processAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}

/** Remove the run directories whose owner process is gone (a run killed before its `finally`). */
function sweepAbandonedRuns() {
  let entries = []
  try {
    entries = fs.readdirSync(os.tmpdir())
  } catch {
    return
  }
  for (const entry of entries) {
    if (!entry.startsWith(RUN_PREFIX)) continue
    const dir = path.join(os.tmpdir(), entry)
    let owner = null
    try {
      owner = Number(fs.readFileSync(path.join(dir, OWNER_FILE), "utf8").trim())
    } catch {}
    if (owner === null) {
      let age = 0
      try {
        age = Date.now() - fs.statSync(dir).mtimeMs
      } catch {
        continue
      }
      if (age < OWNERLESS_GRACE_MS) continue
    } else if (Number.isInteger(owner) && owner > 0 && processAlive(owner)) {
      continue
    }
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {}
  }
}

/** The directory, inside a run's overlay root, that holds its per-file tsconfigs. */
const TSCONFIG_DIR = ".tsl-census"

/**
 * A fresh scratch directory for this run, owned by this process, with an
 * overlay of the qadi checkout: `<run>/root` holds one symlink per top-level
 * entry of `qadiRoot` plus a real `.tsl-census/` directory for the per-file
 * tsconfigs. The front end opens only a tsconfig under its repository root
 * (TSL-E001 "Project source outside the repository root"), and the
 * declaration ids are relative to that root, so the workers take the overlay
 * as their root: every id, span and module path is the one a tsconfig written
 * inside qadi gave, and nothing is written there.
 */
function createRun(qadiRoot) {
  sweepAbandonedRuns()
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), RUN_PREFIX))
  fs.writeFileSync(path.join(dir, OWNER_FILE), `${process.pid}\n`)
  const root = path.join(dir, "root")
  fs.mkdirSync(root)
  for (const entry of fs.readdirSync(qadiRoot).sort()) {
    if (entry === TSCONFIG_DIR) throw new Error(`tsl-census: ${path.join(qadiRoot, entry)} collides with the overlay's tsconfig directory`)
    fs.symlinkSync(path.join(qadiRoot, entry), path.join(root, entry))
  }
  fs.mkdirSync(path.join(root, TSCONFIG_DIR))
  return { dir, root }
}

function removeRun(run) {
  fs.rmSync(run.dir, { recursive: true, force: true })
}

/** What the numbers of the front census are about (T-P6-512): the file has it, and so does the line that is printed. */
const PROJECT_OF_A_FILE =
  "each file is opened as a project of its own with what it imports, and only the file itself is extracted. Code outside that project is not looked at, so a declaration can be extracted here and be refused when the sources are opened as one project; and one that needs an imported declaration can be refused here and be extracted there"

/**
 * One ephemeral per-file project in the run's overlay: a file plus its import
 * closure, of which the worker lowers only the file (onlyModule). It was made so
 * because the WHOLE core as one project broke the tsgo RPC session ("context
 * canceled" → name mismatch, 2026-09-28). On 2026-12-29 it opened and lowered
 * whole in one process; the two counts differ (T-P6-512).
 *
 * The config extends qadi's own tsconfig.base.json — the same options
 * tsconfig.src.json inherits — because tsconfig.src's `composite: true`
 * (its lib/packaging bits: outDir/rootDir/tsBuildInfoFile) desyncs the
 * checker channel on files the base config extracts cleanly (probe,
 * 2026-09-28: Permission.ts ok via base, broken via src). The task's intent
 * — qadi's real compiler options, EV-19 — is preserved; the deviation is
 * recorded in the task handoff. `extends` and `files` are absolute paths
 * through the overlay's symlinks to the read-only qadi tree.
 */
function writeFileTsconfig(run, relSrcDir, file) {
  const tsconfigPath = path.join(run.root, TSCONFIG_DIR, `${file}.json`)
  fs.writeFileSync(
    tsconfigPath,
    JSON.stringify(
      {
        extends: path.join(run.root, "tsconfig.base.json"),
        compilerOptions: { noEmit: true, types: [] },
        files: [path.join(run.root, relSrcDir, file)],
      },
      null,
      2,
    ) + "\n",
  )
  return tsconfigPath
}

// --- worker mode: one file, one fresh process -------------------------------

if (args[0] === "--worker") {
  const [, tsconfig, repoRoot, relFile] = args
  const { extractProgram } = await import(`file://${path.join(REPO_ROOT, "packages/front/src/extract.ts")}`)
  let advisoryCount = 0
  const endWithServer = watchServers()
  const started = performance.now()
  let ms
  let extracted
  let thrown
  try {
    extracted = await extractProgram(tsconfig, {
      repoRoot,
      onlyModule: relFile,
      onLoaded: (project) => {
        advisoryCount = project.advisory.filter((a) => a.span.file === relFile).length
      },
    })
  } catch (error) {
    thrown = error
    throw error
  } finally {
    ms = Math.round(performance.now() - started)
    await endWithServer(thrown)
  }
  const { program, outcomes } = extracted
  const moduleOut = program.modules.find((m) => m.path === relFile)
  let moduleLoc = 0
  try {
    moduleLoc = fs.readFileSync(path.join(repoRoot, relFile), "utf8").split("\n").length
  } catch {}
  process.stdout.write(
    JSON.stringify({
      relFile,
      ms,
      loc: moduleLoc,
      typescriptVersion: program.typescriptVersion,
      advisoryCount,
      hasModule: moduleOut !== undefined,
      outcomes: outcomes.map((o) => ({ decl: o.decl, status: o.status, codes: o.codes })),
    }) + "\n",
  )
  process.exit(0)
}

/** One module in a fresh worker process: `{ result, log }` of `workerResult`. Throws `WorkerStopped` when it did not end by itself. */
export function runWorker(tsconfig, repoRoot, relFile) {
  const child = spawnSync(
    process.execPath,
    ["--experimental-strip-types", path.join(SCRIPT_DIR, "tsl-census.mjs"), "--worker", tsconfig, repoRoot, relFile],
    { encoding: "utf8", timeout: WORKER_TIMEOUT_MS, maxBuffer: 1 << 28 },
  )
  // T-TRK-29: a Ctrl-C reaches the worker too, and ends this run with the code of the signal.
  if (child.signal !== null) console.error(`tsl-census: ${relFile}: the worker was ended by ${child.signal}`)
  abortIfInterrupted(child)
  return workerResult(child, relFile, WORKER_TIMEOUT_MS)
}

/** Timing-only qadi measurement for bench-front.mjs (TSL-P2): the same
 * per-file worker isolation, no legacy comparison, no artifacts. */
export async function measureQadiTimings() {
  const snapshot = openQadi({ repoRoot: REPO_ROOT, qadiSrcOverride: argValue("--qadi-src") })
  if (snapshot.kind === "skipped") {
    console.log(snapshot.reason)
    return { files: [], totalMs: 0, totalLoc: 0, ok: 0 }
  }
  for (const note of snapshot.notes) console.log(note)
  let run
  let files = []
  let totalMs = 0
  let totalLoc = 0
  let ok = 0
  try {
    const qadiSrc = snapshot.srcDir
    const qadiRoot = snapshot.root
    files = fs
      .readdirSync(qadiSrc)
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts"))
      .sort()
    run = createRun(qadiRoot)
    const relSrcDir = relOfAbs(qadiSrc, qadiRoot)
    for (const f of files) {
      // A SIGINT/SIGTERM aborts here (or with the worker it killed), never in the middle of a result.
      await interruptPoint()
      const tsconfigPath = writeFileTsconfig(run, relSrcDir, f)
      const { result, log } = runWorker(tsconfigPath, run.root, relOfAbs(path.join(qadiSrc, f), qadiRoot))
      if (result === null) {
        console.log(`tsl-census: ${f} not timed (extraction-failed): ${log}`)
        continue
      }
      totalMs += result.ms
      totalLoc += result.loc
      ok += 1
    }
  } finally {
    if (run !== undefined) removeRun(run)
    snapshot.dispose()
  }
  return { files, totalMs, totalLoc, ok }
}

function relOfAbs(abs, root) {
  return path.relative(root, abs).split(path.sep).join("/")
}

// --- corpus selection -------------------------------------------------------

let corpus = "qadi"
const corpusIndex = args.indexOf("--corpus")
if (corpusIndex >= 0 && args[corpusIndex + 1] !== undefined) {
  corpus = args[corpusIndex + 1]
  if (corpus !== "qadi" && corpus !== "generality") {
    console.error(`tsl-census: unknown corpus "${corpus}" (expected "qadi" or "generality")`)
    process.exit(4)
  }
}

if (args[0] === "--bench") {
  const { runFrontBench } = await import(`file://${path.join(SCRIPT_DIR, "bench-front.mjs")}`)
  await runFrontBench({ qadiTimings: false })
  process.exit(0)
}

if (corpus === "generality") {
  // T-P6-02: the vendored generality corpus (fixtures/generality/<lib>@<sha>,
  // T-P6-01), each library through the real CLI and translator; writes (or,
  // with --check, compares) .reports/tsl/census/generality/. T-P6-29: only the
  // scored group (D-13 corpus) makes TSL-C3; the controls are measured and must
  // extract 0 declarations from unchecked input (exit 1 otherwise, both modes).
  const { runGeneralityCensus } = await import(`file://${path.join(SCRIPT_DIR, "tsl-census-generality.mjs")}`)
  process.exit(await runGeneralityCensus({ repoRoot: REPO_ROOT, check: args.includes("--check") }))
}

// --- locate qadi (T-TRK-29: the pinned commit, exported; QADI_SRC / --qadi-src as given) ---

const snapshot = openQadi({ repoRoot: REPO_ROOT, qadiSrcOverride: argValue("--qadi-src") })
if (snapshot.kind === "skipped") {
  console.log(`tsl-census: ${snapshot.reason}`)
  process.exit(0)
}
for (const note of snapshot.notes) console.log(note)
// The export root (or, in explicit mode, the directory owning packages/core/tsconfig.src.json): the workers
// take it as their root and every module path is relative to it, so no scratch path reaches the output.
const qadiRoot = snapshot.root
const qadiSrc = snapshot.srcDir
const qadiSha = snapshot.sha
const qadiProvenance =
  snapshot.kind === "pinned"
    ? { src: "packages/core/src", sha: snapshot.sha, tree: snapshot.tree, snapshot: "git-archive" }
    : { src: "packages/core/src", sha: snapshot.sha }

// --- end-to-end census (T-P2-12): extract → translate → Lean-typecheck ------

async function translateCensus() {
  // Imported here: check-step 71 runs a copy of this file beside two modules of lib/ only.
  const { measureE2e } = await import(`file://${path.join(SCRIPT_DIR, "tsl-census-e2e.mjs")}`)
  const { FIGURE_FILE, figureText, staleDocuments } = await import(`file://${path.join(SCRIPT_DIR, "lib", "qadi-figure.mjs")}`)
  const { openRecord } = await import(`file://${path.join(SCRIPT_DIR, "lib", "step-record.mjs")}`)
  const check = args.includes("--check")
  if (check && snapshot.kind !== "pinned") {
    console.error("tsl-census --translate --check: it compares the pinned commit of qadi, so neither QADI_SRC nor --qadi-src goes with it")
    return 1
  }
  const committed = path.join(REPO_ROOT, FIGURE_FILE)
  const committedText = () => (fs.existsSync(committed) ? fs.readFileSync(committed, "utf8") : null)
  // qadi's own project file for its core package, through the real CLI:
  // `extract` / `verify --project` refuse an ill-typed project (TSL-E001),
  // so the census measures exactly what a user running ts-lean gets. The
  // whole core is ONE project (the whole-program analyses see every module);
  // declaration ids are relative to packages/core (`v:src/Policy.ts#…`).
  const project = "packages/core/tsconfig.src.json"
  const namespace = "TsLeanQadi"
  const started = performance.now()
  /** Green when Lean gave what the committed file says, for what it would be asked now (T-P6-584). */
  let lean = null
  const { census, problems, log, known = false } = await measureE2e({
    tsconfig: path.join(qadiRoot, project),
    // In the repository's gitignored `.tmp/` (the qadi checkout is read-only, T-TRK-16).
    cacheDir: path.join(REPO_ROOT, ".tmp", "tsl-census-e2e"),
    namespace,
    header: {
      corpus: "qadi",
      qadi: { project, sha: qadiSha, ...(snapshot.kind === "pinned" ? { tree: snapshot.tree } : {}) },
      namespace,
      extraction: "the whole core as one project through the CLI (ts-lean extract --json and verify --project), as a user runs it; the front census (qadi.json) extracts each file in its own worker, where a reference to another module's declaration can be refused that extracts here, and is a separate artifact regenerated by its own run: its counts can differ from these",
      leanToolchain: fs.readFileSync(path.join(REPO_ROOT, "lean-toolchain"), "utf8").trim(),
    },
    known: !check ? null : (inputs) => {
      const step = { file: "88-qadi-e2e-fresh (Lean)", path: fileURLToPath(import.meta.url), inputs: { ...inputs, values: { ...inputs.values, committed: committedText() } } }
      lean = openRecord(step, { root: REPO_ROOT })
      if (lean.note !== null) console.log(`tsl-census --translate: the answer of Lean cannot be recorded: ${lean.note}`)
      return lean.reused !== null
    },
  })
  for (const line of log) console.log(`  ${line}`)
  /** The documents against the file; the exit code of the check. */
  const documentsAgree = (of) => {
    const stale = staleDocuments(REPO_ROOT, of)
    for (const { name } of stale) console.error(`tsl-census --translate --check: the number of qadi in ${name} is not the one of ${FIGURE_FILE}`)
    if (stale.length > 0) console.error("tsl-census --translate --check: make them again with node scripts/tsl-census.mjs --translate")
    return stale.length === 0 ? 0 : 1
  }
  if (known) {
    console.log(`tsl-census --translate: Lean is not asked again: for the same extraction and translation it gave what ${FIGURE_FILE} says (${lean.reused.recordedAt})`)
    return documentsAgree(JSON.parse(committedText()))
  }
  if (census === null || problems.length > 0) {
    for (const p of problems) console.error(`tsl-census --translate: ${p}`)
    console.error("tsl-census --translate: no census written")
    return 1
  }
  const text = JSON.stringify(census, null, 2) + "\n"
  const s = census.summary
  console.log(`tsl-census --translate: ${s.e2e}/${s.declarations} declarations extract, translate and Lean-typecheck (TSL-C1 end to end ${(s.e2eRate * 100).toFixed(2)} %) — qadi @ ${qadiSha ?? "unknown sha"}`)
  console.log(`  functions/values: ${s.extracted} extracted → ${s.values.translated} translated (${s.values.translationRefused} refused by the translator) → ${s.values.leanChecked} lean-checked, ${s.values.leanFailed} lean-failed, ${s.values.leanBlocked} lean-blocked`)
  console.log(`  types: ${s.typeOnly} type-only → ${s.types.translated} translated → ${s.types.leanChecked} lean-checked, ${s.types.leanFailed} lean-failed, ${s.types.leanBlocked} lean-blocked`)
  console.log(`  front end: ${s.refused} refused, ${s.reexport} re-exports; Lean modules: ${s.leanModules.built}/${s.leanModules.total} built, ${s.leanModules.failed} failed, ${s.leanModules.blocked} blocked`)
  for (const d of census.declarations.filter((x) => x.lean === "lean-failed")) console.log(`  lean-failed ${d.decl}: ${d.leanReason.join("; ")}`)
  console.log(`  (${Math.round(performance.now() - started)} ms)`)
  if (check) {
    const fresh = text === committedText()
    // `verify` reads more of the translator when something fails (sameForLean), so only a pass is recorded.
    lean?.settle(fresh && census.verify.verdict === "pass")
    if (fresh) return documentsAgree(census)
    console.error(`tsl-census --translate --check: ${FIGURE_FILE} is stale. This run says:\n${figureText(census)}`)
    console.error("tsl-census --translate --check: make it again in the change that moved it: node scripts/tsl-census.mjs --translate")
    return 1
  }
  // Another source than the pinned commit is measured, never published.
  const out = snapshot.kind === "pinned" ? committed : path.join(REPO_ROOT, ".tmp", "tsl-census-e2e", "census.json")
  fs.mkdirSync(path.dirname(out), { recursive: true })
  // The documents first: one without its marks leaves everything as it was.
  const documents = snapshot.kind === "pinned" ? staleDocuments(REPO_ROOT, census) : []
  fs.writeFileSync(out, text)
  for (const { name, text: filled } of documents) fs.writeFileSync(path.join(REPO_ROOT, name), filled)
  for (const name of [path.relative(REPO_ROOT, out), ...documents.map(({ name }) => name)]) console.log(`wrote ${name}`)
  return 0
}

// --- front census: one worker per file ---------------------------------------

async function frontCensus() {
  const files = fs
    .readdirSync(qadiSrc)
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts"))
    .sort()

  const relOf = (abs) => path.relative(qadiRoot, abs).split(path.sep).join("/")

  // --- legacy census (comparison column) --------------------------------------

  async function legacyCensus() {
    const { extractCensus } = await import(`file://${path.join(REPO_ROOT, "src", "extract.ts")}`)
    const perFile = new Map()
    for (const f of files) {
      await interruptPoint()
      try {
        const census = extractCensus(path.join(qadiSrc, f))
        perFile.set(f, { declared: census.summary.declared, extracted: census.summary.extracted })
      } catch {
        perFile.set(f, { declared: null, extracted: null })
      }
    }
    return perFile
  }
  const legacy = await legacyCensus()

  // --- new pipeline: one worker child per file ---------------------------------

  const modules = []
  const codeTally = new Map()
  let declaredTotal = 0
  let extractedTotal = 0
  let typeOnlyTotal = 0
  let refusedTotal = 0
  let advisoryTotal = 0
  let panicTotal = 0
  let totalMs = 0
  let totalLoc = 0
  let typescriptVersion = null

  const run = createRun(qadiRoot)
  const relSrcDir = relOf(qadiSrc)
  try {
    for (const f of files) {
      // T-TRK-29: a SIGINT/SIGTERM aborts the run here or with the worker it killed (Ctrl-C signals the whole
      // process group), so an interrupted census never records a killed worker as degraded nor writes a file.
      await interruptPoint()
      const relFile = relOf(path.join(qadiSrc, f))
      const { result: worker, log } = runWorker(writeFileTsconfig(run, relSrcDir, f), run.root, relFile)
      if (worker === null) {
        panicTotal += 1
        // The canonical row carries ONE stable marker: the point inside the checker where an extraction fails varies run to run,
        // and the file must stay byte-identical. The exit code and stderr go to stdout only.
        console.log(`tsl-census: ${f} degraded (extraction-failed): ${log}`)
        modules.push({ source: f, declared: null, extracted: null, typeOnly: null, refused: null, panic: "extraction-failed" })
        continue
      }
      const extracted = worker.outcomes.filter((o) => o.status === "extracted").length
      const typeOnly = worker.outcomes.filter((o) => o.status === "typeOnly" || o.status === "reexport").length
      const refusedRows = worker.outcomes.filter((o) => o.status === "refused")
      declaredTotal += worker.outcomes.length
      extractedTotal += extracted
      typeOnlyTotal += typeOnly
      refusedTotal += refusedRows.length
      advisoryTotal += worker.advisoryCount
      totalMs += worker.ms
      totalLoc += worker.loc
      typescriptVersion = worker.typescriptVersion
      for (const row of refusedRows) {
        for (const code of row.codes) codeTally.set(code, (codeTally.get(code) ?? 0) + 1)
      }
      modules.push({
        source: f,
        declared: worker.outcomes.length,
        extracted,
        typeOnly,
        refused: refusedRows.length,
        advisory: worker.advisoryCount,
        loc: worker.loc,
        refusals: refusedRows.map((row) => ({ decl: row.decl, codes: row.codes })),
      })
    }
  } finally {
    removeRun(run)
  }

  // --- canonical output (deterministic: no wall-clock stamps) ------------------

  // Canonical row order: sorted by module path — worker completion order
  // must never reach the artifact (review finding: byte-determinism).
  modules.sort((a, b) => a.source.localeCompare(b.source))
  const codeRanking = [...codeTally.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const census = {
    censusVersion: CENSUS_VERSION,
    corpus: "qadi",
    qadi: qadiProvenance,
    project: PROJECT_OF_A_FILE,
    typescriptVersion,
    modules,
    summary: {
      modules: modules.length,
      declaredTotal,
      extractedTotal,
      typeOnlyTotal,
      refusedTotal,
      advisoryTotal,
      panicTotal,
      extractionRate: declaredTotal === 0 ? 0 : Number((extractedTotal / declaredTotal).toFixed(4)),
      codeRanking: codeRanking.map(([code, count]) => ({ code, count })),
    },
    legacyComparison: {
      note: "per module: legacy extractor extracted / new pipeline extracted / new refused codes (legacy null = file beyond the legacy dialect entirely)",
      modules: modules.map((m) => ({
        source: m.source,
        legacyExtracted: legacy.get(m.source)?.extracted ?? null,
        newExtracted: m.extracted ?? null,
        newRefusedCodes: m.refusals === undefined ? [] : [...new Set(m.refusals.flatMap((r) => r.codes))].sort(),
      })),
    },
  }

  await interruptPoint()
  const outOverride = argValue("--out")
  const outFile = outOverride === undefined ? path.join(REPO_ROOT, ".reports", "tsl", "census", "qadi.json") : path.resolve(outOverride)
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.writeFileSync(outFile, JSON.stringify(census, null, 2) + "\n")

  // --- report ------------------------------------------------------------------

  const counted = declaredTotal + refusedTotal === 0 && panicTotal > 0
  console.log(`tsl-census: ${extractedTotal}/${declaredTotal} declarations extract across ${modules.length} modules (qadi @ ${qadiSha ?? "unknown sha"})`)
  console.log(`  ${PROJECT_OF_A_FILE}`)
  console.log(`  refused: ${refusedTotal}, type-only/reexport: ${typeOnlyTotal}, checker advisories (counted separately, EV-20): ${advisoryTotal}`)
  console.log(`  new-pipeline extraction time: ${totalMs} ms for ${totalLoc} LOC (${totalLoc === 0 ? 0 : Math.round(totalMs / (totalLoc / 1000))} ms/kLOC)`)
  if (panicTotal > 0) {
    console.log(`  native-checker panics (degraded to per-module failures): ${panicTotal} — ${modules.filter((m) => m.panic !== undefined).map((m) => m.source).join(", ")}`)
  }
  console.log("refusal-code ranking:")
  for (const [code, n] of codeRanking) console.log(`  ${code}: ${n}`)
  console.log(`wrote ${path.relative(REPO_ROOT, outFile)}`)
  void counted
  return 0
}

try {
  process.exitCode = args.includes("--translate") ? await translateCensus() : await frontCensus()
} catch (error) {
  if (!(error instanceof WorkerStopped)) throw error
  console.error(`tsl-census: stopped, no file written: ${error.message}`)
  process.exitCode = 1
} finally {
  snapshot.dispose()
}
