import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P0-37: a type that admits both `null` and `undefined` is refused (TSL-E123).
 * The option carries ONE absent value; `null === undefined` is false
 * (ECMA-262 §7.2.14), so identifying them made `a === undefined` true for
 * `null` and `none === none` true across the two. The fixture is shared with
 * the translator's real-Lean test, which covers the single-absent forms. */
const TSCONFIG = "packages/translate/test/fixtures/null-undef/tsconfig.json"
const REL = "packages/translate/test/fixtures/null-undef/input.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const BOTH = [
  ["bothUndef", "parameter"],
  ["bothNull", "parameter"],
  ["bothEq", "two parameters"],
  ["strBothEq", "string parameters"],
  ["boolBothEq", "boolean parameters"],
  ["bothRet", "return position"],
  ["bothOptParam", "optional parameter `a?: T | null`"],
  ["bothLocal", "local declaration"],
  ["bothCoalesce", "`??` operand"],
  ["bothTypeof", "`typeof` operand"],
  ["bothField", "record field type"],
  ["bothOptField", "optional record field `x?: T | null`"],
  ["bothArray", "array element"],
  ["bothInfer", "inferred from a cast"],
  ["aliasBoth", "named alias"],
  ["mapGetNull", "`Map<K, T | null>.get`"],
  ["idxNull", "`(T | null)[]` index read"],
  ["chainBoth", "optional chain over a nullable field"],
  ["nested", "optional chain result"],
] as const

const DEFAULTS = ["defaultParam", "nullDefault", "bothDefault", "callNullDefault", "lambdaDefault"]

const NESTED = ["nestU__opt(num,null)", "nestU__null", "nestN__opt(num,undef)", "nestN__undef", "callNestU", "callNestUNull", "callNestN", "voidNull", "voidNullRet"]

describe("T | null | undefined is refused, never conflated (T-P0-37)", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number] | undefined
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(TSCONFIG, repositoryRoot()))
    module = program.modules.find((m) => m.path === REL)
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)

  for (const [name, position] of BOTH) {
    it(`refuses ${name} (${position}) with TSL-E123`, () => {
      expect(outcome(name)?.status).toBe("refused")
      expect(outcome(name)?.codes).toContain("TSL-E123")
      expect(module?.functions.find((f) => f.name === name)).toBeUndefined()
    })
  }

  it("lowers a default parameter value (T-P6-31), and refuses one whose type admits null (`T | null | undefined` at the call, TSL-E123)", () => {
    // `f(undefined)` and `f()` select the default in JavaScript, `f(null)` does not. T-P0-37 refused every default
    // (TSL-E230: the initializer was dropped); T-P6-31 lowers it as a `T | undefined` parameter and `x' ?? e` in the body.
    // A parameter that admits `null` is `T | null | undefined` at the call: one absent value cannot carry both.
    for (const name of ["defaultParam", "lambdaDefault"]) expect(outcome(name)?.status, name).toBe("extracted")
    for (const name of ["nullDefault", "bothDefault"]) {
      expect(outcome(name)?.status, name).toBe("refused")
      expect(outcome(name)?.codes, name).toEqual(["TSL-E123"])
    }
    // A caller of a refused declaration is refused with the dependency's code named (TSL-E217).
    expect(outcome("callNullDefault")?.codes).toEqual(["TSL-E217"])
    expect(program.diagnostics.some((d) => d.code === "TSL-E230" && d.message.includes("has a default value"))).toBe(false)
  })

  it("refuses a type parameter instantiated with an absent-able type (nested absent values, TSL-E123)", () => {
    // `nestU<number | null>(null)` was passed as the outer `none`: `=== undefined` answered true (JS: false).
    for (const name of ["callNestU", "callNestUNull", "callNestN", "voidNull", "voidNullRet"]) {
      expect(outcome(name)?.status, name).toBe("refused")
    }
    const nested = program.diagnostics.filter((d) => d.code === "TSL-E123" && d.message.includes("an instantiated type parameter"))
    expect(nested.length).toBeGreaterThanOrEqual(3)
    expect(program.diagnostics.some((d) => d.code === "TSL-E123" && d.message.includes("`void` itself admits undefined beneath the `null` absent value"))).toBe(true)
    // Same-kind nests are one absent value: exact.
    for (const name of ["callNestOk", "callNestOkUndef"]) expect(outcome(name)?.status, name).toBe("extracted")
  })

  it("names both alternatives in the message and the hint", () => {
    const hit = program.diagnostics.find((d) => d.code === "TSL-E123" && d.message.includes("number | null | undefined"))
    expect(hit).toBeDefined()
    expect(hit?.hint).toContain("`T | undefined` or `T | null`")
    expect(hit?.span.file).toBe(REL)
    const field = program.diagnostics.find((d) => d.code === "TSL-E123" && d.message.includes("optional field `x` also admits null"))
    expect(field).toBeDefined()
  })

  it("keeps every single-absent form extractable (negative controls)", () => {
    const controls = outcomes.filter((o) => (o.decl as string).startsWith(`v:${REL}#`) && !BOTH.some(([name]) => o.decl === `v:${REL}#${name}`) && !DEFAULTS.some((name) => o.decl === `v:${REL}#${name}`) && !NESTED.some((name) => o.decl === `v:${REL}#${name}`))
    expect(controls.length).toBeGreaterThan(30)
    expect(controls.filter((o) => o.status !== "extracted").map((o) => o.decl)).toEqual([])
    for (const name of ["nullIsNull", "undefIsUndef", "nullEqUndef", "recNull", "recOpt", "nullChain", "voidUndef", "optParam"]) {
      expect(outcome(name)?.status, name).toBe("extracted")
    }
  })

  it("never produces an option whose none is both", () => {
    expect(JSON.stringify(program)).not.toContain('"both"')
  })
})
