import { describe, expect, it } from "vitest"
import type { LocalId, TsirExpr, TsirType } from "@ts-lean/tsir"
import { identitySources, isFreshStorage, isUniquelyOwned, valueRoots, valueShape, type ValueSource } from "../src/value-sources.ts"
import { lit, local, meta, span } from "../../tsir/test/support/positions.ts"

// Synthetic TSIR. `local`, `lit` and `meta` come from the shared position helpers
// (T-FLOW-01); every reference-carrying node here has a non-primitive type.
const ARR: TsirType = { k: "array", elem: { k: "num" }, readonly: false }
const FN: TsirType = { k: "fn", params: [], result: { k: "num" }, throws: null }
const ref = { type: ARR, span }

const v = (name: string): TsirExpr => ({ k: "var", ref: local(name), ...ref })
const moduleConst: TsirExpr = { k: "var", ref: "v:input.ts#table" as never, ...ref }
const moduleFn: TsirExpr = { k: "var", ref: "v:input.ts#helper" as never, type: FN, span }
const field = (obj: TsirExpr): TsirExpr => ({ k: "field", obj, name: "inner", optionalChain: false, ...ref })
const arrayOf = (...items: TsirExpr[]): TsirExpr => ({ k: "array", items: items.map((value) => ({ k: "item", value })), ...ref })
const objectOf = (...values: TsirExpr[]): TsirExpr => ({ k: "object", decl: "t:r" as never, fields: values.map((value, i) => ({ name: `f${i}`, value })), ...ref })
const cond = (test: TsirExpr, then: TsirExpr, other: TsirExpr): TsirExpr => ({ k: "cond", test, then, else: other, ...ref })
const cast = (arg: TsirExpr): TsirExpr => ({ k: "assumeCast", arg, to: ARR, assumption: "a:1" as never, ...ref })
const ext = (id: string, receiver: TsirExpr | undefined, args: TsirExpr[] = []): TsirExpr => ({ k: "extCall", ext: id as never, ...(receiver === undefined ? {} : { receiver }), args, ...ref })
const lib = (model: string, receiver: TsirExpr | null, args: TsirExpr[] = []): TsirExpr => ({ k: "libCall", model: model as never, form: null, receiver, args, ...ref })

const show = (expr: TsirExpr): string => (expr.k === "var" ? String(expr.ref) : expr.k)
const showSource = (source: ValueSource): string => {
  switch (source.k) {
    case "is":
      return `is(${show(source.of)}${source.retyped ? ", retyped" : ""})`
    case "part":
    case "view":
    case "held":
      return `${source.k}(${show(source.of)})`
    case "local":
    case "captured":
      return `${source.k}(${source.local})`
    case "opaque":
      return "opaque"
  }
}
const ids = (set: ReadonlySet<LocalId>): string[] => [...set].map(String).sort()

interface Case {
  readonly name: string
  readonly expr: TsirExpr
  readonly primitive?: boolean
  readonly allocates: boolean
  readonly sources: readonly string[]
  /** `same / part / view / held`, each sorted, and `opaque`. */
  readonly roots: { readonly same?: readonly string[]; readonly part?: readonly string[]; readonly view?: readonly string[]; readonly held?: readonly string[]; readonly opaque?: boolean }
}

const a = "l:a"
const b = "l:b"

const xs = v("a")
const ys = v("b")

/** One entry per `TsirExpr["k"]`: adding a kind to the union fails to compile here. */
const table: { readonly [K in TsirExpr["k"]]: readonly Case[] } = {
  lit: [{ name: "a literal", expr: lit(1), primitive: true, allocates: false, sources: [], roots: {} }],
  num: [{ name: "arithmetic", expr: { k: "num", op: "add", args: [lit(1), lit(2)], ...meta }, primitive: true, allocates: false, sources: [], roots: {} }],
  strConcat: [{ name: "a concatenation", expr: { k: "strConcat", parts: [lit(1)], type: { k: "str" }, span }, primitive: true, allocates: false, sources: [], roots: {} }],
  eq: [{ name: "an equality test", expr: { k: "eq", strict: true, negate: false, l: xs, r: ys, type: { k: "bool" }, span }, primitive: true, allocates: false, sources: [], roots: {} }],
  not: [{ name: "a negation", expr: { k: "not", arg: xs, type: { k: "bool" }, span }, primitive: true, allocates: false, sources: [], roots: {} }],
  typeTest: [{ name: "a type test", expr: { k: "typeTest", op: "isUndef", arg: xs, value: null, type: { k: "bool" }, span }, primitive: true, allocates: false, sources: [], roots: {} }],
  libConst: [{ name: "a library constant", expr: { k: "libConst", model: "lib:es/Probe#c" as never, ...ref }, allocates: false, sources: ["opaque"], roots: { opaque: true } }],
  var: [
    { name: "a local", expr: xs, allocates: false, sources: [`local(${a})`], roots: { same: [a] } },
    { name: "a module constant", expr: moduleConst, allocates: false, sources: ["opaque"], roots: { opaque: true } },
    { name: "a module function is not storage", expr: moduleFn, allocates: false, sources: [], roots: {} },
    { name: "a primitive local", expr: { k: "var", ref: local("n"), type: { k: "num" }, span }, primitive: true, allocates: false, sources: [], roots: {} },
  ],
  field: [{ name: "a field read is part of its object", expr: field(xs), allocates: false, sources: [`part(${a})`], roots: { part: [a] } }],
  index: [
    { name: "an element read is part of its array, the key is read only", expr: { k: "index", arr: xs, index: ys, ...ref }, allocates: false, sources: [`part(${a})`], roots: { part: [a] } },
    { name: "an element of a part keeps the part root", expr: { k: "index", arr: field(xs), index: lit(0), ...ref }, allocates: false, sources: ["part(field)"], roots: { part: [a] } },
  ],
  call: [
    {
      name: "a user call may be part of any operand, or of unknown origin",
      expr: { k: "call", callee: "v:input.ts#f" as never, args: [xs, lit(1), ys], ...ref },
      allocates: false,
      sources: [`part(${a})`, `part(${b})`, "opaque"],
      roots: { part: [a, b], opaque: true },
    },
  ],
  yieldStar: [{ name: "a delegation", expr: { k: "yieldStar", arg: xs, ...ref }, allocates: false, sources: [`part(${a})`, "opaque"], roots: { part: [a], opaque: true } }],
  logic: [{ name: "both operands are the value", expr: { k: "logic", op: "or", l: xs, r: ys, ...ref }, allocates: false, sources: [`is(${a})`, `is(${b})`], roots: { same: [a, b] } }],
  cond: [
    { name: "the arms are the value, the test is not", expr: cond(v("t"), xs, ys), allocates: false, sources: [`is(${a})`, `is(${b})`], roots: { same: [a, b] } },
    { name: "an arm that is a part stays a part", expr: cond(v("t"), field(xs), ys), allocates: false, sources: ["is(field)", `is(${b})`], roots: { part: [a], same: [b] } },
  ],
  assumeCast: [{ name: "a cast is retyped, and aliasing looks through it", expr: cast(xs), allocates: false, sources: [`is(${a}, retyped)`], roots: { same: [a] } }],
  object: [{ name: "fresh storage holding its field values", expr: objectOf(xs, lit(1), field(ys)), allocates: true, sources: [`held(${a})`, "held(field)"], roots: { held: [a, b] } }],
  spreadUpdate: [
    {
      name: "fresh storage holding the base and the updated fields",
      expr: { k: "spreadUpdate", base: xs, fields: [{ name: "n", value: ys }], ...ref },
      allocates: true,
      sources: [`held(${a})`, `held(${b})`],
      roots: { held: [a, b] },
    },
  ],
  spreadMerge: [
    {
      name: "fresh storage holding every source value, a conditional spread included",
      expr: {
        k: "spreadMerge",
        sources: [
          { k: "props", fields: [{ name: "n", value: xs }] },
          { k: "when", test: v("t"), then: [{ k: "spread", value: ys }], else: [] },
        ],
        ...ref,
      },
      allocates: true,
      // The `when` test is counted as held (pre-T-SRC-03 `holdsSharedValue` / `valueFlow` did), until T-SRC-04.
      sources: [`held(${a})`, "held(l:t)", `held(${b})`],
      roots: { held: [a, "l:t", b] },
    },
  ],
  array: [
    { name: "fresh storage holding its items", expr: arrayOf(xs, { k: "cond", test: lit(1), then: ys, else: field(xs), ...ref }), allocates: true, sources: [`held(${a})`, "held(cond)"], roots: { held: [a, b] } },
    { name: "an array of fresh literals holds nothing", expr: arrayOf(arrayOf(), objectOf()), allocates: true, sources: ["held(array)", "held(object)"], roots: {} },
  ],
  lambda: [{ name: "a closure holds its captures", expr: { k: "lambda", params: [], body: [], captures: [local("a"), local("b")], ...ref }, allocates: true, sources: [`captured(${a})`, `captured(${b})`], roots: { held: [a, b] } }],
  libCall: [
    { name: "a constructor allocates and holds its operands", expr: lib("lib:es/Map#constructor", null, [xs]), allocates: true, sources: [`held(${a})`], roots: { held: [a] } },
    {
      name: "a library read with no relation may be part of any operand, or unknown",
      expr: lib("lib:es/Array#prototype.find", xs, [ys]),
      allocates: false,
      sources: [`part(${a})`, `part(${b})`, "opaque"],
      roots: { part: [a, b], opaque: true },
    },
  ],
  extCall: [
    { name: "new Map() (fresh)", expr: ext("x:es/Map#constructor", undefined, [xs]), allocates: true, sources: [`held(${a})`], roots: { held: [a] } },
    { name: "xs.slice() (a fresh container)", expr: ext("x:es/Array#prototype.slice", xs), allocates: true, sources: [`held(${a})`], roots: { held: [a] } },
    { name: "arr.sort() returns its receiver (operand)", expr: ext("x:es/Array#prototype.sort", xs), allocates: false, sources: [`is(${a})`], roots: { same: [a] } },
    { name: "arr.sort(cmp): the comparator is only part", expr: ext("x:es/Array#prototype.sort", xs, [ys]), allocates: false, sources: [`is(${a})`, `part(${b})`], roots: { same: [a], part: [b] } },
    { name: "Object.assign(t, s) returns its first argument (operand, static)", expr: ext("x:es/ObjectConstructor#assign", undefined, [xs, ys]), allocates: false, sources: [`is(${a})`, `part(${b})`], roots: { same: [a], part: [b] } },
    { name: "xs.values() (a live view)", expr: ext("x:es/Array#prototype.values", xs), allocates: false, sources: [`view(${a})`], roots: { view: [a] } },
    { name: "m.entries() (a live view)", expr: ext("x:es/Map#prototype.entries", xs), allocates: false, sources: [`view(${a})`], roots: { view: [a] } },
    { name: "a view of a part reaches the part's root", expr: ext("x:es/Map#prototype.keys", field(xs)), allocates: false, sources: ["view(field)"], roots: { view: [a] } },
    { name: "o.valueOf() returns its receiver (operand)", expr: ext("x:es/Object#prototype.valueOf", xs), allocates: false, sources: [`is(${a})`], roots: { same: [a] } },
    { name: "xs.find(p) may be part of any operand, or unknown", expr: ext("x:es/Array#prototype.find", xs, [ys]), allocates: false, sources: [`part(${a})`, `part(${b})`, "opaque"], roots: { part: [a, b], opaque: true } },
    { name: "a package external is no built-in: unknown", expr: ext("x:effect/Probe#run", undefined, [xs]), allocates: false, sources: [`part(${a})`, "opaque"], roots: { part: [a], opaque: true } },
    { name: "a values() the table does not know (a Set of another owner) is unknown", expr: ext("x:es/WeakMap#prototype.values", xs), allocates: false, sources: [`part(${a})`, "opaque"], roots: { part: [a], opaque: true } },
  ],
}

describe("valueShape and valueRoots", () => {
  for (const [kind, cases] of Object.entries(table)) {
    describe(kind, () => {
      it("has at least one case", () => expect(cases.length).toBeGreaterThan(0))
      for (const c of cases) {
        it(c.name, () => {
          expect(c.expr.k).toBe(kind)
          const shape = valueShape(c.expr)
          expect(shape.primitive).toBe(c.primitive ?? false)
          expect(shape.allocates).toBe(c.allocates)
          expect(shape.sources.map(showSource)).toEqual(c.sources)
          const roots = valueRoots(c.expr)
          expect({ same: ids(roots.same), part: ids(roots.part), view: ids(roots.view), held: ids(roots.held), opaque: roots.opaque }).toEqual({
            same: [...(c.roots.same ?? [])].sort(),
            part: [...(c.roots.part ?? [])].sort(),
            view: [...(c.roots.view ?? [])].sort(),
            held: [...(c.roots.held ?? [])].sort(),
            opaque: c.roots.opaque ?? false,
          })
        })
      }
    })
  }
})

describe("valueRoots folds transitively", () => {
  it("a part of a view is a view of the root's parts; a held part moves into held", () => {
    const view = ext("x:es/Array#prototype.values", xs)
    expect(ids(valueRoots({ k: "field", obj: view, name: "x", optionalChain: false, ...ref }).part)).toEqual([a])
    expect(ids(valueRoots(objectOf(field(cond(v("t"), xs, ys)))).held)).toEqual([a, b])
  })
  it("a class is kept through `is` and flattened through `part`, `view` and `held`", () => {
    const roots = valueRoots(cond(v("t"), xs, field(ys)))
    expect({ same: ids(roots.same), part: ids(roots.part) }).toEqual({ same: [a], part: [b] })
    const wrapped = valueRoots(ext("x:es/Array#prototype.values", cond(v("t"), xs, field(ys))))
    expect({ same: ids(wrapped.same), view: ids(wrapped.view) }).toEqual({ same: [], view: [a, b] })
  })
  it("opaque travels up through every class", () => {
    expect(valueRoots(arrayOf(moduleConst)).opaque).toBe(true)
    expect(valueRoots(field(moduleConst)).opaque).toBe(true)
    expect(valueRoots(arrayOf(moduleFn)).opaque).toBe(false)
  })
})

describe("55baac12 review fixes", () => {
  it("a kept live view shares its receiver's storage", () => {
    const view = ext("x:es/Array#prototype.values", xs)
    expect(valueShape(view).sources.map(showSource)).toEqual([`view(${a})`])
    expect(ids(valueRoots(view).view)).toEqual([a])
    expect(ids(valueRoots(view).same)).toEqual([])
  })
  it("a fresh literal holding a shared value is not uniquely owned", () => {
    const literal = objectOf(xs)
    expect(valueShape(literal).allocates).toBe(true)
    expect(ids(valueRoots(literal).held)).toEqual([a])
    expect(isFreshStorage(literal)).toBe(true)
    expect(isUniquelyOwned(literal)).toBe(false)
  })
})

describe("isFreshStorage and isUniquelyOwned", () => {
  it("allocation, and a conditional or cast of allocations, is fresh", () => {
    expect(isFreshStorage(arrayOf())).toBe(true)
    expect(isFreshStorage(cond(v("t"), arrayOf(), arrayOf()))).toBe(true)
    expect(isFreshStorage(cast(arrayOf(lit(1))))).toBe(true)
  })
  it("a conditional with a shared arm, a local, a field and a call result are not fresh", () => {
    expect(isFreshStorage(cond(v("t"), arrayOf(), xs))).toBe(false)
    expect(isFreshStorage(xs)).toBe(false)
    expect(isFreshStorage(field(arrayOf()))).toBe(false)
    expect(isFreshStorage(ext("x:es/Array#prototype.find", arrayOf()))).toBe(false)
    expect(isFreshStorage(lit(1))).toBe(false)
  })
  it("a returned operand is as fresh as the operand", () => {
    expect(isFreshStorage(ext("x:es/Array#prototype.sort", arrayOf()))).toBe(true)
    expect(isFreshStorage(ext("x:es/Array#prototype.sort", arrayOf(), [xs]))).toBe(true)
    expect(isFreshStorage(ext("x:es/Array#prototype.sort", xs))).toBe(false)
    expect(isFreshStorage(ext("x:es/Array#prototype.slice", xs))).toBe(true)
    expect(isFreshStorage(ext("x:es/Array#prototype.values", arrayOf()))).toBe(false)
  })
  it("uniquely owned: fresh and nothing held, nothing opaque", () => {
    expect(isUniquelyOwned(arrayOf())).toBe(true)
    expect(isUniquelyOwned(arrayOf(objectOf(), lit(1)))).toBe(true)
    expect(isUniquelyOwned(arrayOf(xs))).toBe(false)
    expect(isUniquelyOwned(arrayOf(moduleConst))).toBe(false)
    expect(isUniquelyOwned(cond(v("t"), arrayOf(), arrayOf(xs)))).toBe(false)
    expect(isUniquelyOwned(xs)).toBe(false)
  })
})

describe("identitySources", () => {
  const across = { acrossRetyping: true }
  const within = { acrossRetyping: false }
  it("follows cond arms and logic operands to their leaves", () => {
    expect(identitySources(cond(v("t"), xs, ys), within)).toEqual([xs, ys])
    expect(identitySources({ k: "logic", op: "or", l: xs, r: cond(v("t"), ys, moduleConst), ...ref }, within)).toEqual([xs, ys, moduleConst])
  })
  it("a leaf that is no identity (a field read, a call, a literal) is its own leaf", () => {
    const read = field(xs)
    expect(identitySources(read, within)).toEqual([read])
    expect(identitySources(lit(1), within)).toEqual([lit(1)])
  })
  it("stops at assumeCast unless acrossRetyping", () => {
    const casted = cast(xs)
    expect(identitySources(casted, within)).toEqual([casted])
    expect(identitySources(casted, across)).toEqual([xs])
    const nested = cond(v("t"), casted, ys)
    expect(identitySources(nested, within)).toEqual([casted, ys])
    expect(identitySources(nested, across)).toEqual([xs, ys])
  })
  it("a returns-operand mutator and valueOf are their operand", () => {
    expect(identitySources(ext("x:es/Array#prototype.sort", xs, [ys]), within)).toEqual([xs])
    expect(identitySources(ext("x:es/Object#prototype.valueOf", xs), within)).toEqual([xs])
  })
})
