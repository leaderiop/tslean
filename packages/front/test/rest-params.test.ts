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
 * => number`, a rest lambda) is refused at the call, and a REST LAMBDA is refused where it is written (`TSL-E230`, `lowerLambda`):
 * it would be a closure of ONE list parameter, while `apply2(f: (a, b) => number)` calls it with two arguments, so passed
 * as an argument, bound to a const, returned, handed to `map`/`every`, put in a conditional, `??`, array or record, wrapped
 * in `satisfies`/`as`, given to a generic `T` callback, or used as a default it never reaches a call. (Narrowing: a rest
 * callback to a library call, an opaque external before, is refused now; real rest support needs a TSIR rest flag.) A sibling
 * is untouched. */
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

  it("a rest-typed function parameter is refused where its type is mapped, before any call of it (TSL-E230, T-CHK-24)", () => {
    expect(outcome("fnParam")?.status).toBe("refused")
    expect(outcome("fnParam")?.codes).toEqual(["TSL-E230"])
    expect(program.diagnostics.some((d) => d.code === "TSL-E230" && d.message.includes("a function type with a rest parameter `...xs`") && d.span.line === 36)).toBe(true)
  })

  it("a rest lambda that is called in place is refused at the lambda (TSL-E230)", () => {
    expect(outcome("lambdaRest")?.status).toBe("refused")
    expect(outcome("lambdaRest")?.codes).toEqual(["TSL-E230"])
    expect(program.diagnostics.some((d) => d.code === "TSL-E230" && d.message.includes("array-typed rest parameter `...xs`") && d.span.line === 24)).toBe(true)
  })

  for (const [shape, name] of [
    ["passed as an argument", "passLambda"],
    ["bound to a const, then passed", "lamAsVar"],
    ["returned", "ret"],
    ["handed to Array.map", "mapLam"],
    ["handed to Array.every", "everyRest"],
    ["a function expression", "fnExprRest"],
    ["in a conditional", "condRest"],
    ["after `??`", "coalesceRest"],
    ["an array element", "arrayElemRest"],
    ["handed to a generic `T` callback", "genericRest"],
    ["wrapped in `satisfies`", "satisfiesRest"],
    ["wrapped in `as`", "asRest"],
    ["a record field", "recordRest"],
    ["an argument default", "defaultRest"],
  ] as const) {
    it(`a rest lambda ${shape} is refused where it is written (TSL-E230), never lowered as a one-list closure`, () => {
      expect(outcome(name)?.status).toBe("refused")
      expect(outcome(name)?.codes).toEqual(["TSL-E230"])
      expect(program.diagnostics.some((d) => d.code === "TSL-E230" && d.message.includes("array-typed rest parameter") && d.span.file === `${DIR}/input.ts`), name).toBe(true)
      expect(names).not.toContain(name)
    })
  }

  it("an object-literal method and an IIFE with a rest parameter are refused by their own codes, never extracted", () => {
    expect(outcome("objMethodRest")?.status).toBe("refused")
    expect(outcome("iifeRest")?.status).toBe("refused")
  })

  it("the lambda refusal is located at the rest parameter of the lambda", () => {
    const lines = program.diagnostics.filter((d) => d.code === "TSL-E230" && d.message.includes("array-typed rest parameter `...xs`") && d.span.file === `${DIR}/input.ts`).map((d) => d.span.line)
    for (const line of [45, 49, 54]) expect(lines, `line ${line}`).toContain(line)
  })

  it("a function-typed parameter that never sees a rest value is extracted (apply2)", () => {
    expect(outcome("apply2")?.status).toBe("extracted")
  })

  it("a tuple rest parameter keeps its own (T-P0-67) refusal message", () => {
    expect(outcome("tupleRest")?.codes).toEqual(["TSL-E230"])
    expect(program.diagnostics.some((d) => d.message.includes("tuple-typed rest parameter `...pair`"))).toBe(true)
  })

  it("a sibling without a rest parameter is extracted", () => {
    expect(outcome("ok")?.status).toBe("extracted")
    expect(names.filter((n) => n === "ok" || n === "apply2")).toEqual(["apply2", "ok"])
  })
})
