import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-277 (`tsir/0.19`): an optional field says whether a key that is THERE may hold `undefined`. The checker gives
 * `k?: number` and `k?: number | undefined` types that print alike; under `exactOptionalPropertyTypes` the first holds the
 * type of the missing key, the second the type `undefined`. The front wrote one field for both, so a consumer that has to
 * know which values a caller may pass (the DRT generator) could not. In the fixture a key `e…` excludes `undefined`, a key
 * `u…` admits it. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/optional-undefined-marker"
const extracted = memoInTests(async () => {
  const modules = new Map<string, TsirModule>()
  const refused: string[] = []
  for (const kind of ["exact", "loose"]) {
    const { program, outcomes } = await extractTypeValid(join(REPO, DIR, kind, "tsconfig.json"), { repoRoot: REPO })
    modules.set(kind, program.modules.find((m) => m.path === `${DIR}/${kind}/input.ts`)!)
    refused.push(...outcomes.filter((o) => o.status === "refused").map((o) => o.decl))
  }
  const declOf = (kind: string, id: string): TsirTypeDecl => modules.get(kind)!.types.find((t) => t.id === id)!
  const named = (kind: string, name: string): TsirTypeDecl => declOf(kind, `t:${DIR}/${kind}/input.ts#${name}`)
  const paramDecl = (kind: string, fn: string): TsirTypeDecl => {
    const type = modules.get(kind)!.functions.find((f) => f.name === fn)!.params[0]!.type
    if (type.k !== "ref") throw new Error(`the parameter of ${fn} is no reference`)
    return declOf(kind, type.decl)
  }
  return { refused, declOf, named, paramDecl }
})
/** `name`, `name?` or `name?+` (the marker), per field. */
const marks = (decl: TsirTypeDecl): string[] => {
  if (decl.k !== "record") throw new Error(`${decl.id} is no record`)
  return decl.fields.map((f) => `${f.name}${f.optional ? "?" : ""}${f.admitsUndefined === true ? "+" : ""}`)
}

describe("the marker of an optional field that admits `undefined` (T-P6-277)", () => {
  it("every function of the fixtures is extracted", { timeout: 120000 }, async () => {
    const { refused } = await extracted()
    expect(refused).toEqual([])
  })

  it("is on the fields declared with `undefined`, by any spelling and at any type, and on no required one", { timeout: 120000 }, async () => {
    const { named } = await extracted()
    expect(marks(named("exact", "Fields"))).toEqual(["required", "requiredUndef", "eNumber?", "uNumber?+", "uAlias?+", "eRef?", "uRef?+", "eList?", "uList?+", "eLiteral?", "uLiteral?+"])
  })

  it("the field's type is the same with and without it", { timeout: 120000 }, async () => {
    const { named } = await extracted()
    const fields = named("exact", "Fields")
    if (fields.k !== "record") throw new Error("Fields is no record")
    const type = (name: string): TsirType => fields.fields.find((f) => f.name === name)!.type
    for (const kind of ["Number", "Ref", "List", "Literal"]) expect(type(`u${kind}`), kind).toEqual(type(`e${kind}`))
  })

  it("two inline types that differ by it are two records, each at the interface of its marker when one has the shape", { timeout: 120000 }, async () => {
    const { paramDecl } = await extracted()
    expect(marks(paramDecl("exact", "exactInline"))).toEqual(["n?"])
    expect(marks(paramDecl("exact", "openInline"))).toEqual(["n?+"])
    expect(paramDecl("exact", "exactInline").id).not.toBe(paramDecl("exact", "openInline").id)
    expect(paramDecl("exact", "atExactNamed").name).toBe("ExactNamed")
    expect(paramDecl("exact", "atOpenNamed").name).toBe("OpenNamed")
  })

  it("is read from the type the checker computes: a mapped type, a generic instance, an intersection", { timeout: 120000 }, async () => {
    const { paramDecl } = await extracted()
    expect(marks(paramDecl("exact", "computed"))).toEqual(["a?", "b?+"])
    expect(marks(paramDecl("exact", "exactGeneric"))).toEqual(["g?"])
    expect(marks(paramDecl("exact", "openGeneric"))).toEqual(["g?+"])
    // A value of an intersection is of both members, and one of them excludes it.
    expect(marks(paramDecl("exact", "bothSides"))).toEqual(["m?"])
    expect(marks(paramDecl("exact", "bothOpen"))).toEqual(["o?+"])
    // A field one of them requires is required, in either order.
    expect(marks(paramDecl("exact", "requiredFirst"))).toEqual(["r", "t", "v?"])
    expect(marks(paramDecl("exact", "requiredLast"))).toEqual(["s", "t", "v?"])
  })

  it("is on the variants of a union, and a member type that differs by it alone is a record of its own", { timeout: 120000 }, async () => {
    const { declOf, named, paramDecl } = await extracted()
    const shape = named("exact", "Shape")
    if (shape.k !== "union") throw new Error("Shape is no union")
    expect(shape.variants.map((v) => marks(declOf("exact", v.record)))).toEqual([["n?"], ["n?+"]])
    expect(marks(paramDecl("exact", "intoShape"))).toEqual(["n?"])
    expect(shape.variants.map((v) => v.record)).not.toContain(paramDecl("exact", "intoShape").id)
  })

  it("of two unions with a variant of one tag, a member type is at the variant with its own markers", { timeout: 120000 }, async () => {
    const { declOf, paramDecl } = await extracted()
    expect([paramDecl("exact", "atFirst"), paramDecl("exact", "atSecond")].map((d) => [d.name, marks(d)])).toEqual([["FirstP", ["n?+"]], ["SecondP", ["n?"]]])
    // Two instances of one generic union that differ by it are two unions.
    const variants = ["openInstance", "exactInstance"].map((fn) => paramDecl("exact", fn)).map((union) => (union.k === "union" ? union.variants.map((v) => marks(declOf("exact", v.record))) : []))
    expect(variants).toEqual([[["n?+"], []], [["n?"], []]])
    expect([paramDecl("exact", "openMember"), paramDecl("exact", "exactMember")].map(marks)).toEqual([["n?+"], ["n?"]])
  })

  it("records without a tag make one record whose key admits what a member admits", { timeout: 120000 }, async () => {
    const { paramDecl } = await extracted()
    expect(marks(paramDecl("exact", "untagged"))).toEqual(["date?", "time?", "zone?+"])
    expect(marks(paramDecl("exact", "untaggedOpenFirst"))).toEqual(["day?", "hour?", "zone?+"])
  })

  it("is not on a field typed `unknown`, which says so by its type", { timeout: 120000 }, async () => {
    const { named } = await extracted()
    expect(marks(named("exact", "Holds"))).toEqual(["raw?"])
  })

  it("with `exactOptionalPropertyTypes` off it is on every optional field", { timeout: 120000 }, async () => {
    const { named, paramDecl } = await extracted()
    expect(marks(named("loose", "Fields"))).toEqual(["required", "eNumber?+", "uNumber?+"])
    expect(marks(paramDecl("loose", "inline"))).toEqual(["n?+"])
  })
})

describe("a value whose keys are known, read at a type that differs by the marker alone (T-P6-277)", () => {
  it("is as exact there as at its own type, and at no type with other keys, another order, or a class behind it", { timeout: 120000 }, async () => {
    const { exactnessFindings, outcomes } = await extractTypeValid(join(REPO, DIR, "reflected", "tsconfig.json"), { repoRoot: REPO })
    // The findings of R-Exact, not the refusals: a read may also be refused for what the model drops from its operand.
    const inexact = [...new Set(exactnessFindings.map((finding) => finding.decl.split("#")[1]))].sort()
    expect(inexact).toEqual(["Fewer", "Inner", "Instance", "More", "Name", "Order", "Required", "Tuple", "Variant"].map((name) => `refused${name}`))
    const status = (name: string) => outcomes.find((o) => o.decl.endsWith(`#${name}`))?.status
    expect(["local", "list", "nilable"].map(status)).toEqual(["extracted", "extracted", "extracted"])
  })
})
