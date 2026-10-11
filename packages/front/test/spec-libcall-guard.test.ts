import { describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { findCallRefusal } from "../src/specs.ts"
import { specsFixture } from "./support/specs-fixture.ts"

/** T-BLT-23 (C03.21, D-03): the spec side-effect-free guard (`findCallRefusal`, TSL-E214) refuses a `libCall`
 * of ANY model by kind, in every position of a spec expression. The nodes are plain data built here
 * (`lowerOpaqueCall` is the only constructor under `src/`, `opaque-call-guard.test.ts`). The `hole`
 * matrix puts a call (or a harmless literal, the control) into every expression-bearing position of every
 * `TsirExpr` kind, so a recursion arm removed from the guard fails exactly one row. */

const span = { file: "specs.ts", start: 0, end: 1, line: 1, column: 1 }
const num = { k: "num" } as const
const str = { k: "str" } as const
const bool = { k: "bool" } as const
const meta = { type: num, span }
const tsirId = (id: string): never => id as never

const lit = (value: number): TsirExpr => ({ k: "lit", value, ...meta })
const libCall = (model: `lib:${string}` | `pkg:${string}`, form: string | null = null): TsirExpr =>
  ({ k: "libCall", model, form: form as never, receiver: null, args: [], ...meta })
const MODELS: readonly TsirExpr[] = [
  libCall("lib:es", "call"),
  libCall("lib:es.Array.prototype.map"),
  libCall("pkg:effect/Effect#succeed"),
  libCall("pkg:effect/Effect#gen"),
  libCall("lib:other"),
]

/** Every expression position of the tree kinds, with `hole` the expression under test. */
const POSITIONS: ReadonlyArray<readonly [string, (hole: TsirExpr) => TsirExpr]> = [
  ["field.obj", (hole) => ({ k: "field", obj: hole, name: "f", optionalChain: false, ...meta })],
  ["index.arr", (hole) => ({ k: "index", arr: hole, index: lit(0), ...meta })],
  ["index.index", (hole) => ({ k: "index", arr: lit(0), index: hole, ...meta })],
  ["num.args[0]", (hole) => ({ k: "num", op: "add", args: [hole, lit(1)], ...meta })],
  ["num.args[1]", (hole) => ({ k: "num", op: "add", args: [lit(1), hole], ...meta })],
  ["strConcat.parts[0]", (hole) => ({ k: "strConcat", parts: [hole, lit(1)], ...meta, type: str })],
  ["strConcat.parts[1]", (hole) => ({ k: "strConcat", parts: [lit(1), hole], ...meta, type: str })],
  ["eq.l", (hole) => ({ k: "eq", strict: true, negate: false, l: hole, r: lit(1), ...meta, type: bool })],
  ["eq.r", (hole) => ({ k: "eq", strict: true, negate: false, l: lit(1), r: hole, ...meta, type: bool })],
  ["logic.l", (hole) => ({ k: "logic", op: "and", l: hole, r: lit(1), ...meta, type: bool })],
  ["logic.r", (hole) => ({ k: "logic", op: "or", l: lit(1), r: hole, ...meta, type: bool })],
  ["not.arg", (hole) => ({ k: "not", arg: hole, ...meta, type: bool })],
  ["cond.test", (hole) => ({ k: "cond", test: hole, then: lit(1), else: lit(2), ...meta })],
  ["cond.then", (hole) => ({ k: "cond", test: lit(0), then: hole, else: lit(2), ...meta })],
  ["cond.else", (hole) => ({ k: "cond", test: lit(0), then: lit(1), else: hole, ...meta })],
  ["object.fields", (hole) => ({ k: "object", decl: tsirId("T"), fields: [{ name: "a", value: hole }], ...meta })],
  ["spreadUpdate.base", (hole) => ({ k: "spreadUpdate", base: hole, fields: [], ...meta })],
  ["spreadUpdate.fields", (hole) => ({ k: "spreadUpdate", base: lit(0), fields: [{ name: "a", value: hole }], ...meta })],
  ["spreadMerge.props", (hole) => ({ k: "spreadMerge", sources: [{ k: "props", fields: [{ name: "a", value: hole }] }], ...meta })],
  ["spreadMerge.spread", (hole) => ({ k: "spreadMerge", sources: [{ k: "spread", value: hole }], ...meta })],
  ["spreadMerge.when.test", (hole) => ({ k: "spreadMerge", sources: [{ k: "when", test: hole, then: [], else: [] }], ...meta })],
  ["spreadMerge.when.then", (hole) => ({ k: "spreadMerge", sources: [{ k: "when", test: lit(0), then: [{ k: "spread", value: hole }], else: [] }], ...meta })],
  ["spreadMerge.when.else", (hole) => ({ k: "spreadMerge", sources: [{ k: "when", test: lit(0), then: [], else: [{ k: "props", fields: [{ name: "a", value: hole }] }] }], ...meta })],
  ["array.item", (hole) => ({ k: "array", items: [{ k: "item", value: hole }], ...meta })],
  ["array.spread", (hole) => ({ k: "array", items: [{ k: "spread", value: hole }], ...meta })],
  ["lambda.exprBody", (hole) => ({ k: "lambda", params: [], body: hole, captures: [], ...meta })],
  ["lambda.stmtBody", (hole) => ({ k: "lambda", params: [], body: [{ k: "return", value: hole }], captures: [], ...meta })],
  ["lambda.nestedStmt", (hole) => ({ k: "lambda", params: [], body: [{ k: "if", cond: lit(0), then: [{ k: "expr", expr: hole }], else: [] }], captures: [], ...meta })],
  ["typeTest.arg", (hole) => ({ k: "typeTest", op: "typeof", arg: hole, value: "number", ...meta, type: bool })],
  ["assumeCast.arg", (hole) => ({ k: "assumeCast", arg: hole, to: num, assumption: tsirId("A"), ...meta })],
  ["yieldStar.arg", (hole) => ({ k: "yieldStar", arg: hole, ...meta })],
  ["call.args", (hole) => ({ k: "call", callee: tsirId("f"), args: [hole], ...meta })],
  ["libCall.receiver", (hole) => ({ k: "libCall", model: "lib:es", form: null as never, receiver: hole, args: [], ...meta })],
  ["libCall.args", (hole) => ({ k: "libCall", model: "lib:es", form: null as never, receiver: null, args: [hole], ...meta })],
  ["extCall.receiver", (hole) => ({ k: "extCall", ext: tsirId("e"), receiver: hole, args: [], ...meta })],
  ["extCall.args", (hole) => ({ k: "extCall", ext: tsirId("e"), args: [hole], ...meta })],
]

describe("findCallRefusal: libCall nodes in spec expressions (T-BLT-23)", () => {
  it.each(MODELS.map((model) => [(model as { model: string }).model, model] as const))(
    "refuses a bare libCall of model %s",
    (_name, node) => {
      expect(findCallRefusal(node)).toBe("TSL-E214")
    },
  )

  it("still refuses call and extCall", () => {
    expect(findCallRefusal({ k: "call", callee: tsirId("f"), args: [], ...meta })).toBe("TSL-E214")
    expect(findCallRefusal({ k: "extCall", ext: tsirId("e"), args: [], ...meta })).toBe("TSL-E214")
    // With call-free arguments the node itself must still refuse (a guard that only looked at empty-argument
    // calls would pass the tests above).
    expect(findCallRefusal({ k: "call", callee: tsirId("f"), args: [lit(1)], ...meta })).toBe("TSL-E214")
    expect(findCallRefusal({ k: "extCall", ext: tsirId("e"), args: [lit(1)], ...meta })).toBe("TSL-E214")
    expect(findCallRefusal({ k: "libCall", model: "lib:es", form: null as never, receiver: lit(1), args: [lit(2)], ...meta })).toBe("TSL-E214")
  })

  it.each(POSITIONS.map(([name, wrap]) => [name, wrap] as const))(
    "refuses a libCall at %s and accepts the same tree with a literal there (control)",
    (_name, wrap) => {
      for (const model of MODELS) expect(findCallRefusal(wrap(model))).toBe("TSL-E214")
      // The control: a position that held a call-free expression must not be refused by the wrapper itself.
      if (!_name.startsWith("call.") && !_name.startsWith("libCall.") && !_name.startsWith("extCall.")) {
        expect(findCallRefusal(wrap(lit(7)))).toBeUndefined()
      }
    },
  )

  it("refuses a libCall nested several levels deep", () => {
    const deep = POSITIONS.reduce<TsirExpr>((inner, [, wrap]) => wrap(inner), libCall("pkg:effect/Effect#gen"))
    expect(findCallRefusal(deep)).toBe("TSL-E214")
  })

  it("accepts a libCall-free tree built through every position", () => {
    const tree = POSITIONS.filter(([name]) => !/^(call|libCall|extCall)\./.test(name)).reduce<TsirExpr>(
      (inner, [, wrap]) => wrap(inner),
      lit(1),
    )
    expect(findCallRefusal(tree)).toBeUndefined()
    expect(findCallRefusal({ k: "libConst", model: "lib:es", ...meta })).toBeUndefined()
    expect(findCallRefusal({ k: "var", ref: tsirId("x"), ...meta })).toBeUndefined()
  })

  it("refuses an unknown node kind loudly rather than skipping it", () => {
    expect(() => findCallRefusal({ k: "futureKind", ...meta } as never)).toThrow()
  })

  it("end to end: a spec that lowers to an ES libCall (Math.abs, Array.map) is refused TSL-E214 by the guard", async () => {
    const source = (annotation: string, name: string): string =>
      `${annotation}\nexport const ${name} = (n: number): number => {\n  return n\n}\n`
    await specsFixture("viaMath", ({ lowerSynthetic }) => {
      expect(lowerSynthetic("requires").refusal?.code).toBe("TSL-E214")
    }, source("//@ requires Math.abs(n) > 0", "viaMath"))
    await specsFixture("viaMap", ({ lowerSynthetic }) => {
      expect(lowerSynthetic("ensures").refusal?.code).toBe("TSL-E214")
    }, source("//@ ensures [n].map((x) => x).length > 0", "viaMap"))
    await specsFixture("clean", ({ lowerSynthetic }) => {
      expect(lowerSynthetic("requires").refusal).toBeUndefined()
    }, source("//@ requires n > 0", "clean"))
  })
})
