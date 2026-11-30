import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"

/** T-CHK-38 (C09.39, D-09). A service port whose type argument is an infinite literal — spelled in place
 * (`Context.Service<1e999>("k")`), through `typeof` a constant typed by one, or as the shape of the class form
 * (`class T extends Context.Service<T, 1e999>()("t") {}`) — is refused `TSL-E218`, located at the port and naming it; every
 * other declaration of every module keeps its outcome, and `extractProgram` never throws (before T-CHK-13 it threw
 * `InfiniteLiteralTypeError` for the whole project, after setting innocent declarations aside on a stale `progress.current`).
 * The control (`Context.Service<{ n: number }>`) keeps its `TSL-E403`. */
const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const FIXTURE = "packages/front/test/fixtures/service-port-infinite-literal/tsconfig.json"

interface Diagnostic {
  readonly code: string
  readonly message: string
  readonly file: string
  readonly line: number
}

async function extract(): Promise<{ readonly outcomes: Readonly<Record<string, string>>; readonly diagnostics: readonly Diagnostic[] }> {
  const result = await extractProgram(FIXTURE, { repoRoot: root })
  return {
    outcomes: Object.fromEntries(result.outcomes.map((o) => [o.decl.split("fixtures/service-port-infinite-literal/")[1]!, `${o.status}:${o.codes.join("+")}`])),
    diagnostics: result.program.diagnostics.map((d) => ({ code: d.code, message: d.message, file: d.span.file.split("/").pop()!, line: d.span.line })),
  }
}

/** Every outcome of the fixture. `V` (row 2) is itself a constant typed by `1e999`, so it is refused `TSL-E218` by T-CHK-35's
 * guard: it is the cause, not an innocent declaration. */
const EXPECTED: Readonly<Record<string, string>> = {
  "row1-const.ts#before1": "extracted:",
  "row1-const.ts#Before1": "typeOnly:",
  "row1-const.ts#K": "refused:TSL-E218",
  "row1-const.ts#ok": "extracted:",
  "row1-const.ts#After1": "typeOnly:",
  "row2-typeof.ts#before2": "extracted:",
  "row2-typeof.ts#V": "refused:TSL-E218",
  "row2-typeof.ts#KT": "refused:TSL-E218",
  "row2-typeof.ts#After2": "typeOnly:",
  "row2-typeof.ts#after2": "extracted:",
  "row3-class.ts#Before3": "typeOnly:",
  "row3-class.ts#before3": "extracted:",
  "row3-class.ts#Tag": "refused:TSL-E218",
  "row3-class.ts#after3": "extracted:",
  "row3-class.ts#After3": "typeOnly:",
  "control.ts#beforeC": "extracted:",
  "control.ts#KC": "refused:TSL-E403",
  "control.ts#afterC": "extracted:",
  "after.ts#Last": "typeOnly:",
  "after.ts#last": "extracted:",
}

/** The declarations that are refused `TSL-E218` because they spell (or are) the infinite literal. */
const CULPRITS = ["row1-const.ts#K", "row2-typeof.ts#V", "row2-typeof.ts#KT", "row3-class.ts#Tag"]

describe("a service port typed by an infinite literal is refused TSL-E218 by name (T-CHK-38, C09.39)", () => {
  // One extraction, awaited by each case, so a throw (the pre-T-CHK-13 `InfiniteLiteralTypeError`) fails every named case.
  let pending: ReturnType<typeof extract> | undefined
  const extracted = (): ReturnType<typeof extract> => (pending ??= extract())
  let base: Awaited<ReturnType<typeof extract>>
  const e218 = (file: string): Diagnostic[] => base.diagnostics.filter((d) => d.code === "TSL-E218" && d.file === file)

  it("extractProgram does not throw on the project (it threw InfiniteLiteralTypeError for the whole project before T-CHK-13)", async () => {
    await expect(extracted()).resolves.toBeDefined()
  })

  it("row 1: `Context.Service<1e999>(\"k\")` refuses the port TSL-E218 at it, naming it; the declarations before and after are extracted", async () => {
    base = await extracted()
    expect(base.outcomes["row1-const.ts#K"]).toBe("refused:TSL-E218")
    for (const decl of ["row1-const.ts#before1", "row1-const.ts#ok"]) expect(base.outcomes[decl], decl).toBe("extracted:")
    for (const decl of ["row1-const.ts#Before1", "row1-const.ts#After1"]) expect(base.outcomes[decl], decl).toBe("typeOnly:")
    const [refusal, ...more] = e218("row1-const.ts")
    expect(more).toEqual([])
    expect(refusal?.line).toBe(10)
    expect(refusal?.message).toContain("in K")
  })

  it("row 2: `Context.Service<typeof V>` with `const V = 1e999` refuses the port TSL-E218 at it, naming it; the declarations before and after are extracted", async () => {
    base = await extracted()
    expect(base.outcomes["row2-typeof.ts#KT"]).toBe("refused:TSL-E218")
    for (const decl of ["row2-typeof.ts#before2", "row2-typeof.ts#after2"]) expect(base.outcomes[decl], decl).toBe("extracted:")
    expect(base.outcomes["row2-typeof.ts#After2"]).toBe("typeOnly:")
    const port = e218("row2-typeof.ts").filter((d) => d.line === 7)
    expect(port).toHaveLength(1)
    expect(port[0]!.message).toMatch(/: KT: /)
    expect(e218("row2-typeof.ts").map((d) => d.line)).toEqual([6, 7])
  })

  it("row 3: `class Tag extends Context.Service<Tag, 1e999>()(\"t\") {}` refuses the class TSL-E218 at it, naming it; the declarations before and after keep theirs", async () => {
    base = await extracted()
    expect(base.outcomes["row3-class.ts#Tag"]).toBe("refused:TSL-E218")
    for (const decl of ["row3-class.ts#before3", "row3-class.ts#after3"]) expect(base.outcomes[decl], decl).toBe("extracted:")
    for (const decl of ["row3-class.ts#Before3", "row3-class.ts#After3"]) expect(base.outcomes[decl], decl).toBe("typeOnly:")
    const [refusal, ...more] = e218("row3-class.ts")
    expect(more).toEqual([])
    expect(refusal?.line).toBe(10)
    expect(refusal?.message).toContain("in Tag")
  })

  it("control: `Context.Service<{ n: number }>(\"k\")` is still refused TSL-E403 and its neighbours extracted", async () => {
    base = await extracted()
    expect(base.outcomes["control.ts#KC"]).toBe("refused:TSL-E403")
    for (const decl of ["control.ts#beforeC", "control.ts#afterC"]) expect(base.outcomes[decl], decl).toBe("extracted:")
    expect(e218("control.ts")).toEqual([])
  })

  it("the exact outcome rows of the project: no declaration missing, none added, and only the culprits carry TSL-E218", async () => {
    base = await extracted()
    expect(base.outcomes).toEqual(EXPECTED)
    const withE218 = Object.entries(base.outcomes).filter(([, o]) => o.includes("TSL-E218")).map(([d]) => d)
    expect(withE218.sort()).toEqual([...CULPRITS].sort())
    // Every TSL-E218 diagnostic sits on a culprit's line: no innocent declaration was set aside and refused.
    expect(base.diagnostics.filter((d) => d.code === "TSL-E218").map((d) => `${d.file}:${d.line}`)).toEqual([
      "row1-const.ts:10",
      "row2-typeof.ts:6",
      "row2-typeof.ts:7",
      "row3-class.ts:10",
    ])
    expect(base.diagnostics.filter((d) => d.code === "TSL-E241")).toEqual([])
  })
})
