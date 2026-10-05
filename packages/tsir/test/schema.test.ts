import { readFileSync } from "node:fs"
import { Schema } from "effect"
import { describe, expect, it } from "vitest"

import {
  DeclId,
  TypeId,
  TsirProgram,
  contentHash,
  decodeTsirProgram,
  encodeTsirProgram,
  toCanonicalJson,
  withContentHash,
  SCHEMA_VERSION,
} from "../src/index.ts"

const sampleText = readFileSync(new URL("sample.tsir.json", import.meta.url), "utf8")
const sampleUnknown: unknown = JSON.parse(sampleText)

function collectK(value: unknown, result = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collectK(item, result)
  } else if (value !== null && typeof value === "object") {
    const object = value as Readonly<Record<string, unknown>>
    if (typeof object.k === "string") result.add(object.k)
    for (const child of Object.values(object)) collectK(child, result)
  }
  return result
}

interface AstNode {
  readonly _tag?: string
  readonly literal?: unknown
  readonly propertySignatures?: ReadonlyArray<{ readonly name: PropertyKey; readonly type: AstNode }>
  readonly indexSignatures?: ReadonlyArray<{ readonly parameter: AstNode; readonly type: AstNode }>
  readonly types?: ReadonlyArray<AstNode>
  readonly elements?: ReadonlyArray<AstNode | { readonly type: AstNode }>
  readonly rest?: ReadonlyArray<AstNode>
  readonly thunk?: () => AstNode
}

function collectLiteralAst(ast: AstNode, result: Set<string>): void {
  if (ast._tag === "Literal" && typeof ast.literal === "string") result.add(ast.literal)
  for (const member of ast.types ?? []) collectLiteralAst(member, result)
}

function collectSchemaK(ast: AstNode, result = new Set<string>(), seen = new WeakSet<object>()): Set<string> {
  if (seen.has(ast)) return result
  seen.add(ast)
  if (ast._tag === "Suspend" && ast.thunk !== undefined) collectSchemaK(ast.thunk(), result, seen)
  for (const property of ast.propertySignatures ?? []) {
    if (property.name === "k") collectLiteralAst(property.type, result)
    collectSchemaK(property.type, result, seen)
  }
  for (const index of ast.indexSignatures ?? []) {
    collectSchemaK(index.parameter, result, seen)
    collectSchemaK(index.type, result, seen)
  }
  for (const member of ast.types ?? []) collectSchemaK(member, result, seen)
  for (const element of ast.elements ?? []) collectSchemaK("type" in element ? element.type : element, result, seen)
  for (const member of ast.rest ?? []) collectSchemaK(member, result, seen)
  return result
}

const schemaK = collectSchemaK(TsirProgram.ast)

const invalidEmbeddedPaths = [
  "/abs.ts",
  "../src/x.ts",
  "src/../x.ts",
  "src\\x.ts",
  "C:/src/x.ts",
  "c:/src/x.ts",
] as const

// The committed sample is a tsir/0.2 document (a migration input, T-BLT-06): decoding derives its libCall forms,
// so its tsir/0.3 form is the decoded tree re-versioned and re-hashed.
const sample03 = (): TsirProgram => {
  const { contentHash: _stale, ...rest } = decodeTsirProgram(sampleUnknown)
  return withContentHash({ ...rest, schemaVersion: SCHEMA_VERSION })
}
const doc03 = (): Record<string, unknown> => JSON.parse(toCanonicalJson(encodeTsirProgram(sample03()))) as Record<string, unknown>
const libCallOf = (doc: unknown): Record<string, unknown> => {
  const stack: unknown[] = [doc]
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (Array.isArray(node)) stack.push(...node)
    else if (node !== null && typeof node === "object") {
      if ((node as { k?: unknown }).k === "libCall") return node as Record<string, unknown>
      stack.push(...Object.values(node))
    }
  }
  throw new Error("no libCall in the sample")
}


describe("TSIR v0 schema", () => {
  it("round-trips an exhaustive tsir/0.3 sample (the committed 0.2 sample after migration) through decode and encode", () => {
    const doc = doc03()
    expect(libCallOf(doc)["form"]).toBe("Math.floor")
    expect(toCanonicalJson(encodeTsirProgram(decodeTsirProgram(doc)))).toBe(toCanonicalJson(doc))
    expect(contentHash(decodeTsirProgram(doc))).toBe(doc["contentHash"])
  })

  describe("libCall.form (tsir/0.3)", () => {
    it("accepts a pkg: model with form null, and refuses a pkg: model with a form", () => {
      const ok = doc03()
      Object.assign(libCallOf(ok), { model: "pkg:effect/Effect#succeed", form: null })
      expect(() => decodeTsirProgram(ok)).not.toThrow()
      const bad = doc03()
      Object.assign(libCallOf(bad), { model: "pkg:effect/Effect#succeed", form: "Math.floor" })
      expect(() => decodeTsirProgram(bad)).toThrow(/libCall pkg:effect\/Effect#succeed at src\/sample\.ts:1: a non-ES model has no call form/)
    })

    it("refuses a missing form, a null form on an ES model, a foreign FormId and a form of another row", () => {
      const missing = doc03()
      delete libCallOf(missing)["form"]
      expect(() => decodeTsirProgram(missing)).toThrow(/libCall lib:es\/Math#floor at src\/sample\.ts:1: tsir\/0\.3 requires `form`/)
      const nulled = doc03()
      libCallOf(nulled)["form"] = null
      expect(() => decodeTsirProgram(nulled)).toThrow(/libCall lib:es\/Math#floor .*needs a call form of its catalogue row/)
      const foreign = doc03()
      libCallOf(foreign)["form"] = "Array.flatMap"
      expect(() => decodeTsirProgram(foreign)).toThrow(/Expected "Array\.map".*\["form"\]/s)
      const other = doc03()
      libCallOf(other)["form"] = "Math.ceil"
      expect(() => decodeTsirProgram(other)).toThrow(/libCall lib:es\/Math#floor .*form "Math\.ceil" does not belong to the row/)
    })

    it("refuses an argument count outside the form's bounds", () => {
      const doc = doc03()
      const call = libCallOf(doc)
      call["args"] = [...(call["args"] as unknown[]), ...(call["args"] as unknown[])]
      expect(() => decodeTsirProgram(doc)).toThrow(/libCall lib:es\/Math#floor .*form Math\.floor takes 1 argument\(s\), got 2/)
    })
  })

  it("rejects malformed input with a structural path", () => {
    const malformed = structuredClone(sampleUnknown) as {
      modules: Array<{ functions: Array<{ params: Array<{ id: string }> }> }>
    }
    malformed.modules[0]!.functions[0]!.params[0]!.id = "not-a-local-id"
    expect(() => decodeTsirProgram(malformed)).toThrow(/modules.*\[0\].*functions.*\[0\].*params.*\[0\].*id/s)
  })

  it("covers every schema k literal in the committed sample", () => {
    expect([...collectK(sampleUnknown)].sort()).toEqual([...schemaK].sort())
  })

  it.each(invalidEmbeddedPaths)("rejects non-relative TypeId path %s", (path) => {
    expect(() => Schema.decodeUnknownSync(TypeId)(`t:${path}#X`)).toThrow()
  })

  it.each(invalidEmbeddedPaths)("rejects non-relative DeclId path %s", (path) => {
    expect(() => Schema.decodeUnknownSync(DeclId)(`v:${path}#f`)).toThrow()
  })

  it.each([
    [TypeId, "t:#X"],
    [TypeId, "t:src/x.ts#"],
    [TypeId, "t:src/x.ts#X#extra"],
    [DeclId, "v:#f"],
    [DeclId, "v:src/x.ts#"],
    [DeclId, "v:src/x.ts#f#extra"],
  ] as const)("rejects malformed path id %s", (schema, candidate) => {
    expect(() => Schema.decodeUnknownSync(schema)(candidate)).toThrow()
  })

  it("accepts nested repository-relative paths in both id spaces", () => {
    expect(Schema.decodeUnknownSync(TypeId)("t:packages/front/src/file.ts#Thing")).toBe("t:packages/front/src/file.ts#Thing")
    expect(Schema.decodeUnknownSync(DeclId)("v:packages/front/src/file.ts#thing")).toBe("v:packages/front/src/file.ts#thing")
  })
})

describe("canonical TSIR JSON", () => {
  it("sorts keys recursively, preserves arrays, and ends in one newline", () => {
    const left = { z: { y: 2, x: 1 }, a: [{ d: 4, c: 3 }] }
    const right = { a: [{ c: 3, d: 4 }], z: { x: 1, y: 2 } }
    expect(toCanonicalJson(left)).toBe(toCanonicalJson(right))
    expect(toCanonicalJson(left)).toBe('{\n  "a": [\n    {\n      "c": 3,\n      "d": 4\n    }\n  ],\n  "z": {\n    "x": 1,\n    "y": 2\n  }\n}\n')
  })

  it("hashes the canonical program without its contentHash", () => {
    const decoded = sample03()
    expect(contentHash({ ...decoded, contentHash: "f".repeat(64) })).toBe(decoded.contentHash)
    const { contentHash: _ignored, ...unhashed } = decoded
    expect(withContentHash(unhashed)).toEqual(decoded)
  })
})

describe("TSIR v0 normative inventory", () => {
  it("lists every schema k literal in the normative spec", () => {
    const spec = readFileSync(new URL("../../../spec/components/005-tsir-v0.md", import.meta.url), "utf8")
    const documented = new Set([...spec.matchAll(/<!-- k:([^ ]+) -->/g)].map((match) => match[1]))
    expect([...documented].sort()).toEqual([...schemaK].sort())
  })
})
