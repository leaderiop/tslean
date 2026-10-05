import { readdirSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import path from "node:path"
import type { LibModelId, Origin } from "@ts-lean/tsir"
import { builtinRef, builtinRefOfOrigin, builtinRow, catalogueOwners, catalogueRows } from "@ts-lean/tsir/builtins"
import type { BuiltinError, BuiltinRef } from "@ts-lean/tsir/builtins"

export interface LibraryModelEntry {
  readonly id: LibModelId
  readonly kind: "fn" | "method" | "type"
  /** ES built-ins: derived from the catalogue (`modelled` iff the row has forms, else `opaque`);
   * the area files contribute only `pkg:` / adapter entries. `adapter` (T-P5-02): lowered by a
   * library adapter (`src/adapters/*`) into its own TSIR rows, never a facade `libCall` or an
   * opaque external. */
  readonly status: "modelled" | "opaque" | "block-owner" | "adapter"
  readonly packageRange?: string
  /** The built-in error a `pkg:` entry throws (T-P0-18). An ES built-in's thrown error is its
   * selected form's (the catalogue owns it, T-BLT-02), never recorded here. Absent = never throws. */
  readonly throws?: BuiltinError | undefined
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

const kindOfPlacement = (placement: BuiltinRef["placement"]): LibraryModelEntry["kind"] => (placement === "instance" ? "method" : "fn")

/** The derived entry of an ES id (D-03 §7): `modelled` iff the catalogue row has call forms. */
function derivedEntry(id: LibModelId): LibraryModelEntry | undefined {
  const ref = builtinRef(id)
  if (ref === undefined || !isCataloguedOwner(ref)) return undefined
  return { id, kind: kindOfPlacement(ref.placement), status: builtinRow(ref).forms.length > 0 ? "modelled" : "opaque" }
}

let cataloguedOwners: ReadonlySet<string> | undefined
function isCataloguedOwner(ref: BuiltinRef): boolean {
  cataloguedOwners ??= new Set(catalogueOwners().map(({ owner }) => owner))
  return ref.family !== undefined || cataloguedOwners.has(ref.owner)
}

/** One canonical derived entry per catalogued row, in catalogue order. */
function derivedEntries(): ReadonlyArray<LibraryModelEntry> {
  return catalogueRows().map(({ ref, forms }) => ({
    id: `lib:es/${ref.owner}#${ref.placement === "instance" ? "prototype." : ""}${ref.member}` as LibModelId,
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
      indexed.set(entry.id, entry)
    }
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
    entries.push(...(await importAreaEntries(file)))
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

