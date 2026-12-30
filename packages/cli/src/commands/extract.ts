import type { Diagnostic as TsirDiagnostic } from "@ts-lean/tsir"
import { moduleFileName, writeProgram } from "@ts-lean/front/write.ts"
import { unlinkSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { PROGRAM_INDEX, ProjectRefused, formatDiagnostic, staleTsirFiles, tsirGoldenFiles } from "../corpus.ts"
import { NO_RESULT_EXIT, NO_RESULT_HELP, NoResult, noResultLine } from "../pipeline/defects.ts"
import { extractTypeValid } from "../pipeline/extract.ts"
import { projectLayout } from "../pipeline/layout.ts"

/** Exit codes (part of the BDD contract, REQ-EL-011):
 * 0 — all declarations extracted; 1 — some refused, or an internal error
 * (`ts-lean internal error: <message>` on stderr, nothing written, T-P6-34);
 * 2 — project refused (an error-category TypeScript diagnostic, TSL-E001;
 * `strict` missing, TSL-E002; two modules in one TSIR document, TSL-E510), or
 * an output directory holding files extract did not write; nothing written;
 * 5 — no result: the TypeScript process was ended; nothing written (T-P6-578).
 *
 * `--out` receives one canonical module document per module,
 * `program.tsir.json` (the program index) and `manifest.json`, the
 * `tsir-goldens/1` manifest (T-P2-43: front refusals, type statement spans,
 * error diagnostics, realm reliances, the scope: every module of the
 * project), so `ts-lean translate --tsir <out>` reads it like the corpus
 * goldens. A module document of an earlier run the manifest no longer names
 * is removed. */

export interface ExtractArgs {
  project: string
  out?: string
  json: boolean
  help: boolean
}

export function parseExtractArgs(argv: readonly string[]): ExtractArgs {
  const args: ExtractArgs = { project: "", json: false, help: false }
  let i = 0
  while (i < argv.length) {
    const a = argv[i]!
    if (a === "--project" || a === "-p") {
      args.project = argv[++i] ?? ""
    } else if (a === "--out" || a === "-o") {
      const value = argv[++i]
      if (value !== undefined) args.out = value
    } else if (a === "--json") {
      args.json = true
    } else if (a === "--help" || a === "-h") {
      args.help = true
    }
    i++
  }
  return args
}

export const EXTRACT_HELP = `ts-lean extract — extract a TypeScript project to TSIR

Usage: ts-lean extract --project <tsconfig> [--out dir] [--json]

Options:
  --project, -p <tsconfig>   Path to the project's tsconfig.json (required)
  --out, -o <dir>            Output directory for TSIR JSON: one document per
                             module, program.tsir.json and manifest.json
                             (tsir-goldens/1, read by ts-lean translate --tsir)
                             (default: tsir/ next to the tsconfig)
  --json                     Print located diagnostics as JSON
  --help, -h                 Show this help

Exit codes:
  0  all declarations extracted
  1  some declarations refused, or an internal error (ts-lean internal error:
     <message> on stderr; nothing written)
  2  project refused (ill-typed: TSL-E001; strict missing: TSL-E002;
     bad options), with the located diagnostics; nothing written
${NO_RESULT_HELP}`

/** What `runExtract` takes from outside: the type-valid extractor of the run. Default: the pipeline's
 * {@link extractTypeValid}. A test seam: it lets a test make the extraction fail or return a forged result without a
 * module mock, which the shared module cache of an `isolate: false` worker would not reliably apply (T-P6-39). */
export interface ExtractDeps {
  readonly extract?: typeof extractTypeValid
}

export async function runExtract(argv: readonly string[], deps: ExtractDeps = {}): Promise<number> {
  const args = parseExtractArgs(argv)
  if (args.help) {
    console.log(EXTRACT_HELP)
    return 0
  }
  if (args.project === "") {
    console.error("error: --project <tsconfig> is required")
    console.error(EXTRACT_HELP)
    return 2
  }

  const { dir: repoRoot, tsconfig: tsconfigPath } = projectLayout(args.project)
  const outDir = args.out !== undefined ? resolve(args.out) : join(repoRoot, "tsir")

  let result
  let manifest
  try {
    result = await (deps.extract ?? extractTypeValid)(tsconfigPath, repoRoot)
    manifest = tsirGoldenFiles(result, { prefix: "", source: tsconfigPath, scope: "." }).files["manifest.json"]!
  } catch (error) {
    if (error instanceof ProjectRefused) {
      if (args.json) console.log(JSON.stringify({ projectErrors: error.diagnostics }, null, 2))
      else for (const d of error.diagnostics) console.log(formatDiagnostic(d))
      console.error(`extract: ${error.what}: ${error.diagnostics.length} error diagnostic(s); nothing written`)
      return 2
    }
    if (error instanceof NoResult) {
      console.error(noResultLine(error))
      return NO_RESULT_EXIT
    }
    // Anything else is a defect of ts-lean, not of the project: an internal error (exit 1, nothing written), the
    // convention of `analyze` and `claims` (spec 010 §7), so a crash is never counted as an honest refusal (T-P6-34).
    console.error(`ts-lean internal error: ${error instanceof Error ? error.message : String(error)}`)
    return 1
  }

  // A module document of an earlier run that this program no longer has
  // would make the directory disagree with its manifest; only files extract
  // writes are removed or overwritten (`staleTsirFiles` refuses otherwise).
  const current = new Set([PROGRAM_INDEX, ...result.program.modules.map((m) => moduleFileName(m.path))])
  let stale
  try {
    stale = staleTsirFiles(outDir, current)
  } catch (error) {
    console.error(`extract: ${error instanceof Error ? error.message : String(error)}`)
    return 2
  }
  writeProgram(result.program, outDir)
  writeFileSync(join(outDir, "manifest.json"), manifest, "utf8")
  for (const f of stale) unlinkSync(join(outDir, f))

  const extracted = result.outcomes.filter((o) => o.status === "extracted").length
  const refused = result.outcomes.filter((o) => o.status === "refused").length
  const diagnostics: readonly TsirDiagnostic[] = result.program.diagnostics

  if (args.json) {
    console.log(JSON.stringify({ outcomes: result.outcomes, diagnostics }, null, 2))
  } else {
    for (const d of diagnostics) {
      console.log(`${d.span.file}:${d.span.line}:${d.span.column}: ${d.code} ${d.message}`)
    }
  }

  const total = result.outcomes.length
  console.log(`extract: ${total} declarations, ${extracted} extracted, ${refused} refused, ${diagnostics.filter((d) => d.category === "error").length} error diagnostics`)

  if (refused > 0) return 1
  return 0
}

/** Canonical CLI entry point (see main.ts dispatcher). */
export const run = runExtract
