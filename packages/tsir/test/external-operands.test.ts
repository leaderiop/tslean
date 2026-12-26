import { describe, expect, it } from "vitest"
import { programTypeTable, type TsirExpr, type TsirType, type TsirTypeDecl } from "../src/index.ts"
import { canonicalModelId, catalogueRows, externalFixity, externalOperandRows, externalOperands, type ExternalCall, type JudgedOperand } from "../src/builtins/index.ts"

/** T-P6-293 (EL-COMP-013 §3): what an external may read of its operands that their encoding drops. The programs, and the
 * real Lean, are in the `external-lossy-arguments` tests of the front end and the translator. */
const span = { file: "a.ts", start: 0, end: 0, line: 1, col: 1 }
const [NUM, STR, BOOL] = [{ k: "num" }, { k: "str" }, { k: "bool" }] as const satisfies readonly TsirType[]
const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
const ref = (decl: string): TsirType => ({ k: "ref", decl, args: [] }) as unknown as TsirType
const variable = (type: TsirType): TsirExpr => ({ k: "var", ref: "l:v", type, span }) as unknown as TsirExpr
const literal = (value: unknown, type: TsirType): TsirExpr => ({ k: "lit", value, type, span }) as unknown as TsirExpr
const negated = (e: TsirExpr): TsirExpr => ({ k: "num", op: "neg", args: [e], type: NUM, span }) as unknown as TsirExpr
const DECLS = [
  { k: "alias", id: "t:a.ts#Nested", name: "Nested", target: list(ref("t:a.ts#Nested")), span },
  { k: "alias", id: "t:a.ts#Amount", name: "Amount", target: NUM, span },
  { k: "record", id: "t:a.ts#One", name: "One", fields: [{ name: "a", type: NUM, optional: false }], exact: true, span },
  { k: "record", id: "t:a.ts#Two", name: "Two", fields: [{ name: "a", type: NUM, optional: false }, { name: "b", type: NUM, optional: false }], exact: true, span },
  { k: "record", id: "t:a.ts#Maybe", name: "Maybe", fields: [{ name: "a", type: NUM, optional: true }], exact: true, span },
  { k: "record", id: "t:a.ts#Deep", name: "Deep", fields: [{ name: "a", type: list(ref("t:a.ts#Deep")), optional: false }], exact: true, span },
] as unknown as TsirTypeDecl[]
const TABLE = programTypeTable([{ types: DECLS } as never])
const call = (ext: string, receiver: TsirExpr | null, ...args: TsirExpr[]): ExternalCall => ({ k: "extCall", ext, ...(receiver === null ? {} : { receiver }), args, type: STR, span }) as unknown as ExternalCall
const judged = (ext: string, receiver: TsirExpr | null, ...args: TsirExpr[]) => externalOperands(call(ext, receiver, ...args), TABLE)
const receiverOf = (ext: string, type: TsirType): JudgedOperand | undefined => judged(ext, variable(type)).receiver
const argumentOf = (ext: string, type: TsirType): JudgedOperand | undefined => judged(ext, null, variable(type)).args[0]

const WHOLE = { k: "num", sign: false }
const SIGNED = { k: "num", sign: true }
const KEPT = { check: { k: "none" } }

describe("externalOperands (T-P6-293)", () => {
  it("each member with a row is a listed one whose result its operands fix", () => {
    const listed = new Set(catalogueRows().map(({ ref: row }) => (canonicalModelId(row) as string).replace(/^lib:es\//, "")))
    expect(externalOperandRows().filter((key) => !listed.has(key))).toEqual([])
    expect(externalOperandRows().filter((key) => externalFixity(`x:es/${key}`) !== "fixed")).toEqual([])
  })

  it("a member no row names, and a function that is no ES member, read everything", () => {
    for (const ext of ["x:es/Math#pow", "x:es/Math#atan2", "x:pkg/source#f"]) {
      expect(argumentOf(ext, NUM), ext).toEqual({ check: SIGNED })
      expect(argumentOf(ext, STR), ext).toEqual(KEPT)
      expect(argumentOf(ext, list(STR)), ext).toEqual({ lost: "object" })
      expect(argumentOf(ext, ref("t:a.ts#One")), ext).toEqual({ lost: "object" })
      expect(argumentOf(ext, { k: "fn", params: [], result: NUM } as unknown as TsirType), ext).toEqual({ lost: "code" })
      expect(argumentOf(ext, { k: "lib", model: "lib:es/Date", args: [] } as unknown as TsirType), ext).toHaveProperty("lost")
    }
  })

  it("a number a member reads as a text or a value stops at a fraction, one it only moves at nothing", () => {
    expect(receiverOf("x:es/Array#prototype.join", list(NUM))).toEqual({ check: { k: "each", elem: WHOLE } })
    expect(receiverOf("x:es/Array#prototype.join", list(ref("t:a.ts#Amount")))).toEqual({ check: { k: "each", elem: WHOLE } })
    expect(receiverOf("x:es/Array#prototype.toLocaleString", list(NUM))).toEqual({ check: { k: "each", elem: SIGNED } })
    expect(receiverOf("x:es/Array#prototype.toReversed", list(ref("t:a.ts#Two")))).toEqual(KEPT)
    expect(receiverOf("x:es/Array#prototype.join", { k: "tuple", elems: [STR, NUM], readonly: false } as TsirType)).toEqual({ check: { k: "tuple", items: [{ k: "none" }, WHOLE] } })
    expect(receiverOf("x:es/Array#prototype.join", list({ k: "option", some: BOOL, none: "null" } as TsirType))).toEqual(KEPT)
  })

  it("a written number is named, unless the model has it whole", () => {
    const [quarter, zero, two] = [0.25, 0, 2].map((x) => literal(x, NUM)) as [TsirExpr, TsirExpr, TsirExpr]
    expect(judged("x:es/Math#atan2", null, negated(quarter), negated(zero)).args).toEqual([{ check: { k: "none" }, fixed: "-0.25" }, { check: { k: "none" }, fixed: "-0" }])
    expect(judged("x:es/Math#atan2", null, zero, two).args).toEqual([{ check: { k: "none" }, fixed: "0" }, KEPT])
    expect(judged("x:es/Math#clz32", null, negated(zero)).args).toEqual([KEPT])
    // A literal type has the value, not the sign of a zero.
    const typed = (value: number) => variable({ k: "lit", value } as unknown as TsirType)
    expect(judged("x:es/Math#atan2", null, typed(0.25), typed(0)).args).toEqual([{ check: { k: "none" }, fixed: "0.25" }, { lost: "zeroSign" }])
  })

  it("the keys of an exact object are known when each is required, their order when there is one", () => {
    expect(["One", "Two", "Maybe"].map((name) => argumentOf("x:es/Object#hasOwn", ref(`t:a.ts#${name}`)))).toEqual([KEPT, KEPT, { lost: "keys" }])
    expect(["One", "Two", "Maybe"].map((name) => argumentOf("x:es/Object#keys", ref(`t:a.ts#${name}`)))).toEqual([KEPT, { lost: "keys" }, { lost: "keys" }])
    expect(argumentOf("x:es/JSON#stringify", ref("t:a.ts#One"))).toEqual({ check: { k: "fields", fields: [{ name: "a", check: WHOLE }] } })
    // Its text through ToString is that of whatever `toString` it has, declared or not.
    expect(receiverOf("x:es/Array#prototype.join", list(ref("t:a.ts#One")))).toEqual({ lost: "keys" })
  })

  it("a plain object has its keys in its encoding, which a `Map` shares and has none of", () => {
    const map = (plain: boolean): TsirType => ({ k: "map", key: STR, value: NUM, readonly: false, ...(plain ? { plain: true } : {}) }) as unknown as TsirType
    for (const ext of ["x:es/Object#keys", "x:es/Object#hasOwn"]) expect([argumentOf(ext, map(true)), argumentOf(ext, map(false))], ext).toEqual([KEPT, { lost: "object" }])
    expect(argumentOf("x:es/JSON#stringify", map(true))).toEqual({ check: { k: "map", key: { k: "none" }, value: WHOLE } })
    expect(argumentOf("x:es/JSON#stringify", map(false))).toEqual({ lost: "object" })
  })

  it("a type without a finite check, one that does not resolve and `unknown` are not looked into", () => {
    expect(receiverOf("x:es/Array#prototype.join", ref("t:a.ts#Nested"))).toEqual({ lost: "uninterpreted" })
    expect(argumentOf("x:es/JSON#stringify", ref("t:a.ts#Deep"))).toEqual({ lost: "uninterpreted" })
    expect(receiverOf("x:es/Array#prototype.join", list(ref("t:a.ts#Missing")))).toEqual({ lost: "uninterpreted" })
    expect(receiverOf("x:es/Array#prototype.join", list({ k: "lib", model: "lib:ts/unknown", args: [] } as unknown as TsirType))).toEqual({ lost: "uninterpreted" })
  })

  it("a predicate of numbers has one answer for every fraction, so its operand is only carried", () => {
    for (const ext of ["x:es/NumberConstructor#isSafeInteger", "x:es/NumberConstructor#isInteger", "x:es/NumberConstructor#isNaN", "x:es/NumberConstructor#isFinite", "x:es/globalThis#isNaN", "x:es/globalThis#isFinite"]) {
      expect(judged(ext, null, variable(NUM)).args, ext).toEqual([{ check: { k: "none" } }])
    }
    expect(judged("x:es/NumberConstructor#parseInt", null, variable(NUM)).args).toEqual([{ check: { k: "num", sign: false } }])
  })

  it("a callback is run on the calls the member can make; one whose calls are not known is lost", () => {
    const callback = (params: number, result: TsirType = BOOL, rest = false) => variable({ k: "fn", params: Array.from({ length: params }, () => NUM), result, ...(rest ? { rest } : {}) } as unknown as TsirType)
    const xs = variable(list(NUM))
    const of = (ext: string, i: number, ...args: TsirExpr[]) => judged(ext, xs, ...args).args[i]
    expect(of("x:es/Array#prototype.findLastIndex", 0, callback(2))).toEqual({ check: { k: "calls", of: "receiver", params: 2 } })
    expect(of("x:es/Array#prototype.findLastIndex", 0, callback(1, BOOL, true))).toEqual({ lost: "code" })
    expect(of("x:es/Array#prototype.reduceRight", 0, callback(2, NUM), variable(NUM))).toEqual({ check: { k: "folds", right: true, init: 1, params: 2 } })
    expect(of("x:es/Array#prototype.reduce", 0, callback(4, NUM))).toEqual({ check: { k: "folds", right: false, init: null, params: 4 } })
    expect(of("x:es/Array#prototype.toSorted", 0, callback(2, NUM))).toEqual({ check: { k: "compares", optional: false, params: 2 } })
    expect(of("x:es/Array#prototype.toSorted", 0, callback(2, STR))).toEqual({ lost: "code" })
    // A comparator reads the elements; without one the sort reads their texts.
    const maybe = variable({ k: "option", some: callback(1, NUM).type, none: "undef" } as unknown as TsirType)
    const objects = variable(list(ref("t:a.ts#Two")))
    expect(judged("x:es/Array#prototype.sort", objects, callback(2, NUM)).receiver).toEqual(KEPT)
    expect(judged("x:es/Array#prototype.sort", objects, maybe)).toEqual({ receiver: { lost: "keys" }, args: [{ check: { k: "compares", optional: true, params: 1 } }] })
    // No other member is known to call a callback that may be absent as it calls one that is there.
    expect(of("x:es/Array#prototype.findLastIndex", 0, maybe)).toEqual({ lost: "code" })
    const from = (items: TsirExpr, f: TsirExpr, ext = "x:es/Array#from") => judged(ext, null, items, f).args[1]
    expect(from(variable(STR), callback(1))).toEqual({ check: { k: "calls", of: 0, params: 1 } })
    expect(from(variable({ k: "set", elem: ref("t:a.ts#One"), readonly: false } as unknown as TsirType), callback(1))).toEqual({ lost: "code" })
    const tuple = (...elems: TsirType[]) => variable({ k: "tuple", elems, readonly: true } as unknown as TsirType)
    expect([from(tuple(NUM, NUM), callback(1)), from(tuple(NUM, STR), callback(1)), from(tuple(), callback(1))]).toEqual([{ check: { k: "calls", of: 0, params: 1 } }, { lost: "code" }, { lost: "code" }])
    // The answer is the key of a group: a fraction would be lost there.
    expect(from(xs, callback(1, STR), "x:es/Map#groupBy")).toEqual({ check: { k: "calls", of: 0, params: 1 } })
    expect(from(xs, callback(1, NUM), "x:es/Map#groupBy")).toEqual({ lost: "code" })
    const replace = (pattern: TsirExpr, f: TsirExpr) => judged("x:es/String#prototype.replace", variable(STR), pattern, f).args[1]
    const replacer = (param: TsirType, result: TsirType) => variable({ k: "fn", params: [param], result, throws: null } as TsirType)
    expect(replace(variable(STR), callback(0, STR))).toEqual({ check: { k: "callsOn", of: 0, params: 0 } })
    expect(replace(variable(STR), replacer(STR, STR))).toEqual({ check: { k: "callsOn", of: 0, params: 1 } })
    // It takes the text as it is: a wider parameter would need a conversion no flow row gives.
    expect(replace(variable(STR), replacer(NUM, STR))).toEqual({ lost: "code" })
    expect(replace(variable(STR), callback(2, STR))).toEqual({ lost: "code" })
    expect(replace(variable({ k: "lib", model: "lib:es/RegExp", args: [] } as unknown as TsirType), replacer(STR, STR))).toEqual({ lost: "code" })
    expect(replace(variable(STR), replacer(STR, NUM))).toEqual({ lost: "code" })
  })
})
