import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-BLT-07: `String.prototype.split` on a receiver typed as a string LITERAL (`s: "a,b,c"`, or a `const` of literal
 * type) lowers to the `String.split` libCall, like a `string` receiver. It was the opaque external after T-BLT-03 (a
 * conservative over-refusal); the catalogue's one accepts rule treats a string-literal type as `string`, with no
 * lowering special case. The fixture is shared with the translator's Node-vs-Lean test. */
const TSCONFIG = "packages/translate/test/fixtures/string-literal-receiver/tsconfig.json"
const REL = "packages/translate/test/fixtures/string-literal-receiver/input.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

describe("split on a string-literal-typed receiver (T-BLT-07)", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number] | undefined
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(TSCONFIG, repositoryRoot()))
    module = program.modules.find((m) => m.path === REL)
  })

  const callsOf = (name: string): { readonly k: string; readonly model?: string; readonly form?: unknown; readonly receiver?: { readonly type: { readonly k: string } } }[] => {
    const found: never[] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "libCall" || node["k"] === "extCall") found.push(node as never)
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(module?.functions.find((f) => f.name === name)?.body)
    return found
  }

  it("extracts every function of the fixture", () => {
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => o.status)).toEqual(Array(5).fill("extracted"))
  })

  for (const name of ["literalParam", "literalConst", "literalLimit", "literalNoSep", "plainParam"]) {
    it(`${name}: the call is the String.split libCall, not the opaque external`, () => {
      const calls = callsOf(name)
      expect(calls.map((c) => c.k), name).toEqual(["libCall"])
      expect(calls[0]!.model).toBe("lib:es/String#prototype.split")
      expect(calls[0]!.form).toBe("String.split")
    })
  }

  it("the literal receivers really are literal-typed, and the plain one is `string`", () => {
    expect(callsOf("literalParam")[0]!.receiver!.type.k).toBe("lit")
    expect(callsOf("literalConst")[0]!.receiver!.type.k).toBe("lit")
    expect(callsOf("plainParam")[0]!.receiver!.type.k).toBe("str")
  })
})
