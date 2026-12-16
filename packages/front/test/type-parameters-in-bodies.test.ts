import { beforeEach, describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/type-parameters-in-bodies"
const INPUT = `${DIR}/input.ts`
const UNBOUND = `${DIR}/unbound.ts`
const str: TsirType = { k: "str" }
const num: TsirType = { k: "num" }
const bool: TsirType = { k: "bool" }
const lit = (value: string): TsirType => ({ k: "lit", value })
const field = (name: string, type: TsirType) => ({ name, type, optional: false })

/** T-P6-16: a type parameter inside the body of an instantiated generic maps through the instantiation's binding (in a field,
 * a union member, a function type's parameter, a conditional's branch, and in a generic function's body through the
 * instance's binding). A type parameter no binding answers is refused TSL-E111 at the use, and the detail names it and the
 * generic it belongs to. On `main` 6b759d860 the detail was "unresolved substitution or type parameter", naming neither.
 * A substitution type (`NoInfer<T>`) is refused, never mapped through its constraint; T-P6-65 maps it through its base. */
describe("type parameters in bodies (T-P6-16)", () => {
  const load = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))
  let outcomes!: Extraction["outcomes"]
  let program!: Extraction["program"]
  let decls!: Map<string, TsirTypeDecl>
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
    decls = new Map<string, TsirTypeDecl>(program.modules.flatMap((m) => m.types.map((d) => [d.id, d] as const)))
  })
  const outcome = (rel: string, name: string) => outcomes.find((o) => o.decl === `v:${rel}#${name}`)
  const fn = (name: string) => program.modules.find((m) => m.path === INPUT)?.functions.find((f) => f.name === name)
  const decl = (type: TsirType | undefined) => (type?.k === "ref" ? decls.get(type.decl) : undefined)
  const fields = (type: TsirType | undefined) => {
    const found = decl(type)
    return found?.k === "record" ? found.fields : undefined
  }
  const e111 = (rel: string) =>
    ((program as unknown as { diagnostics?: readonly { code: string; message: string; span?: { file: string; line: number } }[] }).diagnostics ?? [])
      .filter((d) => d.code === "TSL-E111" && d.span?.file === rel)
      .map((d) => ({ line: d.span?.line, message: d.message }))

  it("a type parameter in a field maps to the instantiation's argument", () => {
    const param = fn("okValue")?.params[0]?.type
    expect(param).toEqual({ k: "ref", decl: `t:${INPUT}#Ok__num` })
    expect(fields(param)).toEqual([field("status", lit("valid")), field("value", num)])
    expect(outcome(INPUT, "okValue")).toMatchObject({ status: "extracted", codes: [] })
  })

  it("a type parameter in a union member maps to the instantiation's argument", () => {
    const union = decl(fn("outcomeValue")?.params[0]?.type)
    expect(union?.k).toBe("union")
    const variants = union?.k === "union" ? union.variants : []
    expect(variants.map((v) => v.tag)).toEqual(["aborted", "valid"])
    const valid = variants.find((v) => v.tag === "valid")
    expect(fields(valid === undefined ? undefined : { k: "ref", decl: valid.record })).toEqual([field("value", str)])
    expect(outcome(INPUT, "outcomeValue")).toMatchObject({ status: "extracted", codes: [] })
  })

  it("a type parameter in a function-type parameter maps to the instantiation's argument", () => {
    const param = fn("handle")?.params[0]?.type
    expect(param).toEqual({ k: "ref", decl: `t:${INPUT}#Handler__bool` })
    expect(fields(param)).toEqual([field("run", { k: "fn", params: [bool], result: num, throws: null })])
    expect(outcome(INPUT, "handle")).toMatchObject({ status: "extracted", codes: [] })
  })

  it("a type parameter in a conditional's true branch maps to the argument the checker instantiates it with", () => {
    expect(fields(fn("picked")?.params[0]?.type)).toEqual([field("picked", lit("a"))])
    expect(outcome(INPUT, "picked")).toMatchObject({ status: "extracted", codes: [] })
  })

  it("in a generic function's body, an alias over the function's parameter maps through the instance's binding", () => {
    const wrap = fn("wrap__num")
    expect(wrap?.params.map((p) => p.type)).toEqual([num])
    expect(fields(wrap?.result)).toEqual([field("status", lit("valid")), field("value", num)])
    expect(outcome(INPUT, "wrap__num")).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(INPUT, "wrapNumber")).toMatchObject({ status: "extracted", codes: [] })
  })

  it("an unbound type parameter of a generic function type refuses TSL-E111 at the use, naming `T` and its generic", () => {
    expect(outcome(UNBOUND, "applyAny")).toMatchObject({ status: "refused", codes: ["TSL-E111"] })
    expect(e111(UNBOUND).filter((d) => d.line === 4)).toEqual([
      { line: 4, message: "This type parameter is not instantiated: type parameter `T` of function type `<T>(a: T) => T` is not bound here" },
    ])
  })

  it("an unbound type parameter of a generic method refuses TSL-E111, naming `U` and the method", () => {
    expect(outcomes.find((o) => o.decl === `t:${UNBOUND}#Mapper`)).toMatchObject({ status: "refused", codes: ["TSL-E111"] })
    expect(outcome(UNBOUND, "useMapper")).toMatchObject({ status: "refused", codes: ["TSL-E111"] })
    expect(e111(UNBOUND).filter((d) => d.line === 9)).toEqual([
      { line: 9, message: "interface Mapper is refused, field map: This type parameter is not instantiated: type parameter `U` of method `map` is not bound here" },
    ])
  })

  it("a constrained unbound type parameter refuses TSL-E111, never widened to its constraint", () => {
    // `T extends string` mapped through its constraint would extract `applyStr` with `T` widened to `str` (the Pitfall).
    expect(outcome(UNBOUND, "applyStr")).toMatchObject({ status: "refused", codes: ["TSL-E111"] })
    expect(e111(UNBOUND).filter((d) => d.line === 52)).toEqual([
      {
        line: 52,
        message: "This type parameter is not instantiated: type parameter `T` of function type `<T extends string>(a: T) => T` is not bound here",
      },
    ])
  })

  it("each generic form names its parameter and itself: a function and a class method by name, an anonymous one quoted and cut", () => {
    for (const name of ["useIdentity", "applyMany", "Box.pick", "useArrow", "useFexpr", "applyExact"]) {
      expect(outcome(UNBOUND, name), name).toMatchObject({ status: "refused", codes: ["TSL-E111"] })
    }
    const prefix = "This type parameter is not instantiated: "
    expect(e111(UNBOUND).filter((d) => d.line !== 4 && d.line !== 9 && d.line !== 52)).toEqual([
      { line: 20, message: `${prefix}type parameter \`T\` of function \`identity\` is not bound here` },
      {
        line: 25,
        message: `${prefix}type parameter \`T\` of function type \`<T>(first: T, second: T, third: T, fourth: T, fifth: T, sixth: T) => readonly T[…\` is not bound here`,
      },
      { line: 31, message: `${prefix}type parameter \`U\` of method \`pick\` is not bound here` },
      { line: 41, message: `${prefix}type parameter \`T\` of function \`<T>(x: T): T => x\` is not bound here` },
      { line: 47, message: `${prefix}type parameter \`T\` of function \`function <T>(x: T): T { return x }\` is not bound here` },
      // Exactly 80 characters, the quote limit: quoted whole, not cut.
      {
        line: 57,
        message: `${prefix}type parameter \`T\` of function type \`<T>(first: T, second: T, third: T, fourth: T, fifth: T, last: T) => readonly T[]\` is not bound here`,
      },
    ])
  })

  it("a substitution type is refused TSL-E111 naming it, never mapped through its constraint", () => {
    expect(outcome(INPUT, "keep__lit(3)")).toMatchObject({ status: "refused", codes: ["TSL-E111"] })
    expect(outcome(INPUT, "keepNumber")).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
    // Over a constrained `T extends string`: its constraint `string` would widen it.
    expect(outcome(INPUT, 'keepStr__lit("hi")')).toMatchObject({ status: "refused", codes: ["TSL-E111"] })
    expect(outcome(INPUT, "keepHi")).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
    const detail =
      "This type parameter is not instantiated: substitution type `NoInfer<T>` is not mapped: its base type parameter is not read through a binding, and its constraint would widen it"
    expect(e111(INPUT)).toEqual([
      { line: 41, message: detail },
      { line: 50, message: detail },
    ])
  })
})
