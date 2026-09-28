import { describe, expect, it } from "vitest"
import { analyzeExactness } from "../src/ownership/exact.ts"
import { extractProgram } from "../src/extract.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const EXACT_TSCONFIG = "packages/front/test/fixtures/ownership-exact/tsconfig.json"

async function analyzed(options?: Parameters<typeof analyzeExactness>[1]) {
  const { program } = await extractProgram(EXACT_TSCONFIG, { repoRoot: repositoryRoot() })
  return { program, analysis: analyzeExactness(program, options) }
}

function fnId(program: Awaited<ReturnType<typeof analyzed>>["program"], name: string): `v:${string}#${string}` {
  const fn = program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (fn === undefined) throw new Error(`fixture function ${name} not extracted`)
  return fn.id
}

describe("exactness analysis (T-P3-04)", () => {
  it("accepts reflection on literal-built values and their aliases", async () => {
    const { program, analysis } = await analyzed()
    const literal = fnId(program, "keysOfLiteral")
    expect(analysis.violations.filter((v) => v.decl === literal)).toEqual([])
    expect(analysis.exactLocalsByFn.get(literal)).toContain("l:p")

    // An alias of an exact value carries the origin.
    const alias = fnId(program, "keysOfAlias")
    expect(analysis.violations.filter((v) => v.decl === alias)).toEqual([])
    expect(analysis.exactLocalsByFn.get(alias)).toContain("l:alias")
  })

  it("accepts spread construction over an exact base and reflects on the result", async () => {
    const { program, analysis } = await analyzed()
    const spread = fnId(program, "keysOfSpread")
    expect(analysis.violations.filter((v) => v.decl === spread)).toEqual([])
    expect(analysis.exactLocalsByFn.get(spread)).toContain("l:shifted")
  })

  it("refuses reflection on a parameter with TSL-E305", async () => {
    // Structural typing lets a subtype with extra fields flow into the
    // parameter: its runtime key set is not provably the static type.
    const { program, analysis } = await analyzed()
    const param = fnId(program, "keysOfParam")
    expect(analysis.violations.map((v) => [v.decl === param, v.code])).toContainEqual([
      true,
      "TSL-E305",
    ])
  })

  it("refuses the spread-over-parameter pitfall with TSL-E305", async () => {
    // `{ ...p, x: 3 }` reflects over p's runtime keys (spec 007 §6).
    const { program, analysis } = await analyzed()
    const spread = fnId(program, "spreadOfParam")
    expect(analysis.violations.map((v) => [v.decl === spread, v.code])).toContainEqual([
      true,
      "TSL-E305",
    ])
  })

  it("checks every source of a multi-spread literal (T-P0-25)", async () => {
    const { program, analysis } = await analyzed()
    const merge = fnId(program, "keysOfMerge")
    expect(analysis.violations.filter((v) => v.decl === merge)).toEqual([])
    expect(analysis.exactLocalsByFn.get(merge)).toContain("l:merged")
    const params = fnId(program, "mergeOfParams")
    const refs = analysis.violations.filter((v) => v.decl === params && v.code === "TSL-E305")
    expect(refs.length).toBeGreaterThan(0)
  })

  it("refuses JSON.stringify on a parameter with TSL-E305", async () => {
    const { program, analysis } = await analyzed()
    const stringify = fnId(program, "stringifyParam")
    expect(analysis.violations.map((v) => [v.decl === stringify, v.code])).toContainEqual([
      true,
      "TSL-E305",
    ])
  })

  it("refuses reflection on a call result with TSL-E305", async () => {
    // A call result is an unknown origin in v0 (P5-07 owns the
    // schema-validated lane).
    const { program, analysis } = await analyzed()
    const call = fnId(program, "keysOfCallResult")
    expect(analysis.violations.map((v) => [v.decl === call, v.code])).toContainEqual([
      true,
      "TSL-E305",
    ])
  })

  it("accepts a declared exact boundary as an ASSUMED exactness, not a refusal", async () => {
    // The `//@ exact p` annotation, passed via the analysis options until
    // the annotation scanner lands (T-P3-08).
    const { program } = await extractProgram(EXACT_TSCONFIG, { repoRoot: repositoryRoot() })
    const exact = fnId(program, "keysOfExactParam")
    const analysis = analyzeExactness(program, {
      exactParamNames: new Map([[exact, ["p"]]]),
    })
    expect(analysis.violations.filter((v) => v.decl === exact)).toEqual([])
    const assumed = analysis.assumptions.filter((a) => a.decl === exact)
    expect(assumed.length).toBe(1)
    expect(assumed[0]?.note).toContain("ASSUMED exact")
  })

  it("classifies exactness deterministically", async () => {
    const first = await analyzed()
    const second = await analyzed()
    expect(JSON.stringify(first.analysis.exactLocalsByFn)).toBe(
      JSON.stringify(second.analysis.exactLocalsByFn),
    )
    expect(JSON.stringify(first.analysis.violations)).toBe(
      JSON.stringify(second.analysis.violations),
    )
  })
})
