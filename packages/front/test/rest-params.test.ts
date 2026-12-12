import { beforeEach, describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/rest-params"

/** An array-typed rest parameter (`...xs: number[]`) is ONE list parameter flagged `rest` (`tsir/0.6`, T-CHK-25, C09.24; it was
 * refused `TSL-E230` by T-CHK-21 because TSIR had no flag, C09.20). Three places used three conventions: the extracted function took one
 * list, the call sites passed several positionals, and the DRT runner called `target(...args)` with the sampled list as ONE element. One
 * convention now: a call packs its trailing arguments into the one list (`sum(1, 2, 3)` is `[1, 2, 3]`, `sum()` is `[]`, `sum(...ys)` is
 * `[...ys]`, `sum(1, ...ys)` is `[1, ...ys]`), in one place (`lowerRestArguments`); a rest lambda and a function type with a rest parameter carry the
 * flag too, so the translator adapts a rest function against a fixed-arity slot at the flow site (`etaRestFunction`) and DRT spreads the sampled list.
 * Still refused by kind: a tuple rest (its members are separate arguments of their own types, T-P0-67), an object-literal method, an IIFE.
 * A default value is lowered since T-P6-31. */
describe("array rest parameters are one flagged list parameter and calls pack their arguments (T-CHK-25)", () => {
  const load = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let names!: string[]
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
    names = program.modules.flatMap((m) => m.functions.map((f) => f.name))
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${DIR}/input.ts#${name}`)
  const fn = (name: string) => program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  const callOf = (name: string): TsirExpr | undefined => {
    const ret = fn(name)?.body.find((s) => s.k === "return")
    return ret?.k === "return" ? (ret.value ?? undefined) : undefined
  }
  /** The one argument of `sum(...)`: the packed list. */
  const packed = (name: string) => {
    const call = callOf(name)
    if (call?.k !== "call") throw new Error(`${name} does not return a call`)
    expect(call.args).toHaveLength(1)
    const list = call.args[0]
    if (list?.k !== "array") throw new Error(`${name}: the argument is not a packed list`)
    return list
  }

  it("the rest declaration is extracted with its last (only) parameter flagged rest, typed as the list", () => {
    expect(outcome("sum")?.status).toBe("extracted")
    expect(fn("sum")?.params).toMatchObject([{ name: "xs", type: { k: "array", elem: { k: "num" } }, rest: true }])
    expect(fn("ok")?.params.some((p) => p.rest === true)).toBe(false)
  })

  it("sum(1, 2, 3) packs the three arguments into one list", () => {
    expect(packed("callLiteral").items.map((i) => i.k)).toEqual(["item", "item", "item"])
  })

  it("sum() packs the empty list", () => {
    expect(packed("callEmpty").items).toEqual([])
  })

  it("sum(...ys) packs the spread of ys, and sum(1, ...ys) the item then the spread", () => {
    expect(packed("callSpread").items.map((i) => i.k)).toEqual(["spread"])
    expect(packed("callMixed").items.map((i) => i.k)).toEqual(["item", "spread"])
  })

  it("a rest-typed function parameter carries the flag on its function type, and its call packs", () => {
    expect(outcome("fnParam")?.status).toBe("extracted")
    expect(fn("fnParam")?.params[0]?.type).toMatchObject({ k: "fn", rest: true, params: [{ k: "array" }] })
    const call = callOf("fnParam")
    expect(call?.k === "call" && call.args.length === 1 && call.args[0]?.k === "array").toBe(true)
  })

  it("a rest lambda is a closure of one flagged list parameter", () => {
    expect(outcome("lambdaRest")?.status).toBe("extracted")
    expect(outcome("passLambda")?.status).toBe("extracted")
    const call = callOf("passLambda")
    const lambda = call?.k === "call" ? call.args[0] : undefined
    expect(lambda?.k === "lambda" && lambda.params[0]?.rest === true && lambda.type.k === "fn" && lambda.type.rest === true).toBe(true)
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
  ] as const) {
    it(`a rest lambda ${shape} is extracted`, () => {
      expect(outcome(name)?.status).toBe("extracted")
      expect(names).toContain(name)
    })
  }

  it("what stays refused is refused by its own kind: a tuple rest, an object-literal method, an IIFE", () => {
    expect(outcome("tupleRest")?.codes).toEqual(["TSL-E230"])
    expect(program.diagnostics.some((d) => d.message.includes("tuple-typed rest parameter `...pair`"))).toBe(true)
    // T-P6-31: a default value is lowered (a `T | undefined` parameter and `f' ?? <rest lambda>` in the body).
    expect(outcome("defaultRest")?.status).toBe("extracted")
    expect(outcome("objMethodRest")?.status).toBe("refused")
    expect(outcome("iifeRest")?.status).toBe("refused")
    expect(names).not.toContain("tupleRest")
  })

  it("no TSL-E230 'array-typed rest parameter' refusal is left (the lifted refusal)", () => {
    expect(program.diagnostics.some((d) => d.message.includes("array-typed rest parameter"))).toBe(false)
  })

  it("a function-typed parameter that never sees a rest value, and a sibling, are extracted", () => {
    expect(outcome("apply2")?.status).toBe("extracted")
    expect(outcome("ok")?.status).toBe("extracted")
  })

  it("bind, call and apply of a rest function are refused by kind (TSL-E313: the IR carries no function value to invoke), never lowered as a different call", () => {
    for (const name of ["bindRest", "callRest", "applyRestMethod"]) {
      expect(outcome(name)?.status, name).toBe("refused")
      expect(outcome(name)?.codes, name).toEqual(["TSL-E313"])
      expect(names).not.toContain(name)
    }
    expect(outcome("sum2")?.status).toBe("extracted")
  })
})
