import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { holdsOpenRecord } from "../src/ownership/exact.ts"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-160: records with no tag (tempo's `FormatStyleObj`), told apart by the presence of their fields, are one open record
 * (`exact: false`) of every member's fields, instead of TSL-E103. What the record does not say stays refused: a field some
 * member leaves out is never read at the type another member gives it. The Node agreement is
 * `packages/translate/test/untagged-record-union.test.ts`. */

const DIR = "packages/front/test/fixtures/untagged-record-union"
const INPUT = `${DIR}/input.ts`
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
type Extraction = Awaited<ReturnType<typeof extracted>>

const outcome = (e: Extraction, name: string) => e.outcomes.find((o) => /^[vt]:/.test(o.decl) && o.decl.endsWith(`:${INPUT}#${name}`))
const moduleOf = (e: Extraction): TsirModule => e.program.modules.find((m) => m.path === INPUT)!
const paramOf = (e: Extraction, name: string): TsirType => {
  const fn = moduleOf(e).functions.find((f) => f.name === name)
  if (fn === undefined) throw new Error(`no function ${name}: ${JSON.stringify(outcome(e, name))}`)
  return fn.params[0]!.type
}
const messages = (e: Extraction, name: string): string => {
  const span = outcome(e, name)!.span!
  return e.program.diagnostics.filter((d) => d.span.file === span.file && d.span.start >= span.start && d.span.end <= span.end).map((d) => d.message).join("\n")
}
const declOf = (e: Extraction, type: TsirType): TsirTypeDecl | undefined => (type.k === "ref" ? moduleOf(e).types.find((t) => t.id === type.decl) : undefined)
/** The record at a parameter, or the record member of the union there: its fields (`?` when optional) and its exactness. */
const recordAt = (e: Extraction, type: TsirType): { readonly fields: Readonly<Record<string, TsirType>>; readonly exact: boolean } => {
  const decl = declOf(e, type)
  if (decl?.k === "typeofUnion") return recordAt(e, decl.members.at(-1)!)
  if (decl?.k !== "record") throw new Error(`no record: ${JSON.stringify(type)}`)
  return { fields: Object.fromEntries(decl.fields.map((f) => [`${f.name}${f.optional ? "?" : ""}`, f.type])), exact: decl.exact }
}
const refused = (e: Extraction, names: readonly string[], code: string): void => {
  for (const name of names) expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: [code] })
}

const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }

describe("records with no tag map to one open record (T-P6-160)", () => {
  it("every member's fields, each optional unless every member requires it, in name order", async () => {
    const e = await extracted()
    const { fields, exact } = recordAt(e, paramOf(e, "alone"))
    expect(Object.keys(fields)).toEqual(["date?", "time?"])
    // A reference in an optional field is an option, as in any record.
    expect(Object.values(fields).map((t) => t.k === "option" && t.none === "undef" && declOf(e, t.some)?.k)).toEqual(["enum", "enum"])
    expect(exact).toBe(false)
    const common = recordAt(e, paramOf(e, "common")).fields
    expect(Object.keys(common)).toEqual(["a?", "b?", "o?", "v"])
    expect(common).toMatchObject({ "a?": { k: "option", none: "undef" }, "b?": STR, "o?": NUM, v: STR })
    expect(recordAt(e, paramOf(e, "optionalOther")).fields).toEqual({ "a?": STR, "b?": STR })
    expect(recordAt(e, paramOf(e, "sameTag")).fields).toEqual({ "a?": STR, "b?": STR, kind: { k: "lit", value: "k" } })
    expect(recordAt(e, paramOf(e, "nilEverywhere")).fields).toMatchObject({ n: { k: "option", some: STR, none: "null" } })
  })

  it("the order of the members does not matter, and a record of the same fields is another declaration", async () => {
    const e = await extracted()
    expect(paramOf(e, "again")).toEqual(paramOf(e, "alone"))
    expect(recordAt(e, paramOf(e, "exactTwin"))).toEqual({ fields: recordAt(e, paramOf(e, "alone")).fields, exact: true })
  })

  it("a record that holds the union refers back to itself; an alias that names itself is refused TSL-E118", async () => {
    const e = await extracted()
    const next = recordAt(e, paramOf(e, "recursive")).fields["next"]!
    expect(recordAt(e, next)).toEqual({ fields: { "leaf?": STR, "sub?": { k: "option", some: paramOf(e, "recursive"), none: "undef" } }, exact: false })
    refused(e, ["Loop"], "TSL-E118")
  })

  it("an expression that builds a value has the type its context demands only where the checker infers an open record", async () => {
    const e = await extracted()
    const returned = (name: string): TsirType | undefined => {
      const last = moduleOf(e).functions.find((f) => f.name === name)?.body.at(-1)
      return last?.k === "return" ? last.value?.type : undefined
    }
    expect(declOf(e, returned("ownType")!)).toMatchObject({ k: "enum", members: ["a", "b"] })
    expect(recordAt(e, returned("mergedAsUnknown")!)).toEqual({ fields: { "a?": STR, "b?": STR }, exact: false })
  })

  it("the record is located at the earliest type that maps to it", async () => {
    const e = await extracted()
    const open = moduleOf(e).types.filter((t) => t.k === "record" && !t.exact)
    expect(open.length).toBeGreaterThan(5)
    for (const decl of open) expect(decl.span, decl.name).toBeDefined()
    // `string | Date | { a: string } | { b: string }`, mapped for the constant's name: the first type with that record.
    const { start, end } = open.find((t) => t.name.startsWith("UntaggedAB-"))!.span!
    expect(readFileSync(`${ROOT}/${INPUT}`, "utf8").slice(start, end)).toBe("besideText")
  })

  it("beside primitives and a `Date` they are the record member of the sum", async () => {
    const e = await extracted()
    const beside = declOf(e, paramOf(e, "beside"))
    expect(beside).toMatchObject({ k: "typeofUnion", members: [STR, paramOf(e, "alone")] })
    const text = declOf(e, paramOf(e, "besideText"))
    expect(text?.k === "typeofUnion" && text.members.length).toBe(3)
    expect(recordAt(e, paramOf(e, "besideText")).fields).toEqual({ "a?": STR, "b?": STR })
  })
})

describe("what stays refused (T-P6-160)", () => {
  it("members no field tells apart: TSL-E103, naming them", async () => {
    const e = await extracted()
    refused(e, ["bothOptional", "sameKeys", "thirdPair"], "TSL-E103")
    expect(messages(e, "sameKeys")).toContain("no field tells `{ a: number; }` and `{ a: string; }` apart")
    expect(messages(e, "thirdPair")).toContain("no field tells `{ a: string; c?: string; }` and `{ a: string; }` apart")
  })

  it("a field with two types or two optionalities, and one that admits a nil where a member leaves it out: TSL-E103", async () => {
    const e = await extracted()
    refused(e, ["twoTypes", "twoOptionalities", "nilInOne", "undefInOne", "unknownInOne"], "TSL-E103")
    for (const name of ["twoTypes", "twoOptionalities"]) expect(messages(e, name), name).toContain("the members declare the field `v`")
    for (const name of ["nilInOne", "undefInOne", "unknownInOne"]) expect(messages(e, name), name).toContain("the field `a`, which a member leaves out")
  })

  it("a member that is no plain record, alone (TSL-E103) or beside a primitive", async () => {
    const e = await extracted()
    refused(e, ["besideClass", "besideMap", "besideList"], "TSL-E103")
    expect(messages(e, "besideClass")).toContain("`Cell` is a class")
    expect(messages(e, "besideMap")).toContain("is no record")
    refused(e, ["besideTagged"], "TSL-E117")
    refused(e, ["textFlows"], "TSL-E103")
    expect(messages(e, "textFlows")).toContain("a value of type `string` is assignable to `{ readonly length: number; }`")
  })

  it("a member or a field refused for itself keeps its code", async () => {
    const e = await extracted()
    refused(e, ["badField", "SymbolUnion", "BadFieldUnion"], "TSL-E102")
    refused(e, ["LoneNameUnion"], "TSL-E100")
    refused(e, ["inheritedName", "AccessorUnion"], "TSL-E310")
    expect(messages(e, "inheritedName")).toContain("`Object.prototype` has a member of that name")
  })

  it("a field a member leaves out, into a type that declares it: TSL-E305 at every depth", async () => {
    const e = await extracted()
    const flows = ["intoRecord", "intoList", "intoFunction", "intoVariant", "intoMember", "intoSome", "intoLibrary", "throughUnion"]
    refused(e, flows, "TSL-E305")
    for (const name of flows) expect(messages(e, name), name).toContain("a member of the value's union does not declare the field")
    for (const name of ["intoNarrower", "fromChoice", "fromExact"]) expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
  })

  it("a wider value at a member that leaves a field out: TSL-E305; at the member of every field, and a literal, none", async () => {
    const e = await extracted()
    refused(e, ["fromDate", "fromTime", "intoBeside", "intoWider"], "TSL-E305")
    expect(messages(e, "fromDate")).toContain("reads `time`, which the value's declared type does not have")
    expect(messages(e, "fromTime")).toContain("reads `date`, which the value's declared type does not have")
    for (const name of ["fromWhole", "fromLiteral"]) expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
  })

  it("a read the checker narrowed to a member, by an assignment or a predicate, is the present field of a named place (T-P6-178); elsewhere TSL-E305", async () => {
    const e = await extracted()
    for (const name of ["assigned", "parameter", "optionalParameter", "besideParameter", "fieldRead", "optionalFieldRead", "elementRead", "lambdaRead", "constantRead", "presence"]) expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
    const reads = ["indexRead", "tupleRead", "chainedField", "chainedElement"]
    refused(e, reads, "TSL-E305")
    // The receiver of a read is at the type it is declared at.
    for (const name of reads) expect(messages(e, name), name).toContain(name === "chainedField" ? "which a member of the records with no tag" : "narrower than the records with no tag it is declared at")
    expect(outcome(e, "exactRead")).toMatchObject({ status: "extracted" })
  })

  it("a generic body that reads a field a member of its instance leaves out: TSL-E305 at the instance", async () => {
    const e = await extracted()
    const instances = (name: string) => e.outcomes.filter((o) => o.decl.includes(`:${INPUT}#${name}__`))
    for (const name of ["direct", "inCallback", "ofOption"]) {
      const open = instances(name).filter((o) => o.decl.includes("Untagged"))
      expect(open, name).toMatchObject([{ status: "refused", codes: ["TSL-E305"] }])
      expect(e.program.diagnostics.some((d) => d.message.includes("the field read .a reads `a`, which a member of the records with no tag") && d.span.start >= open[0]!.span!.start && d.span.end <= open[0]!.span!.end), name).toBe(true)
    }
    refused(e, ["directAt", "inCallbackAt", "ofOptionAt"], "TSL-E217")
    for (const name of ["requiredAt", "directAtExact"]) expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
    refused(e, ["optionalInAll"], "TSL-E305")
  })

  it("a read the checker narrowed at what holds the union: TSL-E305 at every depth", async () => {
    const e = await extracted()
    const reads = ["narrowedList", "narrowedEvery", "narrowedHolder", "narrowedMap", "narrowedFunction", "narrowedTuple", "narrowedToTuple", "narrowedVariant", "narrowedUnion", "narrowedToUnion"]
    refused(e, reads, "TSL-E305")
    for (const name of reads) expect(messages(e, name), name).toContain("narrower than the records with no tag it is declared at")
    for (const name of ["byTag", "byTypeof", "byPresence", "chooseChain", "narrowedChain"]) expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
  })

  it("a field of a variant a value is rebuilt as: TSL-E305", async () => {
    const e = await extracted()
    refused(e, ["intoVariantField", "unionIntoUnion", "listAtVariantField"], "TSL-E305")
    // The literal is the variant its tag names (T-P6-263), so the value lands at the field `p` itself.
    for (const [name, path] of [["intoVariantField", "a"], ["unionIntoUnion", "p.a"]] as const) expect(messages(e, name), name).toContain(`at \`${path}\`: a member of the value's union does not declare the field`)
    expect(messages(e, "listAtVariantField")).toContain("at `p`: the value there is an array")
  })

  it("a merge cast to a record that lacks a key it writes has the merge's own refusal", async () => {
    const e = await extracted()
    refused(e, ["mergedMissingKey", "mergedOver"], "TSL-E103")
    expect(outcome(e, "mergedWithTag")).toMatchObject({ status: "extracted" })
  })

  it("a literal cast to a record that has not exactly its fields keeps its own type: TSL-E305 at the cast", async () => {
    const e = await extracted()
    refused(e, ["castMissing", "castExtra"], "TSL-E305")
    for (const name of ["castMissing", "castExtra"]) expect(messages(e, name), name).toContain("structural flow of an object expression into Held")
  })
})

describe("holdsOpenRecord (T-P6-160)", () => {
  const ref = (decl: string): TsirType => ({ k: "ref", decl }) as TsirType
  const record = (id: string, type: TsirType, exact: boolean) => ({ k: "record", id, name: id, fields: [{ name: "f", type, optional: false }], exact })
  const decls = new Map(
    [
      record("open", STR, false),
      record("exact", STR, true),
      record("self", ref("self"), true),
      record("holder", ref("open"), true),
      { k: "alias", id: "alias", name: "alias", target: ref("open") },
      { k: "union", id: "union", name: "union", tagField: "k", variants: [{ tag: "a", record: "exact" }, { tag: "b", record: "holder" }] },
      { k: "typeofUnion", id: "sum", name: "sum", members: [STR, ref("open")] },
    ].map((decl) => [decl.id, decl as unknown as TsirTypeDecl] as const),
  )
  const fn = (params: readonly TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null }) as TsirType
  const lib = (arg: TsirType): TsirType => ({ k: "lib", model: "m", args: [STR, arg] }) as unknown as TsirType

  it.each<[string, (of: TsirType) => TsirType]>([
    ["itself", (of) => of],
    ["an option", (of) => ({ k: "option", some: of, none: "undef" })],
    ["a list", (of) => ({ k: "array", elem: of, readonly: true })],
    ["a set", (of) => ({ k: "set", elem: of }) as TsirType],
    ["a tuple", (of) => ({ k: "tuple", elems: [STR, of], readonly: true })],
    ["a map", (of) => ({ k: "map", key: STR, value: of }) as TsirType],
    ["a parameter", (of) => fn([of], STR)],
    ["a result", (of) => fn([STR], of)],
    ["a library type's argument", lib],
  ])("in %s, and not when the record is exact", (_, at) => {
    expect(holdsOpenRecord(at(ref("open")), decls)).toBe(true)
    expect(holdsOpenRecord(at(ref("exact")), decls)).toBe(false)
  })

  it("through a field, an alias, a variant and a member; a record that holds itself ends", () => {
    for (const id of ["holder", "alias", "union", "sum"]) expect(holdsOpenRecord(ref(id), decls), id).toBe(true)
    expect(holdsOpenRecord(ref("self"), decls)).toBe(false)
  })
})
