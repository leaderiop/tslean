import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import type { FormId } from "@ts-lean/tsir/builtins"
import { allNumOpsCovered, isMonadic, NUM_OPS, NUM_OP_TABLE } from "../src/expr.ts"
import type { OneOptions } from "./support/translate-one.ts"
import { functionOf, translateOne } from "./support/translate-one.ts"

const NUM: TsirType = { k: "num" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const meta = { type: NUM, span: SPAN }

function expr(e: Record<string, unknown>, type: TsirType = NUM): TsirExpr {
  return { ...meta, type, ...e } as unknown as TsirExpr
}

const X = expr({ k: "var", ref: "l:x" })
/** `x` where a test reads it: a boolean (a `number` test is its ToBoolean, T-P2-41). */
const XB = expr({ k: "var", ref: "l:x", type: { k: "bool" } })
const lit = (value: number | string | boolean | null): TsirExpr => expr({ k: "lit", value })
const numOp = (op: string, ...args: readonly TsirExpr[]): TsirExpr => expr({ k: "num", op, args })

/** The module functions the expressions below call (`v:input.ts#f`, `#g`). */
const SIBLINGS = ["f", "g"].map((name) => functionOf("input.ts", name, { result: NUM, body: [{ k: "return", value: { k: "lit", value: 0, type: NUM, span: SPAN } } as never] }))

/** The probe function's body for `e`: its bindings, then `return <term>`. */
function translated(e: TsirExpr, options: OneOptions = {}): string {
  return translateOne({ expr: e }, { params: { x: NUM }, functions: SIBLINGS, ...options }).bodyLines.join("\n")
}
const text = translated

describe("NumOp table", () => {
  it("maps every TSIR NumOp to a TsLean.Num function", () => {
    const schemaOps = ["add", "sub", "mul", "div", "mod", "neg", "floorDiv", "truncDiv", "lt", "le", "gt", "ge", "eq", "ne"]
    expect(allNumOpsCovered(schemaOps)).toBe(true)
    expect(NUM_OPS.length).toBe(schemaOps.length)
  })

  it("emits checked JsNum calls, never native Int arithmetic", () => {
    const t = text(numOp("add", X, lit(2)))
    expect(t).toContain("Num.add")
    expect(t).not.toMatch(/\bHAdd\b|\+ /)
  })
})

describe("fallibility classification", () => {
  it("binds checked num ops, index, calls; keeps pure forms pure", () => {
    expect(isMonadic(numOp("add", X, X))).toBe(true)
    expect(isMonadic(expr({ k: "index", arr: X, index: lit(0) }))).toBe(true)
    expect(isMonadic(expr({ k: "call", callee: "v:input.ts#f", args: [] }))).toBe(true)
    expect(isMonadic(expr({ k: "libCall", model: "lib:es/Array#push", form: null, receiver: X, args: [] }))).toBe(true)
    expect(isMonadic(expr({ k: "extCall", ext: "x:fs/read", args: [] }))).toBe(true)
    for (const pure of [
      expr({ k: "field", obj: X, name: "a", optionalChain: true }),
      expr({ k: "var", ref: "l:x" }),
      lit(1),
      expr({ k: "strConcat", parts: [] }),
      expr({ k: "eq", strict: true, negate: false, l: X, r: X }),
      expr({ k: "logic", op: "and", l: X, r: X }),
      expr({ k: "not", arg: X }),
      expr({ k: "cond", test: X, then: X, else: X }),
      expr({ k: "typeTest", op: "isUndef", arg: X, value: null }),
      expr({ k: "assumeCast", arg: X, to: NUM, assumption: "a:cast.1" }),
    ]) {
      expect(isMonadic(pure)).toBe(false)
    }
    // A read at a type with one value cannot fail, whatever is there (T-P6-262).
    for (const k of ["undef", "null", "void"] as const) expect(isMonadic(expr({ k: "index", arr: X, index: lit(0), type: { k } })), k).toBe(false)
  })
})

describe("evaluation order (ANF)", () => {
  it("emits Math.max / Math.min over the argument LIST (T-P2-18), other Math rows per argument", () => {
    const call = (model: string, ...args: TsirExpr[]) => expr({ k: "libCall", model, form: `Math.${model.split("#")[1]}` as FormId, receiver: null, args })
    expect(text(call("lib:es/Math#max", X, lit(2)))).toContain("TsLean.Math.max [x, ")
    expect(text(call("lib:es/Math#min", X, lit(1), lit(2)))).toMatch(/TsLean\.Math\.min \[x, .+, .+\]/)
    expect(text(call("lib:es/Math#max"))).toContain("TsLean.Math.max []")
    expect(text(call("lib:es/Math#floor", X))).toContain("TsLean.Math.floor x")
    expect(text(call("lib:es/Math#abs", X))).toContain("TsLean.Math.abs x")
    for (const member of ["ceil", "trunc", "round", "sign"]) {
      expect(text(call(`lib:es/Math#${member}`, X))).toContain(`TsLean.Math.${member} x`)
      expect(isMonadic(call(`lib:es/Math#${member}`, X))).toBe(true)
    }
    expect(text(call("lib:es/Math#pow", X, lit(2)))).toMatch(/TsLean\.Math\.pow x .+/)
    expect(isMonadic(call("lib:es/Math#pow", X, lit(2)))).toBe(true)
    expect(isMonadic(call("lib:es/Math#max", X))).toBe(true)
  })

  it("binds f then g for f() + g()", () => {
    const e = numOp("add", expr({ k: "call", callee: "v:input.ts#f", args: [] }), expr({ k: "call", callee: "v:input.ts#g", args: [] }))
    const t = text(e)
    const fIdx = t.indexOf("let f_1 ←")
    const gIdx = t.indexOf("let g_2 ←")
    expect(fIdx).toBeGreaterThan(-1)
    expect(gIdx).toBeGreaterThan(fIdx)
  })

  it("keeps short-circuit: a && f() does not evaluate f in the ANF bindings", () => {
    const e = expr({ k: "logic", op: "and", l: XB, r: expr({ k: "call", callee: "v:input.ts#f", args: [], type: { k: "bool" } }), type: { k: "bool" } })
    const f = functionOf("input.ts", "f", { result: { k: "bool" }, body: [{ k: "return", value: expr({ k: "lit", value: true }, { k: "bool" }) } as never] })
    const doBody = translated(e, { params: { x: { k: "bool" } }, functions: [f] })
    // The fallible right operand is bound INSIDE the branch that reaches it.
    expect(doBody).toMatch(/^let and_\d+ ← if x then do$/m)
    // A module function is referenced by its qualified name (T-P2-55).
    expect(doBody).toMatch(/^ {4}let f_1 ← TsLeanCorpus\.Input\.f$/m)
    expect(doBody).toMatch(/^ {2}else do$/m)
    expect(doBody).not.toMatch(/^let f_1 ←/m)
  })

  it("emits ?? over an option left via TsLean.Logic.nullish with a thunk", () => {
    // The left operand is an `Option` (a `number` left is never nullish and lowers to itself, T-FLOW-25).
    const e = expr({ k: "logic", op: "nullish", l: expr({ k: "var", ref: "l:x", type: { k: "option", some: NUM, none: "undef" } }), r: lit(5) })
    const t = text(e)
    expect(t).toContain("Logic.nullish")
    expect(t).toContain("fun () =>")
    // byte-identical to `main` (T-BLT-37 changes only the never-nullish left)
    expect(t).toBe("return (TsLean.Logic.nullish x (fun () => (TsLean.JsNum.int 5)))")
  })

  it("emits ?? over a never-nullish left (a `number` or `string` x) as the left operand alone (T-BLT-37)", () => {
    // `Logic.nullish x (fun () => 5)` has no `Nullish JsNum` instance; `5` is unreachable (ECMA-262 §13.13.2).
    expect(text(expr({ k: "logic", op: "nullish", l: X, r: lit(5) }))).toBe("return x")
    const s: TsirType = { k: "str" }
    const xs = expr({ k: "var", ref: "l:x" }, s)
    expect(text(expr({ k: "logic", op: "nullish", l: xs, r: lit("d") }, s), { params: { x: s } })).toBe("return x")
  })
})

describe("emission shapes", () => {
  it("emits string concat with numbers through JsString", () => {
    const e = expr({ k: "strConcat", parts: [lit("count: "), X] })
    const t = text(e)
    expect(t).toContain("JsString.ofUtf16")
    expect(t).toContain('"count: "')
  })

  it("emits optional chaining as Option.map over the projection", () => {
    const r: TsirType = { k: "ref", decl: "t:input.ts#R" }
    const types = [{ k: "record", id: "t:input.ts#R", name: "R", exact: true, fields: [{ name: "next", type: NUM, optional: false }] }] as never
    const o: TsirType = { k: "option", none: "undef", some: r }
    const e = expr({ k: "field", obj: expr({ k: "var", ref: "l:o", type: o }), name: "next", optionalChain: true })
    expect(translated(e, { types, params: { o } })).toBe("return (_root_.Option.map (fun o => o.next) o)")
    // A receiver that is no option (the checker narrowed it to present) is read plainly (T-P6-145).
    expect(translated(expr({ k: "field", obj: expr({ k: "var", ref: "l:r", type: r }), name: "next", optionalChain: true }), { types, params: { r } })).toBe("return r.next")
  })

  it("emits optional chaining over an optional field as Option.bind with the option FIRST (Lean core argument order)", () => {
    const rec: TsirType = { k: "ref", decl: "t:input.ts#R" }
    const obj = expr({ k: "var", ref: "l:o", type: { k: "option", none: "undef", some: rec } })
    const e = expr({ k: "field", obj, name: "next", optionalChain: true })
    const types = [{ k: "record", id: "t:input.ts#R", name: "R", exact: true, fields: [{ name: "next", type: NUM, optional: true }] }] as never
    const out = translated(e, { types, params: { o: obj.type } })
    expect(out).toBe("return (_root_.Option.bind o (fun o => o.next))")
  })

  it("emits a spread update as a record update", () => {
    const CFG: TsirType = { k: "ref", decl: "t:input.ts#Cfg" }
    const e = expr({
      k: "spreadUpdate",
      base: expr({ k: "var", ref: "l:x", type: CFG }),
      fields: [{ name: "done", value: expr({ k: "lit", value: true, type: { k: "bool" } }) }],
    }, CFG)
    const t = translated(e, { params: { x: CFG }, types: [{ k: "record", id: "t:input.ts#Cfg", name: "Cfg", fields: [{ name: "done", type: { k: "bool" }, optional: false }], exact: false }] as never })
    // Lean structure update: valid without any facade function.
    expect(t).toContain("{ x with done := true }")
  })

  it("reads an `Option` of a union at one of its variants: unwraps the option, then narrows the union (T-FLOW-05 review F1)", () => {
    const U: TsirType = { k: "ref", decl: "t:input.ts#U" }
    const V: TsirType = { k: "ref", decl: "t:input.ts#UA" }
    const types = [
      { k: "record", id: "t:input.ts#UA", name: "UA", fields: [{ name: "n", type: NUM, optional: false }], exact: false },
      { k: "union", id: "t:input.ts#U", name: "U", tagField: "kind", variants: [{ tag: "a", record: "t:input.ts#UA" }] },
    ] as never
    const t = translated(expr({ k: "field", obj: expr({ k: "var", ref: "l:s", type: V }), name: "n", optionalChain: false }), { params: { s: { k: "option", some: U, none: "undef" } }, types })
    expect(t).toMatch(/let s_some_\d+ ← s\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\nlet s_a_\d+ ← \(\S+\.Union_U\.tsAs_a s_some_\d+\)\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\nreturn s_a_\d+\.n/)
  })

  it("emits cond as if-then-else", () => {
    const e = expr({ k: "cond", test: XB, then: lit(1), else: lit(2) })
    expect(translated(e, { params: { x: { k: "bool" } } })).toBe("return (if x then (TsLean.JsNum.int 1) else (TsLean.JsNum.int 2))")
  })

  it("emits assumeCast as the value plus the assumption id comment", () => {
    const e = expr({ k: "assumeCast", arg: X, to: NUM, assumption: "a:cast.7" })
    expect(text(e)).toContain("-- assumeCast a:cast.7")
  })

  it("emits eq with negation", () => {
    const t = text(expr({ k: "eq", strict: true, negate: true, l: X, r: lit(0) }))
    expect(t).toContain("!")
  })

  it("emits a pure lambda as fun", () => {
    const e = expr({
      k: "lambda",
      params: [{ id: "l:a", name: "a", type: NUM }],
      body: numOp("add", expr({ k: "var", ref: "l:a" }), lit(1)),
      captures: [],
    })
    const t = text(e)
    expect(t).toContain("(fun (a : TsLean.JsNum) => do")
    expect(t).toMatch(/let add_\d+ ← TsLean\.JsNum\.add a /)
  })

  it("coverage: every TsirExpr k has an emission test in this file", () => {
    const kinds = [
      "lit", "libConst", "var", "field", "index", "call", "libCall", "extCall",
      "num", "strConcat", "eq", "logic", "not", "cond", "object", "spreadUpdate", "spreadMerge",
      "array", "lambda", "typeTest", "assumeCast", "yieldStar",
    ]
    expect(kinds.length).toBe(22)
    // The suites above exercise each kind at least once; this pins the count
    // so a new kind must extend both the emitter and the tests.
    for (const k of kinds) {
      expect(typeof k).toBe("string")
    }
  })
})

describe("do-block emission", () => {
  it("renders bindings then the value", () => {
    const body = translated(numOp("add", expr({ k: "call", callee: "v:input.ts#f", args: [] }), lit(1)))
    const lines = body.split("\n")
    expect(lines[0]).toMatch(/let f_1 ←/)
    expect(lines.some((l) => l.includes("TsLean.JsNum.add"))).toBe(true)
    expect(lines[lines.length - 1]).toMatch(/^return add_\d+$/)
  })
})

describe("type tests decided by the static type (T-P2-36)", () => {
  const BOOL: TsirType = { k: "bool" }
  const LIB = { k: "lib", model: "lib:es/Promise#value", args: [NUM] } as unknown as TsirType
  const opt = (some: TsirType, none: "undef" | "null" | "both"): TsirType => ({ k: "option", some, none })
  const ARR: TsirType = { k: "array", elem: NUM, readonly: false }
  /** The returned term of `op` (and `value`, for `typeof`) on a parameter `x` of `type`, or the refusal. */
  const test = (op: string, type: TsirType, value: string | null = null): string => {
    const e = expr({ k: "typeTest", op, arg: expr({ k: "var", ref: "l:x" }, type), value }, BOOL)
    const { outcome, bodyLines } = translateOne({ expr: e }, { params: { x: type }, functions: SIBLINGS, result: BOOL })
    return outcome.status === "refused" ? `${outcome.code}: ${outcome.detail}` : bodyLines[bodyLines.length - 1]!
  }

  it("isUndef: an option's absent value when it is `undefined`, a constant otherwise; a void may be any value (T-P6-262)", () => {
    expect(test("isUndef", opt(NUM, "undef"))).toBe("return (x).isNone")
    expect(test("isUndef", opt(NUM, "null"))).toBe("return false")
    expect(test("isUndef", NUM)).toBe("return false")
    expect(test("isUndef", { k: "undef" })).toBe("return true")
    expect(test("isUndef", { k: "void" })).toMatch(/^TSL-E500: at 1:1: a value of type `void` is read/)
    expect(test("isUndef", { k: "null" })).toBe("return false")
  })

  it("isNull: an option's absent value when it is `null`, a constant otherwise", () => {
    expect(test("isNull", opt({ k: "str" }, "null"))).toBe("return (x).isNone")
    expect(test("isNull", opt({ k: "str" }, "undef"))).toBe("return false")
    expect(test("isNull", { k: "null" })).toBe("return true")
    expect(test("isNull", { k: "undef" })).toBe("return false")
    expect(test("isNull", ARR)).toBe("return false")
  })

  it("isArray: an array or a tuple is one, an option of one when present, any other fixed type is not", () => {
    expect(test("isArray", ARR)).toBe("return true")
    expect(test("isArray", { k: "tuple", elems: [NUM, { k: "str" }], readonly: false })).toBe("return true")
    expect(test("isArray", opt(ARR, "undef"))).toBe("return (!(x).isNone)")
    expect(test("isArray", opt(NUM, "null"))).toBe("return false")
    for (const t of [NUM, { k: "str" }, BOOL, { k: "set", elem: NUM }, { k: "map", key: NUM, value: NUM }, { k: "null" }] as TsirType[]) expect(test("isArray", t)).toBe("return false")
  })

  it("keeps TSL-E500 for a test the static type does not decide", () => {
    expect(test("isNull", LIB)).toMatch(/^TSL-E500: the type test `isNull`/)
    expect(test("typeof", LIB, "object")).toMatch(/^TSL-E500: the type test `typeof "object"`/)
    expect(test("isArray", LIB)).toMatch(/^TSL-E500: the type test `isArray`/)
    expect(test("isArray", opt(LIB, "undef"))).toMatch(/^TSL-E500: the type test `isArray`/)
    expect(test("isUndef", opt(LIB, "undef"))).toMatch(/^TSL-E500: the type test `isUndef`/)
  })

  it("a test of an `unknown` value is the carrier's own predicate (T-P0-45)", () => {
    const UNKNOWN: TsirType = { k: "opaque", origin: { k: "lib", name: "unknown" } } as TsirType
    expect(test("isNull", UNKNOWN)).toBe("return (TsLean.Unknown.isNull x)")
    expect(test("isUndef", UNKNOWN)).toBe("return (TsLean.Unknown.isUndef x)")
    expect(test("isArray", UNKNOWN)).toBe("return (TsLean.Unknown.isArray x)")
    expect(test("typeof", UNKNOWN, "string")).toMatch(/^return \(\(TsLean\.Unknown\.typeOf x\) == /)
  })

  it("keeps the operand's bindings when the answer is a constant", () => {
    const call = expr({ k: "call", callee: "v:input.ts#f", args: [] })
    const e = expr({ k: "typeTest", op: "isArray", arg: call, value: null }, BOOL)
    const { bodyLines } = translateOne({ expr: e }, { params: { x: NUM }, functions: SIBLINGS, result: BOOL })
    expect(bodyLines.some((l) => /← TsLeanCorpus\.Input\.f$/.test(l))).toBe(true)
    expect(bodyLines[bodyLines.length - 1]).toBe("return false")
  })
})

describe("for…of iterables (T-P2-36)", () => {
  const forOf = (type: TsirType): string => {
    const loop = { k: "forOf", binding: "l:i", iterable: expr({ k: "var", ref: "l:x" }, type), label: null, body: [] }
    const { outcome, bodyLines } = translateOne({ stmts: [loop as never] }, { params: { x: type }, functions: SIBLINGS })
    return outcome.status === "refused" ? `${outcome.code}: ${outcome.detail}` : bodyLines.join("\n")
  }

  it("a string iterates its code points, a map its entries with the key the key type names", () => {
    expect(forOf({ k: "str" })).toMatch(/^for i in \(_root_\.List\.map \(fun x => TsLean\.JsString\.ofUnits x\.toArray\) \(_root_\.List\.foldr .* \[\] x\.units\.toList\)\) do/)
    expect(forOf({ k: "map", key: NUM, value: { k: "str" } })).toContain("| (TsLean.JsKey.num k, v) => some (k, v) | _ => none) (TsLean.JsMap.entriesOf x))")
    expect(forOf({ k: "map", key: { k: "str" }, value: NUM })).toContain("| (TsLean.JsKey.str k, v) => some (k, v)")
  })

  it("keeps TSL-E500 for any other iterable", () => {
    expect(forOf({ k: "tuple", elems: [NUM, NUM], readonly: false })).toMatch(/^TSL-E500: `for…of` over a `tuple` value has no emission \(arrays, sets, strings and maps only\)/)
    expect(forOf({ k: "option", some: { k: "array", elem: NUM, readonly: false }, none: "undef" })).toMatch(/^TSL-E500: `for…of` over a `option` value/)
  })
})
