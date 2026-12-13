import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { walkStmts, type LocalId, type TsirExpr, type TsirStmt, type TsirType } from "@ts-lean/tsir"
import { builtinCallOf } from "@ts-lean/tsir/builtins"
import { freshnessWitness, identitySources, isFreshStorage, isUniquelyOwned, valueRoots, valueShape, type ValueSource } from "../src/value-sources.ts"
import { exprPositions, lit, local, meta, span } from "../../tsir/test/support/positions.ts"
import { extractCached } from "./support/extract-cache.ts"
import { paramMutationFacts } from "../src/effects.ts"
import { admittedLocalBuilders } from "../src/lower/receiver-mutation.ts"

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
  rel: [{ name: "a relational comparison (T-P6-20)", expr: { k: "rel", op: "lt", l: xs, r: ys, type: { k: "bool" }, span }, primitive: true, allocates: false, sources: [], roots: {} }],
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
      name: "fresh storage holding every source value, a conditional spread included; its test is only read",
      expr: {
        k: "spreadMerge",
        sources: [
          { k: "props", fields: [{ name: "n", value: xs }] },
          { k: "when", test: v("t"), then: [{ k: "spread", value: ys }], else: [] },
        ],
        ...ref,
      },
      allocates: true,
      // The `when` test is read, not stored (T-SRC-04 narrowed it: before, it was counted as held).
      sources: [`held(${a})`, `held(${b})`],
      roots: { held: [a, b] },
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

// --- T-SRC-04: the freshness predicates are these two queries ------------------------------------

const logic = (op: "or" | "and", l: TsirExpr, r: TsirExpr): TsirExpr => ({ k: "logic", op, l, r, ...ref })
const ctor = (owner: "Map" | "Set", args: TsirExpr[] = []): TsirExpr => lib(`lib:es/${owner}#constructor`, null, args)
const fnOf = (result: TsirType): TsirType => ({ k: "fn", params: [], result, throws: null })
const callback = (result: TsirType): TsirExpr => ({ k: "lambda", params: [], body: [], captures: [], type: fnOf(result), span })
const callbackVar = (name: string, result: TsirType): TsirExpr => ({ k: "var", ref: local(name), type: fnOf(result), span })

interface Admission {
  readonly name: string
  readonly expr: TsirExpr
  /** `isFreshStorage` / `isUniquelyOwned` now, and (`was`) under the three predicates this task replaced. */
  readonly fresh: boolean
  readonly owned: boolean
  readonly was: { readonly allocation: boolean; readonly temporary: boolean; readonly freshArg: boolean }
}
const A = (allocation: boolean, temporary: boolean, freshArg: boolean) => ({ allocation, temporary, freshArg })

/** One row per shape T-SRC-04 admits, its negative controls, and the conservative clauses it removed. `was` is
 * what the old allocation predicate (TSL-E300), the old fresh-temporary predicate (TSL-E313) and the old fresh-argument predicate (TSL-E301) answered. */
const ADMISSIONS: readonly Admission[] = [
  // The admitted set (each also has a front test in ownership-local / receiver-mutation / ownership-params).
  { name: "c ? [] : [] (a conditional of allocations)", expr: cond(v("t"), arrayOf(), arrayOf()), fresh: true, owned: true, was: A(false, true, false) },
  { name: "xs.slice() (a fresh-container result): fresh, but it holds xs", expr: ext("x:es/Array#prototype.slice", xs), fresh: true, owned: false, was: A(false, true, false) },
  { name: "[1, 2] as number[] (a cast of an allocation)", expr: cast(arrayOf(lit(1), lit(2))), fresh: true, owned: true, was: A(false, true, false) },
  { name: "[] as number[] || [1] (a logical expression of allocations)", expr: logic("or", cast(arrayOf()), arrayOf(lit(1))), fresh: true, owned: true, was: A(false, false, false) },
  { name: "xs.slice() && [1] (a logical expression of a fresh-container result)", expr: logic("and", ext("x:es/Array#prototype.slice", xs), arrayOf(lit(1))), fresh: true, owned: false, was: A(false, false, false) },
  { name: "new Map() (a modelled constructor)", expr: ctor("Map"), fresh: true, owned: true, was: A(true, true, false) },
  { name: "new Set() (a modelled constructor)", expr: ctor("Set"), fresh: true, owned: true, was: A(true, true, false) },
  { name: "an opaque constructor (extCall) is fresh: the catalogue says it allocates", expr: ext("x:es/Map#constructor", undefined), fresh: true, owned: true, was: A(false, false, false) },
  { name: "[3, 1].sort() (a returns-operand mutator over a fresh operand)", expr: ext("x:es/Array#prototype.sort", arrayOf(lit(3), lit(1))), fresh: true, owned: true, was: A(false, true, false) },
  { name: "new Map().set(k, 1) over a primitive value", expr: ext("x:es/Map#prototype.set", lib("lib:es/Map#constructor", null), [lit(1), lit(2)]), fresh: true, owned: true, was: A(false, true, false) },
  { name: "[1].map(x => x + 1): the callback returns a primitive, nothing is stored", expr: lib("lib:es/Array#prototype.map", arrayOf(lit(1)), [callback({ k: "num" })]), fresh: true, owned: true, was: A(false, true, false) },
  { name: "Object.freeze({}) returns its fresh operand", expr: ext("x:es/ObjectConstructor#freeze", undefined, [objectOf()]), fresh: true, owned: true, was: A(false, true, false) },
  { name: "a closure is a fresh allocation holding its captures", expr: { k: "lambda", params: [], body: [], captures: [], ...ref }, fresh: true, owned: true, was: A(false, false, false) },
  // Negative controls: stay refused / not owned.
  { name: "{ inner: a } holds the shared local (55baac12)", expr: objectOf(xs), fresh: true, owned: false, was: A(true, true, false) },
  { name: "c ? xs : [] has a shared arm", expr: cond(v("t"), xs, arrayOf()), fresh: false, owned: false, was: A(false, false, false) },
  { name: "xs as number[] is a cast of a shared value", expr: cast(xs), fresh: false, owned: false, was: A(false, false, false) },
  { name: "xs || [1]: the left operand is shared", expr: logic("or", xs, arrayOf(lit(1))), fresh: false, owned: false, was: A(false, false, false) },
  { name: "xs.sort() IS the shared xs", expr: ext("x:es/Array#prototype.sort", xs), fresh: false, owned: false, was: A(false, false, false) },
  { name: "xs.sort(cmp) still IS xs", expr: ext("x:es/Array#prototype.sort", xs, [callbackVar("cmp", { k: "num" })]), fresh: false, owned: false, was: A(false, false, false) },
  { name: "new Map().set(k, a): the fresh map now HOLDS the shared a (a part source of a returns-operand mutator)", expr: ext("x:es/Map#prototype.set", lib("lib:es/Map#constructor", null), [lit(1), xs]), fresh: true, owned: false, was: A(false, true, false) },
  { name: "[].fill(a) stores the shared a", expr: ext("x:es/Array#prototype.fill", arrayOf(), [xs]), fresh: true, owned: false, was: A(false, true, false) },
  { name: "[b].concat(a) copies the shared a and b", expr: lib("lib:es/Array#prototype.concat", arrayOf(ys), [xs]), fresh: true, owned: false, was: A(false, true, false) },
  { name: "[1].map(f) with a shared callback f returning a reference holds what f returns", expr: lib("lib:es/Array#prototype.map", arrayOf(lit(1)), [callbackVar("f", ARR)]), fresh: true, owned: false, was: A(false, true, false) },
  { name: "[1].map(() => table) with a callback returning a reference may hold a module constant", expr: lib("lib:es/Array#prototype.map", arrayOf(lit(1)), [callback(ARR)]), fresh: true, owned: false, was: A(false, true, false) },
  { name: "[[b]] nests the shared b", expr: arrayOf(arrayOf(ys)), fresh: true, owned: false, was: A(true, true, false) },
  { name: "[f()] holds a call result", expr: arrayOf({ k: "call", callee: "v:input.ts#f" as never, args: [], ...ref }), fresh: true, owned: false, was: A(true, true, false) },
  { name: "a closure capturing a holds a", expr: { k: "lambda", params: [], body: [], captures: [local("a")], ...ref }, fresh: true, owned: false, was: A(false, false, false) },
  // The conservative clauses removed: an operand that is only READ is not held.
  { name: "{ ...(t ? a : b) }: the `when` test is read, not stored", expr: { k: "spreadMerge", sources: [{ k: "when", test: v("t"), then: [{ k: "spread", value: arrayOf() }], else: [] }], ...ref }, fresh: true, owned: true, was: A(true, true, false) },
  { name: "[xs[i]]: the index key is read, the array is held", expr: arrayOf({ k: "index", arr: xs, index: ys, ...ref }), fresh: true, owned: false, was: A(true, true, false) },
]

describe("T-SRC-04 isFreshStorage / isUniquelyOwned, one row per admitted shape and control", () => {
  for (const row of ADMISSIONS) {
    it(row.name, () => {
      expect(isFreshStorage(row.expr), "isFreshStorage").toBe(row.fresh)
      expect(isUniquelyOwned(row.expr), "isUniquelyOwned").toBe(row.owned)
      expect(freshnessWitness(row.expr) === undefined, "freshnessWitness is undefined exactly when fresh").toBe(row.fresh)
    })
  }

  it("widens acceptance and never narrows it: every row the old predicates accepted is still accepted", () => {
    for (const row of ADMISSIONS) {
      if (row.was.allocation) expect(isFreshStorage(row.expr), `${row.name} (allocation)`).toBe(true)
      if (row.was.temporary) expect(isFreshStorage(row.expr), `${row.name} (temporary)`).toBe(true)
      if (row.was.freshArg) expect(isUniquelyOwned(row.expr), `${row.name} (fresh argument)`).toBe(true)
    }
    const widened = ADMISSIONS.filter((row) => (row.fresh && !row.was.allocation) || (row.fresh && !row.was.temporary) || (row.owned && !row.was.freshArg))
    expect(widened.length).toBeGreaterThan(10)
  })
})

describe("freshnessWitness names the source that makes a value non-fresh", () => {
  it("a local, a module constant, a field, an element, a call result", () => {
    expect(freshnessWitness(xs)).toBe("the local `a`")
    expect(freshnessWitness(moduleConst)).toBe("the module constant `table`")
    expect(freshnessWitness(field(xs))).toBe("the field `inner` of the local `a`")
    expect(freshnessWitness({ k: "index", arr: xs, index: lit(0), ...ref })).toBe("an element of the local `a`")
    expect(freshnessWitness({ k: "call", callee: "v:input.ts#f" as never, args: [], ...ref })).toBe("the result of a call")
    expect(freshnessWitness(ext("x:es/Array#prototype.find", arrayOf(), [ys]))).toBe("the result of a call")
    expect(freshnessWitness({ k: "libConst", model: "lib:es/Probe#c" as never, ...ref })).toBe("a library constant")
  })
  it("the parameters sharpen the wording of a local", () => {
    expect(freshnessWitness(xs, new Set(["l:a"]))).toBe("the parameter `a`")
    expect(freshnessWitness(field(xs), new Set(["l:a"]))).toBe("the field `inner` of the parameter `a`")
  })
  it("follows a conditional, a logical expression, a cast and a returned operand to the shared source", () => {
    expect(freshnessWitness(cond(v("t"), arrayOf(), xs))).toBe("the local `a`")
    expect(freshnessWitness(logic("or", arrayOf(), cast(ys)))).toBe("the local `b`")
    expect(freshnessWitness(ext("x:es/Array#prototype.sort", xs))).toBe("the local `a`")
    expect(freshnessWitness(cond(v("t"), arrayOf(), arrayOf()))).toBeUndefined()
  })
  it("a primitive has no storage to be fresh", () => {
    expect(freshnessWitness(lit(1))).toBe("a value that is not fresh storage")
  })
})

// --- the position sweep (D-09 Open risks, T-P3-14 style) --------------------------------------------

const PROBES = { fresh: { k: "array", items: [], type: ARR, span } as TsirExpr, shared: v("a") } as const
const retype = (e: TsirExpr): TsirExpr => ({ ...e, type: ARR }) as TsirExpr
/** Every `lit` leaf of the expression replaced by `probe` (every value position holds the probe at once). */
function fill(node: unknown, probe: TsirExpr): unknown {
  if (Array.isArray(node)) return node.map((child) => fill(child, probe))
  if (node === null || typeof node !== "object") return node
  const record = node as Record<string, unknown>
  if (record.k === "lit") return probe
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, key === "type" || key === "span" ? value : fill(value, probe)]))
}

/** `[freshProbe: fresh, owned; sharedProbe: fresh, owned]` for the probe in ONE position of a kind (the siblings
 * are the number literals the position table fixes). A new expression kind fails to compile here. */
type Row = readonly [boolean, boolean, boolean, boolean]
const NEVER: Row = [false, false, false, false]
const HOLDS: Row = [true, true, true, false] // allocates; owned only when the probe is fresh
const SWEEP: { readonly [K in TsirExpr["k"]]: Readonly<Record<string, Row>> } = {
  lit: {},
  libConst: {},
  var: {},
  field: { field: NEVER },
  index: { index: NEVER, "index.index": NEVER },
  call: { call: NEVER },
  libCall: { libCall: NEVER, "libCall.args": NEVER },
  extCall: { extCall: NEVER, "extCall.args": NEVER },
  num: { num: NEVER },
  strConcat: { strConcat: NEVER },
  eq: { eq: NEVER, "eq.l": NEVER },
  rel: { rel: NEVER, "rel.l": NEVER },
  not: { not: NEVER },
  typeTest: { typeTest: NEVER },
  yieldStar: { yieldStar: NEVER },
  // A conditional and a logical expression are fresh only when EVERY value operand is: the sibling is a number literal.
  logic: { logic: NEVER, "logic.l": NEVER },
  cond: { cond: NEVER, "cond.then": NEVER, "cond.test": NEVER },
  // The cast is the probe.
  assumeCast: { assumeCast: [true, true, false, false] },
  object: { object: HOLDS, "exprField.value": HOLDS },
  spreadUpdate: { spreadUpdate: HOLDS, "spreadUpdate.base": HOLDS },
  // A `when` test is read, never held: the shared probe in it leaves the merge uniquely owned.
  spreadMerge: {
    spreadMerge: HOLDS,
    "spreadMerge.props": HOLDS,
    "spreadMerge.spread": HOLDS,
    "spreadMerge.when.test": [true, true, true, true],
    "spreadMerge.when.then": HOLDS,
    "source.when.else": HOLDS,
  },
  array: { "expr.array.items": HOLDS, "array.item": HOLDS, array: HOLDS },
  // A closure holds its captures; the probe in its body is not a capture.
  lambda: { lambda: [true, true, true, true], "lambda.stmt-body": [true, true, true, true] },
}

/** The same, with the probe in EVERY value position at once (`fill`): a conditional and a logical expression are the probe. */
const FILLED: { readonly [K in TsirExpr["k"]]: Row | undefined } = {
  lit: undefined,
  libConst: undefined,
  var: undefined,
  field: [false, false, false, false],
  index: [false, false, false, false],
  call: [false, false, false, false],
  libCall: [false, false, false, false],
  extCall: [false, false, false, false],
  num: [false, false, false, false],
  strConcat: [false, false, false, false],
  eq: [false, false, false, false],
  rel: [false, false, false, false],
  not: [false, false, false, false],
  typeTest: [false, false, false, false],
  yieldStar: [false, false, false, false],
  logic: [true, true, false, false],
  cond: [true, true, false, false],
  assumeCast: [true, true, false, false],
  object: [true, true, true, false],
  spreadUpdate: [true, true, true, false],
  spreadMerge: [true, true, true, false],
  array: [true, true, true, false],
  lambda: [true, true, true, true],
}

describe("the position sweep: a fresh literal and a shared local in every position of the position table", () => {
  it("every position has an expectation, and every expectation a position", () => {
    const seen = new Set<string>()
    for (const [name, wrap] of exprPositions) {
      const kind = wrap(PROBES.fresh).k
      expect(Object.hasOwn(SWEEP[kind], name), `no expectation for position ${name} (kind ${kind})`).toBe(true)
      seen.add(`${kind}/${name}`)
    }
    const expected = Object.entries(SWEEP).flatMap(([kind, rows]) => Object.keys(rows).map((name) => `${kind}/${name}`))
    expect([...seen].sort()).toEqual(expected.sort())
  })

  for (const [name, wrap] of exprPositions) {
    it(`position ${name}: one probe, siblings are literals`, () => {
      const kind = wrap(PROBES.fresh).k
      const [freshFresh, freshOwned, sharedFresh, sharedOwned] = SWEEP[kind][name] as Row
      const withFresh = retype(wrap(PROBES.fresh))
      const withShared = retype(wrap(PROBES.shared))
      expect([isFreshStorage(withFresh), isUniquelyOwned(withFresh)], `${name} with a fresh literal`).toEqual([freshFresh, freshOwned])
      expect([isFreshStorage(withShared), isUniquelyOwned(withShared)], `${name} with a shared local`).toEqual([sharedFresh, sharedOwned])
    })
  }

  it("with the probe in every value position at once, the kind's rule is visible: a conditional / logical expression / cast IS its operand", () => {
    const kinds = new Set<TsirExpr["k"]>()
    for (const [name, wrap] of exprPositions) {
      const kind = wrap(PROBES.fresh).k
      const expectation = FILLED[kind]
      if (expectation === undefined) continue
      kinds.add(kind)
      for (const [probeName, probe] of [["fresh", PROBES.fresh], ["shared", PROBES.shared]] as const) {
        const filled = retype(fill(wrap(lit(7)), probe) as TsirExpr)
        const [fresh, owned] = probeName === "fresh" ? [expectation[0], expectation[1]] : [expectation[2], expectation[3]]
        expect([isFreshStorage(filled), isUniquelyOwned(filled)], `${name} filled with a ${probeName} probe`).toEqual([fresh, owned])
      }
    }
    expect([...kinds].sort()).toEqual(Object.entries(FILLED).filter(([, row]) => row !== undefined).map(([kind]) => kind).sort())
  })
})

// --- the corpus census (moved from receiver-mutation.test.ts) ---------------------------------------------

describe("every receiver-mutating call of every extracted corpus declaration is on fresh storage or an owned local builder", () => {
  it("accounts for each call of the fixtures corpus (T-P0-47, T-P2-31): the same walk the lowering uses leaves none", async () => {
    const { program } = await extractCached("tsconfig.json", resolve(decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, "")), "fixtures"))
    const census: string[] = []
    const inspect = (decl: string, body: readonly TsirStmt[] | TsirExpr): void => {
      const builders = Array.isArray(body) ? admittedLocalBuilders(body as readonly TsirStmt[]) : new Set<TsirExpr>()
      const visit = (e: TsirExpr): void => {
        if (e.k !== "extCall" && e.k !== "libCall") return
        const id = e.k === "extCall" ? e.ext : e.model
        const written = builtinCallOf(e)
        if (written === undefined || written.row.facts.writes === null) return
        const operand = written.row.facts.writes.operand === "receiver" ? e.receiver : e.args[0]
        census.push(`${decl} ${id} ${operand === undefined || operand === null ? "none" : isFreshStorage(operand) ? "fresh" : builders.has(e) ? "builder" : "SHARED"}`)
      }
      if (Array.isArray(body)) walkStmts(body as readonly TsirStmt[], { expr: visit })
      else visit(body as TsirExpr)
    }
    for (const module of program.modules) {
      for (const fn of module.functions) inspect(fn.id, fn.body)
    }
    expect(census.filter((line) => !line.endsWith(" fresh") && !line.endsWith(" builder"))).toEqual([])
    // The sort of a spread copy in visible-fields, a facade call since T-P2-29 (`TsLean.Array.sortDefaultStr`), the
    // updates of the owned local `Map` builder of both copies of groupByHead (T-P2-31: each `existing.push(rest)` is the
    // second `set`, its write-back), and the explicit stack of exceedsJsonDepth (T-P0-79: `const frame = stack.pop()`
    // takes the element out, the two `stack.push(…)` statements put frames in), and the explicit stacks of roleNames and
    // flattenPermissions with their result sets, and flattenAll's (T-P0-75: their visited sets are dropped, spec 007 §5a).
    expect(census.sort()).toEqual([
      "v:apps/field-path-project.ts#groupByHead x:es/Map#prototype.set builder",
      "v:apps/field-path-project.ts#groupByHead x:es/Map#prototype.set builder",
      "v:apps/group-by-head.ts#groupByHead x:es/Map#prototype.set builder",
      "v:apps/group-by-head.ts#groupByHead x:es/Map#prototype.set builder",
      "v:apps/iterative-json-depth-guard.ts#exceedsJsonDepth x:es/Array#prototype.pop builder",
      "v:apps/iterative-json-depth-guard.ts#exceedsJsonDepth x:es/Array#prototype.push builder",
      "v:apps/iterative-json-depth-guard.ts#exceedsJsonDepth x:es/Array#prototype.push builder",
      "v:apps/iterative-role-names.ts#flattenAll x:es/Set#prototype.add builder",
      "v:apps/iterative-role-names.ts#flattenPermissions x:es/Array#prototype.pop builder",
      "v:apps/iterative-role-names.ts#flattenPermissions x:es/Array#prototype.push builder",
      "v:apps/iterative-role-names.ts#flattenPermissions x:es/Set#prototype.add builder",
      "v:apps/iterative-role-names.ts#roleNames x:es/Array#prototype.pop builder",
      "v:apps/iterative-role-names.ts#roleNames x:es/Array#prototype.push builder",
      "v:apps/iterative-role-names.ts#roleNames x:es/Set#prototype.add builder",
      "v:apps/visible-fields.ts#unionFields lib:es/Array#prototype.sort fresh",
    ])
  })
})

// --- the parameter-mutation flow reads the relation class by class (T-SRC-04 removed the "part of every operand" clause) ---

describe("paramMutationFacts reads a returned operand as the operand, not as part of everything it holds", () => {
  const P = local("p") as LocalId
  const Q = local("q") as LocalId
  const T = local("t") as LocalId
  const binding = (id: LocalId, name: string, init: TsirExpr): TsirStmt => ({ k: "let", id, name, type: ARR, mutable: false, init })
  const p = v("p")
  const q = v("q")
  const t = v("t")
  const writeT: TsirStmt = { k: "assign", target: { k: "field", base: { k: "local", local: T }, name: "n" }, value: lit(1) }
  const assign = ext("x:es/ObjectConstructor#assign", undefined, [q, objectOf()])

  it("`const q = { inner: p }; const t = Object.assign(q, {}); t.n = 1` writes q's own slot, never p", () => {
    // `t` IS `q`: a write to its own slot is a write to `q`. `q` merely HOLDS `p`, so `p` is not mutated.
    const facts = paramMutationFacts([binding(Q, "q", objectOf(p)), binding(T, "t", assign), writeT], [P])
    expect(facts.direct).toEqual([])
  })

  it("control: a write BELOW t's own slots reaches what q holds, `p`", () => {
    const deep: TsirStmt = { k: "assign", target: { k: "field", base: { k: "field", base: { k: "local", local: T }, name: "inner" }, name: "n" }, value: lit(1) }
    const facts = paramMutationFacts([binding(Q, "q", objectOf(p)), binding(T, "t", assign), deep], [P])
    expect(facts.direct).toEqual([P])
  })

  it("control: a part of the parameter (a field read) is written through its own slots", () => {
    const facts = paramMutationFacts([binding(T, "t", field(p)), writeT], [P])
    expect(facts.direct).toEqual([P])
    expect(t.k).toBe("var")
  })
})
