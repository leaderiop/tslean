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
 *      one process per library).
 * The measurements go to the pure `scripts/lib/census-generality.mjs`, which
 * splits them by `GENERALITY_GROUPS` (scored vs controls, D-13 §7) and
 * writes `.reports/tsl/census/generality/census.json` (canonical, no clock and
 * no absolute path: byte-identical across runs), `report.md` (rendered from
 * the JSON alone) and `retired.md` (the frozen rows of the retired libraries).
 * `--check` writes nothing and exits 1 when any is stale. Both modes exit 1
 * when a hard check of the census fails (`censusViolations`: a control
 * extracted a declaration from unchecked input, or the vendored trees and the
 * groups disagree).
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { GENERALITY_GROUPS, censusCheck, censusViolations, generalityCensus, renderGeneralityReport, renderRetiredReport, topConstructGaps } from "./lib/census-generality.mjs"

const CORPUS_DIR = "fixtures/generality"
const OUT_DIR = ".reports/tsl/census/generality"
const GATE_TSCONFIG = "tsconfig.ts-lean.json"
const LEAN_ROOT = "TsLeanGenerality"
const EXTRACT_TIMEOUT_MS = 600_000

/** The type input of one library (I/O): the raw gate `compilerOptions` and the `tsc --noEmit` error count under them. */
function typeInputOf(repoRoot, project) {
  const config = JSON.parse(fs.readFileSync(path.join(repoRoot, project), "utf8"))
  // The D-13 gate configs are self-contained: an `extends` would make the raw options lie.
  if (config.extends !== undefined) throw new Error(`tsl-census --corpus generality: ${project} uses extends; the type-input line reads the gate config's own compilerOptions`)
  const tsc = spawnSync(path.join(repoRoot, "node_modules", ".bin", "tsc"), ["-p", project, "--noEmit", "--pretty", "false"], { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  if (tsc.error !== undefined) throw tsc.error
  const tscErrors = `${tsc.stdout ?? ""}${tsc.stderr ?? ""}`.split("\n").filter((l) => /\berror TS\d+:/.test(l)).length
  if (tsc.status !== 0 && tscErrors === 0) throw new Error(`tsl-census --corpus generality: tsc -p ${project} exited ${tsc.status ?? tsc.signal} without a parseable error`)
  return { compilerOptions: config.compilerOptions ?? {}, tscErrors }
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
  const stdout = run.stdout ?? ""
  const jsonEnd = stdout.lastIndexOf("\nextract: ")
  // Exit 0 (all extracted) and 1 (some refused) both print the JSON; anything
  // else is a refused project or a crashed worker: one STABLE marker in the
  // canonical row, the raw detail on stdout only.
  if ((run.status !== 0 && run.status !== 1) || jsonEnd < 0) {
    const detail = `${run.error ?? ""}${run.stderr ?? ""}`.split("\n").find((l) => l.trim() !== "") ?? ""
    console.log(`tsl-census --corpus generality: ${name}: extract exited ${run.status ?? run.signal}${detail === "" ? "" : `: ${detail.slice(0, 200)}`}`)
    // A refused project prints its project errors as JSON (exit 2): their codes go to the type-input line.
    let projectErrors = []
    try {
      projectErrors = (JSON.parse(stdout).projectErrors ?? []).map((e) => ({ code: e.code }))
    } catch {
      projectErrors = []
    }
    return { name, project, problem: run.status === 2 ? "project refused by extract (exit 2)" : "extraction failed", outcomes: [], diagnostics: [], translation: null, typeInput, projectErrors }
  }
  const { outcomes, diagnostics } = JSON.parse(stdout.slice(0, jsonEnd))
  console.log(`  ${name}: ${stdout.slice(jsonEnd + 1).trim()}`)
  const { readTsirGoldens, leanCorpusTranslation } = await import(`file://${path.join(repoRoot, "packages/cli/src/corpus.ts")}`)
  let translation = null
  try {
    const golden = readTsirGoldens(outDir)
    const { translation: t } = leanCorpusTranslation(golden.manifest, golden.modules, { prefix: "", root: LEAN_ROOT })
    translation = [...t.declarations.values()].map((d) =>
      d.status === "emitted" ? { id: d.id, kind: d.kind, status: "emitted" } : { id: d.id, kind: d.kind, status: "refused", code: d.code, detail: d.detail },
    )
    if (t.projectRefusals.length > 0) {
      console.log(`  ${name}: the translator refused the project: ${t.projectRefusals.map((r) => `${r.code} ${r.module}`).join(", ")}`)
    }
  } catch (error) {
    // A project-level translator refusal (TSL-E510/E511) throws ProjectRefused: nothing translated.
    console.log(`  ${name}: translation failed: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`)
    translation = []
  }
  return {
    name,
    project,
    problem: null,
    outcomes: outcomes.map((o) => ({ decl: o.decl, status: o.status, codes: o.codes, span: o.span })),
    diagnostics: diagnostics.map((d) => ({ code: d.code, category: d.category, message: d.message, span: d.span })),
    translation,
    typeInput,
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
      header: {
        corpusDir: CORPUS_DIR,
        tsconfig: GATE_TSCONFIG,
        leanRoot: LEAN_ROOT,
        extraction: "each library is one project through the CLI (ts-lean extract --json), as a user runs it; its TSIR is translated as one program (no Lean build)",
      },
    })
    return {
      census,
      files: {
        [`${OUT_DIR}/census.json`]: JSON.stringify(census, null, 2) + "\n",
        [`${OUT_DIR}/report.md`]: renderGeneralityReport(census),
        [`${OUT_DIR}/retired.md`]: renderRetiredReport(),
      },
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true })
  }
}

/** The CLI entry: writes the census (exit 0), or compares it (`check`: exit 0 fresh, 1 stale). */
export async function runGeneralityCensus({ repoRoot, check }) {
  const result = await generalityCensusFiles(repoRoot)
  if (result === null) {
    console.log(`tsl-census --corpus generality: no library with a ${GATE_TSCONFIG} under ${CORPUS_DIR}; skipping gracefully`)
    return 0
  }
  const { census, files } = result
  const s = census.summary
  console.log(`tsl-census --corpus generality: TSL-C3 ${s.extracted}/${s.declarations} declarations extract (${(s.extractionRate * 100).toFixed(2)} %) across ${s.measured}/${s.libraries} scored libraries (was ${(census.retired.extractionRate * 100).toFixed(2)} % at ${census.retired.commit}, retired.md)`)
  const line = (l) => (l.problem !== null ? `  ${l.name}: ${l.problem}` : `  ${l.name}: ${l.extracted}/${l.declarations} extracted (${(l.extractionRate * 100).toFixed(2)} %), ${l.refused} refused; values translated ${l.translation?.values.emitted ?? 0}/${l.translation?.values.extracted ?? 0}`)
  for (const l of census.libraries) console.log(line(l))
  console.log(`controls (not scored): ${census.controls.uncheckedExtracted} declarations extracted from unchecked input (expected 0)`)
  for (const l of census.controls.libraries) console.log(line(l))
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
    for (const rel of stale) console.error(`tsl-census --corpus generality --check: ${rel} is stale (run node scripts/tsl-census.mjs --corpus generality)`)
    return exitCode !== 0 ? exitCode : hard
  }
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repoRoot, rel)), { recursive: true })
    fs.writeFileSync(path.join(repoRoot, rel), text)
    console.log(`wrote ${rel}`)
  }
  return hard
}
