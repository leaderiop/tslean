import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"

/** T-P6-56: a type that holds both `null` and `undefined` beside a present member (`x?: T | null`, `T | null |
 * undefined`) maps to the option whose `none` is `both`, where `TSL-E123` refused it before. A parameter with a default
 * value of such a type tests `undefined` alone (`null` never selects the default). What stays `TSL-E123`: an optional
 * field that also admits `null`, and a nil beneath the option's nils (an instantiated type parameter). */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/null-and-undefined-option"
const num: TsirType = { k: "num" }
const both = (some: TsirType): TsirType => ({ k: "option", some, none: "both" })

async function extracted() {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const mod = (file: string): TsirModule => program.modules.find((m) => m.path === `${DIR}/${file}`) as TsirModule
  const fn = (file: string, name: string) => mod(file).functions.find((f) => f.name === name)!
  const status = (file: string, name: string) => outcomes.find((o) => o.decl === `v:${DIR}/${file}#${name}`) as { status: string; codes?: readonly string[] } | undefined
  return { fn, status, outcomes }
}

describe("`T | null | undefined` is the option whose `none` is `both` (T-P6-56)", () => {
  it("an optional parameter `x?: T | null`, an alias of `T | null` made optional and a written `T | null | undefined` map to it", async () => {
    const { fn } = await extracted()
    expect(fn("input.ts", "isUndef").params[0]!.type).toEqual(both(num))
    expect(fn("input.ts", "branch").params[0]!.type).toEqual(both(num))
    expect(fn("input.ts", "orName").params[0]!.type).toEqual(both({ k: "str" }))
    expect(fn("input.ts", "pick").result).toEqual(both(num))
    expect(fn("input.ts", "boxN").params[0]!.type).toMatchObject({ k: "option", none: "both", some: { k: "ref" } })
  })

  it("every declaration of the probe module is extracted", async () => {
    const { outcomes } = await extracted()
    const mine = outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/input.ts#`))
    expect(mine.length).toBeGreaterThan(30)
    for (const o of mine) expect({ decl: o.decl, status: o.status }).toEqual({ decl: o.decl, status: "extracted" })
  })

  it("a defaulted `x: T | null = d` binds `x' === undefined ? d : x'` at `T | null`, never `x' ?? d`", async () => {
    const { fn } = await extracted()
    const f = fn("input.ts", "withDefault")
    expect(f.params[0]!.type).toEqual(both(num))
    const head = f.body[0] as { k: string; type: TsirType; init: TsirExpr }
    expect(head.k).toBe("let")
    expect(head.type).toEqual({ k: "option", some: num, none: "null" })
    const init = head.init as Extract<TsirExpr, { k: "cond" }>
    expect(init.k).toBe("cond")
    expect(init.test).toMatchObject({ k: "eq", negate: false, l: { k: "var", ref: "l:x'" }, r: { k: "libConst", model: "lib:es/undefined#value" } })
    expect(init.then).toMatchObject({ k: "lit", value: 5 })
    expect(init.else).toMatchObject({ k: "var", ref: "l:x'", type: { k: "option", some: num, none: "null" } })
  })

  it("a defaulted `T | undefined` parameter keeps `x' ?? d` (T-P6-31)", async () => {
    const { program } = await extractTypeValid("packages/front/test/fixtures/default-parameter-values/tsconfig.json", { repoRoot: REPO })
    const inc = program.modules.flatMap((m) => m.functions).find((f) => f.name === "inc")!
    expect((inc.body[0] as { init: TsirExpr }).init).toMatchObject({ k: "logic", op: "nullish" })
  })

  it("still TSL-E123: an optional field that admits null, and a nil beneath the option's nils", async () => {
    const { status, outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === `t:${DIR}/still-refused.ts#Opt`)).toMatchObject({ status: "refused", codes: ["TSL-E123"] })
    expect(status("still-refused.ts", "readOpt")).toMatchObject({ status: "refused", codes: ["TSL-E123"] })
    expect(status("still-refused.ts", "idU__opt(num,null)")).toMatchObject({ status: "refused", codes: ["TSL-E123"] })
  })

  it("an optional call of a callee that may be either nil is refused TSL-E214 (no call emission)", async () => {
    const { status } = await extracted()
    expect(status("still-refused.ts", "callIt")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
  })
})
