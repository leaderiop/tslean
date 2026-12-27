import path from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { span, syntheticProgram } from "../../tsir/test/support/positions.ts"
import { programThrowContext } from "../src/effects.ts"
import { extractProgram } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import * as fixture from "./fixtures/built-ins-that-cannot-throw/input.ts"

/** T-P6-322: the front end reads what a built-in can throw from its catalogue row. A built-in that throws nothing on its
 * operands is no thrown type beside a `throw` (TSL-E240) and no unknown inside a `try` (TSL-E239); one that throws a named
 * error throws that error; one that runs user code, or has no row, can still throw anything. */

const REPO = path.resolve(import.meta.dirname, "../../..")
const extraction = memoInTests(() => extractProgram("packages/front/test/fixtures/built-ins-that-cannot-throw/tsconfig.json", { repoRoot: REPO }))
const fnOf = async (name: string) => (await extraction()).program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
const lib = (name: string) => ({ k: "opaque", origin: { k: "lib", name } })

type Name = keyof typeof fixture

const NOTHING: readonly Name[] = ["fixedInTry", "fixedInFinally", "paddedInTry"]
const OWN_THROW: readonly Name[] = [
  "fixedBesideThrow", "digitsByConst", "repeated", "hexadecimal", "joined", "upper", "normalized", "compared", "foundIndex",
  "callbackThrows", "callbackInTry",
]

/** Each takes the value 200, 1 or "x" at a type that says another one, or makes a text that is too long: Node throws. */
const CLAIMED: Readonly<Partial<Record<Name, () => string>>> = {
  digitsByPredicate: () => fixture.digitsByPredicate(1.5),
  digitsByAssertion: () => fixture.digitsByAssertion(1.5),
  digitsByCast: () => fixture.digitsByCast(1.5),
  digitsByParameter: () => fixture.digitsByParameter(1.5, 200 as 2),
  digitsByField: () => fixture.digitsByField(1.5, { digits: 200 as 2 }),
  digitsByResult: () => fixture.digitsByResult(1.5),
  digitsByAbsence: () => fixture.digitsByAbsence(1.5, 200),
  formByPredicate: () => fixture.formByPredicate("a", "x"),
  letterByPredicate: () => fixture.letterByPredicate(-1),
  digitsByWrite: () => fixture.digitsByWrite(1.5, true),
  paddedTooLong: fixture.paddedTooLong,
  repeatedTooLong: fixture.repeatedTooLong,
}

describe("what a built-in without a model can throw (T-P6-322)", () => {
  it.each(NOTHING)("%s throws nothing", async (name) => {
    expect(await fnOf(name), name).toMatchObject({ throws: null, effects: { throws: false } })
  })

  it.each(OWN_THROW)("%s throws the program's own error only", async (name) => {
    expect(await fnOf(name), name).toMatchObject({ throws: lib("es/Error"), effects: { throws: true } })
  })

  it.each(Object.entries(CLAIMED))("%s can throw a RangeError, and Node throws it", async (name, run) => {
    expect(await fnOf(name), name).toMatchObject({ throws: lib("es/RangeError"), effects: { throws: true } })
    expect(run()).toBe("RangeError")
  })

  it.each([
    ["fixedTooLong", "es/RangeError"],
    ["fixedAnyDigits", "es/RangeError"],
    ["reducedInTry", "es/TypeError"],
    ["parsed", "es/SyntaxError"],
    // Two errors of the library, no thrown type of the program: one value of unknown type, as before, and a known set for the `catch`.
    ["twoOwnErrors", "unknown"],
    ["twoOwnErrorsInTry", "unknown"],
    // Only a `finally` binds nothing, so an unknown error passes through it.
    ["localeInFinally", "unknown"],
  ] as const)("%s throws %s", async (name, thrown) => {
    expect(await fnOf(name), name).toMatchObject({ throws: lib(thrown), effects: { throws: true } })
  })

  it.each([
    // The digits may be out of range: a RangeError beside the program's Error is a second type.
    ["fixedAnyDigitsBesideThrow", "TSL-E240", "the built-in's own RangeError"],
    ["fixedTooLongBesideThrow", "TSL-E240", "the built-in's own RangeError"],
    ["digitsByCastBesideThrow", "TSL-E240", "the built-in's own RangeError"],
    ["paddedTooLongBesideThrow", "TSL-E240", "the built-in's own RangeError"],
    // The callback's throw is counted, whatever the member throws by itself.
    ["callbackThrowsAnother", "TSL-E240", "an error built by `new Error(...)`"],
    // A locale decides at run time, and an element's own `toString` runs.
    ["localeBesideThrow", "TSL-E240", "an unknown value"],
    ["joinedRecords", "TSL-E240", "an unknown value"],
    ["localeInTry", "TSL-E239", "every thrown type is known"],
  ] as const)("%s stays refused %s", async (name, code, text) => {
    expect(await fnOf(name)).toBeUndefined()
    const found = (await extraction()).program.diagnostics.filter((d) => new RegExp(`\\b${name}\\b`).test(d.message))
    expect(found.map((d) => d.code)).toEqual([code])
    expect(found[0]!.message).toContain(text)
  })

  it("Node: the accepted calls throw nothing, the named errors are the ones thrown", async () => {
    const samples = [0, 1.5, 1e21, Number.NaN, Number.POSITIVE_INFINITY]
    for (const n of samples) {
      expect(fixture.fixedInTry(n)).toBe(n.toFixed(2))
      expect(fixture.fixedInFinally(n)).toBe(n.toFixed())
      expect(fixture.fixedBesideThrow(n)).toBe(n.toFixed(2))
      expect(fixture.digitsByConst(n)).toBe(n.toFixed(2).repeat(4))
      expect(fixture.hexadecimal(n)).toBe(n.toString(16))
    }
    for (const f of [fixture.fixedBesideThrow, fixture.hexadecimal]) expect(() => f(-1)).toThrow(new Error("negative"))
    expect([fixture.repeated("ab"), fixture.upper("a"), fixture.normalized("a"), fixture.compared("a", "a"), fixture.joined([1, 2]), fixture.foundIndex([1, 2])]).toEqual(["ababab", "000A", "a", 0, "1-2", 1])
    expect(() => (1).toFixed(101)).toThrow(RangeError)
    expect(fixture.fixedTooLong()).toBe("RangeError")
    expect([fixture.fixedAnyDigits(1, 2), fixture.fixedAnyDigits(1, -1)]).toEqual(["1.00", "RangeError"])
    expect(() => ([] as number[]).reduce((a, b) => a + b)).toThrow(TypeError)
    expect([fixture.reducedInTry([1, 2]), fixture.reducedInTry([])]).toEqual([3, -1])
    expect(() => fixture.twoOwnErrors([], 2)).toThrow(TypeError)
    expect(() => fixture.twoOwnErrors([1], 101)).toThrow(RangeError)
    expect([fixture.callbackInTry([0, 2]), fixture.callbackInTry([0, -2])]).toEqual([1, -2])
    expect(() => fixture.callbackThrows([-1])).toThrow(new Error("negative"))
    // What stays refused does throw another value.
    expect(() => fixture.fixedTooLongBesideThrow(1)).toThrow(RangeError)
    expect(() => fixture.localeBesideThrow(1, "not a locale!")).toThrow(RangeError)
  })

  it("a write that TSL-E313 refuses may meet a frozen value, in a function and in a constant", () => {
    const num: TsirType = { k: "num" }
    const list: TsirExpr = { k: "var", ref: "v:input.ts#shared" as never, type: { k: "array", elem: num, readonly: false }, span }
    const push = (): TsirExpr => ({ k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver: list, args: [], type: num, span })
    const [inBody, inConstant, elsewhere] = [push(), push(), push()]
    const program = syntheticProgram([{ name: "f", body: [{ k: "expr", expr: inBody }] }])
    const [module] = program.modules
    const context = programThrowContext({ ...program, modules: [{ ...module!, constants: [{ id: "v:input.ts#c" as never, name: "c", exported: false, value: inConstant, type: num, span }] as never }] })
    expect([inBody, inConstant, elsewhere].map(context.writable)).toEqual([false, false, true])
  })

  it("a name read in a function and one read in a constant have what the constant they name was given", () => {
    const num: TsirType = { k: "num" }
    const digits = (): Extract<TsirExpr, { k: "var" }> => ({ k: "var", ref: "v:input.ts#DIGITS" as never, type: num, span })
    const [inBody, inConstant] = [digits(), digits()]
    const two: TsirExpr = { k: "lit", value: 2, type: num, span }
    const constant = (name: string, value: TsirExpr) => ({ id: `v:input.ts#${name}`, name, exported: false, value, type: num, span })
    const program = syntheticProgram([{ name: "f", body: [{ k: "expr", expr: inBody }] }])
    const [module] = program.modules
    const context = programThrowContext({ ...program, modules: [{ ...module!, constants: [constant("DIGITS", two), constant("OTHER", inConstant)] as never }] })
    expect([inBody, inConstant].map(context.initialiser)).toEqual([two, two])
  })

  it("a refusal of another rule is not touched: the texts of a date have no model", async () => {
    for (const name of ["utcText", "isoInTry", "isoAlone"] as const) expect(await fnOf(name), name).toBeUndefined()
    expect((await extraction()).program.diagnostics.filter((d) => /Date#to(UTC|ISO)String/.test(d.message)).map((d) => d.code)).toEqual(["TSL-E214", "TSL-E214", "TSL-E214"])
  })
})
