import { describe, expect, it } from "vitest"

import { builtinConstant, builtinRef, builtinRow, catalogueRows } from "@ts-lean/tsir/builtins"

import { LIB_CONSTS } from "../src/lower/expr.ts"
import { loadLibraryRegistry } from "../src/registry/index.ts"

// What stays of the T-BLT-01 parity test: the old front fact tables (the mutating-member table, the
// fresh-result, retention, throwing-read, membership and callback sets) are deleted (T-BLT-02), so the
// comparisons against them are gone: every ownership consumer reads
// the catalogue, and `builtins-lib.test.ts` pins the old tables' content as data. Left here are the two
// comparisons against the registry and the lowering's constants. T-BLT-03 derived both from the catalogue
// (the registry's ES entries, `LIB_CONSTS`), so what is left is that the derivation holds.

describe("builtins parity — the catalogue agrees with the registry and the lowering", () => {
  it("every LIB_CONSTS id parses as a builtin ref and has a catalogue constant", () => {
    for (const id of LIB_CONSTS.values()) {
      expect(builtinRef(id), id).toBeDefined()
      expect(builtinConstant(id), id).toBeDefined()
    }
  })

  it("the registry's derived ES entries are exactly the catalogue rows: modelled iff the row has forms", async () => {
    const registry = await loadLibraryRegistry()
    const es = registry.entries().filter((entry) => entry.id.startsWith("lib:es/"))
    const rows = catalogueRows()
    expect(es).toHaveLength(rows.length)
    for (const entry of es) {
      const ref = builtinRef(entry.id)
      expect(ref, entry.id).toBeDefined()
      expect(entry.status, entry.id).toBe(builtinRow(ref!).forms.length > 0 ? "modelled" : "opaque")
    }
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
