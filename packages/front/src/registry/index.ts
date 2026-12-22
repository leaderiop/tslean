import { externalContractProblem, pushAll } from "@ts-lean/tsir"
import { readdirSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import path from "node:path"
import type { ExternalContract, LibModelId, Origin } from "@ts-lean/tsir"
import { builtinRef, builtinRefOfOrigin, builtinRow, canonicalModelId, catalogueOwners, catalogueRows } from "@ts-lean/tsir/builtins"
import type { BuiltinError, BuiltinRef } from "@ts-lean/tsir/builtins"

export interface LibraryModelEntry {
  readonly id: LibModelId
  readonly kind: "fn" | "method" | "type"
  /** ES built-ins: derived from the catalogue (`modelled` iff the row has forms, else `opaque`);
   * the area files contribute only `pkg:` / adapter entries. `adapter` (T-P5-02): lowered by a
   * library adapter (`src/adapters/*`) into its own TSIR rows, never a facade `libCall` or an
   * opaque external. */
  readonly status: "modelled" | "opaque" | "block-owner" | "adapter"
  /** The governed version range of the package a `pkg:` entry models (ADR-EL-016, EL-COMP-001 pin policy; T-P5-15): a
   * major range `<N>.x`, which admits every version of major N, its prereleases included (`4.x` admits `4.0.0-rc.117` and
   * `4.1.0`). Every entry of one package carries the same range ({@link packageRangeOf} reads it; the constructor refuses a
   * disagreement). A declaration of the package at a version outside it (or with no version) is never matched to the
   * entry: {@link admitsPackageVersion} is the one comparison. Absent = no version is governed (the ES and `lib:` entries). */
  readonly packageRange?: string
  /** The built-in error a `pkg:` entry throws (T-P0-18). An ES built-in's thrown error is its
   * selected form's (the catalogue owns it, T-BLT-02), never recorded here. Absent = never throws. */
  readonly throws?: BuiltinError | undefined
  /** The external contract of an `opaque` entry that is no ES built-in (T-P3-17, EL-COMP-007 §9 R-External): the argument
   * places a call may write (`modifies`) and retain (`captures`). The lowering copies it onto the TSIR external record of
   * every call of the origin (`TsirExternal.contract`, `tsir/0.9`), which R-External reads. Absent = uncontracted: every
   * place may be written and retained. `readonly` in a declaration file is never a contract (spec 007 §2); only this
   * clause is. An ES built-in has none: the catalogue's `writes` fact is exact for it (§4a). */
  readonly contract?: ExternalContract | undefined
  /** Whether the operands of a call of this `opaque` entry that is no ES built-in fix its result, a throw included
   * (T-P6-89, EL-COMP-013 §3): the only way a package function is not refused as an external of unknown result
   * (`external-reads.ts`). A reviewed claim about the package's code, never inferred from its declaration file. It is no
   * part of the contract: a function that writes and keeps nothing can still read the clock. No entry carries it today.
   * An ES built-in has none (the catalogue answers, `externalFixity`), nor has an entry with a `packageRange`: the pass
   * reads the TSIR, which does not record the version the claim would be limited to. */
  readonly deterministic?: true
}

/** The contract every registry-area module must satisfy: a sorted `<area>.ts`
 * file next to this module exporting `areaEntries`. Areas are discovered by
 * directory scan (CONVENTIONS §4/§8: adding `registry/<area>.ts` requires no
 * edit to shared files), so `index.ts` carries no per-area static imports. */
export interface RegistryAreaModule {
  readonly areaEntries: ReadonlyArray<LibraryModelEntry>
}

export function modelIdForOrigin(origin: Origin): LibModelId | undefined {
  switch (origin.k) {
    case "local":
      return undefined
    case "lib":
      return `lib:${origin.name}`
    case "package":
      return `pkg:${origin.pkg}/${origin.module}#${origin.export}`
  }
}

const MAJOR_RANGE = /^(0|[1-9][0-9]*)\.x$/
/** A semantic version (semver.org §2, §9, §10): `MAJOR.MINOR.PATCH`, an optional prerelease and an optional build. */
const SEMVER = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

/** Whether a package `version` (the `version` of its `package.json`; `undefined` when it records none) is inside a
 * governed `packageRange` (T-P5-15). A missing or malformed version is outside every range: it is not governed. */
export function admitsPackageVersion(range: string, version: string | undefined): boolean {
  const major = MAJOR_RANGE.exec(range)
  if (major === null) throw new Error(`malformed package range ${JSON.stringify(range)}: a governed range is <major>.x`)
  const parsed = version === undefined ? null : SEMVER.exec(version)
  return parsed !== null && parsed[1] === major[1]
}

/** The governed range of a package, read from its registry entries (T-P5-15; ADR-EL-016: the range lives on the entries
 * and nowhere else): the one `packageRange` every `pkg:<pkg>/…` entry carries, or `undefined` when none carries one (no
 * version of the package is governed). Entries of one package that disagree (two ranges, or a range on some and none on
 * others) are a registry error: a reference would be governed or not by which entry it happened to match. */
export function packageRangeOf(entries: Iterable<LibraryModelEntry>, pkg: string): string | undefined {
  const prefix = `pkg:${pkg}/`
  const ranges = new Set<string | undefined>()
  for (const entry of entries) if (entry.id.startsWith(prefix)) ranges.add(entry.packageRange)
  if (ranges.size > 1) throw new Error(`package ${pkg}: its registry entries disagree on the governed range (${[...ranges].map((r) => r ?? "none").join(", ")})`)
  return ranges.values().next().value
}

/** The package a `pkg:` model id names (`pkg:effect/Effect#gen` → `effect`, `pkg:@s/p/M#x` → `@s/p`). */
function packageOfModelId(id: string): string {
  const path = id.slice("pkg:".length).split("/")
  return path[0]!.startsWith("@") ? `${path[0]}/${path[1]}` : path[0]!
}

const kindOfPlacement = (placement: BuiltinRef["placement"]): LibraryModelEntry["kind"] => (placement === "instance" ? "method" : "fn")

/** The derived entry of an ES id (D-03 §7): `modelled` iff the catalogue row has call forms. */
function derivedEntry(id: LibModelId): LibraryModelEntry | undefined {
  const ref = builtinRef(id)
  if (ref === undefined || !isCataloguedOwner(ref)) return undefined
  return { id, kind: kindOfPlacement(ref.placement), status: builtinRow(ref).forms.length > 0 ? "modelled" : "opaque" }
}

/** Read from the catalogue at each call (about 6 µs), never memoized at module level: a module-level set outlived every
 * extraction and was built by whichever test asked first in file order (T-P2-144). */
function isCataloguedOwner(ref: BuiltinRef): boolean {
  return ref.family !== undefined || catalogueOwners().some(({ owner }) => owner === ref.owner)
}

/** One canonical derived entry per catalogued row, in catalogue order. */
function derivedEntries(): ReadonlyArray<LibraryModelEntry> {
  return catalogueRows().map(({ ref, forms }) => ({
    id: canonicalModelId(ref),
    kind: kindOfPlacement(ref.placement),
    status: forms.length > 0 ? "modelled" : "opaque",
  }))
}

/** ES built-ins always come from the catalogue (`@ts-lean/tsir/builtins`); the constructor takes
 * only the adapter / package entries the area files contribute. */
export class LibraryRegistry {
  readonly #entries: ReadonlyMap<LibModelId, LibraryModelEntry>

  constructor(adapterEntries: Iterable<LibraryModelEntry>) {
    const indexed = new Map<LibModelId, LibraryModelEntry>()
    for (const entry of adapterEntries) {
      if (indexed.has(entry.id)) throw new Error(`duplicate library model id: ${entry.id}`)
      if (entry.contract !== undefined) assertContractable(entry, entry.contract)
      if (entry.deterministic === true) assertDeterministic(entry)
      if (entry.packageRange !== undefined) assertGovernable(entry, entry.packageRange)
      indexed.set(entry.id, entry)
    }
    // One range per package (`packageRangeOf` throws on a disagreement).
    for (const pkg of new Set([...indexed.keys()].filter((id) => id.startsWith("pkg:")).map(packageOfModelId))) packageRangeOf(indexed.values(), pkg)
    this.#entries = indexed
  }

  /** The origin-exact model id: a package / adapter origin iff an area registers it, an ES origin
   * iff its owner is catalogued (so a catalogued OPAQUE member answers too: branch on `get(id).status`,
   * never on `undefined`). */
  lookup(origin: Origin): LibModelId | undefined {
    const id = modelIdForOrigin(origin)
    if (id === undefined) return undefined
    if (origin.k === "lib") {
      const ref = builtinRefOfOrigin(origin)
      if (ref !== undefined) return isCataloguedOwner(ref) ? id : undefined
    }
    return this.#entries.has(id) ? id : undefined
  }

  get(id: LibModelId): LibraryModelEntry | undefined {
    return this.#entries.get(id) ?? derivedEntry(id)
  }

  /** The adapter entries, then one derived entry per catalogued ES row (canonical owners). */
  entries(): ReadonlyArray<LibraryModelEntry> {
    return [...this.#entries.values(), ...derivedEntries().filter(({ id }) => !this.#entries.has(id))]
  }
}

/** A contract belongs only on an entry whose calls lower to an opaque external (`status: "opaque"`) and that is no ES
 * built-in (the catalogue is exact for those), in its one spelling (`externalContractProblem`). */
function assertContractable(entry: LibraryModelEntry, contract: ExternalContract): void {
  if (entry.status !== "opaque") throw new Error(`library model ${entry.id}: a contract belongs only on an opaque entry (its calls are opaque externals), not on a ${entry.status} one`)
  if (builtinRef(entry.id) !== undefined) throw new Error(`library model ${entry.id}: an ES built-in carries no contract (its catalogue row's writes fact is exact, spec 007 §4a)`)
  const problem = externalContractProblem(contract)
  if (problem !== undefined) throw new Error(`library model ${entry.id}: ${problem}`)
}

/** `deterministic` belongs only where a call is an opaque external the catalogue does not judge, for every version. */
function assertDeterministic(entry: LibraryModelEntry): void {
  if (entry.status !== "opaque") throw new Error(`library model ${entry.id}: only an opaque entry is declared deterministic (its calls are opaque externals), not a ${entry.status} one`)
  if (builtinRef(entry.id) !== undefined) throw new Error(`library model ${entry.id}: an ES built-in is not declared deterministic (the catalogue answers, externalFixity)`)
  if (entry.packageRange !== undefined) throw new Error(`library model ${entry.id}: an entry with a package range is not declared deterministic (a call in the TSIR does not record its package's version)`)
}

/** A range belongs only on a `pkg:` entry (a package has a version; an ES or `lib:` model has none), in its one spelling. */
function assertGovernable(entry: LibraryModelEntry, range: string): void {
  if (!entry.id.startsWith("pkg:")) throw new Error(`library model ${entry.id}: a package range belongs only on a pkg: entry`)
  if (!MAJOR_RANGE.test(range)) throw new Error(`library model ${entry.id}: malformed package range ${JSON.stringify(range)}: a governed range is <major>.x`)
}

const REGISTRY_DIR = fileURLToPath(new URL("./", import.meta.url))

/** Area-module files: lowercase `<area>.ts` siblings of `index.ts`, `index`
 * itself excluded. Sorted for deterministic combination order. */
export function discoverAreaFiles(directory: string = REGISTRY_DIR): string[] {
  const names: string[] = readdirSync(directory)
  return names
    .filter((name: string) => /^[a-z][a-z0-9-]*\.ts$/.test(name) && name !== "index.ts")
    .sort()
    .map((name: string) => path.join(directory, name))
}

/** Import one area module and return its contributed entries. */
export async function importAreaEntries(
  file: string,
): Promise<ReadonlyArray<LibraryModelEntry>> {
  const module = (await import(pathToFileURL(file).href)) as Partial<RegistryAreaModule>
  if (!Array.isArray(module.areaEntries)) {
    throw new Error(`registry area ${file} must export an areaEntries array`)
  }
  return module.areaEntries
}

/** Combine every discovered area module's entries, in sorted file order. */
export async function discoverAreaEntries(
  directory: string = REGISTRY_DIR,
): Promise<ReadonlyArray<LibraryModelEntry>> {
  const entries: LibraryModelEntry[] = []
  for (const file of discoverAreaFiles(directory)) {
    pushAll(entries, (await importAreaEntries(file)))
  }
  return entries
}

/** The default registry over all discovered area modules. */
export async function loadLibraryRegistry(
  directory: string = REGISTRY_DIR,
): Promise<LibraryRegistry> {
  return new LibraryRegistry(await discoverAreaEntries(directory))
}

export const libraryRegistry: Promise<LibraryRegistry> = loadLibraryRegistry()

