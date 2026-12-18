import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P0-37: a type that admits both `null` and `undefined` was refused (TSL-E123): an option with ONE absent value
 * would identify them, and `null === undefined` is false (ECMA-262 §7.2.14). T-P6-56 lowers it to the option whose
 * `none` is `both` (Lean `TsLean.Nilable`, which keeps the two nils apart); TSL-E123 stays for an optional field that
 * also admits `null` and for a nil beneath the option's nils. The fixture is shared with the translator's real-Lean
 * test, which covers the single-absent forms and the translator's refusals over the two nils. */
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

describe("T | null | undefined is the option of both nils, never conflated (T-P0-37, T-P6-56)", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number] | undefined
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(TSCONFIG, repositoryRoot()))
    module = program.modules.find((m) => m.path === REL)
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)

  for (const [name, position] of BOTH) {
    // An optional field that also admits `null` keeps TSL-E123 (the key's absence and the two nils); every other
    // position is the option whose `none` is `both` since T-P6-56 (the translator refuses what it cannot emit, TSL-E500).
    const stays = name === "bothOptField"
    it(stays ? `still refuses ${name} (${position}) with TSL-E123` : `extracts ${name} (${position}) at the option of both nils (T-P6-56)`, () => {
      if (stays) {
        expect(outcome(name)?.status).toBe("refused")
        expect(outcome(name)?.codes).toContain("TSL-E123")
        expect(module?.functions.find((f) => f.name === name)).toBeUndefined()
      } else {
        expect(outcome(name)?.status).toBe("extracted")
        expect(JSON.stringify(module?.functions.find((f) => f.name === name))).toContain('"none":"both"')
      }
    })
  }

  it("lowers a default parameter value (T-P6-31), and one whose type admits null as `x' === undefined ? d : x'` (T-P6-56)", () => {
    // `f(undefined)` and `f()` select the default in JavaScript, `f(null)` does not. T-P0-37 refused every default
    // (TSL-E230: the initializer was dropped); T-P6-31 lowers it as a `T | undefined` parameter and `x' ?? e` in the body.
    // A parameter that admits `null` is `T | null | undefined` at the call (T-P6-56): the option of both nils.
    for (const name of ["defaultParam", "lambdaDefault", "nullDefault", "bothDefault", "callNullDefault"]) expect(outcome(name)?.status, name).toBe("extracted")
    const nullDefault = module?.functions.find((f) => f.name === "nullDefault")
    expect(nullDefault?.params[0]?.type).toMatchObject({ k: "option", none: "both" })
    expect(nullDefault?.body[0]).toMatchObject({ k: "let", init: { k: "cond", test: { k: "eq" } } })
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

  it("names the optional field in the message, with the hint", () => {
    const field = program.diagnostics.find((d) => d.code === "TSL-E123" && d.message.includes("optional field `x` also admits null"))
    expect(field).toBeDefined()
    expect(field?.hint).toContain("`T | undefined` or `T | null`")
    expect(field?.span.file).toBe(REL)
    // A written `number | null | undefined` is no longer a TSL-E123 (T-P6-56).
    expect(program.diagnostics.some((d) => d.code === "TSL-E123" && d.message.includes("number | null | undefined"))).toBe(false)
  })

  it("keeps every single-absent form extractable (negative controls)", () => {
    const controls = outcomes.filter((o) => (o.decl as string).startsWith(`v:${REL}#`) && !BOTH.some(([name]) => o.decl === `v:${REL}#${name}`) && !DEFAULTS.some((name) => o.decl === `v:${REL}#${name}`) && !NESTED.some((name) => o.decl === `v:${REL}#${name}`))
    expect(controls.length).toBeGreaterThan(30)
    expect(controls.filter((o) => o.status !== "extracted").map((o) => o.decl)).toEqual([])
    for (const name of ["nullIsNull", "undefIsUndef", "nullEqUndef", "recNull", "recOpt", "nullChain", "voidUndef", "optParam"]) {
      expect(outcome(name)?.status, name).toBe("extracted")
    }
  })

  it("produces the option whose none is both only for a type that holds both nils (T-P6-56)", () => {
    expect(module?.functions.find((f) => f.name === "bothUndef")?.params[0]?.type).toMatchObject({ k: "option", none: "both" })
    for (const name of ["nullIsNull", "undefIsUndef", "nullEqUndef", "recNull", "recOpt", "nullChain", "voidUndef", "optParam"]) {
      expect(JSON.stringify(module?.functions.find((f) => f.name === name)), name).not.toContain('"both"')
    }
  })
})
