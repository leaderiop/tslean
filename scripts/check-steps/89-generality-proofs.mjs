import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { TSLEAN_FILES, TSLEAN_OPTIONAL, TS_LEAN_FILES, TS_LEAN_OPTIONAL } from "../lib/step-record.mjs"

export const title = "generality proof libraries: verify --project --proofs passes for each D-13 library with a proof library, every theorem PROVEN (T-P6-51)"
export const lane = "beside-tests"

/** T-P6-51. A generality proof library (`proof/TsLeanProofs/Generality/<X>/<Lib>.lean` and `<Lib>/**`) imports the
 * namespace generated from its D-13 library, so it is not part of `TsLeanProofs` and check-step 76 never builds it.
 * This step re-runs, for each one, `ts-lean verify --project <its D-13 tsconfig> --proofs <Lib> --proof-dir <dir>
 * --gate` (one verify per library, its report and generated workspace under `.tmp/check-89-generality-proofs/<X>/`)
 * and requires exit 0, verdict `pass`, the `theorems` step `pass`, at least one theorem and every theorem `PROVEN`.
 * A failure names the theorems the report blames (a build error carries its enclosing theorem).
 *
 * Discovery fails closed: a `Generality/<X>/` holding a top-level `.lean` file must have a row in `LIBRARIES`, the
 * row's `<Lib>.lean` must exist, and no other top-level `.lean` file may sit beside it (it would be built by no one).
 * A row whose directory is gone is an error too, so the table cannot go stale. A `Generality/<X>/` with no top-level
 * `.lean` file holds no library and is ignored. It writes no tracked file. */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

/** Where the generality proof libraries live, relative to the repository root. */
export const PROOF_ROOT = "proof/TsLeanProofs/Generality"

/** `Generality/<X>` → its proof library and the D-13 library's tsconfig (H-4 order; D-13 §2). Add a row with the
 * library's first proof. */
export const LIBRARIES = Object.freeze({
  A: Object.freeze({ lib: "SemverProofs", tsconfig: "fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json" }),
  B: Object.freeze({ lib: "TempoProofs", tsconfig: "fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json" }),
})

/** What the result depends on (scripts/lib/step-record.mjs). `lean` and `proof` are the source directories of
 * `lakefile.toml`: a proof may import any module below them, and the audit looks for each module in both and in the root. */
export const inputs = {
  files: [...TS_LEAN_FILES, ...TSLEAN_FILES, "lean", "proof", "fixtures/generality"],
  optional: [
    ...TS_LEAN_OPTIONAL,
    ...TSLEAN_OPTIONAL,
    ...Object.values(LIBRARIES).flatMap(({ lib }) => [lib, `${lib}.lean`]),
    // Lake reads it when it configures the workspace.
    ".lake/package-overrides.json",
  ],
  tools: ["lean"],
}

/** The work root of a run: one subdirectory per library, removed before its verify. */
export const WORK_DIR = ".tmp/check-89-generality-proofs"

/** The rows by the name of their directory.
 * @typedef {Readonly<Record<string, Readonly<{ lib: string, tsconfig: string }>>>} Table */

/** The verify jobs for the libraries under `proofDir` (absolute), and the problems that stop the step before any run.
 * @param {string} proofDir @param {Table} [table]
 * @returns {{ jobs: { name: string, lib: string, tsconfig: string, dir: string }[], problems: string[] }} */
export function plan(proofDir, table = LIBRARIES) {
  const problems = []
  const jobs = []
  const dirs = existsSync(proofDir) ? readdirSync(proofDir).filter((name) => statSync(path.join(proofDir, name)).isDirectory()).sort() : []
  for (const name of dirs) {
    const dir = path.join(proofDir, name)
    const leanFiles = readdirSync(dir).filter((f) => f.endsWith(".lean") && statSync(path.join(dir, f)).isFile()).sort()
    if (leanFiles.length === 0) continue
    const row = Object.hasOwn(table, name) ? table[name] : undefined
    if (row === undefined) {
      problems.push(`${name}: holds ${leanFiles.join(", ")} but has no row in LIBRARIES (map it to its D-13 tsconfig)`)
      continue
    }
    const libFile = `${row.lib}.lean`
    if (!leanFiles.includes(libFile)) {
      problems.push(`${name}: LIBRARIES names ${row.lib}, but ${libFile} is not in the directory (found ${leanFiles.join(", ")})`)
      continue
    }
    const strays = leanFiles.filter((f) => f !== libFile)
    if (strays.length > 0) problems.push(`${name}: ${strays.join(", ")} beside ${libFile} is not part of the library ${row.lib} (move it under ${row.lib}/)`)
    jobs.push({ name, lib: row.lib, tsconfig: row.tsconfig, dir })
  }
  for (const name of Object.keys(table).sort()) {
    if (!dirs.includes(name)) problems.push(`${name}: LIBRARIES has a row, but ${name}/ is not under the proof root`)
  }
  return { jobs, problems }
}

/** The problems in a parsed tsl-report/1 of a library's verify; empty when it passes. */
export function judge(report) {
  if (report === null || typeof report !== "object") return ["the report is not a JSON object"]
  const problems = []
  if (report.verdict !== "pass") problems.push(`verdict ${String(report.verdict)}, expected pass`)
  const steps = Array.isArray(report.steps) ? report.steps : []
  const theoremsStep = steps.find((s) => s?.step === "theorems")
  if (theoremsStep?.status !== "pass") problems.push(`theorems step ${theoremsStep === undefined ? "missing" : theoremsStep.status}, expected pass`)
  const blamed = new Map()
  for (const step of steps) {
    for (const failure of Array.isArray(step?.failures) ? step.failures : []) {
      if (typeof failure?.theorem !== "string") continue
      const key = `${step.step}: ${failure.theorem}`
      if (!blamed.has(key)) blamed.set(key, `${step.step} fails in theorem ${failure.theorem}: ${failure.message ?? ""}`.trimEnd())
    }
  }
  problems.push(...blamed.values())
  const theorems = Array.isArray(report.theorems) ? report.theorems : []
  if (theorems.length === 0) problems.push("no theorem in the report: the library proves nothing the gate can read")
  for (const t of theorems) if (t?.status !== "PROVEN") problems.push(`theorem ${String(t?.name)} is ${String(t?.status)}, expected PROVEN`)
  return problems
}

/** The verify argv (after `node`) of one job, its report under `work`. */
export function verifyArgv(job, root, work) {
  return [
    "--experimental-strip-types",
    "packages/cli/src/main.ts",
    "verify",
    "--project",
    job.tsconfig,
    "--proofs",
    job.lib,
    "--proof-dir",
    path.relative(root, job.dir) || ".",
    "--report",
    path.join(work, "report.json"),
    "--gate",
  ]
}

/** Options are injectable for tests/generality-proofs-step.test.ts: `proofDir` (absolute) points at a probe copy,
 * `workDir` (absolute) at a scratch directory, `log` collects the step's own lines.
 * @param {{ root?: string, proofDir?: string, table?: Table, workDir?: string, spawn?: (command: string, args: string[], options: { cwd: string, stdio?: import("node:child_process").StdioOptions }) => { status: number | null, error?: Error | undefined }, log?: (line: string) => unknown }} [options] */
export function run({ root = REPO_ROOT, proofDir = path.join(root, PROOF_ROOT), table = LIBRARIES, workDir = path.join(root, WORK_DIR), spawn = spawnSync, log = (line) => console.error(line) } = {}) {
  const { jobs, problems } = plan(proofDir, table)
  if (problems.length > 0) {
    for (const p of problems) log(`generality-proofs: ${p}`)
    return 1
  }
  if (jobs.length === 0) {
    log(`generality-proofs: no proof library under ${path.relative(root, proofDir) || proofDir}; nothing to verify`)
    return 0
  }
  let failed = 0
  for (const job of jobs) {
    const work = path.join(workDir, job.name)
    rmSync(work, { recursive: true, force: true })
    mkdirSync(work, { recursive: true })
    const label = `${job.name} (${job.lib}, ${job.tsconfig})`
    const result = spawn(process.execPath, verifyArgv(job, root, work), { cwd: root, stdio: ["ignore", "inherit", "inherit"] })
    if (result.error !== undefined) throw result.error
    const status = result.status ?? 1
    let report = null
    try {
      report = JSON.parse(readFileSync(path.join(work, "report.json"), "utf8"))
    } catch (error) {
      report = null
      log(`generality-proofs: ${label}: no readable report (${error instanceof Error ? error.message : String(error)})`)
    }
    const found = report === null ? [] : judge(report)
    if (status !== 0) found.unshift(`verify exited ${status}`)
    if (status === 0 && report === null) found.push("verify exited 0 but wrote no report")
    if (found.length === 0) {
      log(`generality-proofs: ${label}: pass, ${report.theorems.length} theorems PROVEN`)
      rmSync(work, { recursive: true, force: true })
      continue
    }
    failed += 1
    for (const p of found) log(`generality-proofs: ${label}: ${p}`)
    log(`generality-proofs: ${label}: report and workspace kept in ${path.relative(root, work) || work}`)
  }
  return failed === 0 ? 0 : 1
}
