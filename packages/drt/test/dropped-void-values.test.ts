import { describe, expect, it } from "vitest"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TslValue, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { classify } from "../src/compare.ts"
import { captureEffect, classifyEffect, encodeChannelAt } from "../src/effect-gate.ts"
import { EFFECT_OPTION_MODEL } from "../src/effect.ts"
import { captureNode, nodeCall, signatureOf } from "../src/run.ts"
import type { DrtFunction } from "../src/run.ts"
import type { Erased, TsOutcome } from "../src/tsrunner.ts"

/* T-P6-262: a place of type `void` may hold any value, and the model holds none of them (`TsLean.JsVoid`). The codec has no
 * encoding for such a value; the gate leaves it out, says so in the verdict, and compares everything else. */

const NUM: TsirType = { k: "num" }
const VOID: TsirType = { k: "void" }
const HELD = "t:fx.ts#Held" as TypeId
const NAME = "t:fx.ts#Nothing" as TypeId
const ref = (decl: TypeId): TsirType => ({ k: "ref", decl }) as unknown as TsirType
const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
const codec = valueCodec(typeTable([
  { k: "record", id: HELD, name: "Held", exact: true, fields: [{ name: "v", type: VOID, optional: false }, { name: "n", type: NUM, optional: false }] },
  { k: "alias", id: NAME, name: "Nothing", target: VOID },
] as unknown as TsirTypeDecl[]))
const fn = (result: TsirType, extra: Partial<DrtFunction> = {}): DrtFunction => ({
  key: "v:fx.ts#f", module: "fx.ts", name: "f", kind: "function", exported: true, params: [], result, throws: null, refused: null,
  modulePath: "/fx.ts", mutatesParams: [], mutatesCaptures: false, async: false, ...extra,
})
const caseOf = (args: readonly TslValue[] = []) => ({ index: 0, request: "", illTyped: false, illTypedReason: null, outside: null, args })
const returned = (value: unknown, erased: readonly Erased[] = [], argsAfter: readonly unknown[] = []): TsOutcome => ({ k: "returned", value, argsAfter, erased })
const undef: TslValue = { k: "undef" }
const int = (n: number): TslValue => ({ k: "int", digits: String(n) })
const held = (n: number): TslValue => ({ k: "rec", fields: [["v", undef], ["n", int(n)]] })
const verdict = (f: DrtFunction, outcome: TsOutcome, lean: TslValue, args: readonly TslValue[] = [], post?: readonly TslValue[]) =>
  classify(captureNode(f, caseOf(args), outcome, codec), { k: "ok", value: lean, ...(post === undefined ? {} : { post }) } as never, signatureOf(f), codec.types)

describe("a value at a place of type `void` (T-P6-262)", () => {
  it("has no encoding: the codec never writes `undefined` for it", () => {
    expect(codec.encodeAt(undefined, VOID)).toEqual({ ok: true, value: undef })
    expect(codec.encodeAt(5, VOID)).toMatchObject({ ok: false, path: "$" })
    expect(codec.encodeAt({ v: 5, n: 1 }, ref(HELD))).toMatchObject({ ok: false, path: "$.v" })
    expect(() => codec.encode(null, VOID)).toThrow("the model has no value for it")
  })

  it("is left out where the caller asks for it, and its path is given; the next call is strict again", () => {
    const dropped: string[] = []
    expect(codec.encodeAt([{ v: 5, n: 1 }, { v: undefined, n: 2 }], list(ref(HELD)), dropped)).toEqual({ ok: true, value: { k: "arr", items: [held(1), held(2)] } })
    expect(dropped).toEqual(["$[0].v"])
    expect(codec.encodeAt(5, VOID).ok).toBe(false)
  })

  it("agrees and is counted; `undefined` agrees and is not", () => {
    expect(verdict(fn(VOID), returned(5), undef)).toEqual({ bucket: "agree", outcome: "ok", dropped: true })
    expect(verdict(fn(VOID), returned(undefined), undef)).toEqual({ bucket: "agree", outcome: "ok" })
    expect(verdict(fn(list(VOID)), returned([5]), { k: "arr", items: [undef] })).toEqual({ bucket: "agree", outcome: "ok", dropped: true })
  })

  it("does not hide a difference beside it", () => {
    expect(verdict(fn(ref(HELD)), returned({ v: 5, n: 1 }), held(1))).toEqual({ bucket: "agree", outcome: "ok", dropped: true })
    expect(verdict(fn(ref(HELD)), returned({ v: 5, n: 1 }), held(2))).toMatchObject({ bucket: "divergence", kind: "ok/ok" })
    expect(verdict(fn(list(VOID)), returned([5, 6]), { k: "arr", items: [undef] })).toMatchObject({ bucket: "divergence", kind: "ok/ok" })
  })

  it("is no violation of the model, whatever it is; the same fact beside it is one", () => {
    const at = (path: string): Erased => ({ path, what: "instance", detail: "C" })
    expect(verdict(fn(ref(HELD)), returned({ v: { a: 1n }, n: 1 }, [at("$.v"), at("$.v.b[0]")]), held(1))).toEqual({ bucket: "agree", outcome: "ok", dropped: true })
    expect(verdict(fn(ref(HELD)), returned({ v: 5, n: 1 }, [at("$.vv")]), held(1))).toMatchObject({ bucket: "divergence", kind: "shape" })
    expect(verdict(fn(ref(HELD)), returned({ v: 5, n: 1, w: 1n }), held(1))).toMatchObject({ bucket: "divergence", kind: "shape" })
    const byKey: TsirType = { k: "map", key: { k: "str" }, value: VOID }
    expect(verdict(fn(byKey), returned(new Map([["a", 1n]])), { k: "map", entries: [[{ k: "str", value: "a" }, undef]] })).toEqual({ bucket: "agree", outcome: "ok", dropped: true })
  })

  it("is left out of an argument that the call changed, and of a thrown value", () => {
    const pushes = fn(VOID, { params: [list(VOID)], mutatesParams: [0] })
    const run = (lean: number) => verdict(pushes, returned(undefined, [], [[5]]), undef, [{ k: "arr", items: [] }], [{ k: "arr", items: Array.from({ length: lean }, () => undef) }])
    expect(run(1)).toEqual({ bucket: "agree", outcome: "ok", dropped: true })
    expect(run(2)).toMatchObject({ bucket: "divergence", kind: "post/ok" })
    const throws = fn(NUM, { throws: ref(HELD) })
    const node = captureNode(throws, caseOf(), { k: "threw", thrown: { k: "value", value: { v: 5n, n: 1 } }, argsAfter: [], erased: [] }, codec)
    expect(node).toMatchObject({ k: "throw", dropped: ["$<thrown>.v"], violations: [] })
    expect(classify(node, { k: "throw", value: held(1) } as never, signatureOf(throws), codec.types)).toEqual({ bucket: "agree", outcome: "throw", dropped: true })
    // An `Error` is compared by its name and message, and the argument beside it by its type.
    const fails = fn(NUM, { throws: "opaque", params: [list(VOID)], mutatesParams: [0] })
    const failed = captureNode(fails, caseOf([{ k: "arr", items: [] }]), { k: "threw", thrown: { k: "error", error: { ctor: "Error", name: "Error", message: "m" } }, argsAfter: [[5]], erased: [] }, codec)
    const text = (value: string): TslValue => ({ k: "str", value })
    const lean = { k: "throw", value: { k: "rec", fields: [["name", text("Error")], ["message", text("m")]] }, post: [{ k: "arr", items: [undef] }] } as const
    expect(classify(failed, lean, signatureOf(fails), codec.types)).toEqual({ bucket: "agree", outcome: "throw", dropped: true })
  })

  it("stays in the worker when it is the whole result: a function or a promise cannot be copied out", () => {
    for (const [ty, drops] of [[VOID, true], [ref(NAME), true], [list(VOID), undefined], [{ k: "undef" }, undefined]] as const) expect(nodeCall(fn(ty as TsirType), caseOf(), codec).drops, JSON.stringify(ty)).toBe(drops)
    expect(verdict(fn(VOID), { k: "returned", dropped: true, value: undefined, argsAfter: [], erased: [] }, undef)).toEqual({ bucket: "agree", outcome: "ok", dropped: true })
  })

  it("is listed at its path inside an Effect channel", () => {
    const option = { k: "lib", model: EFFECT_OPTION_MODEL, args: [VOID] } as unknown as TsirType
    const dropped: string[] = []
    const out = encodeChannelAt(codec)({ _tag: "Some", value: 5 }, option, dropped)
    expect(out.ok && toJson(out.value)).toEqual({ rec: [["_tag", "Some"], ["value", { undef: true }]] })
    expect(dropped).toEqual(["$.value"])
    expect(encodeChannelAt(codec)(5, VOID)).toMatchObject({ ok: false })
    const run = { ...fn(VOID), effect: { success: VOID, failure: NUM, ports: [] } }
    const c = { ...caseOf(), replies: [], data: [] } as never
    const node = captureEffect(run, c, { k: "exit", exit: { k: "success", value: 5 }, others: 0, portCalls: [], argsAfter: [], erased: [] }, codec)
    expect(classifyEffect(run, c, null, node, { k: "success", value: undef }, codec)).toEqual({ bucket: "agree", outcome: "success", dropped: true })
  })
})
