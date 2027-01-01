import { join, resolve } from "node:path"
import type { ModuleSourceMap } from "@ts-lean/translate"
import { DEFAULT_LEAN_ROOT, leanRootProblem } from "@ts-lean/translate"
import { DEFECT_HELP, failingOnDefects } from "../pipeline/defects.ts"
import { CORPUS } from "../pipeline/layout.ts"
import { ProjectRefused, compareTree, formatDiagnostic, readTsirGoldens, writeLeanTree } from "../corpus.ts"
import { leanCorpusFiles } from "../pipeline/translation.ts"

/** `ts-lean translate` (T-P2-10, T-P2-43): TSIR → the Lean workspace.
 *
 * Reads TSIR goldens (a `manifest.json` in `tsir-goldens/1` layout plus one
 * module document per module: the committed corpus goldens, or the output of
 * `ts-lean extract --out`) through the strict decoder (EL-COMP-005 §8.2: the
 * manifest states the version; a version outside the accepted range or an
 * undeclared key is refused), translates every module the manifest names,
 * and writes `<Root>.lean` + `<Root>/**` (modules, source maps, externals,
 * shapes, DRT oracles) under `--out`, the root namespace `<Root>` being
 * `--namespace` (default `TsLeanCorpus`: the bytes the corpus gate,
 * `scripts/gen-corpus-lean.mjs --check`, compares). The `<Root>/` tree is the
 * translator's: a file it no longer produces is removed.
 *
 * Exit codes: 0 every declaration translated (written, or identical under
 * `--check`); 1 some declaration refused by the translator (files written,
 * refusals listed); 2 input refused (usage, unreadable or undecodable TSIR,
 * modules the layout cannot hold (TSL-E510), a foreign file in the tree);
 * 3 `--check` found a stale, missing or orphan file. */

export interface TranslateArgs {
  tsir: string
  out: string
  namespace: string
  check: boolean
  help: boolean
}

export function parseTranslateArgs(argv: readonly string[]): TranslateArgs | string {
  const args: TranslateArgs = { tsir: CORPUS.goldens, out: CORPUS.leanDir, namespace: DEFAULT_LEAN_ROOT, check: false, help: false }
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
    } else if (a === "--namespace") {
      const v = argv[++i]
      if (v === undefined) return "--namespace needs a Lean name"
      args.namespace = v
    } else if (a === "--check") args.check = true
    else if (a === "--help" || a === "-h") args.help = true
    else return `unknown option ${a}`
  }
  const problem = leanRootProblem(args.namespace)
  if (problem !== null) return `--namespace: ${problem}`
  return args
}

export const TRANSLATE_HELP = `ts-lean translate — write the Lean workspace from TSIR

Usage: ts-lean translate [--tsir <dir>] [--out <dir>] [--namespace <Root>] [--check]

Options:
  --tsir <dir>        TSIR goldens: manifest.json + module documents, e.g.
                      the output of ts-lean extract --out
                      (default: ${CORPUS.goldens})
  --out, -o <dir>     Lean source root receiving <Root>.lean and <Root>/**
                      (default: ${CORPUS.leanDir}). <Root>/ is the translator's: a file
                      it no longer produces is removed; a file it does not
                      generate there is refused (exit 2, nothing written)
  --namespace <Root>  Root namespace of the generated Lean (default
                      TsLeanCorpus, the repository corpus)
  --check             Write nothing; compare with the files under --out
  --help, -h          Show this help

Exit codes:
  0  every declaration translated (written, or identical under --check)
  1  some declarations refused by the translator (listed; files written)
  2  input refused (usage error, unreadable or undecodable TSIR, a module
     the generated layout cannot hold (TSL-E510), a foreign file under <Root>/)
  3  --check: a stale, missing or orphan file
${DEFECT_HELP}`

export const runTranslate = failingOnDefects(async (argv: readonly string[]): Promise<number> => {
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
  let files
  try {
    // Every module the manifest names (the corpus manifest names `apps/…`
    // only; an extracted project's names all of its modules).
    files = leanCorpusFiles(golden.manifest, golden.modules, { prefix: "", root: args.namespace })
  } catch (error) {
    if (!(error instanceof ProjectRefused)) throw error
    for (const d of error.diagnostics) console.log(formatDiagnostic(d))
    console.error(`translate: ${error.what}: ${error.diagnostics.length} module(s) cannot be laid out as Lean modules (${error.diagnostics[0]!.code})`)
    return 2
  }
  const maps = Object.entries(files)
    .filter(([rel]) => rel.endsWith(".sourcemap.json"))
    .map(([, text]) => JSON.parse(text) as ModuleSourceMap)
  const translated = maps.reduce((n, m) => n + m.entries.length, 0)
  const translatorRefused = maps.flatMap((m) => m.refused.filter((r) => r.reporter === "translator"))
  const frontRefused = maps.reduce((n, m) => n + m.refused.filter((r) => r.reporter === "front").length, 0)
  const out = resolve(args.out)
  let removed: readonly string[] = []
  if (args.check) {
    const diff = compareTree(out, files, [args.namespace])
    const problems = [
      ...diff.stale.map((p) => `stale: ${join(args.out, p)}`),
      ...diff.missing.map((p) => `missing: ${join(args.out, p)}`),
      ...diff.orphan.map((p) => `orphan: ${join(args.out, p)}`),
    ]
    for (const p of problems) console.error(`translate --check: ${p}`)
    if (problems.length > 0) return 3
  } else {
    try {
      removed = writeLeanTree(out, files, args.namespace).removed
    } catch (error) {
      console.error(`translate: ${error instanceof Error ? error.message : String(error)}`)
      return 2
    }
    for (const rel of removed) console.log(`translate: removed ${join(args.out, rel)} (no longer generated)`)
  }
  for (const r of translatorRefused) {
    const at = r.ts === null ? "" : `${r.ts.file}:${r.ts.line}:${r.ts.column}: `
    console.log(`${at}${r.codes.join(",")} ${r.tsirId}: refused by the translator`)
  }
  console.log(
    `translate: ${golden.modules.length} modules, ${translated} declarations translated, ${translatorRefused.length} refused by the translator, ${frontRefused} refused by the front end (not in TSIR); ${args.check ? "files identical" : `${Object.keys(files).length} files written under ${args.out}${removed.length === 0 ? "" : `, ${removed.length} removed`}`}`,
  )
  return translatorRefused.length > 0 ? 1 : 0
})

/** Canonical CLI entry point (see main.ts dispatcher). */
export const run = runTranslate
