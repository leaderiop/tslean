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
 * - `ProjectRefused`: the whole-project refusal the pipeline's
 *   `extractTypeValid` (`pipeline/extract.ts`, the one extraction every CLI
 *   command runs) throws for an error-category TypeScript diagnostic or a
 *   missing `strict` (TSL-E001/TSL-E002, ADR-EL-006). */

import { lstatSync, mkdirSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type { ExtractResult, SchemaInputDomain } from "@ts-lean/front"
import type { GoldenManifest, GoldenSchemaDomain, SourceSpan, TsirModule } from "@ts-lean/tsir"
import { GOLDEN_VERSION, GoldenError, PROGRAM_INDEX, SCHEMA_VERSION, decodeGoldens, goldenFileName, idModule, toCanonicalJson } from "@ts-lean/tsir"
import { buildSourceMap, renderSourceMap } from "@ts-lean/translate"
import type { Translation } from "@ts-lean/translate"
import { translating } from "./pipeline/defects.ts"
import { CORPUS } from "./pipeline/layout.ts"

export { GOLDEN_VERSION, PROGRAM_INDEX, goldenFileName }
export type { GoldenManifest }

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

/** The generated-layout refusal (EL-COMP-008 `TSL-E510`). */
export const LAYOUT_CODE = "TSL-E510"

/** The import-cycle refusal (EL-COMP-008 `TSL-E511`): here only for a cycle
 * the translator's declaration refusals cannot break (`translate()`). */
export const CYCLE_CODE = "TSL-E511"

const moduleSpan = (modulePath: string): SourceSpan => ({ file: modulePath, start: 0, end: 0, line: 1, column: 1 })

/** The TSIR goldens of an extraction (T-P0-14): one canonical JSON per module
 * whose path starts with `prefix`, plus a manifest carrying the declaration
 * outcomes the TSIR does not (front-end refusals, type statement spans, error
 * diagnostics, realm-assumption-6 reliances, schema input domains). */
export function tsirGoldenFiles(
  result: Pick<ExtractResult, "program" | "outcomes" | "realmReliances" | "declaredTypes" | "installedEffect" | "classMembers"> & { readonly schemaDomains?: readonly SchemaInputDomain[]; readonly notEs?: readonly string[] },
  options: { readonly prefix: string; readonly source: string; readonly scope: string },
): { readonly files: Readonly<Record<string, string>>; readonly manifest: GoldenManifest } {
  const inScope = (decl: string): boolean => (idModule(decl) ?? "").startsWith(options.prefix)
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
  // The statement spans of the type-only declarations (named types and type
  // aliases) and of the admitted record classes, whose `t:` outcome is
  // `extracted` (T-P6-05; T-P6-09 admits their constructors, so a library's
  // class reaches it): TSL-C3 counts every `t:` outcome of the front end, and
  // `verify` reads them from here (`tsl-c3.ts`), so a class left out was
  // counted by the census and not by `verify`. The source maps read a type's
  // span from its TSIR declaration (tsir/0.10, T-P0-27), not from here.
  const typeSpans = result.outcomes
    .filter((o) => (o.status === "typeOnly" || (o.status === "extracted" && o.decl.startsWith("t:"))) && o.span !== undefined && inScope(o.decl))
    .map((o) => ({ decl: o.decl, span: o.span! }))
  const errorDiagnostics = result.program.diagnostics
    .filter((d) => d.category === "error")
    .map((d) => ({ code: String(d.code), span: d.span }))
  // T-P3-11: the declarations whose extraction relies on realm assumption 6
  // (spec 007 §6/§10); every theorem about one of them holds under it.
  const realmReliances = result.realmReliances
    .filter((r) => inScope(r.decl))
    .map((r) => ({ decl: r.decl as string, assumption: r.assumption as string, id: r.id as string, span: r.span }))
  // T-P5-12: the schema input domains of the functions that were EXTRACTED (a refused function has no TSIR and no
  // oracle entry, so no run draws its inputs), sorted by declaration then parameter: DRT draws each from its schema
  // and `verify` registers its input-domain assumption (EL-COMP-011 §6).
  const extracted = new Set(result.program.modules.flatMap((m) => m.functions.map((f) => f.id as string)))
  const schemaDomains = (result.schemaDomains ?? [])
    .filter((d) => inScope(d.decl) && extracted.has(d.decl))
    .map((d): GoldenSchemaDomain => ({ decl: d.decl, param: d.param, paramName: d.paramName, schema: { module: d.schema.module, name: d.schema.name, exported: d.schema.exported }, span: d.span }))
    .sort((a, b) => (a.decl < b.decl ? -1 : a.decl > b.decl ? 1 : a.param - b.param))
  // T-P6-469: the functions that have a receiver, for a report that says `this` where the program does.
  const receivers = result.outcomes.filter((o) => o.receiver === true && inScope(o.decl) && extracted.has(o.decl)).map((o) => o.decl).sort()
  // T-P6-320: the rows of the classes in TSL-C3, whether a class is refused or not.
  const classMembers = (result.classMembers ?? []).filter((c) => inScope(c.decl))
  const generics = new Map<string, string[]>()
  for (const o of result.outcomes) {
    if (o.instanceOf === undefined || !inScope(o.decl)) continue
    const decl = `v:${idModule(o.decl)}#${o.instanceOf}`
    generics.set(decl, [...(generics.get(decl) ?? []), o.decl])
  }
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
    schemaDomains,
    receivers,
    ...(result.notEs === undefined ? {} : { notEs: result.notEs }),
    declaredTypes: result.declaredTypes ?? [],
    ...(result.installedEffect === undefined ? {} : { installedEffect: result.installedEffect }),
    ...(classMembers.length === 0 ? {} : { classMembers }),
    ...(generics.size === 0 ? {} : { generics: [...generics].map(([decl, instances]) => ({ decl, instances })) }),
    // The program's content hash is deliberately NOT recorded: it hashes the in-memory program
    // (incl. advisory diagnostics, which depend on the local TypeScript
    // patch, review I4) and would make the committed manifest environment-sensitive.
  }
  files["manifest.json"] = `${JSON.stringify(manifest, null, 2)}\n`
  return { files, manifest }
}

/** Read committed goldens strictly: the fs adapter over `decodeGoldens`
 * (`@ts-lean/tsir`, T-PIPE-10), which owns every check. Its refusals carry
 * the file name inside the directory; this prefixes them with `dir`. */
export function readTsirGoldens(dir: string): { readonly manifest: GoldenManifest; readonly modules: readonly TsirModule[] } {
  try {
    return decodeGoldens({ list: () => readdirSync(dir), read: (name) => readFileSync(join(dir, name), "utf8") })
  } catch (e) {
    if (e instanceof GoldenError) throw new Error(`${dir}/${e.message}`)
    throw e
  }
}

/** The Lean corpus of decoded modules (T-P2-09): paths are relative to the
 * Lean source root (`TsLeanCorpus.lean`, `TsLeanCorpus/<M>.lean`, …).
 * `reverse` is the determinism gate's order perturbation (T-P2-14); `root`
 * generates the tree under a root namespace (`<root>.lean`, `<root>/**`,
 * every name `<root>.…`; the corpus is `TsLeanCorpus`). Throws
 * {@link ProjectRefused} (`TSL-E510`) when the modules do not fit the layout
 * (`LeanNames.layoutProblems`), or (`TSL-E511`) when their type declarations
 * alone import one another in a cycle: the translator's `projectRefusals`.
 * The modules are translated as ONE program (`translate()`, T-P2-55):
 * each module imports every module whose declarations its Lean text names.
 * The source maps are built from the translation's per-declaration outcomes
 * (`buildSourceMap`); {@link leanCorpusTranslation} also returns the
 * `Translation`, for a caller that reads module identities or outcomes. */
export function leanCorpusTranslation(
  manifest: Pick<GoldenManifest, "refused">,
  decoded: readonly TsirModule[],
  options: { readonly reverse?: boolean; readonly prefix?: string; readonly root: string; readonly gaveUp?: ReadonlyMap<string, string> },
): { readonly files: Readonly<Record<string, string>>; readonly translation: Translation } {
  const prefix = options.prefix ?? CORPUS.scopePrefix
  const root = options.root
  const ordered = [...decoded].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  if (options.reverse === true) ordered.reverse()
  const covered = ordered.filter((mod) => mod.path.startsWith(prefix))
  const translation = translating(covered, { root, ...(options.gaveUp === undefined ? {} : { gaveUp: options.gaveUp }) })
  if (translation.projectRefusals.length > 0) {
    const layout = translation.projectRefusals.filter((r) => r.code === LAYOUT_CODE)
    const refusals = layout.length > 0 ? layout : translation.projectRefusals
    throw new ProjectRefused(layout.length > 0 ? "Lean layout refused" : "import cycle refused", refusals.map((r) => ({ code: r.code, message: r.message, span: moduleSpan(r.module) })))
  }
  const files: Record<string, string> = { ...translation.files }
  for (const mod of covered) {
    const identity = translation.modules.get(mod.path)!
    // Every emitted or translator-refused declaration carries its TSIR span on
    // its outcome (a type's since tsir/0.10, T-P0-27); the front end's refusals
    // come from the manifest.
    const ofModule = (row: { readonly decl: string }): boolean => idModule(row.decl) === mod.path
    files[identity.file.replace(/\.lean$/, ".sourcemap.json")] = renderSourceMap(
      buildSourceMap(translation, mod.path, { refused: manifest.refused.filter(ofModule) }),
    )
  }
  return { files, translation }
}

/** {@link leanCorpusTranslation}'s files. */
export function leanCorpusFiles(...args: Parameters<typeof leanCorpusTranslation>): Readonly<Record<string, string>> {
  return leanCorpusTranslation(...args).files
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
