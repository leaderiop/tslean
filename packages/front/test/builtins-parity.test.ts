import { describe, expect, it } from "vitest"

import { builtinConstant, builtinRef, builtinRow } from "@ts-lean/tsir/builtins"

import { LIB_CONSTS } from "../src/lower/expr.ts"
import { discoverAreaEntries } from "../src/registry/index.ts"

// What stays of the T-BLT-01 parity test: the old fact tables (`MUTATING_MEMBERS`, `FRESH_RESULTS`,
// `NON_RETAINING_*`, `THROWING_READS`, `NEEDS_INITIAL`, `ELEMENT_TO_STRING`, `MEMBERSHIP`, the callback
// sets) are deleted (T-BLT-02), so the comparisons against them are gone: every ownership consumer reads
// the catalogue, and `builtins-lib.test.ts` pins the old tables' content as data. Left here are the two
// comparisons against the registry and the lowering's constants, which T-BLT-03 / T-BLT-09 still own.

describe("builtins parity — the catalogue agrees with the registry and the lowering", () => {
  it("every LIB_CONSTS id parses as a builtin ref and has a catalogue constant", () => {
    for (const id of LIB_CONSTS.values()) {
      expect(builtinRef(id), id).toBeDefined()
      expect(builtinConstant(id), id).toBeDefined()
    }
  })

  it("discoverAreaEntries' modelled members have a catalogue row with ≥1 form", async () => {
    const entries = await discoverAreaEntries()
    const diffs: string[] = []
    for (const entry of entries) {
      if (entry.status !== "modelled") continue
      const ref = builtinRef(entry.id)
      if (ref === undefined) {
        diffs.push(`${entry.id}: does not parse as a builtin ref`)
        continue
      }
      const row = builtinRow(ref)
      // C03.8: the six Number/Object rows never match (the resolved origin
      // names the constructor interface, which this catalogue canonicalizes
      // to the base owner — the registry's `es.ts` rows for these are already
      // unreachable `status: "opaque"`, not "modelled", so this loop never
      // sees them; listed here only as documentation of the allowed difference).
      if (row.forms.length === 0) diffs.push(`${entry.id}: modelled in the registry but 0 forms in the catalogue`)
    }
    expect(diffs).toEqual([])
  })

  it("allowed differences (documented, not failures)", () => {
    // C03.4: callbacks are owner-aware (Map/Set `forEach` pass `(value, key, collection)` /
    // `(value, value, set)`, never `(value, index, array)`); `library-callback-facts.test.ts` pins it.
    // C03.8: `lib:es/Number#isInteger|isFinite|isNaN` and `lib:es/Object#keys|entries|hasOwn` never match
    // the real resolved origin (`NumberConstructor#…`/`ObjectConstructor#…`); the catalogue canonicalizes
    // those origins to `Number#…`/`Object#…` static members, so its row for them IS reachable even though
    // the old registry's dead rows never were: the intended fix, not a gap.
    expect(true).toBe(true)
  })
})
