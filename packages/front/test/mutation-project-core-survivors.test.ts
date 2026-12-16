import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { isFreshStorage, isUniquelyOwned, valueRoots, valueShape } from "../src/value-sources.ts"
import { span } from "../../tsir/test/support/positions.ts"

// T-P2-150 (D-20 area acceptance): the survivors of survey job T-P2-150-s2 (front at da28e5f4c3f7) that a reachable
// input tells apart. `valueShape` is one level and exhaustive over `TsirExpr["k"]`: the class of a node decides its
// sources, not its static type. A value-computing operator or a literal references no operand whatever type it carries
// (a type the mapper could only name opaquely, or the mapper's refusal deferred onto the node), and a library constant
// is a value of unknown origin even when it is a function (`Math.max` passed as a value), unlike a module-level function.

const OPAQUE: TsirType = { k: "opaque", origin: { k: "lib", name: "Unmapped" } }
const FN: TsirType = { k: "fn", params: [{ k: "num" }], result: { k: "num" }, throws: null }
const NUM: TsirType = { k: "num" }
const meta = { type: OPAQUE, span }
const operand: TsirExpr = { k: "var", ref: "l:a" as never, type: { k: "array", elem: NUM, readonly: false }, span }

const computed: readonly [string, TsirExpr][] = [
  ["lit", { k: "lit", value: null, ...meta }],
  ["num", { k: "num", op: "add" as never, args: [operand, operand], ...meta }],
  ["strConcat", { k: "strConcat", parts: [operand], ...meta }],
  ["eq", { k: "eq", strict: true, negate: false, l: operand, r: operand, ...meta }],
  ["rel", { k: "rel", op: "lt" as never, l: operand, r: operand, ...meta }],
  ["not", { k: "not", arg: operand, ...meta }],
  ["typeTest", { k: "typeTest", op: "isArray", arg: operand, value: null, ...meta }],
]

describe("valueShape: a computed value or a literal at a non-primitive type references nothing", () => {
  it.each(computed)("%s: no source, no allocation, no root", (_kind, expr) => {
    expect(valueShape(expr)).toEqual({ primitive: false, allocates: false, sources: [] })
    const roots = valueRoots(expr)
    expect([...roots.same, ...roots.part, ...roots.view, ...roots.held]).toEqual([])
    expect(roots.opaque).toBe(false)
    expect(isFreshStorage(expr)).toBe(false)
  })
})

describe("valueShape: a library constant is of unknown origin, a function value included", () => {
  it("a library constant of function type is opaque (a module-level function is not)", () => {
    const constant: TsirExpr = { k: "libConst", model: "es:Math.max" as never, type: FN, span }
    expect(valueShape(constant)).toEqual({ primitive: false, allocates: false, sources: [{ k: "opaque" }] })
    expect(valueRoots(constant).opaque).toBe(true)
    const moduleFn: TsirExpr = { k: "var", ref: "v:input.ts#f" as never, type: FN, span }
    expect(valueShape(moduleFn).sources).toEqual([])
  })

  it("a library constant of a non-function type is opaque too", () => {
    const constant: TsirExpr = { k: "libConst", model: "es:Math.PI" as never, type: OPAQUE, span }
    expect(valueShape(constant).sources).toEqual([{ k: "opaque" }])
    expect(isUniquelyOwned(constant)).toBe(false)
  })
})
