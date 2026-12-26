import * as fc from "fast-check"
import { describe, expect, it } from "vitest"

import {
  fieldValueType,
  isPrimitiveType,
  PRIMITIVE_KINDS,
  programTypeTable,
  recordOf,
  recordsOf,
  resolveDecl,
  typeTable,
  unaliased,
} from "../src/decls.ts"
import type { TsirField, TsirModule, TsirType, TsirTypeDecl } from "../src/schema.ts"

const ref = (decl: string): TsirType => ({ k: "ref", decl: decl as never })
const record = (id: string, name: string, fields: ReadonlyArray<TsirField>): TsirTypeDecl =>
  ({ k: "record", id: id as never, name, fields, exact: true }) as TsirTypeDecl
const union = (id: string, name: string, tagField: string, variants: ReadonlyArray<{ readonly tag: string; readonly record: string }>): TsirTypeDecl =>
  ({ k: "union", id: id as never, name, tagField, variants: variants.map((v) => ({ tag: v.tag, record: v.record as never })) }) as TsirTypeDecl
const enumDecl = (id: string, name: string, members: readonly string[]): TsirTypeDecl => ({ k: "enum", id: id as never, name, members })
const alias = (id: string, name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: id as never, name, target })

describe("decls — table cases", () => {
  it("the tags a record has as a variant, once each, of every union that has it", () => {
    const [x, r] = [record("v:a.ts#X", "X", []), record("v:a.ts#R", "R", [])]
    const one = union("v:a.ts#U", "U", "k", [{ tag: "x", record: "v:a.ts#X" }])
    const same = union("v:a.ts#V", "V", "k", [{ tag: "x", record: "v:a.ts#X" }])
    const other = union("v:a.ts#W", "W", "k", [{ tag: "y", record: "v:a.ts#X" }])
    const table = typeTable([x, r, one, same, other])
    expect(table.variantTags("v:a.ts#X")).toEqual([{ field: "k", tag: "x" }, { field: "k", tag: "y" }])
    expect(table.variantTags("v:a.ts#R")).toEqual([])
    expect(typeTable({ resolve: () => x }).variantTags("v:a.ts#X")).toBeUndefined()
  })

  it("a structural type resolves to itself", () => {
    const table = typeTable(new Map())
    expect(table.resolve({ k: "num" })).toEqual({ k: "type", ty: { k: "num" } })
  })

  it("a ref to a record resolves to the record", () => {
    const r = record("v:a.ts#R", "R", [])
    const table = typeTable([r])
    const resolved = table.resolve(ref("v:a.ts#R"))
    expect(resolved).toEqual({ k: "decl", ty: ref("v:a.ts#R"), decl: r })
    expect(resolveDecl(ref("v:a.ts#R"), new Map([["v:a.ts#R", r]]))).toEqual(r)
    expect(recordOf(ref("v:a.ts#R"), new Map([["v:a.ts#R", r]]))).toEqual(r)
  })

  it("a ref to a union resolves to the union", () => {
    const u = union("v:a.ts#U", "U", "tag", [])
    const table = typeTable([u])
    expect(table.resolve(ref("v:a.ts#U"))).toEqual({ k: "decl", ty: ref("v:a.ts#U"), decl: u })
  })

  it("a ref to an enum resolves to the enum", () => {
    const e = enumDecl("v:a.ts#E", "E", ["a", "b"])
    const table = typeTable([e])
    expect(table.resolve(ref("v:a.ts#E"))).toEqual({ k: "decl", ty: ref("v:a.ts#E"), decl: e })
  })

  it("an alias chain of length 1 resolves through one hop", () => {
    const r = record("v:a.ts#R", "R", [])
    const decls = new Map<string, TsirTypeDecl>([
      ["v:a.ts#R", r],
      ["v:a.ts#A1", alias("v:a.ts#A1", "A1", ref("v:a.ts#R"))],
    ])
    expect(resolveDecl(ref("v:a.ts#A1"), decls)).toEqual(r)
    expect(unaliased(ref("v:a.ts#A1"), decls)).toEqual(ref("v:a.ts#R"))
  })

  it("an alias chain of length 2 resolves through both hops", () => {
    const r = record("v:a.ts#R", "R", [])
    const decls = new Map<string, TsirTypeDecl>([
      ["v:a.ts#R", r],
      ["v:a.ts#A1", alias("v:a.ts#A1", "A1", ref("v:a.ts#R"))],
      ["v:a.ts#A2", alias("v:a.ts#A2", "A2", ref("v:a.ts#A1"))],
    ])
    expect(resolveDecl(ref("v:a.ts#A2"), decls)).toEqual(r)
  })

  it("an alias chain of length 40 resolves — no depth cut-off", () => {
    const r = record("v:a.ts#R", "R", [])
    const decls = new Map<string, TsirTypeDecl>([["v:a.ts#R", r]])
    let target = ref("v:a.ts#R")
    for (let i = 0; i < 40; i++) {
      const id = `v:a.ts#A${i}`
      decls.set(id, alias(id, `A${i}`, target))
      target = ref(id)
    }
    expect(resolveDecl(target, decls)).toEqual(r)
    expect(unaliased(target, decls)).toEqual(ref("v:a.ts#R"))
  })

  it("an alias to a structural type resolves to that type", () => {
    const decls = new Map<string, TsirTypeDecl>([
      ["v:a.ts#A", alias("v:a.ts#A", "A", { k: "array", elem: { k: "num" }, readonly: false })],
    ])
    expect(unaliased(ref("v:a.ts#A"), decls)).toEqual({ k: "array", elem: { k: "num" }, readonly: false })
    expect(resolveDecl(ref("v:a.ts#A"), decls)).toBeUndefined()
  })

  it("an alias to a union gives the variant records, in order, through recordsOf", () => {
    const r1 = record("v:a.ts#R1", "R1", [])
    const r2 = record("v:a.ts#R2", "R2", [])
    const u = union("v:a.ts#U", "U", "tag", [
      { tag: "r1", record: "v:a.ts#R1" },
      { tag: "r2", record: "v:a.ts#R2" },
    ])
    const decls = new Map<string, TsirTypeDecl>([
      ["v:a.ts#R1", r1],
      ["v:a.ts#R2", r2],
      ["v:a.ts#U", u],
      ["v:a.ts#A", alias("v:a.ts#A", "A", ref("v:a.ts#U"))],
    ])
    expect(recordsOf(ref("v:a.ts#A"), decls)).toEqual([r1, r2])
  })

  it("a self-alias is an alias-cycle", () => {
    const decls = new Map<string, TsirTypeDecl>([["v:a.ts#A", alias("v:a.ts#A", "A", ref("v:a.ts#A"))]])
    const table = typeTable(decls)
    const resolved = table.resolve(ref("v:a.ts#A"))
    expect(resolved.k).toBe("unresolved")
    if (resolved.k === "unresolved") expect(resolved.reason).toBe("alias-cycle")
  })

  it("A -> B -> A is an alias-cycle naming the chain", () => {
    const decls = new Map<string, TsirTypeDecl>([
      ["v:a.ts#A", alias("v:a.ts#A", "A", ref("v:a.ts#B"))],
      ["v:a.ts#B", alias("v:a.ts#B", "B", ref("v:a.ts#A"))],
    ])
    const resolved = typeTable(decls).resolve(ref("v:a.ts#A"))
    expect(resolved).toEqual({ k: "unresolved", reason: "alias-cycle", detail: "v:a.ts#A -> v:a.ts#B -> v:a.ts#A" })
    expect(unaliased(ref("v:a.ts#A"), decls)).toEqual(ref("v:a.ts#A"))
  })

  it("an unknown id is unresolved with reason unknown-id", () => {
    const resolved = typeTable(new Map()).resolve(ref("v:a.ts#Missing"))
    expect(resolved).toEqual({ k: "unresolved", reason: "unknown-id", detail: "v:a.ts#Missing" })
    expect(resolveDecl(ref("v:a.ts#Missing"), new Map())).toBeUndefined()
  })

  it("recordOf(undefined) is undefined", () => {
    expect(recordOf(undefined, new Map())).toBeUndefined()
  })

  it("fieldValueType wraps an optional non-option field, leaves an optional option field, and leaves a required field", () => {
    expect(fieldValueType({ type: { k: "num" }, optional: true })).toEqual({ k: "option", some: { k: "num" }, none: "undef" })
    const opt: TsirType = { k: "option", some: { k: "num" }, none: "null" }
    expect(fieldValueType({ type: opt, optional: true })).toEqual(opt)
    expect(fieldValueType({ type: { k: "num" }, optional: false })).toEqual({ k: "num" })
  })

  it("isPrimitiveType: every kind in PRIMITIVE_KINDS, with and without throughOption", () => {
    for (const k of PRIMITIVE_KINDS) expect(isPrimitiveType({ k } as TsirType)).toBe(true)
    expect(isPrimitiveType({ k: "ref", decl: "v:a.ts#R" as never })).toBe(false)
    expect(isPrimitiveType(undefined)).toBe(false)
    const option: TsirType = { k: "option", some: { k: "num" }, none: "undef" }
    expect(isPrimitiveType(option)).toBe(false)
    expect(isPrimitiveType(option, { throughOption: true })).toBe(true)
    expect(isPrimitiveType(option, { throughOption: false })).toBe(false)
  })

  it("programTypeTable combines every module's types, including a cross-module alias", () => {
    const r = record("v:a.ts#R", "R", [])
    const moduleA: TsirModule = { path: "a.ts", types: [r], functions: [], constants: [], externals: [], assumptions: [] }
    const moduleB: TsirModule = {
      path: "b.ts",
      types: [alias("v:b.ts#A", "A", ref("v:a.ts#R"))],
      functions: [],
      constants: [],
      externals: [],
      assumptions: [],
    }
    const table = programTypeTable([moduleA, moduleB])
    expect(table.resolve(ref("v:b.ts#A"))).toEqual({ k: "decl", ty: ref("v:a.ts#R"), decl: r })
  })

  it("programTypeTable throws on the same id declared twice with different content", () => {
    const moduleA: TsirModule = { path: "a.ts", types: [record("v:a.ts#R", "R", [])], functions: [], constants: [], externals: [], assumptions: [] }
    const moduleB: TsirModule = { path: "b.ts", types: [record("v:a.ts#R", "R2", [])], functions: [], constants: [], externals: [], assumptions: [] }
    expect(() => programTypeTable([moduleA, moduleB])).toThrow(/declared twice with different content/)
  })

  it("DeclTable accepts a Map, a { resolve } object and an array", () => {
    const r = record("v:a.ts#R", "R", [])
    expect(resolveDecl(ref("v:a.ts#R"), new Map([["v:a.ts#R", r]]))).toEqual(r)
    expect(resolveDecl(ref("v:a.ts#R"), { resolve: (id: string) => (id === "v:a.ts#R" ? r : undefined) })).toEqual(r)
    expect(typeTable([r]).resolve(ref("v:a.ts#R"))).toEqual({ k: "decl", ty: ref("v:a.ts#R"), decl: r })
  })
})

// A small acyclic-alias-chain generator, ending at a leaf (record or structural type).
const leafArb = fc.constantFrom<"structural" | "record">("structural", "record")

describe("decls — properties", () => {
  it("(a) a random acyclic alias chain resolves to its end, and unaliased is idempotent", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 64 }), fc.boolean(), (length, leafIsStructural) => {
        const decls = new Map<string, TsirTypeDecl>()
        let end: TsirType
        if (leafIsStructural) {
          end = { k: "num" }
        } else {
          const leaf: TsirTypeDecl = record("v:chain.ts#Leaf", "Leaf", [])
          decls.set("v:chain.ts#Leaf", leaf)
          end = ref("v:chain.ts#Leaf")
        }
        let current = end
        for (let i = 0; i < length; i++) {
          const id = `v:chain.ts#A${i}`
          decls.set(id, alias(id, `A${i}`, current))
          current = ref(id)
        }
        const resolved = typeTable(decls).resolve(current)
        if (leafIsStructural) {
          expect(resolved).toEqual({ k: "type", ty: end })
        } else {
          expect(resolved.k).toBe("decl")
          if (resolved.k === "decl") expect(resolved.ty).toEqual(end)
        }
        const once = unaliased(current, decls)
        const twice = unaliased(once, decls)
        expect(twice).toEqual(once)
      }),
      { seed: 0x5ec01, numRuns: 500 },
    )
  })

  it("(b) a random alias graph with a reachable cycle resolves to alias-cycle and terminates", () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 8 }), fc.integer({ min: 0, max: 7 }), (nodeCount, startIndex) => {
        const n = nodeCount
        const start = startIndex % n
        const decls = new Map<string, TsirTypeDecl>()
        for (let i = 0; i < n; i++) {
          const id = `v:cycle.ts#N${i}`
          decls.set(id, alias(id, `N${i}`, ref(`v:cycle.ts#N${(i + 1) % n}`)))
        }
        const resolved = typeTable(decls).resolve(ref(`v:cycle.ts#N${start}`))
        expect(resolved.k).toBe("unresolved")
        if (resolved.k === "unresolved") expect(resolved.reason).toBe("alias-cycle")
      }),
      { seed: 0x5ec01, numRuns: 500 },
    )
  })

  it("(c) resolveDecl(t) is undefined or not an alias, for every generated t", () => {
    fc.assert(
      fc.property(leafArb, fc.integer({ min: 0, max: 16 }), (leaf, length) => {
        const decls = new Map<string, TsirTypeDecl>()
        let current: TsirType
        if (leaf === "record") {
          decls.set("v:prop.ts#Leaf", record("v:prop.ts#Leaf", "Leaf", []))
          current = ref("v:prop.ts#Leaf")
        } else {
          current = { k: "num" }
        }
        for (let i = 0; i < length; i++) {
          const id = `v:prop.ts#A${i}`
          decls.set(id, alias(id, `A${i}`, current))
          current = ref(id)
        }
        const decl = resolveDecl(current, decls)
        expect(decl === undefined || decl.k !== "alias").toBe(true)
      }),
      { seed: 0x5ec01, numRuns: 500 },
    )
  })
})
