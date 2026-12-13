import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-41: two unions that share a member of the same shape. A member declared separately in each union is its own
 * union's variant when a value of that union is narrowed to it (the member's symbol names its union, T-P2-82). A member
 * shared by DECLARATION (one type literal in both unions) cannot name one union by its type: it maps to the variant
 * record of the first claimant, a variant of the same tag field and tag that the second union also has, which is what the
 * translator narrows through the declared union's own variant (`variantNarrowing`). The Lean side and the Node agreement
 * are `packages/translate/test/variant-shape-collision.test.ts`. */

const DIR = "packages/front/test/fixtures/variant-shape-collision"
const INPUT = `${DIR}/input.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

/** T-P2-121: extracted in the first test that reads it, not while the file is collected (`memoInTests`). */
const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  return { outcomes, input: program.modules.find((m) => m.path === INPUT) as TsirModule }
})

const id = (name: string): string => `t:${INPUT}#${name}`

/** The types of the receivers of every `.field` read in the function `fn` (a narrowed value's type is its variant). */
function receiverTypes(mod: TsirModule, fn: string, field: string): TsirType[] {
  const found: TsirType[] = []
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (node === null || typeof node !== "object") return
    const o = node as Record<string, unknown>
    if (o["k"] === "field" && o["name"] === field) found.push((o["obj"] as { readonly type: TsirType }).type)
    Object.values(o).forEach(walk)
  }
  walk(mod.functions.find((f) => f.name === fn)?.body)
  return found
}

describe("a narrowed member shared with an earlier union's variant (T-P6-41)", () => {
  it("every function of the fixture is extracted", async () => {
    const { outcomes } = await extracted()
    const functions = outcomes.filter((o) => o.decl.startsWith("v:"))
    expect(functions.length).toBe(24)
    expect(functions.filter((o) => o.status !== "extracted")).toEqual([])
  })

  it("a member declared separately in each union is its own union's variant (string and boolean tags)", async () => {
    const { input } = await extracted()
    expect(receiverTypes(input, "outcomeData", "data")).toEqual([{ k: "ref", decl: id("OutcomeOk") }])
    expect(receiverTypes(input, "altData", "data")).toEqual([{ k: "ref", decl: id("OutAltOk") }])
    expect(receiverTypes(input, "safeData", "data")).toEqual([{ k: "ref", decl: id("SafeParseTrue") }])
    expect(receiverTypes(input, "safeAltData", "data")).toEqual([{ k: "ref", decl: id("SafeAltTrue") }])
  })

  it("a member shared by declaration maps to the first union's variant, of the tag field and tag the second union also has", async () => {
    const { input } = await extracted()
    // Each union has its own variant record of the shared member.
    const first = input.types.find((t) => t.id === id("SharedFirst"))
    const second = input.types.find((t) => t.id === id("SharedSecond"))
    expect(first).toMatchObject({ k: "union", tagField: "_tag", variants: [{ tag: "Ok", record: id("SharedFirstOk") }, { tag: "Err" }] })
    expect(second).toMatchObject({ k: "union", tagField: "_tag", variants: [{ tag: "Ok", record: id("SharedSecondOk") }, { tag: "Bad" }] })
    expect(input.types.find((t) => t.id === id("BoolSecond"))).toMatchObject({ k: "union", tagField: "success", variants: [{ tag: true, record: id("BoolSecondTrue") }, { tag: false }] })
    // The narrowed value of the second union is typed at the first union's record (the type alone cannot tell them apart).
    for (const [fn, field] of [["sharedSecondData", "data"], ["maybeSecond", "data"]] as const) {
      expect(receiverTypes(input, fn, field), fn).toEqual([{ k: "ref", decl: id("SharedFirstOk") }])
    }
    expect(receiverTypes(input, "holderData", "data")).toEqual([{ k: "ref", decl: id("SharedFirstOk") }])
    expect(receiverTypes(input, "boolSecondData", "data")).toEqual([{ k: "ref", decl: id("BoolFirstTrue") }])
    // Discriminated by `kind` in the second union: the first union's record (discriminated by `_tag`) keeps `kind: "x"`.
    expect(receiverTypes(input, "byKindData", "data")).toEqual([{ k: "ref", decl: id("ByTagA") }])
    expect(input.types.find((t) => t.id === id("ByTagA"))).toMatchObject({ k: "record", fields: [{ name: "kind", type: { k: "lit", value: "x" } }, { name: "data" }] })
    // Discriminated by the boolean `success` in the second union: the first union's record keeps `success: true`.
    expect(receiverTypes(input, "bySuccess", "data")).toEqual([{ k: "ref", decl: id("ByTagMA") }])
    expect(input.types.find((t) => t.id === id("ByTagMA"))).toMatchObject({ k: "record", fields: [{ name: "success", type: { k: "lit", value: true } }, { name: "data" }] })
  })
})
