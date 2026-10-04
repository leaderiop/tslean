import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import type { ModuleSourceMap, SourceMapEntry } from "@ts-lean/translate"
import type { SourceSpan, TsirModule } from "@ts-lean/tsir"
import { SCHEMA_VERSION, toCanonicalJson } from "@ts-lean/tsir"
import { leanRootProblem } from "@ts-lean/translate"
import { ProjectRefused, compareTree, extractTypeValid, formatDiagnostic, leanCorpusFiles, leanModuleSuffix, readTsirGoldens, staleTsirFiles, tsirGoldenFiles, writeLeanTree } from "../corpus.ts"
import type { GoldenManifest } from "../corpus.ts"
import { introspectionProgram, parseIntrospection } from "../introspect.ts"
import type { Introspection, IntrospectedTheorem } from "../introspect.ts"
import { LeanToolchainError, LeanToolchainMismatch, LeanToolchainMissing, checkToolchainVersion, processToolchain, resolveLake, toolchainHint } from "../lean/index.ts"
import type { LeanRun, LeanToolchain } from "../lean/index.ts"

/** `ts-lean verify` (T-P2-10): extract → translate → `lake build` → the
 * axiom audit → theorem status, written as a `tsl-report/0` document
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
 * theorem names what it rests on: its external hypotheses (binders
 * constraining opaque externals), its premises, and the assumption-register
 * entries of every corpus declaration its statement reaches (realm
 * assumptions, realm-assumption-6 reliances, `//@ exact` boundaries and other
 * trust points, fixture deviations), and the model-fault boundary.
 *
 * Every step runs; a step that cannot run (its input failed) is recorded as
 * `skipped`, and the verdict is `pass` only when every step passed. Exit
 * codes: 0 pass; 1 a step failed or was skipped; 2 usage error, or the
 * project was refused before anything could be checked. */

export const REPORT_FORMAT = "tsl-report/0"
const ALLOWED_AXIOMS: ReadonlySet<string> = new Set(["propext", "Classical.choice", "Quot.sound"])
/** The opaque externals of a generated library (`<Root>.External.`). */
const externalPrefix = (root: string): string => `${root}.External.`

/** The repository corpus: the only project with committed TSIR goldens, a
 * Lean corpus and proofs. Paths are relative to `--root`. */
const CORPUS = {
  sourceRoot: "fixtures",
  tsconfig: "fixtures/tsconfig.json",
  prefix: "apps/",
  source: "fixtures/tsconfig.json",
  scope: "fixtures/apps",
  goldens: "fixtures/golden/tsir",
  leanRoot: "lean",
  provenance: "fixtures/README.md",
} as const

/** A verified project as the report names it: its tsconfig, the directory
 * TypeScript file names are relative to (`sourceRoot`: the report prefixes
 * them with it), the scope, the root namespace of its generated Lean, and the
 * provenance table whose fixture deviations enter the register (the corpus
 * only). */
export interface ProjectLayout {
  readonly tsconfig: string
  readonly sourceRoot: string
  readonly scope: string
  readonly leanRoot: string
  readonly provenance: string | null
}

const CORPUS_LAYOUT: ProjectLayout = { tsconfig: CORPUS.tsconfig, sourceRoot: CORPUS.sourceRoot, scope: CORPUS.scope, leanRoot: "TsLeanCorpus", provenance: CORPUS.provenance }

/** A TypeScript file name (relative to the project) as the report names it. */
const tsPath = (sourceRoot: string, file: string): string => (sourceRoot === "." || sourceRoot === "" ? file : `${sourceRoot}/${file}`)

/** The root namespace a generated project takes when none is given. */
export const PROJECT_LEAN_ROOT = "TsLeanProject"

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
  gate: boolean
  help: boolean
}

export function parseVerifyArgs(argv: readonly string[]): VerifyArgs | string {
  const args: VerifyArgs = { root: ".", proofs: "TsLeanProofs", proofsGiven: false, report: ".reports/tsl/verify/report.json", gate: false, help: false }
  const valued = new Set(["--root", "--lake-root", "--proofs", "--proof-dir", "--report", "--digest", "--project", "-p", "--workspace", "--namespace"])
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]!
    const value = (): string | undefined => argv[++i]
    if (a === "--gate") args.gate = true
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
      else args.project = v
    } else return `unknown option ${a}`
  }
  if (!/^[A-Z][A-Za-z0-9_]*$/.test(args.proofs)) return `--proofs must be a Lean library name, got ${args.proofs}`
  if (args.namespace !== undefined) {
    const problem = leanRootProblem(args.namespace)
    if (problem !== null) return `--namespace: ${problem}`
  }
  return args
}

export const VERIFY_HELP = `ts-lean verify — extract, translate, build, audit and report theorem status

Usage: ts-lean verify [--gate] [--report <file>] [--digest <file>] [--root <dir>]
                      [--lake-root <dir>] [--proofs <LeanLib>]
       ts-lean verify --project <tsconfig> [--workspace <dir>] [--namespace <Root>]
                      [--proofs <LeanLib> --proof-dir <dir>] [--gate] [--report <file>]
                      [--digest <file>] [--root <dir>]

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
  --report <file>        tsl-report/0 output (default .reports/tsl/verify/report.json)
  --digest <file>        also write the report's digest (tsl-report-digest/0:
                         its sha256 and size, the verdict, the step statuses,
                         the summary, every theorem's status and the register
                         ids), the form the corpus golden is kept in
  --root <dir>           Repository root holding the corpus and TsLean (default .)
  --lake-root <dir>      Lake workspace holding the proof library (default
                         --root; the corpus only)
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
  --help, -h             Show this help

Exit codes:
  0  every step passed
  1  a step failed or was skipped (the report says which, with TS locations)
  2  usage error, or the project was refused before anything was checked
     (e.g. ill-typed: TSL-E001 at its TypeScript location)`

/* ---------------- report shape (EL-COMP-013) ---------------- */

type StepName = "extract" | "translate" | "build" | "audit" | "theorems"
type StepStatus = "pass" | "fail" | "skipped"

interface Location { readonly file: string; readonly line: number; readonly column: number }

export interface ReportFailure {
  readonly message: string
  readonly lean: Location | null
  readonly theorem: string | null
  readonly ts: readonly { readonly decl: string; readonly file: string; readonly line: number; readonly column: number }[]
}

export interface ReportStep {
  readonly step: StepName
  readonly status: StepStatus
  readonly detail: string
  readonly failures: readonly ReportFailure[]
}

interface RegisterEntry {
  id: string
  kind: string
  statement: string
  scope: "module" | "declaration" | "theorem"
  modules: string[]
  decls: string[]
  source: Location | null
}

/* ---------------- process helpers ---------------- */

function runTool(command: string, args: readonly string[], cwd: string): { readonly status: number; readonly output: string } {
  const r = spawnSync(command, args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
  return { status: r.error !== undefined ? 1 : (r.status ?? 1), output: `${r.stdout ?? ""}${r.stderr ?? ""}${r.error !== undefined ? String(r.error) : ""}` }
}

const toPosix = (p: string): string => p.split("\\").join("/")

/** `to` relative to `from` (both absolute), `/`-separated; `""` when equal. */
function relative(from: string, to: string): string {
  const a = toPosix(from).split("/").filter((x) => x !== "")
  const b = toPosix(to).split("/").filter((x) => x !== "")
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1
  return [...a.slice(i).map(() => ".."), ...b.slice(i)].join("/")
}

const fileExists = (path: string): boolean => {
  try {
    readFileSync(path, "utf8")
    return true
  } catch {
    return false
  }
}

function lakeSrcDir(lakeRoot: string, lib: string): string {
  const lakefile = readFileSync(join(lakeRoot, "lakefile.toml"), "utf8")
  for (const block of lakefile.split(/^\s*\[\[lean_lib\]\]\s*$/m).slice(1)) {
    if (/^\s*name\s*=\s*"([^"]+)"\s*$/m.exec(block)?.[1] !== lib) continue
    return /^\s*srcDir\s*=\s*"([^"]+)"\s*$/m.exec(block)?.[1] ?? "."
  }
  throw new Error(`library ${lib} is not declared in ${join(lakeRoot, "lakefile.toml")}`)
}

/* ---------------- source mapping of failures ---------------- */

interface SourceIndex {
  /** Lean module name → its source map. */
  readonly byModule: ReadonlyMap<string, ModuleSourceMap>
  /** Lean declaration name → source-map entry. */
  readonly byLean: ReadonlyMap<string, SourceMapEntry>
  /** TSIR id → source-map entry. */
  readonly byId: ReadonlyMap<string, SourceMapEntry>
}

function indexMaps(maps: readonly ModuleSourceMap[], root: string): SourceIndex {
  const byModule = new Map<string, ModuleSourceMap>()
  const byLean = new Map<string, SourceMapEntry>()
  const byId = new Map<string, SourceMapEntry>()
  for (const m of maps) {
    byModule.set(`${root}.${leanModuleSuffix(m.module)}`, m)
    for (const e of m.entries) {
      byLean.set(e.lean, e)
      byId.set(e.tsirId, e)
    }
  }
  return { byModule, byLean, byId }
}

/** The source-map entry of a Lean constant, or of the declaration it belongs
 * to (`Record_X.mk` → `Record_X`). */
function entryOf(index: SourceIndex, lean: string): SourceMapEntry | undefined {
  let name = lean
  for (;;) {
    const hit = index.byLean.get(name)
    if (hit !== undefined) return hit
    const dot = name.lastIndexOf(".")
    if (dot <= 0) return undefined
    name = name.slice(0, dot)
  }
}

const DECL_START = /^(?:@\[[^\]]*\]\s*)?(?:(?:private|protected|noncomputable|nonrec|partial|unsafe)\s+)*(theorem|lemma|def|abbrev|instance|example|structure|inductive|class|opaque|axiom)\b\s*([^\s:({[]*)/

/** The TS declarations a failure at `file:line` is about. In a corpus Lean
 * module: the declaration whose Lean text contains the line (source map). In
 * a proof file: the corpus declarations named in the enclosing Lean
 * declaration's text, resolved in the corpus modules the file imports. */
function locateLean(
  index: SourceIndex,
  lakeRoot: string,
  loc: Location,
  layout: ProjectLayout,
): { readonly theorem: string | null; readonly ts: ReportFailure["ts"] } {
  const root = layout.leanRoot
  const asTs = (e: SourceMapEntry): ReportFailure["ts"][number] | null =>
    e.ts === null ? null : { decl: e.tsirId, file: tsPath(layout.sourceRoot, e.ts.file), line: e.ts.line, column: e.ts.column }
  const corpusMatch = new RegExp(`(?:^|/)${root}/(.+)\\.lean$`).exec(loc.file)
  if (corpusMatch !== null) {
    const map = index.byModule.get(`${root}.${corpusMatch[1]!.split("/").join(".")}`)
    const entry = map?.entries.filter((e) => e.leanLine <= loc.line).sort((a, b) => b.leanLine - a.leanLine)[0]
    const ts = entry === undefined ? null : asTs(entry)
    return { theorem: null, ts: ts === null ? [] : [ts] }
  }
  let text: string
  try {
    text = readFileSync(join(lakeRoot, loc.file), "utf8")
  } catch {
    return { theorem: null, ts: [] }
  }
  const lines = text.split("\n")
  let start = Math.min(loc.line, lines.length) - 1
  while (start > 0 && !DECL_START.test(lines[start]!)) start -= 1
  let end = Math.max(start + 1, loc.line)
  while (end < lines.length && !DECL_START.test(lines[end]!)) end += 1
  const head = DECL_START.exec(lines[start] ?? "")
  const theorem = head?.[2] !== undefined && head[2] !== "" ? head[2] : null
  const imported = [...text.matchAll(new RegExp(`^import\\s+(${root}\\.\\S+)`, "gm"))].map((m) => m[1]!).filter((m) => index.byModule.has(m))
  const shortNames = new Map<string, SourceMapEntry>()
  for (const mod of imported) {
    for (const e of index.byModule.get(mod)!.entries) {
      shortNames.set(e.lean.slice(mod.length + 1), e)
      shortNames.set(e.lean, e)
    }
  }
  const found = new Map<string, ReportFailure["ts"][number]>()
  const body = lines.slice(start, end).join("\n").replace(/--.*$/gm, "")
  for (const token of body.match(/[A-Za-z_][A-Za-z0-9_'.]*/g) ?? []) {
    const e = shortNames.get(token)
    if (e === undefined || e.kind === "type") continue
    const ts = asTs(e)
    if (ts !== null) found.set(e.tsirId, ts)
  }
  return { theorem, ts: [...found.values()].sort((a, b) => (a.decl < b.decl ? -1 : a.decl > b.decl ? 1 : 0)) }
}

/** A failed `lake build`'s error diagnostics → located failures. Each message
 * is the first line of the diagnostic's (a continuation is not reported). */
function lakeFailures(run: LeanRun, lakeRoot: string, index: SourceIndex, layout: ProjectLayout): ReportFailure[] {
  const out: ReportFailure[] = []
  for (const d of run.diagnostics) {
    if (d.severity !== "error") continue
    const lean = { file: d.file, line: d.line, column: d.column }
    const { theorem, ts } = locateLean(index, lakeRoot, lean, layout)
    out.push({ message: (d.message.split("\n")[0] ?? "").trim(), lean, theorem, ts })
  }
  if (out.length === 0) {
    out.push({ message: run.lines.slice(-5).join(" | "), lean: null, theorem: null, ts: [] })
  }
  return out
}

/* ---------------- the report ---------------- */

interface DeclRow {
  readonly id: string
  readonly module: string
  readonly kind: "function" | "constant" | "type" | "value"
  readonly span: SourceSpan | null
  readonly extraction: { readonly status: "extracted" | "refused"; readonly codes: readonly string[] }
  readonly translation: { readonly status: "translated" | "refused" | "not-reached" | "missing"; readonly codes: readonly string[]; readonly lean: string | null }
  build: "built" | "missing" | "not-reached" | "not-determined"
  modelFault: "possible" | "none" | "not-determined"
  opaques: readonly string[]
  deps: readonly string[]
  assumptions: string[]
  theorems: { readonly name: string; readonly status: string }[]
}

function moduleOf(id: string): string {
  return id.slice(id.indexOf(":") + 1, id.indexOf("#"))
}

const spanContains = (outer: SourceSpan, inner: SourceSpan): boolean =>
  outer.file === inner.file && outer.start <= inner.start && inner.end <= outer.end

const byString = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** Fixture deviations (e.g. H-11 option A): provenance rows of
 * `fixtures/README.md` that say the fixture **Deviates from** its origin. */
function fixtureDeviations(root: string, file: string): { module: string; gate: string | null; row: number }[] {
  let text: string
  try {
    text = readFileSync(join(root, file), "utf8")
  } catch {
    return []
  }
  const out: { module: string; gate: string | null; row: number }[] = []
  text.split("\n").forEach((line, i) => {
    const m = /^\|\s*`([^`]+\.ts)`\s*\|/.exec(line)
    if (m === null || !/\*\*Deviates from/.test(line)) return
    out.push({ module: m[1]!, gate: /\bgate (H-\d+)/.exec(line)?.[1] ?? null, row: i + 1 })
  })
  return out
}

export interface BuildContext {
  readonly root: string
  readonly lakeRoot: string
  /** The proof library, or `null` when a project is verified without one. */
  readonly proofs: string | null
  /** The verified project (default: the repository corpus). */
  readonly layout?: ProjectLayout
  readonly manifest: GoldenManifest
  readonly modules: readonly TsirModule[]
  readonly maps: readonly ModuleSourceMap[]
  readonly intro: Introspection | null
}

export function assembleReport(ctx: BuildContext, steps: readonly ReportStep[]): unknown {
  const layout = ctx.layout ?? CORPUS_LAYOUT
  const EXTERNAL_PREFIX = externalPrefix(layout.leanRoot)
  const index = indexMaps(ctx.maps, layout.leanRoot)
  const buildPassed = steps.find((s) => s.step === "build")?.status === "pass" && ctx.intro !== null
  const declInfo = new Map((ctx.intro?.decls ?? []).map((d) => [d.lean, d]))
  const register = new Map<string, RegisterEntry>()
  const addRegister = (e: Omit<RegisterEntry, "modules" | "decls">, module: string | null, decl: string | null): string => {
    const existing = register.get(e.id)
    const entry = existing ?? { ...e, modules: [], decls: [] }
    if (existing === undefined) register.set(e.id, entry)
    if (module !== null && !entry.modules.includes(module)) entry.modules.push(module)
    if (decl !== null && !entry.decls.includes(decl)) entry.decls.push(decl)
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
        build: entry === undefined ? "not-reached" : !buildPassed ? "not-determined" : info?.present === true ? "built" : "missing",
        modelFault: info?.present !== true ? "not-determined" : info.fault === true || (info.opaques ?? []).length > 0 ? "possible" : "none",
        opaques: info?.opaques ?? [],
        deps: [...new Set((info?.deps ?? []).map((l) => entryOf(index, l)?.tsirId).filter((x): x is string => x !== undefined && x !== d.id))].sort(byString),
        assumptions: [],
        theorems: [],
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
      opaques: [],
      deps: [],
      assumptions: [],
      theorems: [],
    })
  }
  rows.sort((a, b) => byString(a.id, b.id))
  const rowById = new Map(rows.map((r) => [r.id, r]))

  // The assumption register: TSIR module assumptions (realm assumptions are
  // module-wide; the others are attributed to the declaration whose span
  // contains them, or that names them, e.g. `a:exact.<fn>.<param>`).
  for (const mod of ctx.modules) {
    const owners = [...mod.functions, ...mod.constants].map((f) => ({ id: f.id as string, span: f.span, text: JSON.stringify(f) }))
    for (const a of mod.assumptions) {
      const reliance = ctx.manifest.realmReliances.find((r) => r.id === a.id)
      let decl: string | null = reliance?.decl ?? null
      const exact = /^a:exact\.([^.]+)\./.exec(a.id)
      if (decl === null && exact !== null) decl = `v:${mod.path}#${exact[1]}`
      if (decl === null && !/^a:realm\.\d+$/.test(a.id)) {
        const inside = owners.filter((o) => spanContains(o.span, a.span)).sort((x, y) => (x.span.end - x.span.start) - (y.span.end - y.span.start))[0]
        const naming = owners.find((o) => o.text.includes(JSON.stringify(a.id)))
        decl = inside?.id ?? naming?.id ?? null
      }
      const kind = /^a:realm\.\d+$/.test(a.id) ? "realm" : reliance !== undefined ? "realm-reliance" : exact !== null ? "exact-boundary" : a.k
      const id = addRegister({ id: a.id, kind, statement: a.note, scope: decl === null ? "module" : "declaration", source: a.span === undefined ? null : { file: tsPath(layout.sourceRoot, a.span.file), line: a.span.line, column: a.span.column } }, mod.path, decl)
      if (kind === "realm") {
        // Module-wide: a single register row lists the modules; the per-module
        // source location of the first one is kept (every module carries it).
        register.get(id)!.source = null
      }
      for (const row of rows) {
        if (row.module !== mod.path) continue
        if (decl === null ? true : row.id === decl) row.assumptions.push(id)
      }
    }
  }
  const provenance = layout.provenance
  if (provenance !== null) for (const dev of fixtureDeviations(ctx.root, provenance)) {
    const id = `d:fixture.${dev.module}`
    addRegister({ id, kind: "fixture-deviation", statement: `the fixture deviates from its origin (${provenance} provenance row${dev.gate === null ? "" : `, human gate ${dev.gate}`}): theorems about it are about the fixture as changed`, scope: "module", source: { file: provenance, line: dev.row, column: 1 } }, dev.module, null)
    for (const row of rows) if (row.module === dev.module) row.assumptions.push(id)
  }
  const hypDefs = new Map((ctx.intro?.hypotheses ?? []).map((h) => [h.constant, h]))
  const proofDir = (() => {
    if (ctx.proofs === null) return "."
    try {
      return lakeSrcDir(ctx.lakeRoot, ctx.proofs)
    } catch {
      return "."
    }
  })()
  const moduleFile = (leanModule: string): string => toPosix(join(proofDir, `${leanModule.split(".").join("/")}.lean`))

  // Theorems: only what exists in the built environment.
  const kernelChecked = ctx.intro?.kernel.ok === true
  const theorems = (ctx.intro?.theorems ?? []).map((t: IntrospectedTheorem) => {
    const proven = kernelChecked && t.axioms.every((a) => ALLOWED_AXIOMS.has(a))
    const about = [...new Set(t.about.map((l) => entryOf(index, l)?.tsirId).filter((x): x is string => x !== undefined))].sort(byString)
    const externals = [...new Set([...t.about.filter((l) => l.startsWith(EXTERNAL_PREFIX)), ...t.hypotheses.flatMap((h) => h.externals)])].sort(byString)
    const reach = new Set<string>(about)
    for (const id of about) for (const dep of rowById.get(id)?.deps ?? []) reach.add(dep)
    const assumptions = new Set<string>()
    let fault = false
    for (const id of reach) {
      const row = rowById.get(id)
      if (row === undefined) continue
      for (const a of row.assumptions) assumptions.add(a)
      if (row.modelFault !== "none") fault = true
    }
    const hypotheses = t.hypotheses.map((h) => {
      if (h.kind !== "external") return { binder: h.binder, kind: h.kind, constant: h.constant, externals: h.externals, type: h.type, register: null }
      const constant = h.constant
      const id = `h:${constant ?? h.type}`
      const def = constant === null ? undefined : hypDefs.get(constant)
      addRegister({
        id,
        kind: "external-hypothesis",
        statement: `a hypothesis on opaque external(s) ${h.externals.map((e) => (e.startsWith(EXTERNAL_PREFIX) ? e.slice(EXTERNAL_PREFIX.length) : e)).join(", ")}: ${h.type}`,
        scope: "theorem",
        source: def === undefined ? null : { file: moduleFile(def.module), line: def.line, column: 1 },
      }, null, null)
      assumptions.add(id)
      return { binder: h.binder, kind: h.kind, constant: h.constant, externals: h.externals, type: h.type, register: id }
    })
    const status = proven ? "PROVEN" : "UNPROVEN"
    for (const id of about) rowById.get(id)?.theorems.push({ name: t.name, status })
    return {
      name: t.name,
      file: moduleFile(t.module),
      line: t.line,
      status,
      kernelChecked,
      axioms: t.axioms,
      about,
      externals,
      hypotheses,
      assumptions: [...assumptions].sort(byString),
      boundaries: fault ? ["model-fault"] : [],
      statement: t.statement,
    }
  })
  if (theorems.some((t) => t.boundaries.length > 0)) {
    addRegister({
      id: "b:model-fault",
      kind: "model-boundary",
      statement: "the Lean model stops with a model fault (TsLean.JsFault.model: unsafeNumber, nonIntegral, signOfZero, unsupported) where JavaScript computes outside it, and an opaque external may return anything; a theorem speaks about the JavaScript behaviour on such inputs only as far as its statement says",
      scope: "theorem",
      source: null,
    }, null, null)
  }
  for (const row of rows) {
    row.assumptions = [...new Set(row.assumptions)].sort(byString)
    row.theorems.sort((a, b) => byString(a.name, b.name))
  }
  for (const e of register.values()) {
    e.modules.sort(byString)
    e.decls.sort(byString)
  }

  const count = <T,>(xs: readonly T[], p: (x: T) => boolean): number => xs.filter(p).length
  const verdict = steps.every((s) => s.status === "pass") ? "pass" : "fail"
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
      proofLibrary: ctx.proofs,
      claimLevels: {
        PROVEN: "a Lean theorem that exists in the built proof library, replayed through the kernel with everything it depends on outside the Lean toolchain, axioms within {propext, Classical.choice, Quot.sound}; it holds under the assumptions and hypotheses listed with it",
        UNPROVEN: "a theorem whose axioms include anything else (e.g. sorryAx), or that the kernel replay did not check; never a claim",
      },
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
      theorems: theorems.length,
      proven: count(theorems, (t) => t.status === "PROVEN"),
      unproven: count(theorems, (t) => t.status !== "PROVEN"),
      theoremsAboutNoDeclaration: count(theorems, (t) => t.about.length === 0),
      theoremsWithExternalHypotheses: count(theorems, (t) => t.hypotheses.some((h) => h.kind === "external")),
    },
    assumptions: [...register.values()].sort((a, b) => byString(a.id, b.id)),
    declarations: rows,
    theorems,
  }
}

/* ---------------- tsl-report/0 validation ---------------- */

/** Structural validation of a `tsl-report/0` document (EL-COMP-013 §3): every
 * required key with its type, no undeclared key, and the claim invariants
 * (a PROVEN theorem has only allowed axioms; a `pass` verdict has every step
 * passed). Returns the problems (empty when valid). */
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
  if (!keys("report", report, ["format", "verdict", "project", "steps", "summary", "assumptions", "declarations", "theorems"])) return problems
  if (report.format !== REPORT_FORMAT) problems.push(`report.format: ${JSON.stringify(report.format)} is not ${REPORT_FORMAT}`)
  oneOf("report.verdict", report.verdict, ["pass", "fail"])
  if (keys("report.project", report.project, ["tsconfig", "sourceRoot", "scope", "tsirSchemaVersion", "tsirProducedVersion", "leanToolchain", "proofLibrary", "claimLevels"])) {
    for (const k of ["tsconfig", "sourceRoot", "scope", "tsirSchemaVersion", "tsirProducedVersion", "leanToolchain"]) str(`report.project.${k}`, report.project[k])
    // A project verified without a proof library states it (`null`).
    if (report.project.proofLibrary !== null) str("report.project.proofLibrary", report.project.proofLibrary)
    if (keys("report.project.claimLevels", report.project.claimLevels, ["PROVEN", "UNPROVEN"])) {
      str("report.project.claimLevels.PROVEN", report.project.claimLevels.PROVEN)
      str("report.project.claimLevels.UNPROVEN", report.project.claimLevels.UNPROVEN)
    }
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
  if (!Array.isArray(report.steps)) problems.push("report.steps: not an array")
  else {
    if (JSON.stringify(report.steps.map((s) => (obj(s) ? s.step : null))) !== JSON.stringify(stepNames)) problems.push(`report.steps: must be exactly ${stepNames.join(", ")} in order`)
    report.steps.forEach((s, i) => {
      if (!keys(`report.steps[${i}]`, s, ["step", "status", "detail", "failures"])) return
      oneOf(`report.steps[${i}].status`, s.status, ["pass", "fail", "skipped"])
      str(`report.steps[${i}].detail`, s.detail)
      if (!Array.isArray(s.failures)) problems.push(`report.steps[${i}].failures: not an array`)
      else s.failures.forEach((f, j) => failureOk(`report.steps[${i}].failures[${j}]`, f))
    })
    const allPass = report.steps.every((s) => obj(s) && s.status === "pass")
    if ((report.verdict === "pass") !== allPass) problems.push("report.verdict: must be pass exactly when every step passed")
  }
  const summaryKeys = ["declarations", "extracted", "extractionRefused", "translated", "translationRefused", "built", "declarationsWithProvenTheorems", "theorems", "proven", "unproven", "theoremsAboutNoDeclaration", "theoremsWithExternalHypotheses"]
  if (keys("report.summary", report.summary, summaryKeys)) {
    for (const k of summaryKeys) if (typeof report.summary[k] !== "number") problems.push(`report.summary.${k}: not a number`)
  }
  if (!Array.isArray(report.assumptions)) problems.push("report.assumptions: not an array")
  else report.assumptions.forEach((a, i) => {
    if (!keys(`report.assumptions[${i}]`, a, ["id", "kind", "statement", "scope", "modules", "decls", "source"])) return
    str(`report.assumptions[${i}].id`, a.id)
    str(`report.assumptions[${i}].kind`, a.kind)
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
    if (!keys(at, d, ["id", "module", "kind", "span", "extraction", "translation", "build", "modelFault", "opaques", "deps", "assumptions", "theorems"])) return
    str(`${at}.id`, d.id)
    oneOf(`${at}.kind`, d.kind, ["function", "constant", "type", "value"])
    if (keys(`${at}.extraction`, d.extraction, ["status", "codes"])) oneOf(`${at}.extraction.status`, d.extraction.status, ["extracted", "refused"])
    if (keys(`${at}.translation`, d.translation, ["status", "codes", "lean"])) oneOf(`${at}.translation.status`, d.translation.status, ["translated", "refused", "not-reached", "missing"])
    oneOf(`${at}.build`, d.build, ["built", "missing", "not-reached", "not-determined"])
    oneOf(`${at}.modelFault`, d.modelFault, ["possible", "none", "not-determined"])
    strArr(`${at}.opaques`, d.opaques)
    strArr(`${at}.deps`, d.deps)
    strArr(`${at}.assumptions`, d.assumptions)
    if (Array.isArray(d.assumptions)) for (const a of d.assumptions) if (!registered.has(a)) problems.push(`${at}.assumptions: ${String(a)} is not in the register`)
    if (!Array.isArray(d.theorems)) problems.push(`${at}.theorems: not an array`)
    else d.theorems.forEach((t, j) => {
      if (keys(`${at}.theorems[${j}]`, t, ["name", "status"])) oneOf(`${at}.theorems[${j}].status`, t.status, ["PROVEN", "UNPROVEN"])
    })
  })
  if (!Array.isArray(report.theorems)) problems.push("report.theorems: not an array")
  else report.theorems.forEach((t, i) => {
    const at = `report.theorems[${i}]`
    if (!keys(at, t, ["name", "file", "line", "status", "kernelChecked", "axioms", "about", "externals", "hypotheses", "assumptions", "boundaries", "statement"])) return
    str(`${at}.name`, t.name)
    oneOf(`${at}.status`, t.status, ["PROVEN", "UNPROVEN"])
    strArr(`${at}.axioms`, t.axioms)
    if (typeof t.kernelChecked !== "boolean") problems.push(`${at}.kernelChecked: not a boolean`)
    if (t.status === "PROVEN" && Array.isArray(t.axioms) && t.axioms.some((a) => !ALLOWED_AXIOMS.has(String(a)))) problems.push(`${at}: PROVEN with a disallowed axiom`)
    if (t.status === "PROVEN" && t.kernelChecked !== true) problems.push(`${at}: PROVEN without the kernel replay`)
    strArr(`${at}.about`, t.about)
    strArr(`${at}.externals`, t.externals)
    strArr(`${at}.assumptions`, t.assumptions)
    if (Array.isArray(t.assumptions)) for (const a of t.assumptions) if (!registered.has(a)) problems.push(`${at}.assumptions: ${String(a)} is not in the register`)
    strArr(`${at}.boundaries`, t.boundaries)
    str(`${at}.statement`, t.statement)
    if (!Array.isArray(t.hypotheses)) problems.push(`${at}.hypotheses: not an array`)
    else t.hypotheses.forEach((h, j) => {
      if (!keys(`${at}.hypotheses[${j}]`, h, ["binder", "kind", "constant", "externals", "type", "register"])) return
      oneOf(`${at}.hypotheses[${j}].kind`, h.kind, ["premise", "external"])
      if (h.kind === "external" && (typeof h.register !== "string" || !registered.has(h.register))) problems.push(`${at}.hypotheses[${j}]: an external hypothesis must be in the register`)
    })
  })
  return problems
}

/* ---------------- the command ---------------- */

function step(stepName: StepName, status: StepStatus, detail: string, failures: readonly ReportFailure[] = []): ReportStep {
  return { step: stepName, status, detail, failures }
}

const skipped = (name: StepName, why: string): ReportStep => step(name, "skipped", `skipped: ${why}`)

function textSummary(report: Record<string, unknown>, gate: boolean): string {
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
  if (!gate) {
    for (const d of (report.declarations as readonly DeclRow[])) {
      const ex = d.extraction.status === "refused" ? `refused ${d.extraction.codes.join(",")}` : "extracted"
      const tr = d.translation.status === "refused" ? `translator refused ${d.translation.codes.join(",")}` : d.translation.status
      const proven = d.theorems.filter((t) => t.status === "PROVEN").length
      lines.push(`  ${d.id}: ${ex} · ${tr} · ${d.build} · ${proven} PROVEN / ${d.theorems.length} theorems${d.assumptions.length === 0 ? "" : ` · assumptions ${d.assumptions.join(" ")}`}`)
    }
  }
  const s = report.summary as Record<string, number>
  lines.push(`verify: ${s.declarations} declarations: ${s.extracted} extracted, ${s.extractionRefused} refused by the front end; ${s.translated} translated, ${s.translationRefused} refused by the translator; ${s.built} built; ${s.theorems} theorems: ${s.proven} PROVEN, ${s.unproven} UNPROVEN (${s.theoremsWithExternalHypotheses} under external hypotheses, ${s.theoremsAboutNoDeclaration} lemmas about no declaration); ${s.declarationsWithProvenTheorems} declarations have PROVEN theorems`)
  lines.push(`verify: verdict ${String(report.verdict)}`)
  return lines.join("\n")
}

function writeReport(path: string, report: unknown): string {
  mkdirSync(dirname(path), { recursive: true })
  const text = toCanonicalJson(report)
  writeFileSync(path, text, "utf8")
  return text
}

export const DIGEST_FORMAT = "tsl-report-digest/0"

/** The digest of a written `tsl-report/0` document (EL-COMP-013 §6): its
 * sha256 and size (so equal digests mean byte-identical reports), plus the
 * claim-level content in a reviewable form: the verdict, the step statuses,
 * the summary, every theorem's status and the assumption register's ids. */
export function reportDigest(text: string): unknown {
  const report = JSON.parse(text) as {
    readonly verdict: string
    readonly steps: readonly ReportStep[]
    readonly summary: Readonly<Record<string, number>>
    readonly theorems: readonly { readonly name: string; readonly status: string }[]
    readonly assumptions: readonly { readonly id: string; readonly kind: string }[]
  }
  const bytes = new TextEncoder().encode(text).length
  return {
    format: DIGEST_FORMAT,
    report: { format: REPORT_FORMAT, sha256: createHash("sha256").update(text, "utf8").digest("hex"), bytes },
    verdict: report.verdict,
    steps: Object.fromEntries(report.steps.map((s) => [s.step, s.status])),
    summary: report.summary,
    theorems: Object.fromEntries(report.theorems.map((t) => [t.name, t.status])),
    register: Object.fromEntries(report.assumptions.map((a) => [a.id, a.kind])),
  }
}

/* ---------------- build, audit, theorems ---------------- */

interface LeanCheck {
  /** `lake build` invocations: in which workspace, which libraries. */
  readonly builds: readonly { readonly cwd: string; readonly targets: readonly string[] }[]
  /** `check-lean-axioms` invocations. */
  readonly audits: readonly { readonly cwd: string; readonly lib: string }[]
  /** The workspace the introspection metaprogram runs in. */
  readonly lakeRoot: string
  readonly proofs: string | null
  /** The repository (for `scripts/check-lean-axioms.mjs`). */
  readonly root: string
  readonly layout: ProjectLayout
  readonly index: SourceIndex
  readonly maps: readonly ModuleSourceMap[]
  /** The Lean toolchain (version-checked once per run). */
  readonly tc: LeanToolchain
}

/** Steps 3–5 (build, audit, theorems) on a translated project, and the
 * introspection of the built environment (`null` when the build failed or
 * the introspection did). */
function checkLean(c: LeanCheck): { readonly steps: readonly ReportStep[]; readonly intro: Introspection | null } {
  const steps: ReportStep[] = []
  const { index, layout } = c
  const located = (e: SourceMapEntry): ReportFailure["ts"][number] => ({ decl: e.tsirId, file: tsPath(layout.sourceRoot, e.ts!.file), line: e.ts!.line, column: e.ts!.column })

  // 3. build.
  const buildFailures: ReportFailure[] = []
  for (const b of c.builds) {
    const r = c.tc.build(b.cwd, b.targets)
    if (r.exit !== 0) buildFailures.push(...lakeFailures(r, b.cwd, index, layout))
  }
  const buildPassed = buildFailures.length === 0
  steps.push(step("build", buildPassed ? "pass" : "fail", `lake build ${c.builds.flatMap((b) => b.targets).join(" ")}: ${buildPassed ? "ok" : `${buildFailures.length} error(s)`}`, buildFailures))

  // Theorem introspection (needs the build): computed before the audit so
  // the audit's failures can be located through the theorems.
  let intro: Introspection | null = null
  let introFailure: string | null = null
  if (buildPassed) {
    const r = c.tc.elaborate(c.lakeRoot, { name: "introspection", file: "Introspect.lean", text: introspectionProgram(c.proofs, c.maps.flatMap((m) => m.entries.map((e) => e.lean)).sort(byString), layout.leanRoot) })
    const text = [...r.diagnostics.map((d) => d.message), ...r.lines].join("\n")
    if (r.exit === 0) intro = parseIntrospection(text)
    else introFailure = text.trim().split("\n").slice(-5).join(" | ")
  }

  // 4. audit: no forbidden token, no disallowed axiom (check-lean-axioms).
  if (!buildPassed) steps.push(skipped("audit", "the build did not pass"))
  else {
    const script = resolve(c.root, "scripts/check-lean-axioms.mjs")
    const failures: ReportFailure[] = []
    for (const a of c.audits) {
      const r = runTool(process.execPath, [script, a.lib], a.cwd)
      if (r.status === 0) continue
      for (const line of r.output.split(/\r?\n/)) {
        const tok = /^check-lean-axioms: (\S+\.lean):(\d+): (.*)$/.exec(line)
        const ax = /^check-lean-axioms: (\S+) depends on disallowed axiom (\S+)$/.exec(line)
        if (tok !== null) {
          const lean = { file: toPosix(tok[1]!), line: Number(tok[2]), column: 1 }
          const at = locateLean(index, a.cwd, lean, layout)
          failures.push({ message: tok[3]!, lean, theorem: at.theorem, ts: at.ts })
        } else if (ax !== null) {
          const t = intro?.theorems.find((x) => x.name === ax[1])
          const ts = (t?.about ?? []).map((l) => entryOf(index, l)).filter((e): e is SourceMapEntry => e !== undefined && e.ts !== null).map(located)
          failures.push({ message: `${ax[1]} depends on disallowed axiom ${ax[2]}`, lean: null, theorem: ax[1]!, ts: [...new Map(ts.map((x) => [x.decl, x])).values()] })
        } else if (line.startsWith("check-lean-axioms: ")) {
          failures.push({ message: line.slice("check-lean-axioms: ".length), lean: null, theorem: null, ts: [] })
        }
      }
      if (failures.length === 0) failures.push({ message: `check-lean-axioms ${a.lib} exited ${r.status}`, lean: null, theorem: null, ts: [] })
    }
    steps.push(step("audit", failures.length === 0 ? "pass" : "fail", `check-lean-axioms ${c.audits.map((a) => a.lib).join(" ")}: ${failures.length === 0 ? "clean" : `${failures.length} finding(s)`}`, failures))
  }

  // 5. theorems.
  if (!buildPassed) steps.push(skipped("theorems", "the build did not pass, so no theorem can be read from the environment"))
  else if (intro === null) steps.push(step("theorems", "fail", `introspection failed: ${introFailure ?? "no output"}`))
  else {
    const kernelOk = intro.kernel.ok
    const unproven = intro.theorems.filter((t) => !kernelOk || !t.axioms.every((a) => ALLOWED_AXIOMS.has(a)))
    const kernelFailure = intro.kernel.ok ? [] : [{ message: `kernel replay failed, so no theorem is PROVEN: ${intro.kernel.error ?? "no result"}`, lean: null, theorem: null, ts: [] }]
    const failures = intro.theorems.filter((t) => !t.axioms.every((a) => ALLOWED_AXIOMS.has(a))).map((t) => {
      const ts = t.about.map((l) => entryOf(index, l)).filter((e): e is SourceMapEntry => e !== undefined && e.ts !== null).map(located)
      return { message: `UNPROVEN: depends on ${t.axioms.filter((a) => !ALLOWED_AXIOMS.has(a)).join(", ")}`, lean: null, theorem: t.name, ts: [...new Map(ts.map((x) => [x.decl, x])).values()] }
    })
    const missing = intro.decls.filter((d) => !d.present).map((d) => ({ message: `translated declaration ${d.lean} is not in the built environment`, lean: null, theorem: null, ts: [] }))
    const all = [...kernelFailure, ...failures, ...missing]
    const kernel = intro.kernel.ok ? `kernel replay of ${intro.kernel.checked} declarations ok` : "kernel replay FAILED"
    const listed = c.proofs === null
      ? `no proof library: 0 theorems, nothing is claimed; ${intro.decls.filter((d) => d.present).length} of ${intro.decls.length} translated declarations in the built environment`
      : `${intro.theorems.length} theorems in ${c.proofs}, ${intro.theorems.length - unproven.length} PROVEN, ${unproven.length} UNPROVEN`
    steps.push(step("theorems", all.length === 0 ? "pass" : "fail", `${listed}; ${kernel}`, all))
  }
  return { steps, intro }
}

/** No absolute path in the report: a tool's message naming a file under one
 * of `dirs` is made relative to it. Deeper directories first, so a workspace
 * inside the repository is stripped as the workspace. */
function relativeTo(dirs: readonly string[]): (text: string) => string {
  const ordered = [...new Set(dirs)].sort((a, b) => b.length - a.length)
  return (text) => ordered.reduce((t, dir) => t.split(`${dir}/`).join(""), text)
}

function finish(args: VerifyArgs, steps: readonly ReportStep[], ctx: BuildContext, dirs: readonly string[]): { readonly code: number; readonly report: Record<string, unknown> | null } {
  const relative = relativeTo(dirs)
  const ordered = (["extract", "translate", "build", "audit", "theorems"] as const)
    .map((n) => steps.find((s) => s.step === n)!)
    .map((s) => ({ ...s, detail: relative(s.detail), failures: s.failures.map((f) => ({ ...f, message: relative(f.message) })) }))
  const report = assembleReport(ctx, ordered) as Record<string, unknown>
  const problems = validateReport(report)
  if (problems.length > 0) {
    // An internal inconsistency: the report is not written, and verify fails.
    for (const p of problems) console.error(`ts-lean internal error: invalid tsl-report/0: ${p}`)
    return { code: 1, report: null }
  }
  const text = writeReport(resolve(args.report), report)
  if (args.digest !== undefined) writeReport(resolve(args.digest), reportDigest(text))
  console.log(textSummary(report, args.gate))
  console.log(`verify: report ${args.report}${args.digest === undefined ? "" : `, digest ${args.digest}`}`)
  return { code: report.verdict === "pass" ? 0 : 1, report }
}

const EMPTY_MANIFEST: GoldenManifest = { goldenVersion: "", schemaVersion: "", source: "", scope: "", modules: [], refused: [], typeSpans: [], errorDiagnostics: [], realmReliances: [] }

/** The failures of a refused project: each located diagnostic, at its
 * TypeScript location (relative to the report's source root). */
const refusalFailures = (error: ProjectRefused, sourceRoot: string): ReportFailure[] =>
  error.diagnostics.map((d) => ({ message: formatDiagnostic(d, sourceRoot), lean: null, theorem: null, ts: [] }))

export async function runVerify(argv: readonly string[]): Promise<number> {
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
    const tc = toolchain(root)
    if (typeof tc === "number") return tc
    return verifyCorpus(args, root, tc)
  }
  if (args.lakeRoot !== undefined) return usage("--lake-root applies to the corpus only (a project's workspace is generated: give its proof library with --proofs and --proof-dir)")
  if (args.proofsGiven !== (args.proofDir !== undefined)) return usage("a project's proof library needs both --proofs <LeanLib> and --proof-dir <dir>")
  const tc = toolchain(root)
  if (typeof tc === "number") return tc
  return verifyProject(args, root, resolve(args.project!), tc)
}

/** The Lean toolchain of this run, version-checked once against `root`'s
 * `lean-toolchain`; or exit code 2 (the hint printed, no report written)
 * when it is missing, is not the pinned version, or cannot run. */
function toolchain(root: string): LeanToolchain | number {
  try {
    const tc = processToolchain(resolveLake())
    checkToolchainVersion(tc, root)
    return tc
  } catch (error) {
    if (error instanceof LeanToolchainMissing || error instanceof LeanToolchainMismatch) console.error(`verify: ${toolchainHint(error)}`)
    else if (error instanceof LeanToolchainError) console.error(`verify: ${error.message}`)
    else throw error
    return 2
  }
}

/** The Lean libraries (and packages) the repository's lakefile declares. */
function repositoryPackage(root: string): { readonly name: string; readonly libraries: readonly string[] } | string {
  let text: string
  try {
    text = readFileSync(join(root, "lakefile.toml"), "utf8")
  } catch {
    return `--root ${root} has no lakefile.toml (it must be this repository, which provides TsLean)`
  }
  const name = /^\s*name\s*=\s*"([^"]+)"\s*$/m.exec(text.split(/^\s*\[/m)[0] ?? "")?.[1]
  const libraries = text.split(/^\s*\[\[lean_lib\]\]\s*$/m).slice(1).map((block) => /^\s*name\s*=\s*"([^"]+)"\s*$/m.exec(block)?.[1]).filter((x): x is string => x !== undefined)
  if (name === undefined || !libraries.includes("TsLean")) return `--root ${root}: its lakefile.toml does not declare the TsLean library`
  return { name, libraries }
}

/** The first line of the lakefile `verify --project` generates. */
const WORKSPACE_LAKEFILE_HEADER = "# Generated by `ts-lean verify --project` (T-P2-43); do not edit."

/** Why `verify --project` must not use `workspace`, or `null`. The workspace
 * is new or one it generated (its `lakefile.toml` starts with
 * {@link WORKSPACE_LAKEFILE_HEADER}): another `lakefile.toml` or
 * `lean-toolchain` there is never overwritten, and a `lakefile.lean` (which
 * Lake would prefer, and run as code) is never built (T-P2-43 review). */
function workspaceProblem(workspace: string, root: string): string | null {
  const at = (name: string): { readonly kind: "none" | "file" | "other"; readonly text: string } => {
    try {
      return lstatSync(join(workspace, name)).isFile() ? { kind: "file", text: readFileSync(join(workspace, name), "utf8") } : { kind: "other", text: "" }
    } catch {
      return { kind: "none", text: "" }
    }
  }
  const mine = `--workspace ${workspace} is not a workspace ts-lean verify generated`
  if (at("lakefile.lean").kind !== "none") return `${mine}: it has a lakefile.lean, which Lake would run instead of the generated lakefile.toml; choose another directory`
  const lakefile = at("lakefile.toml")
  if (lakefile.kind === "other" || (lakefile.kind === "file" && !lakefile.text.startsWith(`${WORKSPACE_LAKEFILE_HEADER}\n`))) return `${mine}: its lakefile.toml would be overwritten; choose another directory`
  const toolchain = at("lean-toolchain")
  if (toolchain.kind === "other" || (toolchain.kind === "file" && lakefile.kind === "none" && toolchain.text !== readFileSync(join(root, "lean-toolchain"), "utf8"))) return `${mine}: its lean-toolchain would be overwritten; choose another directory`
  return null
}

/** `verify --project` (T-P2-43): every step on a project other than the
 * corpus, in a generated Lake workspace. */
async function verifyProject(args: VerifyArgs, root: string, tsconfig: string, tc: LeanToolchain): Promise<number> {
  const usage = (message: string): number => {
    console.error(`error: ${message}`)
    console.error(VERIFY_HELP)
    return 2
  }
  const repo = repositoryPackage(root)
  if (typeof repo === "string") return usage(repo)
  const leanRoot = args.namespace ?? PROJECT_LEAN_ROOT
  // The workspace requires the repository: a root or proof library named like
  // one of its libraries would be two libraries of one name.
  // Compared without case: `<Lib>.lean` and `<lib>.lean` are one file on a
  // case-insensitive file system.
  const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()
  const taken = (lib: string): boolean => repo.libraries.some((l) => sameName(l, lib) || sameName(l.split(".")[0]!, lib))
  if (taken(leanRoot)) return usage(`--namespace ${leanRoot} is a library of ${root}, which the generated workspace requires: choose another root namespace`)
  const proofs = args.proofsGiven ? args.proofs : null
  if (proofs !== null && (taken(proofs) || sameName(proofs, leanRoot))) return usage(`--proofs ${proofs} is ${sameName(proofs, leanRoot) ? "the root namespace" : `a library of ${root}`}: name the proof library differently`)
  const proofDir = args.proofDir === undefined ? null : resolve(args.proofDir)
  if (proofDir !== null && proofs !== null && !fileExists(join(proofDir, `${proofs}.lean`))) return usage(`--proof-dir ${args.proofDir} has no ${proofs}.lean`)
  const projectDir = dirname(tsconfig)
  const tsconfigRel = relative(projectDir, tsconfig)
  const workspace = resolve(args.workspace ?? join(dirname(resolve(args.report)), "workspace"))
  if (workspace === projectDir || projectDir.startsWith(`${workspace}/`)) return usage(`--workspace ${workspace} would contain the project; choose a directory of its own`)
  const foreignWorkspace = workspaceProblem(workspace, root)
  if (foreignWorkspace !== null) return usage(foreignWorkspace)
  const layout: ProjectLayout = { tsconfig: tsconfigRel, sourceRoot: ".", scope: ".", leanRoot, provenance: null }
  const dirs = [workspace, projectDir, root]
  const tsirDir = join(workspace, "tsir")
  const steps: ReportStep[] = []
  let manifest = EMPTY_MANIFEST
  let modules: readonly TsirModule[] = []
  let maps: ModuleSourceMap[] = []

  // 1. extract: the project type-checks and extracts; its TSIR and manifest
  // go to <workspace>/tsir (what `ts-lean extract --out` writes).
  let refused = false
  try {
    const result = await extractTypeValid(tsconfigRel, projectDir)
    const golden = tsirGoldenFiles(result, { prefix: "", source: tsconfigRel, scope: "." })
    const stale = staleTsirFiles(tsirDir, new Set(Object.keys(golden.files)))
    mkdirSync(tsirDir, { recursive: true })
    for (const f of stale) rmSync(join(tsirDir, f))
    for (const [f, text] of Object.entries(golden.files)) writeFileSync(join(tsirDir, f), text, "utf8")
    const refusedDecls = result.outcomes.filter((o) => o.status === "refused").length
    steps.push(step("extract", "pass", `${tsconfigRel}: ${golden.manifest.modules.length} modules, ${result.outcomes.length} declaration outcomes (${refusedDecls} refused); TSIR and manifest written to tsir/ in the workspace`))
  } catch (error) {
    refused = true
    if (error instanceof ProjectRefused) steps.push(step("extract", "fail", `${error.what}: ${error.diagnostics.length} error diagnostic(s)`, refusalFailures(error, layout.sourceRoot)))
    else steps.push(step("extract", "fail", `project refused: ${error instanceof Error ? error.message : String(error)}`))
  }

  // 2. translate: that TSIR, read back through the strict decoder (as
  // `ts-lean translate --tsir` reads it), to <workspace>/<Root>.lean + <Root>/**.
  let translated = false
  if (refused) steps.push(skipped("translate", "the project was refused, so it has no TSIR"))
  else {
    try {
      const golden = readTsirGoldens(tsirDir)
      const files = leanCorpusFiles(golden.manifest, golden.modules, { prefix: "", root: leanRoot })
      maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
      const removed = writeLeanTree(workspace, files, leanRoot).removed
      manifest = golden.manifest
      modules = golden.modules
      translated = true
      const count = maps.reduce((n, m) => n + m.entries.length, 0)
      const refusedT = maps.reduce((n, m) => n + m.refused.filter((r) => r.reporter === "translator").length, 0)
      steps.push(step("translate", "pass", `${golden.modules.length} modules (TSIR ${golden.manifest.schemaVersion}, strict decoder), ${count} declarations translated, ${refusedT} refused by the translator; ${Object.keys(files).length} files written under ${leanRoot}${removed.length === 0 ? "" : `, ${removed.length} no longer generated removed`}`))
    } catch (error) {
      if (error instanceof ProjectRefused) steps.push(step("translate", "fail", `${error.what}: ${error.diagnostics.length} module(s)`, refusalFailures(error, layout.sourceRoot)))
      else steps.push(step("translate", "fail", `TSIR refused: ${error instanceof Error ? error.message : String(error)}`))
    }
  }
  const index = indexMaps(maps, leanRoot)

  // 3–5. build, audit, theorems in the generated workspace.
  let intro: Introspection | null = null
  if (!translated) {
    const why = refused ? "the project was refused" : "the translation did not complete"
    steps.push(skipped("build", why), skipped("audit", why), skipped("theorems", why))
  } else {
    const libs = proofs === null ? [leanRoot] : [leanRoot, proofs]
    writeFileSync(join(workspace, "lean-toolchain"), readFileSync(join(root, "lean-toolchain"), "utf8"))
    writeFileSync(join(workspace, "lakefile.toml"), [
      WORKSPACE_LAKEFILE_HEADER,
      `name = "tsl-verify-${leanRoot.toLowerCase()}"`,
      "",
      "[[require]]",
      `name = ${JSON.stringify(repo.name)}`,
      `path = ${JSON.stringify(root)}`,
      "",
      "[[lean_lib]]",
      `name = ${JSON.stringify(leanRoot)}`,
      `srcDir = "."`,
      ...(proofs === null || proofDir === null ? [] : ["", "[[lean_lib]]", `name = ${JSON.stringify(proofs)}`, `srcDir = ${JSON.stringify(toPosix(relative(workspace, proofDir)) || ".")}`]),
      "",
    ].join("\n"))
    const checked = checkLean({
      builds: [{ cwd: workspace, targets: libs }],
      audits: libs.map((lib) => ({ cwd: workspace, lib })),
      lakeRoot: workspace,
      proofs,
      root,
      layout,
      index,
      maps,
      tc,
    })
    steps.push(...checked.steps)
    intro = checked.intro
  }
  const { code } = finish(args, steps, { root, lakeRoot: workspace, proofs, layout, manifest, modules, maps, intro }, dirs)
  return refused ? 2 : code
}

/** `verify` on the repository corpus (T-P2-10): the committed goldens, Lean
 * corpus and proofs must be what the source produces. */
async function verifyCorpus(args: VerifyArgs, root: string, tc: LeanToolchain): Promise<number> {
  const lakeRoot = resolve(args.lakeRoot ?? args.root)
  const steps: ReportStep[] = []
  // 1. extract: the TS source must extract to the committed goldens.
  let extractFailed = false
  try {
    const fixturesRoot = resolve(root, CORPUS.sourceRoot)
    const result = await extractTypeValid("tsconfig.json", fixturesRoot)
    const fresh = tsirGoldenFiles(result, { prefix: CORPUS.prefix, source: CORPUS.source, scope: CORPUS.scope })
    const diff = compareTree(resolve(root, CORPUS.goldens), fresh.files, [""])
    const failures = [
      ...diff.stale.map((f) => `stale TSIR golden ${CORPUS.goldens}/${f}: the TS source no longer extracts to it (regenerate: node --experimental-strip-types scripts/gen-tsir-goldens.mjs)`),
      ...diff.missing.map((f) => `missing TSIR golden ${CORPUS.goldens}/${f}`),
      ...diff.orphan.map((f) => `orphan TSIR golden ${CORPUS.goldens}/${f}: no module extracts to it`),
    ].map((message) => ({ message, lean: null, theorem: null, ts: [] }))
    const refused = result.outcomes.filter((o) => o.status === "refused").length
    steps.push(step("extract", failures.length === 0 ? "pass" : "fail", `${CORPUS.tsconfig}: ${fresh.manifest.modules.length} modules in ${CORPUS.scope}, ${result.outcomes.length} declaration outcomes (${refused} refused); committed goldens ${failures.length === 0 ? "identical" : "STALE"}`, failures))
  } catch (error) {
    extractFailed = true
    if (error instanceof ProjectRefused) steps.push(step("extract", "fail", `${error.what}: ${error.diagnostics.length} error diagnostic(s)`, refusalFailures(error, CORPUS.sourceRoot)))
    else steps.push(step("extract", "fail", `project refused: ${error instanceof Error ? error.message : String(error)}`))
  }

  // 2. translate: the committed goldens, strictly decoded, must translate to
  // the committed Lean corpus.
  let golden: { manifest: GoldenManifest; modules: readonly TsirModule[] } | null = null
  let maps: ModuleSourceMap[] = []
  try {
    golden = readTsirGoldens(resolve(root, CORPUS.goldens))
    const files = leanCorpusFiles(golden.manifest, golden.modules)
    maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
    const diff = compareTree(resolve(root, CORPUS.leanRoot), files, ["TsLeanCorpus"])
    const failures = [
      ...diff.stale.map((f) => `stale Lean corpus file ${CORPUS.leanRoot}/${f}: the goldens no longer translate to it (regenerate: ts-lean translate)`),
      ...diff.missing.map((f) => `missing Lean corpus file ${CORPUS.leanRoot}/${f}`),
      ...diff.orphan.map((f) => `orphan Lean corpus file ${CORPUS.leanRoot}/${f}`),
    ].map((message) => ({ message, lean: null, theorem: null, ts: [] }))
    const translated = maps.reduce((n, m) => n + m.entries.length, 0)
    const refusedT = maps.reduce((n, m) => n + m.refused.filter((r) => r.reporter === "translator").length, 0)
    steps.push(step("translate", failures.length === 0 ? "pass" : "fail", `${golden.modules.length} modules (TSIR ${golden.manifest.schemaVersion}, strict decoder), ${translated} declarations translated, ${refusedT} refused by the translator; committed Lean corpus ${failures.length === 0 ? "identical" : "STALE"}`, failures))
  } catch (error) {
    steps.push(step("translate", "fail", `TSIR refused: ${error instanceof Error ? error.message : String(error)}`))
  }
  const index = indexMaps(maps, CORPUS_LAYOUT.leanRoot)

  // 3–5. build, audit, theorems.
  let intro: Introspection | null = null
  if (golden === null) {
    steps.push(skipped("build", "no decodable TSIR, so no declaration could be located"))
    steps.push(skipped("audit", "the build did not pass"))
    steps.push(skipped("theorems", "the build did not pass, so no theorem can be read from the environment"))
  } else {
    const checked = checkLean({
      builds: lakeRoot === root
        ? [{ cwd: root, targets: ["TsLeanCorpus", args.proofs] }]
        : [{ cwd: root, targets: ["TsLeanCorpus"] }, { cwd: lakeRoot, targets: [args.proofs] }],
      audits: [{ cwd: root, lib: "TsLeanCorpus" }, { cwd: lakeRoot, lib: args.proofs }],
      lakeRoot,
      proofs: args.proofs,
      root,
      layout: CORPUS_LAYOUT,
      index,
      maps,
      tc,
    })
    steps.push(...checked.steps)
    intro = checked.intro
  }
  const { code, report } = finish(args, steps, { root, lakeRoot, proofs: args.proofs, layout: CORPUS_LAYOUT, manifest: golden?.manifest ?? EMPTY_MANIFEST, modules: golden?.modules ?? [], maps, intro }, [lakeRoot, root])
  if (report === null) return 1
  if (extractFailed && golden === null) return 2
  return code
}

/** Canonical CLI entry point (see main.ts dispatcher). */
export const run = runVerify
