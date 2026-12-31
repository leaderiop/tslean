import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path, { dirname, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { catalogueRows } from "@ts-lean/tsir/builtins"

import { resolveOrigin } from "../src/origin.ts"
import {
  discoverAreaEntries,
  discoverAreaFiles,
  LibraryRegistry,
  loadLibraryRegistry,
} from "../src/registry/index.ts"
import { SyntaxKind, type Node, type SourceFile } from "../src/tsapi.ts"
import { withProject } from "../src/project.ts"
import { callsMade } from "./support/calls-made.ts"
import { programConfig } from "./support/program-config.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

function findNode(sourceFile: SourceFile, text: string, kind: SyntaxKind): Node {
  let result: Node | undefined
  sourceFile.forEachChild(function visit(node) {
    if (result !== undefined) return
    if (node.kind === kind && node.getText(sourceFile) === text) {
      result = node
      return
    }
    node.forEachChild(visit)
  })
  if (result === undefined) throw new Error(`node not found: ${text}`)
  return result
}

function originFixture<A>(use: Parameters<typeof withProject<A>>[1]): A {
  return withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/origin/tsconfig.json" },
    use,
  )
}

describe("declaration origin resolver", () => {
  it("names a module of the program from the folder that holds them all, and asks for that folder once for a program, not for each name (T-P6-531)", async () => {
    /** Asks for the origin of the call in each of `n` modules of a program below `folder`. */
    const asked = async (n: number, folder: string): Promise<number> => {
      const root = mkdtempSync(path.join(tmpdir(), "tslean-origin-"))
      try {
        mkdirSync(path.join(root, folder), { recursive: true })
        writeFileSync(path.join(root, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, module: "esnext", moduleResolution: "bundler", target: "es2022", types: [] }, include: ["**/*.ts"] }))
        for (let i = 0; i < n; i++) writeFileSync(path.join(root, folder, `m${i}.ts`), "export function f(): number { return 1 }\nexport const g = (): number => f()\n")
        writeFileSync(path.join(root, "first.ts"), "export {}\n")
        return withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ adapter, program, sourceFiles }) => {
          const calls = sourceFiles.filter((file) => !file.fileName.endsWith("/first.ts")).map((file) => findNode(file, "f()", SyntaxKind.CallExpression) as Node & { readonly expression: Node })
          expect(calls).toHaveLength(n)
          return callsMade(() => {
            const modules = calls.map((call) => resolveOrigin(adapter, program, call.expression))
            expect(modules).toContainEqual({ k: "local", module: `${folder}/m0.ts`, name: "f" })
            expect(new Set(modules.map((origin) => JSON.stringify(origin))).size).toBe(n)
          })
        })
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    }
    const few = await asked(40, "a/b")
    expect((await asked(160, "c")) / few).toBeLessThan(5)
  })

  it("recognizes renamed package imports without treating a local look-alike as Effect", () => {
    const origins = originFixture(({ adapter, program, sourceFiles, errors }) => {
      expect(errors).toEqual([])
      const sourceFile = sourceFiles.find(({ fileName }) => fileName.endsWith("/origin/input.ts"))!
      return {
        renamed: resolveOrigin(adapter, program, findNode(sourceFile, "E.gen", SyntaxKind.PropertyAccessExpression)),
        effectArray: resolveOrigin(adapter, program, findNode(sourceFile, "Arr.map", SyntaxKind.PropertyAccessExpression)),
        local: resolveOrigin(adapter, program, findNode(sourceFile, "LocalEffect.gen", SyntaxKind.PropertyAccessExpression)),
      }
    })

    expect(origins).toEqual({
      renamed: { k: "package", pkg: "effect", module: "Effect", export: "gen" },
      effectArray: { k: "package", pkg: "effect", module: "Array", export: "map" },
      local: { k: "local", module: "local-effect.ts", name: "gen" },
    })
  })

  it("follows a two-hop re-export to the original package declaration", () => {
    const origin = originFixture(({ adapter, program, sourceFiles }) => {
      const sourceFile = sourceFiles.find(({ fileName }) => fileName.endsWith("/origin/input.ts"))!
      const reference = findNode(sourceFile, "twiceRenamedGen", SyntaxKind.Identifier)
      return resolveOrigin(adapter, program, reference)
    })

    expect(origin).toEqual({ k: "package", pkg: "effect", module: "Effect", export: "gen" })
  })

  it("classifies ES instance and static members from their bundled declarations", () => {
    const origins = originFixture(({ adapter, program, sourceFiles }) => {
      const sourceFile = sourceFiles.find(({ fileName }) => fileName.endsWith("/origin/input.ts"))!
      const resolve = (text: string) =>
        resolveOrigin(adapter, program, findNode(sourceFile, text, SyntaxKind.PropertyAccessExpression))
      return [resolve("values.map"), resolve('" value ".trim'), resolve("Math.floor")]
    })

    expect(origins).toEqual([
      { k: "lib", name: "es/Array#prototype.map" },
      { k: "lib", name: "es/String#prototype.trim" },
      { k: "lib", name: "es/Math#floor" },
    ])
  })
})

describe("library model registry", () => {
  it("derives the ES entries from the catalogue and leaves unknown and local origins unregistered", async () => {
    const registry = await loadLibraryRegistry()
    expect(registry.lookup({ k: "lib", name: "es/Array#prototype.map" })).toBe("lib:es/Array#prototype.map")
    expect(registry.get("lib:es/Array#prototype.map")).toEqual({ id: "lib:es/Array#prototype.map", kind: "method", status: "modelled" })
    // The id stays origin-exact (ADR-EL-005); the entry is the canonical row's.
    expect(registry.lookup({ k: "lib", name: "es/ReadonlyArray#prototype.map" })).toBe("lib:es/ReadonlyArray#prototype.map")
    expect(registry.get("lib:es/ReadonlyArray#prototype.map")).toEqual({ id: "lib:es/ReadonlyArray#prototype.map", kind: "method", status: "modelled" })
    expect(registry.lookup({ k: "lib", name: "es/Array#prototype.flat" })).toBe("lib:es/Array#prototype.flat")
    // A catalogued member with no form answers with its id and status `opaque`: callers branch on status, never on `undefined`.
    expect(registry.lookup({ k: "lib", name: "es/Array#prototype.unshift" })).toBe("lib:es/Array#prototype.unshift")
    expect(registry.get("lib:es/Array#prototype.unshift")?.status).toBe("opaque")
    // C03.8: the resolved `NumberConstructor` owner canonicalises to the catalogued `Number` (the six dead rows are reachable now);
    // `isInteger` and `isSafeInteger` have forms (T-P2-26, T-P6-328), so modelled; `toLocaleString`, which the locale decides, has none, so opaque.
    expect(registry.lookup({ k: "lib", name: "es/NumberConstructor#isInteger" })).toBe("lib:es/NumberConstructor#isInteger")
    expect(registry.get("lib:es/NumberConstructor#isInteger")).toEqual({ id: "lib:es/NumberConstructor#isInteger", kind: "fn", status: "modelled" })
    expect(registry.lookup({ k: "lib", name: "es/NumberConstructor#isSafeInteger" })).toBe("lib:es/NumberConstructor#isSafeInteger")
    expect(registry.get("lib:es/NumberConstructor#isSafeInteger")).toEqual({ id: "lib:es/NumberConstructor#isSafeInteger", kind: "fn", status: "modelled" })
    expect(registry.get("lib:es/Number#prototype.toLocaleString")).toEqual({ id: "lib:es/Number#prototype.toLocaleString", kind: "method", status: "opaque" })
    expect(registry.get("lib:es/Math#floor")).toEqual({ id: "lib:es/Math#floor", kind: "fn", status: "modelled" })
    expect(registry.get("lib:es/Map#constructor")).toEqual({ id: "lib:es/Map#constructor", kind: "fn", status: "modelled" })
    // An owner the catalogue does not classify, a local origin and an unregistered package origin have no entry.
    expect(registry.lookup({ k: "lib", name: "es/NotAnEsOwner#prototype.map" })).toBeUndefined()
    expect(registry.get("lib:es/NotAnEsOwner#prototype.map")).toBeUndefined()
    expect(registry.lookup({ k: "local", module: "input.ts", name: "map" })).toBeUndefined()
    expect(registry.lookup({ k: "package", pkg: "nobody", module: "nobody", export: "map" })).toBeUndefined()
    expect(registry.get("pkg:effect/Effect#gen")).toEqual({ id: "pkg:effect/Effect#gen", kind: "fn", status: "block-owner", packageRange: "4.x" })
  })

  it("lists the adapter entries, then one derived entry per catalogue row", async () => {
    const registry = await loadLibraryRegistry()
    const adapter = [
      "pkg:effect/Effect#gen",
      // The Effect adapter's rows and types (T-P5-02, EL-COMP-011 §4/§10).
      "pkg:effect/Effect#succeed",
      "pkg:effect/Effect#fail",
      "pkg:effect/Effect#sync",
      "pkg:effect/Effect#map",
      "pkg:effect/Effect#flatMap",
      "pkg:effect/Effect#catchTag",
      "pkg:effect/Effect#catch",
      "pkg:effect/Effect#result",
      "pkg:effect/Effect#option",
      "pkg:effect/Effect#all",
      "pkg:effect/Context#Service",
      "pkg:effect/Context#Service.op",
      "pkg:effect/Effect#Effect",
      "pkg:effect/Result#Result",
      "pkg:effect/Option#Option",
      "pkg:effect/Layer#Layer",
      "lib:ts/never#type",
    ]
    const entries = registry.entries()
    expect(entries.slice(0, adapter.length).map(({ id }) => id)).toEqual(adapter)
    const derived = catalogueRows().map((row) => ({
      id: `lib:es/${row.ref.owner}#${row.ref.placement === "instance" ? "prototype." : ""}${row.ref.member}`,
      kind: row.ref.placement === "instance" ? "method" : "fn",
      status: row.forms.length > 0 ? "modelled" : "opaque",
    }))
    expect(entries.slice(adapter.length)).toEqual(derived)
    // Every derived entry round-trips through the catalogue (`status` is `modelled` iff the row has forms).
    for (const entry of entries.slice(adapter.length)) expect(registry.get(entry.id), entry.id).toEqual(entry)
    expect(derived.some((entry) => entry.id === "lib:es/Array#prototype.map" && entry.status === "modelled")).toBe(true)
    expect(derived.some((entry) => entry.id === "lib:es/Math#floor" && entry.status === "modelled")).toBe(true)
  })

  it("rejects duplicate model ids", () => {
    const duplicate = {
      id: "lib:es/Math#abs" as const,
      kind: "fn" as const,
      status: "modelled" as const,
    }
    expect(() => new LibraryRegistry([duplicate, duplicate])).toThrow("duplicate library model id")
  })
})

describe("registry area auto-discovery", () => {
  it("discovers and combines second area modules without editing index.ts", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-registry-"))
    try {
      const indexUrl = pathToFileURL(resolve(dirname(fileURLToPath(import.meta.url)), "../src/registry/index.ts")).href
      const areaSource = (area: string, probe: string): string => `
import type { LibraryModelEntry } from "${indexUrl}"

export const areaEntries: ReadonlyArray<LibraryModelEntry> = [
  { id: "pkg:@scope/${area}/mod#${probe}", kind: "fn", status: "opaque" },
]
`
      writeFileSync(path.join(dir, "alpha.ts"), areaSource("alpha", "probeOne"))
      writeFileSync(path.join(dir, "beta.ts"), areaSource("beta", "probeTwo"))

      const files = discoverAreaFiles(dir)
      expect(files.map((file) => path.basename(file))).toEqual(["alpha.ts", "beta.ts"])

      const entries = await discoverAreaEntries(dir)
      expect(entries.map((entry) => entry.id)).toEqual([
        "pkg:@scope/alpha/mod#probeOne",
        "pkg:@scope/beta/mod#probeTwo",
      ])

      const registry = new LibraryRegistry(entries)
      expect(
        registry.lookup({ k: "package", pkg: "@scope/beta", module: "mod", export: "probeTwo" }),
      ).toBe("pkg:@scope/beta/mod#probeTwo")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("discovers the committed Effect area from the real directory; the ES rows are visible through the registry's entries()", async () => {
    const entries = await discoverAreaEntries()
    expect(entries.length).toBeGreaterThanOrEqual(18)
    expect(entries.every((entry) => !entry.id.startsWith("lib:es/"))).toBe(true)
    expect(discoverAreaFiles().map((file) => path.basename(file))).toEqual(["effect.ts"])
    const registry = await loadLibraryRegistry()
    expect(registry.entries().some((entry) => entry.id === "lib:es/Array#prototype.map")).toBe(true)
  })
})
