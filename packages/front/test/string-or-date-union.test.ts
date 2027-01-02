import { describe, expect, it } from "vitest"
import { DATE_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-57: a union of primitive members and the ES-lib `Date` (`string | Date`, tempo's `DateInput`) maps to a
 * `typeofUnion` whose member of tag `object` is the `Date` (`tsir/0.17`), instead of TSL-E103. `x instanceof Date` lowers
 * to the `typeTest` `instanceof`, by the constructor's origin, for an operand typed `Date` or such a union (absent or
 * not), and each such test carries a located `a:realm.7.<name>.<n>` (spec 007 §10). Every other `instanceof`, the union
 * with an array member too, the uses that need one kind or an identity, a write through the union and a cast into it of
 * another object stay refused. The Lean side and the Node agreement are
 * `packages/translate/test/string-or-date-union.test.ts`. */

const DIR = "packages/front/test/fixtures/string-or-date-union"
const INPUT = `${DIR}/input.ts`
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
const augmented = memoInTests(() => extractCached(`${DIR}/augmented/tsconfig.json`, ROOT))

type Extraction = Awaited<ReturnType<typeof extracted>>

const outcome = (e: Extraction, name: string, file = INPUT) => e.outcomes.find((o) => o.decl === `v:${file}#${name}`)
const moduleOf = (e: Extraction, file = INPUT): TsirModule => e.program.modules.find((m) => m.path === file)!
const fnOf = (e: Extraction, name: string) => {
  const fn = moduleOf(e).functions.find((f) => f.name === name)
  if (fn === undefined) throw new Error(`no function ${name}: ${JSON.stringify(outcome(e, name))}`)
  return fn
}
const messages = (e: Extraction, name: string): string => {
  const span = outcome(e, name)!.span!
  return e.program.diagnostics.filter((d) => d.span.file === span.file && d.span.start >= span.start && d.span.end <= span.end).map((d) => d.message).join("\n")
}
function declOf(e: Extraction, type: TsirType | undefined): TsirTypeDecl {
  if (type?.k !== "ref") throw new Error(`not a ref: ${JSON.stringify(type)}`)
  return moduleOf(e).types.find((t) => t.id === type.decl)!
}
/** Every `typeTest` of a function, in order. */
function testsOf(e: Extraction, name: string): Extract<TsirExpr, { readonly k: "typeTest" }>[] {
  const found: Extract<TsirExpr, { readonly k: "typeTest" }>[] = []
  const walk = (value: unknown): void => {
    if (value === null || typeof value !== "object") return
    if (Array.isArray(value)) return value.forEach(walk)
    if ((value as { k?: unknown }).k === "typeTest") found.push(value as Extract<TsirExpr, { readonly k: "typeTest" }>)
    Object.values(value).forEach(walk)
  }
  walk(fnOf(e, name).body)
  return found
}
const relying = (e: Extraction, name: string) => moduleOf(e).assumptions.filter((a) => a.id.startsWith(`a:realm.7.${name}.`))

describe("`string | Date` maps to a typeofUnion with a `Date` member (T-P6-57)", () => {
  it("the `Date` is the member of tag `object`, whatever the spelling's order, and the name says so", async () => {
    const e = await extracted()
    expect(declOf(e, fnOf(e, "isDate").params[0]?.type)).toMatchObject({ k: "typeofUnion", name: "StringOrDate", members: [{ k: "str" }, DATE_VALUE_TYPE] })
    expect(declOf(e, fnOf(e, "numberOrDate").params[0]?.type)).toMatchObject({ k: "typeofUnion", name: "NumberOrDate", members: [{ k: "num" }, DATE_VALUE_TYPE] })
    expect(fnOf(e, "twoTests").params[1]?.type).toEqual({ k: "option", some: fnOf(e, "isDate").params[0]?.type, none: "null" })
  })

  it("a union with an array beside the `Date` and an augmented `Date` keep TSL-E103; a record beside it maps (T-P6-108), and a module's own `Date` is one (T-P6-206)", async () => {
    const e = await extracted()
    for (const name of ["withRecord", "dateOrRecord"]) expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
    for (const name of ["withArray", "dateBeforeArray", "ofRegExp"]) expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E103"] })
    for (const [name, file, record] of [["localUnion", "own-type.ts", "Date"], ["genericUnion", "own-generic.ts", "Date__num"]] as const) {
      expect(outcome(e, name, `${DIR}/${file}`), name).toMatchObject({ status: "extracted" })
      const { functions, types } = moduleOf(e, `${DIR}/${file}`)
      const parameter = functions.find((f) => f.name === name)?.params[0]?.type
      const union = types.find((t) => parameter?.k === "ref" && t.id === parameter.decl)
      expect(union, name).toMatchObject({ k: "typeofUnion", members: [{ k: "str" }, { k: "ref", decl: `t:${DIR}/${file}#${record}` }] })
    }
    expect(outcome(await augmented(), "isDate", `${DIR}/augmented/input.ts`)).toMatchObject({ status: "refused", codes: ["TSL-E103"] })
  })
})

describe("`x instanceof Date` (T-P6-57)", () => {
  it("is the typeTest `instanceof` at the test's own span", async () => {
    const e = await extracted()
    for (const name of ["isDate", "plain", "parenthesized", "numberOrDate", "upcast", "upcastDate", "upcastUnion"]) {
      expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
      expect(testsOf(e, name), name).toMatchObject([{ op: "instanceof", value: "Date", type: { k: "bool" } }])
    }
    expect(testsOf(e, "byTypeof")).toMatchObject([{ op: "typeof", value: "string" }])
  })

  it("each test carries its located a:realm.7.<name>.<n>, in source order with the member calls; a `typeof` test none", async () => {
    const e = await extracted()
    for (const name of ["isDate", "plain", "parenthesized", "numberOrDate", "upcast", "upcastDate", "upcastUnion"]) {
      const [test] = testsOf(e, name)
      expect(relying(e, name), name).toMatchObject([{ id: `a:realm.7.${name}.1`, k: "realm", span: test!.span }])
    }
    expect(relying(e, "isDate")[0]!.note).toContain("`instanceof` asks a `Date` that may come from code that is not verified")
    expect(relying(e, "byTypeof")).toEqual([])
    // `a instanceof Date`, `a.getTime()`, `b instanceof Date`
    const three = relying(e, "twoTests")
    expect(three.map((a) => a.id)).toEqual(["a:realm.7.twoTests.1", "a:realm.7.twoTests.2", "a:realm.7.twoTests.3"])
    expect(three.map((a) => a.note!.includes("`instanceof` asks"))).toEqual([true, false, true])
    expect(three[1]!.note).toContain("`Date#getTime` asks a `Date`")
    expect(testsOf(e, "twoTests").map((t) => t.span)).toEqual([three[0]!.span, three[2]!.span])
    expect(e.realmReliances.filter((r) => r.decl === `v:${INPUT}#twoTests`).map((r) => [r.id, r.assumption])).toEqual(three.map((a) => [a.id, "a:realm.7"]))
  })

  it("another constructor, an operand that holds no `Date`, and a binding that shadows `Date` stay refused TSL-E213", async () => {
    const e = await extracted()
    for (const name of ["ofObject", "recordOnly", "ofUnknown", "ofObjectType"]) expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
    expect(outcome(e, "shadowedConstructor", `${DIR}/shadowed.ts`)).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
  })
})

describe("what the union does not admit (T-P6-57)", () => {
  it("identity, string conversion, a read or an operator that needs one kind", async () => {
    const e = await extracted()
    const refused: Readonly<Record<string, string>> = {
      same: "TSL-E303", shown: "TSL-E219", toText: "TSL-E214", valueOf: "TSL-E214", member: "TSL-E304", asKey: "TSL-E304", mapKey: "TSL-E205", looseEqual: "TSL-E200", plus: "TSL-E214", less: "TSL-E212",
    }
    for (const [name, code] of Object.entries(refused)) expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: [code] })
  })

  it("a `Date` setter through the union, or on a `Date` the union aliases, is TSL-E313, never a write to a copy", async () => {
    const e = await extracted()
    for (const name of ["setNarrowed", "setAlias", "setThroughUnion", "setAfterAlias", "setAfterStore", "setAfterCall", "setLocalUnion", "setLetUnion"]) {
      expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    }
  })

  it("a cast into the union of a value that is no primitive and no `Date` is TSL-E305, as a cast into `Date`", async () => {
    const e = await extracted()
    for (const name of ["castObject", "castUnknown", "castRecord", "castArrayUnion", "castNarrow"]) {
      expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
      expect(messages(e, name), name).toContain("a cast into `Date` of a value that is not a `Date`")
    }
    expect(outcome(e, "castDown")).toMatchObject({ status: "extracted" })
  })
})
