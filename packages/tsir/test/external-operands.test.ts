import { describe, expect, it } from "vitest"
import { programTypeTable, typeTable, type TsirExpr, type TsirType, type TsirTypeDecl } from "../src/index.ts"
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
  { k: "record", id: "t:a.ts#UX", name: "UX", fields: [{ name: "v", type: NUM, optional: false }], exact: true, span },
  { k: "record", id: "t:a.ts#UY", name: "UY", fields: [{ name: "v", type: NUM, optional: true }], exact: true, span },
  { k: "union", id: "t:a.ts#U", name: "U", tagField: "k", variants: [{ tag: "x", record: "t:a.ts#UX" }, { tag: "y", record: "t:a.ts#UY" }], span },
  { k: "record", id: "t:a.ts#BT", name: "BT", fields: [], exact: true, span },
  { k: "record", id: "t:a.ts#BF", name: "BF", fields: [], exact: true, span },
  { k: "union", id: "t:a.ts#B", name: "B", tagField: "ok", variants: [{ tag: true, record: "t:a.ts#BT" }, { tag: false, record: "t:a.ts#BF" }], span },
  // A union told apart by a field its records keep, and one that gives a record another tag.
  { k: "union", id: "t:a.ts#Kept", name: "Kept", tagField: "a", variants: [{ tag: "a", record: "t:a.ts#One" }], span },
  { k: "union", id: "t:a.ts#Other", name: "Other", tagField: "ok", variants: [{ tag: true, record: "t:a.ts#BF" }], span },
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
    expect(of("x:es/Array#prototype.findLastIndex", 0, callback(2))).toEqual({ check: { k: "calls", of: "receiver", params: 2, answer: { k: "none" } } })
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
    const [none, whole] = [{ k: "none" }, WHOLE]
    expect(from(variable(STR), callback(1))).toEqual({ check: { k: "calls", of: 0, params: 1, answer: none } })
    expect(from(variable({ k: "set", elem: ref("t:a.ts#One"), readonly: false } as unknown as TsirType), callback(1))).toEqual({ lost: "code" })
    const tuple = (...elems: TsirType[]) => variable({ k: "tuple", elems, readonly: true } as unknown as TsirType)
    expect([from(tuple(NUM, NUM), callback(1)), from(tuple(NUM, STR), callback(1)), from(tuple(), callback(1))]).toEqual([{ check: { k: "calls", of: 0, params: 1, answer: none } }, { lost: "code" }, { lost: "code" }])
    // The answer is the key of a group: the run stops at a fraction there, and has no text for one that is moved.
    expect([STR, NUM].map((key) => from(xs, callback(1, key), "x:es/Map#groupBy"))).toEqual([none, whole].map((answer) => ({ check: { k: "calls", of: 0, params: 1, answer } })))
    expect([STR, NUM].map((key) => from(xs, callback(1, key), "x:es/Object#groupBy"))).toEqual([none, whole].map((answer) => ({ check: { k: "calls", of: 0, params: 1, answer } })))
    expect(from(xs, callback(1, NUM))).toEqual({ check: { k: "calls", of: 0, params: 1, answer: none } })
    // A `Map` tells two arrays apart by identity, an object has the text of one as its key.
    expect(["Map", "Object"].map((owner) => from(xs, callback(1, list(STR)), `x:es/${owner}#groupBy`))).toEqual([{ lost: "code" }, { check: { k: "calls", of: 0, params: 1, answer: none } }])
    expect(from(xs, callback(1, ref("t:a.ts#One")), "x:es/Object#groupBy")).toEqual({ lost: "code" })
    const replace = (pattern: TsirExpr, f: TsirExpr) => judged("x:es/String#prototype.replace", variable(STR), pattern, f).args[1]
    const replacer = (param: TsirType, result: TsirType) => variable({ k: "fn", params: [param], result, throws: null } as TsirType)
    expect(replace(variable(STR), callback(0, STR))).toEqual({ check: { k: "callsOn", of: 0, params: 0, answer: none } })
    expect(replace(variable(STR), replacer(STR, STR))).toEqual({ check: { k: "callsOn", of: 0, params: 1, answer: none } })
    // It takes the text as it is: a wider parameter would need a conversion no flow row gives.
    expect(replace(variable(STR), replacer(NUM, STR))).toEqual({ lost: "code" })
    expect(replace(variable(STR), callback(2, STR))).toEqual({ lost: "code" })
    expect(replace(variable({ k: "lib", model: "lib:es/RegExp", args: [] } as unknown as TsirType), replacer(STR, STR))).toEqual({ lost: "code" })
    expect(replace(variable(STR), replacer(STR, NUM))).toEqual({ check: { k: "callsOn", of: 0, params: 1, answer: whole } })
    expect(replace(variable(STR), replacer(STR, ref("t:a.ts#One")))).toEqual({ lost: "code" })
  })

  const object = (name: string, ...fields: (readonly [name: string, value: TsirExpr])[]): TsirExpr => ({ k: "object", decl: `t:a.ts#${name}`, fields: fields.map(([field, value]) => ({ name: field, value })), type: ref(`t:a.ts#${name}`), span }) as unknown as TsirExpr
  const [x, one] = [literal("x", STR), literal(1, NUM)]

  it("the tag of a variant is a key its record leaves out: its order is lost, its value is fixed by the type", () => {
    const at = (ext: string, name: string) => argumentOf(ext, ref(`t:a.ts#${name}`))
    for (const ext of ["x:es/JSON#stringify", "x:es/Object#keys"]) {
      expect(at(ext, "UX"), ext).toEqual({ lost: "keys" })
      expect(at(ext, "BT"), ext).toEqual({ check: { k: "none" }, fixed: '{"ok":true}' })
      expect(argumentOf(ext, ref("t:a.ts#U")), ext).toEqual({ lost: "keys" })
    }
    expect(["UX", "UY"].map((name) => at("x:es/Object#hasOwn", name))).toEqual([{ check: { k: "none" }, fixed: '{"k":"x"}' }, { lost: "keys" }])
    // Wherever it is held.
    expect(argumentOf("x:es/JSON#stringify", list(ref("t:a.ts#UX")))).toEqual({ lost: "keys" })
    expect(argumentOf("x:es/JSON#stringify", list(ref("t:a.ts#BT")))).toEqual({ check: { k: "none" }, fixed: '[{"ok":true}]' })
    expect(argumentOf("x:es/JSON#stringify", { k: "tuple", elems: [NUM, ref("t:a.ts#BT")], readonly: true } as TsirType)).toEqual({ check: { k: "tuple", items: [WHOLE, { k: "none" }] }, fixed: '[,{"ok":true}]' })
    // A tag the record keeps is one of its fields; two tags at one key are none that is known.
    expect(at("x:es/Object#keys", "One")).toEqual(KEPT)
    expect(["x:es/JSON#stringify", "x:es/Object#hasOwn"].map((ext) => at(ext, "BF"))).toEqual([{ lost: "keys" }, { lost: "keys" }])
    // A table that only resolves an id cannot say that a record is no variant.
    const byId = new Map(DECLS.map((d) => [d.id as string, d] as const))
    expect(externalOperands(call("x:es/Object#keys", null, variable(ref("t:a.ts#One"))), typeTable({ resolve: (id) => byId.get(id) })).args).toEqual([{ lost: "keys" }])
  })

  it("the tag a written variant has is fixed with its value and its place", () => {
    const json = (value: TsirExpr) => judged("x:es/JSON#stringify", null, value).args[0]
    expect(json(object("UX", ["k", x], ["v", one]))).toEqual({ check: { k: "none" }, fixed: '{"k":"x","v":}' })
    expect(json(object("UX", ["v", variable(NUM)], ["k", x]))).toEqual({ check: { k: "fields", fields: [{ name: "v", check: WHOLE }, { name: "k", check: { k: "none" } }] }, fixed: '{"v":,"k":"x"}' })
    expect(json(object("UX", ["v", one], ["other", x]))).toEqual({ lost: "keys" })
    expect(json(object("BF", ["ok", x]))).toEqual({ lost: "keys" })
    // At the union, or at a place that may be empty, the check is that of the variant or of the value there.
    const items = (elem: TsirType, value: TsirExpr): TsirExpr => ({ k: "array", items: [{ k: "item", value }], type: list(elem), span }) as unknown as TsirExpr
    const variant = object("UX", ["k", x], ["v", variable(NUM)])
    const fields = { k: "fields", fields: [{ name: "k", check: { k: "none" } }, { name: "v", check: WHOLE }] }
    expect(json(items(ref("t:a.ts#U"), variant))).toEqual({ check: { k: "items", items: [{ k: "variant", union: "t:a.ts#U", tag: "x", check: fields }] }, fixed: '[{"k":"x","v":}]' })
    expect(json(items({ k: "option", some: ref("t:a.ts#UX"), none: "null" } as TsirType, variant))).toEqual({ check: { k: "items", items: [{ k: "option", some: fields, none: "null" }] }, fixed: '[{"k":"x","v":}]' })
    expect(json(items(ref("t:a.ts#U"), object("UX", ["k", x], ["v", one])))).toEqual({ check: { k: "none" }, fixed: '[{"k":"x","v":}]' })
    expect(json(items(ref("t:a.ts#U"), object("Two", ["a", one], ["b", one])))).toEqual({ lost: "keys" })
  })

  it("`Object.assign` moves the tag of its target and of its sources into the result", () => {
    const assign = (target: string, source: string) => judged("x:es/Object#assign", null, variable(ref(`t:a.ts#${target}`)), variable(ref(`t:a.ts#${source}`))).args
    expect(assign("UX", "UX")).toEqual([{ check: { k: "none" }, fixed: '{"k":"x"}' }, { check: { k: "none" }, fixed: '{"k":"x"}' }])
    // An absent key of the target stays absent; one of a source leaves the target's value.
    expect(assign("Maybe", "Maybe")).toEqual([KEPT, { lost: "keys" }])
    // The values of the target are moved, whether it is written or not; what is no object is read in full.
    const target = (value: TsirExpr) => judged("x:es/Object#assign", null, value).args[0]
    expect(target(object("One", ["a", variable(NUM)]))).toEqual({ check: { k: "none" }, fixed: '{"a":}' })
    expect([list(NUM), NUM].map((type) => target(variable(type)))).toEqual([KEPT, { check: SIGNED }])
    const map = (plain: boolean) => variable({ k: "map", key: STR, value: NUM, readonly: false, ...(plain ? { plain } : {}) } as unknown as TsirType)
    expect([true, false].map((plain) => judged("x:es/Object#assign", null, map(plain)).args[0])).toEqual([KEPT, { lost: "object" }])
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
})
