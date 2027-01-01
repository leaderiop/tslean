import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-355 (EL-COMP-007 §6, EL-COMP-013 §3): `Array.from` reads an object by index below its `length`. An index that the type of the object does not
 * declare may be there, so the object must be exact. Whether it is written at the call or has a name makes no difference. What the accepted
 * ones answer is compared with Node in `packages/translate/test/array-like-by-name.test.ts`. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/array-like-by-name"
const FILE = `${DIR}/input.ts`

const ACCEPTED = ["viaName", "viaIndex", "viaOptional", "withoutFunction", "viaConstant", "viaResult", "viaSecondName", "viaChoice", "viaSpread", "spreadAtTheCall", "otherKeys", "oneOfTwo", "assumed", "atTheCall", "iterables", "unionExact", "unionNarrowed", "unionOfLists"]
const NOT_EXACT: readonly (readonly [name: string, value: string])[] = [
  ["viaParameter", "l:o"],
  ["viaField", "the field read .a"],
  ["hidden", "l:o"],
  ["hiddenAtTheCall", "an assumeCast expression"],
  ["cast", "l:o"],
  ["claimed", "l:o"],
  ["sometimes", "l:o"],
  ["reassigned", "l:o"],
  ["inFunction", "l:o"],
  ["viaPassedOn", `the result of v:${FILE}#passedOn`],
  ["unionParameter", "l:o"],
  ["unionParameterWith", "l:o"],
  ["unionRequired", "l:o"],
  ["unionRequiredWith", "l:o"],
  ["unionHidden", `the result of v:${FILE}#hiddenIn`],
]
const OTHER: readonly (readonly [name: string, code: string, says: string])[] = [
  ["ofList", "TSL-E305", "the value there is an array, not an object record"],
  ["unseenKey", "TSL-E214", "may read what the model drops from its operands: argument 1"],
  ["later", "TSL-E314", "`o.0` is assigned in place"],
  ["laterByOther", "TSL-E314", "`p.0` is assigned in place"],
  ["laterByAssign", "TSL-E313", "`ObjectConstructor.assign` mutates its first argument, the local `o`"],
  ["laterLength", "TSL-E314", "`o.length` is assigned in place"],
  ["whileRead", "TSL-E302", 'the lambda writes through the captured local "o"'],
  ["lengthGetter", "TSL-E214", "a `get` accessor in an object literal: write a field that holds the value, or a function"],
  ["indexGetter", "TSL-E214", "a `get` accessor in an object literal: write a field that holds the value, or a function"],
  ["prototype", "TSL-E214", "sets the prototype, it defines no property"],
]

describe("an object that Array.from reads by index (T-P6-355)", () => {
  let program!: Extraction["program"]
  let outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT))
  })
  const outcomeOf = (name: string) => {
    const o = outcomes.find((x) => x.decl === `v:${FILE}#${name}`)
    return { status: o?.status, codes: o?.codes }
  }
  /** The messages at `name`, found by the lines of its declaration. */
  const messagesOf = (name: string): readonly string[] => {
    const { start, end } = outcomes.find((x) => x.decl === `v:${FILE}#${name}`)!.span!
    return program.diagnostics.filter((d) => d.span.start >= start && d.span.end <= end).map((d) => d.message)
  }

  it.each(ACCEPTED)("%s: no index is there unseen", (name) => {
    expect(outcomeOf(name)).toEqual({ status: "extracted", codes: [] })
  })

  it.each(NOT_EXACT)("%s: an index that the type does not declare may be there, refused TSL-E305", (name, value) => {
    expect(outcomeOf(name)).toEqual({ status: "refused", codes: ["TSL-E305"] })
    expect(messagesOf(name).filter((text) => text.includes(`\`Array.from\`, which reads each index below the \`length\`, on ${value}, whose runtime key set is not provably the static type`))).toHaveLength(1)
  })

  it.each(OTHER)("%s: refused %s", (name, code, says) => {
    expect(outcomeOf(name)).toEqual({ status: "refused", codes: [code] })
    expect(messagesOf(name).filter((text) => text.includes(says))).toHaveLength(1)
  })

  it("what `//@ exact` declares is assumed, and the report says so", () => {
    expect(program.modules.flatMap((m) => m.assumptions).filter((a) => a.k === "exact").map((a) => a.id)).toEqual(["a:exact.assumed.o"])
  })

  it("every value of the fixture is in this file", () => {
    const values = outcomes.filter((o) => o.decl.startsWith(`v:${FILE}#`)).map((o) => o.decl.split("#")[1])
    expect(values.sort()).toEqual([...ACCEPTED, ...NOT_EXACT.map(([name]) => name), ...OTHER.map(([name]) => name), "THREE", "made", "isTwo", "passedOn", "textOr", "hiddenIn"].sort())
  })
})
