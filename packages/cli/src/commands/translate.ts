import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import type { ModuleSourceMap } from "@ts-lean/translate"
import { compareTree, leanCorpusFiles, readTsirGoldens } from "../corpus.ts"

/** `ts-lean translate` (T-P2-10): TSIR → the Lean workspace.
 *
 * Reads committed TSIR goldens (a `manifest.json` in `tsir-goldens/1`
 * layout plus one module document per module) through the strict decoder
 * (EL-COMP-005 §8.2: the manifest states the version; a version outside the
 * accepted range or an undeclared key is refused), translates every module,
 * and writes `TsLeanCorpus.lean` + `TsLeanCorpus/**` (modules, source maps,
 * externals, shapes, DRT oracles) under `--out`. The bytes are the ones the
 * corpus gate (`scripts/gen-corpus-lean.mjs --check`) compares.
 *
 * Exit codes: 0 every declaration translated (written, or identical under
 * `--check`); 1 some declaration refused by the translator (files written,
 * refusals listed); 2 input refused (usage, unreadable or undecodable TSIR);
 * 3 `--check` found a stale, missing or orphan file. */

export interface TranslateArgs {
  tsir: string
  out: string
  check: boolean
  help: boolean
}

export function parseTranslateArgs(argv: readonly string[]): TranslateArgs | string {
  const args: TranslateArgs = { tsir: "fixtures/golden/tsir", out: "lean", check: false, help: false }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]!
    if (a === "--tsir") {
      const v = argv[++i]
      if (v === undefined) return "--tsir needs a directory"
      args.tsir = v
    } else if (a === "--out" || a === "-o") {
      const v = argv[++i]
      if (v === undefined) return "--out needs a directory"
      args.out = v
    } else if (a === "--check") args.check = true
    else if (a === "--help" || a === "-h") args.help = true
    else return `unknown option ${a}`
  }
  return args
}

export const TRANSLATE_HELP = `ts-lean translate — write the Lean workspace from TSIR

Usage: ts-lean translate [--tsir <dir>] [--out <dir>] [--check]

Options:
  --tsir <dir>     TSIR goldens: manifest.json + module documents
                   (default: fixtures/golden/tsir)
  --out, -o <dir>  Lean source root receiving TsLeanCorpus.lean and
                   TsLeanCorpus/** (default: lean)
  --check          Write nothing; compare with the files under --out
  --help, -h       Show this help

Exit codes:
  0  every declaration translated (written, or identical under --check)
  1  some declarations refused by the translator (listed; files written)
  2  input refused (usage error, unreadable or undecodable TSIR)
  3  --check: a stale, missing or orphan file`

export async function runTranslate(argv: readonly string[]): Promise<number> {
  const args = parseTranslateArgs(argv)
  if (typeof args === "string") {
    console.error(`error: ${args}`)
    console.error(TRANSLATE_HELP)
    return 2
  }
  if (args.help) {
    console.log(TRANSLATE_HELP)
    return 0
  }
  let golden
  try {
    golden = readTsirGoldens(resolve(args.tsir))
  } catch (error) {
    console.error(`translate: TSIR refused: ${error instanceof Error ? error.message : String(error)}`)
    return 2
  }
  const files = leanCorpusFiles(golden.manifest, golden.modules)
  const maps = Object.entries(files)
    .filter(([rel]) => rel.endsWith(".sourcemap.json"))
    .map(([, text]) => JSON.parse(text) as ModuleSourceMap)
  const translated = maps.reduce((n, m) => n + m.entries.length, 0)
  const translatorRefused = maps.flatMap((m) => m.refused.filter((r) => r.reporter === "translator"))
  const frontRefused = maps.reduce((n, m) => n + m.refused.filter((r) => r.reporter === "front").length, 0)
  const out = resolve(args.out)
  if (args.check) {
    const diff = compareTree(out, files, ["TsLeanCorpus"])
    const problems = [
      ...diff.stale.map((p) => `stale: ${join(args.out, p)}`),
      ...diff.missing.map((p) => `missing: ${join(args.out, p)}`),
      ...diff.orphan.map((p) => `orphan: ${join(args.out, p)}`),
    ]
    for (const p of problems) console.error(`translate --check: ${p}`)
    if (problems.length > 0) return 3
  } else {
    for (const [rel, content] of Object.entries(files)) {
      const p = join(out, rel)
      mkdirSync(dirname(p), { recursive: true })
      writeFileSync(p, content, "utf8")
    }
  }
  for (const r of translatorRefused) {
    const at = r.ts === null ? "" : `${r.ts.file}:${r.ts.line}:${r.ts.column}: `
    console.log(`${at}${r.codes.join(",")} ${r.tsirId}: refused by the translator`)
  }
  console.log(
    `translate: ${golden.modules.length} modules, ${translated} declarations translated, ${translatorRefused.length} refused by the translator, ${frontRefused} refused by the front end (not in TSIR); ${args.check ? "files identical" : `${Object.keys(files).length} files written under ${args.out}`}`,
  )
  return translatorRefused.length > 0 ? 1 : 0
}

/** Canonical CLI entry point (see main.ts dispatcher). */
export const run = runTranslate
