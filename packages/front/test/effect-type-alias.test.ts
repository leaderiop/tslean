import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { extractTypeValid, type ExtractResult } from "../src/extract.ts"

/** T-P6-237: an alias of a type of `effect` is that type.
 *
 * Two rules decide it. A name at a type node stands for the whole type the node names, never for a part of it: a channel was
 * mapped at the node of the whole, and took the alias (`Effect<Effect<string>>`). And a `Result` or an `Option` is known by its
 * members: the checker gives `type OS = Option.Option<string>` the alias `OS`, so `effect`'s own name is not on the type. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/effect-type-alias"
let fixture: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (fixture ??= extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO }))

const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const NEVER: TsirType = { k: "lib", model: "lib:ts/never#type", args: [] }
const effect = (a: TsirType, e: TsirType = NEVER): TsirType => ({ k: "lib", model: "pkg:effect/Effect#Effect", args: [a, e, NEVER] })
const resultOf = (a: TsirType, e: TsirType): TsirType => ({ k: "lib", model: "pkg:effect/Result#Result", args: [a, e] })
const optionOf = (a: TsirType): TsirType => ({ k: "lib", model: "pkg:effect/Option#Option", args: [a] })
const beside = (some: TsirType, none: "undef" | "null"): TsirType => ({ k: "option", some, none })
const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
const NESTED = effect(optionOf(STR), resultOf(STR, NUM))

/** The parameters and the result of each function; `undefined` for a parameter whose type is checked apart. */
const TYPES: readonly (readonly [string, readonly (TsirType | undefined)[], TsirType])[] = [
  ["result", [STR], effect(STR)],
  ["full", [STR], effect(STR)],
  ["withError", [NUM], effect(NUM, STR)],
  ["parameter", [effect(STR)], effect(STR)],
  ["local", [STR], effect(STR)],
  ["again", [STR], effect(STR)],
  ["generic", [NUM], effect(NUM, STR)],
  ["ofNum", [NUM], effect(NUM)],
  ["far", [STR], effect(STR)],
  ["field", [undefined], effect(STR)],
  ["optionField", [undefined], optionOf(STR)],
  ["mayField", [undefined], beside(optionOf(STR), "undef")],
  ["nested", [NESTED], NESTED],
  ["resultValue", [resultOf(STR, NUM)], resultOf(STR, NUM)],
  ["optionValue", [optionOf(STR)], optionOf(STR)],
  ["genericOption", [optionOf(NUM)], optionOf(NUM)],
  ["members", [optionOf(STR)], optionOf(STR)],
  ["present", [optionOf(STR)], optionOf(STR)],
  ["list", [list(optionOf(STR))], list(optionOf(STR))],
  ["callback", [undefined, effect(STR)], effect(STR)],
  ["ofOption", [effect(STR)], effect(optionOf(STR))],
  ["optional", [beside(optionOf(STR), "undef")], BOOL],
  ["nilable", [beside(optionOf(STR), "undef")], BOOL],
  ["nilAlias", [beside(optionOf(STR), "undef")], BOOL],
  ["nullAlias", [beside(resultOf(STR, NUM), "null")], BOOL],
  ["inPlace", [beside(optionOf(STR), "undef")], BOOL],
  ["promised", [STR], STR],
  // `<Num>(x: Num): Num` beside `type Num = number`, at `string`.
  ["shadow__str", [STR], STR],
]

describe("T-P6-237 an alias of a type of `effect`", () => {
  it.each(TYPES)("%s: every place has the type the alias names", async (name, params, result) => {
    const { program } = await extracted()
    const fn = program.modules.flatMap((m) => m.functions).find((f) => f.id === `v:${DIR}/input.ts#${name}`)
    expect(fn, name).toBeDefined()
    expect(fn!.result).toEqual(result)
    expect(fn!.params.map((p, i) => (params[i] === undefined ? undefined : p.type))).toEqual(params)
  })

  it("the fields of a record and the parameters of a function type", async () => {
    const { program } = await extracted()
    const input = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    const callback = input.functions.find((f) => f.id.endsWith("#callback"))!.params[0]!.type
    expect(callback).toMatchObject({ k: "fn", params: [effect(STR)], result: effect(STR) })
    const record = input.types.find((t) => t.k === "record" && t.fields.some((f) => f.name === "run"))
    expect(record?.k === "record" ? Object.fromEntries(record.fields.map((f) => [f.name, f.type])) : undefined).toEqual({ run: effect(STR), opt: optionOf(STR), may: optionOf(STR) })
  })

  it("no union is declared for an alias of `Option` or `Result`", async () => {
    const { program } = await extracted()
    const input = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    expect(input.types.filter((t) => t.k === "union").map((t) => t.id)).toEqual([`t:${DIR}/input.ts#UA`])
  })

  it("a union with members of `effect` that is no `Option` and no `Result` stays refused", async () => {
    const { outcomes } = await extracted()
    const codes = (name: string) => outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#${name}`)
    expect(codes("mixed")).toMatchObject({ status: "refused", codes: ["TSL-E401"] })
    expect(codes("mixedResult")).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
    expect(codes("beside")).toMatchObject({ status: "refused", codes: ["TSL-E401"] })
    expect(codes("half")).toMatchObject({ status: "refused", codes: ["TSL-E401"] })
    expect(codes("two")).toMatchObject({ status: "refused", codes: ["TSL-E103"] })
    // `Exit` is a union of a `Success` and a `Failure` of `effect`, and no `Result`.
    expect(codes("ended")).toMatchObject({ status: "refused", codes: ["TSL-E401"] })
  })

  it("a channel with no model is refused as what it is", async () => {
    const { outcomes } = await extracted()
    for (const decl of ["t:OfSymbol", "v:ofSymbol", "t:FailsWithSymbol", "v:failsWithSymbol"]) {
      const [space, name] = decl.split(":")
      expect(outcomes.find((o) => o.decl === `${space}:${DIR}/refused.ts#${name}`), decl).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
    }
  })

  it("where an alias that is a member of a union is named, its type is the variant, as at a value (T-P6-208)", async () => {
    const { program } = await extracted()
    const input = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    const result = input.functions.find((f) => f.id.endsWith("#cast"))!.result
    expect(result).toEqual({ k: "ref", decl: `t:${DIR}/input.ts#UAA` })
    expect(input.types.filter((t) => t.k === "record" && t.fields.some((f) => f.name === "_tag")).map((t) => t.name)).toEqual(["S"])
  })
})
