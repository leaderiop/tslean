import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { ACCEPTED_SCHEMA_VERSIONS, SCHEMA_VERSION, TSIR_0_19, TSIR_0_20, allFields, decodeTsirModule, decodeTsirProgram, encodeTsirProgram, programFlowContext, toCanonicalJson, typeTable, versionAtLeast } from "../src/index.ts"
import type { RecordDecl, TsirTypeDecl } from "../src/index.ts"

/** T-P6-279 (`tsir/0.20`, CCR-EL-425): `constants` on a record, the properties that every value of the object type has with one string or
 * boolean and that the record leaves out (EL-COMP-018). */

type Json = Record<string, unknown>
const sample = (): Json & { modules: Json[] } => JSON.parse(readFileSync(new URL("sample.tsir.json", import.meta.url), "utf8")) as Json & { modules: Json[] }
const ID = "t:src/sample.ts#Said"
const record = (constants: unknown, name = "Said"): Json => ({ k: "record", id: `t:src/sample.ts#${name}`, name, fields: [{ name: "n", type: { k: "num" }, optional: false }], exact: true, ...(constants === undefined ? {} : { constants }) })
const union = (tagField: string, tag: unknown): Json => ({ k: "union", id: "t:src/sample.ts#U", name: "U", tagField, variants: [{ tag, record: ID }] })
const program = (...types: Json[]): Json => ({ ...sample(), modules: [{ ...sample().modules[0]!, types: [...(sample().modules[0]!["types"] as Json[]), ...types] }] })
/** The sample carries what older spellings refuse, so a version is judged on a module that holds the record alone. */
const alone = (...types: Json[]): Json => ({ path: "src/sample.ts", types, constants: [], functions: [], externals: [], assumptions: [] })

const SAID = [{ name: "a", value: "x" }, { name: "b", value: true }]

describe("the constants of a record (T-P6-279)", () => {
  it("a current document carries them, and they survive the round trip with the kind of each value", () => {
    const doc = program(record(SAID), record([{ name: "b", value: "true" }], "Text"))
    const decoded = decodeTsirProgram(doc)
    expect(decoded.modules[0]!.types.slice(-2)).toMatchObject([{ constants: SAID }, { constants: [{ name: "b", value: "true" }] }])
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
  })

  it.each([
    ["none", [], /a record without one has no `constants`/],
    ["one there twice", [{ name: "a", value: "x" }, { name: "a", value: "y" }], /"a" is there twice/],
    ["one out of order", [{ name: "b", value: true }, { name: "a", value: "x" }], /"a" is there twice, or is not in the order/],
    ["one that is a field too", [{ name: "n", value: "x" }], /"n" is a field of the record/],
  ])("a list with %s is refused, in a program and in a module", (_, constants, refusal) => {
    expect(() => decodeTsirProgram(program(record(constants)))).toThrow(refusal)
    expect(() => decodeTsirModule(SCHEMA_VERSION, alone(record(constants)))).toThrow(refusal)
  })

  it("a value is a string or a boolean", () => {
    for (const value of [0, null, undefined, { k: "lit" }]) expect(() => decodeTsirModule(SCHEMA_VERSION, alone(record([{ name: "a", value }]))), String(value)).toThrow()
  })

  it("the union that has the record as a variant gives the property the same value", () => {
    expect(() => decodeTsirModule(SCHEMA_VERSION, alone(record(SAID), union("a", "x")))).not.toThrow()
    expect(() => decodeTsirModule(SCHEMA_VERSION, alone(record(SAID), union("b", "true")))).toThrow(/the variant "true" is the record t:src\/sample\.ts#Said, whose constant "b" is true/)
    expect(() => decodeTsirModule(SCHEMA_VERSION, alone(union("a", "y"), record(SAID)))).toThrow(/the variant "y" is the record .* whose constant "a" is "x"/)
  })

  it.each(ACCEPTED_SCHEMA_VERSIONS.filter((v) => !versionAtLeast(v, TSIR_0_20)))("a %s document that carries them is refused by its version, and reads without them", (version) => {
    expect(() => decodeTsirModule(version, alone(record(SAID)))).toThrow(`a ${version} document does not carry \`constants\` (tsir/0.20)`)
    expect(decodeTsirModule(version, alone(record(undefined))).types[0]).toEqual(record(undefined))
  })

  it("a program of tsir/0.19 with them is refused too", () => {
    expect(() => decodeTsirProgram({ ...program(record(SAID)), schemaVersion: TSIR_0_19 })).toThrow(/does not carry `constants`/)
  })

  it("a reader gets the constants of a record and its tag in each union, once each, and they are no slot a value lands at", () => {
    const decls = [record(SAID), union("a", "x"), { ...union("c", "z"), id: "t:src/sample.ts#V", name: "V" }] as unknown as TsirTypeDecl[]
    expect(typeTable(decls).variantTags(ID)).toEqual([{ field: "a", tag: "x" }, { field: "b", tag: true }, { field: "c", tag: "z" }])
    expect(allFields(decls[0] as RecordDecl).map((f) => [f.name, f.optional, f.type])).toEqual([["n", false, { k: "num" }], ["a", false, { k: "lit", value: "x" }], ["b", false, { k: "lit", value: true }]])
    const module = decodeTsirModule(SCHEMA_VERSION, alone(record(SAID)))
    expect([...programFlowContext([module]).variantTags!(ID)!].sort()).toEqual(["a", "b"])
  })
})
