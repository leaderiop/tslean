/** T-P2-147 (D-15): the front mutation area `registry` (`src/registry/effect.ts`, `src/registry/index.ts`).
 *
 * In-process only (no spawned process): the Effect area's data rows are read through the module's exported tables and
 * its refusal-label function (the adapter spells its TSL-E401 refusals from them), and the library model registry is
 * exercised at its public interface (`modelIdForOrigin`, `LibraryRegistry`, the area discovery). A discovery case
 * writes its area modules into a fresh temporary directory and removes it. */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { catalogueOwners } from "@ts-lean/tsir/builtins"

import { EFFECT_ROWS, areaEntries, effectModelLabel } from "../src/registry/effect.ts"
import {
  discoverAreaEntries,
  discoverAreaFiles,
  importAreaEntries,
  libraryRegistry,
  loadLibraryRegistry,
  LibraryRegistry,
  modelIdForOrigin,
  type LibraryModelEntry,
} from "../src/registry/index.ts"

const REGISTRY_DIR = fileURLToPath(new URL("../src/registry/", import.meta.url))
const INDEX_URL = pathToFileURL(path.join(REGISTRY_DIR, "index.ts")).href

function withTempDir<T>(body: (dir: string) => Promise<T> | T): Promise<T> {
  const dir = mkdtempSync(path.join(tmpdir(), "tsl-mutation-registry-"))
  return Promise.resolve()
    .then(() => body(dir))
    .finally(() => rmSync(dir, { recursive: true, force: true }))
}

const areaSource = (id: string): string => `
import type { LibraryModelEntry } from "${INDEX_URL}"
export const areaEntries: ReadonlyArray<LibraryModelEntry> = [{ id: "${id}", kind: "fn", status: "opaque" }]
`

describe("the Effect area's rows (registry/effect.ts, EL-COMP-011 §4/§10)", () => {
  it("EFFECT_ROWS is the data-first arity, the admitted call, the refusal label, the R-External contract and the functions it only runs of each of the ten rows, in order", () => {
    // The adapter's TSL-E401 refusals spell `dataFirst` and check `arity`; `label` names a computation built by the row;
    // `contract` is the row's R-External contract (T-P5-13): every argument place captured, none modified; `onlyCalls` the places of
    // the functions it runs and hands to nobody (T-P6-432): `succeed` and `fail` hold theirs.
    expect(Object.entries(EFFECT_ROWS)).toEqual([
      ["succeed", { arity: 1, dataFirst: "Effect.succeed(a)", label: "Effect.succeed", contract: { modifies: [], captures: [0] }, onlyCalls: [] }],
      ["fail", { arity: 1, dataFirst: "Effect.fail(e)", label: "Effect.fail", contract: { modifies: [], captures: [0] }, onlyCalls: [] }],
      ["sync", { arity: 1, dataFirst: "Effect.sync(() => a)", label: "Effect.sync", contract: { modifies: [], captures: [0] }, onlyCalls: [0] }],
      ["map", { arity: 2, dataFirst: "Effect.map(ea, f)", label: "Effect.map", contract: { modifies: [], captures: [0, 1] }, onlyCalls: [1] }],
      ["flatMap", { arity: 2, dataFirst: "Effect.flatMap(ea, f)", label: "Effect.flatMap", contract: { modifies: [], captures: [0, 1] }, onlyCalls: [1] }],
      ["catchTag", { arity: 3, dataFirst: "Effect.catchTag(ea, \"Tag\", handler)", label: "Effect.catchTag", contract: { modifies: [], captures: [0, 1, 2] }, onlyCalls: [2] }],
      ["catch", { arity: 2, dataFirst: "Effect.catch(ea, handler)", label: "Effect.catch", contract: { modifies: [], captures: [0, 1] }, onlyCalls: [1] }],
      ["result", { arity: 1, dataFirst: "Effect.result(ea)", label: "Effect.result", contract: { modifies: [], captures: [0] }, onlyCalls: [] }],
      ["option", { arity: 1, dataFirst: "Effect.option(ea)", label: "Effect.option", contract: { modifies: [], captures: [0] }, onlyCalls: [] }],
      ["all", { arity: 1, dataFirst: "Effect.all([ea, eb, …])", label: "Effect.all", contract: { modifies: [], captures: [0] }, onlyCalls: [] }],
    ])
  })

  it("areaEntries is gen (the block owner), one adapter fn per row, the two port forms and the five adapter types", () => {
    // Every `pkg:effect` entry carries the governed version range (T-P5-15, EL-COMP-001); the `never` type models no package.
    const packageRange = "4.x"
    expect(areaEntries).toEqual([
      { id: "pkg:effect/Effect#gen", kind: "fn", status: "block-owner", packageRange },
      ...["succeed", "fail", "sync", "map", "flatMap", "catchTag", "catch", "result", "option", "all"].map((name) => ({ id: `pkg:effect/Effect#${name}`, kind: "fn", status: "adapter", packageRange })),
      { id: "pkg:effect/Context#Service", kind: "fn", status: "adapter", packageRange },
      { id: "pkg:effect/Context#Service.op", kind: "method", status: "adapter", packageRange },
      { id: "pkg:effect/Effect#Effect", kind: "type", status: "adapter", packageRange },
      { id: "pkg:effect/Result#Result", kind: "type", status: "adapter", packageRange },
      { id: "pkg:effect/Option#Option", kind: "type", status: "adapter", packageRange },
      { id: "pkg:effect/Layer#Layer", kind: "type", status: "adapter", packageRange },
      { id: "lib:ts/never#type", kind: "type", status: "adapter" },
    ])
  })

  it("effectModelLabel names the two port forms in words and reads any other Effect model id as Module.export", () => {
    expect(effectModelLabel("pkg:effect/Context#Service")).toBe("a service port read")
    expect(effectModelLabel("pkg:effect/Context#Service.op")).toBe("a service port operation")
    expect(effectModelLabel("pkg:effect/Effect#map")).toBe("Effect.map")
    expect(effectModelLabel("pkg:effect/Option#some")).toBe("Option.some")
    expect(effectModelLabel("pkg:effect/Context#Tag")).toBe("Context.Tag")
    // Only a leading `pkg:effect/<Module>#` is rewritten: another package, a prefixed id and an empty module stay as they are.
    expect(effectModelLabel("pkg:other/Effect#map")).toBe("pkg:other/Effect#map")
    expect(effectModelLabel("x pkg:effect/Effect#map")).toBe("x pkg:effect/Effect#map")
    expect(effectModelLabel("pkg:effect/#map")).toBe("pkg:effect/#map")
  })
})

describe("model ids of origins (registry/index.ts)", () => {
  it("a local origin has none; a lib origin is `lib:<name>`; a package origin is `pkg:<pkg>/<module>#<export>`", () => {
    expect(modelIdForOrigin({ k: "local", module: "input.ts", name: "f" })).toBeUndefined()
    expect(modelIdForOrigin({ k: "lib", name: "es/Math#floor" })).toBe("lib:es/Math#floor")
    expect(modelIdForOrigin({ k: "package", pkg: "@scope/p", module: "m", export: "e" })).toBe("pkg:@scope/p/m#e")
  })
})

describe("the library model registry (registry/index.ts)", () => {
  it("lookup: a registered lib origin that is no ES id answers from the area entries; an unregistered one does not", async () => {
    const registry = await loadLibraryRegistry()
    expect(registry.lookup({ k: "lib", name: "ts/never#type" })).toBe("lib:ts/never#type")
    expect(registry.lookup({ k: "lib", name: "ts/unknown#type" })).toBeUndefined()
    expect(registry.lookup({ k: "package", pkg: "effect", module: "Effect", export: "map" })).toBe("pkg:effect/Effect#map")
    expect(registry.lookup({ k: "package", pkg: "effect", module: "Effect", export: "zipWith" })).toBeUndefined()
  })

  it("lookup and get: an iterator-family owner is catalogued by its family although no owner row names it", () => {
    const registry = new LibraryRegistry([])
    expect(catalogueOwners().some(({ owner }) => owner === "MapIterator")).toBe(false)
    expect(registry.lookup({ k: "lib", name: "es/MapIterator#prototype.next" })).toBe("lib:es/MapIterator#prototype.next")
    expect(registry.get("lib:es/MapIterator#prototype.next")).toEqual({ id: "lib:es/MapIterator#prototype.next", kind: "method", status: "opaque" })
    // An owner with neither a family nor a catalogue row answers nothing, through lookup and get alike.
    expect(registry.lookup({ k: "lib", name: "es/NoSuchOwner#value" })).toBeUndefined()
    expect(registry.get("lib:es/NoSuchOwner#value")).toBeUndefined()
  })

  it("get: a static member and a constructor are `fn`, an instance member is `method`; ids that are no ES id and unregistered are undefined", () => {
    const registry = new LibraryRegistry([])
    expect(registry.get("lib:es/Math#floor")).toEqual({ id: "lib:es/Math#floor", kind: "fn", status: "modelled" })
    expect(registry.get("lib:es/Array#constructor")?.kind).toBe("fn")
    expect(registry.get("lib:es/Array#prototype.unshift")).toEqual({ id: "lib:es/Array#prototype.unshift", kind: "method", status: "opaque" })
    expect(registry.get("lib:ts/never#type")).toBeUndefined()
    expect(registry.get("pkg:effect/Effect#map")).toBeUndefined()
  })

  it("an area entry under an ES id wins in get and replaces that derived entry in entries()", () => {
    const own: LibraryModelEntry = { id: "lib:es/Math#floor", kind: "fn", status: "opaque" }
    const registry = new LibraryRegistry([own])
    expect(registry.get("lib:es/Math#floor")).toBe(own)
    const entries = registry.entries()
    expect(entries[0]).toBe(own)
    expect(entries.filter(({ id }) => id === "lib:es/Math#floor")).toEqual([own])
    expect(new LibraryRegistry([]).entries().filter(({ id }) => id === "lib:es/Math#floor")).toEqual([{ id: "lib:es/Math#floor", kind: "fn", status: "modelled" }])
    expect(entries.length).toBe(new LibraryRegistry([]).entries().length)
  })

  it("entries() lists the derived rows with their placement kind and form status", () => {
    const derived = new LibraryRegistry([]).entries()
    expect(derived.find(({ id }) => id === "lib:es/Array#prototype.map")).toEqual({ id: "lib:es/Array#prototype.map", kind: "method", status: "modelled" })
    expect(derived.find(({ id }) => id === "lib:es/Math#floor")).toEqual({ id: "lib:es/Math#floor", kind: "fn", status: "modelled" })
    expect(derived.find(({ id }) => id === "lib:es/Array#prototype.unshift")).toEqual({ id: "lib:es/Array#prototype.unshift", kind: "method", status: "opaque" })
  })

  it("the constructor refuses a duplicate id by name, and refuses each misplaced contract with its own reason", () => {
    const entry = { id: "pkg:p/m#e", kind: "fn", status: "opaque" } as const
    expect(() => new LibraryRegistry([entry, { ...entry }])).toThrow(new Error("duplicate library model id: pkg:p/m#e"))
    expect(() => new LibraryRegistry([{ ...entry, status: "adapter", contract: { modifies: [], captures: [] } }])).toThrow(
      new Error("library model pkg:p/m#e: a contract belongs only on an opaque entry (its calls are opaque externals), not on a adapter one"),
    )
    expect(() => new LibraryRegistry([{ id: "lib:es/Array#prototype.push", kind: "method", status: "opaque", contract: { modifies: [], captures: [] } }])).toThrow(
      new Error("library model lib:es/Array#prototype.push: an ES built-in carries no contract (its catalogue row's writes fact is exact, spec 007 §4a)"),
    )
    expect(() => new LibraryRegistry([{ ...entry, contract: { modifies: [1, 0], captures: [] } }])).toThrow(/^library model pkg:p\/m#e: /)
    // A valid contract on an opaque package entry, and an entry without one, are kept as given.
    const contracted: LibraryModelEntry = { ...entry, contract: { modifies: [0], captures: [] } }
    expect(new LibraryRegistry([contracted]).get("pkg:p/m#e")).toBe(contracted)
    expect(new LibraryRegistry([entry]).lookup({ k: "package", pkg: "p", module: "m", export: "e" })).toBe("pkg:p/m#e")
  })
})

describe("registry area discovery (registry/index.ts)", () => {
  it("discoverAreaFiles keeps only lowercase `<area>.ts` siblings other than index.ts, sorted, as full paths", () =>
    withTempDir((dir) => {
      for (const name of ["zeta.ts", "a-b2.ts", "index.ts", "Upper.ts", "9lead.ts", "under_score.ts", "two.d.ts", "tsx.tsx", "plain.ts.bak", "xts", "m.ts"]) {
        writeFileSync(path.join(dir, name), "export const areaEntries = []\n")
      }
      expect(discoverAreaFiles(dir)).toEqual(["a-b2.ts", "m.ts", "zeta.ts"].map((name) => path.join(dir, name)))
    }))

  it("the default directory is the registry's own: the committed Effect area only", () => {
    expect(discoverAreaFiles()).toEqual([path.join(REGISTRY_DIR, "effect.ts")])
  })

  it("importAreaEntries returns an area's entries and refuses a module without an areaEntries array, naming the file", () =>
    withTempDir(async (dir) => {
      const good = path.join(dir, "good.ts")
      writeFileSync(good, areaSource("pkg:probe/m#one"))
      expect(await importAreaEntries(good)).toEqual([{ id: "pkg:probe/m#one", kind: "fn", status: "opaque" }])
      const missing = path.join(dir, "missing.ts")
      writeFileSync(missing, "export const other = 1\n")
      await expect(importAreaEntries(missing)).rejects.toThrow(new Error(`registry area ${missing} must export an areaEntries array`))
      const notArray = path.join(dir, "notarray.ts")
      writeFileSync(notArray, "export const areaEntries = { length: 0 }\n")
      await expect(importAreaEntries(notArray)).rejects.toThrow(`registry area ${notArray} must export an areaEntries array`)
    }))

  it("discoverAreaEntries and loadLibraryRegistry combine a directory's areas in file order", () =>
    withTempDir(async (dir) => {
      writeFileSync(path.join(dir, "beta.ts"), areaSource("pkg:probe/m#two"))
      writeFileSync(path.join(dir, "alpha.ts"), areaSource("pkg:probe/m#one"))
      expect((await discoverAreaEntries(dir)).map(({ id }) => id)).toEqual(["pkg:probe/m#one", "pkg:probe/m#two"])
      const registry = await loadLibraryRegistry(dir)
      expect(registry.entries().slice(0, 2).map(({ id }) => id)).toEqual(["pkg:probe/m#one", "pkg:probe/m#two"])
      expect(registry.lookup({ k: "package", pkg: "effect", module: "Effect", export: "gen" })).toBeUndefined()
    }))

  it("the default registry (and the module-level one) carry the committed Effect area", async () => {
    expect((await discoverAreaEntries()).map(({ id }) => id)).toEqual(areaEntries.map(({ id }) => id))
    for (const registry of [await libraryRegistry, await loadLibraryRegistry()]) {
      expect(registry.entries().slice(0, areaEntries.length)).toEqual(areaEntries)
      expect(registry.get("pkg:effect/Effect#gen")).toEqual({ id: "pkg:effect/Effect#gen", kind: "fn", status: "block-owner", packageRange: "4.x" })
    }
  })
})
