import { resolve } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import type { Node } from "../src/tsapi.ts"

/** T-P0-52: a lowering failure is contained to its declaration. A `for`
 * update once handed `lowerAssignment` a stand-in node without `getStart`: the
 * `TypeError` escaped `extractProgram`, and every declaration of every module
 * was lost. This test makes the body lowering of `boom` (marked by a comment
 * no other fixture carries) throw the same `TypeError` — the real path is
 * fixed — and checks the declaration is refused with a located `TSL-E241`,
 * its neighbours still extracted. The mock is scoped to this test: the suite
 * runs with `isolate: false`. */
const MARKER = "containment-probe"

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/containment"

describe("a lowering failure refuses its declaration only (T-P0-52)", () => {
  afterAll(() => {
    vi.doUnmock("../src/lower/stmt.ts")
    vi.resetModules()
  })

  it("refuses `boom` with a located TSL-E241 and extracts its neighbours", async () => {
    vi.doMock("../src/lower/stmt.ts", async (original) => {
      const actual = await original<typeof import("../src/lower/stmt.ts")>()
      return {
        ...actual,
        lowerFunctionBody: (ctx: Parameters<typeof actual.lowerFunctionBody>[0], body: Node) => {
          if ((body as unknown as { getText(): string }).getText().includes(MARKER)) throw new TypeError("node.getStart is not a function")
          return actual.lowerFunctionBody(ctx, body)
        },
      }
    })
    // A fresh module graph, so `module.ts` binds the mocked `stmt.ts`.
    vi.resetModules()
    const { extractProgram } = await import("../src/extract.ts")
    const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const status = Object.fromEntries(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`)).map((o) => [o.decl.split("#")[1], [o.status, o.codes]]))
    expect(status).toEqual({ before: ["extracted", []], boom: ["refused", ["TSL-E241"]], after: ["extracted", []] })
    const diagnostic = program.diagnostics.find((d) => d.code === "TSL-E241")
    expect(diagnostic?.message).toMatch(/the lowering of boom failed: node\.getStart is not a function/)
    expect(diagnostic?.span).toMatchObject({ file: `${DIR}/input.ts`, line: 4 })
    expect(program.modules.flatMap((m) => m.functions).map((f) => f.name).sort()).toEqual(["after", "before"])
  })

  it("rolls back everything the failed declaration registered: the program is the one without it (reviewer)", async () => {
    // The body of `boom` lowers for real (a lambda, an `as` cast assumption, a
    // lazily mapped anonymous record type), THEN the failure is raised. The
    // extraction must equal the one of the same file without `boom` (b/),
    // except for `boom`'s own refusal: no type, assumption id, counter or
    // diagnostic of the failed attempt may reach another declaration.
    const ROLLBACK = "containment-rollback-probe"
    vi.doMock("../src/lower/stmt.ts", async (original) => {
      const actual = await original<typeof import("../src/lower/stmt.ts")>()
      return {
        ...actual,
        lowerFunctionBody: (ctx: Parameters<typeof actual.lowerFunctionBody>[0], body: Node) => {
          const lowered = actual.lowerFunctionBody(ctx, body)
          if ((body as unknown as { getText(): string }).getText().includes(ROLLBACK)) throw new TypeError("raised after the body lowered")
          return lowered
        },
      }
    })
    vi.resetModules()
    const { extractProgram } = await import("../src/extract.ts")
    const base = `${DIR}-rollback`
    const a = await extractProgram(`${base}/a/tsconfig.json`, { repoRoot: REPO })
    const b = await extractProgram(`${base}/b/tsconfig.json`, { repoRoot: REPO })
    const status = Object.fromEntries(a.outcomes.filter((o) => o.decl.startsWith(`v:${base}/`)).map((o) => [o.decl.split("#")[1], [o.status, o.codes]]))
    expect(status).toEqual({ before: ["extracted", []], boom: ["refused", ["TSL-E241"]], after: ["extracted", []] })
    // Spans differ (b/ lacks boom's lines): compare everything else.
    const moduleOf = (p: typeof a.program, dir: string): unknown =>
      JSON.parse(JSON.stringify(p.modules.find((m) => m.path === `${dir}/input.ts`)).replaceAll(`${dir}/`, `${base}/x/`), (key, value: unknown) => (key === "span" ? undefined : value))
    expect(moduleOf(a.program, `${base}/a`)).toEqual(moduleOf(b.program, `${base}/b`))
    expect(a.program.diagnostics.map((d) => d.code)).toEqual(["TSL-E241"])
    expect(b.program.diagnostics).toEqual([])
  })
})
