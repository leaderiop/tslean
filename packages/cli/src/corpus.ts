/** The corpus pipeline shared by `ts-lean translate` / `ts-lean verify` and
 * the generator scripts (`scripts/gen-tsir-goldens.mjs`,
 * `scripts/gen-corpus-lean.mjs`), so the CLI and the regeneration gates
 * produce the same bytes from one implementation (T-P2-10).
 *
 * - `tsirGoldenFiles`: an extraction result → the committed TSIR goldens
 *   (one canonical module document per in-scope module + `manifest.json`).
 * - `readTsirGoldens`: the committed goldens → modules, through the STRICT
 *   decoder (`decodeTsirModule`, EL-COMP-005 §8.2: the manifest states the
 *   version, a version outside the accepted range or an undeclared key is
 *   refused, never dropped).
 * - `leanCorpusFiles`: decoded modules + manifest → the Lean corpus
 *   (`TsLeanCorpus.lean` and `TsLeanCorpus/**`: modules, source maps,
 *   externals, shapes, DRT oracles), or the same tree under another root
 *   namespace (`<Root>.lean`, `<Root>/**`) for a project other than the
 *   corpus (T-P2-43).
 * - `extractTypeValid`: the extraction every CLI command runs, refusing a
 *   project with an error-category TypeScript diagnostic or without `strict`
 *   (TSL-E001/TSL-E002, ADR-EL-006) before anything is lowered. */

import { lstatSync, mkdirSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { extractProgram } from "@ts-lean/front"
import type { ExtractResult } from "@ts-lean/front"
import type { SourceSpan, TsirModule } from "@ts-lean/tsir"
import { SCHEMA_VERSION, decodeTsirModule, toCanonicalJson } from "@ts-lean/tsir"
import {
  buildSourceMap,
  collectExternalSignatures,
  collectShapes,
  renderExternalsFile,
  renderShapesFile,
  renderSourceMap,
  DEFAULT_LEAN_ROOT,
  translateModules,
  withLeanRoot,
} from "@ts-lean/translate"
import { oracleFiles } from "../../translate/src/oracle.ts"

export const GOLDEN_VERSION = "tsir-goldens/1"

/** The program index `ts-lean extract --out` writes next to the module
 * documents (`writeProgram`); never a module document. */
export const PROGRAM_INDEX = "program.tsir.json"

/** A located diagnostic of a whole-project refusal (EL-COMP-008 row). */
export interface LocatedDiagnostic {
  readonly code: string
  readonly message: string
  readonly span: SourceSpan
}

/** `file:line:column: CODE message`, the CLI's located-diagnostic line. */
export const formatDiagnostic = (d: LocatedDiagnostic, sourceRoot = ""): string =>
  `${sourceRoot === "" || sourceRoot === "." ? "" : `${sourceRoot}/`}${d.span.file}:${d.span.line}:${d.span.column}: ${d.code} ${d.message}`

/** The project is refused as a whole: error-category TypeScript diagnostics
 * (TSL-E001), a missing `strict` (TSL-E002) or a generated-layout collision
 * (TSL-E510). Nothing is written for it. */
export class ProjectRefused extends Error {
  readonly what: string
  readonly diagnostics: readonly LocatedDiagnostic[]

  constructor(what: string, diagnostics: readonly LocatedDiagnostic[]) {
    super(`${what}: ${diagnostics.map((d) => formatDiagnostic(d)).join("; ")}`)
    this.name = "ProjectRefused"
    this.what = what
    this.diagnostics = diagnostics
  }
}

/** Extract a project that type-checks (ADR-EL-006, INV-EL-010): the front
 * loader's project errors (`TSL-E001` for every error-category TypeScript
 * diagnostic, `TSL-E002` without `strict`) refuse the project before any
 * declaration is lowered, instead of extracting ill-typed code (closes
 * GAP-EXTRACT-PROJECT-ERRORS, T-P0-16). Throws {@link ProjectRefused}. */
export async function extractTypeValid(tsconfig: string, repoRoot: string): Promise<ExtractResult> {
  return extractProgram(tsconfig, {
    repoRoot,
    onLoaded: (project) => {
      if (project.errors.length > 0) {
        throw new ProjectRefused("project refused", project.errors.map((e) => ({ code: e.code, message: e.message, span: e.span })))
      }
    },
  })
}

/** The generated-layout refusal (EL-COMP-008 `TSL-E510`). */
export const LAYOUT_CODE = "TSL-E510"

/** The import-cycle refusal (EL-COMP-008 `TSL-E511`): here only for a cycle
 * the translator's declaration refusals cannot break (`translateModules`). */
export const CYCLE_CODE = "TSL-E511"

const moduleSpan = (modulePath: string): SourceSpan => ({ file: modulePath, start: 0, end: 0, line: 1, column: 1 })

export interface GoldenManifest {
  readonly goldenVersion: string
  readonly schemaVersion: string
  readonly source: string
  readonly scope: string
  readonly modules: readonly string[]
  readonly refused: readonly { readonly decl: string; readonly codes: readonly string[]; readonly span?: SourceSpan | undefined }[]
  readonly typeSpans: readonly { readonly decl: string; readonly span: SourceSpan }[]
  readonly errorDiagnostics: readonly { readonly code: string; readonly span: SourceSpan }[]
  readonly realmReliances: readonly { readonly decl: string; readonly assumption: string; readonly id: string; readonly span: SourceSpan }[]
}

/** Golden file name for one module path (`apps/ledger-service.ts` →
 * `apps__ledger-service.tsir.json`, the canonical module file pattern). */
export function goldenFileName(modulePath: string): string {
  return `${modulePath.replaceAll("/", "__").replace(/\.ts$/, "")}.tsir.json`
}

const moduleOfDecl = (decl: string): string => decl.slice(decl.indexOf(":") + 1, decl.indexOf("#"))

/** The TSIR goldens of an extraction (T-P0-14): one canonical JSON per module
 * whose path starts with `prefix`, plus a manifest carrying the declaration
 * outcomes the TSIR does not (front-end refusals, type statement spans, error
 * diagnostics, realm-assumption-6 reliances). */
export function tsirGoldenFiles(
  result: Pick<ExtractResult, "program" | "outcomes" | "realmReliances">,
  options: { readonly prefix: string; readonly source: string; readonly scope: string },
): { readonly files: Readonly<Record<string, string>>; readonly manifest: GoldenManifest } {
  const inScope = (decl: string): boolean => moduleOfDecl(decl).startsWith(options.prefix)
  const files: Record<string, string> = {}
  const covered: string[] = []
  const owners = new Map<string, string>()
  const collisions: LocatedDiagnostic[] = []
  for (const mod of result.program.modules) {
    if (!mod.path.startsWith(options.prefix)) continue
    // Two module documents in one file (`a/b.ts` and `a__b.ts`), or one in
    // the program index's file (`program.ts`), would silently lose a module.
    const file = goldenFileName(mod.path)
    const owner = file === PROGRAM_INDEX ? PROGRAM_INDEX : owners.get(file.toLowerCase())
    if (owner !== undefined) {
      collisions.push({ code: LAYOUT_CODE, message: `module ${mod.path} and ${owner === PROGRAM_INDEX ? "the program index" : `module ${owner}`} map to one TSIR document ${file}: rename one of them`, span: moduleSpan(mod.path) })
      continue
    }
    owners.set(file.toLowerCase(), mod.path)
    files[file] = `${toCanonicalJson(mod)}\n`
    covered.push(mod.path)
  }
  if (collisions.length > 0) throw new ProjectRefused("TSIR layout refused", collisions)
  const refused = result.outcomes
    .filter((o) => o.status === "refused" && inScope(o.decl))
    .map((o) => ({ decl: o.decl, codes: o.codes.map((c) => String(c)), span: o.span }))
  // Type-only declarations carry the only span a named type has (TSIR type
  // declarations are span-less); the source maps (T-P2-08) resolve named
  // types through it. Synthesized types have no source statement and are absent.
  const typeSpans = result.outcomes
    .filter((o) => o.status === "typeOnly" && o.span !== undefined && inScope(o.decl))
    .map((o) => ({ decl: o.decl, span: o.span! }))
  const errorDiagnostics = result.program.diagnostics
    .filter((d) => d.category === "error")
    .map((d) => ({ code: String(d.code), span: d.span }))
  // T-P3-11: the declarations whose extraction relies on realm assumption 6
  // (spec 007 §6/§10); every theorem about one of them holds under it.
  const realmReliances = result.realmReliances
    .filter((r) => inScope(r.decl))
    .map((r) => ({ decl: r.decl as string, assumption: r.assumption as string, id: r.id as string, span: r.span }))
  const manifest: GoldenManifest = {
    goldenVersion: GOLDEN_VERSION,
    // The module goldens are envelope-less TSIR modules: this is the version
    // they were written under, which every reader states back to the decoder
    // (`decodeTsirModule`, EL-COMP-005 §8) instead of assuming one.
    schemaVersion: SCHEMA_VERSION,
    source: options.source,
    scope: options.scope,
    modules: covered.sort(),
    refused,
    typeSpans,
    errorDiagnostics,
    realmReliances,
    // contentHash deliberately NOT recorded: it hashes the in-memory program
    // (incl. advisory diagnostics, which depend on the local TypeScript
    // patch, review I4) and would make the committed manifest environment-sensitive.
  }
  files["manifest.json"] = `${JSON.stringify(manifest, null, 2)}\n`
  return { files, manifest }
}

/** The manifest, decoded as strictly as the modules (EL-COMP-005 §8.2): every
 * key it and its rows declare, of the declared type, and no other key at any
 * depth (a row key a reader does not know would be dropped without a word). */
function decodeManifest(at: string, data: unknown): GoldenManifest {
  const fail = (path: string, why: string): never => {
    throw new Error(`${at}: ${path}: ${why}`)
  }
  const record = (path: string, v: unknown, required: readonly string[], optional: readonly string[] = []): Record<string, unknown> => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) return fail(path, "not an object")
    const o = v as Record<string, unknown>
    for (const k of required) if (!Object.hasOwn(o, k)) fail(path, `missing key ${JSON.stringify(k)}`)
    for (const k of Object.keys(o)) if (!required.includes(k) && !optional.includes(k)) fail(path, `undeclared key ${JSON.stringify(k)}`)
    return o
  }
  const str = (path: string, v: unknown): void => {
    if (typeof v !== "string") fail(path, "not a string")
  }
  const arr = (path: string, v: unknown, each: (p: string, x: unknown) => void): void => {
    if (!Array.isArray(v)) return fail(path, "not an array")
    v.forEach((x, i) => each(`${path}[${i}]`, x))
  }
  const span = (path: string, v: unknown): void => {
    const o = record(path, v, ["file", "start", "end", "line", "column"])
    str(`${path}.file`, o.file)
    for (const k of ["start", "end", "line", "column"]) if (!Number.isInteger(o[k])) fail(`${path}.${k}`, "not an integer")
  }
  const m = record("manifest", data, ["goldenVersion", "schemaVersion", "source", "scope", "modules", "refused", "typeSpans", "errorDiagnostics", "realmReliances"])
  for (const k of ["goldenVersion", "schemaVersion", "source", "scope"]) str(k, m[k])
  arr("modules", m.modules, str)
  arr("refused", m.refused, (p, x) => {
    const o = record(p, x, ["decl", "codes"], ["span"])
    str(`${p}.decl`, o.decl)
    arr(`${p}.codes`, o.codes, str)
    if (o.span !== undefined) span(`${p}.span`, o.span)
  })
  arr("typeSpans", m.typeSpans, (p, x) => {
    const o = record(p, x, ["decl", "span"])
    str(`${p}.decl`, o.decl)
    span(`${p}.span`, o.span)
  })
  arr("errorDiagnostics", m.errorDiagnostics, (p, x) => {
    const o = record(p, x, ["code", "span"])
    str(`${p}.code`, o.code)
    span(`${p}.span`, o.span)
  })
  arr("realmReliances", m.realmReliances, (p, x) => {
    const o = record(p, x, ["decl", "assumption", "id", "span"])
    for (const k of ["decl", "assumption", "id"]) str(`${p}.${k}`, o[k])
    span(`${p}.span`, o.span)
  })
  return m as unknown as GoldenManifest
}

/** Read committed goldens strictly. The manifest is decoded strictly, every
 * module named by it is decoded with the manifest's declared version; a module
 * document the manifest does not name is an error (an orphan would be
 * silently ignored). */
export function readTsirGoldens(dir: string): { readonly manifest: GoldenManifest; readonly modules: readonly TsirModule[] } {
  const manifest = decodeManifest(`${dir}/manifest.json`, JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")))
  if (manifest.goldenVersion !== GOLDEN_VERSION) {
    throw new Error(`${dir}/manifest.json: golden format ${JSON.stringify(manifest.goldenVersion)} is not ${GOLDEN_VERSION}`)
  }
  const named = new Set(manifest.modules.map(goldenFileName))
  for (const f of readdirSync(dir)) {
    // `extract --out` writes the program index next to the modules; no
    // module document can have its name (`tsirGoldenFiles` refuses it).
    if (f === PROGRAM_INDEX && !named.has(f)) continue
    if (f.endsWith(".tsir.json") && !named.has(f)) throw new Error(`${dir}/${f}: module document not named by manifest.json`)
  }
  const modules = manifest.modules.map((path) => {
    const file = join(dir, goldenFileName(path))
    try {
      const mod = decodeTsirModule(manifest.schemaVersion, JSON.parse(readFileSync(file, "utf8")))
      if (mod.path !== path) throw new Error(`holds module ${mod.path}, manifest names ${path}`)
      return mod
    } catch (e) {
      throw new Error(`${file}: ${e instanceof Error ? e.message : String(e)}`)
    }
  })
  return { manifest, modules }
}

const pascal = (segment: string): string =>
  segment
    .split(/[-_.]/)
    .map((w) => (w === "" ? "" : w[0]!.toUpperCase() + w.slice(1)))
    .join("")

/** `apps/ledger-service.ts` → `Apps.LedgerService` (the Lean module suffix). */
export const leanModuleSuffix = (modulePath: string): string =>
  modulePath.replace(/\.ts$/, "").split("/").map(pascal).join(".")

/** Why the generated layout cannot hold these modules (`TSL-E510`), one
 * located diagnostic per module involved: a Lean module name component that
 * is not a plain identifier (`2fa.ts`, `../x.ts`, `a+b.ts`) or is a keyword
 * (`type.ts`); a module that maps to a Lean module the layout reserves
 * (`<Root>.External`, `<Root>.Shapes`, the oracle root `<Root>.Oracle` and
 * the per-module oracles `<Root>.<M>.Oracle`); two modules that map to one
 * Lean module, compared without case (`a-b.ts` and `aB.ts` are both
 * `<Root>.AB`, and `Ab.lean`/`AB.lean` are one file on a case-insensitive
 * file system); a Lean module name component spelled like the root namespace
 * or `TsLean` (T-P2-55): every reference the translator emits is qualified,
 * `<Root>.<M>.x` or `TsLean.JsNum.add`, and Lean resolves such a name inside
 * the namespaces enclosing the reference FIRST, so a module
 * `<Root>.Lib.TsLean.JsNum` declaring `add` would silently become the
 * `TsLean.JsNum.add` every module under `<Root>.Lib` calls. The corpus
 * (`apps/…`) has none. */
export function leanLayoutProblems(modulePaths: readonly string[], root: string = DEFAULT_LEAN_ROOT): readonly LocatedDiagnostic[] {
  const problems: LocatedDiagnostic[] = []
  const owners = new Map<string, string>()
  for (const path of [...modulePaths].sort()) {
    const suffix = leanModuleSuffix(path)
    const segments = suffix.split(".")
    const refuse = (why: string): void => {
      problems.push({ code: LAYOUT_CODE, message: `module ${path} maps to the Lean module <Root>.${suffix}, ${why}`, span: moduleSpan(path) })
    }
    const bad = segments.find((seg) => !/^[A-Za-z][A-Za-z0-9]*$/.test(seg) || seg === "Type" || seg === "Prop" || seg === "Sort")
    if (bad !== undefined) {
      refuse(`and ${JSON.stringify(bad)} is not a Lean module name component (a letter, then letters and digits; not a keyword): rename the file`)
      continue
    }
    const heading = segments.find((seg) => seg === root || seg === "TsLean")
    if (heading !== undefined) {
      refuse(`whose component ${heading} is spelled like ${heading === root ? "the root namespace" : "the TsLean library"}: a qualified name ${heading}.… (every reference the generated Lean makes) would resolve inside it: rename the file`)
      continue
    }
    const lower = segments.map((seg) => seg.toLowerCase())
    if ((lower.length === 1 && (lower[0] === "external" || lower[0] === "shapes")) || lower[0] === "oracle" || lower[lower.length - 1] === "oracle") {
      refuse("which the generated layout reserves (<Root>.External, <Root>.Shapes, <Root>.Oracle, <Root>.<M>.Oracle): rename the file")
      continue
    }
    const key = lower.join(".")
    const owner = owners.get(key)
    if (owner !== undefined) {
      refuse(`as does module ${owner} (Lean module and file names are compared without case): rename one of them`)
      continue
    }
    owners.set(key, path)
  }
  return problems
}

/** The Lean corpus of decoded modules (T-P2-09): paths are relative to the
 * Lean source root (`TsLeanCorpus.lean`, `TsLeanCorpus/<M>.lean`, …).
 * `reverse` is the determinism gate's order perturbation (T-P2-14); `root`
 * generates the same tree under another root namespace (`<root>.lean`,
 * `<root>/**`, every name `<root>.…`; default `TsLeanCorpus`, byte-identical
 * corpus). Throws {@link ProjectRefused} (`TSL-E510`) when the modules do
 * not fit the layout (`leanLayoutProblems`), or (`TSL-E511`) when their type
 * declarations alone import one another in a cycle. The modules are
 * translated as ONE program (`translateModules`, T-P2-55): each module
 * imports every module whose declarations its Lean text names. */
export function leanCorpusFiles(
  manifest: Pick<GoldenManifest, "refused" | "typeSpans">,
  decoded: readonly TsirModule[],
  options: { readonly reverse?: boolean; readonly prefix?: string; readonly root?: string } = {},
): Readonly<Record<string, string>> {
  const prefix = options.prefix ?? "apps/"
  const root = options.root ?? DEFAULT_LEAN_ROOT
  return withLeanRoot(root, () => {
    const ordered = [...decoded].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    if (options.reverse === true) ordered.reverse()
    const problems = leanLayoutProblems(ordered.filter((mod) => mod.path.startsWith(prefix)).map((mod) => mod.path), root)
    if (problems.length > 0) throw new ProjectRefused("Lean layout refused", problems)
    const files: Record<string, string> = {}
    const modules: string[] = []
    const covered = ordered.filter((mod) => mod.path.startsWith(prefix))
    const translation = translateModules(covered)
    if (translation.cycles.length > 0) {
      throw new ProjectRefused("import cycle refused", translation.cycles.flatMap((cycle) => cycle.map((path) => ({
        code: CYCLE_CODE,
        message: `module ${path} is on an import cycle through type declarations (${[...cycle, cycle[0]].join(" → ")}); a Lean import cannot be cyclic: declare the types the modules share in one of them`,
        span: moduleSpan(path),
      }))))
    }
    for (const { module: mod, files: translated, dependencies } of translation.modules) {
      const suffix = leanModuleSuffix(mod.path)
      const depImports = dependencies.map((d) => `import ${root}.${leanModuleSuffix(d)}`)
      const facadeImports = ["import TsLean", "import TsLean.Value", `import ${root}.External`, `import ${root}.Shapes`, ...depImports, "", "open TsLean", ""].join("\n")
      const merged = `${facadeImports}\n${translated.map((file) => file.content).join("\n")}`
      const rel = `${root}/${suffix.split(".").join("/")}`
      files[`${rel}.lean`] = merged
      // Type declarations carry no span in TSIR; the manifest's statement spans
      // locate the named ones. Refused declarations come from the same manifest.
      const ofModule = (row: { readonly decl: string }): boolean => moduleOfDecl(row.decl) === mod.path
      files[`${rel}.sourcemap.json`] = renderSourceMap(
        buildSourceMap({
          module: mod,
          leanText: merged,
          frontRefused: manifest.refused.filter(ofModule),
          typeSpans: manifest.typeSpans.filter(ofModule),
        }),
      )
      modules.push(mod.path)
    }
    modules.sort()
    files[`${root}/External.lean`] = renderExternalsFile(collectExternalSignatures(covered))
    // One canonical structure per structural record shape (T-P2-09-F4).
    files[`${root}/Shapes.lean`] = renderShapesFile(collectShapes(covered))
    // The DRT oracles (T-P4-02): not imported by the library root.
    for (const [rel, content] of Object.entries(oracleFiles(covered).files)) files[`${root}/${rel}`] = content
    const imports = [`import ${root}.External`, `import ${root}.Shapes`, ...modules.map((m) => `import ${root}.${leanModuleSuffix(m)}`)]
    return { [`${root}.lean`]: `${imports.join("\n")}\n`, ...files }
  })
}

/** Compare generated files with a directory: `stale`, `missing`, and (under
 * the directories the generator owns) `orphan` paths, all repo-relative. */
export function compareTree(
  root: string,
  files: Readonly<Record<string, string>>,
  owned: readonly string[],
): { readonly stale: readonly string[]; readonly missing: readonly string[]; readonly orphan: readonly string[] } {
  const stale: string[] = []
  const missing: string[] = []
  for (const [rel, content] of Object.entries(files)) {
    let committed: string
    try {
      committed = readFileSync(join(root, rel), "utf8")
    } catch {
      missing.push(rel)
      continue
    }
    if (committed !== content) stale.push(rel)
  }
  const walk = (rel: string): string[] => {
    let entries
    try {
      entries = readdirSync(join(root, rel), { withFileTypes: true })
    } catch {
      return []
    }
    return entries.flatMap((entry) => {
      const child = rel === "" ? entry.name : `${rel}/${entry.name}`
      return entry.isDirectory() ? walk(child) : [child]
    })
  }
  const orphan = owned.flatMap(walk).filter((rel) => !Object.hasOwn(files, rel))
  return { stale: stale.sort(), missing: missing.sort(), orphan: orphan.sort() }
}

/** The TSIR files of an earlier run in `dir` that a run writing `keep`
 * (file names) must remove so the directory agrees with its manifest: every
 * `*.tsir.json` not in `keep`. A file is only ever removed or overwritten
 * when it is one `ts-lean extract` writes: a module document named after its
 * own module path (`goldenFileName`), the program index, or a `tsir-goldens`
 * manifest (`manifest.json`); anything else there (another tool's
 * `manifest.json`, a symbolic link) refuses the write before anything is
 * written (T-P2-43 review). */
export function staleTsirFiles(dir: string, keep: ReadonlySet<string>): readonly string[] {
  let names: readonly string[]
  try {
    names = readdirSync(dir)
  } catch {
    return []
  }
  const foreign: string[] = []
  const stale: string[] = []
  for (const f of [...names].sort()) {
    if (f !== "manifest.json" && !f.endsWith(".tsir.json")) continue
    const text = regularFileText(join(dir, f))
    let doc: Record<string, unknown> | null = null
    try {
      doc = text === null || text === undefined ? null : (JSON.parse(text) as Record<string, unknown>)
    } catch {
      doc = null
    }
    const ours = text !== null && text !== undefined && doc !== null && typeof doc === "object" && (
      f === "manifest.json"
        ? typeof doc.goldenVersion === "string" && doc.goldenVersion.startsWith("tsir-goldens/")
        : f === PROGRAM_INDEX
          ? Array.isArray(doc.modules) && typeof doc.schemaVersion === "string"
          : typeof doc.path === "string" && goldenFileName(doc.path) === f && Array.isArray(doc.functions)
    )
    if (text === null) continue
    if (!ours) foreign.push(f)
    else if (f !== "manifest.json" && !keep.has(f)) stale.push(f)
  }
  if (foreign.length > 0) {
    throw new Error(`${foreign.map((f) => join(dir, f)).join(", ")}: not a file ts-lean extract writes (a TSIR module document named after its module, the program index, a tsir-goldens manifest), where it writes; move ${foreign.length === 1 ? "it" : "them"} away or choose another directory (nothing was written)`)
  }
  return stale
}

/** The marker lines the translator writes into every generated Lean file:
 * a module's `-- generated from <module> — do not edit`, and the docstring
 * line of `External.lean`, `Shapes.lean` and the DRT oracles naming their
 * generator. A bare "do not edit" is not enough: a hand-written file saying
 * so is not the translator's (T-P2-43 review). */
const GENERATED_LEAN_MARKER = /^-- generated from .+ — do not edit$|`scripts\/gen-corpus-lean\.mjs`[^\n]*; do not edit\./m

/** Is `text` (a file under the generated tree) one the translator writes?
 * A generated Lean file starts with `import TsLean` and carries a
 * {@link GENERATED_LEAN_MARKER} line; a source map is a `tsl-map/1`
 * document. */
function generatedShape(rel: string, text: string): boolean {
  if (rel.endsWith(".sourcemap.json")) {
    try {
      return (JSON.parse(text) as { readonly version?: unknown }).version === "tsl-map/1"
    } catch {
      return false
    }
  }
  return rel.endsWith(".lean") && text.startsWith("import TsLean") && GENERATED_LEAN_MARKER.test(text)
}

/** Is `text` a root module `<root>.lean` the translator writes (only
 * `import <root>.…` lines)? */
function generatedRootShape(root: string, text: string): boolean {
  const line = new RegExp(`^import ${root}(?:\\.[A-Za-z0-9_]+)+$`)
  const lines = text.split("\n").filter((l) => l !== "")
  return lines.length > 0 && lines.every((l) => line.test(l))
}

/** The content of the regular file at `path`, `null` when there is none, or
 * `undefined` for anything else there (a symbolic link, a directory): never
 * followed, never overwritten, never deleted. */
function regularFileText(path: string): string | null | undefined {
  let stat
  try {
    stat = lstatSync(path)
  } catch {
    return null
  }
  return stat.isFile() ? readFileSync(path, "utf8") : undefined
}

/** Write a generated Lean tree (`leanCorpusFiles`) under `out` and remove
 * the files under `<root>/` it no longer produces (a module deleted or
 * renamed since the last run), so a later `--check` finds no orphan. The
 * tree is the translator's, but only the files it writes: a file under
 * `<root>/` that is not one (`generatedShape`), a root module `<root>.lean`
 * that is not one, or a symbolic link on a path it writes or removes, is
 * never overwritten or deleted; the write is refused before anything is
 * written. Emptied directories under `<root>/` are removed. */
export function writeLeanTree(out: string, files: Readonly<Record<string, string>>, root: string): { readonly written: number; readonly removed: readonly string[] } {
  const orphans = compareTree(out, files, [root]).orphan
  const foreign: string[] = []
  for (const rel of [...new Set([...orphans, ...Object.keys(files)])].sort()) {
    const text = regularFileText(join(out, rel))
    if (text === null) continue
    const ours = text !== undefined && (rel === `${root}.lean` ? generatedRootShape(root, text) : generatedShape(rel, text))
    if (!ours) foreign.push(rel)
  }
  for (const dir of [root, ...new Set(Object.keys(files).flatMap((rel) => rel.split("/").slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join("/"))))]) {
    try {
      if (lstatSync(join(out, dir)).isSymbolicLink()) foreign.push(dir)
    } catch {
      // not there yet
    }
  }
  if (foreign.length > 0) {
    throw new Error(`${[...new Set(foreign)].map((rel) => join(out, rel)).join(", ")}: on a path the translator owns (${root}.lean, ${root}/), but not a file it generates (a generated Lean file starts with \`import TsLean\` and carries its "generated … do not edit" line; a source map is tsl-map/1; the root module only imports ${root}.…; never a symbolic link); move ${foreign.length === 1 ? "it" : "them"} away (nothing was written)`)
  }
  for (const [rel, content] of Object.entries(files)) {
    const p = join(out, rel)
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, content, "utf8")
  }
  for (const rel of orphans) unlinkSync(join(out, rel))
  // Directories the removal emptied, deepest first, never `<root>/` itself.
  const dirs = [...new Set(orphans.flatMap((rel) => {
    const parts = rel.split("/").slice(0, -1)
    return parts.map((_, i) => parts.slice(0, i + 1).join("/")).filter((d) => d !== root)
  }))].sort((a, b) => b.length - a.length)
  for (const d of dirs) {
    try {
      if (readdirSync(join(out, d)).length === 0) rmdirSync(join(out, d))
    } catch {
      // already gone
    }
  }
  return { written: Object.keys(files).length, removed: orphans }
}
