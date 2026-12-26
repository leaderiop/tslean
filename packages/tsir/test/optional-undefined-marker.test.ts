import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { ACCEPTED_SCHEMA_VERSIONS, SCHEMA_VERSION, TSIR_0_18, TSIR_0_19, decodeTsirModule, decodeTsirProgram, encodeTsirProgram, toCanonicalJson, typeTable, valueCodec, versionAtLeast } from "../src/index.ts"
import type { TsirTypeDecl } from "../src/index.ts"

/** T-P6-277 (`tsir/0.19`, CCR-EL-406): `admitsUndefined: true` on an optional record field whose PRESENT value may be
 * `undefined` (`k?: T | undefined`; every `k?: T` with `exactOptionalPropertyTypes` off). */

type Json = Record<string, unknown>
const FIELD = { name: "n", type: { k: "num" }, optional: true }
const span = { file: "src/sample.ts", start: 0, end: 1, line: 1, column: 1 }
const record = (field: Json): Json => ({ k: "record", id: "t:src/sample.ts#Marked", name: "Marked", fields: [field], exact: true, span })
const module = (field: Json): Json => {
  const doc = JSON.parse(readFileSync(new URL("sample.tsir.json", import.meta.url), "utf8")) as { modules: Json[] }
  return { ...doc.modules[0]!, types: [...(doc.modules[0]!["types"] as Json[]), record(field)] }
}
const program = (field: Json): Json => ({ ...(JSON.parse(readFileSync(new URL("sample.tsir.json", import.meta.url), "utf8")) as Json), modules: [module(field)] })
/** The sample carries what older spellings refuse, so a version is judged on a module that holds the record alone. */
const alone = (field: Json): Json => ({ path: "src/sample.ts", types: [record(field)].map(({ span: _span, ...decl }) => decl), constants: [], functions: [], externals: [], assumptions: [] })

describe("the marker of an optional field that admits `undefined` (T-P6-277)", () => {
  it("a current document carries it on an optional field, and it survives the round trip", () => {
    const doc = program({ ...FIELD, admitsUndefined: true })
    const decoded = decodeTsirProgram(doc)
    expect(decoded.modules[0]!.types.at(-1)).toMatchObject({ fields: [{ name: "n", optional: true, admitsUndefined: true }] })
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
    expect(() => decodeTsirModule(SCHEMA_VERSION, module({ ...FIELD, admitsUndefined: true }))).not.toThrow()
  })

  it("an absent key is no marker, and only `true` is one", () => {
    expect("admitsUndefined" in (decodeTsirProgram(program(FIELD)).modules[0]!.types.at(-1) as unknown as { fields: Json[] }).fields[0]!).toBe(false)
    for (const value of [false, null, "true", 1]) expect(() => decodeTsirProgram(program({ ...FIELD, admitsUndefined: value })), String(value)).toThrow()
  })

  it("a required field does not carry it: its own type says whether it admits `undefined`", () => {
    const refusal = /src\/sample\.ts: field n of t:src\/sample\.ts#Marked: the marker `admitsUndefined` is of an optional field only/
    expect(() => decodeTsirProgram(program({ ...FIELD, optional: false, admitsUndefined: true }))).toThrow(refusal)
    expect(() => decodeTsirModule(SCHEMA_VERSION, module({ ...FIELD, optional: false, admitsUndefined: true }))).toThrow(refusal)
  })

  it.each(ACCEPTED_SCHEMA_VERSIONS.filter((v) => !versionAtLeast(v, TSIR_0_19)))("a %s document that carries it is refused by its version, and reads without it", (version) => {
    expect(() => decodeTsirModule(version, alone({ ...FIELD, admitsUndefined: true }))).toThrow(`a ${version} document does not carry the marker \`admitsUndefined\` (tsir/0.19)`)
    expect(decodeTsirModule(version, alone(FIELD)).types[0]).toMatchObject({ fields: [FIELD] })
  })

  it("a program of tsir/0.18 with the marker is refused too", () => {
    expect(() => decodeTsirProgram({ ...program({ ...FIELD, admitsUndefined: true }), schemaVersion: TSIR_0_18 })).toThrow(/does not carry the marker `admitsUndefined`/)
  })

  it("the value codec is the same with and without it: an absent key and a present `undefined` stay two encodings (EL-COMP-009 §4)", () => {
    for (const field of [FIELD, { ...FIELD, admitsUndefined: true }]) {
      const codec = valueCodec(typeTable([record(field) as unknown as TsirTypeDecl]))
      const at = { k: "ref", decl: "t:src/sample.ts#Marked" } as const
      expect(codec.encode({}, at)).toEqual({ k: "rec", fields: [] })
      expect(codec.encode({ n: undefined }, at)).toEqual({ k: "rec", fields: [["n", { k: "undef" }]] })
    }
  })
})
