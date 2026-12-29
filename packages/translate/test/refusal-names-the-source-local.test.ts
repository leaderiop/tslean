import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { inSource } from "../src/refusal.ts"
import { translate } from "../src/translation.ts"
import { MODULE, NUM, NUMS, REL, VOID, attempt, call, counterOf, COUNTER, e, fn, let_, lit, local, respelled, ret, run, when } from "./support/backward-module.ts"
import { translateOne } from "./support/translate-one.ts"

/** T-P6-252: a refusal names a local as the source spells it.
 *
 * A declaration is emitted from a function whose local ids were chosen for Lean: a local spelled like a word of the emitter
 * is `l:some#0` there, and one that shadows another is `l:x#2`. Some refusals printed that id, which the source does not contain. */

const detailIn = (mod: TsirModule, name: string): string => {
  const outcome = translate([mod]).declarations.get(`v:${REL}#${name}`)
  return outcome?.status === "refused" ? `${outcome.code}: ${outcome.detail}` : `${outcome?.status}`
}
/** The refusal of a function of `body`, added to the backward-mode module. */
const detailOf = (body: readonly TsirStmt[], params: Parameters<typeof fn>[1] = []): string =>
  detailIn({ ...MODULE, functions: [...MODULE.functions, fn("probed", params, NUM, body)] }, "probed")

/** The refusal of one expression, in a function of `params`. */
const refusalOf = (expr: TsirExpr, params: Readonly<Record<string, TsirType>>): string => {
  const { outcome } = translateOne({ expr }, { params })
  return outcome.status === "refused" ? `${outcome.code}: ${outcome.detail}` : outcome.status
}

/** The text of an id, in a message. */
const ID = /l:|\w#\d/

describe("a local spelled like a word of the emitter", () => {
  const renamed = respelled({ c: "some" })

  it("a `try` that assigns it (TSL-E505)", () => {
    expect(detailIn(renamed, "useTry")).toMatch(/^TSL-E505: the `try` statement assigns `some`, declared outside it, and calls/)
  })

  it("a parameter that is written (TSL-E501): not uniquely owned, escaping, passed on", () => {
    expect(detailIn(renamed, "bumpShared")).toMatch(/^TSL-E501: writes its parameter `some`, which is not proven uniquely owned/)
    expect(detailIn(renamed, "bumpEscaping")).toMatch(/^TSL-E501: writes its parameter `some`, which escapes/)
    expect(detailIn(renamed, "passThrough")).toMatch(/^TSL-E501: passes its parameter `some` at a mutated position/)
  })

  it("a call in a lambda that writes back to it (TSL-E500)", () => {
    const written = renamed.functions.map((f) => detailIn(renamed, f.name)).flatMap((d) => /^TSL-E500: .* inside a lambda writes back to (\S+),/.exec(d)?.[1] ?? [])
    expect(written).toEqual(["`some`", "`x`"])
  })

  it("no refusal of the backward-mode module contains an id, whatever its locals are spelled like", () => {
    const words = respelled({ c: "some", o: "none", a: "pure", b: "throwJs" })
    const details = words.functions.map((f) => detailIn(words, f.name)).filter((d) => d.startsWith("TSL-"))
    expect(details.length).toBeGreaterThan(5)
    expect(details.filter((d) => ID.test(d.replace(/v:\S+/g, "")))).toEqual([])
  })

  const fnOf = (...params: TsirType[]): TsirType => ({ k: "fn", params, result: NUM, throws: null }) as TsirType

  it("a call that omits an argument", () => {
    expect(refusalOf(call("some", [], NUM, "l:"), { some: fnOf(NUM, NUM) })).toMatch(/^TSL-E500: the call of `some` omits its parameter 1 of 2/)
  })

  it("a call whose arguments have no place", () => {
    const span = { file: "input.ts", start: 10, end: 20, line: 1, column: 1 }
    const spread = { ...e("array", NUMS, { items: [{ k: "spread", value: local("ys", NUMS) }] }), span }
    const callee = { k: "fn", params: [NUM, NUMS], rest: true, result: NUM, throws: null } as TsirType
    expect(refusalOf({ ...call("some", [spread], NUM, "l:"), span }, { some: callee, ys: NUMS })).toMatch(/^TSL-E500: the call of `some` has no emission: a type predicate/)
  })

  it("a call of an `unknown` value", () => {
    expect(refusalOf(call("some", [], NUM, "l:"), { some: UNKNOWN_TYPE })).toMatch(/^TSL-E500: a call of `some`, which holds an `unknown` value/)
  })

  it("an update in place that is no rebinding", () => {
    const push = e("extCall", NUM, { ext: "x:es/Array#prototype.push", receiver: local("some", NUMS), args: [lit(1)] })
    expect(refusalOf(push, { some: NUMS })).toMatch(/^TSL-E500: `Array#push` updates the local `some` in place/)
  })
})

describe("a local that shadows another", () => {
  const inner = (body: readonly TsirStmt[]): TsirStmt => when(lit(true), [let_("x#2", COUNTER, counterOf(1)), ...body])
  const thrower = (name: string): TsirStmt => run(call("bumpThenThrow", [local(name, COUNTER)], VOID))

  it("is named without its number", () => {
    const body = [let_("x", NUM, lit(1)), inner([attempt([thrower("x#2")], "e", [])]), ret(lit(1))]
    expect(detailOf(body)).toMatch(/^TSL-E505: the `try` statement assigns `x`, declared outside it/)
  })

  it("is named once with the one it shadows, and beside a third", () => {
    const body = [let_("x", COUNTER, counterOf(1)), let_("y", COUNTER, counterOf(1)), inner([attempt([thrower("x"), thrower("x#2"), thrower("y")], "e", [])]), ret(lit(1))]
    expect(detailOf(body)).toMatch(/^TSL-E505: the `try` statement assigns `x`, `y`, declared outside it/)
  })
})

it("the helper: a local without its prefix and number, a declaration by its name, each spelling once", () => {
  expect(inSource(["l:x"])).toBe("`x`")
  expect(inSource(["l:some#0", "l:x#2", "l:x", "l:y#12", `v:${REL}#bump`])).toBe("`some`, `x`, `y`, `bump`")
})
