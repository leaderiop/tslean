import { beforeEach, describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/generic-type-declarations"
const INPUT = `${DIR}/input.ts`
const REFUSALS = `${DIR}/refusals.ts`
const USES = `${DIR}/uses.ts`
const VARIANTS = `${DIR}/variants.ts`
const PENDING = `${DIR}/pending.ts`
const id = (name: string, rel = INPUT): `t:${string}#${string}` => `t:${rel}#${name}`
const refTo = (name: string, rel = INPUT): TsirType => ({ k: "ref", decl: id(name, rel) })
const str: TsirType = { k: "str" }
const num: TsirType = { k: "num" }
const bool: TsirType = { k: "bool" }
const field = (name: string, type: TsirType) => ({ name, type, optional: false })

/** T-P6-13: a generic interface or type alias is no longer refused at its declaration (TSL-E122 "monomorphization lands
 * in T-P0-19"). Each use at concrete type arguments maps to one named instantiation `<generic>__<key>` of the generic's
 * module, the key the monomorphizer's encoding of the type arguments after defaults; a use whose arguments cannot be
 * made concrete refuses at the use. On `main` c4f3a419 every generic declaration below was refused TSL-E122, and its
 * uses mapped to structural records (`RecordLabelValue-<digest>`) shared with every other type of the same shape. */
describe("generic type declarations map by named instantiation (T-P6-13)", () => {
  const load = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))
  let outcomes!: Extraction["outcomes"]
  let program!: Extraction["program"]
  let decls!: Map<string, TsirTypeDecl>
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
    decls = new Map<string, TsirTypeDecl>(program.modules.flatMap((m) => m.types.map((d) => [d.id, d] as const)))
  })
  const outcome = (decl: string) => outcomes.find((o) => o.decl === decl)
  const fn = (name: string, rel = INPUT) => program.modules.find((m) => m.path === rel)?.functions.find((f) => f.name === name)
  const record = (name: string, rel = INPUT) => {
    const decl = decls.get(id(name, rel))
    return decl?.k === "record" ? decl.fields : undefined
  }
  const diagnostic = (rel: string, code: string) =>
    ((program as unknown as { diagnostics?: readonly { code: string; message: string; span?: { file: string; line: number } }[] }).diagnostics ?? []).filter(
      (d) => d.code === code && d.span?.file === rel,
    )

  it("a generic interface at two argument tuples is two declarations, with no cross-talk", () => {
    expect(record("Box__str")).toEqual([field("value", str), field("label", str)])
    expect(record("Box__num")).toEqual([field("value", num), field("label", str)])
    expect(fn("unboxString")?.params[0]?.type).toEqual(refTo("Box__str"))
    expect(fn("unboxNumber")?.params[0]?.type).toEqual(refTo("Box__num"))
    expect(outcome(`v:${INPUT}#unboxString`)?.status).toBe("extracted")
    expect(outcome(`v:${INPUT}#unboxNumber`)?.status).toBe("extracted")
  })

  it("a generic type alias at two argument tuples is two declarations, with no cross-talk", () => {
    expect(record("Pair__num_str")).toEqual([field("first", num), field("second", str)])
    expect(record("Pair__bool_num")).toEqual([field("first", bool), field("second", num)])
    expect(fn("pairBoth")?.params[0]?.type).toEqual(refTo("Pair__bool_num"))
    expect(outcome(`v:${INPUT}#pairBoth`)?.status).toBe("extracted")
  })

  it("a default type argument is applied: `Pair<number>` and `Pair<number, string>` are one declaration", () => {
    expect(fn("pairFirst")?.params[0]?.type).toEqual(refTo("Pair__num_str"))
    expect(fn("pairDefaultSpelled")?.params[0]?.type).toEqual(refTo("Pair__num_str"))
    expect(outcome(`v:${INPUT}#pairFirst`)?.status).toBe("extracted")
  })

  it("an instantiation inside an instantiation refers to the inner one by its name", () => {
    const outer = "Box__ref(t:packages/front/test/fixtures/generic-type-declarations/input.ts%23Pair__num_str)"
    expect(record(outer)).toEqual([field("value", refTo("Pair__num_str")), field("label", str)])
    expect(fn("boxedPair")?.params[0]?.type).toEqual(refTo(outer))
  })

  it("an instantiation reached through a monomorphized generic function is the same declaration", () => {
    expect(fn("valueOf__str")?.params[0]?.type).toEqual(refTo("Box__str"))
    expect(outcome(`v:${INPUT}#callValueOf`)?.status).toBe("extracted")
    expect(outcome(`v:${INPUT}#roundTrip`)?.status).toBe("extracted")
  })

  it("a recursive generic alias refers to its own instantiation (T-P0-31's rule, for an alias)", () => {
    expect(record("Chain__num")).toEqual([field("head", num), field("rest", { k: "option", some: refTo("Chain__num"), none: "undef" })])
    expect(outcome(`v:${INPUT}#chainHead`)?.status).toBe("extracted")
  })

  it("the generic declarations themselves are typeOnly, never refused, and are not declarations of the output", () => {
    for (const [rel, name] of [[INPUT, "Box"], [INPUT, "Pair"], [INPUT, "Unused"], [INPUT, "Chain"], [REFUSALS, "Holder"], [REFUSALS, "Nest"], [REFUSALS, "Wrap"], [VARIANTS, "Ok"], [VARIANTS, "Tagged"]] as const) {
      expect(outcome(`t:${rel}#${name}`), name).toMatchObject({ status: "typeOnly", codes: [] })
      expect(decls.has(id(name, rel)), name).toBe(false)
    }
    // The bare generic is never registered at its default-constraint shape, and an unused one has no instantiation.
    expect([...decls.keys()].filter((key) => key.includes("#Unused"))).toEqual([])
    // No declaration-level refusal of a generic's unbound parameter (its body maps only at a use).
    expect(diagnostic(INPUT, "TSL-E111")).toEqual([])
    expect(diagnostic(INPUT, "TSL-E122")).toEqual([])
  })

  it("a use at a type parameter of an uninstantiated generic refuses at the use", () => {
    expect(outcome(`v:${REFUSALS}#unwrap`)).toMatchObject({ status: "refused", codes: ["TSL-E122"] })
    expect(diagnostic(REFUSALS, "TSL-E122").map((d) => d.message)).toEqual([expect.stringContaining("unwrap is generic")])
  })

  it("polymorphic recursion through a generic alias refuses at the use, never loops", () => {
    expect(outcome(`v:${REFUSALS}#nestValue`)).toMatchObject({ status: "refused", codes: ["TSL-E118"] })
    expect(diagnostic(REFUSALS, "TSL-E118").map((d) => d.message)).toEqual([expect.stringContaining("polymorphic recursion: Nest re-enters itself")])
  })

  it("an instantiation named like a declaration of its module keeps the structural record, never shares the name", () => {
    // As on `main` before T-P6-13: the declaration keeps its name, the instantiation its structural record; no refusal.
    const wrapNum = fn("readWrap", REFUSALS)?.params[0]?.type
    const numDecl = wrapNum?.k === "ref" ? decls.get(wrapNum.decl) : undefined
    expect(numDecl).toMatchObject({ k: "record", fields: [field("w", num)] })
    expect(numDecl?.id.startsWith(`t:${REFUSALS}#RecordW-`)).toBe(true)
    expect(outcome(`v:${REFUSALS}#readWrap`)?.status).toBe("extracted")
    expect(record("Wrap__num", REFUSALS)).toEqual([field("other", str)])
    // A type alias spells the name too: no record takes it.
    const wrapStr = fn("readWrapString", REFUSALS)?.params[0]?.type
    const strDecl = wrapStr?.k === "ref" ? decls.get(wrapStr.decl) : undefined
    expect(strDecl).toMatchObject({ k: "record", fields: [field("w", str)] })
    expect(strDecl?.id.startsWith(`t:${REFUSALS}#RecordW-`)).toBe(true)
    expect(outcome(`v:${REFUSALS}#readWrapString`)?.status).toBe("extracted")
    expect(decls.has(id("Wrap__str", REFUSALS))).toBe(false)
    expect(diagnostic(REFUSALS, "TSL-E108")).toEqual([])
  })

  it("an instantiation of another module's generic keeps the structural record of the module that maps it", () => {
    const type = fn("otherModule", USES)?.params[0]?.type
    expect(type?.k).toBe("ref")
    const decl = type?.k === "ref" ? decls.get(type.decl) : undefined
    expect(decl).toMatchObject({ k: "record", fields: [field("value", str), field("label", str)] })
    expect(decl?.id.startsWith(`t:${USES}#Record`)).toBe(true)
    expect(outcome(`v:${USES}#otherModule`)?.status).toBe("extracted")
    expect([...decls.keys()].filter((key) => key.startsWith(`t:${USES}#Box__`))).toEqual([])
  })

  it("a recursive instantiation of another module's generic alias refuses at the use, as a recursive anonymous type does", () => {
    expect(outcome(`v:${USES}#otherChain`)).toMatchObject({ status: "refused", codes: ["TSL-E118"] })
    expect(diagnostic(USES, "TSL-E118").map((d) => d.message)).toEqual([expect.stringContaining("recursive type Chain<string> has no non-generic declaration to refer to")])
  })

  it("an instantiation that is a variant of a collected tagged union is that variant record, not a record of its own", () => {
    expect(fn("fromOk", VARIANTS)?.params[0]?.type).toEqual(refTo("ResOk", VARIANTS))
    expect(outcome(`v:${VARIANTS}#fromOk`)?.status).toBe("extracted")
    expect(outcome(`v:${VARIANTS}#fromRes`)?.status).toBe("extracted")
    expect([...decls.keys()].filter((key) => key.includes("#Ok__"))).toEqual([])
  })

  it("an instantiation first met while its tagged union alias is still pending is that union's variant record (T-P2-77)", () => {
    // `H` (declared before `Ok`, `Err`, `Res`) is mapped by the alias pass while `Res` is still pending: its field asks the
    // pending union, which claims `Ok<number>` as its variant.
    const h = fn("fromH", PENDING)?.params[0]?.type
    const hDecl = h?.k === "ref" ? decls.get(h.decl) : undefined
    expect(hDecl).toMatchObject({ k: "record", fields: [field("r", refTo("ResOk", PENDING))] })
    expect(fn("toRes", PENDING)?.result).toEqual(refTo("Res", PENDING))
    expect(outcome(`v:${PENDING}#fromH`)?.status).toBe("extracted")
    expect(outcome(`v:${PENDING}#toRes`)?.status).toBe("extracted")
    expect([...decls.keys()].filter((key) => key.startsWith(`t:${PENDING}#Ok__`))).toEqual([])
  })

  it("a non-generic alias of an object type is no instantiation: its record is the structural one, wherever it is met", () => {
    for (const name of ["px", "origin", "shifted"]) expect(outcome(`v:${VARIANTS}#${name}`)?.status, name).toBe("extracted")
    const type = fn("px", VARIANTS)?.params[0]?.type
    expect(type?.k === "ref" && type.decl.startsWith(`t:${VARIANTS}#RecordXY-`)).toBe(true)
    expect([...decls.keys()].filter((key) => key.includes("#Point"))).toEqual([])
  })

  it("an instantiation at an argument that does not map keeps the structural record of its fields, with no refusal left behind", () => {
    const type = fn("phantom", VARIANTS)?.params[0]?.type
    const decl = type?.k === "ref" ? decls.get(type.decl) : undefined
    expect(decl).toMatchObject({ k: "record", fields: [field("n", num)] })
    expect(decl?.id.startsWith(`t:${VARIANTS}#RecordN-`)).toBe(true)
    expect(outcome(`v:${VARIANTS}#phantom`)?.status).toBe("extracted")
    expect(((program as unknown as { diagnostics: readonly { span?: { file: string } }[] }).diagnostics).filter((d) => d.span?.file === VARIANTS)).toEqual([])
    // The record of a mapped argument the attempt registered is rolled back with it: only the field record remains.
    expect(outcome(`v:${VARIANTS}#phantom2`)?.status).toBe("extracted")
    const own = program.modules.find((m) => m.path === VARIANTS)?.types ?? []
    expect(own.filter((d) => d.k === "record" && d.fields.some((f) => f.name === "z"))).toEqual([])
  })
})

it("each instance of a generic function has the instantiations of its own arguments (T-P6-740)", async () => {
  const dir = "packages/front/test/fixtures/generic-type-instances"
  const { program, outcomes } = await extractProgram(`${dir}/tsconfig.json`, { repoRoot: repositoryRoot() })
  expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl)).toEqual([])
  const [module] = program.modules
  const nameOf = (type: TsirType | undefined): string => (type?.k === "ref" ? type.decl.slice(type.decl.indexOf("#") + 1) : (type?.k ?? "none"))
  const boxes = (fn: string) => Object.fromEntries((module?.functions ?? []).filter((f) => f.name.startsWith(`${fn}__`)).map((f) => [f.name, nameOf(fn === "open" ? f.params[0]?.type : f.result)]))
  const each = (fn: string, generic: string, keys: readonly string[]) => Object.fromEntries(keys.map((key) => [`${fn}__${key}`, `${generic}__${key}`]))
  const all = ["dict(str,num)", "map(num,num)", "map(str,num)", "num", "set(num)"]
  expect(boxes("box")).toEqual(each("box", "Box", all))
  expect(boxes("open")).toEqual(each("open", "Box", all))
  const two = ["dict(str,num)", "map(str,num)"]
  expect(boxes("twice")).toEqual(each("twice", "Pair", two))
  expect(boxes("both")).toEqual(each("both", "Pair", two))
  expect(boxes("chain")).toEqual(each("chain", "Chain", two))
  expect(new Set(Object.values(boxes("nest"))).size).toBe(2)
  const held = new Map(module?.types.map((d) => [nameOf({ k: "ref", decl: d.id }), d.k === "record" ? d.fields[0]?.type : undefined]))
  expect(two.map((key) => nameOf(held.get(boxes("nest")[`nest__${key}`] ?? "")))).toEqual(two.map((key) => `Box__${key}`))
})
