import { minOf, pushAll } from "@ts-lean/tsir"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { BOUNDARY_ENTRIES, DECLARED_TYPES_ID, familyOf, INSTALLED_EFFECT_ID, isModuleWide, isOfTheProgram, namedBy, PROOF_BUILD_ID, UNREAD_DEBUGGER_ID } from "../assumption-families.ts"
import type { LimitId } from "../assumption-families.ts"
import { NUMBERS_HELD, modelStops, stopsProblems, stopsText } from "../model-stops.ts"
import type { ModelFault, ModelStop } from "../model-stops.ts"
import type { ModuleSourceMap, SourceMapEntry, SourceOperation } from "@ts-lean/translate"
import type { DeclId, SourceSpan, TsirModule, TsirVisitor } from "@ts-lean/tsir"
import { SCHEMA_VERSION, idModule, idName, moduleHash, toCanonicalJson, walkExpr, walkStmts } from "@ts-lean/tsir"
import { leanRootProblem, reachedDeclarations } from "@ts-lean/translate"
import type { GoldenManifest } from "../corpus.ts"
import { CLAIM_LEVEL_DEFINITIONS, FIDELITY_REFUTED_BOUNDARY, INPUT_DOMAIN_KIND, MODEL_FAULT_BOUNDARY, NOT_COMPARED_BOUNDARY, PROOF_BUILD_ASSUMPTION, STOP_UNSEEN_BOUNDARY, claimInvariants, namesOf, notPassed, judgeAssumption, judgeFidelity, judgeInputDomain, comparedThrough, judgeTheorem, readDrt, testedDeclarations } from "../claims.ts"
import type { InputDomainEvidence, Judgement, TheoremBoundary } from "../claims.ts"
import { CALLERS_ID, CALLERS_KIND, CALLERS_STATEMENT, callerInputs } from "../caller-inputs.ts"
import type { CallerInput, CallerState } from "../caller-inputs.ts"
import { levelCounts, levelLines, levelsOf, type DeclarationLevel } from "../levels.ts"
import { comparisonProblems, comparisonText, comparisonsOf, refutedUnder } from "../node-comparison.ts"
import type { NodeComparison } from "../node-comparison.ts"
import { DRT_REPORT_FORMAT } from "@ts-lean/drt/without-runner"
import { LeanToolchainError, LeanToolchainMismatch, LeanToolchainMissing, checkToolchainVersionAsync, readLakefile, settleKeptLibrary, toolchainHint } from "../lean/index.ts"
import type { LeanToolchain } from "../lean/index.ts"
import type { Introspection, IntrospectedTheorem, TheoremInput } from "../lean/judge.ts"
import { DEFECT_EXIT, DEFECT_HELP, NO_RESULT_HELP, NoResult, failingOnDefects, unexpected } from "../pipeline/defects.ts"
import { CORPUS, PROJECT_LEAN_ROOT, projectLayout } from "../pipeline/layout.ts"
import type { ProjectLayout } from "../pipeline/layout.ts"
import { byString, declarationsBehind, indexMaps, namedExactly, relative, toPosix, tsPath, typesByShape } from "../pipeline/locate.ts"
import type { SourceIndex } from "../pipeline/locate.ts"
import type { ModuleBuild } from "../pipeline/module-builds.ts"
import type { Location, Only, ReportFailure, StepName, StepStatus } from "../pipeline/steps.ts"
import { corpusTarget, projectTarget } from "../pipeline/target.ts"
import type { VerifyTarget } from "../pipeline/target.ts"
import { ORACLE_BUILD_TIMEOUT_SECONDS, boundedToolchain, parseOracleBuildTimeout } from "../pipeline/drt-corpus.ts"
import { defaultRepositoryRoot, installInterruptCleanup } from "../pipeline/oracle-build.ts"
import type { InterruptGuard } from "../pipeline/oracle-build.ts"
import { storeFolder, usedStore } from "../lean/walled-build.ts"
import { keyOrders } from "../key-order.ts"
import type { KeyOrder } from "../key-order.ts"
import { evidenceIn, lakeCallProblem, runVerifyPipeline } from "../pipeline/verify.ts"
import type { VerifyEvidence } from "../pipeline/verify.ts"
import { assumptionsText, boundariesText, BOUNDARY_WORDS, boundaryLines, functionInputsText, givenText, keyOrderText, mergedLines, neverLines, oneLine, runText } from "../theorem-words.ts"
import type { AssumptionKind } from "../theorem-words.ts"
import { realmReliance, realmRelianceLine, reportDeclarations, restsOnKeyedReads, runningScore, runningScoreLine, scoreValidity, tslC3, tslC3Line } from "../tsl-c3.ts"
import type { RealmReliance, TslC3 } from "../tsl-c3.ts"

/** `ts-lean verify` (T-P2-10): extract → translate → `lake build` → the
 * axiom audit → theorem status, written as a `tsl-report/1` document
 * (EL-COMP-013) plus a text summary.
 *
 * The report never overstates. Per declaration it states what happened at
 * every stage (extracted or refused with codes, translated or refused by the
 * translator, built), and lists only theorems that exist in the BUILT proof
 * library, with the axioms the kernel reports; a theorem is PROVEN only when
 * the kernel REPLAYED it and everything it depends on outside the Lean
 * toolchain (a declaration added with `debug.skipKernelTC` is in the built
 * environment with no axiom to show for it) and those axioms are within
 * {propext, Classical.choice, Quot.sound}. Each
 * theorem names what it rests on: its external hypotheses (what its statement
 * assumes of an opaque constant, wherever it does), its premises, and the assumption-register
 * entries of every corpus declaration its statement reaches (realm
 * assumptions, realm-assumption-6 reliances, `//@ exact` boundaries and other
 * trust points, fixture deviations), and the model-fault boundary.
 *
 * Every step runs; a step that cannot run (its input failed) is recorded as
 * `skipped`, and the verdict is `pass` only when every step passed. Exit
 * codes: 0 pass; 1 a step failed or was skipped; 2 usage error, or the
 * project was refused before anything could be checked; 4 and 5 no verdict
 * (`defects.ts`). An error that nobody expected is one of those two, never 1,
 * and no report of an earlier run is left, except by a usage error.
 *
 * Every `lake` call is bounded (T-RUN-13: `--lake-timeout`, else
 * `TSL_LAKE_TIMEOUT`, else {@link LAKE_TIMEOUT_SECONDS}): a build that
 * outlives it is killed and is a failed build step; a version check that
 * does is the missing-toolchain exit 2. The version check and the builds wait
 * on `lake` without blocking the event loop, so SIGINT and SIGTERM are
 * handled while they run: the lake is killed, the generated workspace the run
 * created is removed, no report is written and the process ends with the
 * signal. The kernel audit and the theorem introspection (`lake env lean`)
 * block the event loop; a signal that arrives during one is handled as soon
 * as it returns (when lake finishes, at the latest at the bound), because the
 * pipeline yields to the event loop after each, and the run then ends the
 * same way. */

export const REPORT_FORMAT = "tsl-report/1"

/** The bound on each `lake` call of `verify`, in seconds, when neither `--lake-timeout` nor {@link LAKE_TIMEOUT_ENV} says
 * otherwise: the oracle build's (thirty minutes, an order of magnitude above a cold build on a loaded machine), so it
 * fires on a hung `lake`, never on a slow one. */
export const LAKE_TIMEOUT_SECONDS = ORACLE_BUILD_TIMEOUT_SECONDS
/** The environment variable that sets the bound (seconds) when the flag is absent. */
export const LAKE_TIMEOUT_ENV = "TSL_LAKE_TIMEOUT"

/** The bound in force: `--lake-timeout`, else {@link LAKE_TIMEOUT_ENV} (an invalid value throws: a usage error), else
 * {@link LAKE_TIMEOUT_SECONDS}. */
export function lakeTimeoutSeconds(explicit: number | undefined, env: Readonly<Record<string, string | undefined>> = process.env): number {
  if (explicit !== undefined) return explicit
  const fromEnv = env[LAKE_TIMEOUT_ENV]
  if (fromEnv === undefined || fromEnv === "") return LAKE_TIMEOUT_SECONDS
  const parsed = parseOracleBuildTimeout(fromEnv)
  if (parsed === null) throw new Error(`${LAKE_TIMEOUT_ENV} must be a positive number of seconds, got ${JSON.stringify(fromEnv)}`)
  return parsed
}
/** An opaque external of a generated library without `<Root>.External.`; any other opaque constant has its full name. */
const externalName = (constant: string): string => constant.replace(/^[^.]+\.External\.(?=ext_)/, "")

export interface VerifyArgs {
  root: string
  lakeRoot?: string
  proofs: string
  /** `--proofs` was given (a project has no proof library unless it is). */
  proofsGiven: boolean
  proofDir?: string
  report: string
  digest?: string
  project?: string
  workspace?: string
  namespace?: string
  /** `--lake-timeout`: the bound on each `lake` call, in seconds. */
  lakeTimeout?: number
  gate: boolean
  /** `--trust-proof-build`: without a wall, the code of the proof library is built all the same. */
  trustProofBuild: boolean
  help: boolean
}

export function parseVerifyArgs(argv: readonly string[]): VerifyArgs | string {
  const args: VerifyArgs = { root: defaultRepositoryRoot(), proofs: "TsLeanProofs", proofsGiven: false, report: ".reports/tsl/verify/report.json", gate: false, trustProofBuild: false, help: false }
  const valued = new Set(["--root", "--lake-root", "--proofs", "--proof-dir", "--report", "--digest", "--project", "-p", "--workspace", "--namespace", "--lake-timeout"])
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]!
    const value = (): string | undefined => argv[++i]
    if (a === "--gate") args.gate = true
    else if (a === "--trust-proof-build") args.trustProofBuild = true
    else if (a === "--help" || a === "-h") args.help = true
    else if (valued.has(a)) {
      const v = value()
      if (v === undefined || v === "") return `${a} needs a value`
      if (a === "--root") args.root = v
      else if (a === "--lake-root") args.lakeRoot = v
      else if (a === "--proofs") {
        args.proofs = v
        args.proofsGiven = true
      } else if (a === "--proof-dir") args.proofDir = v
      else if (a === "--report") args.report = v
      else if (a === "--digest") args.digest = v
      else if (a === "--workspace") args.workspace = v
      else if (a === "--namespace") args.namespace = v
      else if (a === "--lake-timeout") {
        const seconds = parseOracleBuildTimeout(v)
        if (seconds === null) return "--lake-timeout needs a positive number of seconds"
        args.lakeTimeout = seconds
      }
      else args.project = v
    } else return `unknown option ${a}`
  }
  if (args.gate && args.trustProofBuild) return "--gate accepts no result that rests on --trust-proof-build"
  if (!/^[A-Z][A-Za-z0-9_]*$/.test(args.proofs)) return `--proofs must be a Lean library name, got ${args.proofs}`
  if (args.namespace !== undefined) {
    const problem = leanRootProblem(args.namespace)
    if (problem !== null) return `--namespace: ${problem}`
  }
  return args
}

export const VERIFY_HELP = `ts-lean verify — extract, translate, build, audit and report theorem status

Usage: ts-lean verify [--gate] [--report <file>] [--digest <file>] [--root <dir>]
                      [--lake-root <dir>] [--proofs <LeanLib>] [--trust-proof-build]
       ts-lean verify --project <tsconfig> [--workspace <dir>] [--namespace <Root>]
                      [--proofs <LeanLib> --proof-dir <dir>] [--gate] [--report <file>]
                      [--digest <file>] [--root <dir>] [--trust-proof-build]

The repository corpus (no --project): extract (the TS source extracts to the
committed TSIR goldens) → translate (the goldens, strictly decoded,
translate to the committed Lean corpus) → build (lake build TsLeanCorpus and
the proof library) → audit (check-lean-axioms on both) → theorems (every
theorem of the proof library, its axioms, hypotheses and the declarations it
is about).

Any other project (--project): extract (it must type-check; its TSIR goes to
<workspace>/tsir with the manifest) → translate (that TSIR, strictly decoded,
to <workspace>/<Root>.lean and <Root>/**) → build (a generated Lake workspace
requiring --root for TsLean: lake build <Root> and the proof library, if
any) → audit → theorems (none without a proof library: nothing is claimed).

Options:
  --gate                 CI mode: print the step results and failures only
                         (the per-declaration table is in the report)
  --report <file>        tsl-report/1 output (default .reports/tsl/verify/report.json)
  --digest <file>        also write the report's digest (tsl-report-digest/0:
                         its sha256 and size, the verdict, the step statuses,
                         the summary, every theorem's status and the register
                         ids), the form the corpus golden is kept in
  --root <dir>           Repository root holding the corpus and TsLean
                         (default: the one this program belongs to). Its
                         lakefile and lean-toolchain are run with your rights
  --lake-root <dir>      Lake workspace holding the proof library (default
                         --root; the corpus only). Its packages are built from
                         copies of their sources; nothing in it is changed
  --proofs <LeanLib>     Proof library (default TsLeanProofs for the corpus;
                         a project has none unless given, with --proof-dir)
  --project <tsconfig>   Verify this project instead of the corpus
  --workspace <dir>      The generated Lake workspace of --project (default:
                         workspace/ next to --report); <Root>/ and tsir/ in it
                         are the generator's
  --namespace <Root>     Root namespace of the project's Lean (default
                         ${PROJECT_LEAN_ROOT}; not a library of --root)
  --proof-dir <dir>      Source directory of the project's proof library
                         (<dir>/<LeanLib>.lean and <dir>/<LeanLib>/**)
  --trust-proof-build    A proof library runs its code while it is built. verify
                         shuts it off (bwrap, on Linux) and refuses to build it
                         where it cannot. With this flag it builds it there all
                         the same: a theorem that passes is CONDITIONAL, never
                         PROVEN, since it holds if that code is honest. Not
                         with --gate
  --lake-timeout <seconds>
                         The bound on each lake call (default ${LAKE_TIMEOUT_SECONDS}, or the
                         environment variable ${LAKE_TIMEOUT_ENV}). A lake build that
                         outlives it is killed and fails the build step ("timed
                         out after <N>s"); a version check that does exits 2
  --help, -h             Show this help

Exit codes:
  0  every step passed
  1  a step failed or was skipped (the report says which, with TS locations)
  2  usage error, or the project was refused before anything was checked
     (e.g. ill-typed: TSL-E001 at its TypeScript location), or the Lean
     toolchain is missing, the wrong version or did not answer in time
     (no report is written; one of an earlier run at the path is removed,
     except by a usage error)
${DEFECT_HELP}
${NO_RESULT_HELP}

SIGINT/SIGTERM kill the lake the run started, remove the generated workspace
if this run created it, write no report and end the process with the signal.
During the kernel audit or the theorem introspection (lake env lean, which
blocks) this happens as soon as that call returns, at the latest at the bound.`

/* ---------------- report shape (EL-COMP-013) ---------------- */

export type { ReportFailure }
export { PROJECT_LEAN_ROOT }
export type { ProjectLayout }

export interface ReportStep {
  readonly step: StepName
  readonly status: StepStatus
  readonly detail: string
  readonly failures: readonly ReportFailure[]
  readonly only?: Only
}

/** An entry on a limit of the tool has one of the ids that the table of the families knows. */
type EntryName = { id: LimitId; kind: "model-boundary" } | { id: string; kind: Exclude<AssumptionKind, "model-boundary"> }
type RegisterEntry = EntryName & EntryBody
interface EntryBody {
  statement: string
  scope: "module" | "declaration" | "theorem"
  modules: string[]
  decls: string[]
  source: Location | null
  /** An `input-domain` entry only (T-P5-12): whether the DRT evidence discharges it (`claims.judgeInputDomain`). */
  discharge?: InputDomainDischargeRecord
  /** The `caller-input` entry only (T-P6-469): each declaration that takes values, and what it takes. */
  inputs?: readonly CallerInput[]
  /** The same entry (T-P6-560): the constants that a wrong value could change, and the declarations it could come through. */
  state?: CallerState
  /** An entry of the whole program (T-P6-574): what each declaration that rests on it uses. */
  uses?: { readonly decl: string; readonly what: string }[]
  /** The entry `a:declared-types.1` only (T-P6-554): every declaration file it is about, by package; its statement names five of a package. */
  files?: GoldenManifest["declaredTypes"]
}

/** The discharge of an input-domain assumption, as the report records it: ASSUMED before; after it, `validated` or
 * still ASSUMED (with the reason), the schema the parameter is drawn from, and the DRT evidence the judgement rests on
 * (`null`: none). The entry's level stays ASSUMED either way (D-08). */
interface InputDomainDischargeRecord {
  readonly before: "ASSUMED"
  readonly after: "validated" | "ASSUMED"
  readonly reason: string | null
  readonly schema: string
  readonly evidence: InputDomainEvidence | null
}

/** The DRT report `verify` reads the corpus' input-domain discharges from (T-P5-12): the committed PR report, which
 * check-step 80 holds the gate's run to and the drt-gate test holds fresh (EL-COMP-009 §8.6). */
export const DRT_EVIDENCE = ".reports/tsl/drt/pr.json"

/** The DRT evidence of one schema input domain in a document of {@link DRT_REPORT_FORMAT}: its run parameters and verdict,
 * whether it tested the verified TSIR of the module (`tsirHash`), its record of the parameter's domain and the
 * declaration's divergence and harness counts. `null` when the document is not a DRT report. */
export function inputDomainEvidence(report: string, doc: unknown, domain: { readonly decl: string; readonly param: number }, module: { readonly path: string; readonly tsirHash: string }): InputDomainEvidence | null {
  const o = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null && !Array.isArray(v)
  if (!o(doc) || doc.format !== DRT_REPORT_FORMAT || !Array.isArray(doc.modules) || !Array.isArray(doc.functions)) return null
  const list = (v: unknown): readonly Readonly<Record<string, unknown>>[] => (Array.isArray(v) ? v.filter(o) : [])
  const fresh = list(doc.modules).some((m) => m.path === module.path && m.tsirHash === module.tsirHash)
  const record = list(doc.inputDomains).find((d) => d.decl === domain.decl && d.param === domain.param)
  const fn = list(doc.functions).find((f) => f.key === domain.decl)
  const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0)
  const drawn = record?.drawn
  return {
    report,
    profile: String(doc.profile),
    seed: num(doc.seed),
    verdict: String(doc.verdict),
    fresh,
    drawn: drawn === "schema" || drawn === "type" ? drawn : null,
    cases: num(record?.cases),
    outside: num(record?.outside),
    divergences: num(fn?.divergences),
    harness: num(fn?.harness),
  }
}

/** What a DRT report says of each function that it ran, judged by the one rule (claims.judgeFidelity, T-P6-607). `isStale` says whether a declaration is of a
 * module that the report did not run on the TSIR verified now: nothing is said of it. Nothing without a report, or with one of another format. */
export function comparedFunctions(doc: unknown, modules: ReadonlyMap<string, string>): { readonly fidelity: ReadonlyMap<string, Judgement>; readonly isStale: (id: string) => boolean } {
  const o = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null && !Array.isArray(v)
  if (!o(doc) || doc.format !== DRT_REPORT_FORMAT || !Array.isArray(doc.modules) || !Array.isArray(doc.functions)) return { fidelity: new Map(), isStale: () => true }
  const fresh = new Set(doc.modules.filter(o).filter((m) => typeof m.path === "string" && modules.get(m.path) === m.tsirHash).map((m) => m.path))
  const isStale = (id: string): boolean => moduleOf(id) !== "" && !fresh.has(moduleOf(id))
  const { functions, evidenceOf, divergent } = readDrt(doc)
  return { fidelity: new Map([...new Set([...functions.keys(), ...divergent])].filter((id) => !isStale(id)).map((id) => [id, judgeFidelity(evidenceOf(id), [])])), isStale }
}

/** The keys of divergences for which the project has no translated function: what Node refuted there is not known, so verify fails (T-P6-607). A module of the
 * project whose TSIR has changed since is another matter: {@link staleComparison}. */
function unplacedDivergences(doc: unknown, isStale: (id: string) => boolean, rows: readonly DeclRow[], modules: ReadonlySet<string>): string[] {
  if (typeof doc !== "object" || doc === null || (doc as { readonly format?: unknown }).format !== DRT_REPORT_FORMAT) return []
  const placed = new Set(rows.filter((r) => r.node !== null).map((r) => r.id))
  return readDrt(doc as Readonly<Record<string, unknown>>).divergent.filter((key) => !placed.has(key) && !(modules.has(moduleOf(key)) && isStale(key))).sort(byString)
}

/** What to say, and to do, where the DRT report ran on another TSIR of a module than the one verified now: its comparisons with Node
 * count for nothing, and without a word the report only has more theorems that were never compared. Any change of a module's TSIR does
 * it, the text of an assumption too (T-P6-441). `null` where the report is of this TSIR. */
export function staleComparison(report: string, doc: unknown, modules: ReadonlyMap<string, string>): string | null {
  const pinned = (doc as { readonly modules?: unknown } | null | undefined)?.modules
  if (!Array.isArray(pinned)) return null
  const old = (pinned as readonly { readonly path: string; readonly tsirHash: string }[]).filter((m) => modules.has(m.path) && modules.get(m.path) !== m.tsirHash).map((m) => m.path)
  return old.length === 0 ? null : `verify: STALE COMPARISON: ${report} ran on another TSIR of ${old.join(", ")}, so no comparison with Node counts there; run \`pnpm ts-lean drt --profile pr\`, commit ${report}, then verify again`
}

/* ---------------- the report ---------------- */

interface DeclRow {
  readonly id: string
  readonly module: string
  readonly kind: "function" | "constant" | "type" | "value"
  readonly span: SourceSpan | null
  readonly extraction: { readonly status: "extracted" | "refused"; readonly codes: readonly string[] }
  readonly translation: { readonly status: "translated" | "refused" | "not-reached" | "missing"; readonly codes: readonly string[]; readonly lean: string | null }
  build: "built" | "missing" | "not-built" | "not-reached" | "not-determined"
  modelFault: ModelFault
  /** `null`: not judged. */
  stops: readonly ModelStop[] | null
  /** Did a comparison with Node reach it (EL-COMP-013 §2.3)? `null`: a type, or not translated. */
  node: NodeComparison | null
  opaques: readonly string[]
  deps: readonly string[]
  assumptions: string[]
  theorems: { readonly name: string; readonly status: string }[]
  /** How far it got, and what stops the next level (EL-COMP-013 §2.4). */
  level: DeclarationLevel
}

/** Of a row that is not finished: {@link levelsOf} judges them all together, at the end. */
const NO_LEVEL: DeclarationLevel = { reached: "L0", next: null, opaque: [] }

/** The module path of a `v:`/`t:` declaration id: `idModule`, the one parser of the id grammar (D-10 §2). */
function moduleOf(id: string): string {
  return idModule(id) ?? ""
}

const spanContains = (outer: SourceSpan, inner: SourceSpan): boolean =>
  outer.file === inner.file && outer.start <= inner.start && inner.end <= outer.end

/** Fixture deviations (e.g. H-11 option A): provenance rows of
 * `fixtures/DEVIATIONS.md` that say the fixture **Deviates from** its origin; `check-plan` refuses one anywhere else
 * under `fixtures/` (T-P6-439). A row is identified by its module (the register id is `d:fixture.<module>`), never by its
 * line: a line number would couple the report (and its committed digest) to every row added above (T-TRK-19). */
export function fixtureDeviations(root: string, file: string): { module: string; gate: string | null }[] {
  let text: string
  try {
    text = readFileSync(join(root, file), "utf8")
  } catch {
    return []
  }
  const out: { module: string; gate: string | null }[] = []
  text.split("\n").forEach((line) => {
    const m = /^\|\s*`([^`]+\.ts)`\s*\|/.exec(line)
    if (m === null || !/\*\*Deviates from/.test(line)) return
    out.push({ module: m[1]!, gate: /\bgate (H-\d+)/.exec(line)?.[1] ?? null })
  })
  return out
}

/** Every entry is of a family that the table has, so that a program is known which makes its text false (T-P6-311). */
function familyProblems(report: Record<string, unknown>): string[] {
  return (Array.isArray(report.assumptions) ? report.assumptions : []).flatMap((a: { readonly id?: unknown; readonly kind?: unknown } | null, i) =>
    familyOf(String(a?.id), String(a?.kind)) === undefined ? [`report.assumptions[${i}].id: no family of assumptions has ${String(a?.id)} (${String(a?.kind)})`] : [])
}

/** The entry on the types of declaration files lists every file, and no other entry has files. */
function declaredTypesProblems(report: Record<string, unknown>): string[] {
  return (Array.isArray(report.assumptions) ? report.assumptions : []).flatMap((a: { readonly id?: unknown; readonly files?: unknown } | null, i) => {
    const isFull = Array.isArray(a?.files) && a.files.length > 0 && a.files.every((x: { readonly files?: unknown } | null) => Array.isArray(x?.files) && x.files.length > 0)
    if (a?.id === DECLARED_TYPES_ID) return isFull ? [] : [`report.assumptions[${i}].files: missing`]
    return a?.files === undefined ? [] : [`report.assumptions[${i}].files: not for the entry ${String(a.id)}`]
  })
}

/** What the report says of the copies of `effect` (T-P6-804); `undefined`: the manifest does not name them. */
const installedEffectStatement = (installed: GoldenManifest["installedEffect"]): string | undefined =>
  installed === undefined || installed.length === 0
    ? undefined
    : installed.map(({ version, says }) => `the installed effect@${version} ${says}; we assume that it behaves as they say`).join(". ")

/** The declarations of a module whose TSIR holds the `assumeCast` node of each cast and non-null assertion, by the
 * assumption's id: in a body, an initialiser or a `//@` specification (T-P6-101). */
function castHolders(mod: TsirModule): ReadonlyMap<string, ReadonlySet<string>> {
  const holders = new Map<string, Set<string>>()
  const visitorOf = (decl: string): TsirVisitor => ({
    expr: (e) => {
      if (e.k === "assumeCast") holders.set(e.assumption, (holders.get(e.assumption) ?? new Set<string>()).add(decl))
    },
  })
  for (const f of mod.functions) {
    walkStmts(f.body, visitorOf(f.id))
    for (const spec of [...(f.specs?.requires ?? []), ...(f.specs?.ensures ?? [])]) walkExpr(spec, visitorOf(f.id))
  }
  for (const c of mod.constants) walkExpr(c.value, visitorOf(c.id))
  return holders
}

/** The declarations with the smallest span that contains `inner`: every one of them, since the instances of one generic
 * and the names of one `const` statement share a span, and nothing in the record says which it was (T-P6-101). */
function smallestAround(decls: readonly { readonly id: string; readonly span: SourceSpan }[], inner: SourceSpan): readonly string[] {
  const around = decls.filter((d) => spanContains(d.span, inner))
  const length = (d: { readonly span: SourceSpan }): number => d.span.end - d.span.start
  const smallest = minOf(around.map(length))
  return around.filter((d) => length(d) === smallest).map((d) => d.id)
}

/** The register id of a module's TSIR assumption (EL-COMP-013 §4, T-P6-78, T-P6-79). An id that names a declaration
 * (`a:realm.7.<name>.<n>`, `a:exact.<fn>.<param>`, …) or counts within its module (`a:cast.<n>`) does not name the
 * module: when several modules carry the same one, each gets an entry of its own, `<id>@<module>`, so no entry states
 * another module's trust point. A module-wide id is one entry of every module. */
function registerIds(modules: readonly TsirModule[]): (module: string, id: string) => string {
  const carriers = new Map<string, Set<string>>()
  for (const mod of modules) for (const a of mod.assumptions) {
    const paths = carriers.get(a.id) ?? new Set<string>()
    carriers.set(a.id, paths.add(mod.path))
  }
  return (module, id) => (!isModuleWide(id) && carriers.get(id)!.size > 1 ? `${id}@${module}` : id)
}

/** In the statement of `b:proof-library-build`, and by it the screen knows that the library was built so. */
const BEHIND_A_WALL = "behind a wall (bwrap)"

export interface BuildContext {
  readonly root: string
  readonly lakeRoot: string
  /** The folder from which a file of the proof library is named. */
  readonly proofBase: string
  /** How the proofs of others were built; `null` when none were. */
  readonly proofBuild: VerifyEvidence["proofBuild"]
  readonly auditProgram?: VerifyEvidence["auditProgram"]
  readonly ownLibrary?: VerifyEvidence["ownLibrary"]
  /** The proof library, or `null` when a project is verified without one. */
  readonly proofs: string | null
  /** The verified project (default: the repository corpus). */
  readonly layout?: ProjectLayout
  readonly manifest: GoldenManifest
  readonly modules: readonly TsirModule[]
  readonly maps: readonly ModuleSourceMap[]
  /** The Lean module name of each TS module (`Translation.modules`), by TS module path. */
  readonly leanModules: ReadonlyMap<string, string>
  /** What the Lean text of each expression adds, by declaration id (T-P6-429); without it no place has a line. */
  readonly operations?: ReadonlyMap<string, readonly SourceOperation[]>
  readonly intro: Introspection | null
  /** What each generated Lean module's build came to (`VerifyEvidence.moduleBuilds`); absent or `null`: not known when
   * the build step did not pass, all built when it did. */
  readonly moduleBuilds?: ReadonlyMap<string, ModuleBuild> | null
  /** The DRT evidence of the schema input domains (T-P5-12): the report read (repository-relative) and its parsed
   * document (`null`: missing or unreadable). Absent: no DRT evidence (a project's run), every domain stays ASSUMED. */
  readonly drt?: { readonly report: string; readonly doc: unknown } | null
}

export function assembleReport(ctx: BuildContext, steps: readonly ReportStep[]): unknown {
  const layout = ctx.layout ?? CORPUS.layout
  const index = indexMaps(ctx.maps, ctx.leanModules)
  const buildPassed = steps.find((s) => s.step === "build")?.status === "pass"
  const stepsNotPassed = notPassed(steps)
  /** The build of one translated declaration: its module's, and for a built module what the environment holds. */
  const buildOf = (module: string, present: boolean): DeclRow["build"] => {
    const status = buildPassed ? "built" : ctx.moduleBuilds?.get(ctx.leanModules.get(module) ?? "")
    if (status === "rejected" || status === "blocked") return "not-built"
    if (status === undefined || ctx.intro === null) return "not-determined"
    return present ? "built" : "missing"
  }
  const types = typesByShape(index, ctx.intro?.decls ?? [])
  const reached = reachedDeclarations(ctx.modules)
  const behind = (names: readonly string[], of?: string): readonly string[] => {
    let known: ReadonlySet<string> | undefined
    return [...new Set(declarationsBehind(index, types, names, of === undefined ? undefined : () => (known ??= reached(of))).map((e) => e.tsirId))].sort(byString)
  }
  const declInfo = new Map((ctx.intro?.decls ?? []).map((d) => [d.lean, d]))
  const register = new Map<string, RegisterEntry>()
  const addRegister = (e: EntryName & Omit<EntryBody, "modules" | "decls">, module: string | null, decls: readonly string[]): string => {
    const existing = register.get(e.id)
    const entry = existing ?? { ...e, modules: [], decls: [] }
    if (existing === undefined) register.set(e.id, entry)
    if (module !== null && !entry.modules.includes(module)) entry.modules.push(module)
    for (const decl of decls) if (!entry.decls.includes(decl)) entry.decls.push(decl)
    return e.id
  }

  // Declarations: every TSIR function/constant/type and every front refusal.
  const rows: DeclRow[] = []
  const refusedTranslator = new Map<string, readonly string[]>()
  for (const m of ctx.maps) for (const r of m.refused) if (r.reporter === "translator" && r.tsirId !== null) refusedTranslator.set(r.tsirId, r.codes)
  const typeSpans = new Map(ctx.manifest.typeSpans.map((t) => [t.decl, t.span]))
  for (const mod of ctx.modules) {
    const own: { id: string; kind: DeclRow["kind"]; span: SourceSpan | null }[] = [
      ...mod.functions.map((f) => ({ id: f.id as string, kind: "function" as const, span: f.span })),
      ...mod.constants.map((c) => ({ id: c.id as string, kind: "constant" as const, span: c.span })),
      ...mod.types.map((t) => ({ id: t.id as string, kind: "type" as const, span: typeSpans.get(t.id) ?? null })),
    ]
    for (const d of own) {
      const entry = index.byId.get(d.id)
      const codes = refusedTranslator.get(d.id)
      const info = entry === undefined ? undefined : declInfo.get(entry.lean)
      rows.push({
        id: d.id,
        module: mod.path,
        kind: d.kind,
        span: d.span,
        extraction: { status: "extracted", codes: [] },
        translation: entry !== undefined
          ? { status: "translated", codes: [], lean: entry.lean }
          : codes !== undefined ? { status: "refused", codes, lean: null } : { status: "missing", codes: [], lean: null },
        build: entry === undefined ? "not-reached" : buildOf(mod.path, info?.present === true),
        modelFault: "not-determined",
        stops: null,
        node: null,
        opaques: info?.opaques ?? [],
        deps: behind(info?.deps ?? [], d.id).filter((id) => id !== d.id),
        assumptions: [],
        theorems: [],
        level: NO_LEVEL,
      })
    }
  }
  for (const r of ctx.manifest.refused) {
    rows.push({
      id: r.decl,
      module: moduleOf(r.decl),
      kind: r.decl.startsWith("t:") ? "type" : "value",
      span: r.span ?? null,
      extraction: { status: "refused", codes: [...r.codes] },
      translation: { status: "not-reached", codes: [], lean: null },
      build: "not-reached",
      modelFault: "not-determined",
      stops: null,
      node: null,
      opaques: [],
      deps: [],
      assumptions: [],
      theorems: [],
      level: NO_LEVEL,
    })
  }
  rows.sort((a, b) => byString(a.id, b.id))
  const rowById = new Map(rows.map((r) => [r.id, r]))

  // Where the model may stop (§2.2): judged on the built definitions, so a declaration Lean does not hold stays `not-determined`.
  const stops = modelStops(rows.flatMap((r) => {
    const lean = r.translation.lean === null ? undefined : declInfo.get(r.translation.lean)?.stops
    return lean === undefined ? [] : [{ id: r.id, line: r.span?.line ?? null, lean, operations: ctx.operations?.get(r.id) ?? [] }]
  }), (lean) => namedExactly(index, lean)?.tsirId)
  for (const r of rows) {
    const places = stops.get(r.id)
    if (places === undefined || places === null) continue
    r.stops = places
    r.modelFault = places.length > 0 ? "possible" : "none"
  }

  // The assumption register: TSIR module assumptions (realm assumptions are
  // module-wide; the others are of the declaration their id names, e.g.
  // `a:exact.<fn>.<param>`, else of those whose TSIR holds their node, else of
  // every declaration of the smallest span around them; of the module when
  // there is none).
  const registerIdOf = registerIds(ctx.modules)
  for (const mod of ctx.modules) {
    const owners = [...mod.functions, ...mod.constants].map((f) => ({ id: f.id as string, name: f.name, span: f.span }))
    const holders = castHolders(mod)
    for (const a of mod.assumptions) {
      // (Its declarations follow, with their own entries.)
      if (isOfTheProgram(a.id)) {
        addRegister({ id: a.id, kind: a.k, statement: a.note, scope: "declaration", source: null, uses: [] }, null, [])
        continue
      }
      const by = namedBy(a.id)
      if (by?.entry !== undefined) {
        const row = rowById.get(owners.find((o) => idName(o.id as DeclId) === by.decl)!.id)!
        const entry = register.get(by.entry)!
        addRegister(entry, mod.path, [row.id])
        entry.uses!.push({ decl: row.id, what: a.note })
        row.assumptions.push(by.entry)
        continue
      }
      const reliance = ctx.manifest.realmReliances.find((r) => r.id === a.id && moduleOf(r.decl) === mod.path)
      const moduleWide = isModuleWide(a.id)
      const isExact = by?.family === "exact"
      const name = isExact ? undefined : by?.decl
      const named = reliance?.decl ?? (isExact ? `v:${mod.path}#${by.decl}` : owners.find((o) => o.name === name)?.id)
      // `a:unwritten.C.1` of a class: its members, but for the construction, which runs what the source shows (EL-COMP-007 §9).
      const members = named !== undefined || name === undefined ? [] : owners.filter((o) => o.name.startsWith(`${name}.`) && o.name !== `${name}.constructor`).map((o) => o.id)
      const decls = named !== undefined ? [named] : members.length > 0 ? members : moduleWide ? [] : [...(holders.get(a.id) ?? smallestAround(owners, a.span))]
      const kind = moduleWide ? a.k : reliance !== undefined ? "realm-reliance" : isExact ? "exact-boundary" : a.k
      const files = a.id === DECLARED_TYPES_ID ? { files: ctx.manifest.declaredTypes ?? [] } : {}
      const id = addRegister({ ...files, id: registerIdOf(mod.path, a.id), kind, statement: a.id === INSTALLED_EFFECT_ID ? (installedEffectStatement(ctx.manifest.installedEffect) ?? a.note) : a.k === "numberInput" ? `no assumption, a note: ${a.note}; ${NUMBERS_HELD}` : a.note, scope: decls.length === 0 ? "module" : "declaration", source: moduleWide || a.span === undefined ? null : { file: tsPath(layout.sourceRoot, a.span.file), line: a.span.line, column: a.span.column } }, mod.path, decls)
      for (const row of rows) {
        if (row.module !== mod.path) continue
        if (decls.length === 0 || decls.includes(row.id)) row.assumptions.push(id)
      }
    }
  }
  const provenance = layout.provenance
  if (provenance !== null) for (const dev of fixtureDeviations(ctx.root, provenance)) {
    const id = `d:fixture.${dev.module}`
    addRegister({ id, kind: "fixture-deviation", statement: `the fixture deviates from its origin (${provenance} provenance row${dev.gate === null ? "" : `, human gate ${dev.gate}`}): theorems about it are about the fixture as changed`, scope: "module", // File-level source: the row is cited by the id, the position is the file's start (`line` is required by the schema).
      source: { file: provenance, line: 1, column: 1 } }, dev.module, [])
    for (const row of rows) if (row.module === dev.module) row.assumptions.push(id)
  }
  // The schema input domains (T-P5-12, EL-COMP-011 §6): a parameter declared with an Effect schema's decoded type has
  // a narrower domain than the type the model keeps (the schema's checks are dropped). Its assumption is ASSUMED, and
  // discharged as `validated` only by a passing, fresh DRT run that drew every case from the schema (judgeInputDomain).
  const hashes = new Map(ctx.modules.map((m) => [m.path as string, moduleHash(m)] as const))
  for (const d of ctx.manifest.schemaDomains ?? []) {
    const row = rowById.get(d.decl)
    if (row === undefined || row.extraction.status !== "extracted") continue
    const fn = idName(d.decl)
    const schema = `${d.schema.module}#${d.schema.name}`
    const hash = hashes.get(row.module)
    const evidence = ctx.drt === undefined || ctx.drt === null || hash === undefined ? null : inputDomainEvidence(ctx.drt.report, ctx.drt.doc, d, { path: row.module, tsirHash: hash })
    const judged = judgeInputDomain(evidence)
    const id = addRegister({
      id: `s:${d.decl.slice(2)}.${d.paramName}`,
      kind: INPUT_DOMAIN_KIND,
      statement: `the argument ${d.paramName} of ${fn} is a value of the Effect schema ${schema}${d.schema.exported ? "" : " (not exported)"}: the model keeps the shape of its decoded type and drops the schema's checks (EL-COMP-011 §6), so the input domain is ASSUMED unless a DRT run drew every case from the schema and its validator accepted each`,
      scope: "declaration",
      source: { file: tsPath(layout.sourceRoot, d.span.file), line: d.span.line, column: d.span.column },
    }, row.module, [d.decl])
    register.get(id)!.discharge = { before: "ASSUMED", after: judged.after, reason: judged.reason, schema, evidence }
    row.assumptions.push(id)
  }
  // What each declaration is given from code that nothing checks: one entry for all of them (EL-COMP-013 §4, *The caller*).
  const { inputs, state } = callerInputs(ctx.modules, new Set(ctx.manifest.receivers ?? []), (decl) => rowById.get(decl)?.deps ?? [], ctx.manifest.refused.map((r) => r.decl))
  const callersEntry = { id: CALLERS_ID, kind: CALLERS_KIND, statement: CALLERS_STATEMENT, scope: "declaration" as const, source: null, inputs: [...inputs].sort((a, b) => byString(a.decl, b.decl)), state }
  if (state.constants.length > 0) addRegister(callersEntry, null, [])
  for (const { decl } of inputs) rowById.get(decl)!.assumptions.push(addRegister(callersEntry, moduleOf(decl), [decl]))
  const hypDefs = new Map((ctx.intro?.hypotheses ?? []).map((h) => [h.constant, h]))
  const proofs = ctx.proofs
  const proofDir = (() => {
    if (proofs === null) return "."
    try {
      return toPosix(relative(ctx.proofBase, join(ctx.lakeRoot, readLakefile(ctx.lakeRoot).libraries.find((l) => l.name === proofs)?.srcDir ?? "."))) || "."
    } catch {
      return "."
    }
  })()
  const moduleFile = (leanModule: string): string => toPosix(join(proofDir, `${leanModule.split(".").join("/")}.lean`))

  // Theorems: only what exists in the built environment.
  const kernelChecked = ctx.intro?.kernel.ok === true
  const drt = comparedFunctions(ctx.drt?.doc, new Map(ctx.modules.map((m) => [m.path as string, moduleHash(m)])))
  const runnable = rows.filter((r) => (r.kind === "function" || r.kind === "constant") && r.translation.status === "translated")
  const depsOf = new Map(rows.map((r) => [r.id, r.deps]))
  const comparisons = comparisonsOf(runnable, comparedThrough(testedDeclarations(drt.fidelity), depsOf, drt.isStale), ctx.drt ?? null, drt.isStale, drt.fidelity)
  for (const r of runnable) r.node = comparisons.get(r.id)!
  const refuted = refutedUnder(rows)
  const unplaced = unplacedDivergences(ctx.drt?.doc, drt.isStale, rows, new Set(ctx.modules.map((m) => m.path as string)))
  const notCompared = new Set(runnable.filter((r) => r.node!.compared === "never").map((r) => r.id))
  const trusted = ctx.proofBuild?.wall === false
  const evidenceOf = evidenceIn(ctx.intro ?? { kernel: { ok: false, checked: 0, error: null }, decls: [] }, index, trusted)
  const keyOrderOf = keyOrders(ctx.modules, ctx.operations ?? new Map())
  const opaquesOf = (id: string): readonly string[] => declInfo.get(rowById.get(id)?.translation.lean ?? "")?.opaques ?? []
  /** The entry of a hypothesis, with what its theorems say of the order of keys. */
  const ordered = new Map<string, { readonly externals: Set<string>; readonly by: Set<string> }>()
  const theorems = (ctx.intro?.theorems ?? []).map((t: IntrospectedTheorem) => {
    const about = behind(t.about)
    const externals = [...t.reaches].sort(byString)
    const reach = new Set<string>(about)
    for (const id of about) for (const dep of rowById.get(id)?.deps ?? []) reach.add(dep)
    const assumptions = new Set<string>(trusted ? [PROOF_BUILD_ASSUMPTION] : [])
    let fault = false
    for (const id of reach) {
      const row = rowById.get(id)
      if (row === undefined) continue
      for (const a of row.assumptions) assumptions.add(a)
      if (row.modelFault !== "none") fault = true
    }
    const callers = inputs.map(({ decl }) => decl).filter((decl) => reach.has(decl))
    const reads = state.constants.filter((id) => reach.has(id))
    const used = new Set(about.flatMap(opaquesOf))
    const keyOrder = keyOrderOf({ about, reach, externals, stated: externals.filter((e) => !used.has(e)) })
    if (reads.length > 0) assumptions.add(CALLERS_ID)
    const hypotheses = t.hypotheses.map((h) => {
      if (h.kind !== "external") return { binder: h.binder, kind: h.kind, constant: h.constant, externals: h.externals, type: h.type, register: null }
      const constant = h.constant
      // The same constant may be a hypothesis of one theorem and what another proves.
      const id = `h:${constant ?? oneLine(h.type)}${h.inside === undefined ? "" : " (inside)"}${h.alike === undefined ? "" : ` (${h.alike.number})`}`
      const def = constant === null ? undefined : hypDefs.get(constant)
      addRegister({
        id,
        kind: "external-hypothesis",
        statement: `a hypothesis on opaque external(s) ${h.externals.map(externalName).join(", ")}: ${oneLine(h.type)}${h.inside === undefined ? "" : `; it may be inside ${h.inside} (not followed)`}${h.alike === undefined ? "" : `; not the same proposition as others with this name: it is the one of theorem ${h.alike.theorem}`}`,
        scope: "theorem",
        source: def === undefined ? null : { file: moduleFile(def.module), line: def.line, column: 1 },
      }, null, [])
      assumptions.add(id)
      const own = keyOrder?.externals.filter((e) => h.externals.includes(e)) ?? []
      if (own.length > 0) {
        const entry = ordered.get(id) ?? { externals: new Set(), by: new Set() }
        for (const e of own) entry.externals.add(e)
        for (const d of keyOrder!.by) entry.by.add(d)
        ordered.set(id, entry)
      }
      return { binder: h.binder, kind: h.kind, constant: h.constant, externals: h.externals, type: h.type, register: id }
    })
    // The one rule (claims.judgeTheorem): this assembler decides no claim level of its own.
    const evidence = evidenceOf(t)
    const judged = judgeTheorem(evidence, stepsNotPassed)
    for (const id of about) rowById.get(id)?.theorems.push({ name: t.name, status: judged.level })
    return {
      name: t.name,
      file: moduleFile(t.module),
      line: t.line,
      status: judged.level,
      ...(judged.reason === undefined ? {} : { reason: judged.reason }),
      ...(evidence.unread === undefined ? {} : { unread: evidence.unread }),
      ...(evidence.unknown === undefined ? {} : { unknown: evidence.unknown }),
      kernelChecked,
      axioms: t.axioms,
      about,
      externals,
      ...(keyOrder === undefined ? {} : { keyOrder }),
      hypotheses,
      ...(t.inputs === undefined ? {} : { inputs: t.inputs }),
      ...(t.never === undefined ? {} : { never: t.never }),
      assumptions: [...assumptions].sort(byString),
      callers: [...callers].sort(byString),
      reads,
      hides: t.hides,
      full: t.full,
      equates: t.equates,
      boundaries: [...(fault ? [MODEL_FAULT_BOUNDARY] : []), ...(fault && !t.inNode ? [STOP_UNSEEN_BOUNDARY] : []), ...(refuted(about).length > 0 ? [FIDELITY_REFUTED_BOUNDARY] : []), ...(about.some((id) => notCompared.has(id)) ? [NOT_COMPARED_BOUNDARY] : [])],
      statement: t.statement,
    }
  })
  for (const [id, { externals, by }] of ordered) {
    const entry = register.get(id)!
    register.set(id, { ...entry, statement: `${entry.statement}${keyOrderText([...externals].sort(byString).map(externalName), [...by].sort(byString).map(idName))}` })
  }
  const levels = levelsOf(rows)
  for (const r of rows) r.level = levels.get(r.id)!
  if (rows.some((r) => r.modelFault === "possible") || theorems.some((t) => t.boundaries.includes("model-fault"))) {
    addRegister({
      id: BOUNDARY_ENTRIES["model-fault"],
      kind: "model-boundary",
      statement: "the Lean model stops with a model fault (TsLean.JsFault.model: unsafeNumber, nonIntegral, unsupported) where JavaScript computes outside it, and an opaque external may return anything: the `stops` of a declaration list where that may be; a theorem speaks about the JavaScript behaviour on such inputs only as far as its statement says",
      scope: "theorem",
      source: null,
    }, null, [])
  }
  if (theorems.some((t) => t.boundaries.includes(NOT_COMPARED_BOUNDARY))) {
    addRegister({
      id: BOUNDARY_ENTRIES["not-compared"],
      kind: "model-boundary",
      statement: `no case of these functions was compared with Node${ctx.drt === undefined || ctx.drt === null ? " (this project has no DRT report)" : `, by themselves or through a function that calls them (${ctx.drt.report})`}; a theorem about one holds of its Lean model, and nothing but the translator says that the model answers as the TypeScript does`,
      scope: "theorem",
      source: null,
    }, null, [])
  }
  if (theorems.length > 0 && ctx.proofBuild?.wall === false) {
    addRegister({
      id: PROOF_BUILD_ASSUMPTION,
      kind: "proof-build",
      statement: `the build code of these packages is honest: ${ctx.proofBuild.packages.join(", ")}. It ran with your rights and without a wall (--trust-proof-build), so it could change what verify read, and with it what this report says`,
      scope: "theorem",
      source: null,
    }, null, [])
  }
  if (theorems.length > 0 && ctx.proofBuild?.wall !== false) {
    addRegister({
      id: PROOF_BUILD_ID,
      kind: "model-boundary",
      statement: ctx.proofBuild !== null ? `building the proof library ${proofs ?? ""} ran the code of the packages ${ctx.proofBuild.packages.join(", ")} ${BEHIND_A_WALL}: it could write only the compiled files of its own package. The libraries of one package can change each other. No program that this report believes opened a compiled file of them: their declarations came over as plain data, and Lean's kernel checked each. That rests on Lean, on the wall and on the programs of ts-lean, and no longer on the code of the library. The library alone says where a declaration stands, in which module, what a module imports and how many entries an extension has; no theorem holds because of that` : `building the proof library ${proofs ?? ""} runs its code with your rights. Such code can stay behind after the build and change what verify reads, and with it what this report says. The audit looks for such code and does not find all of it. Use only proof libraries you trust, or read their source`,
      scope: "theorem",
      source: null,
    }, null, [])
  }
  for (const row of rows) {
    row.assumptions = [...new Set(row.assumptions)].sort(byString)
    row.theorems.sort((a, b) => byString(a.name, b.name))
  }
  for (const e of register.values()) {
    e.modules.sort(byString)
    e.decls.sort(byString)
    e.uses?.sort((a, b) => byString(a.decl, b.decl))
  }

  const count = <T,>(xs: readonly T[], p: (x: T) => boolean): number => xs.filter(p).length
  const verdict = steps.every((s) => s.status === "pass") && unplaced.length === 0 && !theorems.some((t) => t.boundaries.includes(FIDELITY_REFUTED_BOUNDARY)) ? "pass" : "fail"
  return {
    format: REPORT_FORMAT,
    verdict,
    project: {
      tsconfig: layout.tsconfig,
      sourceRoot: layout.sourceRoot,
      scope: layout.scope,
      tsirSchemaVersion: ctx.manifest.schemaVersion,
      tsirProducedVersion: SCHEMA_VERSION,
      leanToolchain: (() => {
        try {
          return readFileSync(join(ctx.root, "lean-toolchain"), "utf8").trim()
        } catch {
          return "unknown"
        }
      })(),
      ...(ctx.auditProgram === undefined || ctx.auditProgram === null ? {} : { auditProgram: ctx.auditProgram }),
      ...(ctx.ownLibrary === undefined || ctx.ownLibrary === null ? {} : { ownLibrary: ctx.ownLibrary }),
      proofLibrary: ctx.proofs,
      modules: [...ctx.modules].map((m) => ({ path: m.path, tsirHash: moduleHash(m) })).sort((a, b) => byString(a.path, b.path)),
      claimLevels: CLAIM_LEVEL_DEFINITIONS,
    },
    steps,
    summary: {
      declarations: rows.length,
      extracted: count(rows, (r) => r.extraction.status === "extracted"),
      extractionRefused: count(rows, (r) => r.extraction.status === "refused"),
      translated: count(rows, (r) => r.translation.status === "translated"),
      translationRefused: count(rows, (r) => r.translation.status === "refused"),
      built: count(rows, (r) => r.build === "built"),
      declarationsWithProvenTheorems: count(rows, (r) => r.theorems.some((t) => t.status === "PROVEN")),
      ...levelCounts(rows),
      theorems: theorems.length,
      proven: count(theorems, (t) => t.status === "PROVEN"),
      ...(theorems.some((t) => t.status === "CONDITIONAL") ? { conditional: count(theorems, (t) => t.status === "CONDITIONAL") } : {}),
      unproven: count(theorems, (t) => t.status === "UNPROVEN"),
      provenNotCompared: count(theorems, (t) => t.status === "PROVEN" && t.boundaries.includes(NOT_COMPARED_BOUNDARY)),
      provenUnderKeyedReads: count(theorems, (t) => t.status === "PROVEN" && restsOnKeyedReads(t.assumptions)),
      theoremsAboutNoDeclaration: count(theorems, (t) => t.about.length === 0),
      theoremsWithExternalHypotheses: count(theorems, (t) => t.hypotheses.some((h) => h.kind === "external")),
    },
    // Every register entry is a trust point the claims beside it rest on: ASSUMED (claims.judgeAssumption).
    assumptions: [...register.values()].sort((a, b) => byString(a.id, b.id)).map((e) => ({ ...e, level: judgeAssumption(e).level })),
    declarations: rows,
    theorems,
    ...(unplaced.length === 0 ? {} : { unplacedDivergences: unplaced }),
  }
}

/* ---------------- tsl-report/1 validation ---------------- */

/** The callers a report names are those it can be derived to rest on: the `caller-input` entry lists exactly the declarations that
 * have it among their assumptions, each with something it takes; a theorem names those that its statement reaches, and the constants of the
 * entry's `state` that it reaches, and has the entry where it names one of either (EL-COMP-013 §4). */
function callerProblems(report: Record<string, unknown>): string[] {
  const list = (v: unknown): readonly Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => typeof x === "object" && x !== null) : [])
  const texts = (v: unknown): readonly string[] => (Array.isArray(v) ? v.map(String) : [])
  const problems: string[] = []
  const taking = new Set<string>()
  const constants = new Set<string>()
  const rows = new Map(list(report.declarations).map((d) => [String(d.id), d]))
  list(report.assumptions).forEach((a, i) => {
    const inputs = list(a.inputs)
    const state = list([a.state])[0]
    const [changed, through] = [texts(state?.constants), texts(state?.through)]
    const at = `report.assumptions[${i}]`
    if (a.kind !== CALLERS_KIND) {
      if (a.inputs !== undefined || a.state !== undefined) problems.push(`${at}.inputs: not for an entry of kind ${String(a.kind)}`)
      return
    }
    if (inputs.length + changed.length === 0) problems.push(`${at}.inputs: missing`)
    for (const x of inputs) {
      if (texts(x.takes).length === 0) problems.push(`${at}.inputs: ${String(x.decl)} takes nothing`)
      taking.add(String(x.decl))
    }
    if ([...taking].join("\0") !== texts(a.decls).join("\0")) problems.push(`${at}.inputs: not the declarations of the entry`)
    if (!Array.isArray(state?.constants) || !Array.isArray(state.through) || (changed.length > 0) !== (through.length > 0)) problems.push(`${at}.state: not the constants with what leads to them`)
    for (const id of changed) {
      if (rows.get(id)?.kind !== "constant") problems.push(`${at}.state: ${id} is no constant of the report`)
      constants.add(id)
    }
    for (const id of through) if (!rows.has(id)) problems.push(`${at}.state: ${id} is no declaration of the report`)
    // Of a refused one it is not known what it takes.
    if (changed.length > 0) for (const [id, d] of rows) if ((d.extraction as { readonly status?: unknown } | undefined)?.status === "refused" && !id.includes("#top-level@") && !through.includes(id)) problems.push(`${at}.state: ${id} is refused and is not named`)
  })
  list(report.declarations).forEach((d, i) => {
    if (texts(d.assumptions).includes(CALLERS_ID) !== taking.has(String(d.id))) problems.push(`report.declarations[${i}].assumptions: ${CALLERS_ID} does not agree with the register`)
  })
  list(report.theorems).forEach((t, i) => {
    const reach = new Set(texts(t.about).flatMap((id) => [id, ...texts(rows.get(id)?.deps)]))
    let isNeeded = false
    for (const [key, of] of [["callers", taking], ["reads", constants]] as const) {
      const want = [...of].filter((id) => reach.has(id)).sort(byString)
      isNeeded ||= want.length > 0
      if (want.join("\0") !== texts(t[key]).join("\0")) problems.push(`report.theorems[${i}].${key}: ${JSON.stringify(t[key])}, and its statement reaches ${JSON.stringify(want)}`)
    }
    if (texts(t.assumptions).includes(CALLERS_ID) !== isNeeded) problems.push(`report.theorems[${i}].assumptions: ${CALLERS_ID} does not agree with its callers`)
  })
  return problems
}

/** An entry of the whole program says of each declaration that rests on it what that one uses, and each of those names it (T-P6-574). */
function programEntryProblems(report: Record<string, unknown>): string[] {
  const list = (v: unknown): readonly Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => typeof x === "object" && x !== null) : [])
  const texts = (v: unknown): readonly string[] => (Array.isArray(v) ? v.map(String) : [])
  const same = (a: readonly string[], b: readonly string[]): boolean => a.join("\0") === b.join("\0")
  return list(report.assumptions).flatMap((a, i) => {
    const at = `report.assumptions[${i}]`
    const id = String(a.id)
    if (!isOfTheProgram(id)) return a.uses === undefined ? [] : [`${at}.uses: not for ${id}`]
    const uses = list(a.uses)
    const naming = list(report.declarations).filter((d) => texts(d.assumptions).includes(id)).map((d) => String(d.id))
    return [
      ...(uses.length === 0 || uses.some(({ what }) => typeof what !== "string") ? [`${at}.uses: missing, or not what each declaration uses`] : []),
      ...(same(uses.map(({ decl }) => String(decl)), texts(a.decls)) ? [] : [`${at}.uses: not the declarations of the entry`]),
      ...(same(naming, texts(a.decls)) ? [] : [`${at}.decls: not the declarations that name ${id}`]),
    ]
  })
}

/** Validation of a `tsl-report/1` document (EL-COMP-013 §6): every required
 * key with its type, no undeclared key, a `pass` verdict only when every step
 * passed, and then every claim level re-judged from the evidence the document
 * records (`claimInvariants`). Any other format is refused. Returns the
 * problems (empty when valid). */
export function validateReport(report: unknown): string[] {
  const problems: string[] = []
  const obj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
  const keys = (at: string, v: unknown, required: readonly string[], optional: readonly string[] = []): v is Record<string, unknown> => {
    if (!obj(v)) {
      problems.push(`${at}: not an object`)
      return false
    }
    for (const k of required) if (!(k in v)) problems.push(`${at}.${k}: missing`)
    for (const k of Object.keys(v)) if (!required.includes(k) && !optional.includes(k)) problems.push(`${at}.${k}: undeclared key`)
    return true
  }
  const str = (at: string, v: unknown): void => {
    if (typeof v !== "string") problems.push(`${at}: not a string`)
  }
  const strArr = (at: string, v: unknown): void => {
    if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) problems.push(`${at}: not a string array`)
  }
  const oneOf = (at: string, v: unknown, xs: readonly string[]): void => {
    if (typeof v !== "string" || !xs.includes(v)) problems.push(`${at}: ${JSON.stringify(v)} not one of ${xs.join("|")}`)
  }
  const loc = (at: string, v: unknown, nullable: boolean): void => {
    if (v === null && nullable) return
    if (keys(at, v, ["file", "line", "column"])) {
      str(`${at}.file`, v.file)
      if (typeof v.line !== "number" || typeof v.column !== "number") problems.push(`${at}: line/column not numbers`)
    }
  }
  // Another format (a tsl-report/0) has another shape: refused whole, never half-read.
  if (obj(report) && typeof report.format === "string" && report.format !== REPORT_FORMAT) return [`report.format: ${JSON.stringify(report.format)} is not ${REPORT_FORMAT}: regenerate the report with ts-lean verify`]
  const lost = obj(report) ? report.unplacedDivergences : undefined // only where there is one
  if (!keys("report", report, ["format", "verdict", "project", "steps", "summary", "assumptions", "declarations", "theorems", ...(lost === undefined ? [] : ["unplacedDivergences"])])) return problems
  if (lost !== undefined && !(Array.isArray(lost) && lost.length > 0 && lost.every((key) => typeof key === "string"))) problems.push("report.unplacedDivergences: not a list of keys")
  if (report.format !== REPORT_FORMAT) problems.push(`report.format: ${JSON.stringify(report.format)} is not ${REPORT_FORMAT}`)
  oneOf("report.verdict", report.verdict, ["pass", "fail"])
  if (keys("report.project", report.project, ["tsconfig", "sourceRoot", "scope", "tsirSchemaVersion", "tsirProducedVersion", "leanToolchain", "proofLibrary", "modules", "claimLevels"], ["auditProgram", "ownLibrary"])) {
    if (report.project.auditProgram !== undefined) oneOf("report.project.auditProgram", report.project.auditProgram, ["compiled", "text"])
    if (report.project.ownLibrary !== undefined) oneOf("report.project.ownLibrary", report.project.ownLibrary, ["built again", "changed"])
    for (const k of ["tsconfig", "sourceRoot", "scope", "tsirSchemaVersion", "tsirProducedVersion", "leanToolchain"]) str(`report.project.${k}`, report.project[k])
    // A project verified without a proof library states it (`null`).
    if (report.project.proofLibrary !== null) str("report.project.proofLibrary", report.project.proofLibrary)
    if (!Array.isArray(report.project.modules)) problems.push("report.project.modules: not an array")
    else report.project.modules.forEach((m, i) => {
      if (keys(`report.project.modules[${i}]`, m, ["path", "tsirHash"])) {
        str(`report.project.modules[${i}].path`, m.path)
        str(`report.project.modules[${i}].tsirHash`, m.tsirHash)
      }
    })
    const levelWords = Object.keys(CLAIM_LEVEL_DEFINITIONS)
    if (keys("report.project.claimLevels", report.project.claimLevels, levelWords)) for (const k of levelWords) str(`report.project.claimLevels.${k}`, report.project.claimLevels[k])
  }
  const failureOk = (at: string, f: unknown): void => {
    if (!keys(at, f, ["message", "lean", "theorem", "ts"])) return
    str(`${at}.message`, f.message)
    loc(`${at}.lean`, f.lean, true)
    if (f.theorem !== null) str(`${at}.theorem`, f.theorem)
    if (!Array.isArray(f.ts)) problems.push(`${at}.ts: not an array`)
    else f.ts.forEach((t, i) => {
      if (keys(`${at}.ts[${i}]`, t, ["decl", "file", "line", "column"])) str(`${at}.ts[${i}].decl`, t.decl)
    })
  }
  const stepNames = ["extract", "translate", "build", "audit", "theorems"]
  // The rows and theorems of another shape are refused below, and nothing is concluded from them here.
  const rowsRead = (Array.isArray(report.declarations) ? report.declarations : []).filter((d): d is DeclRow => obj(d) && typeof d.id === "string" && Array.isArray(d.deps))
  const under = refutedUnder(rowsRead)
  const refuted = new Set((Array.isArray(report.theorems) ? report.theorems : []).filter((t) => obj(t) && Array.isArray(t.about) && under(t.about as string[]).length > 0))
  if (!Array.isArray(report.steps)) problems.push("report.steps: not an array")
  else {
    if (JSON.stringify(report.steps.map((s) => (obj(s) ? s.step : null))) !== JSON.stringify(stepNames)) problems.push(`report.steps: must be exactly ${stepNames.join(", ")} in order`)
    report.steps.forEach((s, i) => {
      if (!keys(`report.steps[${i}]`, s, ["step", "status", "detail", "failures"], ["only"])) return
      oneOf(`report.steps[${i}].status`, s.status, ["pass", "fail", "skipped"])
      if ("only" in s && namesOf(s) === null) problems.push(`report.steps[${i}].only: not the names that the failures of this step can be about`)
      str(`report.steps[${i}].detail`, s.detail)
      if (!Array.isArray(s.failures)) problems.push(`report.steps[${i}].failures: not an array`)
      else s.failures.forEach((f, j) => failureOk(`report.steps[${i}].failures[${j}]`, f))
    })
    const allPass = report.steps.every((s) => obj(s) && s.status === "pass")
    if ((report.verdict === "pass") !== (allPass && refuted.size === 0 && report.unplacedDivergences === undefined)) problems.push("report.verdict: must be pass exactly when every step passed, Node refuted nothing that a theorem rests on and each divergence has its function")
  }
  const summaryKeys = ["declarations", "extracted", "extractionRefused", "translated", "translationRefused", "built", "declarationsWithProvenTheorems", "L0", "L1", "L2", "L3", "L4", "L5", "theorems", "proven", "unproven", "provenNotCompared", "provenUnderKeyedReads", "theoremsAboutNoDeclaration", "theoremsWithExternalHypotheses"]
  if (keys("report.summary", report.summary, summaryKeys, ["conditional"])) {
    for (const k of summaryKeys) if (typeof report.summary[k] !== "number") problems.push(`report.summary.${k}: not a number`)
  }
  if (!Array.isArray(report.assumptions)) problems.push("report.assumptions: not an array")
  else report.assumptions.forEach((a, i) => {
    if (!keys(`report.assumptions[${i}]`, a, ["id", "kind", "level", "statement", "scope", "modules", "decls", "source"], ["discharge", "inputs", "state", "uses", "files"])) return
    if (a.discharge !== undefined && !keys(`report.assumptions[${i}].discharge`, a.discharge, ["before", "after", "reason", "schema", "evidence"])) return
    str(`report.assumptions[${i}].id`, a.id)
    str(`report.assumptions[${i}].kind`, a.kind)
    str(`report.assumptions[${i}].level`, a.level)
    str(`report.assumptions[${i}].statement`, a.statement)
    oneOf(`report.assumptions[${i}].scope`, a.scope, ["module", "declaration", "theorem"])
    strArr(`report.assumptions[${i}].modules`, a.modules)
    strArr(`report.assumptions[${i}].decls`, a.decls)
    loc(`report.assumptions[${i}].source`, a.source, true)
  })
  const registered = new Set(Array.isArray(report.assumptions) ? report.assumptions.map((a) => (obj(a) ? a.id : null)) : [])
  if (!Array.isArray(report.declarations)) problems.push("report.declarations: not an array")
  else report.declarations.forEach((d, i) => {
    const at = `report.declarations[${i}]`
    if (!keys(at, d, ["id", "module", "kind", "span", "extraction", "translation", "build", "modelFault", "stops", "node", "opaques", "deps", "assumptions", "theorems", "level"])) return
    str(`${at}.id`, d.id)
    oneOf(`${at}.kind`, d.kind, ["function", "constant", "type", "value"])
    if (keys(`${at}.extraction`, d.extraction, ["status", "codes"])) oneOf(`${at}.extraction.status`, d.extraction.status, ["extracted", "refused"])
    if (keys(`${at}.translation`, d.translation, ["status", "codes", "lean"])) oneOf(`${at}.translation.status`, d.translation.status, ["translated", "refused", "not-reached", "missing"])
    oneOf(`${at}.build`, d.build, ["built", "missing", "not-built", "not-reached", "not-determined"])
    oneOf(`${at}.modelFault`, d.modelFault, ["possible", "none", "not-determined"])
    pushAll(problems, stopsProblems(at, d.modelFault, d.stops))
    pushAll(problems, comparisonProblems(at, d))
    strArr(`${at}.opaques`, d.opaques)
    strArr(`${at}.deps`, d.deps)
    strArr(`${at}.assumptions`, d.assumptions)
    if (Array.isArray(d.assumptions)) for (const a of d.assumptions) if (!registered.has(a)) problems.push(`${at}.assumptions: ${String(a)} is not in the register`)
    if (!Array.isArray(d.theorems)) problems.push(`${at}.theorems: not an array`)
    else d.theorems.forEach((t, j) => {
      if (keys(`${at}.theorems[${j}]`, t, ["name", "status"])) oneOf(`${at}.theorems[${j}].status`, t.status, ["PROVEN", "CONDITIONAL", "UNPROVEN"])
    })
  })
  if (!Array.isArray(report.theorems)) problems.push("report.theorems: not an array")
  else report.theorems.forEach((t, i) => {
    const at = `report.theorems[${i}]`
    if (!keys(at, t, ["name", "file", "line", "status", "kernelChecked", "axioms", "about", "externals", "hypotheses", "assumptions", "callers", "reads", "hides", "full", "equates", "boundaries", "statement"], ["reason", "unread", "unknown", "keyOrder", "inputs", "never"])) return
    str(`${at}.name`, t.name)
    oneOf(`${at}.status`, t.status, ["PROVEN", "CONDITIONAL", "UNPROVEN"])
    strArr(`${at}.axioms`, t.axioms)
    if (typeof t.kernelChecked !== "boolean") problems.push(`${at}.kernelChecked: not a boolean`)
    strArr(`${at}.about`, t.about)
    strArr(`${at}.externals`, t.externals)
    strArr(`${at}.assumptions`, t.assumptions)
    if (Array.isArray(t.assumptions)) for (const a of t.assumptions) if (!registered.has(a)) problems.push(`${at}.assumptions: ${String(a)} is not in the register`)
    strArr(`${at}.callers`, t.callers)
    if ("reason" in t) str(`${at}.reason`, t.reason)
    if ("unread" in t) strArr(`${at}.unread`, t.unread)
    if ("unknown" in t) strArr(`${at}.unknown`, t.unknown)
    if ("keyOrder" in t && keys(`${at}.keyOrder`, t.keyOrder, ["externals", "by"])) {
      strArr(`${at}.keyOrder.externals`, t.keyOrder.externals)
      strArr(`${at}.keyOrder.by`, t.keyOrder.by)
    }
    const inputs: readonly unknown[] = Array.isArray(t.inputs) ? t.inputs : []
    if ("inputs" in t && !Array.isArray(t.inputs)) problems.push(`${at}.inputs: not an array`)
    inputs.forEach((input, n) => {
      const here = `${at}.inputs[${n}]`
      if (!keys(here, input, ["binder", "type", "premise"])) return
      str(`${here}.binder`, input.binder)
      str(`${here}.type`, input.type)
      if (typeof input.premise !== "boolean") problems.push(`${here}.premise: not a boolean`)
    })
    if ("never" in t && t.never !== null && !(typeof t.never === "number" && Object.hasOwn(inputs, t.never))) problems.push(`${at}.never: neither null nor the place of an input`)
    strArr(`${at}.reads`, t.reads)
    if (!Array.isArray(t.hides)) problems.push(`${at}.hides: not an array`)
    else t.hides.forEach((h, j) => {
      if (!keys(`${at}.hides[${j}]`, h, ["what", "in"])) return
      str(`${at}.hides[${j}].what`, h.what)
      if (h.in !== null) str(`${at}.hides[${j}].in`, h.in)
    })
    if (Array.isArray(t.hides) && (t.hides.length > 0) !== (typeof t.full === "string")) problems.push(`${at}.full: the statement in full belongs to one that hides something`)
    if (typeof t.equates !== "boolean") problems.push(`${at}.equates: not a boolean`)
    strArr(`${at}.boundaries`, t.boundaries)
    const bounds = Array.isArray(t.boundaries) ? t.boundaries.map(String) : []
    for (const b of bounds) if (!Object.hasOwn(BOUNDARY_WORDS, b)) problems.push(`${at}.boundaries: ${b} is not ${Object.keys(BOUNDARY_WORDS).join(" or ")}`)
    if (bounds.includes(STOP_UNSEEN_BOUNDARY) && !bounds.includes(MODEL_FAULT_BOUNDARY)) problems.push(`${at}.boundaries: ${STOP_UNSEEN_BOUNDARY} without ${MODEL_FAULT_BOUNDARY}`)
    if (bounds.includes(FIDELITY_REFUTED_BOUNDARY) !== refuted.has(t)) problems.push(`${at}.boundaries: ${FIDELITY_REFUTED_BOUNDARY} stands exactly where a declaration that the theorem reaches is refuted by Node`)
    str(`${at}.statement`, t.statement)
    if (!Array.isArray(t.hypotheses)) problems.push(`${at}.hypotheses: not an array`)
    else t.hypotheses.forEach((h, j) => {
      if (!keys(`${at}.hypotheses[${j}]`, h, ["binder", "kind", "constant", "externals", "type", "register"])) return
      oneOf(`${at}.hypotheses[${j}].kind`, h.kind, ["premise", "external"])
      if (h.kind === "external" && (typeof h.register !== "string" || !registered.has(h.register))) problems.push(`${at}.hypotheses[${j}]: an external hypothesis must be in the register`)
    })
  })
  pushAll(problems, callerProblems(report))
  pushAll(problems, familyProblems(report))
  pushAll(problems, programEntryProblems(report))
  pushAll(problems, declaredTypesProblems(report))
  // Judged again from the rows, and only where each has its shape.
  if (problems.length === 0) {
    const rows = report.declarations as readonly DeclRow[]
    const levels = levelsOf(rows)
    rows.forEach((d, i) => {
      if (toCanonicalJson(d.level) !== toCanonicalJson(levels.get(d.id))) problems.push(`report.declarations[${i}].level: the row gives ${levels.get(d.id)!.reached}, with what stops the next level`)
    })
    for (const [level, n] of Object.entries(levelCounts(rows))) if ((report.summary as Record<string, unknown>)[level] !== n) problems.push(`report.summary.${level}: the rows give ${n}`)
  }
  // The claim levels, re-judged from the recorded evidence (claims.ts, one rule).
  pushAll(problems, claimInvariants(report))
  return problems
}

/** A declaration that the translator refused, with its words. */
export interface TranslatorRefusal { readonly id: string; readonly code: string; readonly message: string }

/** The text summary `verify` prints (exported for its test, T-P5-12: the input-domain lines). */
/** The mark of a row where the model may stop. A built row without it cannot stop; one that was not judged says so. */
function stopMark(d: DeclRow): string {
  if (d.stops !== null && d.stops.length > 0) return ` · may stop: ${stopsText(d.stops)}`
  return d.modelFault === "not-determined" && d.translation.status === "translated" ? " · may stop: not determined" : ""
}

/** How many places of an entry the summary prints. */
const MOST_PLACES = 5
/** The places stand at the end of the text. */
function entryText(statement: string): string {
  const at = statement.lastIndexOf(": ") + 2
  const places = statement.slice(at).split("; ")
  return `${statement.slice(0, at)}${places.slice(0, MOST_PLACES).join("; ")}${places.length > MOST_PLACES ? `; and ${places.length - MOST_PLACES} more, which the report lists` : ""}`
}

export function textSummary(report: Record<string, unknown>, gate: boolean, c3: TslC3, realm: RealmReliance, refusals: readonly TranslatorRefusal[] = [], score: string | null = null): string {
  const lines: string[] = []
  const steps = report.steps as readonly ReportStep[]
  for (const s of steps) {
    lines.push(`verify: ${s.step}: ${s.status} — ${s.detail}`)
    for (const f of s.failures) {
      const lean = f.lean === null ? "" : `${f.lean.file}:${f.lean.line}:${f.lean.column}: `
      // A refused project's diagnostic is located in its message already.
      const selfLocated = f.lean === null && /^\S+:\d+:\d+: TSL-E\d+ /.test(f.message)
      const at = f.ts.length === 0 ? (selfLocated ? "" : " (no TS declaration located)") : ` — at ${f.ts.map((t) => `${t.file}:${t.line}:${t.column} (${t.decl})`).join(", ")}`
      lines.push(`  ${lean}${f.message}${f.theorem === null ? "" : ` [in ${f.theorem}]`}${at}`)
    }
  }
  const refuted = refutedUnder(report.declarations as readonly DeclRow[])
  if (!gate) {
    // The row of a declaration has its own assumptions. A theorem rests on those of all it reaches too, so each has a row (T-P6-441).
    const theorems = report.theorems as readonly { readonly name: string; readonly status: string; readonly reason?: string; readonly assumptions: readonly string[]; readonly callers: readonly string[]; readonly reads: readonly string[]; readonly about: readonly string[]; readonly hypotheses: readonly { readonly kind: string; readonly binder: string; readonly type: string }[]; readonly inputs?: readonly TheoremInput[]; readonly boundaries: readonly TheoremBoundary[] }[]
    const kindOf = new Map((report.assumptions as readonly RegisterEntry[]).map((a) => [a.id, a.kind]))
    const statementOf = new Map((report.assumptions as readonly RegisterEntry[]).map((a) => [a.id, a.statement]))
    const declOf = new Map((report.declarations as readonly DeclRow[]).map((d) => [d.id, d]))
    const stopping = (about: readonly string[]): string[] => [...new Set(about.flatMap((id) => [id, ...(declOf.get(id)?.deps ?? [])]))].filter((id) => (declOf.get(id)?.modelFault ?? "none") !== "none").sort(byString).map(idName)
    // Beside UNPROVEN nothing is said of the model: nobody proved it there either.
    const standing = (t: { readonly status: string; readonly reason?: string; readonly about: readonly string[] }): string => {
      const by = refuted(t.about).map(idName).join(", ")
      return `${by === "" ? "" : `${t.status === "UNPROVEN" ? "," : " OF THE LEAN MODEL ONLY,"} REFUTED BY NODE in ${by}`}${t.reason === undefined ? "" : ` (${t.reason})`}`
    }
    const rowOf = new Map(theorems.map((t) => [t.name, `    ${t.name}: ${t.status}${standing(t)}${givenText(t)} · rests on ${t.assumptions.length === 0 ? "no assumption" : assumptionsText(t.assumptions, kindOf)}${functionInputsText(t.assumptions, statementOf)}${t.callers.length === 0 ? "" : ` · every caller of ${t.callers.map(idName).join(", ")} passes values of the declared types`}${t.reads.length === 0 ? "" : ` · no wrong value changes ${t.reads.map(idName).join(", ")}`}${boundariesText(t.boundaries, stopping(t.about))}`]))
    const alone = new Set(theorems.filter((t) => t.boundaries.includes(NOT_COMPARED_BOUNDARY)).map((t) => t.name))
    for (const d of (report.declarations as readonly DeclRow[])) {
      const ex = d.extraction.status === "refused" ? `refused ${d.extraction.codes.join(",")}` : "extracted"
      const tr = d.translation.status === "refused" ? `translator refused ${d.translation.codes.join(",")}` : d.translation.status
      const proven = d.theorems.filter((t) => t.status === "PROVEN").length
      const unchecked = d.theorems.filter((t) => alone.has(t.name)).length
      lines.push(`  ${d.id}: ${d.level.reached} · ${ex} · ${tr} · ${d.build} · ${proven} PROVEN / ${d.theorems.length} theorems${unchecked === 0 ? "" : ` (${unchecked} about a function never compared with Node)`}${stopMark(d)}${d.node === null ? "" : comparisonText(d.node)}${d.assumptions.length === 0 ? "" : ` · assumptions ${d.assumptions.join(" ")}`}${functionInputsText(d.assumptions, statementOf)}${runText(d.assumptions, kindOf)}`)
      for (const t of d.theorems) lines.push(rowOf.get(t.name)!)
    }
    // A theorem about nothing that has a row above: a lemma.
    const printed = new Set((report.declarations as readonly DeclRow[]).flatMap((d) => d.theorems.map((t) => t.name)))
    const lemmas = theorems.filter((t) => !printed.has(t.name))
    if (lemmas.length > 0) lines.push("  about no declaration above:")
    for (const t of lemmas) lines.push(rowOf.get(t.name)!)
  }
  // What a theorem rests on beside the model, or may: in gate mode too. A condition inside a value is no assumption (EL-COMP-013 §3), so
  // a constant that is only mentioned is named as well.
  for (const t of report.theorems as readonly { readonly name: string; readonly externals: readonly string[]; readonly keyOrder?: KeyOrder; readonly hypotheses: readonly { readonly externals: readonly string[] }[] }[]) {
    const order = (names: readonly string[]): string => keyOrderText(names.filter((e) => t.keyOrder?.externals.includes(e)).map(externalName), t.keyOrder?.by.map(idName) ?? [])
    const assumed = new Set(t.hypotheses.flatMap((h) => h.externals))
    const mentioned = t.externals.filter((e) => !assumed.has(e))
    if (assumed.size > 0) lines.push(`verify: theorem ${t.name} assumes something of ${[...assumed].sort(byString).map(externalName).join(", ")}, which the model does not define${order([...assumed].sort(byString))}`)
    if (mentioned.length > 0) lines.push(`verify: theorem ${t.name} mentions ${mentioned.map(externalName).join(", ")}, which the model does not define; no assumption about it was found in the statement${order(mentioned)}`)
  }
  pushAll(lines, neverLines("verify", report.theorems as Parameters<typeof neverLines>[1]))
  // What the text of a statement does not show and a library gave to it, in gate mode too.
  const line = (text: string): string => text.replace(/\s+/g, " ")
  for (const t of report.theorems as readonly { readonly name: string; readonly hides: readonly { readonly what: string; readonly in: string | null }[]; readonly full: string | null }[]) {
    if (t.hides.length === 0) continue
    lines.push(`verify: the printed statement of ${t.name} does not show: ${t.hides.map((h) => `${line(h.what)}${h.in === null ? "" : ` (in ${h.in})`}`).join("; ")}. What it means depends on that; in full it is: ${line(t.full!)}`)
  }
  const unplaced = (report.unplacedDivergences ?? []) as readonly string[]
  pushAll(lines, unplaced.map((key) => `verify: REFUTED BY NODE: ${key}: the DRT report has a divergence of it, and the project has no translated function of this name, so what it refutes is not known; run \`pnpm ts-lean drt --profile pr\` again`))
  pushAll(lines, refutedDeclarations(report).map(({ id, reason, theorems }) => `verify: REFUTED BY NODE: ${id}: ${reason}; ${theorems.length > 0 ? `theorems that rest on it: ${theorems.join(", ")}` : `no theorem rests on it, ${gate ? "and --gate fails for it" : "but verify --gate fails for it"}`}`))
  pushAll(lines, boundaryLines("verify", report.theorems as readonly { readonly name: string; readonly boundaries: readonly TheoremBoundary[] }[]))
  pushAll(lines, mergedLines("verify", report.theorems as readonly { readonly name: string; readonly assumptions: readonly string[]; readonly equates: boolean }[], new Map((report.assumptions as readonly RegisterEntry[]).map((a) => [a.id, a.statement]))))
  const built = (report.assumptions as readonly RegisterEntry[]).find((a) => a.id === PROOF_BUILD_ID)
  if (built !== undefined) lines.push(`verify: every theorem rests on the build of the proof library (${PROOF_BUILD_ID}): ${built.statement.includes(BEHIND_A_WALL) ? "its code ran behind a wall, and Lean's kernel checked its declarations as plain data; the wall, Lean and ts-lean are trusted for that" : "it runs code of the library, which can change what this report says; use only one that you trust"}`)
  const callers = (report.assumptions as readonly RegisterEntry[]).find((a) => a.id === CALLERS_ID)
  if (callers !== undefined) {
    lines.push(`verify: assumed of ${callers.decls.length} declarations (${CALLERS_ID}): every caller passes values of the declared types; TypeScript does not check this at run time (plain JavaScript, a cast, JSON). No list from a caller has an empty place: \`[3, , 2]\` is not the same as \`[3, undefined, 2]\`, and none has a member of its own in place of a built-in one, such as a \`map\`. No value contains itself: a ring of linked objects, or a child that holds its parent, is not covered, and a statement that a call ends depends on this`)
    const { constants, through } = callers.state!
    if (constants.length > 0) lines.push(`verify: a wrong value could also change ${constants.length} constants that hold an object (${constants.map(idName).join(", ")}). It could come through ${through.length} declarations, and every theorem that reads such a constant assumes ${CALLERS_ID} of all of them: ${through.map(idName).join(", ")}`)
  }
  // What the program is assumed not to do, told once (T-P6-490, T-P6-574).
  for (const a of report.assumptions as readonly RegisterEntry[]) if (isOfTheProgram(a.id)) lines.push(`verify: assumed of ${a.decls.length} declarations (${a.id}): ${entryText(a.statement)}`)
  // Every program is assumed the other module-wide ones; this one only where it runs code that nobody read (T-P6-521).
  for (const a of report.assumptions as readonly RegisterEntry[]) if (a.id === UNREAD_DEBUGGER_ID) lines.push(`verify: assumed of every declaration (${a.id}): ${entryText(a.statement)}`)
  // The schema input domains and their discharges (T-P5-12), in gate mode too: `ASSUMED → validated` is the claim.
  for (const a of report.assumptions as readonly (RegisterEntry & { readonly level: string })[]) {
    const d = a.discharge
    if (a.kind !== INPUT_DOMAIN_KIND || d === undefined) continue
    const detail = d.after === "validated" && d.evidence !== null
      ? `${d.evidence.cases} cases drawn from ${d.schema} in ${d.evidence.report} (profile ${d.evidence.profile}, seed ${d.evidence.seed}), every one accepted by Schema.is`
      : d.reason ?? ""
    lines.push(`verify: input domain ${a.id}: ${d.before} → ${d.after} (${detail})`)
  }
  const s = report.summary as Record<string, number>
  // In gate mode too, where no theorem has a line.
  const reasons = [...new Set((report.theorems as readonly { readonly reason?: string }[]).flatMap((t) => (t.reason === undefined ? [] : [t.reason])))]
  for (const why of reasons) if (/^(?:nothing is established|the run as a whole failed): /.test(why)) lines.push(`verify: ${(report.theorems as readonly { readonly reason?: string }[]).filter((t) => t.reason === why).length} of the theorems: ${why}`)
  lines.push(`verify: ${s.declarations} declarations: ${s.extracted} extracted, ${s.extractionRefused} refused by the front end; ${s.translated} translated, ${s.translationRefused} refused by the translator; ${s.built} built; ${s.theorems} theorems: ${s.proven} PROVEN${s.provenNotCompared === 0 ? "" : ` (${s.provenNotCompared} of them about a function that was never compared with Node)`}${s.conditional === undefined ? "" : `, ${s.conditional} CONDITIONAL`}, ${s.unproven} UNPROVEN (${s.theoremsWithExternalHypotheses} under external hypotheses, ${s.theoremsAboutNoDeclaration} lemmas about no declaration); ${s.declarationsWithProvenTheorems} declarations have PROVEN theorems`)
  if (s.provenUnderKeyedReads! > 0) lines.push(`verify: ${s.proven! - s.provenUnderKeyedReads!} theorems proven, and ${s.provenUnderKeyedReads} proven under the condition of the keyed reads (a:keyed-reads): none of the reads that it lists gives the built-in Function, or no code calls it with a text, and none gives code of Node that loads or runs code`)
  // Why, for the first ones: the report has their codes only. One that uses a refused one (`TSL-E507`) has its reason there.
  const reasoned = refusals.filter((r) => r.code !== "TSL-E507")
  for (const r of reasoned.slice(0, MOST_PLACES)) lines.push(`verify: no Lean for ${r.id}: ${r.code} ${r.message}`)
  if (reasoned.length > MOST_PLACES) lines.push(`verify: no Lean for ${reasoned.length - MOST_PLACES} more, which the report lists by their codes`)
  // TSL-C3 as the generality census counts it: the score of D-32 with what it is worth (T-P6-320), and the older count of H-15 beside it (T-P6-33).
  if (score !== null) lines.push(`verify: ${score}`)
  lines.push(`verify: ${tslC3Line(c3)}`)
  // Next to the score, what it rests on (T-P6-59, D-17): the located realm reliances, never the module-wide block.
  lines.push(`verify: ${realmRelianceLine(realm)}`)
  pushAll(lines, levelLines(report.declarations as readonly DeclRow[]).map((text) => `verify: ${text}`))
  const underTrust = (report.assumptions as readonly RegisterEntry[]).find((a) => a.id === PROOF_BUILD_ASSUMPTION)
  const refutedCount = (report.theorems as readonly { readonly boundaries: readonly TheoremBoundary[] }[]).filter((t) => t.boundaries.includes(FIDELITY_REFUTED_BOUNDARY)).length
  const withoutLean = s.extractionRefused! + s.translationRefused!
  const onlyOf = report.verdict !== "pass" || withoutLean === 0 ? "" : `; ${withoutLean} of ${s.declarations} declarations were refused, and nothing is claimed of them`
  lines.push(`verify: verdict ${String(report.verdict)}${refutedCount === 0 ? "" : `: Node refutes what ${refutedCount} of ${s.theorems} theorems rest on`}${unplaced.length === 0 ? "" : `: ${unplaced.length} divergences of the DRT report have no function here (above)`}${report.verdict === "pass" && exitCode(report, gate) !== 0 ? ", but --gate fails: Node refutes a function (above)" : ""}${underTrust === undefined ? "" : ` UNDER THE ASSUMPTION ${underTrust.id}: ${underTrust.statement}`}${onlyOf}`)
  if ((report.project as { readonly ownLibrary?: string }).ownLibrary === "changed") lines.push("verify: THE SOURCES OF TsLean, OR ITS LEAN, ARE NOT THE RELEASED ONES: what is proven holds of the library that lies here, and its compiled files were compared by their traces only. Who changes it runs `node scripts/gen-judge.mjs`")
  return lines.join("\n")
}

/** Removes what an earlier run wrote at `path`: a run that ends without a verdict must not leave it for the new answer (T-P6-757). What is no
 * regular file stays (`/dev/null`), and so does where a link of the system leads (`/dev/stdout`). A file that can be written and not removed, in a
 * folder that is closed or as a mount of its own, is emptied. */
function removeOld(path: string): void {
  if (/^\/(?:dev\/(?:std(?:in|out|err)$|fd\/)|proc\/)/.test(path) || statSync(path, { throwIfNoEntry: false })?.isFile() !== true) return
  try {
    rmSync(realpathSync(path), { force: true })
  } catch {
    try {
      writeFileSync(path, "")
    } catch (error) {
      throw new NoResult(`what an earlier run wrote is still at ${path}, for it can be neither removed nor emptied: ${(error as Error).message}`)
    }
  }
}

function writeReport(path: string, report: unknown): string {
  mkdirSync(dirname(path), { recursive: true })
  const text = toCanonicalJson(report)
  writeFileSync(path, text, "utf8")
  return text
}

/** Each declaration that Node refuted, how, and the theorems that rest on it. */
function refutedDeclarations(report: Record<string, unknown>): readonly { readonly id: string; readonly reason: string; readonly theorems: readonly string[] }[] {
  const rows = report.declarations as readonly DeclRow[]
  const under = refutedUnder(rows)
  const theorems = (report.theorems as readonly { readonly name: string; readonly about: readonly string[] }[]).map((t) => ({ name: t.name, under: under(t.about) }))
  return rows.flatMap((d) => (d.node?.compared !== "refuted" ? [] : [{ id: d.id, reason: d.node.reason!, theorems: theorems.filter((t) => t.under.includes(d.id)).map((t) => t.name) }]))
}

/** The report is the same with and without `--gate`, so a refuted function that no theorem rests on fails only the command. */
export const exitCode = (report: Record<string, unknown>, gate: boolean): 0 | 1 => (report.verdict === "pass" && !(gate && refutedDeclarations(report).length > 0) ? 0 : 1)

export const DIGEST_FORMAT = "tsl-report-digest/0"

/** The digest of a written `tsl-report/1` document (EL-COMP-013 §6): its
 * sha256 and size without the line that says how Lean got our own program
 * (which can differ from one machine to another; equal digests mean reports
 * that are byte-identical otherwise), plus the
 * claim-level content in a reviewable form: the verdict, the step statuses,
 * the summary, every theorem's status, the reason of each that is not PROVEN and the assumption register's ids. */
export function reportDigest(text: string): unknown {
  const report = JSON.parse(text) as {
    readonly verdict: string
    readonly steps: readonly ReportStep[]
    readonly summary: Readonly<Record<string, number>>
    readonly theorems: readonly { readonly name: string; readonly status: string; readonly reason?: string }[]
    readonly assumptions: readonly { readonly id: string; readonly kind: string }[]
  }
  const counted = text.replace(/^    "auditProgram": "[a-z]+",\n/m, "").replace(/^    "ownLibrary": "built again",\n/m, "")
  const reasons = report.theorems.flatMap((t) => (t.reason === undefined ? [] : [[t.name, t.reason] as const]))
  const bytes = new TextEncoder().encode(counted).length
  return {
    format: DIGEST_FORMAT,
    report: { format: REPORT_FORMAT, sha256: createHash("sha256").update(counted, "utf8").digest("hex"), bytes },
    verdict: report.verdict,
    steps: Object.fromEntries(report.steps.map((s) => [s.step, s.status])),
    summary: report.summary,
    theorems: Object.fromEntries(report.theorems.map((t) => [t.name, t.status])),
    ...(reasons.length === 0 ? {} : { reasons: Object.fromEntries(reasons) }),
    register: Object.fromEntries(report.assumptions.map((a) => [a.id, a.kind])),
  }
}

/** The evidence of one pipeline run as the report assembler reads it. */
export function evidenceContext(root: string, target: Pick<VerifyTarget, "layout" | "workspace" | "proofs" | "foreign">, evidence: VerifyEvidence): BuildContext {
  const intro = evidence.introspection !== null && !("failure" in evidence.introspection) ? evidence.introspection : null
  // The corpus' DRT evidence is its committed PR report (T-P5-12); a project has none.
  const drt = target.layout === CORPUS.layout ? { report: DRT_EVIDENCE, doc: readJson(join(root, DRT_EVIDENCE)) } : null
  return { root, lakeRoot: target.workspace, proofBase: target.foreign?.base ?? target.workspace, proofBuild: evidence.proofBuild, auditProgram: evidence.auditProgram, ownLibrary: evidence.ownLibrary, proofs: target.proofs, layout: target.layout, manifest: evidence.manifest, modules: evidence.modules, maps: evidence.maps, leanModules: evidence.leanModules, operations: evidence.operations, moduleBuilds: evidence.moduleBuilds, intro, drt }
}

/** The open failures, by task, of the two suites of false statements; the plan is not asked here (T-P6-320). */
const EXPECTED_FAILURES = "packages/translate/test/fixtures/unsound-programs/expected-failures.json"

/** A JSON file's value, or `null` when it is missing or not JSON. */
function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as unknown
  } catch {
    return null
  }
}

/** The `tsl-report/1` document of one pipeline run: evidence in, report out. */
export function reportOf(root: string, target: Pick<VerifyTarget, "layout" | "workspace" | "proofs" | "foreign">, evidence: VerifyEvidence): Record<string, unknown> {
  const steps: ReportStep[] = evidence.steps.map((s) => ({ step: s.step, status: s.status, detail: s.detail, failures: s.failures, ...(s.only === undefined ? {} : { only: s.only }) }))
  return assembleReport(evidenceContext(root, target, evidence), steps) as Record<string, unknown>
}

function finish(args: VerifyArgs, root: string, target: VerifyTarget, evidence: VerifyEvidence): { readonly code: number; readonly report: Record<string, unknown> | null } {
  const report = reportOf(root, target, evidence)
  const problems = validateReport(report)
  if (problems.length > 0) {
    // An internal inconsistency: the report is not written, and there is no verdict.
    for (const p of problems) console.error(`ts-lean internal error: invalid tsl-report/1: ${p}`)
    return { code: DEFECT_EXIT, report: null }
  }
  const text = writeReport(resolve(args.report), report)
  if (args.digest !== undefined) writeReport(resolve(args.digest), reportDigest(text))
  const counted = reportDeclarations(evidence.manifest, report.declarations as readonly DeclRow[])
  const refusals = evidence.maps.flatMap((m) => m.refused.flatMap((r) => (r.reporter === "translator" && r.tsirId !== null ? [{ id: r.tsirId, code: r.codes.join(","), message: r.message ?? "" }] : [])))
  const levels = new Map((report.declarations as readonly DeclRow[]).map((d) => [d.id, d.level.reached]))
  const score = runningScore(counted, evidence.manifest, (id) => levels.get(id), target.layout === CORPUS.layout)
  const validity = scoreValidity(readJson(join(root, EXPECTED_FAILURES)) as Readonly<Record<string, readonly string[]>> | null, null)
  console.log(textSummary(report, args.gate, tslC3(counted), realmReliance(counted, evidence.manifest.realmReliances), refusals, runningScoreLine(score, validity)))
  if (target.layout !== CORPUS.layout) console.log("verify: NOT COMPARED WITH NODE: this command never runs the program, so what is proven holds of its Lean model only. `ts-lean analyze --project <tsconfig>` runs the counterexamples it finds on both sides")
  else {
    const compared = readJson(join(root, DRT_EVIDENCE))
    const stale = staleComparison(DRT_EVIDENCE, compared, new Map(evidence.modules.map((m) => [m.path as string, moduleHash(m)])))
    if (compared === null) console.log(`verify: NOT COMPARED WITH NODE: ${DRT_EVIDENCE} is missing or cannot be read, so no function counts as compared. \`ts-lean drt --profile pr\` writes it`)
    else if (stale !== null) console.log(stale)
  }
  console.log(`verify: report ${args.report}${args.digest === undefined ? "" : `, digest ${args.digest}`}`)
  return { code: exitCode(report, args.gate), report }
}

/** What `runVerify` takes from outside: the Lean toolchain of the run (version-checked against the root), or an
 * exception for a missing or mismatched one. Default: the process toolchain, bounded. */
export interface VerifyDeps {
  readonly toolchain?: (root: string) => LeanToolchain
  /** The store of the user, where builds stay for the next run (T-P6-517); none with a toolchain of the caller, unless given. */
  readonly store?: string | null
}

/** The outermost directory of `dir` that does not exist yet (what creating `dir` creates); `null` when it exists. */
function firstMissing(dir: string): string | null {
  let missing: string | null = null
  for (let d = resolve(dir); statSync(d, { throwIfNoEntry: false }) === undefined; d = dirname(d)) {
    missing = d
    if (dirname(d) === d) break
  }
  return missing
}

/** `ts-lean verify`: arguments → a {@link VerifyTarget} → `runVerifyPipeline` → the report. */
export const runVerify = failingOnDefects(async (argv: readonly string[], deps: VerifyDeps = {}): Promise<number> => {
  const args = parseVerifyArgs(argv)
  if (typeof args === "string") {
    console.error(`error: ${args}`)
    console.error(VERIFY_HELP)
    return 2
  }
  if (args.help) {
    console.log(VERIFY_HELP)
    return 0
  }
  let timeoutSeconds: number
  try {
    timeoutSeconds = lakeTimeoutSeconds(args.lakeTimeout)
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`)
    return 2
  }
  // SIGINT and SIGTERM kill the lake the run started and remove what it created (T-RUN-13); installed for the run.
  const guard = installInterruptCleanup()
  try {
    return await verifyRun(args, deps, timeoutSeconds, guard)
  } catch (error) {
    if (guard.signal.aborted) throw error
    throw unexpected(error)
  } finally {
    guard.dispose()
  }
})

async function verifyRun(args: VerifyArgs, deps: VerifyDeps, timeoutSeconds: number, guard: InterruptGuard): Promise<number> {
  const root = resolve(args.root)
  const corpus = args.project === undefined || resolve(args.project) === resolve(root, CORPUS.tsconfig)
  const usage = (message: string): number => {
    console.error(`error: ${message}`)
    console.error(VERIFY_HELP)
    return 2
  }
  if (corpus) {
    for (const [given, flag] of [[args.workspace, "--workspace"], [args.namespace, "--namespace"], [args.proofDir, "--proof-dir"]] as const) {
      if (given !== undefined) return usage(`${flag} applies to --project only (the corpus has its committed workspace)`)
    }
  } else {
    if (args.lakeRoot !== undefined) return usage("--lake-root applies to the corpus only (a project's workspace is generated: give its proof library with --proofs and --proof-dir)")
    if (args.proofsGiven !== (args.proofDir !== undefined)) return usage("a project's proof library needs both --proofs <LeanLib> and --proof-dir <dir>")
  }
  /** Once a check was asked for, there is no other report at these paths than that of this run. A usage error asks for none. */
  const removeEarlier = (): void => {
    for (const path of [args.report, args.digest]) if (path !== undefined) removeOld(resolve(path))
  }
  const tc = await toolchain(root, deps, timeoutSeconds, guard.signal)
  if (typeof tc === "number") {
    removeEarlier()
    return tc
  }
  const kept = settleKeptLibrary(root)
  if ("problem" in kept) {
    removeEarlier()
    console.error(`verify: ${kept.problem}`)
    return 2
  }
  if (kept.removed !== null) console.error(`verify: ${kept.removed}`)
  let target: VerifyTarget
  const lakeRoot = resolve(args.lakeRoot ?? args.root)
  // The packages of the user are built in a folder of this run, which goes with it.
  const copies = corpus && lakeRoot !== root ? realpathSync(mkdtempSync(join(tmpdir(), "tsl-lake-root-"))) : null
  if (copies !== null) guard.track(copies)
  if (corpus) target = corpusTarget(root, { lakeRoot, proofs: args.proofs, copies })
  else {
    const workspace = resolve(args.workspace ?? join(dirname(resolve(args.report)), "workspace"))
    // A workspace this run creates is removed if the run is interrupted; one that existed is the user's and stays.
    const created = firstMissing(workspace)
    if (created !== null) guard.track(created)
    const made = projectTarget(root, resolve(args.project!), {
      workspace,
      namespace: args.namespace ?? PROJECT_LEAN_ROOT,
      proofs: args.proofsGiven && args.proofDir !== undefined ? { lib: args.proofs, dir: args.proofDir } : null,
    })
    if ("problem" in made) return usage(made.problem)
    target = made
  }
  const userStore = (): string | null => (deps.store !== undefined ? deps.store : deps.toolchain === undefined ? storeFolder() : null)
  const store = usedStore(userStore)
  let said = false
  if (store !== null) {
    const found = settleKeptLibrary(store)
    if ("problem" in found) {
      console.error(`verify: nothing is taken from earlier builds and nothing is kept: ${found.problem}`)
      said = true
    }
  } else if (deps.store === undefined && deps.toolchain === undefined && usedStore(() => "") !== null) {
    console.error("verify: nothing is kept for the next run: ~/.cache/ts-lean/builds cannot be made, or it or a folder on the way to it is a link or can be written by others")
  }
  removeEarlier()
  try {
    const evidence = await runVerifyPipeline(target, { toolchain: tc, signal: guard.signal, trustProofBuild: args.trustProofBuild, disturbed: kept.disturbed, store, userStore, onInterrupt: guard.onInterrupt })
    if (evidence.unkept !== null && !said) console.error(`verify: ${evidence.unkept}`)
    // A run that gave them up itself has looked before that, and what it says rests on its own packages by name.
    const disturbed = evidence.proofBuild?.wall === false ? null : kept.disturbed()
    if (disturbed !== null) {
      console.error(`verify: ${disturbed}`)
      return 2
    }
    const { code, report } = finish(args, root, target, evidence)
    if (report === null) return DEFECT_EXIT
    return evidence.refused ? 2 : code
  } finally {
    if (copies !== null) rmSync(copies, { recursive: true, force: true })
  }
}

/** The Lean toolchain of this run (every `lake` call bounded by `timeoutSeconds`), version-checked once against
 * `root`'s `lean-toolchain` without blocking the event loop; or exit code 2 (the hint printed, no report written) when
 * it is missing, is not the pinned version, cannot run or does not answer within the bound. */
async function toolchain(root: string, deps: VerifyDeps, timeoutSeconds: number, signal: AbortSignal): Promise<LeanToolchain | number> {
  try {
    if (deps.toolchain !== undefined) return deps.toolchain(root)
    const tc = boundedToolchain(timeoutSeconds)
    await checkToolchainVersionAsync(tc, root, { signal })
    return tc
  } catch (error) {
    if (signal.aborted) throw error
    if (error instanceof LeanToolchainMissing || error instanceof LeanToolchainMismatch) console.error(`verify: ${toolchainHint(error)}`)
    else if (error instanceof LeanToolchainError) console.error(`verify: ${lakeCallProblem("lean --version", error)}`)
    else throw error
    return 2
  }
}

/** Canonical CLI entry point (see main.ts dispatcher). */
export const run = runVerify
