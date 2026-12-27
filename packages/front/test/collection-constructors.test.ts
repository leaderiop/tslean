import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-BLT-08 (fulfils T-P2-59): `new Map(m)`, `new Map(entries)` and `new Set(s)` lower to the `libCall` of their
 * constructor row with the form that names the argument (`Map.new:copy`, `Map.new:entries`, `Set.new:copy`); every other
 * argument is refused TSL-E205 with a detail that names the argument's kind (D-03 §4): a string, an iterator, a non-array
 * iterable, a mismatched element type. The fixtures are shared with the translator's Node-vs-Lean test. */
const TSCONFIG = "packages/translate/test/fixtures/collection-constructors/tsconfig.refusals.json"
const OK = "packages/translate/test/fixtures/collection-constructors/input.ts"
const BAD = "packages/translate/test/fixtures/collection-constructors/refusals.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

type Call = { readonly k: string; readonly model?: string; readonly form?: unknown; readonly args?: readonly { readonly type: { readonly k: string } }[]; readonly type?: { readonly k: string } }

describe("the constructor argument forms (T-BLT-08)", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let okModule!: Extraction["program"]["modules"][number] | undefined
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(TSCONFIG, repositoryRoot()))
    okModule = program.modules.find((m) => m.path === OK)
  })

  const libCalls = (name: string): Call[] => {
    const found: Call[] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "libCall") found.push(node as unknown as Call)
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(okModule?.functions.find((f) => f.name === name)?.body)
    return found
  }
  const outcome = (file: string, name: string) => outcomes.find((o) => o.decl === `v:${file}#${name}`)
  const diagnostic = (name: string) => {
    const span = outcome(BAD, name)?.span
    return program.diagnostics.find((d) => d.span.file === BAD && span !== undefined && d.span.start >= span.start && d.span.end <= span.end)
  }

  describe("the modelled forms lower to a libCall carrying their form", () => {
    const cases: readonly (readonly [string, string, string, string])[] = [
      ["copySize", "lib:es/Map#constructor", "Map.new:copy", "map"],
      ["copyNumbers", "lib:es/Map#constructor", "Map.new:copy", "map"],
      ["entriesSize", "lib:es/Map#constructor", "Map.new:entries", "array"],
      ["entriesNumberKeys", "lib:es/Map#constructor", "Map.new:entries", "array"],
      ["entriesLiteral", "lib:es/Map#constructor", "Map.new:entries", "array"],
      ["setCopySize", "lib:es/Set#constructor", "Set.new:copy", "set"],
      ["setCopyStrings", "lib:es/Set#constructor", "Set.new:copy", "set"],
    ]
    for (const [name, model, form, argKind] of cases) {
      it(`${name}: ${form}`, () => {
        expect(outcome(OK, name)?.status).toBe("extracted")
        const calls = libCalls(name)
        expect(calls).toHaveLength(1)
        expect(calls[0]).toMatchObject({ model, form, args: [{ type: { k: argKind } }] })
      })
    }

    it("T-P2-59's probe `(m: ReadonlyMap<string, Rule>) => new Map<string, Rule>(m).size` is extracted, with the argument typed as a map of the rule", () => {
      const [call] = libCalls("copySize")
      expect(call?.type?.k).toBe("map")
      expect(call?.args?.[0]?.type).toMatchObject({ k: "map", key: { k: "str" }, value: { k: "ref" } })
    })

    it("a read-only entries array of tuples, and a map of a record copied after duplicate-key sets, extract too", () => {
      expect(outcome(OK, "entriesGet")?.status).toBe("extracted")
      expect(libCalls("entriesGet").map((c) => c.form)).toEqual(["Map.get", "Map.new:entries"])
      expect(libCalls("copyDuplicateSize").map((c) => c.form)).toEqual(["Map.new:copy"])
    })
  })

  describe("every other argument is refused TSL-E205, and the detail names its kind", () => {
    const cases: readonly (readonly [string, string])[] = [
      ["setFromString", "a string argument"],
      ["setFromStringParam", "a string argument"],
      ["setFromMapKeys", "an iterator or other non-array iterable argument"],
      ["mapFromMapEntries", "an iterator or other non-array iterable argument"],
      ["mapFromSetOfPairs", "a non-array iterable argument (a Set)"],
      ["setFromMap", "a non-array iterable argument (a Map)"],
      ["mapFromNull", "an undefined or null argument"],
      ["setFromUndefined", "an undefined or null argument"],
      ["mapFromOptional", "an optional argument"],
      ["mapCopyWiderKey", "a mismatched element type"],
      ["mapEntriesWiderKey", "a mismatched element type"],
      ["mapEntriesNotPairs", "a mismatched element type"],
      ["setCopyWider", "a mismatched element type"],
      ["mapEntriesBigintKeys", "a mismatched element type"],
    ]
    for (const [name, kind] of cases) {
      it(`${name}: ${kind}`, () => {
        expect(outcome(BAD, name)).toMatchObject({ status: "refused", codes: ["TSL-E205"] })
        const found = diagnostic(name)
        expect(found?.code).toBe("TSL-E205")
        expect(found?.message).toContain(`${name.startsWith("map") || name.startsWith("mapEntries") ? "new Map" : "new Set"}: ${kind}`)
        // Located at the `new` expression, never at the declaration.
        expect(found?.span.file).toBe(BAD)
      })
    }

    it.each(["mapCopyWiderValue", "mapEntriesWiderValue"])("%s: the values are converted to the value type of the constructed map (T-P6-396)", (name) => {
      expect(outcome(BAD, name)).toMatchObject({ status: "extracted", codes: [] })
    })

    it("the string case names the decision (code units or code points), the argument kinds are not interchangeable", () => {
      expect(diagnostic("setFromString")?.message).toContain("EL-COMP-012")
      expect(diagnostic("setFromMapKeys")?.message).not.toContain("a string argument")
      expect(diagnostic("setFromMap")?.message).not.toContain("a mismatched element type")
    })

    it("a mismatched element type is told apart from a mismatched kind: a constructed Map with a key of two kinds is named", () => {
      expect(diagnostic("mapEntriesNotPairs")?.message).toContain("[key, value] tuples")
      expect(diagnostic("mapEntriesWiderKey")?.message).toContain("the constructed Map's key or value type is not one the model represents")
      expect(diagnostic("mapCopyWiderKey")?.message).toContain("the constructed Map's key or value type is not one the model represents")
    })
  })
})
