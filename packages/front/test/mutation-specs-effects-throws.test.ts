// T-P2-132 (front mutation area specs-effects): `programTypeResolver` (throws.ts), the type view the built-in
// catalogue's call-form selection (`libCallThrows`) reads. In process; no fixture.

import { describe, expect, it } from "vitest"

import type { TsirProgram, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { programTypeResolver } from "../src/throws.ts"

const NUM: TsirType = { k: "num" }
const ref = (decl: string): TsirType => ({ k: "ref", decl } as unknown as TsirType)

/** A program whose only content the resolver reads: the modules' type declarations. */
function programOf(...modules: readonly (readonly TsirTypeDecl[])[]): TsirProgram {
  return { modules: modules.map((types) => ({ types })) } as unknown as TsirProgram
}

const record = (id: string): TsirTypeDecl => ({ k: "record", id, name: id.slice(2), fields: [{ name: "x", type: NUM, optional: false, readonly: false }], exact: false } as unknown as TsirTypeDecl)
const alias = (id: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id, name: id.slice(2), target } as unknown as TsirTypeDecl)
const enumDecl = (id: string): TsirTypeDecl => ({ k: "enum", id, name: id.slice(2), members: ["a", "b"] } as unknown as TsirTypeDecl)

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
    expect(types.declares(ref("t:R"))).toBe(true)
    expect(types.declares(ref("t:A"))).toBe(true)
    expect(types.declares(ref("t:AA"))).toBe(true)
    expect(types.declares(ref("t:E"))).toBe(true)
    // A structural type, an alias of one, an unknown id, an alias-only cycle: no declaration.
    expect(types.declares(NUM)).toBe(false)
    expect(types.declares(ref("t:N"))).toBe(false)
    expect(types.declares(ref("t:missing"))).toBe(false)
    expect(types.declares(ref("t:C1"))).toBe(false)
  })

  it("a program without declarations declares nothing and resolves every type to itself", () => {
    const empty = programTypeResolver(programOf([]))
    expect(empty.declares(ref("t:R"))).toBe(false)
    expect(empty.resolve(ref("t:R"))).toEqual(ref("t:R"))
  })
})
