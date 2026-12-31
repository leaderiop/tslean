import { describe, expect, it } from "vitest"

import { ACCEPTED_SCHEMA_VERSIONS, SCHEMA_VERSION, TSIR_0_21, decodeTsirModule, versionAtLeast } from "../src/index.ts"

/** T-P6-659 (`tsir/0.21`, CCR-EL-648): `noConstruction` on the record of a class says that `new` runs no code that gives a field a value. */

type Json = Record<string, unknown>
const X = { name: "x", type: { k: "num" }, optional: false }
const record = (more: Json = {}, fields: readonly Json[] = [X]): Json => ({ k: "record", id: "t:src/a.ts#C", name: "C", fields, exact: true, ...more })
const span = { file: "src/a.ts", start: 0, end: 1, line: 1, column: 1 }
const fn = (name: string): Json => ({
  id: `v:src/a.ts#${name}`, name, exported: true, typeParams: [], params: [], result: { k: "num" }, throws: null, ownership: null, span, specs: null,
  effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, body: [{ k: "return", value: { k: "lit", value: 1, type: { k: "num" }, span } }],
})
const module = (type: Json, ...functions: Json[]): Json => ({ path: "src/a.ts", types: [type], constants: [], functions, externals: [], assumptions: [] })
const MARK = { noConstruction: true }
const KIND = { name: "k", value: "a" }

describe("the mark of a class that `new` gives no values (T-P6-659)", () => {
  it("a current document carries it, also beside other functions of the class and the constructor of another", () => {
    expect(decodeTsirModule(SCHEMA_VERSION, module(record(MARK), fn("C.sum"), fn("CC.constructor"))).types).toEqual([record(MARK)])
  })

  it("a record without it reads without it: nothing says that there is such code", () => {
    expect(decodeTsirModule(SCHEMA_VERSION, module(record())).types).toEqual([record()])
  })

  it.each([false, null, undefined, "true", 1])("%s is no value of it", (value) => {
    expect(() => decodeTsirModule(SCHEMA_VERSION, module(record({ noConstruction: value })))).toThrow(/noConstruction/)
  })

  it("it contradicts a constructor of the class, a record without a field, and one with constants", () => {
    expect(() => decodeTsirModule(SCHEMA_VERSION, module(record(MARK), fn("C.constructor")))).toThrow("src/a.ts: `noConstruction` of t:src/a.ts#C: the module has the constructor v:src/a.ts#C.constructor")
    expect(() => decodeTsirModule(SCHEMA_VERSION, module(record(MARK, [])))).toThrow("the record has no field that could get a value")
    expect(() => decodeTsirModule(SCHEMA_VERSION, module(record({ ...MARK, constants: [KIND] })))).toThrow("the record has constants, which are not among the fields that a reader fills")
    expect(decodeTsirModule(SCHEMA_VERSION, module(record({ constants: [KIND] }))).types).toEqual([record({ constants: [KIND] })])
  })

  it.each(ACCEPTED_SCHEMA_VERSIONS.filter((v) => !versionAtLeast(v, TSIR_0_21)))("a %s document that carries it is refused by its version, and reads without it", (version) => {
    expect(() => decodeTsirModule(version, module(record(MARK)))).toThrow(`a ${version} document does not carry it (tsir/0.21)`)
    expect(decodeTsirModule(version, module(record())).types).toEqual([record()])
  })
})
