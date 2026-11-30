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
 * The measurements go to the pure `scripts/lib/census-generality.mjs`, which
 * writes `.reports/tsl/census/generality/census.json` (canonical, no clock and
 * no absolute path: byte-identical across runs) and `report.md` (rendered from
 * the JSON alone). `--check` writes nothing and exits 1 when either is stale.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { generalityCensus, renderGeneralityReport, topConstructGaps } from "./lib/census-generality.mjs"

const CORPUS_DIR = "fixtures/generality"
const OUT_DIR = ".reports/tsl/census/generality"
const GATE_TSCONFIG = "tsconfig.ts-lean.json"
const LEAN_ROOT = "TsLeanGenerality"
const EXTRACT_TIMEOUT_MS = 600_000

/** Measure one library (I/O: the CLI child process and the in-process translator). */
async function measureLibrary(repoRoot, name, scratch) {
  const project = `${CORPUS_DIR}/${name}/${GATE_TSCONFIG}`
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
    return { name, project, problem: run.status === 2 ? "project refused by extract (exit 2)" : "extraction failed", outcomes: [], diagnostics: [], translation: null }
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
  console.log(`tsl-census --corpus generality: TSL-C3 ${s.extracted}/${s.declarations} declarations extract (${(s.extractionRate * 100).toFixed(2)} %) across ${s.measured}/${s.libraries} libraries`)
  for (const l of census.libraries) {
    if (l.problem !== null) console.log(`  ${l.name}: ${l.problem}`)
    else console.log(`  ${l.name}: ${l.extracted}/${l.declarations} extracted (${(l.extractionRate * 100).toFixed(2)} %), ${l.refused} refused; values translated ${l.translation?.values.emitted ?? 0}/${l.translation?.values.extracted ?? 0}`)
  }
  console.log("top construct gaps:")
  for (const g of topConstructGaps(census)) console.log(`  #${g.rank} ${g.code} ${g.construct}: ${g.declarations} declarations in ${Object.keys(g.libraries).length} libraries`)
  if (check) {
    const stale = Object.entries(files).filter(([rel, text]) => {
      const abs = path.join(repoRoot, rel)
      return !fs.existsSync(abs) || fs.readFileSync(abs, "utf8") !== text
    })
    for (const [rel] of stale) console.error(`tsl-census --corpus generality --check: ${rel} is stale (run node scripts/tsl-census.mjs --corpus generality)`)
    return stale.length === 0 ? 0 : 1
  }
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repoRoot, rel)), { recursive: true })
    fs.writeFileSync(path.join(repoRoot, rel), text)
    console.log(`wrote ${rel}`)
  }
  return 0
}
