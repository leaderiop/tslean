import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-287: an object literal that spreads one of two literals (`{ a: 1, ...(x ? { b: x } : { b: false }) }`) is one merge at the
 * record its place demands, or, where the side taken gives the tag of a union, the conditional of the two variants. The checker
 * gives it a union with a member for each side. The fixture is the translator's, whose test runs every function of `input.ts`
 * in Node and in Lean. */

const REPO = new URL("../../..", import.meta.url).pathname.replace(/\/$/, "")
const DIR = "packages/translate/test/fixtures/conditional-spread-of-literals"

const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const mod = program.modules.find((m) => m.path === `${DIR}/input.ts`) as TsirModule
  const body = (name: string): readonly TsirStmt[] => mod.functions.find((f) => f.name === name)!.body
  const returned = (name: string): TsirExpr => (body(name).find((s) => s.k === "return") as Extract<TsirStmt, { readonly k: "return" }>).value!
  const nameOf = (value: TsirExpr): string => (value.type.k === "ref" ? mod.types.find((t) => t.id === (value.type as { readonly decl: string }).decl)!.name.split("-")[0]! : value.type.k)
  /** The nodes a value is built by: a conditional with its arms, or the kind and the type of a literal. */
  const shape = (value: TsirExpr): unknown => (value.k === "cond" ? { [nameOf(value)]: [shape(value.then), shape(value.else)] } : `${value.k} ${nameOf(value)}`)
  const refused = outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/refused.ts#`)).map((o) => [o.decl.split("#")[1]!, o.codes.join()] as const)
  return { mod, body, returned, shape, refused: Object.fromEntries(refused), reasons: program.diagnostics.map((d) => d.message) }
})

const BESIDE = ["mayFailFirst", "mayFailInList", "mayFailInRecord", "mayFailInSpread", "mayFailInTest", "mayFailInThen", "mayFailInElse", "tagClosure", "tagFunction", "tagAssumed", "tagOrder"]
const AB = ["spreadMerge VA", "spreadMerge VB"]

describe("an object literal that spreads one of two literals (T-P6-287)", () => {
  it.each<readonly [string, unknown]>([
    ["returned", "spreadMerge RecordAB"],
    ["overridden", "spreadMerge RecordAB"],
    ["toOptional", "spreadMerge RecordAB"],
    ["toWide", "spreadMerge RecordABC"],
    ["toNil", "spreadMerge RecordAB"],
    ["toKinds", "spreadMerge RecordAB"],
    ["overBase", "spreadMerge RecordAB"],
    ["nested", "spreadMerge RecordAB"],
    ["twice", "spreadMerge RecordABC"],
    // A property that may fail stays before the test.
    ["mayFail", "spreadMerge RecordAB"],
    // The tag is the same on both sides, or is written after them.
    ["tagFixed", "spreadMerge VA"],
    ["tagOver", "spreadMerge VC"],
    // The side taken gives the tag.
    ["tagFirst", { V: AB }],
    ["tagLast", { V: AB }],
    ["tagUnderNil", { V: AB }],
    ["tagNested", { V: ["spreadMerge VA", { V: ["spreadMerge VB", "spreadMerge VC"] }] }],
    // The last conditional decides, and the one before it only where that gives no tag.
    ["tagTwice", { V: ["spreadMerge VC", { V: AB }] }],
    ["tagOverVariant", { V: ["spreadMerge VB", "spreadMerge VA"] }],
    // A side with nothing beside it is the literal itself.
    ["tagWhole", { U: ["spreadMerge UA", "spreadMerge UB"] }],
  ])("%s is %j", { timeout: 120000 }, async (name, expected) => {
    const x = await extracted()
    expect(x.shape(x.returned(name))).toEqual(expected)
  })

  it("is refused where the program does not fix the tag, and where something beside the conditional calls", { timeout: 120000 }, async () => {
    const { refused, reasons } = await extracted()
    // An empty code: the literal is a record of its own, which the translator does not convert to the union.
    expect(refused).toEqual({
      positive: "",
      counted: "",
      holds: "",
      ...Object.fromEntries(BESIDE.map((name) => [name, "TSL-E214"])),
      tagOfValue: "",
      tagOfTest: "",
      tagOfSide: "TSL-E103",
      tagOfSideOrBase: "",
      noRecord: "TSL-E103",
      andThen: "TSL-E216",
      boundFirst: "",
    })
    expect(reasons.filter((reason) => reason.includes("write the conditional outside"))).toHaveLength(BESIDE.length)
  })
})
