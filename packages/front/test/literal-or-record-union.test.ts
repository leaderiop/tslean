import { describe, expect, it } from "vitest"
import { DATE_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-109: string and number literals, with or without `string & {}`, beside one record are the sum T-P6-108 gives
 * `string | Options`, instead of TSL-E117. The member of a kind is what a union of its literals alone maps to (string
 * literals an enum, number literals `number`), so what `typeof` leaves has the member's type; `string & {}` is any string,
 * and so are the literals beside it. The Lean side and the Node agreement are
 * `packages/translate/test/literal-or-record-union.test.ts`. */

const DIR = "packages/front/test/fixtures/literal-or-record-union"
const INPUT = `${DIR}/input.ts`
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
type Extraction = Awaited<ReturnType<typeof extracted>>

const outcome = (e: Extraction, name: string) => e.outcomes.find((o) => o.decl === `v:${INPUT}#${name}`)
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
const declAt = (e: Extraction, type: TsirType): TsirTypeDecl | undefined => (type.k === "ref" ? moduleOf(e).types.find((t) => t.id === type.decl) : undefined)
/** The members of the union at a parameter, an enum by its literals and the record by its name. */
const membersOf = (e: Extraction, type: TsirType): readonly unknown[] => {
  const union = declAt(e, type)
  if (union?.k !== "typeofUnion") throw new Error(`no typeofUnion: ${JSON.stringify(type)}`)
  return union.members.map((m) => {
    const decl = declAt(e, m)
    return decl?.k === "enum" ? decl.members : decl?.k === "record" ? decl.name : m
  })
}

const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }

describe("literals beside one record map to a typeofUnion with a record member (T-P6-109)", () => {
  it("literals of one kind: string literals are their enum, number literals the number model, one literal itself", async () => {
    const e = await extracted()
    expect(membersOf(e, paramOf(e, "texts"))).toEqual([["full", "long"], "Style"])
    expect(membersOf(e, paramOf(e, "oneText"))).toEqual([{ k: "lit", value: "auto" }, "Style"])
    expect(membersOf(e, paramOf(e, "numbers"))).toEqual([NUM, "Style"])
    expect(membersOf(e, paramOf(e, "oneNumber"))).toEqual([{ k: "lit", value: 1 }, "Style"])
  })

  it("literals of two kinds, and a `Date` beside a literal", async () => {
    const e = await extracted()
    expect(membersOf(e, paramOf(e, "twoKinds"))).toEqual([["auto", "none"], NUM, "Style"])
    expect(membersOf(e, paramOf(e, "withDate"))).toEqual([{ k: "lit", value: "now" }, DATE_VALUE_TYPE, "Style"])
  })

  it("`string & {}` makes the string member any string, with or without literals beside it", async () => {
    const e = await extracted()
    for (const name of ["open", "openRecord"]) expect(membersOf(e, paramOf(e, name)), name).toEqual([STR, "Style"])
    expect(paramOf(e, "openRecord")).toEqual(paramOf(e, "open"))
    expect(paramOf(e, "openAbsent")).toEqual({ k: "option", some: paramOf(e, "open"), none: "both" })
    expect(membersOf(e, paramOf(e, "openNumbers"))).toEqual([STR, NUM, "Style"])
  })

  it("`string & {}` is `string` with no record too: alone, beside literals, beside a number", async () => {
    const e = await extracted()
    for (const name of ["openAlone", "openTexts"]) expect(paramOf(e, name), name).toEqual(STR)
    expect(membersOf(e, paramOf(e, "openAndNumber"))).toEqual([STR, NUM])
  })
})

describe("what stays refused (T-P6-109)", () => {
  it("two records with no tag (tempo's `Format`), an array beside the record, an enum, a `Map` and a function: TSL-E117", async () => {
    const e = await extracted()
    for (const name of ["twoRecords", "besideArray", "besideEnum", "besideMap", "besideFunction"]) {
      expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E117"] })
    }
  })

  it("a record a literal or `string & {}` is assignable to: TSL-E103, naming the member", async () => {
    const e = await extracted()
    const flowing: Readonly<Record<string, string>> = { textFlows: '"full"', openFlows: "string & {}", numberFlows: "1" }
    for (const [name, member] of Object.entries(flowing)) {
      expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E103"] })
      expect(messages(e, name), name).toContain(`a value of type \`${member}\` is assignable to`)
    }
  })

  it("number literals with no record, and an enum or a template literal beside `string & {}`: TSL-E103", async () => {
    const e = await extracted()
    for (const name of ["noRecord", "enumOrOpen", "templateOrOpen"]) expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E103"] })
    expect(messages(e, "noRecord")).toContain("non-string literal union has no enum form in v0")
    // Beside a record, bigint literals are a `bigint` (T-P6-323).
    expect(outcome(e, "bigints")).toMatchObject({ status: "extracted" })
  })

  it("only `string & {}` is any string: an intersection of empty records, a brand and a type parameter are not", async () => {
    const e = await extracted()
    for (const name of ["emptyRecords", "besideBrand"]) expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: ["TSL-E103"] })
    // `string & T` at an unbound `T`, whose property table is empty too.
    expect(outcome(e, "callsGeneric")).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
  })

  it("`number & {}` is `number` (T-P6-265), and `===` of the sum keeps TSL-E303", async () => {
    const e = await extracted()
    expect(outcome(e, "numberAndEmpty")).toMatchObject({ status: "extracted" })
    expect(outcome(e, "literalTest")).toMatchObject({ status: "refused", codes: ["TSL-E303"] })
  })
})
