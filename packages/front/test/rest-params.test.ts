import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/rest-params"

/** An array-typed rest parameter (`...xs: number[]`) is refused, never lowered as one list parameter (T-CHK-21, C09.20).
 * Observed before the fix: `sum` extracted with ONE `array` parameter while `sum(1, 2, 3)` lowered to a call with THREE
 * arguments, and the DRT runner calls `target(...args)` with one sampled list (packages/drt/test/rest-params.test.ts), so
 * the extracted function, its call sites and the DRT call disagreed silently. TSIR carries no rest flag, so nothing
 * downstream can pack or spread: the declaration is refused with a located `TSL-E230`, and each call shape of it is
 * refused (`sum(1, 2, 3)`, `sum()` by `TSL-E230` at the callee, whose signature has a rest parameter; `sum(...ys)`,
 * `sum(1, ...ys)` by the unsupported spread argument `TSL-E214`). The same call of a rest-typed VALUE (`f: (...xs: number[])
 * => number`, a rest lambda) is refused at the call, and a rest callback handed to a library call keeps its opaque
 * external (T-CHK-04). A sibling is untouched. */
describe("array rest parameters agree with their call sites, or the declaration is refused (T-CHK-21)", async () => {
  const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${DIR}/input.ts#${name}`)
  const names = program.modules.flatMap((m) => m.functions.map((f) => f.name))

  it("the rest declaration is refused by TSL-E230 at the parameter, and is not in the program", () => {
    expect(outcome("sum")?.status).toBe("refused")
    expect(outcome("sum")?.codes).toEqual(["TSL-E230"])
    expect(names).not.toContain("sum")
    const diagnostic = program.diagnostics.find((d) => d.code === "TSL-E230" && d.message.includes("array-typed rest parameter `...xs`"))
    expect(diagnostic?.span.file).toBe(`${DIR}/input.ts`)
    expect(diagnostic?.span.line).toBe(1)
  })

  for (const [shape, name, code] of [
    ["sum(1, 2, 3)", "callLiteral", "TSL-E230"],
    ["sum()", "callEmpty", "TSL-E230"],
    ["sum(...ys)", "callSpread", "TSL-E214"],
    ["sum(1, ...ys)", "callMixed", "TSL-E214"],
  ] as const) {
    it(`${shape}: the call site is refused (${code}), never lowered against a different convention`, () => {
      expect(outcome(name)?.status).toBe("refused")
      expect(outcome(name)?.codes).toEqual([code])
      expect(names).not.toContain(name)
    })
  }

  it("a call of a rest-typed value is refused at the call (TSL-E230): a rest lambda and a function-typed parameter", () => {
    for (const [name, line] of [["lambdaRest", 25], ["fnParam", 37]] as const) {
      expect(outcome(name)?.status).toBe("refused")
      expect(outcome(name)?.codes).toEqual(["TSL-E230"])
      expect(program.diagnostics.some((d) => d.code === "TSL-E230" && d.message.includes("whose signature has a rest parameter") && d.span.line === line), name).toBe(true)
    }
  })

  it("a rest callback handed to a library call keeps its opaque external (T-CHK-04)", () => {
    expect(outcome("everyRest")?.status).toBe("extracted")
  })

  it("a tuple rest parameter keeps its own (T-P0-67) refusal message", () => {
    expect(outcome("tupleRest")?.codes).toEqual(["TSL-E230"])
    expect(program.diagnostics.some((d) => d.message.includes("tuple-typed rest parameter `...pair`"))).toBe(true)
  })

  it("a sibling without a rest parameter is extracted", () => {
    expect(outcome("ok")?.status).toBe("extracted")
    expect(names).toEqual(["everyRest", "ok"])
  })
})
