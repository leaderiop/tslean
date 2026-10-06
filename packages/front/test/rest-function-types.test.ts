import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/rest-function-types"

describe("a function type with a rest parameter is refused by kind (T-CHK-24, C09.25)", async () => {
  const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${DIR}/input.ts#${name}`)
  const names = program.modules.flatMap((m) => m.functions.map((f) => f.name))

  for (const name of [
    "takeRestTyped",
    "takeAlias",
    "takeHolder",
    "takeReadonlyRest",
    "takeLeadingRest",
    "takeArrayGeneric",
    "mapWith",
    "returnsRest",
    "mixedUser",
  ]) {
    it(`${name} is refused TSL-E230 and is not in the program`, () => {
      expect(outcome(name)?.status).toBe("refused")
      expect(outcome(name)?.codes).toEqual(["TSL-E230"])
      expect(names).not.toContain(name)
    })
  }

  it("a caller of a refused callee is refused as a dependent (TSL-E217), the lambda argument is never lowered against the rest type", () => {
    expect(outcome("callTake")?.status).toBe("refused")
    expect(outcome("callTake")?.codes).toEqual(["TSL-E217"])
    expect(names).not.toContain("callTake")
  })

  it("a diagnostic from mapping the rest parameter's own type wins over the rest refusal (TSL-E115, not TSL-E230)", () => {
    expect(outcome("takeOptionalTupleRest")?.status).toBe("refused")
    expect(outcome("takeOptionalTupleRest")?.codes).toEqual(["TSL-E115"])
  })

  it("a generic callee with a rest callback is refused (the generic is not a monomorphic instance: TSL-E122), never extracted", () => {
    expect(outcome("takeGenericRest")?.status).toBe("refused")
    expect(names).not.toContain("takeGenericRest")
  })

  it("the refusal names the rest parameter and is located in the fixture", () => {
    const rest = program.diagnostics.filter((d) => d.code === "TSL-E230" && d.message.includes("a function type with a rest parameter"))
    expect(rest.length).toBeGreaterThan(0)
    for (const d of rest) expect(d.span.file).toBe(`${DIR}/input.ts`)
    expect(rest.some((d) => d.message.includes("`...xs`"))).toBe(true)
    expect(rest.some((d) => d.span.line === 11)).toBe(true)
  })

  for (const name of ["takeArrayParam", "takeOptional", "takeFixed", "pointSibling"]) {
    it(`control ${name} still extracts`, () => {
      expect(outcome(name)?.status).toBe("extracted")
      expect(names).toContain(name)
    })
  }
})

// The call-flows relation tests (call-flows.test.ts F1, F2, F9) hand in the rest function type the mapper no longer produces; the programs
// themselves are refused TSL-E230 end to end, with or without a record at the element (the clean controls too).
describe("programs with a rest function type are refused end to end (T-CHK-24)", async () => {
  const flows = "packages/front/test/fixtures/call-flows"
  const { outcomes } = await extractProgram(`${flows}/tsconfig.json`, { repoRoot: repositoryRoot() })
  for (const name of ["replaceRest", "okReplaceRest", "restOfStrings", "okRestOfStrings", "restBeyond", "restBeyondLate", "okRestBeyond", "restFunctionType"]) {
    it(`${name} is refused TSL-E230`, () => {
      const outcome = outcomes.find((o) => o.decl === `v:${flows}/input.ts#${name}`)
      expect(outcome?.status).toBe("refused")
      expect(outcome?.codes).toEqual(["TSL-E230"])
    })
  }
})
