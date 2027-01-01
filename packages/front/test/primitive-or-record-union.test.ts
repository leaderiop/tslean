import { describe, expect, it } from "vitest"
import { DATE_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-108: a union of primitive members, with or without the ES-lib `Date`, and one record (`string | Options`, tempo's
 * `DateInput | FormatOptions`) maps to a `typeofUnion` whose last member is the record (`tsir/0.18`), instead of TSL-E103.
 * The run-time test must decide the member the static type names: a record another member is assignable to stays refused, a
 * flow of anything but an object record into the record member is TSL-E305, and each `typeof`, `instanceof Date` and
 * `Array.isArray` of such a union carries a located `a:realm.6.<name>.<n>` (spec 007 §6). The Lean side and the Node
 * agreement are `packages/translate/test/primitive-or-record-union.test.ts`. */

const DIR = "packages/front/test/fixtures/primitive-or-record-union"
const INPUT = `${DIR}/input.ts`
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
type Extraction = Awaited<ReturnType<typeof extracted>>

const outcome = (e: Extraction, name: string) => e.outcomes.find((o) => o.decl === `v:${INPUT}#${name}`)
const moduleOf = (e: Extraction): TsirModule => e.program.modules.find((m) => m.path === INPUT)!
const paramsOf = (e: Extraction, name: string): readonly TsirType[] => {
  const fn = moduleOf(e).functions.find((f) => f.name === name)
  if (fn === undefined) throw new Error(`no function ${name}: ${JSON.stringify(outcome(e, name))}`)
  return fn.params.map((p) => p.type)
}
const messages = (e: Extraction, name: string): string => {
  const span = outcome(e, name)!.span!
  return e.program.diagnostics.filter((d) => d.span.file === span.file && d.span.start >= span.start && d.span.end <= span.end).map((d) => d.message).join("\n")
}
const typeNamed = (e: Extraction, name: string): TsirTypeDecl => {
  const decl = moduleOf(e).types.find((t) => t.name === name)
  if (decl === undefined) throw new Error(`no type ${name}`)
  return decl
}
const ref = (e: Extraction, name: string): TsirType => ({ k: "ref", decl: typeNamed(e, name).id })
const unionAt = (e: Extraction, type: TsirType | undefined): Extract<TsirTypeDecl, { readonly k: "typeofUnion" }> => {
  const decl = type?.k === "ref" ? moduleOf(e).types.find((t) => t.id === type.decl) : undefined
  if (decl?.k !== "typeofUnion") throw new Error(`no typeofUnion: ${JSON.stringify(type)}`)
  return decl
}
const relying = (e: Extraction, name: string, realm: 6 | 7) => moduleOf(e).assumptions.filter((a) => a.id.startsWith(`a:realm.${realm}.${name}.`))

const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }

describe("a union of primitive members and one record maps to a typeofUnion with a record member (T-P6-108)", () => {
  it("the record is the last member, after the `Date`, whatever the spelling's order, and the name holds the record's", async () => {
    const e = await extracted()
    const opts = ref(e, "Opts")
    expect(unionAt(e, paramsOf(e, "textFirst")[0])).toMatchObject({ name: "StringOrOpts", members: [STR, opts] })
    expect(paramsOf(e, "recordFirst")).toEqual(paramsOf(e, "textFirst"))
    expect(unionAt(e, paramsOf(e, "dated")[0])).toMatchObject({ name: "StringOrDateOrOpts", members: [STR, DATE_VALUE_TYPE, opts] })
    expect(unionAt(e, paramsOf(e, "dateOnly")[0])).toMatchObject({ name: "DateOrMutable", members: [DATE_VALUE_TYPE, ref(e, "Mutable")] })
    expect(unionAt(e, paramsOf(e, "flag")[0])).toMatchObject({ name: "BigintOrBooleanOrOpts", members: [{ k: "bigint" }, { k: "bool" }, opts] })
    // A bigint literal is a `bigint` (T-P6-323).
    expect(unionAt(e, paramsOf(e, "besideBigintLiteral")[0]).members).toEqual([{ k: "bigint" }, opts])
    expect(unionAt(e, paramsOf(e, "inline")[0]).members).toMatchObject([NUM, { k: "ref" }])
    expect(paramsOf(e, "absent")).toEqual([{ k: "option", some: paramsOf(e, "textFirst")[0], none: "null" }])
  })

  it("two records make two unions, and a name the module declares is not taken", async () => {
    const e = await extracted()
    const [x, y] = paramsOf(e, "sameKinds")
    expect(unionAt(e, x).members).toEqual([STR, ref(e, "Opts")])
    expect(unionAt(e, y).members).toEqual([STR, ref(e, "Narrower")])
    expect(unionAt(e, paramsOf(e, "takenName")[0]).name).toMatch(/^NumberOrOpts-[0-9a-f]+$/)
  })

  it("a record class of this module or of another, and a record that holds the union", async () => {
    const e = await extracted()
    const [near, far] = paramsOf(e, "classes")
    expect(unionAt(e, near)).toMatchObject({ name: "StringOrNear", members: [STR, ref(e, "Near")] })
    expect(unionAt(e, far)).toMatchObject({ name: "NumberOrFar", members: [NUM, { k: "ref", decl: `t:${DIR}/local.ts#Far` }] })
    expect(outcome(e, "mutual")).toMatchObject({ status: "extracted" })
    expect(typeNamed(e, "Even")).toMatchObject({ k: "record", fields: [{ name: "next", type: ref(e, "StringOrOdd") }] })
    expect(typeNamed(e, "StringOrOdd")).toMatchObject({ members: [STR, ref(e, "Odd")] })
  })
})

describe("the static type decides the run-time test, or the union is refused (T-P6-108)", () => {
  it("a record another member is assignable to is TSL-E103, naming both", async () => {
    const e = await extracted()
    const flowing: Readonly<Record<string, string>> = { lengthOf: "string", optionalLength: "string", fixedOf: "number", timeOf: "Date" }
    for (const [name, member] of Object.entries(flowing)) {
      expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E103"] })
      expect(messages(e, name), name).toContain(`a value of type \`${member}\` is assignable to`)
    }
    expect(outcome(e, "emptyRecord")).toMatchObject({ status: "refused", codes: ["TSL-E103"] })
  })

  it("a second object member with no tag, and an object member that is no record, are TSL-E103", async () => {
    const e = await extracted()
    for (const name of ["twoRecords", "dateTwoRecords", "besideArray", "besideMap", "besideFunction", "besideDictionary", "besideRecordMap", "besideSymbol"]) {
      expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E103"] })
    }
    expect(moduleOf(e).types.filter((t) => t.k === "record" && t.fields.some((f) => f.name === "undone"))).toEqual([])
  })

  it("a refused record keeps its own code; a literal beside the record is a member (T-P6-109)", async () => {
    const e = await extracted()
    for (const name of ["besideLiteral", "besideNumberLiteral"]) expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
    expect(outcome(e, "besideBroken")).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
    expect(outcome(e, "besideCallable")).toMatchObject({ status: "refused", codes: ["TSL-E230"] })
    // A record refused once it is declared takes the union, and the alias of it, with it.
    const typeOutcome = (name: string) => e.outcomes.find((o) => o.decl.endsWith(`${INPUT}#${name}`))
    expect(typeOutcome("Loop")).toMatchObject({ status: "refused" })
    expect(typeOutcome("TextOrLoop")).toMatchObject({ status: "refused", codes: typeOutcome("Loop")!.codes })
    expect(moduleOf(e).types.some((t) => t.name === "StringOrLoop")).toBe(false)
  })

  it("a flow into the record member of a value that is no object record is TSL-E305, naming its kind", async () => {
    const e = await extracted()
    const kinds: Readonly<Record<string, string>> = { intoRecord: "an array", functionInto: "a function", stringInto: "a string", dateInto: "an opaque value", elementsInto: "an array", arrayBesideDate: "an array", unionInto: "a string", unionIntoRecord: "a string", arrayBelow: "an array", arrayBelowUnion: "an array", castToTagged: "a string" }
    for (const [name, kind] of Object.entries(kinds)) {
      expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
      expect(messages(e, name), name).toContain(`the value there is ${kind}`)
    }
    expect(messages(e, "elementsInto")).toContain("at `[]`")
    // A record of another declaration at the record member is judged field by field.
    for (const name of ["arrayBelow", "arrayBelowUnion"]) expect(messages(e, name), name).toContain("at `l`")
    // A value of any type handed to a callback whose parameter is such a union could land at the record.
    expect(outcome(e, "replaced")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    // The union's own record is taken out of it by a cast alone, an ASSUMED projection.
    expect(outcome(e, "castOut")).toMatchObject({ status: "extracted" })
    expect(outcome(e, "castIn")).toMatchObject({ status: "refused", codes: ["TSL-E101"] })
  })

  it("a wider conversion into the record member is R-Exact's: refused for a value from elsewhere, admitted for a literal", async () => {
    const e = await extracted()
    for (const name of ["widened", "widenedUnion", "freshOrGiven", "textOrGiven"]) {
      expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
      expect(messages(e, name), name).toContain("reads `size`")
    }
    for (const name of ["fresh", "narrowedRecord", "emptyLiteral"]) expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
    for (const name of ["classInto", "classUnionInto", "classesInto", "classUnionsInto"]) {
      expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
      expect(messages(e, name), name).toMatch(/with its own property `more` (?:\(at `[^`]*` of the value\) )?flows to the class type Near/)
    }
  })
})

describe("each test of such a union relies on realm assumption 6, located (T-P6-108)", () => {
  it("`typeof`, `instanceof Date` (which relies on the seventh too) and `Array.isArray`, in source order", async () => {
    const e = await extracted()
    const three = relying(e, "threeTests", 6)
    expect(three.map((a) => a.id)).toEqual(["a:realm.6.threeTests.1", "a:realm.6.threeTests.2", "a:realm.6.threeTests.3"])
    expect(three[0]!.note).toContain("`typeof` is decided by the static type, so a value typed `Date` is an object, never an array or a function that was given its members")
    expect(three[1]!.note).toContain("`typeof` is decided by the static type, so a value typed `Opts` is an object record, never an array, a function, a `Date` or a primitive that holds its fields")
    expect(three[2]!.note).toContain("`instanceof Date` is decided by the static type")
    expect(relying(e, "threeTests", 7).map((a) => a.span)).toEqual([three[2]!.span])
    expect(relying(e, "absent", 6)).toMatchObject([{ note: expect.stringContaining("`Array.isArray` is decided") }])
    expect(e.realmReliances.filter((r) => r.decl === `v:${INPUT}#threeTests` && r.assumption === "a:realm.6").map((r) => r.id)).toEqual(three.map((a) => a.id))
  })

  it("a caller relies on it through its callee; a test for truthiness, `undefined` or one primitive and the tests of other unions do not", async () => {
    const e = await extracted()
    expect(relying(e, "callsOne", 6)).toMatchObject([{ note: expect.stringContaining(`through v:${INPUT}#absent`) }])
    for (const name of ["noTest", "isAbsent", "plainTests", "textFirst", "recordFirst", "inline"]) expect(relying(e, name, 6), name).toEqual([])
  })
})

describe("what the union does not admit (T-P6-108)", () => {
  it("identity, string conversion, a relational operator, an unnarrowed read, `instanceof` with no `Date` member", async () => {
    const e = await extracted()
    const refused: Readonly<Record<string, string>> = { same: "TSL-E303", shown: "TSL-E219", less: "TSL-E212", member: "TSL-E304", asKey: "TSL-E304", notADate: "TSL-E213", sharedRead: "TSL-E214" }
    for (const [name, code] of Object.entries(refused)) expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: [code] })
  })

  it("a write to the record through the union, through an alias of it, or behind it, is never a write to a copy", async () => {
    const e = await extracted()
    for (const name of ["setField", "setAlias", "setLocal"]) expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E314"] })
  })

  it("a union whose record holds an `unknown` value holds it too: a constant of it, and an uninspected use of the value, are TSL-E101", async () => {
    const e = await extracted()
    expect(outcome(e, "bagText")).toMatchObject({ status: "extracted" })
    for (const name of ["LOADED_BAG", "bagValue", "bagSet"]) expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E101"] })
  })
})
