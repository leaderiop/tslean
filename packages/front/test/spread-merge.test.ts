import { beforeEach, describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface Sources {
  readonly k: string
  readonly sources: readonly { readonly k: string; readonly fields?: readonly { readonly name: string }[]; readonly value?: { readonly k: string }; readonly then?: unknown[]; readonly else?: unknown[] }[]
}

/** Object literals with several spreads (T-P0-25, CCR-EL-142), through the whole
 * pipeline (the expression harness has no module-level record registry).
 *
 * These pin the LOWERED shapes, so the fixture is extracted with the test-only
 * `reportOwnershipOnly` (the ownership passes refuse nothing): since T-P3-11
 * R-Exact is enforced and refuses every shape below whose spread of a
 * parameter is not in first position (the last `describe` pins that). */
describe("spreadMerge lowering (T-P0-25)", () => {
  const load = memoInTests(() => extractProgram("packages/front/test/fixtures/expr/tsconfig.json", { repoRoot: repositoryRoot(), reportOwnershipOnly: true }))
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number] | undefined
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
    module = program.modules.find((m) => m.path.endsWith("expr/input.ts"))
  })
  const body = (name: string): Sources => {
    const fn = module?.functions.find((f) => f.name === name)
    expect(fn, `${name} was lowered`).toBeDefined()
    const returned = fn?.body.find((s) => s.k === "return") as { value: TsirExpr } | undefined
    return returned?.value as unknown as Sources
  }
  const codes = (name: string): string[] => outcomes.filter((o) => (o.decl as string).endsWith(`#${name}`)).flatMap((o) => o.codes.map(String))

  it("keeps every source of a literal with several spreads, in JavaScript order", () => {
    const two = body("twoSpreads")
    expect(two.k).toBe("spreadMerge")
    expect(two.sources.map((s) => s.k)).toEqual(["spread", "spread"])
    // `{ a, ...s }`: the spread overrides the property, so the order is kept.
    expect(body("propBeforeSpread").sources.map((s) => s.k)).toEqual(["props", "spread"])
    // `{ b: 1, ...s, ...o, a: 2 }`: properties around two spreads.
    const around = body("propsAroundSpread")
    expect(around.sources.map((s) => s.k)).toEqual(["props", "spread", "spread", "props"])
    expect(around.sources[0]?.fields?.map((f) => f.name)).toEqual(["b"])
    expect(around.sources[3]?.fields?.map((f) => f.name)).toEqual(["a"])
    // Optional keys declared without `| undefined` are mergeable.
    expect(body("optMerge").sources).toHaveLength(2)
  })

  it("lowers the spread of a conditional to a `when` in which `{}` contributes no source", () => {
    const cond = body("condSpread")
    expect(cond.k).toBe("spreadMerge")
    expect(cond.sources.map((s) => s.k)).toEqual(["spread", "when"])
    const when = cond.sources[1]!
    expect(when.then).toEqual([])
    expect(when.else).toMatchObject([{ k: "spread", value: { k: "var" } }])
  })

  it("flattens the spread of an object literal and keeps spreadUpdate where it is exact", () => {
    const literal = body("literalSpread") as unknown as { k: string; fields: { name: string }[] }
    expect(literal.k).toBe("spreadUpdate")
    expect(literal.fields.map((f) => f.name)).toEqual(["a"])
    // A property before the spread whose evaluation is observable cannot move behind it.
    const effectful = body("effectfulBefore")
    expect(effectful.k).toBe("spreadMerge")
    expect(effectful.sources.map((s) => s.k)).toEqual(["props", "spread"])
  })

  it("refuses a source it cannot merge exactly with TSL-E216, never approximates", () => {
    expect(module?.functions.find((f) => f.name === "undefSpread")).toBeUndefined()
    expect(module?.functions.find((f) => f.name === "maybeSpread")).toBeUndefined()
    expect(codes("undefSpread")).toEqual(["TSL-E216"])
    expect(codes("maybeSpread")).toEqual(["TSL-E216"])
    const messages = program.diagnostics.filter((d) => d.code === "TSL-E216").map((d) => d.message)
    expect(messages.some((m) => m.includes("optional key `a` may hold an explicit undefined"))).toBe(true)
    expect(messages.some((m) => m.includes("not a record"))).toBe(true)
  })
})

/** T-P3-11: R-Exact is enforced by default. A spread of a parameter that is not
 * in first position may carry an excess own key that overrides an earlier
 * source, so each of these is refused with `TSL-E305` (spec 007 §6); the
 * first-position spreads (`literalSpread`, `{ ...s, ...{ a: 1 } }`) rely on
 * realm assumption 6 and are extracted. */
describe("spreadMerge under enforced R-Exact (T-P3-11)", () => {
  const load2 = memoInTests(() => extractProgram("packages/front/test/fixtures/expr/tsconfig.json", { repoRoot: repositoryRoot() }))
  let outcomes!: Extraction["outcomes"], realmReliances!: Extraction["realmReliances"]
  beforeEach(async () => {
    ;({ outcomes, realmReliances } = await load2())
  })
  const outcome = (name: string) => outcomes.find((o) => (o.decl as string).endsWith(`#${name}`))

  it.each(["twoSpreads", "propBeforeSpread", "optMerge", "propsAroundSpread", "condSpread", "effectfulBefore"])("%s is refused with TSL-E305", (name) => {
    expect(outcome(name)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
  })

  it("literalSpread is extracted and relies on realm assumption 6", () => {
    expect(outcome("literalSpread")).toMatchObject({ status: "extracted", codes: [] })
    expect(realmReliances.map((r) => r.decl as string)).toContain("v:packages/front/test/fixtures/expr/input.ts#literalSpread")
  })
})
