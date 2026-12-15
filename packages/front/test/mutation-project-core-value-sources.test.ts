import { describe, expect, it } from "vitest"
import type { LocalId, TsirExpr, TsirType } from "@ts-lean/tsir"
import { everyRoot, freshnessWitness, identitySources, isFreshStorage, isUniquelyOwned, valueRoots, valueShape, writeCallOf, type ValueSource } from "../src/value-sources.ts"
import { lit, local, span } from "../../tsir/test/support/positions.ts"

// T-P2-150 (D-16 front-core): value-sources.ts at its interface, for the behaviour `value-sources.test.ts` does not pin:
// the write-call facts every mutation analysis reads (`writeCallOf`), the fallbacks of the built-in result relation
// (a view or returned operand the call does not carry), the transitive fold of every root class through an `is`
// source, `everyRoot`, the witness wording of each non-fresh value, and the internal-error refusal of an unknown node.

const ARR: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
const meta = { type: ARR, span }
const v = (name: string): TsirExpr => ({ k: "var", ref: local(name), ...meta })
const moduleConst: TsirExpr = { k: "var", ref: "v:input.ts#table" as never, ...meta }
const arrayOf = (...items: TsirExpr[]): TsirExpr => ({ k: "array", items: items.map((value) => ({ k: "item", value })), ...meta })
const objectOf = (...values: TsirExpr[]): TsirExpr => ({ k: "object", decl: "t:r" as never, fields: values.map((value, i) => ({ name: `f${i}`, value })), ...meta })
const cond = (then: TsirExpr, other: TsirExpr): TsirExpr => ({ k: "cond", test: v("t"), then, else: other, ...meta })
const ext = (id: string, receiver: TsirExpr | undefined, args: TsirExpr[] = []): TsirExpr => ({ k: "extCall", ext: id as never, ...(receiver === undefined ? {} : { receiver }), args, ...meta })
const lib = (model: string, receiver: TsirExpr | null, args: TsirExpr[] = []): TsirExpr => ({ k: "libCall", model: model as never, form: null, receiver, args, ...meta })
const call = (...args: TsirExpr[]): TsirExpr => ({ k: "call", callee: "v:input.ts#f" as never, args, ...meta })

const xs = v("a")
const ys = v("b")
const A = "l:a"
const B = "l:b"

const show = (source: ValueSource): string => {
  switch (source.k) {
    case "is":
      return `is(${String(source.of.k === "var" ? source.of.ref : source.of.k)}${source.retyped ? ", retyped" : ""})`
    case "part":
    case "view":
    case "held":
      return `${source.k}(${String(source.of.k === "var" ? source.of.ref : source.of.k)})`
    case "local":
    case "captured":
      return `${source.k}(${source.local})`
    case "opaque":
      return "opaque"
  }
}
const roots = (expr: TsirExpr) => {
  const r = valueRoots(expr)
  const ids = (s: ReadonlySet<LocalId>) => [...s].map(String).sort()
  return { same: ids(r.same), part: ids(r.part), view: ids(r.view), held: ids(r.held), opaque: r.opaque }
}
const NONE = { same: [], part: [], view: [], held: [], opaque: false }

describe("writeCallOf: the catalogue's write facts, with the operand expression written", () => {
  it("xs.push(y) writes its receiver, returns no operand, fills one slot, invokes nothing", () => {
    const w = writeCallOf(ext("x:es/Array#prototype.push", xs, [ys]))
    expect(w).toEqual({ ref: expect.objectContaining({ owner: "Array", member: "push", placement: "instance" }), returnsOperand: false, duplicatesSlots: false, indirect: false, target: "receiver", operand: xs })
  })
  it("the same as a library call (libCall) reads the same row", () => {
    expect(writeCallOf(lib("lib:es/Array#prototype.push", xs, [ys]))).toMatchObject({ target: "receiver", operand: xs, returnsOperand: false })
  })
  it("Object.assign(t, s) is a static: it writes args[0] and returns it", () => {
    expect(writeCallOf(ext("x:es/ObjectConstructor#assign", undefined, [xs, ys]))).toMatchObject({ ref: { owner: "Object", member: "assign", placement: "static" }, returnsOperand: true, duplicatesSlots: false, indirect: false, target: "arg0", operand: xs })
  })
  it("xs.fill(y) writes one value into several slots and returns its receiver", () => {
    expect(writeCallOf(ext("x:es/Array#prototype.fill", xs, [ys]))).toMatchObject({ returnsOperand: true, duplicatesSlots: true, target: "receiver", operand: xs })
  })
  it("xs.sort() returns its receiver, one write per slot", () => {
    expect(writeCallOf(ext("x:es/Array#prototype.sort", xs))).toMatchObject({ returnsOperand: true, duplicatesSlots: false, target: "receiver", operand: xs })
  })
  it("f.call(x) and Reflect.apply(f, …) invoke a function value the IR does not carry (indirect)", () => {
    expect(writeCallOf(ext("x:es/Function#prototype.call", xs, [ys]))).toMatchObject({ indirect: true, target: "receiver", operand: xs })
    expect(writeCallOf(ext("x:es/Reflect#apply", undefined, [xs]))).toMatchObject({ indirect: true, target: "arg0", operand: xs })
  })
  it("a writing call whose written operand the lowering did not keep has operand null", () => {
    expect(writeCallOf(ext("x:es/Array#prototype.push", undefined, [ys]))).toMatchObject({ target: "receiver", operand: null })
  })
  it("a call that writes nothing, a package external and a non-call are not write calls", () => {
    expect(writeCallOf(ext("x:es/Array#prototype.find", xs, [ys]))).toBeUndefined()
    expect(writeCallOf(ext("x:es/Array#prototype.slice", xs))).toBeUndefined()
    expect(writeCallOf(ext("x:effect/Probe#run", xs))).toBeUndefined()
    expect(writeCallOf(xs)).toBeUndefined()
    expect(writeCallOf(call(xs))).toBeUndefined()
  })
})

describe("the built-in result relation falls back to `may be part of any operand, or unknown` when the call does not carry its operand", () => {
  for (const [name, expr] of [
    ["a live-view member with no receiver (extCall)", ext("x:es/Array#prototype.values", undefined, [ys])],
    ["a live-view member with a null receiver (libCall)", lib("lib:es/Array#prototype.values", null, [ys])],
    ["a returns-receiver member with no receiver (extCall)", ext("x:es/Array#prototype.sort", undefined, [ys])],
    ["a returns-receiver member with a null receiver (libCall)", lib("lib:es/Array#prototype.sort", null, [ys])],
  ] as const) {
    it(name, () => {
      const shape = valueShape(expr)
      expect(shape.allocates).toBe(false)
      expect(shape.sources.map(show)).toEqual([`part(${B})`, "opaque"])
      expect(roots(expr)).toEqual({ ...NONE, part: [B], opaque: true })
      expect(isFreshStorage(expr)).toBe(false)
    })
  }
  it("a returns-first-argument static with no argument is unknown", () => {
    const expr = ext("x:es/ObjectConstructor#assign", undefined, [])
    expect(valueShape(expr).sources.map(show)).toEqual(["opaque"])
    expect(identitySources(expr, { acrossRetyping: true })).toEqual([expr])
  })
  it("a live view and a returned operand with their operand present keep the operand", () => {
    expect(valueShape(lib("lib:es/Array#prototype.values", xs)).sources.map(show)).toEqual([`view(${A})`])
    expect(valueShape(lib("lib:es/Array#prototype.sort", xs)).sources.map(show)).toEqual([`is(${A})`])
  })
})

describe("a fresh built-in result holds its operands; only a callback with a reference result adds an unknown value", () => {
  it("new Map([]) holds the fresh array argument, nothing unknown: it stays uniquely owned", () => {
    const expr = lib("lib:es/Map#constructor", null, [arrayOf()])
    expect(valueShape(expr)).toEqual({ primitive: false, allocates: true, sources: [{ k: "held", of: arrayOf() }] })
    expect(isUniquelyOwned(expr)).toBe(true)
  })
  it("new Map(xs) holds the shared local", () => {
    expect(roots(lib("lib:es/Map#constructor", null, [xs]))).toEqual({ ...NONE, held: [A] })
  })
  it("a primitive operand of a fresh call is not held", () => {
    expect(valueShape(lib("lib:es/Array#prototype.slice", arrayOf(), [lit(0)])).sources.map(show)).toEqual(["held(array)"])
  })
})

describe("valueRoots keeps every class through an `is` source and flattens it through part / view / held", () => {
  const view = ext("x:es/Array#prototype.values", xs)
  it("an arm that is a view stays a view; an arm that holds stays held", () => {
    expect(roots(cond(view, objectOf(ys)))).toEqual({ ...NONE, view: [A], held: [B] })
  })
  it("an arm of unknown origin makes the conditional unknown", () => {
    expect(roots(cond(moduleConst, xs))).toEqual({ ...NONE, same: [A], opaque: true })
    expect(roots(cond(xs, ys))).toEqual({ ...NONE, same: [A, B] })
  })
  it("a view, a part and a held value of an unknown value are unknown", () => {
    expect(roots(ext("x:es/Array#prototype.values", moduleConst)).opaque).toBe(true)
    expect(roots(objectOf(moduleConst)).opaque).toBe(true)
    expect(roots({ k: "field", obj: moduleConst, name: "n", optionalChain: false, ...meta }).opaque).toBe(true)
  })
  it("a view of a value holding a local reaches that local as a view; a part of it as a part", () => {
    expect(roots(ext("x:es/Array#prototype.values", objectOf(xs)))).toEqual({ ...NONE, view: [A] })
    expect(roots({ k: "field", obj: cond(view, objectOf(ys)), name: "n", optionalChain: false, ...meta })).toEqual({ ...NONE, part: [A, B] })
  })
  it("a value of known origin only is not unknown", () => {
    expect(roots(objectOf(xs)).opaque).toBe(false)
    expect(roots(view).opaque).toBe(false)
    expect(roots({ k: "field", obj: xs, name: "n", optionalChain: false, ...meta }).opaque).toBe(false)
  })
  it("everyRoot is the union of the four classes", () => {
    const r = valueRoots(cond(cond(view, objectOf(ys)), cond(v("c"), { k: "field", obj: v("d"), name: "n", optionalChain: false, ...meta })))
    expect([...everyRoot(r)].map(String).sort()).toEqual([A, B, "l:c", "l:d"])
    expect(everyRoot(valueRoots(arrayOf())).size).toBe(0)
  })
})

describe("isUniquelyOwned: fresh, and nothing reached", () => {
  it("a fresh value reaching a local only as a part is not uniquely owned", () => {
    // `[3].sort(cmp)`: the comparator is a part source of the returned (fresh) operand.
    const expr = ext("x:es/Array#prototype.sort", arrayOf(lit(3)), [ys])
    expect(isFreshStorage(expr)).toBe(true)
    expect(roots(expr)).toEqual({ ...NONE, part: [B] })
    expect(isUniquelyOwned(expr)).toBe(false)
  })
  it("a fresh value of unknown content only is not uniquely owned", () => {
    expect(isUniquelyOwned(objectOf(moduleConst))).toBe(false)
    expect(isUniquelyOwned(objectOf(objectOf()))).toBe(true)
  })
})

describe("freshnessWitness and its wording", () => {
  it("a library call result (libCall) is the result of a call", () => {
    expect(freshnessWitness(lib("lib:es/Array#prototype.find", xs, [ys]))).toBe("the result of a call")
  })
  it("a field of a call result, an element of a module constant", () => {
    expect(freshnessWitness({ k: "field", obj: call(), name: "n", optionalChain: false, ...meta })).toBe("the field `n` of the result of a call")
    expect(freshnessWitness({ k: "index", arr: moduleConst, index: lit(0), ...meta })).toBe("an element of the module constant `table`")
  })
  it("a module constant is never worded as a parameter, even when its id is listed", () => {
    expect(freshnessWitness(moduleConst, new Set(["v:input.ts#table"]))).toBe("the module constant `table`")
  })
  it("a local that is not a parameter keeps the local wording when other parameters are listed", () => {
    expect(freshnessWitness(xs, new Set(["l:b"]))).toBe("the local `a`")
  })
  it("a value with no specific wording (a delegation) gets the generic one", () => {
    expect(freshnessWitness({ k: "yieldStar", arg: xs, ...meta })).toBe("a value that is not fresh storage")
  })
  it("follows the first non-fresh `is` source, not a fresh one before it", () => {
    expect(freshnessWitness(cond(arrayOf(), cond(arrayOf(), ys)))).toBe("the local `b`")
    expect(freshnessWitness(cond(xs, ys))).toBe("the local `a`")
  })
  it("a fresh value has no witness", () => {
    expect(freshnessWitness(objectOf(xs))).toBeUndefined()
    expect(freshnessWitness(lib("lib:es/Map#constructor", null))).toBeUndefined()
  })
})

describe("identitySources", () => {
  it("a node with no `is` source is its own leaf, at any setting", () => {
    expect(identitySources(arrayOf(xs), { acrossRetyping: false })).toEqual([arrayOf(xs)])
    expect(identitySources(xs, { acrossRetyping: true })).toEqual([xs])
  })
  it("a cast under a conditional stops only at the cast", () => {
    const casted: TsirExpr = { k: "assumeCast", arg: cond(xs, ys), to: ARR, assumption: "a:1" as never, ...meta }
    expect(identitySources(cond(casted, moduleConst), { acrossRetyping: false })).toEqual([casted, moduleConst])
    expect(identitySources(cond(casted, moduleConst), { acrossRetyping: true })).toEqual([xs, ys, moduleConst])
  })
})

describe("an expression kind the module does not know is an internal error, never a silent answer", () => {
  it("valueShape throws, naming the node", () => {
    const bogus = { k: "bogus", ...meta } as unknown as TsirExpr
    expect(() => valueShape(bogus)).toThrow(/^ts-lean internal error: value sources reached an unhandled node \{"k":"bogus"/)
    expect(() => valueRoots(bogus)).toThrow(/value sources reached an unhandled node/)
    expect(() => isFreshStorage(bogus)).toThrow(/value sources reached an unhandled node/)
  })
})
