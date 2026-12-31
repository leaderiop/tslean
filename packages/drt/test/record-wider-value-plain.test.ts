import { describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { undeclaredFields } from "../src/compare.ts"
import { captureNode } from "../src/run.ts"
import { BLIND_SPOTS } from "../src/report.ts"
import type { DrtFunction } from "../src/run.ts"
import type { Erased, TsOutcome } from "../src/tsrunner.ts"

/* T-P6-69: a value of a wider record type at a declared plain record type (an interface, an alias, an object type) is a
 * plain object that holds own keys beyond the record. TypeScript does not excess-check a value that is not a fresh literal,
 * the translation converts it to the record at the flow (D-02), and no verified code reads the keys it drops (R-Exact
 * refuses every reflective read of a value that is not exact, EL-COMP-007 §6). So in the result and in the thrown value
 * DRT compares such a plain object by its declared fields: its extra own keys are no `undeclared field`. An instance of a
 * class admitted as a record (T-P6-49) is still held to its record's keys, and so is an argument after the call. Pure: no
 * worker, no oracle (the end-to-end row is packages/cli/test/drt-record-wider-value-plain.test.ts). */

const NUM: TsirType = { k: "num" }
const PT = "t:fx.ts#IPt" as TypeId
const HOLDER = "t:fx.ts#Holder" as TypeId
const INIT = "t:fx.ts#Init" as TypeId
const BOX = "t:fx.ts#Box" as TypeId
const SHAPE = "t:fx.ts#Shape" as TypeId
const CIRCLE = "t:fx.ts#Circle" as TypeId
const ref = (decl: TypeId): TsirType => ({ k: "ref", decl }) as unknown as TsirType
const field = (name: string, type: TsirType) => ({ name, type, optional: false })
const decls = [
  { k: "record", id: PT, name: "IPt", exact: true, fields: [field("x", NUM), field("y", NUM)] },
  { k: "record", id: HOLDER, name: "Holder", exact: true, fields: [field("p", ref(PT)), field("i", ref(INIT))] },
  // A record class's record (`class Init { readonly a = 0 }`) and one holding a plain record (`class Box { readonly p: IPt }`).
  { k: "record", id: INIT, name: "Init", exact: true, fields: [field("a", NUM)] },
  { k: "record", id: BOX, name: "Box", exact: true, fields: [field("p", ref(PT))] },
  { k: "record", id: CIRCLE, name: "Circle", exact: true, fields: [field("r", NUM)] },
  { k: "union", id: SHAPE, name: "Shape", tagField: "kind", variants: [{ tag: "circle", record: CIRCLE }] },
] as unknown as TsirTypeDecl[]
const codec = valueCodec(typeTable(decls))
const types = codec.types

const instance = (path: string, detail: string): Erased => ({ path, what: "instance", detail })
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
const returned = (value: unknown, erased: readonly Erased[] = [], argsAfter: unknown[] = []): TsOutcome => ({ k: "returned", value, argsAfter, erased })
const threw = (value: unknown, erased: readonly Erased[] = []): TsOutcome => ({ k: "threw", thrown: { k: "value", value }, argsAfter: [], erased })

describe("undeclaredFields with the instance paths: only an admitted class's instance is held to its record's keys (T-P6-69)", () => {
  it("without instance paths every record part is checked, as before", () => {
    expect(undeclaredFields({ x: 1, y: 2, z: 3 }, ref(PT), types)).toEqual(["$.z: undeclared field on the Node value"])
  })

  it("a plain object part is skipped at the root, in a field, an element and a union variant; an instance part is checked", () => {
    const none = new Set<string>()
    expect(undeclaredFields({ x: 1, y: 2, z: 3 }, ref(PT), types, "$", none)).toEqual([])
    expect(undeclaredFields([{ x: 1, y: 2, z: 3 }], { k: "array", elem: ref(PT), readonly: true } as TsirType, types, "$", none)).toEqual([])
    expect(undeclaredFields({ kind: "circle", r: 1, x: 0 }, ref(SHAPE), types, "$", none)).toEqual([])
    expect(undeclaredFields({ a: 1, extra: 2 }, ref(INIT), types, "$", new Set(["$"]))).toEqual(["$.extra: undeclared field on the Node value"])
    // An instance below a plain object, and a plain object below an instance: each part by its own kind.
    expect(undeclaredFields({ p: { x: 1, y: 2, z: 3 }, i: { a: 1, extra: 2 }, w: 0 }, ref(HOLDER), types, "$", new Set(["$.i"]))).toEqual(["$.i.extra: undeclared field on the Node value"])
    expect(undeclaredFields({ p: { x: 1, y: 2, z: 3 }, extra: 1 }, ref(BOX), types, "$", new Set(["$"]))).toEqual(["$.extra: undeclared field on the Node value"])
  })
})

describe("captureNode: the result and the thrown value at a plain record type compare their declared fields (T-P6-69)", () => {
  it("wideIface: a returned plain object with an extra own key is no violation and encodes as the record", () => {
    const out = capture(fn(ref(PT)), returned({ x: 1, y: 2, z: 3 }))
    expect(out.violations).toEqual([])
    expect(out).toMatchObject({ k: "ok", value: { k: "rec", fields: [["x", { k: "int", digits: "1" }], ["y", { k: "int", digits: "2" }]] } })
  })

  it("a field, an element, an option and a thrown value at a declared plain record type", () => {
    expect(capture(fn(ref(HOLDER)), returned({ p: { x: 1, y: 2, z: 3 }, i: { a: 1 } }, [instance("$.i", "Init")])).violations).toEqual([])
    expect(capture(fn({ k: "array", elem: ref(PT), readonly: true } as TsirType), returned([{ x: 1, y: 2, z: 3 }])).violations).toEqual([])
    expect(capture(fn({ k: "option", some: ref(PT), none: "undef" } as unknown as TsirType), returned({ x: 1, y: 2, z: 3 })).violations).toEqual([])
    expect(capture(fn(NUM, { throws: ref(PT) }), threw({ x: 1, y: 2, z: 3 })).violations).toEqual([])
  })

  it("only an admitted instance's path holds the part to its keys: another erased fact at the path does not", () => {
    expect(capture(fn(ref(PT)), returned({ x: 1, y: 2, z: 3 }, [{ path: "$", what: "accessor" }])).violations).toEqual(["$: an accessor property"])
  })

  it("an admitted class's instance with an extra own property still diverges, at the root, in a field and thrown", () => {
    expect(capture(fn(ref(INIT)), returned({ a: 1, extra: 2 }, [instance("$", "Init")])).violations).toEqual(["$.extra: undeclared field on the Node value"])
    expect(capture(fn(ref(HOLDER)), returned({ p: { x: 1, y: 2 }, i: { a: 1, extra: 2 } }, [instance("$.i", "Init")])).violations).toEqual(["$.i.extra: undeclared field on the Node value"])
    expect(capture(fn(NUM, { throws: ref(INIT) }), threw({ a: 1, extra: 2 }, [instance("$<thrown>", "Init")])).violations).toEqual(["$<thrown>.extra: undeclared field on the Node value"])
    // An instance fact the type does not read as its class's record is no admitted instance: its keys are not checked,
    // and the instance itself is the violation.
    expect(capture(fn(ref(PT)), returned({ x: 1, y: 2, z: 3 }, [instance("$", "Init")])).violations).toEqual(["$: an instance of Init (the model has plain values only)"])
  })

  it("an argument after the call is still held to its declared keys: a key the call wrote is a violation", () => {
    const reader = fn(NUM, { params: [ref(PT)] })
    expect(capture(reader, returned(1, [], [{ x: 1, y: 2, z: 3 }]), [{ x: 1, y: 2 }]).violations).toEqual(["$arg0.z: undeclared field on the Node value"])
    const writer = fn(NUM, { params: [ref(PT)], mutatesParams: [0] })
    expect(capture(writer, returned(1, [], [{ x: 1, y: 2, z: 3 }]), [{ x: 1, y: 2 }]).violations).toEqual(["$arg0.z: undeclared field on the Node value"])
  })

  it("the report names the blind spot", () => {
    expect(BLIND_SPOTS.filter((b) => b.startsWith("an extra own property of a plain object at a declared plain record type"))).toHaveLength(1)
  })
})
