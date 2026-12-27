import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-178: `"f" in x` where `x` is records with no tag (T-P6-160) and `f` a field some members require and the others leave
 * out is the presence of the field in their open record, and a read the checker narrowed is the present field. The value may
 * hold an `f` its member does not declare, so each rests on a located reliance, except over a value built here. The Node
 * agreement is `packages/translate/test/untagged-presence-test.test.ts`. */

const DIR = "packages/front/test/fixtures/untagged-presence-test"
const INPUT = `${DIR}/input.ts`
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
type Extraction = Awaited<ReturnType<typeof extracted>>

const outcome = (e: Extraction, name: string) => e.outcomes.find((o) => o.decl === `v:${INPUT}#${name}`)
const moduleOf = (e: Extraction): TsirModule => e.program.modules.find((m) => m.path === INPUT)!
const messages = (e: Extraction, name: string): string => {
  const span = outcome(e, name)!.span!
  return e.program.diagnostics.filter((d) => d.span.start >= span.start && d.span.end <= span.end).map((d) => d.message).join("\n")
}
const refused = (e: Extraction, names: readonly string[], code: string): void => {
  for (const name of names) expect(outcome(e, name), name).toMatchObject({ status: "refused", codes: [code] })
}
const returned = (e: Extraction, name: string): TsirExpr | undefined => {
  const last = moduleOf(e).functions.find((f) => f.name === name)?.body.at(-1)
  return last?.k === "return" ? (last.value ?? undefined) : undefined
}
/** What the located realm.6 reliances of `name` say, in source order. */
const reliances = (e: Extraction, name: string): readonly string[] =>
  moduleOf(e).assumptions.filter((a) => a.id.startsWith(`a:realm.6.${name}.`)).map((a) => /holds no property of that name, own or inherited, so (its \w+)|(through)/.exec(a.note)?.slice(1).find((x) => x !== undefined) ?? a.note)

describe("`in` on records with no tag (T-P6-178)", () => {
  it("is the field of the open record compared with `undefined`", async () => {
    const e = await extracted()
    const open = moduleOf(e).functions.find((f) => f.name === "tested")!.params[0]!.type
    for (const name of ["tested", "testedByTemplate", "testedInParens"]) {
      expect(returned(e, name), name).toMatchObject({
        k: "eq", strict: true, negate: true, type: { k: "bool" },
        l: { k: "field", name: "date", optionalChain: false, obj: { k: "var", type: open }, type: { k: "option", none: "undef" } },
        r: { k: "libConst", type: { k: "undef" } },
      })
    }
  })

  it("rests on a located reliance, as does the read it narrows, and a caller through it", async () => {
    const e = await extracted()
    expect(reliances(e, "tested")).toEqual(["its presence"])
    expect(reliances(e, "branches")).toEqual(["its presence", "its value", "its value"])
    expect(reliances(e, "beside").filter((r) => r.startsWith("its"))).toEqual(["its presence", "its value"])
    expect(reliances(e, "byPredicate")).toContain("its value")
    expect(reliances(e, "element")).toEqual(["its presence", "its value"])
    expect(reliances(e, "caller")).toEqual(["through"])
    // A field every member requires is any record's: only the test relies.
    expect(reliances(e, "commonRead")).toEqual(["its presence"])
  })

  it("assumes nothing of a value built here, whose keys are all known", async () => {
    const e = await extracted()
    expect(outcome(e, "builtHere")).toMatchObject({ status: "extracted" })
    expect(reliances(e, "builtHere")).toEqual([])
  })

  it("reads the field under parentheses, through a chain whose receiver is present, and beside a field that admits `undefined`", async () => {
    const e = await extracted()
    for (const name of ["inParens", "chainOfPresent", "chained", "nilRead"]) expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
    expect(reliances(e, "nilRead")).toEqual(["its presence"])
  })

  it("a generic body whose instance is the union tests the field by a comparison with `undefined`", async () => {
    const e = await extracted()
    expect(outcome(e, "genericAt")).toMatchObject({ status: "extracted" })
    const notes = moduleOf(e).assumptions.map((a) => a.note).filter((note) => note.includes("#generic__") && note.includes("does not declare `min`"))
    expect(notes.map((note) => note.includes("its presence"))).toEqual([true, false, true])
  })

  it("the whole value is the union's where the union is asked for", async () => {
    const e = await extracted()
    for (const name of ["passedOn", "passedBeside", "passedFrom"]) expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
  })
})

describe("what stays refused (T-P6-178)", () => {
  it("a key every member requires, one optional where it is declared, one no member declares, one that is no constant string: TSL-E201", async () => {
    refused(await extracted(), ["requiredByAll", "optionalInMembers", "declaredByNone", "inherited", "computed", "numericKey"], "TSL-E201")
  })

  it("an object that is no records with no tag: TSL-E201", async () => {
    refused(await extracted(), ["closed", "tagged"], "TSL-E201")
  })

  it("a type parameter whose instance is the union: `in` is TSL-E201, a comparison of the field with another constant TSL-E305", async () => {
    const e = await extracted()
    const instance = (name: string) => e.outcomes.filter((o) => o.decl.includes(`:${INPUT}#${name}__`))
    expect(instance("genericIn")).toMatchObject([{ status: "refused", codes: ["TSL-E201"] }])
    expect(instance("compared")).toMatchObject([{ status: "refused", codes: ["TSL-E305"] }])
    refused(e, ["genericInAt", "comparedAt"], "TSL-E217")
  })

  it("the narrowed value where a member, or another union, is asked for: TSL-E305", async () => {
    const e = await extracted()
    const reads = ["passed", "returned", "destructured", "indexed", "intoOther", "chainOfAbsent"]
    refused(e, reads, "TSL-E305")
    for (const name of reads) expect(messages(e, name), name).toContain("narrower than the records with no tag it is declared at")
  })

  it("the narrowed value in an object spread, whose literal has the keys of the member only: TSL-E305", async () => {
    const e = await extracted()
    const spreads = ["spreadAssigned", "spreadNonNull", "spreadOperand"]
    refused(e, spreads, "TSL-E305")
    for (const name of spreads) expect(messages(e, name), name).toMatch(/narrower than the records with no tag it is declared at|, which the value's declared type does not have/)
    // Two members are left and the union is expected: the value is read at the union, with every key it has (T-P6-349).
    const whole = ["spreadByPredicate", "spreadAfterTest", "spreadField", "spreadBeside", "spreadInParens", "spreadNested", "spreadSatisfies", "spreadConditional"]
    // Control: the value not narrowed, and the one a cast types as the union.
    for (const name of ["spreadWhole", "spreadCast", ...whole]) expect(outcome(e, name), name).toMatchObject({ status: "extracted" })
  })

  it("a read that is not the union's field, or does not say that it is present: TSL-E305", async () => {
    refused(await extracted(), ["optionalRead", "narrowerField", "addedField"], "TSL-E305")
  })

  it("a value that may hold more than its type into the union: TSL-E305, so no test answers for it", async () => {
    refused(await extracted(), ["wide", "wider"], "TSL-E305")
  })
})
