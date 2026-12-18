import { describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { recordClassPaths, undeclaredFields } from "../src/compare.ts"
import { captureNode } from "../src/run.ts"
import type { DrtFunction } from "../src/run.ts"
import type { Erased, TsOutcome } from "../src/tsrunner.ts"

/* T-P2-163: since T-P2-158 a `Record<string, V>` value (the `map` marked `plain`) reaches Node and comes back as a plain
 * object, not a JS `Map`. The record walk under `undeclaredFields` and `recordClassPaths` enters its own values at the
 * map's value type, with the runner's path for a plain object's property (`<path>.<key>`, `tsrunner.ts` `visit`), as it
 * enters an ES `Map`'s keys and values. Pure: no worker, no oracle. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const R = "t:fx.ts#R" as TypeId
const ref = (decl: TypeId): TsirType => ({ k: "ref", decl }) as unknown as TsirType
const field = (name: string, type: TsirType) => ({ name, type, optional: false })
const decls = [{ k: "record", id: R, name: "R", exact: true, fields: [field("a", NUM), field("b", STR)] }] as unknown as TsirTypeDecl[]
const codec = valueCodec(typeTable(decls))
const types = codec.types

/** `Record<string, R>`: the string-keyed plain object (tsir/0.14). */
const PLAIN: TsirType = { k: "map", key: STR, value: ref(R), plain: true } as TsirType
/** `Map<string, R>`: the ES `Map` at the same key and value types. */
const ES_MAP: TsirType = { k: "map", key: STR, value: ref(R) } as TsirType
const r = (b = "!") => ({ a: 1, b })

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
const instance = (path: string) => ({ path, what: "instance" as const, detail: "R" })

describe("recordClassPaths: the values of a string-keyed plain object at a `map` marked `plain` (T-P2-163)", () => {
  it("an admitted instance at $.<key> of a Record<string, R> result is listed, one path per own key", () => {
    expect([...recordClassPaths({ x: r(), y: r() }, PLAIN, types)]).toEqual([["$.x", "R"], ["$.y", "R"]])
    expect([...recordClassPaths({ k: r() }, PLAIN, types, "$arg1")]).toEqual([["$arg1.k", "R"]])
  })

  it("keys the prototype chain would answer for (`__proto__`, `constructor`) and array-index names are read as own properties", () => {
    const o = Object.fromEntries([["__proto__", r()], ["constructor", r()], ["0", r()]])
    expect([...recordClassPaths(o, PLAIN, types)]).toEqual([["$.0", "R"], ["$.__proto__", "R"], ["$.constructor", "R"]])
    // A key the object does not own is never visited, even when its prototype answers it.
    expect(recordClassPaths(Object.create({ inherited: r() }) as object, PLAIN, types).size).toBe(0)
  })

  it("an ES Map is still walked by <key #i>/<value #i>, and a plain object at an unmarked map type (an ES `Map`) is not entered", () => {
    expect([...recordClassPaths(new Map([["x", r()]]), ES_MAP, types)]).toEqual([["$<value #0>", "R"]])
    expect(recordClassPaths({ x: r() }, ES_MAP, types).size).toBe(0)
  })

  it("captureNode: an admitted instance held in a Record result is its record, not an erased instance", () => {
    expect(capture(fn(PLAIN), returned({ x: r() }, [instance("$.x")])).violations).toEqual([])
    // The same fact at a path the type does not reach still diverges.
    expect(capture(fn(PLAIN), returned({ x: r() }, [instance("$.x.a")])).violations).toEqual(["$.x.a: an instance of R (the model has plain values only)"])
  })
})

describe("undeclaredFields: a record nested in a Record<string, R> value (T-P2-163)", () => {
  it("an undeclared own key added to a nested R is reported at $arg<i>.<key>.<field>", () => {
    expect(undeclaredFields({ x: r(), y: { ...r(), extra: 1 } }, PLAIN, types, "$arg0")).toEqual(["$arg0.y.extra: undeclared field on the Node value"])
  })

  it("captureNode: an argument the summary does not declare mutated whose nested R gained a key is a violation", () => {
    const reader = fn(NUM, { params: [PLAIN] })
    const raw = [{ x: r() }]
    expect(capture(reader, returned(1, [], [{ x: { ...r(), extra: 1 } }]), raw).violations).toContain("$arg0.x.extra: undeclared field on the Node value")
    expect(capture(reader, returned(1, [], [{ x: r() }]), raw).violations).toEqual([])
  })
})
