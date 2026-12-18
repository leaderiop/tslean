import { describe, expect, it } from "vitest"
import * as fc from "fast-check"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { argumentCheckedScript, effectCall, effectCaseArbitrary, makeEffectCase, requiredData } from "../src/effect-gate.ts"
import type { DrtEffect, DrtPort } from "../src/effect-gate.ts"
import { generateCases, hasInputs } from "../src/run.ts"
import type { EffectFunction } from "../src/run.ts"

/* T-P5-21 (EL-COMP-009 §7.6): the DRT gate's half of a port whose operations record has data (non-function) fields.
 * A required data field takes one sampled value per case, checked and encoded as a reply is; the services script carries
 * it in the port's record (the default script a report records, and the argument-checked one the gate compares), and the
 * Node stub binds the same value, decoded, in the port's record. An optional field is absent from all three. The run
 * against the real oracle is packages/cli/test/effect-oracle-port-data.test.ts. */

const codec = valueCodec(typeTable([]))
const STR: TsirType = { k: "str" } as TsirType
const NUM: TsirType = { k: "num" } as TsirType
const NEVER: TsirType = { k: "lib", model: "lib:ts/never#type", args: [] } as unknown as TsirType
const MAP: TsirType = { k: "map", key: NUM, value: NUM } as unknown as TsirType
const effectOf = (A: TsirType): TsirType => ({ k: "lib", model: "pkg:effect/Effect#Effect", args: [A, NEVER, NEVER] }) as unknown as TsirType

const GREETER: DrtPort = {
  key: "Greeter",
  ops: [{ name: "lookup", params: [STR], success: STR, failure: NEVER }],
  data: [{ name: "prefix", type: STR, optional: false }, { name: "limit", type: NUM, optional: false }, { name: "name", type: STR, optional: true }],
}
const fnOf = (ports: readonly DrtPort[], params: readonly TsirType[] = [STR]): EffectFunction => ({
  key: "v:probe.ts#greet", module: "probe.ts", name: "greet", kind: "function", exported: true,
  params, result: effectOf(STR), throws: null, refused: null, modulePath: "/nowhere/probe.ts", mutatesParams: [], mutatesCaptures: false, async: false,
  effect: { success: STR, failure: NEVER, ports } satisfies DrtEffect,
})
const ok = (value: unknown) => ({ k: "succeed" as const, value })

describe("T-P5-21: a port's data fields in the DRT gate", () => {
  it("only a required data field is sampled; an optional one is absent", () => {
    expect(requiredData(GREETER).map((d) => d.name)).toEqual(["prefix", "limit"])
    expect(requiredData({ key: "P", ops: [] })).toEqual([])
  })

  it("a case carries each required data field's encoded value: in the default script, the argument-checked script and the Node stub", () => {
    const fn = fnOf([GREETER])
    const c = makeEffectCase(fn, { args: ["u1"], replies: [[ok("w")]], data: [["hi", 3]] }, 0, codec)
    expect(c.illTyped).toBe(false)
    expect(c.data).toEqual([[{ k: "str", value: "hi" }, { k: "int", digits: "3" }]])
    const port = (ops: unknown) => ({ rec: [["Greeter", { rec: [ops, ["prefix", "hi"], ["limit", { int: "3" }]] }]] })
    expect(JSON.parse(c.request)).toEqual({ fn: fn.key, args: ["u1", port(["lookup", { rec: [["default", { rec: [["k", "succeed"], ["value", "w"]] }]] }])] })
    const calls = [{ port: 0, op: 0, args: [codec.encode("u1", STR)] }]
    expect(argumentCheckedScript(fn.effect, c, calls, codec).script).toEqual(port(["lookup", { rec: [["replies", { arr: [{ rec: [["args", { arr: ["u1"] }], ["reply", { rec: [["k", "succeed"], ["value", "w"]] }]] }] }]] }]))
    // Node: the stub's record binds the required data fields (decoded); the optional `name` is never bound.
    expect(effectCall(fn, c, codec).services.stubs).toEqual([{ key: "Greeter", ops: { lookup: [ok("w")] }, data: { prefix: "hi", limit: 3 } }])
  })

  it("a port with only optional fields binds no data and scripts none", () => {
    const fn = fnOf([{ ...GREETER, data: [{ name: "name", type: STR, optional: true }] }])
    const c = makeEffectCase(fn, { args: ["u1"], replies: [[ok("w")]] }, 0, codec)
    expect(c.illTyped).toBe(false)
    expect(effectCall(fn, c, codec).services.stubs).toEqual([{ key: "Greeter", ops: { lookup: [ok("w")] } }])
    expect(JSON.parse(c.request).args[1]).toEqual({ rec: [["Greeter", { rec: [["lookup", { rec: [["default", { rec: [["k", "succeed"], ["value", "w"]] }]] }]] }]] })
  })

  it("a missing or ill-typed data value makes the case ill-typed (a generator defect), naming the field", () => {
    const fn = fnOf([GREETER])
    expect(makeEffectCase(fn, { args: ["u1"], replies: [[ok("w")]] }, 0, codec).illTypedReason).toBe("no value was sampled for the data field Greeter.prefix")
    expect(makeEffectCase(fn, { args: ["u1"], replies: [[ok("w")]], data: [["hi"]] }, 0, codec).illTypedReason).toBe("no value was sampled for the data field Greeter.limit")
    expect(makeEffectCase(fn, { args: ["u1"], replies: [[ok("w")]], data: [[7, 3]] }, 0, codec).illTypedReason).toMatch(/^the data field Greeter\.prefix does not encode at its type/)
    // A value that encodes but that the oracle's decoders would reject (a codec/decoder disagreement) is ill-typed too.
    expect(makeEffectCase(fn, { args: ["u1"], replies: [[ok("w")]], data: [["hi", 3]] }, 0, { ...codec, inhabits: (v, ty) => (ty === STR && v.k === "str" && v.value === "hi" ? "$: rejected by the decoders" : codec.inhabits(v, ty)) }).illTypedReason)
      .toBe("the data field Greeter.prefix is not accepted by the oracle's decoders: $: rejected by the decoders")
    // An ill-typed case's Node run gets no decoded data value.
    const bad = makeEffectCase(fn, { args: ["u1"], replies: [[ok("w")]], data: [[7, 3]] }, 0, codec)
    expect(effectCall(fn, bad, codec).services.stubs[0]?.data).toEqual({ prefix: undefined, limit: undefined })
  })

  it("a data value the model cannot tell apart puts the case outside the model, as such an argument does", () => {
    const fn = fnOf([{ key: "P", ops: [], data: [{ name: "table", type: MAP, optional: false }] }], [])
    expect(makeEffectCase(fn, { args: [], replies: [[]], data: [[new Map([[0.5, 1], [1.5, 2]])]] }, 0, codec).outside).not.toBeNull()
    expect(makeEffectCase(fn, { args: [], replies: [[]], data: [[new Map([[1, 1], [2, 2]])]] }, 0, codec).outside).toBeNull()
  })

  it("a required data field is an input: a function with no parameter and no operation samples it", () => {
    const fn = fnOf([{ key: "P", ops: [], data: [{ name: "limit", type: NUM, optional: false }] }], [])
    expect(hasInputs(fn)).toBe(true)
    expect(hasInputs(fnOf([{ key: "P", ops: [], data: [{ name: "limit", type: NUM, optional: true }] }], []))).toBe(false)
    const cases = generateCases(fn, 7, 40, codec, undefined)
    expect(cases.every((c) => !c.illTyped)).toBe(true)
    expect(new Set(cases.map((c) => c.request)).size).toBeGreaterThan(1)
  })

  it("with no required data field the case generator is unchanged (the same seed samples the same cases)", () => {
    const effect: DrtEffect = { success: STR, failure: NEVER, ports: [{ ...GREETER, data: [{ name: "name", type: STR, optional: true }] }] }
    const args = fc.tuple(fc.string())
    const withData = fc.sample(effectCaseArbitrary(effect, args, codec, undefined), { seed: 11, numRuns: 20 })
    const without = fc.sample(effectCaseArbitrary({ ...effect, ports: [{ key: GREETER.key, ops: GREETER.ops }] }, args, codec, undefined), { seed: 11, numRuns: 20 })
    expect(withData).toEqual(without)
    expect(withData.every((s) => s.data === undefined)).toBe(true)
    const sampled = fc.sample(effectCaseArbitrary({ ...effect, ports: [GREETER] }, args, codec, undefined), { seed: 11, numRuns: 20 })
    expect(sampled.every((s) => s.data?.length === 1 && s.data[0]!.length === 2)).toBe(true)
  })
})
