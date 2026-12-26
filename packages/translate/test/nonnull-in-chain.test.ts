import { pathToFileURL } from "node:url"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { translate } from "../src/translation.ts"
import { declarationLines, translateOne } from "./support/translate-one.ts"

/** T-BLT-33 (C03.40): pins what spec 016 (`NonNullExpression`) and spec 008 (`TSL-E500`) say, so the sentences cannot
 * go stale against `packages/translate/src/expr.ts`.
 *
 * 1. The non-null assertion `x!` is `assumeCast` with a recorded `nonNull` assumption in both positions. On a plain
 *    operand the Lean model unwraps it with `getDM` and FAILS on `none`. Inside an optional chain
 *    (`o?.a.find(f)!.toFixed()`) the chain's single `Option` absorbs it: a present chain whose member returns
 *    `undefined` is `none` (the whole expression is `undefined`) in Lean, where Node throws a `TypeError` on the next
 *    member access. The divergence is exactly the user's `nonNull` assumption being false.
 * 2. The four `TSL-E500` refusals of T-BLT-12 (a chain call on a tuple receiver; a chain call whose recorded type is not
 *    an option) and T-BLT-15 (an expression typed `Option (Option _)`; an element read over `(T | null)[]`), with the
 *    wording the spec quotes. `optional-chain-calls.test.ts` and `nested-option.test.ts` stay the homes of the behaviour.
 *
 * Non-spawning: the emitted text is read, and the fixture runs in this Node process for the value rows. */

/** The repository root (not `lean-probe.ts`'s `REPO`: importing that module would make this file a spawning one). */
const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/translate/test/fixtures/nonnull-in-chain"
const REL = `${DIR}/input.ts`

type Fn = (...xs: unknown[]) => unknown

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** The emitted Lean lines of the fixture function `name`. */
function emittedOf(mod: TsirModule, name: string): string {
  const translation = translate([mod])
  const outcome = translation.declarations.get(`v:${REL}#${name}`)!
  expect(outcome).toMatchObject({ status: "emitted" })
  const text = translation.files[translation.modules.get(REL)!.file]!
  return declarationLines(translation, outcome, text).join("\n")
}

/** Node's outcome of a call: its value, or the name of the error it throws. */
function node(fn: Fn, ...args: unknown[]): { readonly value: unknown } | { readonly threw: string } {
  try {
    return { value: fn(...args) }
  } catch (e) {
    return { threw: (e as Error).constructor.name }
  }
}

describe("the non-null assertion in an optional chain is absorbed by the chain; on a plain operand it fails the model (T-BLT-33)", () => {
  it("Node: the chain absent is `undefined`, a hit is the string, a miss throws a TypeError (in both positions)", async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    expect(node(exports.bangFind!, undefined, 3)).toEqual({ value: undefined })
    expect(node(exports.bangFind!, { a: [1, 5, 9] }, 3)).toEqual({ value: "5" })
    expect(node(exports.bangFind!, { a: [1] }, 3)).toEqual({ threw: "TypeError" })
    expect(node(exports.bangPlain!, [1, 5, 9], 3)).toEqual({ value: "5" })
    expect(node(exports.bangPlain!, [1], 3)).toEqual({ threw: "TypeError" })
  })

  it("both assertions are recorded `nonNull` assumptions (the user's, in the register)", async () => {
    const mod = await fixture()
    expect(mod.assumptions.filter((a) => a.k === "nonNull")).toHaveLength(2)
    expect(emittedOf(mod, "bangFind")).toMatch(/-- assumeCast a:nonNull\.\d+/)
    expect(emittedOf(mod, "bangPlain")).toMatch(/-- assumeCast a:nonNull\.\d+/)
  })

  it("in the chain: the assertion is between the two chain matches and nothing unwraps with `getDM` (Lean yields `undefined`)", async () => {
    // T-BLT-31: `find` on the chain's payload is the `Array.find` row (`TsLean.Array.findM`), no longer an external.
    const lean = emittedOf(await fixture(), "bangFind")
    expect(lean).toMatch(
      /let chain_(\d+) ← match [^\n]*\n\s+\| none => pure none\n\s+\| some v_\d+ => do\n\s+let res_\d+ ← TsLean\.Array\.findM [\s\S]*?\n\s+-- assumeCast a:nonNull\.\d+\n\s+let chain_\d+ ← match chain_\1 with\n\s+\| none => pure none\n\s+\| some v_(\d+) => do\n\s+let operand_(\d+) ← TsLean\.External\.kept v_\2 TsLean\.External\.whole\n\s+let res_\d+ ← TsLeanCorpus\.External\.ext_es_Number_prototype_toFixed_[0-9a-f]{8} operand_\3\n/,
    )
    expect(lean).not.toContain("getDM")
    expect(lean).not.toContain("failModel")
  })

  it("contrast, the plain operand: `getDM` with a model failure on `none`", async () => {
    const lean = emittedOf(await fixture(), "bangPlain")
    expect(lean).toMatch(/let nonNull_\d+ ← findM_\d+\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\n\s+-- assumeCast a:nonNull\.\d+/)
  })
})

const NUM = { k: "num" } as const satisfies TsirType
const option = (some: TsirType, none: "undef" | "null" = "undef"): TsirType => ({ k: "option", some, none }) as TsirType
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as TsirType
const TUPLE = { k: "tuple", elems: [NUM, NUM], readonly: false } as unknown as TsirType
const v = (name: string, type: TsirType): TsirExpr => ({ k: "var", ref: `l:${name}`, type }) as unknown as TsirExpr
const ONE = { k: "lit", value: 1, type: { k: "lit", value: 1 } } as unknown as TsirExpr
const POSITIVE = {
  k: "lambda",
  params: [{ id: "l:x", name: "x", type: option(NUM, "null") }],
  body: { k: "lit", value: true, type: { k: "bool" } },
  captures: [],
  type: { k: "fn", params: [option(NUM, "null")], result: { k: "bool" }, throws: null },
} as unknown as TsirExpr

/** The refusal of the probe function returning `expr` (hand-built TSIR: the front never records these shapes). */
function refusal(expr: TsirExpr, params: Readonly<Record<string, TsirType>>): { readonly code?: string; readonly detail?: string } {
  const { outcome } = translateOne({ expr }, { params })
  expect(outcome).toMatchObject({ status: "refused" })
  return outcome as { readonly code?: string; readonly detail?: string }
}

describe("the TSL-E500 refusals spec 008 lists for the chain lowering (T-BLT-12) and the one absent value (T-BLT-15)", () => {
  it("T-BLT-12: a method call through an optional chain whose receiver is a tuple", () => {
    const receiver = v("a", option(TUPLE))
    const ext = { k: "extCall", ext: "x:es/Array#prototype.slice", receiver, args: [], type: option(TUPLE) } as unknown as TsirExpr
    const lib = { k: "libCall", model: "lib:es/Array#prototype.slice", form: "Array.slice", receiver, args: [], type: option(TUPLE) } as unknown as TsirExpr
    expect(refusal(ext, { a: option(TUPLE) })).toMatchObject({ code: "TSL-E500", detail: expect.stringContaining("on a tuple receiver has no emission (a tuple is a product, not a list") })
    expect(refusal(lib, { a: option(TUPLE) })).toMatchObject({ code: "TSL-E500", detail: expect.stringContaining("on a tuple receiver has no emission (a tuple is a product, not a list") })
  })

  it("T-BLT-12: an optional-chain call whose recorded type is neither an option nor `undefined`", () => {
    const receiver = v("a", option(array(NUM)))
    const ext = { k: "extCall", ext: "x:es/Array#prototype.indexOf", receiver, args: [ONE], type: NUM } as unknown as TsirExpr
    const lib = { k: "libCall", model: "lib:es/Array#prototype.indexOf", form: "Array.indexOf:num", receiver, args: [ONE], type: NUM } as unknown as TsirExpr
    for (const call of [ext, lib]) {
      expect(refusal(call, { a: option(array(NUM)) })).toMatchObject({ code: "TSL-E500", detail: expect.stringMatching(/on an optional-chain receiver has a `num` result: the chain's value is `T \| undefined`/) })
    }
  })

  it("T-BLT-15: an expression whose type is an option of an option, `Option (Option _)`", () => {
    const read = { k: "index", arr: v("xs", array(NUM)), index: v("i", NUM), type: option(option(NUM)) } as unknown as TsirExpr
    expect(refusal(read, { xs: array(NUM), i: NUM })).toMatchObject({
      code: "TSL-E500",
      detail: "the `index` expression has a nested option type (`Option (Option _)`): `undefined` is one value in JavaScript, so the model has one absent value per type",
    })
  })

  it("T-BLT-15: an element read (`xs[i]`, `xs.at(i)`, `xs.find(f)`) of an array whose elements are `T | null`", () => {
    const xs = v("xs", array(option(NUM, "null")))
    const params = { xs: array(option(NUM, "null")), i: NUM }
    const reads: readonly (readonly [string, TsirExpr])[] = [
      ["an array index read", { k: "index", arr: xs, index: v("i", NUM), type: option(NUM) } as unknown as TsirExpr],
      ["the library call `lib:es/Array#prototype.at`", { k: "libCall", model: "lib:es/Array#prototype.at", form: "Array.at", receiver: xs, args: [v("i", NUM)], type: option(NUM) } as unknown as TsirExpr],
      ["the library call `lib:es/Array#prototype.find`", { k: "libCall", model: "lib:es/Array#prototype.find", form: "Array.find", receiver: xs, args: [POSITIVE], type: option(NUM) } as unknown as TsirExpr],
    ]
    for (const [construct, read] of reads) {
      expect(refusal(read, params)).toMatchObject({
        code: "TSL-E500",
        detail: `${construct} over an array whose elements are \`T | null\` has no emission: \`null\` and the absent \`undefined\` would become one value`,
      })
    }
  })
})
