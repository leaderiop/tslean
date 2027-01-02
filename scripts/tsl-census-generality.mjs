/**
 * Generality census runner (T-P6-02): `node scripts/tsl-census.mjs --corpus
 * generality [--check]` lands here.
 *
 * For each vendored library `fixtures/generality/<lib>@<sha>/` (T-P6-01), with
 * its gate config `tsconfig.ts-lean.json` (not the upstream tsconfig.json):
 *   1. `ts-lean extract --project <tsconfig> --json --out <scratch>` — the real
 *      CLI in its own process, as a user runs it (one process per library: a
 *      native-checker panic degrades that library's row, never the census);
 *      exit 2 (the project is refused, e.g. ill-typed) is recorded as the
 *      library's `problem`;
 *   2. the TSIR it wrote, read back through the strict decoder and translated
 *      as one program (`leanCorpusTranslation`, what `ts-lean translate`
 *      runs), in process. No Lean build: the census measures extraction and
 *      translation, the TSL-C3 and translation rates; Lean checking is the
 *      end-to-end census's (`--translate`, qadi).
 *   3. its type input (T-P6-29): the raw `compilerOptions` of the gate config
 *      and the `tsc --noEmit` error count under it (the repository's `tsc`,
 *      one process per library);
 *   4. a scored library only (T-P6-33, H-15): `ts-lean verify --project
 *      <tsconfig> --gate` in its own process, the end-to-end stages TSL-C3
 *      counts (extract → translate → `lake build` of a generated workspace).
 *      Its `tsl-report/1` rows and TSIR manifest go to the pure half, which
 *      counts TSL-C3 through the one `tslC3` both ways (the census's outcomes,
 *      verify's manifest) and fails when they differ. The realm-reliance
 *      column (T-P6-59) is counted from step 1's TSIR manifest and held to the
 *      `verify: realm reliances` line in the same way. About 10-20 s per
 *      library on an idle machine (the Lean build of its generated workspace).
 *   5. a scored library only (T-P6-314): `tsl-census-against-node.mjs` in its own process, which runs its values in Node and in Lean on the
 *      same inputs. Its counts stand beside the end-to-end number, by name in `against-node.md`. About 10-25 s per library.
 * The measurements go to the pure `scripts/lib/census-generality.mjs`, which
 * splits them by `GENERALITY_GROUPS` (scored vs controls, D-13 §7) and
 * writes `.reports/tsl/census/generality/census.json` (canonical, no clock and
 * no absolute path: byte-identical across runs), `report.md` and `against-node.md`
 * (rendered from the JSON alone) and `retired.md` (the frozen rows of the retired libraries).
 * `--check` writes nothing and exits 1 when any is stale. Both modes exit 1
 * when a hard check of the census fails (`censusViolations`: a control
 * extracted a declaration from unchecked input, or the vendored trees and the
 * groups disagree). A command that gave no result, as its TypeScript server
 * was ended or a signal, the memory or the time limit ended it, stops the
 * census with exit 1, and no file is written (T-P6-625).
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { ProjectRefused, readTsirGoldens } from "../packages/cli/src/corpus.ts"
import { leanCorpusTranslation } from "../packages/cli/src/pipeline/translation.ts"
import { NO_RESULT_EXIT } from "../packages/cli/src/pipeline/defects.ts"
import { realmRelianceFigure, scoreValidity, shareText } from "../packages/cli/src/tsl-c3.ts"
import { compilerRun } from "../packages/front/src/compiler-runs.ts"
import { hasCheckPragma } from "../packages/front/src/project.ts"
import { withoutDefects } from "../packages/translate/src/index.ts"
import { GENERALITY_GROUPS, censusCheck, EXTRACTION_FAILED, tscErrorCount, censusViolations, generalityCensus, renderGeneralityReport, renderRetiredReport, topConstructGaps } from "./lib/census-generality.mjs"
import { againstNodeLine, renderAgainstNode } from "./lib/census-against-node.mjs"
import { scoreLine } from "./lib/census-score.mjs"
import { openFalseStatements } from "./lib/open-false-statements.mjs"
import { WorkerStopped, requireEnded, requireResult } from "./lib/worker-result.mjs"
import { leave, leaveNothing } from "./lib/left-files.mjs"

const CORPUS_DIR = "fixtures/generality"
const OUT_DIR = ".reports/tsl/census/generality"
const GATE_TSCONFIG = "tsconfig.ts-lean.json"
const LEAN_ROOT = "TsLeanGenerality"
/** The open failures, by task, of the unsound suite and of the suite of the false theorems. */
const EXPECTED_FAILURES = "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
const EXTRACT_TIMEOUT_MS = 600_000
const VERIFY_TIMEOUT_MS = 1_200_000

/**
 * `ts-lean verify --project` on one library (I/O; T-P6-33): its report rows,
 * TSIR manifest and printed `verify: TSL-C3` and `verify: realm reliances` lines, or `null` when it wrote no report (exit 2: the project is
 * refused, or no Lean toolchain). Exit 1 (a step failed) still has a report:
 * its rows say how far each declaration went.
 */
function verifyLibrary(repoRoot, name, project, scratch) {
  const dir = path.join(scratch, `${name}.verify`)
  const report = path.join(dir, "report.json")
  const cli = path.join(repoRoot, "packages/cli/src/main.ts")
  const run = spawnSync(process.execPath, ["--experimental-strip-types", cli, "verify", "--gate", "--root", repoRoot, "--project", project, "--workspace", path.join(dir, "workspace"), "--report", report], {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    timeout: VERIFY_TIMEOUT_MS,
  })
  requireResult(run, `${name}, verify`, NO_RESULT_EXIT, VERIFY_TIMEOUT_MS)
  const printed = (start) => (run.stdout ?? "").split("\n").find((l) => l.startsWith(start))
  const line = printed("verify: TSL-C3 (H-15)")
  if ((run.status !== 0 && run.status !== 1) || !fs.existsSync(report)) {
    const detail = (run.stderr ?? "").split("\n").find((l) => l.trim() !== "") ?? ""
    console.log(`  ${name}: verify exited ${run.status}, no report${detail === "" ? "" : `: ${detail.slice(0, 200)}`}`)
    return null
  }
  if (line !== undefined) console.log(`  ${name}: ${line}`)
  const { declarations } = JSON.parse(fs.readFileSync(report, "utf8"))
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "workspace", "tsir", "manifest.json"), "utf8"))
  return {
    manifest: { refused: manifest.refused.map((r) => ({ decl: r.decl })), typeSpans: manifest.typeSpans.map((t) => ({ decl: t.decl })) },
    declarations,
    // The TSL-C3 line the tool printed: the pure half holds it to the census's own count (H-15).
    printed: line ?? null,
    // Its line of the score, held to the levels of its own report (D-32).
    printedScore: printed("verify: TSL-C3 (D-32)") ?? null,
    // Its realm-reliance line, held to the census's own count likewise (T-P6-59).
    printedRealm: printed("verify: realm reliances") ?? null,
  }
}

/** The values of one library compared with Node (I/O; T-P6-314), or `null` when the comparison gave no result. */
function compareLibrary(repoRoot, name, project, scratch) {
  const out = path.join(scratch, `${name}.against-node.json`)
  const run = spawnSync(process.execPath, ["--experimental-strip-types", path.join(repoRoot, "scripts/tsl-census-against-node.mjs"), project, out], {
    cwd: repoRoot,
    encoding: "utf8",
    env: { ...process.env, TZ: "UTC" },
    maxBuffer: 64 * 1024 * 1024,
    timeout: VERIFY_TIMEOUT_MS,
  })
  requireResult(run, `${name}, compared with Node`, NO_RESULT_EXIT, VERIFY_TIMEOUT_MS)
  if (run.status === 0) return JSON.parse(fs.readFileSync(out, "utf8"))
  console.log(`  ${name}: the comparison with Node exited ${run.status}: ${(run.stderr ?? "").trim().slice(0, 400)}`)
  return null
}

/** The type input of one library (I/O): the raw gate `compilerOptions` and the `tsc --noEmit` error count under them. */
function typeInputOf(repoRoot, project) {
  const config = JSON.parse(fs.readFileSync(path.join(repoRoot, project), "utf8"))
  // The D-13 gate configs are self-contained: an `extends` would make the raw options lie.
  if (config.extends !== undefined) throw new Error(`tsl-census --corpus generality: ${project} uses extends; the type-input line reads the gate config's own compilerOptions`)
  const { program, args } = compilerRun({ for: "errors", tsconfig: project })
  const tsc = spawnSync(program, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  requireEnded(tsc, `${project}, tsc`)
  return { compilerOptions: config.compilerOptions ?? {}, tscErrors: tscErrorCount(`${tsc.stdout ?? ""}${tsc.stderr ?? ""}`, tsc.status, project) }
}

/** The files of `outcomes` that a `// @ts-check` of their own has checked, whatever `checkJs` says, by the rule of the front end (I/O). Their
 * paths begin at the folder of the tsconfig `project`, as `extract` prints them. */
export function checkedFilesOf(repoRoot, project, outcomes) {
  const files = [...new Set(outcomes.flatMap((o) => (typeof o.span?.file === "string" ? [o.span.file] : [])))].sort()
  return files.filter((file) => hasCheckPragma(fs.readFileSync(path.join(repoRoot, path.dirname(project), file), "utf8")))
}

/** What the translator makes of each declaration of the TSIR in `dir`; nothing where it refuses the project (TSL-E510/E511). Any other error,
 * one of the translator itself in a single declaration included (T-P6-464), is no result to count and ends the census. */
export function translationsOf(name, dir) {
  try {
    const golden = readTsirGoldens(dir)
    const translation = withoutDefects(leanCorpusTranslation(golden.manifest, golden.modules, { prefix: "", root: LEAN_ROOT }).translation)
    return [...translation.declarations.values()].map((d) =>
      d.status === "emitted" ? { id: d.id, kind: d.kind, status: "emitted" } : { id: d.id, kind: d.kind, status: "refused", code: d.code, detail: d.detail },
    )
  } catch (error) {
    if (!(error instanceof ProjectRefused)) throw error
    console.log(`  ${name}: translation failed: ${error.message.split("\n")[0]}`)
    return []
  }
}

/** Measure one library (I/O: the CLI child process and the in-process translator). */
async function measureLibrary(repoRoot, name, scratch) {
  const project = `${CORPUS_DIR}/${name}/${GATE_TSCONFIG}`
  const typeInput = typeInputOf(repoRoot, project)
  const outDir = path.join(scratch, name)
  const cli = path.join(repoRoot, "packages/cli/src/main.ts")
  const run = spawnSync(process.execPath, ["--experimental-strip-types", cli, "extract", "--project", project, "--json", "--out", outDir], {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 512 * 1024 * 1024,
    timeout: EXTRACT_TIMEOUT_MS,
  })
  requireResult(run, `${name}, extract`, NO_RESULT_EXIT, EXTRACT_TIMEOUT_MS)
  const stdout = run.stdout ?? ""
  const jsonEnd = stdout.lastIndexOf("\nextract: ")
  // Exit 0 (all extracted) and 1 (some refused) both print the JSON; anything
  // else is a refused project or a crashed worker: one STABLE marker in the
  // canonical row, the raw detail on stdout only.
  if ((run.status !== 0 && run.status !== 1) || jsonEnd < 0) {
    const detail = (run.stderr ?? "").split("\n").find((l) => l.trim() !== "") ?? ""
    console.log(`tsl-census --corpus generality: ${name}: extract exited ${run.status}${detail === "" ? "" : `: ${detail.slice(0, 200)}`}`)
    // A refused project prints its project errors as JSON (exit 2): their codes go to the type-input line.
    let projectErrors = []
    try {
      projectErrors = (JSON.parse(stdout).projectErrors ?? []).map((e) => ({ code: e.code }))
    } catch {
      projectErrors = []
    }
    return { name, project, problem: run.status === 2 ? "project refused by extract (exit 2)" : EXTRACTION_FAILED, outcomes: [], diagnostics: [], translation: null, typeInput, projectErrors }
  }
  const { outcomes, diagnostics } = JSON.parse(stdout.slice(0, jsonEnd))
  // T-P6-33: the end-to-end stages, for a scored library only (controls are never counted).
  const verify = GENERALITY_GROUPS.scored.includes(name) ? verifyLibrary(repoRoot, name, project, scratch) : null
  const againstNode = verify === null ? null : compareLibrary(repoRoot, name, project, scratch)
  console.log(`  ${name}: ${stdout.slice(jsonEnd + 1).trim()}`)
  // T-P6-59: the located realm reliances of this extraction (its own manifest, not verify's).
  const { realmReliances, classMembers = [], generics = [] } = JSON.parse(fs.readFileSync(path.join(outDir, "manifest.json"), "utf8"))
  const translation = translationsOf(name, outDir)
  return {
    name,
    project,
    problem: null,
    outcomes: outcomes.map((o) => ({ decl: o.decl, status: o.status, codes: o.codes, span: o.span })),
    diagnostics: diagnostics.map((d) => ({ code: d.code, category: d.category, message: d.message, span: d.span })),
    translation,
    realmReliances: realmReliances.map((r) => ({ decl: r.decl, assumption: r.assumption })),
    classMembers,
    generics,
    verify,
    againstNode,
    typeInput: { ...typeInput, checkedFiles: checkedFilesOf(repoRoot, project, outcomes) },
    projectErrors: [],
  }
}

/** The census files (path relative to the repository → bytes). */
export async function generalityCensusFiles(repoRoot) {
  const corpusDir = path.join(repoRoot, CORPUS_DIR)
  const names = fs.existsSync(corpusDir)
    ? fs.readdirSync(corpusDir).filter((n) => fs.existsSync(path.join(corpusDir, n, GATE_TSCONFIG))).sort()
    : []
  if (names.length === 0) return null
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "tsl-census-generality-"))
  try {
    const libraries = []
    for (const name of names) libraries.push(await measureLibrary(repoRoot, name, scratch))
    const census = generalityCensus({
      libraries,
      groups: GENERALITY_GROUPS,
      expectedFailures: JSON.parse(fs.readFileSync(path.join(repoRoot, EXPECTED_FAILURES), "utf8")),
      header: {
        corpusDir: CORPUS_DIR,
        tsconfig: GATE_TSCONFIG,
        leanRoot: LEAN_ROOT,
        extraction: "each library is one project through the CLI (ts-lean extract --json), as a user runs it; its TSIR is translated as one program for the translation counts and the gaps; a scored library is also run through ts-lean verify --project (extract, translate, lake build), whose report rows give TSL-C3 its end-to-end stages (H-15)",
      },
    })
    return {
      census,
      files: {
        [`${OUT_DIR}/census.json`]: JSON.stringify(census, null, 2) + "\n",
        [`${OUT_DIR}/report.md`]: renderGeneralityReport(census),
        [`${OUT_DIR}/against-node.md`]: renderAgainstNode(census),
        [`${OUT_DIR}/retired.md`]: renderRetiredReport(),
      },
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true })
  }
}

/** What the command prints of the score, of the older count and of each library. The plan is no input of the committed files, so the check of these
 * (`check`) does not read it, and says so before each number. */
export function censusLines(census, { repoRoot, check }) {
  const validity = scoreValidity(census.expectedFailures, check ? null : openFalseStatements(repoRoot))
  const s = census.summary
  const c3 = s.tslC3
  const lines = [`tsl-census --corpus generality: ${scoreLine(census, validity)}`]
  lines.push(`beside it, the older count: ${c3 === null ? "TSL-C3 (H-15) not measured end to end" : `TSL-C3 (H-15) ${c3.endToEnd}/${c3.declarations} declarations end to end (${(c3.rate * 100).toFixed(2)} %)`} across ${s.endToEndLibraries}/${s.libraries} scored libraries (pre-H-15 definition: ${(census.retired.extractionRate * 100).toFixed(2)} % at ${census.retired.commit}, retired.md)`)
  lines.push(againstNodeLine(census))
  const line = (l) => (l.problem !== null ? `  ${l.name}: ${l.problem}` : `  ${l.name}: ${l.score === null ? "" : `${shareText(l.score, validity)} at L3 or above; `}${l.tslC3 === null ? "not measured end to end" : `${l.tslC3.endToEnd}/${l.tslC3.declarations} end to end (${(l.tslC3.rate * 100).toFixed(2)} %)${l.verifyAgrees ? ", verify agrees" : ", VERIFY DISAGREES"}`}; realm-reliant ${realmRelianceFigure(l.realmReliance)}; ${l.extracted} extracted, ${l.typeOnly} type-only, ${l.reexport} re-exports, ${l.refused} refused; values translated ${l.translation?.values.emitted ?? 0}/${l.translation?.values.extracted ?? 0}`)
  lines.push(...census.libraries.map(line))
  lines.push(`controls (not scored): ${census.controls.uncheckedExtracted} declarations extracted from unchecked input (expected 0)`)
  lines.push(...census.controls.libraries.map(line))
  return lines
}

/** The CLI entry: writes the census (exit 0), or compares it (`check`: exit 0 fresh, 1 stale). */
export async function runGeneralityCensus({ repoRoot, check }) {
  let result
  try {
    result = await generalityCensusFiles(repoRoot)
  } catch (error) {
    if (!(error instanceof WorkerStopped)) throw error
    console.error(`tsl-census --corpus generality: stopped, no file written: ${error.message}`)
    return 1
  }
  if (result === null) {
    console.log(`tsl-census --corpus generality: no library with a ${GATE_TSCONFIG} under ${CORPUS_DIR}; skipping gracefully`)
    return 0
  }
  const { census, files } = result
  for (const text of censusLines(census, { repoRoot, check })) console.log(text)
  console.log("type input:")
  for (const t of census.typeInput) console.log(`  ${t.name} (${t.group}): strict family ${t.config.strictFamily}; noUncheckedIndexedAccess ${t.config.noUncheckedIndexedAccess ? "on" : "off"}, exactOptionalPropertyTypes ${t.config.exactOptionalPropertyTypes ? "on" : "off"}; tsc errors ${t.tscErrors}; project refusals ${JSON.stringify(t.projectRefusals)}; TSL-E100 ${JSON.stringify(t.anyByOrigin)}; TSL-E246 ${JSON.stringify(t.clauseE)}; unchecked extracted ${t.uncheckedExtracted}`)
  const violations = censusViolations(census)
  for (const v of violations) console.error(`tsl-census --corpus generality: ${v}`)
  const hard = violations.length === 0 ? 0 : 1
  console.log("top construct gaps:")
  for (const g of topConstructGaps(census)) console.log(`  #${g.rank} ${g.code} ${g.construct}: ${g.declarations} declarations in ${Object.keys(g.libraries).length} libraries`)
  if (check) {
    const { stale, exitCode } = censusCheck(files, (rel) => {
      const abs = path.join(repoRoot, rel)
      return fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : null
    })
    for (const rel of stale) {
      console.error(`tsl-census --corpus generality --check: ${rel} is stale (run node scripts/tsl-census.mjs --corpus generality)`)
      leave(repoRoot, "88-census-generality-fresh", rel, files[rel])
    }
    if (hard !== 0) leaveNothing(repoRoot, "88-census-generality-fresh")
    return exitCode !== 0 ? exitCode : hard
  }
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repoRoot, rel)), { recursive: true })
    fs.writeFileSync(path.join(repoRoot, rel), text)
    console.log(`wrote ${rel}`)
  }
  return hard
}
