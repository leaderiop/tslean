import type { Diagnostic as TsirDiagnostic } from "@ts-lean/tsir"
import { extractProgram } from "@ts-lean/front"
import { writeProgram } from "@ts-lean/front/write.ts"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

/** Exit codes (part of the BDD contract):
 * 0 — all declarations extracted; 1 — some refused; 2 — project refused. */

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
  --out, -o <dir>            Output directory for TSIR JSON (default: tsir/)
  --json                     Print located diagnostics as JSON
  --help, -h                 Show this help

Exit codes:
  0  all declarations extracted
  1  some declarations refused
  2  project refused (ill-typed or bad options)`

export async function runExtract(argv: readonly string[]): Promise<number> {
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

  const tsconfigAbs = resolve(args.project)
  const repoRoot = dirname(tsconfigAbs)
  // front stores the raw path in `project.tsconfig`, which must be relative
  const prefix = repoRoot.endsWith("/") ? repoRoot : `${repoRoot}/`
  const tsconfigPath = tsconfigAbs.startsWith(prefix) ? tsconfigAbs.slice(prefix.length) : tsconfigAbs
  const outDir = args.out !== undefined ? resolve(args.out) : join(repoRoot, "tsir")

  let result
  try {
    result = await extractProgram(tsconfigPath, { repoRoot })
  } catch (error) {
    console.error(`extract: project refused: ${error instanceof Error ? error.message : String(error)}`)
    return 2
  }

  writeProgram(result.program, outDir)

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
  console.log(`extract: ${total} declarations, ${extracted} extracted, ${refused} refused, ${diagnostics.length} error diagnostics`)

  if (refused > 0) return 1
  return 0
}

/** Canonical CLI entry point (see main.ts dispatcher). */
export const run = runExtract
