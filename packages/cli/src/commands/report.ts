import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { DRT_REPORT_FORMAT } from "@ts-lean/drt/without-runner"
import { pushAll, toCanonicalJson } from "@ts-lean/tsir"
import { MAX_DOCUMENT_ARRAY, MAX_DOCUMENT_DEPTH, NOT_COMPARED_BOUNDARY, combineClaims, claimInvariants, excessiveDepth, leanReplayProblem, oversizedArray, unsupportedDocument } from "../claims.ts"
import { boundaryLines } from "../theorem-words.ts"
import { leanComparisonLines, translatorFailureLines, type ReplayedInLean, type TranslatorFailure } from "../lean-comparison.ts"
import type { LeanReplay } from "@ts-lean/smt"
import type { AnalyzeReportView, ClaimsDocument, ClaimsInputs, DrtReportView, TheoremBoundary, VerifyReportView } from "../claims.ts"

/** `ts-lean report` (T-CLAIM-05, D-08 Decisions 3, 6, 7, 8; EL-COMP-013 §7): the combined per-property claims
 * report. It reads the three evidence documents, judges every property of every declaration through `claims`
 * (this file produces no level), and writes the canonical `tsl-claims/1`.
 *
 * Exit codes: 0 the combined verdict is pass; 1 it is fail (the document is still written) or the report's own
 * self-check found a violation (an internal error: nothing is written); 2 usage, an unreadable input or a
 * document of the wrong format. */

/** `summary.translatorFailure` of an smt document, which no check of the document has seen: only one of the right form. */
function translatorFailureOf(smt: object): TranslatorFailure | undefined {
  const found = (smt as { readonly summary?: { readonly translatorFailure?: Partial<TranslatorFailure> } }).summary?.translatorFailure
  return typeof found?.message === "string" && Array.isArray(found.functions) ? { message: found.message, functions: found.functions.map(String) } : undefined
}

/** The rows of an smt document that were replayed. No check has seen them yet: a side that is not as `analyze` writes it was not compared. */
function replayedOf(rows: unknown): ReplayedInLean[] {
  return (Array.isArray(rows) ? (rows as readonly ((AnalyzeReportView["functions"][number] & { readonly lean?: LeanReplay }) | null)[]) : []).flatMap((r) => {
    if (r === null || r.lean === undefined) return []
    const problem = leanReplayProblem(r.lean)
    return [{ at: `${r.module} ${r.fn}`, lean: problem === undefined ? r.lean : { k: "skipped", reason: `what the document says of Lean cannot be read (${problem})` } }]
  })
}

export interface ReportArgs {
  verify: string
  smt: string
  drt: string
  divergences: string | null
  out: string
  help: boolean
}

export function parseReportArgs(argv: readonly string[]): ReportArgs | string {
  const args: ReportArgs = { verify: "", smt: "", drt: "", divergences: null, out: "", help: false }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]!
    if (a === "--help" || a === "-h") args.help = true
    else if (a === "--verify" || a === "--smt" || a === "--drt" || a === "--divergences" || a === "--out") {
      const v = argv[++i]
      if (v === undefined || v === "" || v.startsWith("--")) return `${a} needs a file path`
      if (a === "--verify") args.verify = v
      else if (a === "--smt") args.smt = v
      else if (a === "--drt") args.drt = v
      else if (a === "--divergences") args.divergences = v
      else args.out = v
    } else return `unknown argument ${a}`
  }
  if (!args.help) {
    for (const [flag, v] of [["--verify", args.verify], ["--smt", args.smt], ["--drt", args.drt], ["--out", args.out]] as const) {
      if (v === "") return `${flag} is required`
    }
  }
  return args
}

export const REPORT_HELP = `ts-lean report — the combined per-property claims report (tsl-claims/1)

Usage: ts-lean report --verify <tsl-report/1> --smt <smt-analyze/4> --drt <${DRT_REPORT_FORMAT}> [--divergences <file>] --out <file>

Judges, per declaration, the spec (BOUNDED(N) / REFUTED), the fidelity (TESTED(K, seed) / REFUTED), the theorems
(PROVEN) and the trust points (ASSUMED) from the three evidence documents, refuses evidence about another TSIR
(stale), flags contradictions and the fidelity-refuted boundary, embeds the evidence it judged and writes canonical
tsl-claims/1 (no timestamps: identical inputs give identical bytes).

Options:
  --verify <file>       tsl-report/1 (ts-lean verify --gate --report <file>)
  --smt <file>          smt-analyze/4 (ts-lean analyze --out <file>)
  --drt <file>          ${DRT_REPORT_FORMAT} (ts-lean drt --profile pr --out <dir>; the file is <dir>/pr.json)
  --divergences <file>  the DRT run's divergences.json (must be the one of the DRT report)
  --out <file>          where the combined report is written (required)
  --help, -h            Show this help

Exit codes: 0 the combined verdict is pass; 1 it is fail (the report is still written); 2 usage, an unreadable
input, an input of the wrong format, or an input nested deeper than 256 levels or with an array of more than 50000 elements.
Gate: node scripts/check-report-claims.mjs [<tsl-claims.json>] re-judges every level of the document (no argument:
builds the corpus's combined report first).`

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

class InputError extends Error {}

function readJson(flag: string, path: string): { readonly doc: unknown; readonly sha: string } {
  let text: string
  try {
    text = readFileSync(resolve(path), "utf8")
  } catch (e) {
    throw new InputError(`${flag} ${path}: cannot read: ${e instanceof Error ? e.message : String(e)}`)
  }
  let doc: unknown
  try {
    doc = JSON.parse(text)
  } catch {
    throw new InputError(`${flag} ${path}: not valid JSON`)
  }
  const deep = excessiveDepth(doc)
  if (deep !== undefined) throw new InputError(`${flag} ${path}: ${deep.path === "" ? "document" : deep.path} is nested deeper than ${MAX_DOCUMENT_DEPTH} levels (no evidence document is; not an output of ts-lean)`)
  const wide = oversizedArray(doc)
  if (wide !== undefined) throw new InputError(`${flag} ${path}: ${wide.path === "" ? "document" : wide.path} is an array of ${wide.length} elements, more than ${MAX_DOCUMENT_ARRAY} (no evidence document has one; not an output of ts-lean)`)
  return { doc, sha: sha256(text) }
}

const formatOf = (doc: unknown): unknown => (typeof doc === "object" && doc !== null ? ((doc as Record<string, unknown>).format ?? (doc as Record<string, unknown>).reportVersion) : undefined)

const REGENERATE = {
  "--verify": "ts-lean verify --gate --report <file>",
  "--smt": "ts-lean analyze --out <file>",
  "--drt": "ts-lean drt --profile pr --out <dir>",
} as const

function expectFormat(flag: keyof typeof REGENERATE, path: string, doc: unknown, want: string): void {
  if (formatOf(doc) === want) return
  const named = formatOf(doc)
  // a DRT report of another format already names its regeneration command (C08.9)
  const message = flag === "--drt" ? unsupportedDocument(named) : `${unsupportedDocument(named)} (regenerate the report: ${REGENERATE[flag]})`
  throw new InputError(`${flag} ${path}: ${message} (expected ${want})`)
}

/** The text summary: one line per level, then every reason the verdict failed. */
export function renderSummary(doc: ClaimsDocument): string[] {
  const lines = [`report: ${doc.declarations.length} declarations; ${doc.modules.length} TSIR modules`]
  for (const level of Object.keys(doc.summary) as (keyof ClaimsDocument["summary"])[]) lines.push(`report:   ${level}: ${doc.summary[level]}`)
  const alone = new Map(doc.declarations.flatMap((d) => d.theorems.filter((t) => t.headline.level === "PROVEN" && t.boundaries.includes(NOT_COMPARED_BOUNDARY)).map((t) => [t.name, t] as const))).size
  if (alone > 0) lines.push(`report: ${alone} PROVEN theorem(s) are about a function that was never compared with Node (boundary ${NOT_COMPARED_BOUNDARY}): they hold of the Lean model, which nothing checked against the TypeScript there`)
  // `not-compared` has the line above, which counts what is PROVEN.
  const theorems = new Map(doc.declarations.flatMap((d) => d.theorems.map((t) => [t.name, { name: t.name, boundaries: (t.boundaries as readonly TheoremBoundary[]).filter((b) => b !== NOT_COMPARED_BOUNDARY) }] as const)))
  pushAll(lines, boundaryLines("report", [...theorems.values()]))
  lines.push(`report: ${doc.contradictions.length} contradictions, ${doc.stale.length} stale evidence entries, ${doc.findings.length} replay findings`)
  for (const r of doc.verdictReasons) lines.push(`report: FAIL: ${r}`)
  lines.push(`report: verdict ${doc.verdict}`)
  return lines
}

/** `combine` is a test seam: the self-check below is only reachable with a combiner that returns a forged document. */
export async function runReport(argv: readonly string[], combine: typeof combineClaims = combineClaims): Promise<number> {
  const args = parseReportArgs(argv)
  if (typeof args === "string") {
    console.error(`report: ${args}`)
    console.error(REPORT_HELP)
    return 2
  }
  if (args.help) {
    console.log(REPORT_HELP)
    return 0
  }
  let doc: ClaimsDocument
  let inLean: readonly string[]
  try {
    const verify = readJson("--verify", args.verify)
    const smt = readJson("--smt", args.smt)
    const drt = readJson("--drt", args.drt)
    const div = args.divergences === null ? null : readJson("--divergences", args.divergences)
    expectFormat("--verify", args.verify, verify.doc, "tsl-report/1")
    expectFormat("--smt", args.smt, smt.doc, "smt-analyze/4")
    expectFormat("--drt", args.drt, drt.doc, DRT_REPORT_FORMAT)
    const v = verify.doc as VerifyReportView
    const s = smt.doc as AnalyzeReportView
    const d = drt.doc as DrtReportView & { readonly functions: readonly unknown[]; readonly verdict?: string }
    const inputs: ClaimsInputs = {
      verify: { format: v.format, sha256: verify.sha, verdict: String(v.verdict) },
      smt: { format: s.reportVersion, sha256: smt.sha, modules: Array.isArray(s.modules) ? s.modules : [] },
      drt: { format: d.format, sha256: drt.sha, profile: String(d.profile), seed: d.seed, verdict: String(d.verdict), modules: Array.isArray(d.modules) ? d.modules : [] },
      divergences: div === null ? null : { sha256: div.sha },
    }
    inLean = [
      ...leanComparisonLines("report", replayedOf(s.functions)),
      ...translatorFailureLines("report", translatorFailureOf(s)),
    ]
    doc = combine(v, s, d, div === null ? null : div.doc, inputs)
  } catch (e) {
    if (e instanceof InputError) {
      console.error(`report: ${e.message}`)
      return 2
    }
    throw e
  }
  const violations = claimInvariants(doc)
  if (violations.length > 0) {
    console.error("report: internal error: the combined report violates its own invariants; nothing written")
    for (const v of violations) console.error(`report:   ${v}`)
    return 1
  }
  // Before the verdict, which does not depend on it: what the `--smt` run left out is in no level (T-RUN-03).
  const summary = renderSummary(doc)
  for (const line of [...summary.slice(0, -1), ...inLean, ...summary.slice(-1)]) console.log(line)
  try {
    mkdirSync(dirname(resolve(args.out)), { recursive: true })
    writeFileSync(resolve(args.out), toCanonicalJson(doc))
  } catch (e) {
    console.error(`report: THE REPORT WAS NOT WRITTEN to ${args.out}: ${e instanceof Error ? e.message : String(e)}. The lines above are all there is of this run`)
    return 1
  }
  console.log(`report: written to ${args.out}`)
  return doc.verdict === "pass" ? 0 : 1
}

export const run = runReport
