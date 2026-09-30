import { resolve } from "node:path"
import { describe, expect, it, vi } from "vitest"
import type { Node } from "../src/tsapi.ts"

/** T-P0-52: a lowering failure is contained to its declaration. A `for`
 * update once handed `lowerAssignment` a stand-in node without `getStart`: the
 * `TypeError` escaped `extractProgram`, and every declaration of every module
 * was lost. This test makes the body lowering of `boom` throw the same
 * `TypeError` (the real path is fixed) and checks the declaration is refused
 * with a located `TSL-E241`, its neighbours still extracted. */
vi.mock("../src/lower/stmt.ts", async (original) => {
  const actual = await original<typeof import("../src/lower/stmt.ts")>()
  return {
    ...actual,
    lowerFunctionBody: (ctx: Parameters<typeof actual.lowerFunctionBody>[0], body: Node) => {
      if ((body as unknown as { getText(): string }).getText().includes("i === 2")) throw new TypeError("node.getStart is not a function")
      return actual.lowerFunctionBody(ctx, body)
    },
  }
})

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/containment"

describe("a lowering failure refuses its declaration only (T-P0-52)", () => {
  it("refuses `boom` with a located TSL-E241 and extracts its neighbours", async () => {
    const { extractProgram } = await import("../src/extract.ts")
    const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const status = Object.fromEntries(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`)).map((o) => [o.decl.split("#")[1], [o.status, o.codes]]))
    expect(status).toEqual({ before: ["extracted", []], boom: ["refused", ["TSL-E241"]], after: ["extracted", []] })
    const diagnostic = program.diagnostics.find((d) => d.code === "TSL-E241")
    expect(diagnostic?.message).toMatch(/the lowering of boom failed: node\.getStart is not a function/)
    expect(diagnostic?.span).toMatchObject({ file: `${DIR}/input.ts`, line: 4 })
    expect(program.modules.flatMap((m) => m.functions).map((f) => f.name).sort()).toEqual(["after", "before"])
  })
})
