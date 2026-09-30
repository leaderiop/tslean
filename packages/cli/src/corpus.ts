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
 *   externals, shapes, DRT oracles). */

import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import type { ExtractResult } from "@ts-lean/front"
import type { SourceSpan, TsirModule } from "@ts-lean/tsir"
import { SCHEMA_VERSION, decodeTsirModule, toCanonicalJson } from "@ts-lean/tsir"
import {
  buildSourceMap,
  collectExternalSignatures,
  collectShapes,
  moduleDependencies,
  renderExternalsFile,
  renderShapesFile,
  renderSourceMap,
  translateProgram,
} from "@ts-lean/translate"
import { oracleFiles } from "../../translate/src/oracle.ts"

export const GOLDEN_VERSION = "tsir-goldens/1"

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
  for (const mod of result.program.modules) {
    if (!mod.path.startsWith(options.prefix)) continue
    files[goldenFileName(mod.path)] = `${toCanonicalJson(mod)}\n`
    covered.push(mod.path)
  }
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

/** The Lean corpus of decoded modules (T-P2-09): paths are relative to the
 * Lean source root (`TsLeanCorpus.lean`, `TsLeanCorpus/<M>.lean`, …).
 * `reverse` is the determinism gate's order perturbation (T-P2-14). */
export function leanCorpusFiles(
  manifest: Pick<GoldenManifest, "refused" | "typeSpans">,
  decoded: readonly TsirModule[],
  options: { readonly reverse?: boolean; readonly prefix?: string } = {},
): Readonly<Record<string, string>> {
  const prefix = options.prefix ?? "apps/"
  const ordered = [...decoded].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  if (options.reverse === true) ordered.reverse()
  const files: Record<string, string> = {}
  const modules: string[] = []
  const covered: TsirModule[] = []
  for (const mod of ordered) {
    if (!mod.path.startsWith(prefix)) continue
    covered.push(mod)
    const suffix = leanModuleSuffix(mod.path)
    const depImports = moduleDependencies(mod).map((d) => `import TsLeanCorpus.${leanModuleSuffix(d)}`)
    const facadeImports = ["import TsLean", "import TsLean.Value", "import TsLeanCorpus.External", "import TsLeanCorpus.Shapes", ...depImports, "", "open TsLean", ""].join("\n")
    const program = {
      schemaVersion: SCHEMA_VERSION,
      project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
      dependencies: {},
      modules: [mod],
      diagnostics: [],
      contentHash: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    } as const
    const merged = `${facadeImports}\n${translateProgram(program).map((file) => file.content).join("\n")}`
    const rel = `TsLeanCorpus/${suffix.split(".").join("/")}`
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
  files["TsLeanCorpus/External.lean"] = renderExternalsFile(collectExternalSignatures(covered))
  // One canonical structure per structural record shape (T-P2-09-F4).
  files["TsLeanCorpus/Shapes.lean"] = renderShapesFile(collectShapes(covered))
  // The DRT oracles (T-P4-02): not imported by the library root.
  for (const [rel, content] of Object.entries(oracleFiles(covered).files)) files[`TsLeanCorpus/${rel}`] = content
  const imports = ["import TsLeanCorpus.External", "import TsLeanCorpus.Shapes", ...modules.map((m) => `import TsLeanCorpus.${leanModuleSuffix(m)}`)]
  return { "TsLeanCorpus.lean": `${imports.join("\n")}\n`, ...files }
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
