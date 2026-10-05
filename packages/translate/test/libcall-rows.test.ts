import { describe, expect, it } from "vitest"
import { builtinRef, builtinRow } from "@ts-lean/tsir/builtins"
import { libraryRegistry } from "../../front/src/registry/index.ts"
import { LIB_CALL_FACADE_NAMES, LIB_CALL_MODELS } from "../src/expr.ts"
import { lean } from "./support/lean-probe.ts"

/** T-P0-30: no `libCall` can be emitted as a name the facade does not have.
 * The front-end lowers a registry entry to a `libCall` only when its status is
 * `modelled` (otherwise it is the opaque external), so the registry and the
 * translator's rows must agree in both directions, over the WHOLE registry
 * (the corpus test of `recursive.test.ts` only sees the corpus). */
describe("registry entries and translator rows (T-P0-30)", async () => {
  const registry = await libraryRegistry
  const entries = registry.entries().filter((e) => e.id.startsWith("lib:"))
  const rows = new Set(LIB_CALL_MODELS)

  // `Array.isArray` is a catalogue form whose lowering is the `typeTest` node, not a `libCall` (T-BLT-03).
  const typeTests = new Set(["lib:es/Array#isArray"])

  it("every modelled library entry has a translator row", () => {
    const missing = entries.filter((e) => e.status === "modelled" && !typeTests.has(e.id) && !rows.has(e.id)).map((e) => e.id)
    expect(missing).toEqual([])
  })

  it("every translator row belongs to a modelled registry entry, or is a constructor the lowering emits itself", () => {
    const registered = new Set(entries.filter((e) => e.status === "modelled").map((e) => e.id as string))
    const constructors = new Set(["lib:es/Map#constructor", "lib:es/Set#constructor"])
    const orphans = LIB_CALL_MODELS.filter((m) => !registered.has(m) && !constructors.has(m))
    expect(orphans).toEqual([])
  })

  it("an entry the facade has no faithful row for is opaque", () => {
    // The ES entries are derived from the catalogue (T-BLT-03): `opaque` is a row with no call form, which has no translator row
    // either. The members the old hand-kept list named (the six `Number`/`Object` rows included: the canonicalised owner reaches
    // them now, C03.8) are among them.
    const opaque = entries.filter((e) => e.status === "opaque")
    expect(opaque.filter((e) => rows.has(e.id)).map((e) => e.id)).toEqual([])
    expect(opaque.map((e) => e.id)).toEqual(expect.arrayContaining([
      "lib:es/Array#prototype.join",
      "lib:es/Number#isFinite",
      "lib:es/Number#isInteger",
      "lib:es/Number#isNaN",
      "lib:es/Object#entries",
      "lib:es/Object#hasOwn",
      "lib:es/Object#keys",
      "lib:es/String#prototype.endsWith",
      "lib:es/String#prototype.includes",
      "lib:es/String#prototype.indexOf",
      "lib:es/String#prototype.slice",
      "lib:es/String#prototype.startsWith",
      "lib:es/String#prototype.trim",
    ]))
    for (const e of opaque) expect(builtinRow(builtinRef(e.id)!).forms, e.id).toEqual([])
  })

  it("every facade function a row names exists in TsLean (real Lean)", { timeout: 400000 }, async () => {
    const checks = LIB_CALL_FACADE_NAMES.map((name) => `#check @${name}`).join("\n")
    const result = await lean(`import TsLean\n${checks}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a name the facade does not have is rejected by the same probe", { timeout: 400000 }, async () => {
    const result = await lean("import TsLean\n#check @TsLean.es_Array_prototype.concat\n")
    expect(result.status).not.toBe(0)
  })
})
