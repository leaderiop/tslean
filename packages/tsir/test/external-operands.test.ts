import { describe, expect, it } from "vitest"
import { programTypeTable, typeTable, type Initialiser, type TsirExpr, type TsirType, type TsirTypeDecl } from "../src/index.ts"
import { BUILTIN_FLOW_FACTS, canonicalModelId, catalogueRows, externalFixity, externalOperandRows, externalOperands, readByIndex, readsVoid, typeSays, type ExternalCall, type JudgedOperand } from "../src/builtins/index.ts"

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
  { k: "record", id: "t:a.ts#Length", name: "Length", fields: [{ name: "length", type: NUM, optional: false }], exact: true, span },
  { k: "record", id: "t:a.ts#Indexed", name: "Indexed", fields: [{ name: "length", type: NUM, optional: false }, { name: "0", type: STR, optional: false }, { name: "2", type: STR, optional: false }], exact: true, span },
  { k: "record", id: "t:a.ts#Literals", name: "Literals", fields: [{ name: "length", type: NUM, optional: false }, { name: "1", type: STR, optional: false }], constants: [{ name: "0", value: "a" }, { name: "2", value: false }, { name: "name", value: "n" }], exact: true, span },
  { k: "record", id: "t:a.ts#Two", name: "Two", fields: [{ name: "a", type: NUM, optional: false }, { name: "b", type: NUM, optional: false }], exact: true, span },
  { k: "record", id: "t:a.ts#Maybe", name: "Maybe", fields: [{ name: "a", type: NUM, optional: true }], exact: true, span },
  { k: "record", id: "t:a.ts#Deep", name: "Deep", fields: [{ name: "a", type: list(ref("t:a.ts#Deep")), optional: false }], exact: true, span },
  { k: "record", id: "t:a.ts#UX", name: "UX", fields: [{ name: "v", type: NUM, optional: false }], exact: true, span },
  { k: "record", id: "t:a.ts#UY", name: "UY", fields: [{ name: "v", type: NUM, optional: true }], exact: true, span },
  { k: "union", id: "t:a.ts#U", name: "U", tagField: "k", variants: [{ tag: "x", record: "t:a.ts#UX" }, { tag: "y", record: "t:a.ts#UY" }], span },
  { k: "record", id: "t:a.ts#BT", name: "BT", fields: [], exact: true, span },
  { k: "record", id: "t:a.ts#BF", name: "BF", fields: [], exact: true, span },
  { k: "union", id: "t:a.ts#B", name: "B", tagField: "ok", variants: [{ tag: true, record: "t:a.ts#BT" }, { tag: false, record: "t:a.ts#BF" }], span },
  // A union told apart by a field its records keep, and one that gives a record another tag.
  { k: "union", id: "t:a.ts#Kept", name: "Kept", tagField: "a", variants: [{ tag: "a", record: "t:a.ts#One" }], span },
  { k: "union", id: "t:a.ts#Other", name: "Other", tagField: "ok", variants: [{ tag: true, record: "t:a.ts#BF" }], span },
  { k: "typeofUnion", id: "t:a.ts#TextOrLength", name: "TextOrLength", members: [STR, ref("t:a.ts#Length")], span },
  // One that holds itself, with and without an object read by index.
  { k: "typeofUnion", id: "t:a.ts#Loop", name: "Loop", members: [STR, ref("t:a.ts#Loop"), ref("t:a.ts#One")], span },
  { k: "typeofUnion", id: "t:a.ts#LoopLength", name: "LoopLength", members: [ref("t:a.ts#LoopLength"), ref("t:a.ts#TextOrLength")], span },
] as unknown as TsirTypeDecl[]
const TABLE = programTypeTable([{ types: DECLS } as never])
const call = (ext: string, receiver: TsirExpr | null, ...args: TsirExpr[]): ExternalCall => ({ k: "extCall", ext, ...(receiver === null ? {} : { receiver }), args, type: STR, span }) as unknown as ExternalCall
/** No name of the operands is a `const` whose initialiser is known. */
const UNKNOWN_NAMES: Initialiser = () => undefined
const judged = (ext: string, receiver: TsirExpr | null, ...args: TsirExpr[]) => externalOperands(call(ext, receiver, ...args), TABLE, UNKNOWN_NAMES)
const receiverOf = (ext: string, type: TsirType): JudgedOperand | undefined => judged(ext, variable(type)).receiver
const argumentOf = (ext: string, type: TsirType): JudgedOperand | undefined => judged(ext, null, variable(type)).args[0]

const WHOLE = { k: "num" }
const KEPT = { check: { k: "none" } }
/** A plain object: a `Map` has the same encoding, so its type says which it is. */
const PLAIN = { ...KEPT, fixed: "type:plain[,]" }

describe("externalOperands (T-P6-293)", () => {
  it("each member with a row is a listed one whose result its operands fix", () => {
    const listed = new Set(catalogueRows().map(({ ref: row }) => (canonicalModelId(row) as string).replace(/^lib:es\//, "")))
    expect(externalOperandRows().filter((key) => !listed.has(key))).toEqual([])
    expect(externalOperandRows().filter((key) => externalFixity(`x:es/${key}`) !== "fixed")).toEqual([])
  })

  it("a member no row names, and a function that is no ES member, read everything", () => {
    for (const ext of ["x:es/Math#pow", "x:es/Math#atan2", "x:pkg/source#f"]) {
      expect(argumentOf(ext, NUM), ext).toEqual({ check: WHOLE })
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
    expect(receiverOf("x:es/Array#prototype.toLocaleString", list(NUM))).toEqual({ check: { k: "each", elem: WHOLE } })
    expect(receiverOf("x:es/Array#prototype.toReversed", list(ref("t:a.ts#Two")))).toEqual(KEPT)
    expect(receiverOf("x:es/Array#prototype.join", { k: "tuple", elems: [STR, NUM], readonly: false } as TsirType)).toEqual({ check: { k: "tuple", items: [{ k: "none" }, WHOLE], type: { k: "tuple", elems: [STR, NUM], readonly: false } } })
    expect(receiverOf("x:es/Array#prototype.join", list({ k: "option", some: BOOL, none: "null" } as TsirType))).toEqual(KEPT)
  })

  it("a written number is named, unless the model has it whole", () => {
    const [quarter, zero, two] = [0.25, 0, 2].map((x) => literal(x, NUM)) as [TsirExpr, TsirExpr, TsirExpr]
    expect(judged("x:es/Math#atan2", null, negated(quarter), negated(zero)).args).toEqual([{ check: { k: "none" }, fixed: "-0.25" }, KEPT])
    expect(judged("x:es/Math#atan2", null, zero, two).args).toEqual([KEPT, KEPT])
    expect(judged("x:es/Math#clz32", null, negated(zero)).args).toEqual([KEPT])
  })

  it("a number of a literal type is checked as any other: the type may be claimed (T-P6-407)", () => {
    const typed = (value: unknown) => ({ k: "lit", value }) as unknown as TsirType
    for (const value of [0.25, 0, 1]) {
      expect(argumentOf("x:es/Math#atan2", typed(value)), String(value)).toEqual({ check: WHOLE })
      expect(argumentOf("x:es/Math#clz32", typed(value)), String(value)).toEqual({ check: WHOLE })
      expect(receiverOf("x:es/Array#prototype.join", list(typed(value))), String(value)).toEqual({ check: { k: "each", elem: WHOLE } })
    }
    expect([argumentOf("x:es/Math#atan2", typed("a")), argumentOf("x:es/Math#atan2", typed(true))]).toEqual([KEPT, KEPT])
    const cast = { k: "assumeCast", arg: variable(NUM), type: typed(0.25), span } as unknown as TsirExpr
    expect(judged("x:es/Math#atan2", null, cast).args).toEqual([{ check: WHOLE }])
  })

  it("the number a `const` was given is the one written there (T-P6-407)", () => {
    const names = new Map([["l:quarter", literal(0.25, NUM)], ["l:zero", negated(literal(0, NUM))], ["l:either", { k: "cond", cond: variable(BOOL), then: literal(1, NUM), else: literal(0.5, NUM), type: NUM, span } as unknown as TsirExpr]])
    const use = (id: string) => ({ k: "var", ref: id, type: NUM, span }) as unknown as TsirExpr
    const args = (...ids: string[]) => externalOperands(call("x:es/Math#atan2", null, ...ids.map(use)), TABLE, (e) => names.get(String(e.ref))).args
    expect(args("l:quarter", "l:zero")).toEqual([{ check: { k: "none" }, fixed: "0.25" }, KEPT])
    // Two values are not one, and a name that nothing tells of has none.
    expect(args("l:either", "l:other")).toEqual([{ check: WHOLE }, { check: WHOLE }])
  })

  it("the keys of an exact object are known when each is required, their order when there is one", () => {
    expect(["One", "Two", "Maybe"].map((name) => argumentOf("x:es/Object#hasOwn", ref(`t:a.ts#${name}`)))).toEqual([KEPT, KEPT, { lost: "keys" }])
    expect(["One", "Two", "Maybe"].map((name) => argumentOf("x:es/Object#keys", ref(`t:a.ts#${name}`)))).toEqual([KEPT, { lost: "keys" }, { lost: "keys" }])
    expect(argumentOf("x:es/JSON#stringify", ref("t:a.ts#One"))).toEqual({ check: { k: "fields", fields: [{ name: "a", check: WHOLE }], type: { k: "ref", decl: "t:a.ts#One" } } })
    // Its text through ToString is that of whatever `toString` it has, declared or not.
    expect(receiverOf("x:es/Array#prototype.join", list(ref("t:a.ts#One")))).toEqual({ lost: "keys" })
  })

  it("a plain object has its keys in its encoding, which a `Map` shares and has none of", () => {
    const map = (plain: boolean): TsirType => ({ k: "map", key: STR, value: NUM, readonly: false, ...(plain ? { plain: true } : {}) }) as unknown as TsirType
    for (const ext of ["x:es/Object#keys", "x:es/Object#hasOwn"]) expect([argumentOf(ext, map(true)), argumentOf(ext, map(false))], ext).toEqual([PLAIN, { lost: "object" }])
    expect(argumentOf("x:es/JSON#stringify", map(true))).toEqual({ check: { k: "map", key: { k: "none" }, value: WHOLE }, fixed: PLAIN.fixed })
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
    expect(judged("x:es/NumberConstructor#parseInt", null, variable(NUM)).args).toEqual([{ check: WHOLE }])
  })

  const callback = (params: readonly TsirType[], result: TsirType = BOOL, rest = false): TsirExpr => variable({ k: "fn", params, result, throws: null, ...(rest ? { rest } : {}) } as unknown as TsirType)
  const maybe = (f: TsirExpr, none = "undef"): TsirExpr => variable({ k: "option", some: f.type, none } as unknown as TsirType)
  const [NONE, RECEIVER] = [{ k: "none" }, { operand: "receiver" }]
  const calls = (over: unknown, args: readonly unknown[], answer: unknown = NONE, optional = false) => ({ check: { k: "calls", over, args, answer, optional } })
  const nums = (n: number): readonly TsirType[] => Array.from({ length: n }, () => NUM)
  const xs = variable(list(NUM))

  it("a callback is run on the calls the member can make; one whose calls are not known is lost", () => {
    const of = (ext: string, i: number, ...args: TsirExpr[]) => judged(ext, xs, ...args).args[i]
    const elements = { k: "iteration", of: "receiver" }
    const last = "x:es/Array#prototype.findLastIndex"
    expect(of(last, 0, callback(nums(2)))).toEqual(calls(elements, ["element", "index"]))
    // A rest parameter takes all that is passed, and a parameter past it `undefined`.
    expect(of(last, 0, callback([list(NUM)], BOOL, true))).toEqual(calls(elements, ["element", "index", RECEIVER]))
    expect(of(last, 0, callback([NUM, NUM, list(NUM), NUM]))).toEqual(calls(elements, ["element", "index", RECEIVER, "undefined"]))
    expect(of(last, 0, maybe(callback(nums(1))))).toEqual(calls(elements, ["element"], NONE, true))
    expect(of(last, 0, maybe(callback(nums(1)), "both"))).toEqual({ lost: "code" })
    expect(of("x:es/Array#prototype.reduceRight", 0, callback(nums(2), NUM), variable(NUM))).toEqual({ check: { k: "folds", right: true, init: 1, args: ["accumulator", "element"] } })
    expect(of("x:es/Array#prototype.reduce", 0, callback([...nums(3), list(NUM)], NUM))).toEqual({ check: { k: "folds", right: false, init: null, args: ["accumulator", "element", "index", RECEIVER] } })
    expect(of("x:es/Array#prototype.reduce", 0, callback([list(NUM)], NUM, true))).toEqual({ check: { k: "folds", right: false, init: null, args: ["accumulator", "element", "index", RECEIVER] } })
    expect(of("x:es/Array#prototype.reduce", 0, maybe(callback(nums(2), NUM)))).toEqual({ lost: "code" })
    expect(of("x:es/Array#prototype.toSorted", 0, callback(nums(2), NUM))).toEqual({ check: { k: "compares", optional: false, args: ["element", "other"] } })
    expect(of("x:es/Array#prototype.toSorted", 0, callback([list(NUM)], NUM, true))).toEqual({ check: { k: "compares", optional: false, args: ["element", "other"] } })
    expect(of("x:es/Array#prototype.toSorted", 0, callback(nums(2), STR))).toEqual({ lost: "code" })
    // A comparator reads the elements; without one the sort reads their texts.
    const objects = variable(list(ref("t:a.ts#Two")))
    expect(judged("x:es/Array#prototype.sort", objects, callback([ref("t:a.ts#Two")], NUM)).receiver).toEqual(KEPT)
    expect(judged("x:es/Array#prototype.sort", objects, maybe(callback([ref("t:a.ts#Two")], NUM)))).toEqual({ receiver: { lost: "keys" }, args: [{ check: { k: "compares", optional: true, args: ["element"] } }] })
    // The entries of a collection, and the one key a computed value is asked for.
    const map = variable({ k: "map", key: STR, value: NUM, readonly: false } as unknown as TsirType)
    expect(judged("x:es/Map#prototype.forEach", map, callback([NUM, STR]))).toEqual({ receiver: KEPT, args: [calls(elements, ["entryValue", "entryKey"])] })
    expect(judged("x:es/Set#prototype.forEach", variable({ k: "set", elem: NUM, readonly: false } as unknown as TsirType), callback(nums(2)))).toEqual({ receiver: KEPT, args: [calls(elements, ["element", "element"])] })
    expect(judged("x:es/Map#prototype.getOrInsertComputed", map, variable(STR), callback([STR], NUM))).toEqual({ receiver: KEPT, args: [KEPT, calls({ k: "once" }, [{ operand: 0 }])] })
    // One that runs after the call returns has no call to run here.
    expect(judged("x:es/Array#fromAsync", null, xs, callback(nums(1))).args[1]).toEqual({ lost: "code" })
  })

  it("`Array.from` and `groupBy` call it on what the first argument gives", () => {
    const from = (items: TsirExpr, f: TsirExpr, ext = "x:es/Array#from") => judged(ext, null, items, f).args
    const elements = { k: "iteration", of: 0 }
    expect(from(variable(STR), callback([STR]))[1]).toEqual(calls(elements, ["element"]))
    expect(from(xs, callback([list(NUM)], NUM, true))[1]).toEqual(calls(elements, ["element", "index"]))
    expect(from(variable({ k: "set", elem: ref("t:a.ts#One"), readonly: false } as unknown as TsirType), callback(nums(1)))[1]).toEqual({ lost: "code" })
    // A tuple has a term for each element, converted to the type the callback takes.
    const tuple = (...elems: TsirType[]) => variable({ k: "tuple", elems, readonly: true } as unknown as TsirType)
    const members = (elem: TsirType | null, ...types: TsirType[]) => ({ k: "members", of: 0, keys: types.map((type, i) => ({ name: String(i), type })), elem })
    expect(from(tuple(NUM, STR), callback([BOOL]))[1]).toEqual(calls(members(BOOL, NUM, STR), ["element"]))
    expect([from(tuple(NUM, NUM), callback([]))[1], from(tuple(), callback(nums(1)))[1]]).toEqual([calls(members(null, NUM, NUM), []), calls(members(NUM), ["element"])])
    // The answer is the key of a group: the run stops at a fraction there, and has no text for one that is moved.
    expect([STR, NUM].map((key) => from(xs, callback(nums(1), key), "x:es/Map#groupBy")[1])).toEqual([NONE, WHOLE].map((answer) => calls(elements, ["element"], answer)))
    expect([STR, NUM].map((key) => from(xs, callback(nums(1), key), "x:es/Object#groupBy")[1])).toEqual([NONE, WHOLE].map((answer) => calls(elements, ["element"], answer)))
    expect(from(xs, callback(nums(1), NUM))[1]).toEqual(calls(elements, ["element"]))
    // A `Map` tells two arrays apart by identity, an object has the text of one as its key.
    expect(["Map", "Object"].map((owner) => from(xs, callback(nums(1), list(STR)), `x:es/${owner}#groupBy`)[1])).toEqual([{ lost: "code" }, calls(elements, ["element"])])
    expect(from(xs, callback(nums(1), ref("t:a.ts#One")), "x:es/Object#groupBy")[1]).toEqual({ lost: "code" })
  })

  it("an object read by index gives each index below its `length`, whether it is written at the call or not (it is exact, T-P6-355)", () => {
    const from = (items: TsirExpr, f: TsirExpr = callback([STR, NUM])) => judged("x:es/Array#from", null, items, f).args
    const written = (length: TsirExpr, ...fields: (readonly [name: string, value: TsirExpr])[]) => object(fields.length > 0 ? "Indexed" : "Length", ["length", length], ...fields)
    const key = (name: string) => ({ name, type: STR })
    const length = { k: "fields", fields: [{ name: "length", check: WHOLE }] }
    const n = variable(NUM)
    expect(from(written(n), callback([{ k: "undef" }, NUM]))).toEqual([{ check: length }, calls({ k: "indices", of: 0, keys: [], elem: { k: "undef" } }, ["element", "index"])])
    expect(from(written(n), callback([]))[1]).toEqual(calls({ k: "indices", of: 0, keys: [], elem: null }, []))
    expect(from(written(literal(1.5, NUM)))[0]).toEqual({ check: NONE, fixed: "[1.5]" })
    const fields = { k: "fields", fields: ["length", "0", "2"].map((name) => ({ name, check: name === "length" ? WHOLE : NONE })) }
    expect(from(written(n, ["0", x], ["2", x]))).toEqual([{ check: fields }, calls({ k: "indices", of: 0, keys: [key("0"), key("2")], elem: STR }, ["element", "index"])])
    // One that has each of them gives no `undefined`.
    expect(from(written(one, ["0", x]))[1]).toEqual(calls({ k: "members", of: 0, keys: [key("0")], elem: STR }, ["element", "index"]))
    expect(from(written(literal(2, NUM), ["0", x], ["2", x]))[1]).toEqual(calls({ k: "indices", of: 0, keys: [key("0"), key("2")], elem: STR }, ["element", "index"]))
    // One with a name has the same checks.
    expect(from(variable(ref("t:a.ts#Length")), callback([{ k: "undef" }, NUM]))).toEqual(from(written(n), callback([{ k: "undef" }, NUM])))
    expect(from(variable(ref("t:a.ts#Indexed")))).toEqual(from(written(n, ["0", x], ["2", x])))
    // What has no `length` is not read by index.
    expect(from(variable(ref("t:a.ts#One")), callback([]))[0]).toEqual({ lost: "keys" })
    expect(from(object("One", ["a", n]), callback([]))).toEqual([{ check: { k: "fields", fields: [{ name: "a", check: WHOLE }] }, fixed: '{"a":}' }, { lost: "code" }])
  })

  it("which operand must be exact because it is read by index: the first one of `Array.from`, of a record with a `length` (T-P6-355)", () => {
    const decls = { resolve: (id: string) => TABLE.decl(id) }
    const read = (ext: string, ...args: TsirExpr[]) => readByIndex({ k: "extCall", ext, args, type: list(NUM), span } as unknown as TsirExpr, decls)
    const [object, other] = [variable(ref("t:a.ts#Length")), variable(ref("t:a.ts#One"))]
    expect(read("x:es/Array#from", object, callback([]))).toBe(object)
    // A call that has a model reads the same object.
    expect(readByIndex({ k: "libCall", model: "lib:es/Array#from", form: null, args: [object], type: list(NUM), span } as unknown as TsirExpr, decls)).toBe(object)
    for (const no of [read("x:es/Array#from", other), read("x:es/Array#from", variable(list(NUM))), read("x:es/Array#from", variable(STR)), read("x:es/Array#from"), read("x:es/Array#of", object), read("x:es/Object#keys", object), read("x:es/Object#freeze", object), read("x:es/Array#prototype.concat", object), read("x:pkg/f", object), readByIndex(object, decls)]) expect(no).toBeUndefined()
  })

  it("the operand read by index is named wherever such an object is judged: in a union and in an option too (T-P6-355)", () => {
    const named = (type: TsirType) => {
      const operand = variable(type)
      return readByIndex(call("x:es/Array#from", null, operand), { resolve: (id) => TABLE.decl(id) }) === operand
    }
    const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undefined" }) as unknown as TsirType
    for (const type of [ref("t:a.ts#TextOrLength"), ref("t:a.ts#LoopLength"), option(ref("t:a.ts#Length")), option(ref("t:a.ts#TextOrLength"))]) expect(named(type), JSON.stringify(type)).toBe(true)
    for (const type of [ref("t:a.ts#Loop"), option(list(NUM)), ref("t:a.ts#U")]) expect(named(type), JSON.stringify(type)).toBe(false)
    // A union told apart by a tag is judged nowhere: its keys are lost.
    expect(argumentOf("x:es/Array#from", ref("t:a.ts#U"))).toEqual({ lost: "keys" })
  })

  it("the elements of an object read by index are its constants too, each with its value (EL-COMP-018)", () => {
    const from = (length: TsirExpr, f: TsirExpr) => judged("x:es/Array#from", null, object("Literals", ["length", length], ["0", literal("a", STR)], ["1", x], ["2", literal(false, BOOL)], ["name", literal("n", STR)]), f).args[1]
    const keys = [{ name: "1", type: STR }, { name: "0", type: { k: "lit", value: "a" }, constant: "a" }, { name: "2", type: { k: "lit", value: false }, constant: false }]
    expect(from(variable(NUM), callback([STR]))).toEqual(calls({ k: "indices", of: 0, keys, elem: STR }, ["element"]))
    expect(from(literal(3, NUM), callback([STR]))).toEqual(calls({ k: "members", of: 0, keys: [keys[1]!, keys[0]!, keys[2]!], elem: STR }, ["element"]))
  })

  it("a replacer gets the match, its position and the text; a replacer of `JSON.stringify` the value, once, when its answer is a scalar", () => {
    const replace = (pattern: TsirExpr, f: TsirExpr, member = "replace") => judged(`x:es/String#prototype.${member}`, variable(STR), pattern, f).args[1]
    const [text, regexp] = [variable(STR), variable({ k: "lib", model: "lib:es/RegExp", args: [] } as unknown as TsirType)]
    const matches = (all = false) => ({ k: "matches", pattern: 0, all })
    expect(replace(text, callback([], STR))).toEqual(calls(matches(), []))
    expect(replace(text, callback([STR, NUM, STR], STR), "replaceAll")).toEqual(calls(matches(true), [{ operand: 0 }, "element", RECEIVER]))
    expect(replace(text, callback([list(STR)], STR, true))).toEqual(calls(matches(), [{ operand: 0 }, "element", RECEIVER]))
    expect(replace(text, callback([STR], NUM))).toEqual(calls(matches(), [{ operand: 0 }], WHOLE))
    expect(replace(text, callback([STR], ref("t:a.ts#One")))).toEqual({ lost: "code" })
    const json = (value: TsirType, f: TsirExpr) => judged("x:es/JSON#stringify", null, variable(value), f).args[1]
    expect(json(NUM, callback([STR, NUM], NUM))).toEqual(calls({ k: "once" }, ["emptyKey", { operand: 0 }], WHOLE))
    expect(json(NUM, maybe(callback([STR], STR)))).toEqual(calls({ k: "once" }, ["emptyKey"], NONE, true))
    expect(json(list(NUM), callback([STR], STR))).toEqual(calls({ k: "once" }, ["emptyKey"]))
    expect([json(list(NUM), callback([STR, NUM], STR)), json(NUM, callback([STR], list(NUM)))]).toEqual([{ lost: "code" }, { lost: "code" }])
    // The match is a text, but nothing says how often a regular expression matches.
    expect(replace(regexp, callback([STR, NUM], STR))).toEqual({ lost: "code" })
    expect(replace(regexp, callback([STR], STR))).toEqual({ lost: "code" })
  })

  const object = (name: string, ...fields: (readonly [name: string, value: TsirExpr])[]): TsirExpr => ({ k: "object", decl: `t:a.ts#${name}`, fields: fields.map(([field, value]) => ({ name: field, value })), type: ref(`t:a.ts#${name}`), span }) as unknown as TsirExpr
  const [x, one] = [literal("x", STR), literal(1, NUM)]

  it("the tag of a variant is a key its record leaves out: its order is lost, its value is fixed by the type", () => {
    const at = (ext: string, name: string) => argumentOf(ext, ref(`t:a.ts#${name}`))
    for (const ext of ["x:es/JSON#stringify", "x:es/Object#keys"]) {
      expect(at(ext, "UX"), ext).toEqual({ lost: "keys" })
      expect(at(ext, "BT"), ext).toEqual({ check: { k: "none" }, fixed: 'type:{"ok":true}' })
      expect(argumentOf(ext, ref("t:a.ts#U")), ext).toEqual({ lost: "keys" })
    }
    expect(["UX", "UY"].map((name) => at("x:es/Object#hasOwn", name))).toEqual([{ check: { k: "none" }, fixed: 'type:{"k":"x"}' }, { lost: "keys" }])
    // Wherever it is held.
    expect(argumentOf("x:es/JSON#stringify", list(ref("t:a.ts#UX")))).toEqual({ lost: "keys" })
    expect(argumentOf("x:es/JSON#stringify", list(ref("t:a.ts#BT")))).toEqual({ check: { k: "none" }, fixed: 'type:[{"ok":true}]' })
    expect(argumentOf("x:es/JSON#stringify", { k: "tuple", elems: [NUM, ref("t:a.ts#BT")], readonly: true } as TsirType)).toEqual({ check: { k: "tuple", items: [WHOLE, { k: "none" }], type: { k: "tuple", elems: [NUM, ref("t:a.ts#BT")], readonly: true } }, fixed: 'type:[,{"ok":true}]' })
    // A tag the record keeps is one of its fields; two tags at one key are none that is known.
    expect(at("x:es/Object#keys", "One")).toEqual(KEPT)
    expect(["x:es/JSON#stringify", "x:es/Object#hasOwn"].map((ext) => at(ext, "BF"))).toEqual([{ lost: "keys" }, { lost: "keys" }])
    // A table that only resolves an id cannot say that a record is no variant.
    const byId = new Map(DECLS.map((d) => [d.id as string, d] as const))
    expect(externalOperands(call("x:es/Object#keys", null, variable(ref("t:a.ts#One"))), typeTable({ resolve: (id) => byId.get(id) }), UNKNOWN_NAMES).args).toEqual([{ lost: "keys" }])
  })

  it("the tag a written variant has is fixed with its value and its place", () => {
    const json = (value: TsirExpr) => judged("x:es/JSON#stringify", null, value).args[0]
    expect(json(object("UX", ["k", x], ["v", one]))).toEqual({ check: { k: "none" }, fixed: '{"k":"x","v":}type:{"k":"x"}' })
    expect(json(object("UX", ["v", variable(NUM)], ["k", x]))).toEqual({ check: { k: "fields", fields: [{ name: "v", check: WHOLE }, { name: "k", check: { k: "none" } }] }, fixed: '{"v":,"k":"x"}type:{"k":"x"}' })
    expect(json(object("UX", ["v", one], ["other", x]))).toEqual({ lost: "keys" })
    expect(json(object("BF", ["ok", x]))).toEqual({ lost: "keys" })
    // At the union, or at a place that may be empty, the check is that of the variant or of the value there.
    const items = (elem: TsirType, value: TsirExpr): TsirExpr => ({ k: "array", items: [{ k: "item", value }], type: list(elem), span }) as unknown as TsirExpr
    const variant = object("UX", ["k", x], ["v", variable(NUM)])
    const fields = { k: "fields", fields: [{ name: "k", check: { k: "none" } }, { name: "v", check: WHOLE }] }
    expect(json(items(ref("t:a.ts#U"), variant))).toEqual({ check: { k: "items", items: [{ k: "variant", union: "t:a.ts#U", tag: "x", check: fields }] }, fixed: '[{"k":"x","v":}]' })
    expect(json(items({ k: "option", some: ref("t:a.ts#UX"), none: "null" } as TsirType, variant))).toEqual({ check: { k: "items", items: [{ k: "option", some: fields, none: "null" }] }, fixed: '[{"k":"x","v":}]type:[option[{"k":"x"}]]' })
    expect(json(items(ref("t:a.ts#U"), object("UX", ["k", x], ["v", one])))).toEqual({ check: { k: "none" }, fixed: '[{"k":"x","v":}]' })
    expect(json(items(ref("t:a.ts#U"), object("Two", ["a", one], ["b", one])))).toEqual({ lost: "keys" })
  })

  it("`Object.assign` moves the tag of its target and of its sources into the result", () => {
    const assign = (target: string, source: string) => judged("x:es/Object#assign", null, variable(ref(`t:a.ts#${target}`)), variable(ref(`t:a.ts#${source}`))).args
    expect(assign("UX", "UX")).toEqual([{ check: { k: "none" }, fixed: 'type:{"k":"x"}' }, { check: { k: "none" }, fixed: 'type:{"k":"x"}' }])
    // An absent key of the target stays absent; one of a source leaves the target's value.
    expect(assign("Maybe", "Maybe")).toEqual([KEPT, { lost: "keys" }])
    // The values of the target are moved, whatever it is and whether it is written or not.
    const target = (value: TsirExpr) => judged("x:es/Object#assign", null, value).args[0]
    expect(target(object("One", ["a", variable(NUM)]))).toEqual(KEPT)
    expect([list(NUM), NUM].map((type) => target(variable(type)))).toEqual([KEPT, KEPT])
    const map = (plain: boolean) => variable({ k: "map", key: STR, value: NUM, readonly: false, ...(plain ? { plain } : {}) } as unknown as TsirType)
    expect([true, false].map((plain) => judged("x:es/Object#assign", null, map(plain)).args[0])).toEqual([PLAIN, KEPT])
  })

  it("the entries of a `Map` are its keys as property keys and its values, moved", () => {
    const entries = (key: TsirType, value: TsirType) => argumentOf("x:es/Object#fromEntries", { k: "map", key, value, readonly: false } as TsirType)
    expect([entries(STR, NUM), entries(STR, ref("t:a.ts#Two"))]).toEqual([KEPT, KEPT])
    expect(entries(NUM, NUM)).toEqual({ check: { k: "map", key: WHOLE, value: { k: "none" } } })
  })

  it("the update of a local builder, which is an assignment and no constant, loses nothing", () => {
    // So the front end needs no exception for one.
    const receivers = { Array: [list(NUM), list(ref("t:a.ts#Two")), list({ k: "fn", params: [], result: NUM, throws: null })], Map: [{ k: "map", key: NUM, value: ref("t:a.ts#Two"), readonly: false }], Set: [{ k: "set", elem: NUM, readonly: false }] } as unknown as Record<string, TsirType[]>
    for (const [owner, types] of Object.entries(receivers)) {
      for (const { ref: row } of catalogueRows().filter((r) => r.ref.owner === owner && r.facts.rebinds !== null)) {
        for (const type of types) {
          const element = variable(type.k === "array" ? type.elem : NUM)
          const args = row.member === "splice" ? [variable(NUM), variable(NUM), element] : row.member === "set" ? [variable(NUM), variable(ref("t:a.ts#Two"))] : row.member === "clear" || row.member === "pop" || row.member === "shift" ? [] : [element]
          const { receiver, args: judgedArgs } = judged(`x:es/${owner}#prototype.${row.member}`, variable(type), ...args)
          expect([receiver, ...judgedArgs].filter((o) => o === undefined || "lost" in o), `${owner}#${row.member}`).toEqual([])
        }
      }
    }
  })

  /** Two types of one encoding, of which each says what the other does not, and what the text of each is. */
  const field = (name: string, type: TsirType, optional = false) => ({ name, type, optional })
  const option = (some: TsirType, none: string): TsirType => ({ k: "option", some, none }) as unknown as TsirType
  const fn = (params: readonly TsirType[], result: TsirType, rest = false): TsirType => ({ k: "fn", params, result, throws: null, ...(rest ? { rest } : {}) }) as unknown as TsirType
  const mapOf = (value: TsirType, plain = false): TsirType => ({ k: "map", key: STR, value, ...(plain ? { plain } : {}) }) as unknown as TsirType
  const [UNDEF, NULL] = [{ k: "undef" }, { k: "null" }] as const satisfies readonly TsirType[]
  const [EMPTY, ERROR, FAULT] = [{ k: "tuple", elems: [], readonly: true }, { k: "opaque", origin: { k: "lib", name: "es/Error" } }, { k: "opaque", origin: { k: "lib", name: "es/RangeError" } }] as unknown as TsirType[]
  const inner = (name: string, type: TsirType) => ({ k: "record", id: `t:w.ts#${name}`, name, fields: [field("w", type)], exact: true, span })
  const PAIRS: readonly (readonly [what: string, a: TsirType, b: TsirType, says: readonly [string, string]])[] = [
    ["tag", ref("t:w.ts#X"), ref("t:w.ts#Y"), ['{"k":"x"}', '{"k":"y"}']],
    ["heldTag", ref("t:w.ts#HeldX"), ref("t:w.ts#HeldY"), ['{"w":{"k":"x"}}', '{"w":{"k":"y"}}']],
    ["nil", ref("t:w.ts#Null"), ref("t:w.ts#Undefined"), ['{"w":null[]}', ""]],
    ["nilAlone", ref("t:w.ts#OnlyNull"), ref("t:w.ts#OnlyUndefined"), ['{"w":null}', ""]],
    ["nilOfNil", ref("t:w.ts#NullIn"), ref("t:w.ts#NullOut"), ['{"w":option[null[]]}', '{"w":null[]}']],
    ["nilOfVariant", ref("t:w.ts#M"), ref("t:w.ts#N"), ['{"a":{"w":null[]},}', ""]],
    ["nilOfAlias", ref("t:w.ts#NullAlias"), ref("t:w.ts#UndefinedAlias"), ["null[]", ""]],
    ["member", ref("t:w.ts#SumX"), ref("t:w.ts#SumY"), ['[,{"k":"x"}]', '[,{"k":"y"}]']],
    ["empty", ref("t:w.ts#Empty"), ref("t:w.ts#OnlyUndefined"), ['{"w":[]}', ""]],
    ["plain", ref("t:w.ts#Plain"), ref("t:w.ts#Mapped"), ['{"w":plain[,]}', ""]],
    ["rest", ref("t:w.ts#Rest"), ref("t:w.ts#Function"), ['{"w":rest[,,]}', ""]],
    ["class", ref("t:w.ts#Error"), ref("t:w.ts#RangeError"), ['{"w":{"k":"lib","name":"es/Error"}}', '{"w":{"k":"lib","name":"es/RangeError"}}']],
  ]
  const WALK = programTypeTable([{ types: [
    { k: "record", id: "t:w.ts#X", name: "X", fields: [field("v", NUM)], exact: true, span },
    { k: "record", id: "t:w.ts#Y", name: "Y", fields: [field("v", NUM)], exact: true, span },
    { k: "union", id: "t:w.ts#XY", name: "XY", tagField: "k", variants: [{ tag: "x", record: "t:w.ts#X" }, { tag: "y", record: "t:w.ts#Y" }], span },
    inner("HeldX", ref("t:w.ts#X")), inner("HeldY", ref("t:w.ts#Y")), inner("HeldXY", ref("t:w.ts#XY")),
    inner("Null", option(STR, "null")), inner("Undefined", option(STR, "undef")), inner("OnlyNull", NULL), inner("OnlyUndefined", UNDEF),
    inner("NullIn", option(ref("t:w.ts#NullAlias"), "undef")), inner("NullOut", option(ref("t:w.ts#UndefinedAlias"), "null")),
    { k: "alias", id: "t:w.ts#NullAlias", name: "NullAlias", target: option(STR, "null"), span },
    { k: "alias", id: "t:w.ts#UndefinedAlias", name: "UndefinedAlias", target: option(STR, "undef"), span },
    // The records of a union lose their tag to it, and nothing else.
    ...["M", "N"].flatMap((name, i) => [inner(`${name}A`, option(STR, i === 0 ? "null" : "undef")), inner(`${name}B`, STR), { k: "union", id: `t:w.ts#${name}`, name, tagField: "k", variants: [{ tag: "a", record: `t:w.ts#${name}A` }, { tag: "b", record: `t:w.ts#${name}B` }], span }]),
    ...["X", "Y"].map((name) => ({ k: "typeofUnion", id: `t:w.ts#Sum${name}`, name: `Sum${name}`, members: [STR, ref(`t:w.ts#${name}`)], span })),
    { k: "typeofUnion", id: "t:w.ts#SumNull", name: "SumNull", members: [STR, NULL], span },
    { k: "enum", id: "t:w.ts#Texts", name: "Texts", members: ["m", "n"], span },
    inner("Empty", EMPTY!), inner("Plain", mapOf(NUM, true)), inner("Mapped", mapOf(NUM)),
    inner("Rest", fn([list(NUM)], STR, true)), inner("Function", fn([list(NUM)], STR)), inner("Error", ERROR!), inner("RangeError", FAULT!),
    // One that holds itself, and a chain whose text is as long as the chain.
    { k: "record", id: "t:w.ts#Loop", name: "Loop", fields: [field("next", option(ref("t:w.ts#Loop"), "null"))], exact: true, span },
    ...Array.from({ length: 60 }, (_, i) => ({ k: "record", id: `t:w.ts#C${i}`, name: `C${i}`, fields: [field("l", i === 0 ? NULL : ref(`t:w.ts#C${i - 1}`)), field("r", i === 0 ? NULL : ref(`t:w.ts#C${i - 1}`))], exact: true, span })),
  ] } as never])

  it("a type says what its encoding does not, wherever it is held", () => {
    for (const [what, a, b, says] of PAIRS) expect([typeSays(a, WALK), typeSays(b, WALK)], what).toEqual(says)
    // A union has the tags of its members, and the signature of the constant the nils outside every declaration.
    for (const type of [ref("t:w.ts#XY"), ref("t:w.ts#HeldXY"), option(STR, "null"), NULL, list(option(STR, "null")), fn([NULL], STR), option(STR, "both"), { k: "set", elem: STR } as TsirType, mapOf(NUM), NUM]) expect(typeSays(type, WALK), JSON.stringify(type)).toBe("")
    const X = ref("t:w.ts#X")
    const held = (type: TsirType) => typeSays(type, WALK)
    expect([list(X), { k: "set", elem: X } as TsirType, mapOf(X), mapOf(X, true), option(X, "undef"), option(X, "both"), fn([X], STR), fn([STR], X), { k: "tuple", elems: [NUM, X], readonly: true } as TsirType, { ...fn([], STR), throws: X } as TsirType].map(held)).toEqual(['[{"k":"x"}]', 'set[{"k":"x"}]', 'map[,{"k":"x"}]', 'plain[,{"k":"x"}]', 'option[{"k":"x"}]', 'option[{"k":"x"}]', 'fn[{"k":"x"},,]', 'fn[,{"k":"x"},]', '[,{"k":"x"}]', 'fn[,{"k":"x"}]'])
    expect(held({ k: "lib", model: "pkg:effect/Option#Option", args: [X] } as unknown as TsirType)).toBe('"pkg:effect/Option#Option"[{"k":"x"}]')
    expect(["es/Date", "es/RegExp", "unknown", "es/Error"].map((name) => held({ k: "opaque", origin: { k: "lib", name } } as unknown as TsirType))).toEqual(["", "", "", '{"k":"lib","name":"es/Error"}'])
    expect(held(ref("t:w.ts#Loop"))).toBe('#0={"next":null[#0]}')
    expect(held(ref("t:w.ts#C59"))!.length).toBeLessThan(2000)
    // One declaration met twice, which says nothing, says nothing again.
    expect(held({ k: "tuple", elems: [ref("t:w.ts#MB"), ref("t:w.ts#MB"), ref("t:w.ts#Null"), ref("t:w.ts#Null")], readonly: true } as TsirType)).toBe('[#0={"k":"b"},#0,#1={"w":null[]},#1]')
    // A reference names what the text shows: a declaration that says nothing before it (`w`, a union of texts) moves no number.
    const four = (w: TsirType, last: string) => ({ k: "tuple", elems: [w, X, ref("t:w.ts#Y"), ref(last)], readonly: true }) as TsirType
    expect([four(ref("t:w.ts#Texts"), "t:w.ts#X"), four(STR, "t:w.ts#X"), four(ref("t:w.ts#Texts"), "t:w.ts#Y"), four(STR, "t:w.ts#Y")].map(held)).toEqual(['[,#0={"k":"x"},{"k":"y"},#0]', '[,#0={"k":"x"},{"k":"y"},#0]', '[,{"k":"x"},#0={"k":"y"},#0]', '[,{"k":"x"},#0={"k":"y"},#0]'])
    // The signature shows no nil that a library type or a declaration holds.
    expect([{ k: "lib", model: "pkg:effect/Option#Option", args: [option(STR, "null")] } as unknown as TsirType, ref("t:w.ts#SumNull")].map(held)).toEqual(['"pkg:effect/Option#Option"[null[]]', "[,null]"])
    // The front end refuses a key that says something; one from elsewhere is told apart.
    expect([{ k: "map", key: X, value: NUM }, { k: "map", key: X, value: NUM, plain: true }].map((type) => held(type as unknown as TsirType))).toEqual(['map[{"k":"x"},]', 'plain[{"k":"x"},]'])
    // What is not known: a declaration that is missing, and a record that two unions give two values of one tag.
    expect([typeSays(list(ref("t:a.ts#Missing")), TABLE), typeSays(list(ref("t:a.ts#BF")), TABLE)]).toEqual([undefined, undefined])
    // A type that is written once (T-P6-382) is said by its name, when each of its parts can be said.
    const pairs = (leaf: TsirType): TsirType => Array.from({ length: 4 }).reduce<TsirType>((t) => ({ k: "tuple", elems: [t, t], readonly: true }), leaf)
    expect([typeSays(pairs(ref("t:a.ts#Missing")), TABLE), typeSays(pairs(ref("t:a.ts#BF")), TABLE)]).toEqual([undefined, undefined])
    expect(typeSays(pairs(STR), TABLE)).toMatch(/^"Tuple-[0-9a-f]{64}"$/)
    // Nothing may be moved then, whatever reads it, and no result has that type.
    const lost = { lost: "uninterpreted" }
    expect([receiverOf("x:es/Array#prototype.toReversed", list(ref("t:a.ts#BF"))), argumentOf("x:es/Array#of", ref("t:a.ts#Missing"))]).toEqual([lost, lost])
    expect(externalOperands({ ...call("x:es/Array#from", null, xs), type: list(ref("t:a.ts#BF")) } as ExternalCall, TABLE, UNKNOWN_NAMES)).toEqual({ args: [KEPT], result: lost })
    // The receiver of an optional chain is the value the chain is called on.
    expect(judged("x:es/Array#prototype.toReversed", variable(option(list(ref("t:a.ts#UX")), "undef"))).receiver).toEqual({ ...KEPT, fixed: 'type:[{"k":"x"}]' })
  })

  it("no member of the catalogue moves, iterates or owns an operand, or gives a result, whose type says more than the constant's name", () => {
    /** What the operand may be: a value, and what holds one. */
    const held = (type: TsirType): readonly TsirType[] => [type, list(type), list(list(type)), { k: "tuple", elems: [type, STR], readonly: true }, { k: "tuple", elems: [type], readonly: true }, list({ k: "tuple", elems: [STR, type], readonly: false }), mapOf(type), mapOf(type, true), { k: "set", elem: type }, option(type, "undef"), fn([type], NUM), fn([], type)] as unknown as TsirType[]
    const externals = [...catalogueRows().map(({ ref: row }) => ({ ext: `x:es/${row.owner}#${row.placement === "instance" ? "prototype." : ""}${row.member}`, instance: row.placement === "instance" })), { ext: "x:pkg/source#f", instance: false }]
    const callOf = (ext: string, receiver: TsirType | null, args: readonly TsirType[], result: TsirType): ExternalCall => ({ ...call(ext, receiver === null ? null : variable(receiver), ...args.map(variable)), type: result }) as ExternalCall
    /** The text of a call in the constant's name; `null`: the call is refused. */
    const nameOf = (one: ExternalCall): string | null => {
      const operands = externalOperands(one, WALK, UNKNOWN_NAMES)
      const all = [operands.receiver, ...operands.args, operands.result]
      return all.some((o) => o !== undefined && "lost" in o) ? null : JSON.stringify(all.map((o) => (o as { readonly fixed?: string } | undefined)?.fixed ?? null))
    }
    const callback = fn([], STR)
    const [kept, converted] = [new Set<string>(), new Set<string>()]
    let judgedCalls = 0
    for (const { ext, instance } of externals) {
      for (const [what, a, b] of PAIRS) {
        // Each thing a type says, of the operand itself; one of them, in everything that may hold it.
        for (const [i, of] of (what === "tag" ? held(a) : [a]).entries()) {
          const other = held(b)[i]!
          /** The calls that hold the operand in one place each. */
          const calls = (type: TsirType): readonly (readonly [receiver: TsirType | null, args: readonly TsirType[], result: TsirType])[] => [
            ...(instance ? [[type, [], STR], [type, [callback], STR], [list(STR), [type], STR], [mapOf(STR), [STR, type], STR]] as const : [[null, [type], STR], [null, [type, callback], STR], [null, [STR, type], STR], [null, [STR, STR, type], STR]] as const),
            [instance ? list(STR) : null, [], type],
          ]
          calls(of).forEach((first, place) => {
            const pair = [callOf(ext, ...first), callOf(ext, ...calls(other)[place]!)] as const
            const [one, two] = [nameOf(pair[0]), nameOf(pair[1])]
            judgedCalls += 1
            if (one === null || two === null) return
            kept.add(ext)
            // An argument that lands converted at one type, that of its place, is one operand of one type.
            const [at, atOther] = pair.map((c) => JSON.stringify(BUILTIN_FLOW_FACTS.parameterTypes(c, WALK)?.[first[1].indexOf(of)]))
            if (at !== undefined && at === atOther) return void converted.add(ext)
            if (one === two) expect.fail(`${ext}: ${what}, form ${i}, place ${place}: two operands of one encoding, and one name ${one}`)
          })
        }
      }
    }
    expect(judgedCalls).toBeGreaterThan(20000)
    expect(converted).toContain("x:es/Array#prototype.concat")
    // The walk is not empty: the members the front end keeps as externals that move an operand are kept here too.
    for (const ext of ["Array#from", "Array#of", "Object#values", "Object#entries", "Object#fromEntries", "Object#assign", "Object#freeze", "Map#groupBy", "Array#prototype.concat", "Array#prototype.toReversed", "Array#prototype.with", "Map#prototype.getOrInsert", "Map#prototype.entries", "Set#prototype.values"]) expect(kept, ext).toContain(`x:es/${ext}`)
  })

  const lib = (...args: TsirType[]): TsirType => ({ k: "lib", model: "lib:es/SetIterator", args }) as unknown as TsirType
  // `More` declares a key that `Few` does not: an object of the type `Few` may hold it, and its encoding does not.
  const KEY_TYPES = [
    { k: "record", id: "t:k.ts#Few", name: "Few", fields: [field("v", NUM)], exact: true, span },
    { k: "record", id: "t:k.ts#More", name: "More", fields: [field("v", NUM), field("k", STR, true)], exact: true, span },
    { k: "record", id: "t:k.ts#Claimed", name: "Claimed", fields: [field("v", NUM), field("k", STR)], exact: true, span },
    { k: "record", id: "t:k.ts#Only", name: "Only", fields: [field("k", STR)], exact: true, span },
    { k: "record", id: "t:k.ts#Exactly", name: "Exactly", fields: [field("k", { k: "lit", value: "x" } as TsirType), field("n", NUM)], exact: true, span },
    ...[["Few", ref("t:k.ts#Few")], ["More", ref("t:k.ts#More")]].map(([name, type]) => ({ k: "record", id: `t:k.ts#In${name as string}`, name: `In${name as string}`, fields: [field("i", type as TsirType, true)], exact: true, span })),
    { k: "record", id: "t:k.ts#Groups", name: "Groups", fields: [field("a", list(ref("t:k.ts#More")), true)], exact: true, span },
    { k: "record", id: "t:k.ts#A", name: "A", fields: [field("n", NUM)], exact: true, span },
    { k: "record", id: "t:k.ts#B", name: "B", fields: [field("v", NUM)], exact: true, span },
    { k: "union", id: "t:k.ts#AB", name: "AB", tagField: "k", variants: [{ tag: "x", record: "t:k.ts#A" }, { tag: "y", record: "t:k.ts#B" }], span },
    { k: "record", id: "t:k.ts#B2", name: "B2", fields: [field("v", NUM), field("z", STR, true)], exact: true, span },
    { k: "union", id: "t:k.ts#AB2", name: "AB2", tagField: "k", variants: [{ tag: "x", record: "t:k.ts#A" }, { tag: "y", record: "t:k.ts#B2" }], span },
    { k: "record", id: "t:k.ts#Tagged", name: "Tagged", fields: [field("k", STR), field("n", NUM), field("v", NUM)], exact: true, span },
    // `k` is a constant of the type (EL-COMP-018); `Texted` says of it that it is a text.
    ...["x", "y"].map((value) => ({ k: "record", id: `t:k.ts#Const${value}`, name: `Const${value}`, fields: [field("v", NUM)], constants: [{ name: "k", value }], exact: true, span })),
    { k: "record", id: "t:k.ts#Texted", name: "Texted", fields: [field("v", NUM), field("k", STR)], exact: true, span },
    { k: "record", id: "t:k.ts#Full", name: "Full", fields: [field("v", NUM), field("k", { k: "lit", value: "x" } as TsirType)], exact: true, span },
    ...["Few", "More"].map((name) => ({ k: "typeofUnion", id: `t:k.ts#TextOr${name}`, name: `TextOr${name}`, members: [STR, ref(`t:k.ts#${name}`)], span })),
    ...["Few", "More"].map((name) => ({ k: "alias", id: `t:k.ts#${name}Alias`, name: `${name}Alias`, target: list(ref(`t:k.ts#${name}`)), span })),
    { k: "alias", id: "t:k.ts#Tree", name: "Tree", target: list(ref("t:k.ts#Tree")), span },
    { k: "record", id: "t:k.ts#FewLoop", name: "FewLoop", fields: [field("next", ref("t:k.ts#FewLoop"), true)], exact: true, span },
    { k: "record", id: "t:k.ts#MoreLoop", name: "MoreLoop", fields: [field("next", ref("t:k.ts#MoreLoop"), true)], exact: true, span },
    { k: "enum", id: "t:k.ts#Texts", name: "Texts", members: ["m", "n"], span },
    { k: "record", id: "t:k.ts#InLib", name: "InLib", fields: [field("i", lib(ref("t:k.ts#More")))], exact: true, span },
    { k: "record", id: "t:k.ts#Chain", name: "Chain", fields: [field("next", option(ref("t:k.ts#Chain"), "undef"))], exact: true, span },
    { k: "record", id: "t:k.ts#ChainMore", name: "ChainMore", fields: [field("next", option(ref("t:k.ts#ChainMore"), "undef")), field("k", STR, true)], exact: true, span },
    { k: "record", id: "t:k.ts#Two", name: "Two", fields: [field("v", NUM)], exact: true, span },
    ...["x", "y"].map((tag) => ({ k: "union", id: `t:k.ts#Two${tag}`, name: `Two${tag}`, tagField: "k", variants: [{ tag, record: "t:k.ts#Two" }], span })),
    { k: "typeofUnion", id: "t:k.ts#FewOrPlain", name: "FewOrPlain", members: [ref("t:k.ts#Few"), mapOf(NUM, true)], span },
    { k: "record", id: "t:k.ts#Both", name: "Both", fields: [field("a", ref("t:k.ts#Few")), field("b", ref("t:k.ts#More"))], exact: true, span },
    { k: "record", id: "t:k.ts#SameGroups", name: "SameGroups", fields: [field("a", list(ref("t:k.ts#Few")), true)], exact: true, span },
  ]
  const KEYS = programTypeTable([{ types: KEY_TYPES } as never])
  const at = (name: string): TsirType => ref(`t:k.ts#${name}`)
  const [FEW, MORE, UNKNOWN] = [at("Few"), at("More"), { k: "opaque", origin: { k: "lib", name: "unknown" } } as unknown as TsirType]
  const tupleOf = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true }) as TsirType
  const setOf = (elem: TsirType): TsirType => ({ k: "set", elem, readonly: false }) as TsirType
  const callAt = (ext: string, receiver: TsirExpr | null, args: readonly TsirExpr[], result: TsirType, types = KEYS) => externalOperands({ ...call(ext, receiver, ...args), type: result } as ExternalCall, types, UNKNOWN_NAMES)
  /** What `Array.of<to>(from)` answers of its operand. */
  const given = (from: TsirType | TsirExpr, to: TsirType) => callAt("x:es/Array#of", null, ["span" in from ? (from as TsirExpr) : variable(from as TsirType)], list(to)).args[0]
  /** The same of an object that holds the value, moved to one that holds the place. */
  const heldGiven = (from: TsirType, to: TsirType) => {
    const [source, target] = [["Source", from], ["Target", to]].map(([name, type]) => ({ k: "record", id: `t:k.ts#${name as string}`, name, fields: [field("i", type as TsirType)], exact: true, span }))
    return callAt("x:es/Array#of", null, [variable(at("Source"))], list(at("Target")), programTypeTable([{ types: [...KEY_TYPES, source, target] } as never])).args[0]
  }
  const UNSEEN = { lost: "keys" }

  it("a value is not moved to a type that declares a key it may hold unseen, at any depth and in any position", () => {
    const pairs: readonly (readonly [from: TsirType, to: TsirType])[] = [
      [FEW, MORE], [FEW, at("Claimed")], [FEW, option(MORE, "undef")], [option(FEW, "undef"), option(MORE, "both")],
      [list(FEW), list(MORE)], [tupleOf(NUM, FEW), tupleOf(NUM, MORE)], [tupleOf(NUM, FEW), list(at("TextOrMore"))], [tupleOf(FEW, NUM), mapOf(MORE)], [lib(FEW, NUM), { ...lib(NUM, MORE), model: "pkg:p#Other" } as unknown as TsirType], [setOf(FEW), setOf(MORE)], [mapOf(FEW), mapOf(MORE)], [mapOf(FEW, true), mapOf(MORE, true)],
      [at("InFew"), at("InMore")], [at("FewAlias"), at("MoreAlias")], [at("TextOrFew"), at("TextOrMore")], [FEW, at("TextOrMore")], [at("AB"), at("AB2")], [at("B"), at("AB2")], [at("AB"), at("Tagged")], [FEW, at("Constx")], [at("Texted"), at("Constx")],
      // A function takes what the other side gives.
      [fn([MORE], STR), fn([FEW], STR)], [fn([], FEW), fn([], MORE)], [{ ...fn([], STR), throws: FEW } as TsirType, { ...fn([], STR), throws: MORE } as TsirType],
      // A value of any type shows each key, a plain object too; one with a plain object's encoding gives its values.
      [FEW, UNKNOWN], [list(FEW), UNKNOWN], [at("TextOrFew"), UNKNOWN], [list(at("TextOrFew")), UNKNOWN], [FEW, mapOf(NUM, true)], [mapOf(FEW, true), at("InMore")], [UNKNOWN, MORE], [UNKNOWN, tupleOf(UNKNOWN, MORE)], [ERROR!, UNKNOWN], [ERROR!, at("Only")],
      // Nothing says what a library type does with its arguments.
      [lib(FEW), lib(MORE)], [lib(MORE), lib(FEW)], [list(FEW), lib(MORE)], [FEW, lib()], [FEW, lib(MORE)], [at("InFew"), at("InLib")],
    ]
    for (const [from, to] of pairs) expect([given(from, to), heldGiven(from, to)], JSON.stringify([from, to])).toEqual([UNSEEN, UNSEEN])
  })

  it("a tuple whose parts are one type again and again is asked for keys once (T-P6-382)", () => {
    const deep = (leaf: TsirType): TsirType =>
      Array.from({ length: 20 }).reduce<TsirType>((t) => {
        let reads = 0
        return { k: "tuple", readonly: true, get elems() { if (++reads > 1000) throw new Error("one tuple was read more than 1000 times"); return [t, t] } } as unknown as TsirType
      }, leaf)
    expect([given(UNKNOWN, deep(NUM)), given(deep(NUM), UNKNOWN)]).not.toContainEqual(UNSEEN)
    expect([given(UNKNOWN, deep(FEW)), given(deep(FEW), UNKNOWN)]).toEqual([UNSEEN, UNSEEN])
    expect(callAt("x:es/Array#prototype.flat", variable(list(deep(NUM))), [], list(NUM)).receiver).not.toEqual(UNSEEN)
  })

  it("a value whose keys the encoding has, or that has none, is moved", () => {
    const pairs: readonly (readonly [from: TsirType, to: TsirType])[] = [
      [MORE, MORE], [MORE, FEW], [list(MORE), list(FEW)], [FEW, option(FEW, "undef")], [fn([FEW], STR), fn([MORE], STR)], [mapOf(FEW), mapOf(FEW)], [mapOf(NUM, true), at("More")], [at("FewLoop"), at("MoreLoop")],
      [at("Constx"), at("Constx")], [at("Constx"), FEW], [at("Constx"), at("Full")], [at("Full"), at("Constx")], [at("Consty"), at("Constx")],
      // The other variants are of another tag.
      [at("A"), at("AB2")], [at("AB"), at("Exactly")], [at("Exactly"), at("AB2")],
      [NUM, UNKNOWN], [list(STR), UNKNOWN], [at("Texts"), UNKNOWN], [at("Texts"), STR], [{ k: "opaque", origin: { k: "lib", name: "es/Date" } } as unknown as TsirType, UNKNOWN], [lib(FEW), lib(FEW)], [at("Tree"), at("Tree")], [at("Tree"), UNKNOWN], [list(at("Texts")), UNKNOWN], [at("FewOrPlain"), at("FewOrPlain")], [fn([FEW], FEW), STR], [FEW, lib(FEW)], [mapOf(at("Both")), at("Both")], [list(at("Both")), at("Both")], [UNKNOWN, UNKNOWN],
      // Two unions give the record two tags: what its type says is not known, and it is lost for that.
      [at("Two"), MORE], [FEW, at("Two")],
    ]
    for (const [from, to] of pairs) expect([given(from, to), heldGiven(from, to)], JSON.stringify([from, to])).not.toContainEqual(UNSEEN)
  })

  it("an object the call writes has the keys it has there, and what it holds is judged as it is written", () => {
    const written = (name: string, ...fields: (readonly [name: string, value: TsirExpr])[]): TsirExpr => ({ k: "object", decl: `t:k.ts#${name}`, fields: fields.map(([key, value]) => ({ name: key, value })), type: at(name), span }) as unknown as TsirExpr
    const items = (type: TsirType, ...values: TsirExpr[]): TsirExpr => ({ k: "array", items: values.map((value) => ({ k: "item", value })), type, span }) as unknown as TsirExpr
    const [n, few] = [variable(NUM), variable(FEW)]
    const one = written("Few", ["v", n])
    expect([given(one, MORE), given(items(list(FEW), one, one), list(MORE)), given(items(tupleOf(FEW, NUM), one, n), tupleOf(MORE, NUM)), given(written("InFew"), at("InMore")), given(written("InFew", ["i", one]), at("InMore"))]).toEqual([KEPT, KEPT, KEPT, KEPT, KEPT])
    expect([given(written("Few", ["v", n], ["k", x]), MORE), given(items(list(FEW), one, few), list(MORE)), given(written("InFew", ["i", few]), at("InMore"))]).toEqual([UNSEEN, UNSEEN, UNSEEN])
    // A spread gives elements the call does not show.
    expect(given({ ...items(list(FEW), one), items: [{ k: "spread", value: variable(list(FEW)) }] } as unknown as TsirExpr, list(MORE))).toEqual(UNSEEN)
    // By position: a spread moves those after it.
    const spread = { ...items(tupleOf(NUM, NUM, FEW), n, few), items: [{ k: "spread", value: variable(tupleOf(NUM, NUM)) }, { k: "item", value: few }] } as unknown as TsirExpr
    const held = (value: TsirExpr, to: TsirType) => {
      const target = { k: "record", id: "t:k.ts#Target", name: "Target", fields: [field("i", to)], exact: true, span }
      const source = { ...target, id: "t:k.ts#Source", name: "Source", fields: [field("i", value.type)] }
      return callAt("x:es/Array#of", null, [written("Source", ["i", value])], list(at("Target")), programTypeTable([{ types: [...KEY_TYPES, source, target] } as never])).args[0]
    }
    expect([held(items(tupleOf(NUM, FEW), n, few), tupleOf(NUM, MORE)), held(spread, tupleOf(NUM, NUM, MORE)), held(items(tupleOf(NUM, FEW), n, one), tupleOf(NUM, MORE)), held(items(tupleOf(FEW, MORE), few, variable(MORE)), tupleOf(FEW, MORE))]).toEqual([UNSEEN, UNSEEN, KEPT, KEPT])
    // An element lands at the type its list declares, whose encoding leaves out what only its own type has.
    expect([held(items(list(FEW), variable(MORE)), list(MORE)), held(items(tupleOf(FEW), variable(MORE)), tupleOf(MORE))]).toEqual([UNSEEN, UNSEEN])
    const from = (ext: string, value: TsirExpr, result: TsirType) => callAt(ext, null, [value], result).args[0]
    expect([from("x:es/Array#from", items(list(FEW), one), list(MORE)), from("x:es/Object#values", written("InFew", ["i", one]), list(MORE))]).not.toContainEqual(UNSEEN)
    expect(from("x:es/Array#from", spread, list(MORE))).toEqual(UNSEEN)
    const orNone = (value: TsirExpr): TsirExpr => ({ ...value, type: option(list(FEW), "undef") }) as TsirExpr
    expect([from("x:es/Array#from", orNone(items(list(FEW), one)), list(MORE)), from("x:es/Array#from", orNone(variable(list(FEW))), list(MORE))].map((judged) => JSON.stringify(judged) === JSON.stringify(UNSEEN))).toEqual([false, true])
    expect(callAt("x:es/Array#prototype.findLast", items(list(FEW), one), [], option(MORE, "undef")).receiver).not.toEqual(UNSEEN)
    // An argument that lands at a type of its position is one of that type there.
    expect(callAt("x:es/Array#prototype.with", variable(list(MORE)), [n, few], list(MORE)).args[1]).not.toEqual(UNSEEN)
    // The groups are the member's own object; and a list that holds itself is taken apart once.
    expect(callAt("x:es/Object#groupBy", null, [variable(list(FEW)), x], at("SameGroups")).args[0]).not.toEqual(UNSEEN)
    expect(callAt("x:es/Array#prototype.flat", variable(at("Tree")), [], list(NUM)).receiver).not.toEqual(UNSEEN)
    expect(from("x:es/Object#fromEntries", items(list(tupleOf(STR, FEW)), items(tupleOf(STR, FEW), x, one)), mapOf(MORE, true))).toEqual(KEPT)
    expect(from("x:es/Object#fromEntries", items(list(tupleOf(STR, FEW)), items(tupleOf(STR, FEW), x, few)), mapOf(MORE, true))).toEqual(UNSEEN)
  })

  it("an object that another is merged into the result from has its own keys only, and what it holds may have more", () => {
    const merged = (...values: TsirExpr[]) => callAt("x:es/Object#assign", null, values, at("ChainMore")).args
    const chain = (type: TsirType) => merged(variable(at("Two")), variable(type))[1]
    expect([callAt("x:es/Object#assign", null, [variable(at("A")), variable(FEW)], at("More")).args[1], chain(at("Chain"))]).toEqual([KEPT, UNSEEN])
    // A key the other operand gives replaces that of the target; the tag of a variant is one.
    const target = (source: string, result: string) => callAt("x:es/Object#assign", null, [variable(FEW), variable(at(source))], at(result)).args[0]
    expect([target("Only", "More"), target("A", "Exactly"), target("Few", "More")].map((judged) => JSON.stringify(judged) === JSON.stringify(UNSEEN))).toEqual([false, false, true])
  })

  it("no member moves an operand, or what it holds, to a place that declares more, whatever its row says", () => {
    // Each container of results may hold what each operand holds; a pair is moved whole, or taken apart by a member that makes an object.
    const results = [list(MORE), list(list(MORE)), list(tupleOf(STR, MORE)), mapOf(MORE), mapOf(list(MORE)), mapOf(MORE, true), at("Groups"), setOf(MORE), lib(MORE), lib(tupleOf(STR, MORE))]
    const PAIRS = list(tupleOf(STR, FEW))
    const holders = [list(FEW), setOf(FEW), mapOf(FEW), PAIRS, at("InFew")]
    const unsafe: string[] = []
    let calls = 0
    for (const { ref: row } of catalogueRows()) {
      const instance = row.placement === "instance"
      const ext = `x:es/${row.owner}#${instance ? "prototype." : ""}${row.member}`
      for (const holder of holders) {
        for (const result of holder === PAIRS && row.member !== "fromEntries" ? [list(tupleOf(STR, MORE)), lib(tupleOf(STR, MORE))] : results) {
          calls += 1
          const { receiver, args } = instance ? callAt(ext, variable(holder), [], result) : callAt(ext, null, [variable(holder)], result)
          const operand = instance ? receiver : args[0]
          if (!("lost" in operand!)) unsafe.push(`${row.owner} ${row.member} ${JSON.stringify([holder, result])}`)
        }
      }
    }
    expect(calls).toBeGreaterThan(10000)
    expect(new Set(unsafe)).toEqual(new Set())
  })
})

describe("readsVoid (T-P6-262)", () => {
  const VOID: TsirType = { k: "void" }
  const reads = (k: "extCall" | "libCall", id: string, receiver: TsirExpr | null, ...args: TsirExpr[]): boolean =>
    readsVoid({ k, [k === "extCall" ? "ext" : "model"]: id, ...(receiver === null ? {} : { receiver }), args, type: NUM, span } as never, TABLE)

  it("an external reads its operands; what an adapter models holds the value at the type the program says", () => {
    expect(reads("extCall", "x:pkg/source#f", null, variable(VOID))).toBe(true)
    expect(reads("extCall", "x:pkg/source#f", null, variable(NUM))).toBe(false)
    expect(reads("libCall", "pkg:effect/Effect#succeed", null, variable(VOID))).toBe(false)
  })

  it("every argument of `concat` may be a list", () => {
    expect(reads("extCall", "x:es/Array#concat", variable(list(VOID)), variable(list(VOID)), variable(VOID))).toBe(true)
    expect(reads("extCall", "x:es/Array#concat", variable(list(VOID)), variable(list(VOID)), variable(list(VOID)))).toBe(false)
  })
})
