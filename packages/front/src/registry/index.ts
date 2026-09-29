import { readdirSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import path from "node:path"
import type { LibModelId, Origin } from "@ts-lean/tsir"

export interface LibraryModelEntry {
  readonly id: LibModelId
  readonly kind: "fn" | "method" | "type"
  readonly arity: number
  /** `adapter` (T-P5-02): lowered by a library adapter (`src/adapters/*`) into
   * its own TSIR rows, never a facade `libCall` or an opaque external. */
  readonly status: "modelled" | "opaque" | "block-owner" | "adapter"
  readonly packageRange?: string
  /** The built-in error this entry throws (T-P0-18), e.g. reduce on empty →
   * TypeError. Absent = the entry never throws. */
  readonly throws?: "TypeError" | "RangeError" | "SyntaxError" | "EvalError" | undefined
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

export class LibraryRegistry {
  readonly #entries: ReadonlyMap<LibModelId, LibraryModelEntry>

  constructor(entries: Iterable<LibraryModelEntry>) {
    const indexed = new Map<LibModelId, LibraryModelEntry>()
    for (const entry of entries) {
      if (indexed.has(entry.id)) throw new Error(`duplicate library model id: ${entry.id}`)
      indexed.set(entry.id, entry)
    }
    this.#entries = indexed
  }

  lookup(origin: Origin): LibModelId | undefined {
    const id = modelIdForOrigin(origin)
    return id !== undefined && this.#entries.has(id) ? id : undefined
  }

  get(id: LibModelId): LibraryModelEntry | undefined {
    return this.#entries.get(id)
  }

  entries(): ReadonlyArray<LibraryModelEntry> {
    return [...this.#entries.values()]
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

