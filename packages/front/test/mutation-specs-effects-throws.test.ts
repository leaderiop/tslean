// T-P2-132 (front mutation area specs-effects): `programTypeResolver` (throws.ts), the type view the built-in
// catalogue's call-form selection (`libCallThrows`) reads; `applyThrownTypes`' refusals and its TSL-E240 message; a
// package model the registry does not know. In process; no fixture.

import { describe, expect, it } from "vitest"

import type { DeclId, TsirExpr, TsirFunction, TsirProgram, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { LibraryRegistry } from "../src/registry/index.ts"
import { analyzeThrownTypes, applyThrownTypes, programTypeResolver, type ThrownAnalysis } from "../src/throws.ts"

const NUM: TsirType = { k: "num" }
const ref = (decl: string): TsirType => ({ k: "ref", decl } as unknown as TsirType)

/** A program whose only content the resolver reads: the modules' type declarations. */
function programOf(...modules: readonly (readonly TsirTypeDecl[])[]): TsirProgram {
  return { modules: modules.map((types) => ({ types })) } as unknown as TsirProgram
}

const record = (id: string): TsirTypeDecl => ({ k: "record", id, name: id.slice(2), fields: [{ name: "x", type: NUM, optional: false, readonly: false }], exact: false } as unknown as TsirTypeDecl)
const alias = (id: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id, name: id.slice(2), target } as unknown as TsirTypeDecl)
const enumDecl = (id: string): TsirTypeDecl => ({ k: "enum", id, name: id.slice(2), members: ["a", "b"] } as unknown as TsirTypeDecl)

/** The resolver's `declares` (optional in `TypeResolver`; `programTypeResolver` always provides it). */
function declaresOf(resolver: ReturnType<typeof programTypeResolver>): (type: TsirType) => boolean {
  const declares = resolver.declares
  if (declares === undefined) throw new Error("programTypeResolver provides no declares")
  return declares
}

describe("programTypeResolver", () => {
  const types = programTypeResolver(programOf(
    [record("t:R"), alias("t:A", ref("t:R")), alias("t:AA", ref("t:A")), alias("t:N", NUM)],
    [enumDecl("t:E"), alias("t:C1", ref("t:C2")), alias("t:C2", ref("t:C1"))],
  ))

  it("resolve follows alias chains across modules to the declaration or the structural target", () => {
    expect(types.resolve(ref("t:R"))).toEqual(ref("t:R"))
    expect(types.resolve(ref("t:A"))).toEqual(ref("t:R"))
    expect(types.resolve(ref("t:AA"))).toEqual(ref("t:R"))
    expect(types.resolve(ref("t:N"))).toEqual(NUM)
    expect(types.resolve(NUM)).toEqual(NUM)
    // An unknown id and an alias-only cycle stay as they are.
    expect(types.resolve(ref("t:missing"))).toEqual(ref("t:missing"))
    expect(types.resolve(ref("t:C1"))).toEqual(ref("t:C1"))
  })

  it("declares holds exactly for a type that names a non-alias declaration of the program", () => {
    expect(declaresOf(types)(ref("t:R"))).toBe(true)
    expect(declaresOf(types)(ref("t:A"))).toBe(true)
    expect(declaresOf(types)(ref("t:AA"))).toBe(true)
    expect(declaresOf(types)(ref("t:E"))).toBe(true)
    // A structural type, an alias of one, an unknown id, an alias-only cycle: no declaration.
    expect(declaresOf(types)(NUM)).toBe(false)
    expect(declaresOf(types)(ref("t:N"))).toBe(false)
    expect(declaresOf(types)(ref("t:missing"))).toBe(false)
    expect(declaresOf(types)(ref("t:C1"))).toBe(false)
  })

  it("a program without declarations declares nothing and resolves every type to itself", () => {
    const empty = programTypeResolver(programOf([]))
    expect(declaresOf(empty)(ref("t:R"))).toBe(false)
    expect(empty.resolve(ref("t:R"))).toEqual(ref("t:R"))
  })
})

describe("applyThrownTypes", () => {
  const fn = (name: string): TsirFunction => ({ id: `v:input.ts#${name}` as DeclId, name, body: [], throws: null }) as unknown as TsirFunction
  const programOfFns = (...functions: TsirFunction[]): TsirProgram => ({ modules: [{ functions }] }) as unknown as TsirProgram
  const lib = (name: string): TsirType => ({ k: "opaque", origin: { k: "lib", name } }) as unknown as TsirType
  const analysis = (thrown: ReadonlyArray<readonly [string, readonly TsirType[]]>, violations: ThrownAnalysis["violations"] = []): ThrownAnalysis => ({
    thrownByFn: new Map(thrown.map(([id, types]) => [id as DeclId, types])),
    violations,
  })

  it("a function with a catch-policy violation is refused with that violation and removed; the others keep their thrown type", () => {
    const program = programOfFns(fn("f"), fn("g"))
    const violation = { decl: "v:input.ts#f" as DeclId, code: "TSL-E239" as const, message: "catch over an unknown-thrown union in v:input.ts#f" }
    const { refused } = applyThrownTypes(program, analysis([["v:input.ts#f", []], ["v:input.ts#g", [lib("es/Error")]]], [violation]))
    expect(refused).toEqual([violation])
    expect(program.modules[0]?.functions.map((f) => f.name)).toEqual(["g"])
    expect(program.modules[0]?.functions[0]?.throws).toEqual(lib("es/Error"))
  })

  it("a violation of a declaration no module keeps is refused once, after the functions; a function's own is not repeated", () => {
    const program = programOfFns(fn("f"))
    const own = { decl: "v:input.ts#f" as DeclId, code: "TSL-E239" as const, message: "own" }
    const elsewhere = { decl: "v:input.ts#gone" as DeclId, code: "TSL-E239" as const, message: "elsewhere" }
    const { refused } = applyThrownTypes(program, analysis([], [elsewhere, own]))
    expect(refused).toEqual([own, elsewhere])
  })

  it("several distinct thrown types refuse the function with TSL-E240, naming each type", () => {
    const program = programOfFns(fn("f"))
    const types: TsirType[] = [
      lib("es/Error"),
      lib("unknown"),
      lib("es/SyntaxError"),
      lib("pkg/es/Thing"),
      { k: "opaque", origin: { k: "ext", name: "es/Error" } } as unknown as TsirType,
      { k: "lit", value: "boom" },
      { k: "ref", decl: "t:input.ts#Fault" } as unknown as TsirType,
      { k: "num" },
    ]
    const { refused } = applyThrownTypes(program, analysis([["v:input.ts#f", types]]))
    expect(refused).toEqual([{
      decl: "v:input.ts#f",
      code: "TSL-E240",
      message: "f throws 8 distinct types (an error built by `new Error(...)` or a NativeError; an unknown value (a call that the model does not hold may throw anything); "
        + "the built-in's own SyntaxError; the built-in's own pkg/es/Thing; a opaque value; the literal \"boom\"; a Fault value; a num value) — "
        + "v0 requires a single thrown type (no throw sum is modelled; the Error constructors are one type)",
    }])
    expect(program.modules[0]?.functions).toEqual([])
  })
})

describe("analyzeThrownTypes", () => {
  it("a call of a package model the registry does not know throws nothing it can name (no crash, no unknown)", () => {
    const call: TsirExpr = { k: "libCall", model: "lib:pkg/none#run" as never, form: null, receiver: null, args: [], type: NUM, span: { file: "input.ts", start: 0, end: 0, line: 1, column: 1 } } as unknown as TsirExpr
    const f = { id: "v:input.ts#f" as DeclId, name: "f", params: [], body: [{ k: "expr", expr: call }], throws: null } as unknown as TsirFunction
    const program = { modules: [{ functions: [f], constants: [], types: [] }] } as unknown as TsirProgram
    expect(analyzeThrownTypes(program, new LibraryRegistry([])).thrownByFn.get(f.id)).toEqual([])
  })
})
