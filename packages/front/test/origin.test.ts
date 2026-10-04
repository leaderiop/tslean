import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path, { dirname, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"

import { resolveOrigin } from "../src/origin.ts"
import {
  discoverAreaEntries,
  discoverAreaFiles,
  LibraryRegistry,
  loadLibraryRegistry,
} from "../src/registry/index.ts"
import { SyntaxKind, type Node, type SourceFile } from "../src/tsapi.ts"
import { withProject } from "../src/project.ts"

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
  it("loads the ES area entries and leaves unknown and local origins unregistered", async () => {
    const registry = await loadLibraryRegistry()
    expect(registry.lookup({ k: "lib", name: "es/Array#prototype.map" }))
      .toBe("lib:es/Array#prototype.map")
    expect(registry.get("lib:es/Array#prototype.map")).toEqual({
      id: "lib:es/Array#prototype.map",
      kind: "method",
      arity: 1,
      status: "modelled",
    })
    expect(registry.entries().map(({ id }) => id)).toEqual([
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
      "lib:es/Array#prototype.map",
      "lib:es/Array#prototype.filter",
      "lib:es/Array#prototype.find",
      "lib:es/Array#prototype.some",
      "lib:es/Array#prototype.every",
      "lib:es/Array#prototype.reduce",
      "lib:es/Array#prototype.flat",
      "lib:es/ReadonlyArray#prototype.flat",
      "lib:es/ReadonlyArray#prototype.map",
      "lib:es/ReadonlyArray#prototype.filter",
      "lib:es/ReadonlyArray#prototype.find",
      "lib:es/ReadonlyArray#prototype.some",
      "lib:es/ReadonlyArray#prototype.every",
      "lib:es/ReadonlyArray#prototype.reduce",
      "lib:es/Array#prototype.slice",
      "lib:es/Array#prototype.concat",
      "lib:es/Array#prototype.includes",
      "lib:es/Array#prototype.indexOf",
      "lib:es/ReadonlyArray#prototype.slice",
      "lib:es/ReadonlyArray#prototype.concat",
      "lib:es/ReadonlyArray#prototype.includes",
      "lib:es/ReadonlyArray#prototype.indexOf",
      "lib:es/Array#prototype.join",
      "lib:es/Array#prototype.sort",
      "lib:es/String#prototype.slice",
      "lib:es/String#prototype.indexOf",
      "lib:es/String#prototype.startsWith",
      "lib:es/String#prototype.endsWith",
      "lib:es/String#prototype.includes",
      "lib:es/Set#prototype.has",
      "lib:es/ReadonlySet#prototype.has",
      "lib:es/String#prototype.split",
      "lib:es/String#prototype.trim",
      "lib:es/Math#floor",
      "lib:es/Math#min",
      "lib:es/Math#max",
      "lib:es/Math#abs",
      "lib:es/Math#ceil",
      "lib:es/Math#trunc",
      "lib:es/Math#round",
      "lib:es/Math#sign",
      "lib:es/Math#pow",
      "lib:es/Number#isInteger",
      "lib:es/Number#isFinite",
      "lib:es/Number#isNaN",
      "lib:es/Object#keys",
      "lib:es/Object#entries",
      "lib:es/Object#hasOwn",
    ])
    expect(registry.get("pkg:effect/Effect#gen")).toEqual({
      id: "pkg:effect/Effect#gen",
      kind: "fn",
      arity: 1,
      status: "block-owner",
    })
    // `flat` and the read-only array methods are registered since T-P0-29
    // (facade rows: `TsLean.Array.flat`, `mapM`, …); `unshift` is not.
    expect(registry.lookup({ k: "lib", name: "es/Array#prototype.flat" })).toBe("lib:es/Array#prototype.flat")
    expect(registry.lookup({ k: "lib", name: "es/ReadonlyArray#prototype.map" })).toBe("lib:es/ReadonlyArray#prototype.map")
    expect(registry.lookup({ k: "lib", name: "es/Array#prototype.unshift" })).toBeUndefined()
    expect(registry.lookup({ k: "local", module: "input.ts", name: "map" })).toBeUndefined()
  })

  it("rejects duplicate model ids", () => {
    const duplicate = {
      id: "lib:es/Math#abs" as const,
      kind: "fn" as const,
      arity: 1,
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
  { id: "pkg:@scope/${area}/mod#${probe}", kind: "fn", arity: 1, status: "opaque" },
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

  it("keeps the committed ES area discoverable from the real directory", async () => {
    const entries = await discoverAreaEntries()
    expect(entries.length).toBeGreaterThanOrEqual(28)
    expect(entries.some((entry) => entry.id === "lib:es/Array#prototype.map")).toBe(true)
  })
})
