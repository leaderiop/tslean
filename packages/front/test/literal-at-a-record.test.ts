import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-185: an object literal at a string-keyed plain object lowers to `Object.fromEntries:record` over its pairs, and what
 * holds it takes the type its position demands; a literal the checker types by itself stays a record. The fixture is the
 * translator's, whose test runs every function in Node and in Lean. */

const REPO = new URL("../../..", import.meta.url).pathname.replace(/\/$/, "")
const DIR = "packages/translate/test/fixtures/literal-at-a-record"

const extracted = memoInTests(async () => {
  const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const mod = program.modules.find((m) => m.path === `${DIR}/input.ts`) as TsirModule
  const fn = (name: string): TsirFunction => mod.functions.find((f) => f.name === name)!
  const returned = (name: string): TsirExpr => (fn(name).body.find((s) => s.k === "return") as Extract<TsirStmt, { readonly k: "return" }>).value!
  const typeId = (name: string): string => mod.types.find((t) => t.name === name)!.id
  /** The literals below a function's body: how many are maps, and how many records. */
  const literals = (name: string): { readonly maps: number; readonly records: number } => {
    let [maps, records] = [0, 0]
    walkStmts(fn(name).body, {
      expr: (e) => {
        if (e.k === "libCall" && e.form === "Object.fromEntries:record") maps += 1
        if (e.k === "object") records += 1
      },
    })
    return { maps, records }
  }
  return { fn, returned, typeId, literals }
})

const NUMS: TsirType = { k: "map", key: { k: "str" }, value: { k: "num" }, plain: true }

describe("an object literal at a string-keyed plain object is the map of its entries (T-P6-185)", () => {
  it("the literal is `Object.fromEntries` of its pairs in source order, typed as the plain object", { timeout: 120000 }, async () => {
    const call = (await extracted()).returned("order") as Extract<TsirExpr, { readonly k: "libCall" }>
    expect(call).toMatchObject({ k: "libCall", model: "lib:es/Object#fromEntries", form: "Object.fromEntries:record", receiver: null, type: NUMS })
    const pairs = call.args[0] as Extract<TsirExpr, { readonly k: "array" }>
    expect(pairs.type).toEqual({ k: "array", elem: { k: "tuple", elems: [{ k: "str" }, { k: "num" }], readonly: false }, readonly: false })
    const keys = pairs.items.map((item) => ((item.value as Extract<TsirExpr, { readonly k: "array" }>).items[0]!.value as Extract<TsirExpr, { readonly k: "lit" }>).value)
    expect(keys).toEqual(["b", "2", "a", "10", "01", "1"])
  })

  it("the holder of such a literal has the type its position demands", { timeout: 120000 }, async () => {
    const x = await extracted()
    for (const name of ["field", "fieldEmpty", "castNested"]) {
      const value = x.returned(name)
      expect(value.k === "assumeCast" ? value.arg : value, name).toMatchObject({ k: "object", decl: x.typeId("Holder") })
    }
    expect(x.returned("elementOne").type).toMatchObject({ k: "array", elem: NUMS })
    expect(x.returned("tuple").type).toMatchObject({ k: "tuple", elems: [NUMS, { k: "num" }] })
    expect(x.returned("sameBranches").type).toEqual(NUMS)
    expect(x.returned("spreadHolder")).toMatchObject({ k: "spreadUpdate", type: { k: "ref", decl: x.typeId("Holder") } })
    for (const name of ["lambda", "lambdaBlock"]) expect((x.fn(name).body[0] as Extract<TsirStmt, { readonly k: "let" }>).init!.type, name).toMatchObject({ k: "fn", result: NUMS })
    // The checker's type of these has no TSIR type: the parameters are the lowered ones.
    const fnType = (name: string): TsirType => (x.fn(name).body[0] as Extract<TsirStmt, { readonly k: "let" }>).init!.type
    for (const name of ["lambdaKeys", "lambdaEmpty", "lambdaReturns", "lambdaFunction", "lambdaFewer", "lambdaAnnotated"]) expect(fnType(name), name).toEqual({ k: "fn", params: [{ k: "num" }], result: NUMS, throws: null })
    expect(fnType("lambdaRest")).toEqual({ k: "fn", params: [{ k: "array", elem: { k: "num" }, readonly: false }], result: NUMS, throws: null, rest: true })
    expect(fnType("lambdaDefault")).toEqual({ k: "fn", params: [{ k: "option", some: { k: "num" }, none: "undef" }], result: NUMS, throws: null })
  })

  it("a literal below a `satisfies` or an `as const`, or at a type parameter, stays a record", { timeout: 120000 }, async () => {
    const x = await extracted()
    const kept = { keptSatisfies: 1, keptNested: 2, keptConst: 1, keptLambda: 2, keptBlock: 2, keptGeneric: 1, keptGenericNested: 2, closed: 1, keptList: 1, keptBranch: 2, keptSpread: 2, keptSpreadList: 1, keptOr: 1, keptFunction: 2 }
    for (const [name, records] of Object.entries(kept)) expect(x.literals(name), name).toEqual({ maps: 0, records })
    expect(x.literals("satisfied")).toEqual({ maps: 1, records: 0 })
  })
})
