import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { SCHEMA_VERSION, TSIR_0, TSIR_0_1, TSIR_0_2 } from "@ts-lean/tsir"
import { loadProgram, loadProgramFromJson } from "../src/load.ts"

/* The translator's accepted TSIR range (EL-COMP-005 §8, T-P0-59): exactly
 * the versions `@ts-lean/tsir` accepts; any other version and any unknown
 * key is refused, never read with its unknown parts dropped. */

const sampleText = readFileSync(new URL("../../tsir/test/sample.tsir.json", import.meta.url), "utf8")
const sample = (): Record<string, unknown> => JSON.parse(sampleText) as Record<string, unknown>

describe("loadProgram", () => {
  it("loads the committed tsir/0.2 sample (read losslessly as tsir/0.3: its libCall forms are derived)", () => {
    expect(loadProgramFromJson(sampleText).schemaVersion).toBe(TSIR_0_2)
    // The same document relabelled tsir/0.3 states no forms, so the 0.3 decoder refuses it.
    expect(() => loadProgram({ ...sample(), schemaVersion: SCHEMA_VERSION })).toThrow(/libCall lib:es\/Math#floor .*requires `form`/)
  })

  it("loads tsir/0.1 and tsir/0 documents (read losslessly as tsir/0.3)", () => {
    expect(loadProgram({ ...sample(), schemaVersion: TSIR_0_1 }).schemaVersion).toBe(TSIR_0_1)
    expect(loadProgram({ ...sample(), schemaVersion: TSIR_0 }).schemaVersion).toBe(TSIR_0)
  })

  it.each(["tsir/0.4", "tsir/1", "", undefined])("refuses schema version %j with the translator's message", (version) => {
    expect(() => loadProgram({ ...sample(), schemaVersion: version })).toThrow(
      /^ts-lean\/translate: unsupported TSIR schema version .* \(accepted: "tsir\/0\.3", "tsir\/0\.2", "tsir\/0\.1", "tsir\/0"\)$/,
    )
  })

  it("refuses an unknown key instead of dropping it", () => {
    const doc = sample()
    const module = (doc.modules as Array<Record<string, unknown>>)[0]!
    const fn = (module.functions as Array<Record<string, unknown>>)[0]!
    fn.tailCalls = []
    expect(() => loadProgram(doc)).toThrow(/excess property/)
  })
})
