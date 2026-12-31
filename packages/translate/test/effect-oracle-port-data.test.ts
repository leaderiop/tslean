import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { EFFECT_MODEL, EFFECT_NO_CODEC, NEVER_MODEL } from "../src/types.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"

/* T-P5-21 (EL-COMP-009 §7.6): the oracle of an Effect computation whose port record has a field that is no required
 * operation. A required data field is a value of the services script: the port's record carries it under the field's
 * name, the oracle decodes it at the field's type into `R`. An optional field (data or operation) is absent on both
 * sides: the oracle's `R` holds `none`, and the script carries nothing for it (a script that does is malformed, as for an
 * undeclared operation). A data field with no tsl-value/0 codec still refuses the entry, the reason naming the field.
 * The native agreement with Node is packages/cli/test/effect-oracle-port-data.test.ts. */

const PATH = "apps/port-data-probe.ts"
const NEVER: TsirType = { k: "lib", model: NEVER_MODEL, args: [] } as unknown as TsirType
const NUM: TsirType = { k: "num" } as TsirType
const STR: TsirType = { k: "str" } as TsirType
const effectOf = (A: TsirType, E: TsirType, R: TsirType): TsirType => ({ k: "lib", model: EFFECT_MODEL, args: [A, E, R] }) as unknown as TsirType
const SVC = `t:${PATH}#Svc`
const PORT = `t:${PATH}#Port`
const op = (result: TsirType): TsirType => ({ k: "fn", params: [NUM], result, throws: null }) as unknown as TsirType
const GET = { name: "get", type: op(effectOf(NUM, NEVER, NEVER)) }

type Field = { readonly name: string; readonly type: TsirType; readonly optional?: boolean }

function probe(portFields: readonly Field[]): TsirModule {
  const record = (id: string, name: string, fields: readonly Field[]) => ({ k: "record", id, name, exact: false, fields: fields.map((x) => ({ optional: false, ...x })) })
  const span = { file: PATH, start: 0, end: 0, line: 1, column: 1 }
  return {
    path: PATH, constants: [], externals: [], assumptions: [],
    types: [record(SVC, "Svc", [{ name: "P", type: { k: "ref", decl: PORT } as TsirType }]), record(PORT, "Port", portFields)],
    functions: [{
      id: `v:${PATH}#run`, name: "run", exported: true, typeParams: [], params: [], result: effectOf(NUM, NEVER, { k: "ref", decl: SVC } as TsirType), throws: null,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, body: [], span, specs: null,
    }],
  } as unknown as TsirModule
}

const entryOf = (mod: TsirModule) => translate([mod], { root: DEFAULT_LEAN_ROOT }).oracle.find((e) => e.name === "run")!
const oracleText = (mod: TsirModule): string => {
  const files = translate([mod], { root: DEFAULT_LEAN_ROOT }).files
  return Object.entries(files).find(([k]) => k.endsWith("/PortDataProbe/Oracle.lean"))![1]
}

describe("T-P5-21: the oracle answers an Effect computation whose port has data fields", () => {
  it("a required data field is decoded from the port's record of the services script into `R`", () => {
    const mod = probe([GET, { name: "limit", type: NUM }, { name: "label", type: STR }])
    const entry = entryOf(mod)
    expect(entry.refused).toBeNull()
    expect(entry.effect?.ports).toEqual([{
      key: "P",
      ops: [expect.objectContaining({ name: "get" })],
      data: [{ name: "limit", type: NUM, optional: false }, { name: "label", type: STR, optional: false }],
    }])
    const text = oracleText(mod)
    // The port's record is checked against its operations AND its required data fields, no other key.
    expect(text).toContain('TsLean.Lib.EffectOracle.decPort services "P" ["get", "limit", "label"]')
    expect(text).toContain('let data0_0 ← TsLean.Oracle.reqField port0 "limit" TsLean.Oracle.decNum')
    expect(text).toContain('let data0_1 ← TsLean.Oracle.reqField port0 "label" TsLean.Oracle.decStr')
    expect(text).toMatch(/P := \{ get := fun y0 => TsLean\.Lib\.EffectOracle\.callOp "P" "get" \[[^\]]*\] script0_0, limit := data0_0, label := data0_1 \}/)
  })

  it("an optional field, data or operation, is `none` in `R` and is not part of the script", () => {
    const mod = probe([GET, { name: "name", type: { k: "union", members: [STR, { k: "undef" }] } as unknown as TsirType, optional: true }, { name: "flush", type: op(effectOf(NUM, NEVER, NEVER)), optional: true }])
    const entry = entryOf(mod)
    expect(entry.refused).toBeNull()
    expect(entry.effect?.ports[0]?.ops.map((o) => o.name)).toEqual(["get"])
    expect(entry.effect?.ports[0]?.data.map((d) => [d.name, d.optional])).toEqual([["name", true], ["flush", true]])
    const text = oracleText(mod)
    expect(text).toContain('TsLean.Lib.EffectOracle.decPort services "P" ["get"]')
    expect(text).not.toContain('reqField port0 "name"')
    expect(text).not.toContain('reqField port0 "flush"')
    expect(text).toMatch(/script0_0, name := none, flush := none \}/)
  })

  it("an optional field that admits `null` is `undef` in `R`, and no `none` (T-P6-766)", () => {
    const text = oracleText(probe([GET, { name: "name", type: { k: "option", some: STR, none: "both" } as TsirType, optional: true }]))
    expect(text).toMatch(/script0_0, name := TsLean\.Nilable\.undef \}/)
  })

  it("a port of data fields only: no operation, the script carries the values", () => {
    const text = oracleText(probe([{ name: "limit", type: NUM }]))
    expect(text).toContain('TsLean.Lib.EffectOracle.decPort services "P" ["limit"]')
    expect(text).toContain("P := { limit := data0_0 }")
  })

  it("a required data field with no tsl-value/0 codec refuses the entry, the reason naming the field", () => {
    expect(entryOf(probe([GET, { name: "big", type: { k: "bigint" } as TsirType }])).refused).toMatch(/^the data field `P\.big`: .*bigint/)
    expect(entryOf(probe([GET, { name: "eff", type: effectOf(NUM, NEVER, NEVER) }])).refused).toBe(`the data field \`P.eff\`: ${EFFECT_NO_CODEC}`)
    // An optional one never reaches a codec: it is absent on both sides.
    expect(entryOf(probe([GET, { name: "big", type: { k: "bigint" } as TsirType, optional: true }])).refused).toBeNull()
  })

  it("a required operation is still checked as one: a non-Effect result or a rest parameter refuses", () => {
    expect(entryOf(probe([{ name: "get", type: op(NUM) }])).refused).toBe("the operation `P.get` does not return an `Effect` (a stub answers one)")
    expect(entryOf(probe([{ name: "get", type: { ...(op(effectOf(NUM, NEVER, NEVER)) as object), rest: true } as unknown as TsirType }])).refused).toBe("the operation `P.get` has a rest parameter")
  })
})
