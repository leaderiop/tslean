import { describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { recordClassPaths, undeclaredFields } from "../src/compare.ts"
import { captureNode } from "../src/run.ts"
import type { DrtFunction } from "../src/run.ts"
import type { Erased, TsOutcome } from "../src/tsrunner.ts"

/* T-P6-49: an instance of a class the front end admitted as a record (T-P6-05, T-P6-09) is compared by the record the
 * model builds. The runner reports the instance as an erased fact (`what: "instance"`, the constructor's name); the
 * comparison drops that fact only where the declared type reads a record of that class's name at the fact's path, and the
 * instance's own data properties (what the structured clone keeps) are then encoded at the record, an extra own property
 * still being an undeclared field. Every other instance stays a `shape` violation. Pure: no worker, no oracle. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const INIT = "t:fx.ts#Init" as TypeId
const OTHER = "t:fx.ts#Other" as TypeId
const OUTER = "t:fx.ts#Outer" as TypeId
const SHAPE = "t:fx.ts#Shape" as TypeId
const CIRCLE = "t:fx.ts#Circle" as TypeId
const ref = (decl: TypeId): TsirType => ({ k: "ref", decl }) as unknown as TsirType
const field = (name: string, type: TsirType) => ({ name, type, optional: false })
const decls = [
  { k: "record", id: INIT, name: "Init", exact: true, fields: [field("a", NUM), field("b", STR), field("c", STR)] },
  { k: "record", id: OTHER, name: "Other", exact: true, fields: [field("a", NUM)] },
  { k: "record", id: OUTER, name: "Outer", exact: true, fields: [field("inner", ref(INIT)), field("n", NUM)] },
  { k: "record", id: CIRCLE, name: "Circle", exact: true, fields: [field("r", NUM)] },
  { k: "union", id: SHAPE, name: "Shape", tagField: "kind", variants: [{ tag: "circle", record: CIRCLE }] },
] as unknown as TsirTypeDecl[]
const codec = valueCodec(typeTable(decls))
const types = codec.types

/** What the structured clone of `new Init("")` is: its own data properties, in definition order. */
const init = (b = "!") => ({ a: 6, b, c: "x" })
const instance = (path: string, detail: string | null = "Init") => ({ path, what: "instance" as const, ...(detail === null ? {} : { detail }) })

const fn = (result: TsirType, extra: Partial<DrtFunction> = {}): DrtFunction => ({
  key: "v:fx.ts#f", module: "fx.ts", name: "f", kind: "function", exported: true, params: [], result, throws: null, refused: null,
  modulePath: "/fx.ts", mutatesParams: [], mutatesCaptures: false, async: false, ...extra,
})
const caseOf = (f: DrtFunction, raw: readonly unknown[]) => ({
  index: 0, request: "", illTyped: false, illTypedReason: null, outside: null,
  args: f.params.map((p, i) => { const e = codec.encodeAt(raw[i], p); if (!e.ok) throw new Error(e.reason); return e.value }),
})
const capture = (f: DrtFunction, outcome: TsOutcome, raw: readonly unknown[] = []) =>
  captureNode(f, caseOf(f, raw), outcome, codec) as unknown as { k: string; value: unknown; violations: string[] }
const returned = (value: unknown, erased: readonly Erased[], argsAfter: unknown[] = []): TsOutcome => ({ k: "returned", value, argsAfter, erased })

describe("recordClassPaths: the paths where the declared type reads a record, and its name (T-P6-49)", () => {
  it("the root, a record field, array elements, map keys and values, set members, an option and a union variant", () => {
    expect([...recordClassPaths(init(), ref(INIT), types)]).toEqual([["$", "Init"]])
    expect([...recordClassPaths({ inner: init(), n: 1 }, ref(OUTER), types)]).toEqual([["$", "Outer"], ["$.inner", "Init"]])
    expect([...recordClassPaths([init(), init()], { k: "array", elem: ref(INIT), readonly: true } as TsirType, types)]).toEqual([["$[0]", "Init"], ["$[1]", "Init"]])
    expect([...recordClassPaths(new Map([[init(), init()]]), { k: "map", key: ref(INIT), value: ref(INIT) } as TsirType, types, "$arg2")]).toEqual([["$arg2<key #0>", "Init"], ["$arg2<value #0>", "Init"]])
    expect([...recordClassPaths(new Set([init()]), { k: "set", elem: ref(INIT) } as TsirType, types)]).toEqual([["${#0}", "Init"]])
    expect([...recordClassPaths(init(), { k: "option", some: ref(INIT) } as TsirType, types)]).toEqual([["$", "Init"]])
    // A tuple: each element is read at its own position's type, so only the record-typed position is a record path.
    expect([...recordClassPaths([init(), 3], { k: "tuple", elems: [ref(INIT), NUM], readonly: true } as TsirType, types)]).toEqual([["$[0]", "Init"]])
    // The record-typed position after the first: the element is read at its own index's type and named by its own index.
    expect([...recordClassPaths([3, init()], { k: "tuple", elems: [NUM, ref(INIT)], readonly: true } as TsirType, types)]).toEqual([["$[1]", "Init"]])
    expect([...recordClassPaths({ kind: "circle", r: 1 }, ref(SHAPE), types)]).toEqual([["$", "Circle"]])
  })

  it("nothing where the type does not guide to a record: a primitive, an opaque type, an unguided type, a union whose tag names no variant", () => {
    expect(recordClassPaths(init(), NUM, types).size).toBe(0)
    expect(recordClassPaths(init(), { k: "opaque" } as unknown as TsirType, types).size).toBe(0)
    expect(recordClassPaths(init(), null, types).size).toBe(0)
    expect(recordClassPaths({ kind: "square", r: 1 }, ref(SHAPE), types).size).toBe(0)
  })

  it("undeclaredFields, on the same walk, still names an extra own property at every record path", () => {
    expect(undeclaredFields({ inner: { ...init(), extra: 1 }, n: 1, more: 2 }, ref(OUTER), types)).toEqual(["$.more: undeclared field on the Node value", "$.inner.extra: undeclared field on the Node value"])
    expect(undeclaredFields({ kind: "circle", r: 1, x: 0 }, ref(SHAPE), types)).toEqual(["$.x: undeclared field on the Node value"])
  })
})

describe("captureNode: an instance of an admitted record class is its record (T-P6-49)", () => {
  it("the reproduction: a returned instance of Init, read at Init, is no violation and encodes as the record", () => {
    const out = capture(fn(ref(INIT)), returned(init(), [instance("$")]))
    expect(out.violations).toEqual([])
    expect(out).toMatchObject({ k: "ok", value: { k: "rec", fields: [["a", { k: "int", digits: "6" }], ["b", { k: "str", value: "!" }], ["c", { k: "str", value: "x" }]] } })
  })

  it("nested instances: a record field, array elements", () => {
    expect(capture(fn(ref(OUTER)), returned({ inner: init(), n: 1 }, [instance("$.inner")])).violations).toEqual([])
    expect(capture(fn({ k: "array", elem: ref(INIT), readonly: true } as TsirType), returned([init(), init()], [instance("$[0]"), instance("$[1]")])).violations).toEqual([])
  })

  it("a tuple element: result [Init, number], the instance at $[0] is its record; at $[1] (a number position) it still diverges", () => {
    const pair = fn({ k: "tuple", elems: [ref(INIT), NUM], readonly: true } as TsirType)
    expect(capture(pair, returned([init(), 3], [instance("$[0]")])).violations).toEqual([])
    expect(capture(pair, returned([init(), 3], [instance("$[1]")])).violations).toEqual(["$[1]: an instance of Init (the model has plain values only)"])
  })

  it("a tuple element after the first: result [number, Init], the instance at $[1] is its record; at $[0] (a number position) it still diverges", () => {
    const pair = fn({ k: "tuple", elems: [NUM, ref(INIT)], readonly: true } as TsirType)
    expect(capture(pair, returned([3, init()], [instance("$[1]")])).violations).toEqual([])
    expect(capture(pair, returned([3, init()], [instance("$[0]")])).violations).toEqual(["$[0]: an instance of Init (the model has plain values only)"])
  })

  it("a thrown instance read at the declared thrown record, and an argument after the call read at its parameter type", () => {
    const thrower = fn(NUM, { throws: ref(INIT) })
    expect(capture(thrower, { k: "threw", thrown: { k: "value", value: init() }, argsAfter: [], erased: [instance("$<thrown>")] }).violations).toEqual([])
    const reader = fn(NUM, { params: [ref(OUTER)] })
    expect(capture(reader, returned(1, [instance("$arg0.inner")], [{ inner: init(), n: 2 }]), [{ inner: init(), n: 2 }]).violations).toEqual([])
  })

  it("an argument after the first is read at its own parameter type: params [Other, Init], an Init instance at $arg1 is its record; at $arg0 (read at Other) it diverges", () => {
    const reader = fn(NUM, { params: [ref(OTHER), ref(INIT)] })
    const raw = [{ a: 1 }, init()]
    expect(capture(reader, returned(1, [instance("$arg1")], [{ a: 1 }, init()]), raw).violations).toEqual([])
    expect(capture(reader, returned(1, [instance("$arg0")], [{ a: 1 }, init()]), raw).violations).toEqual(["$arg0: an instance of Init (the model has plain values only)"])
  })

  it("the argument value is read at its own index: params [Init[], Init[]], args after [[], [init]]: an Init instance at $arg1[0] is its record; at $arg0[0] (the empty array) it diverges", () => {
    const inits = { k: "array", elem: ref(INIT), readonly: true } as TsirType
    const reader = fn(NUM, { params: [inits, inits] })
    const raw = [[], [init()]]
    expect(capture(reader, returned(1, [instance("$arg1[0]")], [[], [init()]]), raw).violations).toEqual([])
    expect(capture(reader, returned(1, [instance("$arg0[0]")], [[], [init()]]), raw).violations).toEqual(["$arg0[0]: an instance of Init (the model has plain values only)"])
  })

  it("an instance of another class at the record's path still diverges (the prototype is not the record class's)", () => {
    expect(capture(fn(ref(INIT)), returned(init(), [instance("$", "Box")])).violations).toEqual(["$: an instance of Box (the model has plain values only)"])
    expect(capture(fn(ref(INIT)), returned(init(), [instance("$", null)])).violations).toEqual(["$: an instance of an anonymous class (the model has plain values only)"])
    // A record of another name: an `Init` instance where the type reads `Other`.
    expect(capture(fn(ref(OTHER)), returned({ a: 6 }, [instance("$")])).violations).toEqual(["$: an instance of Init (the model has plain values only)"])
  })

  it("an instance where the type reads no record still diverges: a primitive or unguided result, a path the type does not reach, an opaque thrown type", () => {
    expect(capture(fn({ k: "opaque", origin: { k: "lib", name: "x" } }), returned(init(), [instance("$")])).violations).toContain("$: an instance of Init (the model has plain values only)")
    expect(capture(fn(ref(OUTER)), returned({ inner: init(), n: 1 }, [instance("$.n")])).violations).toEqual(["$.n: an instance of Init (the model has plain values only)"])
    expect(capture(fn(ref(INIT)), returned(init(), [instance("$.a")])).violations).toEqual(["$.a: an instance of Init (the model has plain values only)"])
    const opaque = fn(NUM, { throws: "opaque" })
    expect(capture(opaque, { k: "threw", thrown: { k: "value", value: init() }, argsAfter: [], erased: [instance("$<thrown>")] }).violations).toEqual(["$<thrown>: an instance of Init (the model has plain values only)"])
    // A thrown instance is never read at the result type, and a returned one never at the thrown type.
    const both = fn(ref(INIT), { throws: ref(OTHER) })
    expect(capture(both, { k: "threw", thrown: { k: "value", value: { a: 1 } }, argsAfter: [], erased: [instance("$<thrown>")] }).violations).toEqual(["$<thrown>: an instance of Init (the model has plain values only)"])
    expect(capture(fn(NUM, { throws: ref(INIT) }), returned(1, [instance("$")])).violations).toEqual(["$: an instance of Init (the model has plain values only)"])
    // On a throw, `$` names no value (the runner walks the thrown value as `$<thrown>`): a fact there is not read at the result.
    expect(capture(fn(ref(INIT)), { k: "threw", thrown: { k: "value", value: init() }, argsAfter: [], erased: [instance("$")] }).violations).toContain("$: an instance of Init (the model has plain values only)")
    // On a return, `$<thrown>` names no value: a fact there is not read at the thrown type.
    expect(capture(fn(ref(INIT), { throws: ref(INIT) }), returned(init(), [instance("$<thrown>")])).violations).toEqual(["$<thrown>: an instance of Init (the model has plain values only)"])
  })

  it("an instance with an extra own property is a record with an undeclared field (a shape violation)", () => {
    expect(capture(fn(ref(INIT)), returned({ ...init(), extra: 1 }, [instance("$")])).violations).toEqual(["$.extra: undeclared field on the Node value"])
  })

  it("other erased facts are untouched: an accessor, symbol keys and a hole beside an accepted instance", () => {
    const out = capture(fn({ k: "array", elem: ref(INIT), readonly: true } as TsirType), returned([init()], [instance("$[0]"), { path: "$[1]", what: "hole" }, { path: "$[0]", what: "symbol-keys" }]))
    expect(out.violations).toEqual(["$[1]: an array hole", "$[0]: symbol-keyed properties"])
    // Only an instance fact is ever dropped, whatever else a fact carries.
    expect(capture(fn(ref(INIT)), returned(init(), [{ path: "$", what: "accessor", detail: "Init" }])).violations).toEqual(["$: an accessor property"])
  })
})
