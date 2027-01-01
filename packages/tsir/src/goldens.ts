/** The committed TSIR goldens, fs-free (T-PIPE-10, C07.14): the golden file
 * layout (`goldenFileName`, the program index, the format version), the
 * strict manifest decoder and `decodeGoldens`, which reads a golden directory
 * through a {@link GoldenSource} (a listing and a reader), so this package
 * stays environment-neutral and every reader (the CLI's `readTsirGoldens`, the
 * translator's tests) shares one set of checks: the manifest is decoded
 * strictly, its golden version is checked, a module document the manifest does
 * not name is an error, every named module is decoded strictly with the
 * manifest's declared schema version and holds the path the manifest names. */

import type { SourceSpan, TsirModule } from "./schema.ts"
import { decodeTsirModule } from "./schema.ts"

export const GOLDEN_VERSION = "tsir-goldens/1"

/** The manifest's file name inside a golden directory. */
export const MANIFEST_FILE = "manifest.json"

/** The program index `ts-lean extract --out` writes next to the module
 * documents (`writeProgram`); never a module document. */
export const PROGRAM_INDEX = "program.tsir.json"

/** A golden directory, as far as a reader needs it: the names of its files
 * and the text of one of them. */
export interface GoldenSource {
  list(): readonly string[]
  read(name: string): string
}

/** A golden-directory refusal: `file` is the name inside the directory the
 * refusal is about, `detail` what is wrong with it. `message` is
 * `${file}: ${detail}`; an adapter that knows the directory prefixes it. */
export class GoldenError extends Error {
  readonly file: string
  readonly detail: string

  constructor(file: string, detail: string) {
    super(`${file}: ${detail}`)
    this.name = "GoldenError"
    this.file = file
    this.detail = detail
  }
}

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
  /** The extracted functions' parameters declared with an Effect schema's decoded type (`typeof S.Type`, the front's
   * `schemaInputDomains`, EL-COMP-011 §6), sorted by declaration then parameter (T-P5-12): DRT draws each from its
   * schema, and `verify` registers its input-domain assumption. Absent in a manifest written before T-P5-12: none. */
  readonly schemaDomains?: readonly GoldenSchemaDomain[]
  /** The extracted functions whose first parameter is the object `this` of a method or an accessor, sorted (T-P6-469): their
   * module documents name it `self`, as they name a parameter that the program calls so. Absent in an older manifest: a
   * reader then has only the name `self`. */
  readonly receivers?: readonly string[]
  /** The files of the program that TypeScript does not take for ES modules, or not surely (EL-COMP-005 §2.1), sorted (T-P6-626): the comparison with
   * Node names those that Node ran as ES modules. Absent: none, or an older manifest. */
  readonly notEs?: readonly string[]
  /** The declaration files whose types the results believe, by package (T-P6-554, EL-COMP-013 §4): what the entry
   * `a:declared-types.1` names in part. `package: null`: files of the program itself. Absent in an older manifest: not known. */
  readonly declaredTypes?: readonly { readonly package: string | null; readonly files: readonly string[] }[]
  /** The copies of `effect` that the results rely on (T-P6-804, EL-COMP-013 §4), about which the entry `a:installed-effect.1` is. `compared`: the copy
   * has the files of a release that the rows were compared with. Absent: none, or an older manifest. */
  readonly installedEffect?: readonly { readonly version: string; readonly compared: boolean }[]
  /** The members that hold code of each class that writes some, refused or not: the rows of the class in TSL-C3 (T-P6-320, EL-COMP-013 §4).
   * `within`: the declaration whose definition has the code of a function that a field holds. Absent: none, or an older manifest. */
  readonly classMembers?: readonly { readonly decl: string; readonly members: readonly { readonly id: string; readonly within?: string }[] }[]
  /** The generic functions and their instances, refused or not: each is one row of TSL-C3 (T-P6-320, EL-COMP-013 §4). `decl`: the id that the
   * function itself would have. Absent: none, or an older manifest. */
  readonly generics?: readonly { readonly decl: string; readonly instances: readonly string[] }[]
}

/** One schema input domain of the manifest: the parameter `param` (named `paramName`) of the function `decl` is
 * declared as the decoded type of the const `schema.name` of `schema.module` (`exported`: a harness can import it). */
export interface GoldenSchemaDomain {
  readonly decl: string
  readonly param: number
  readonly paramName: string
  readonly schema: { readonly module: string; readonly name: string; readonly exported: boolean }
  readonly span: SourceSpan
}

/** Golden file name for one module path (`apps/ledger-service.ts` →
 * `apps__ledger-service.tsir.json`, the canonical module file pattern). */
export function goldenFileName(modulePath: string): string {
  return `${modulePath.replaceAll("/", "__").replace(/\.ts$/, "")}.tsir.json`
}

/** The manifest, decoded as strictly as the modules (EL-COMP-005 §8.2): every
 * key it and its rows declare, of the declared type, and no other key at any
 * depth (a row key a reader does not know would be dropped without a word). */
function decodeManifest(data: unknown): GoldenManifest {
  const fail = (path: string, why: string): never => {
    throw new GoldenError(MANIFEST_FILE, `${path}: ${why}`)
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
  const m = record("manifest", data, ["goldenVersion", "schemaVersion", "source", "scope", "modules", "refused", "typeSpans", "errorDiagnostics", "realmReliances"], ["schemaDomains", "receivers", "notEs", "declaredTypes", "installedEffect", "classMembers", "generics"])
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
  if (m.schemaDomains !== undefined) arr("schemaDomains", m.schemaDomains, (p, x) => {
    const o = record(p, x, ["decl", "param", "paramName", "schema", "span"])
    str(`${p}.decl`, o.decl)
    if (!Number.isInteger(o.param) || (o.param as number) < 0) fail(`${p}.param`, "not a parameter index")
    str(`${p}.paramName`, o.paramName)
    const schema = record(`${p}.schema`, o.schema, ["module", "name", "exported"])
    str(`${p}.schema.module`, schema.module)
    str(`${p}.schema.name`, schema.name)
    if (typeof schema.exported !== "boolean") fail(`${p}.schema.exported`, "not a boolean")
    span(`${p}.span`, o.span)
  })
  if (m.receivers !== undefined) arr("receivers", m.receivers, str)
  if (m.notEs !== undefined) arr("notEs", m.notEs, str)
  if (m.declaredTypes !== undefined) arr("declaredTypes", m.declaredTypes, (p, x) => {
    const o = record(p, x, ["package", "files"])
    if (o.package !== null) str(`${p}.package`, o.package)
    arr(`${p}.files`, o.files, str)
  })
  if (m.installedEffect !== undefined) arr("installedEffect", m.installedEffect, (p, x) => {
    const o = record(p, x, ["version", "compared"])
    str(`${p}.version`, o.version)
    if (typeof o.compared !== "boolean") fail(`${p}.compared`, "not a boolean")
  })
  if (m.classMembers !== undefined) arr("classMembers", m.classMembers, (p, x) => {
    const o = record(p, x, ["decl", "members"])
    str(`${p}.decl`, o.decl)
    arr(`${p}.members`, o.members, (q, y) => {
      const member = record(q, y, ["id"], ["within"])
      str(`${q}.id`, member.id)
      if (member.within !== undefined) str(`${q}.within`, member.within)
    })
  })
  if (m.generics !== undefined) arr("generics", m.generics, (p, x) => {
    const o = record(p, x, ["decl", "instances"])
    str(`${p}.decl`, o.decl)
    arr(`${p}.instances`, o.instances, str)
  })
  return m as unknown as GoldenManifest
}

/** Decode a golden directory strictly. The manifest is decoded strictly, every
 * module named by it is decoded with the manifest's declared version; a module
 * document the manifest does not name is an error (an orphan would be
 * silently ignored). Throws {@link GoldenError}. */
export function decodeGoldens(source: GoldenSource): { readonly manifest: GoldenManifest; readonly modules: readonly TsirModule[] } {
  const manifest = decodeManifest(JSON.parse(source.read(MANIFEST_FILE)))
  if (manifest.goldenVersion !== GOLDEN_VERSION) {
    throw new GoldenError(MANIFEST_FILE, `golden format ${JSON.stringify(manifest.goldenVersion)} is not ${GOLDEN_VERSION}`)
  }
  const named = new Set(manifest.modules.map(goldenFileName))
  for (const f of source.list()) {
    // `extract --out` writes the program index next to the modules; no
    // module document can have its name (`tsirGoldenFiles` refuses it).
    if (f === PROGRAM_INDEX && !named.has(f)) continue
    if (f.endsWith(".tsir.json") && !named.has(f)) throw new GoldenError(f, "module document not named by manifest.json")
  }
  const modules = manifest.modules.map((path) => {
    const file = goldenFileName(path)
    try {
      const mod = decodeTsirModule(manifest.schemaVersion, JSON.parse(source.read(file)))
      if (mod.path !== path) throw new Error(`holds module ${mod.path}, manifest names ${path}`)
      return mod
    } catch (e) {
      throw new GoldenError(file, e instanceof Error ? e.message : String(e))
    }
  })
  return { manifest, modules }
}
