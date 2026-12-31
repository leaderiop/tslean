import { describe, expect, it } from "vitest"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-426: the operand of a spread is demanded at the type of what it spreads into, and each element it gives lands there.
 * `packages/translate/test/operand-of-a-spread.test.ts` runs what is admitted. */

const DIR = "packages/translate/test/fixtures/operand-of-a-spread"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
/** The refused functions: the code, and a part of the message. */
const REFUSED: Readonly<Record<string, readonly [string, string]>> = {
  listAtRecord: ["TSL-E305", "structural flow of an array expression into [string, Len][] at `[].[]`: the value there is an array"],
  textAtRecord: ["TSL-E305", "structural flow of l:s into Len[] at `[]`: the value there is a string"],
  setAtRecord: ["TSL-E305", "structural flow of l:s into Len[] at `[]`: the value there is a string"],
  mapAtRecord: ["TSL-E305", "structural flow of an array expression into [string, Len] at `[]`: the value there is an array"],
  // Only the rule for the positions of a tuple finds it: a dictionary type names no field `a`.
  recordInTuple: ["TSL-E305", "into its parameter type Len at `[].[].a`: the value there is an array"],
  excessInMap: ["TSL-E305", "to [string, B][] reads `[].[].more`"],
  setOrNoneAtRecord: ["TSL-E305", "structural flow of l:s into Len[] at `[]`: the value there is a string"],
  excessInMapOrNone: ["TSL-E305", "widening of l:m to [string, B][] reads `[].[].more`"],
  excessInListOrNone: ["TSL-E305", "widening of l:m to B[] reads `[].more`"],
  excessInList: ["TSL-E305", "to B[] reads `[].more`"],
  excessInArgument: ["TSL-E305", "widening of l:m to [string, B][] reads `[].[].more`"],
  inheritedInArgument: ["TSL-E305", "widening of l:m to [string, I][] reads `[].[].inner`, which the record of the value's class does not hold"],
  mapAtMap: ["TSL-E305", "structural flow of l:m into Map<string, Len> at `(value)`"],
  excessKey: ["TSL-E305", "reflective operation on l:r"],
  atTuple: ["TSL-E116", "`never` is unresolvable"],
  noPlace: ["TSL-E116", "`never` is unresolvable"],
  tupleArgument: ["TSL-E214", "this call takes a fixed number of arguments"],
  restOfTuple: ["TSL-E214", "a spread argument of lengths that is not an array, a Set, a Map or a string"],
}

describe("the operand of a spread (T-P6-426)", () => {
  const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))

  it.each(Object.entries(REFUSED))("%s is refused", async (name, [code, message]) => {
    const { program, outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#${name}`)!.codes).toEqual([code])
    expect(program.diagnostics.filter((d) => d.code === code && d.message.includes(message)), message).not.toEqual([])
  })

  it("a tuple that no spread takes keeps its type, also where a list is demanded", async () => {
    const { program } = await extracted()
    const module = program.modules.find((m) => m.path === `${DIR}/refused.ts`)!
    expect(module.functions.find((f) => f.name === "asConst")!.body).toMatchObject([{ k: "return", value: { arg: { k: "array", type: { k: "tuple" } } } }])
  })

  it("a literal at a union with one list among its kinds is that list", async () => {
    const { program } = await extracted()
    const module = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    const [first] = module.functions.find((f) => f.name === "atUnion")!.body
    expect(first).toMatchObject({ k: "let", init: { items: [{ k: "spread", value: { type: { k: "array", elem: { k: "str" } } } }, { k: "spread" }] } })
  })

  it("an operand at an optional list is a list", async () => {
    const { program } = await extracted()
    const module = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    expect(module.functions.find((f) => f.name === "atNullable")!.body[1]).toMatchObject({ k: "let", init: { arg: { items: [{ k: "spread", value: { type: { k: "array" } } }] } } })
  })

  it("nothing else is refused", async () => {
    const { outcomes } = await extracted()
    expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl).sort()).toEqual(Object.keys(REFUSED).map((name) => `v:${DIR}/refused.ts#${name}`).sort())
  })
})
