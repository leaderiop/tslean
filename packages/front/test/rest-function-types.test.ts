import { beforeEach, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/rest-function-types"

/** A function TYPE with an array rest parameter carries the flag (`tsir/0.6`, T-CHK-25; T-CHK-24 refused it by kind while TSIR had no flag):
 * `fn { params: [list], rest: true }`. A tuple rest and a rest that is neither array nor tuple stay refused by kind. */
describe("a function type with a rest parameter is a flagged fn type (T-CHK-25, lifts T-CHK-24, C09.25)", () => {
  const load = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let names!: string[]
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
    names = program.modules.flatMap((m) => m.functions.map((f) => f.name))
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${DIR}/input.ts#${name}`)
  const fn = (name: string) => program.modules.flatMap((m) => m.functions).find((f) => f.name === name)

  for (const name of ["takeRestTyped", "takeAlias", "takeHolder", "takeReadonlyRest", "takeLeadingRest", "takeArrayGeneric", "returnsRest", "mixedUser", "callTake"]) {
    it(`${name} is extracted`, () => {
      expect(outcome(name)?.status).toBe("extracted")
      expect(names).toContain(name)
    })
  }

  it("mapWith lowers (no type refusal) and is then refused by R-External: `map` hands the function value `f`, whose body is not in the program, the parameter `xs` (T-P3-10, TSL-E309)", () => {
    expect(outcome("mapWith")).toMatchObject({ status: "refused", codes: ["TSL-E309"] })
    expect(names).not.toContain("mapWith")
  })

  it("the parameter's function type carries the rest flag and the list as its last parameter", () => {
    expect(fn("takeRestTyped")?.params[0]?.type).toMatchObject({ k: "fn", rest: true, params: [{ k: "array", elem: { k: "num" } }] })
    expect(fn("takeLeadingRest")?.params[0]?.type).toMatchObject({ k: "fn", rest: true, params: [{ k: "num" }, { k: "array", elem: { k: "num" } }] })
    expect(fn("takeArrayParam")?.params[0]?.type).not.toHaveProperty("rest")
  })

  it("the generic callee is refused by the generic code (no monomorphic call site resolved a type-argument tuple), never extracted", () => {
    expect(outcome("takeGenericRest")?.status).toBe("refused")
    expect(outcome("takeGenericRest")?.codes).toEqual(["TSL-E122"])
    expect(names).not.toContain("takeGenericRest")
  })

  it("a diagnostic from mapping the rest parameter's own type is the refusal (TSL-E115: an optional tuple member)", () => {
    expect(outcome("takeOptionalTupleRest")?.status).toBe("refused")
    expect(outcome("takeOptionalTupleRest")?.codes).toEqual(["TSL-E115"])
  })

  it("no 'function type with a rest parameter' refusal is left", () => {
    expect(program.diagnostics.some((d) => d.code === "TSL-E230")).toBe(false)
  })

  for (const name of ["takeArrayParam", "takeOptional", "takeFixed", "pointSibling"]) {
    it(`control ${name} still extracts`, () => {
      expect(outcome(name)?.status).toBe("extracted")
      expect(names).toContain(name)
    })
  }
})

// The call-flows relation programs that hold a rest function type: the type is now mapped, so each is judged by the relation rules (TSL-E305
// where a rest callback reaches a relation-bearing element), or depends on an ambient declaration (TSL-E217 over TSL-E243), as it would without the rest.
describe("programs with a rest function type are judged by the flow rules, not refused for the rest (T-CHK-25)", () => {
  const flows = "packages/front/test/fixtures/call-flows"
  const load2 = memoInTests(() => extractProgram(`${flows}/tsconfig.json`, { repoRoot: repositoryRoot() }))
  let outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ outcomes } = await load2())
  })
  const expected: ReadonlyArray<readonly [string, "extracted" | "refused", readonly string[]]> = [
    ["okReplaceRest", "extracted", []],
    ["replaceRest", "refused", ["TSL-E305"]],
    ["restFunctionType", "refused", ["TSL-E305"]],
    ["restOfStrings", "refused", ["TSL-E217"]],
    ["okRestOfStrings", "refused", ["TSL-E217"]],
    ["restBeyond", "refused", ["TSL-E217"]],
    ["restBeyondLate", "refused", ["TSL-E217"]],
    ["okRestBeyond", "refused", ["TSL-E217"]],
  ]
  for (const [name, status, codes] of expected) {
    it(`${name} is ${status}${codes.length === 0 ? "" : ` ${codes.join(", ")}`}, never TSL-E230`, () => {
      const outcome = outcomes.find((o) => o.decl === `v:${flows}/input.ts#${name}`)
      expect(outcome?.status).toBe(status)
      expect(outcome?.codes).toEqual(codes)
    })
  }
})
