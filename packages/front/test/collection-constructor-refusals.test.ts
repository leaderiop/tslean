import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-BLT-24 (C03.22, C03.23, C03.26): a Map or Set constructor whose constructed type the mapper refuses never reaches
 * `selectForm`, an array of another element type is no `Set.new:array`, and every refusal names the argument's kind. */
const TSCONFIG = "packages/front/test/fixtures/collection-constructor-refusals/tsconfig.json"
const FILE = "packages/front/test/fixtures/collection-constructor-refusals/input.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

describe("constructor forms refuse by kind (T-BLT-24)", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(TSCONFIG, repositoryRoot()))
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${FILE}#${name}`)
  const diagnostic = (name: string) => {
    const span = outcome(name)?.span
    return program.diagnostics.find((d) => d.span.file === FILE && span !== undefined && d.span.start >= span.start && d.span.end <= span.end)
  }
  const libCallForms = (name: string): unknown[] => {
    const found: unknown[] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "libCall") found.push(node["form"])
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(program.modules.find((m) => m.path === FILE)?.functions.find((f) => f.name === name)?.body)
    return found
  }

  it("C03.22: a constructed type the mapper refuses, with no argument, is refused by the mapper's kind", () => {
    const found = diagnostic("mapWiderKeyEmpty")
    expect(outcome("mapWiderKeyEmpty")).toMatchObject({ status: "refused", codes: ["TSL-E103"] })
    expect(found?.code).toBe("TSL-E103")
    expect(found?.message).toContain("union")
  })

  const byKind: readonly (readonly [string, string])[] = [
    // C03.22: the argument is a Map of the right kind, so the element type is what does not fit.
    ["mapWiderKeyCopy", "new Map: a mismatched element type"],
    // C03.23; since T-P6-168 a set of an option has no type at all.
    ["setOptionalFromNums", "new Set: a mismatched element type: the constructed Set's element type is not one the model represents"],
    // C03.26
    ["mapFromNull", "new Map: an undefined or null argument"],
    ["mapFromUndefined", "new Map: an undefined or null argument"],
    ["setFromNull", "new Set: an undefined or null argument"],
    ["mapFromSetValue", "new Map: a non-array iterable argument (a Set)"],
  ]
  for (const [name, reason] of byKind) {
    it(`${name} is refused TSL-E205 and the reason names the argument: ${reason}`, () => {
      expect(outcome(name)).toMatchObject({ status: "refused", codes: ["TSL-E205"] })
      const found = diagnostic(name)
      expect(found?.code).toBe("TSL-E205")
      expect(found?.message).toContain(reason)
    })
  }

  it("C03.26: an unmapped constructed type with a null, undefined or Set argument never reads as an element-type mismatch", () => {
    for (const name of ["mapFromNull", "mapFromUndefined", "setFromNull", "mapFromSetValue"]) expect(diagnostic(name)?.message).not.toContain("mismatched element type")
  })

  it("an array of the constructed Set's own element type is still Set.new:array", () => {
    expect(outcome("setFromNums")?.status).toBe("extracted")
    expect(libCallForms("setFromNums")).toEqual(["Set.new:array"])
  })

  // T-BLT-36 (C03.45): a string-literal union and a string enum are `abbrev … := TsLean.JsString`, the same Lean carrier
  // as `string`, so the elements flow unchanged.
  const sameCarrier: readonly (readonly [string, string])[] = [
    ["setStringFromLits", "Set.new:array"],
    ["setLitFromOneLit", "Set.new:array"],
    ["setLit3FromLits", "Set.new:array"],
    ["setStringFromDirs", "Set.new:array"],
    ["setStringFromLitSet", "Set.new:copy"],
  ]
  for (const [name, form] of sameCarrier) {
    it(`${name}: an element type with the same Lean carrier (JsString) is ${form}`, () => {
      expect(outcome(name)?.status).toBe("extracted")
      expect(libCallForms(name)).toEqual([form])
    })
  }
})
