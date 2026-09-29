import { describe, expect, it } from "vitest"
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

  it("every modelled library entry has a translator row", () => {
    const missing = entries.filter((e) => e.status === "modelled" && !rows.has(e.id)).map((e) => e.id)
    expect(missing).toEqual([])
  })

  it("every translator row belongs to a modelled registry entry, or is a constructor the lowering emits itself", () => {
    const registered = new Set(entries.filter((e) => e.status === "modelled").map((e) => e.id as string))
    const constructors = new Set(["lib:es/Map#constructor", "lib:es/Set#constructor"])
    const orphans = LIB_CALL_MODELS.filter((m) => !registered.has(m) && !constructors.has(m))
    expect(orphans).toEqual([])
  })

  it("an entry the facade has no faithful row for is opaque", () => {
    const opaque = entries.filter((e) => e.status === "opaque").map((e) => e.id).sort()
    expect(opaque).toEqual([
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
    ])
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
