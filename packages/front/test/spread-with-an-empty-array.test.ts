import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-263: an object literal that holds an empty list (`never[]` for the checker) is lowered at the record its place demands,
 * with a spread as without one: the value spread with the fields written over it where its record has them or its other fields
 * are those demanded, and the merge, which converts each copied field, where neither holds. The fixture is the translator's, whose test runs every
 * function of `input.ts` in Node and in Lean. */

const REPO = new URL("../../..", import.meta.url).pathname.replace(/\/$/, "")
const DIR = "packages/translate/test/fixtures/spread-with-an-empty-array"

const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const mod = program.modules.find((m) => m.path === `${DIR}/input.ts`) as TsirModule
  const returned = (name: string): TsirExpr => (mod.functions.find((f) => f.name === name)!.body.find((s) => s.k === "return") as Extract<TsirStmt, { readonly k: "return" }>).value!
  const nameOf = (value: TsirExpr): string | undefined => (value.type.k === "ref" ? mod.types.find((t) => t.id === (value.type as { readonly decl: string }).decl)?.name : undefined)
  const refused = outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/refused.ts#`)).map((o) => [o.decl.split("#")[1]!, o.codes.join()] as const)
  return { returned, nameOf, refused: Object.fromEntries(refused) }
})

describe("an object literal that holds an empty list, with a spread (T-P6-263)", () => {
  it.each([
    // The record of the value spread has each field written: it is that record still, and its place converts it.
    ["own", "spreadUpdate", "F"],
    ["optional", "spreadUpdate", "F"],
    ["nils", "spreadUpdate", "F"],
    ["kinds", "spreadUpdate", "F"],
    ["undefinedKept", "spreadUpdate", "Und"],
    ["undefinedWider", "spreadUpdate", "Und"],
    ["toWide", "spreadUpdate", "F"],
    ["toOptional", "spreadUpdate", "F"],
    ["extraKey", "spreadUpdate", "Both"],
    // A field is added, or written at another type, and the others are those of the record demanded.
    ["added", "spreadUpdate", "F"],
    ["undefinedToOptional", "spreadUpdate", "RecordKidsN"], // `n?: number | undefined`: not `Opt`, whose `n` is never a present `undefined` (T-P6-277)
    ["tagWritten", "spreadUpdate", "UA"],
    // The tag is a constant of both records, which neither holds (T-P6-341).
    ["tagSpread", "spreadUpdate", "UA"],
    ["table", "spreadUpdate", "Table"],
    // One of the others has another type, or the record leaves it out, or the tag is another one: each is converted.
    ["wideAdded", "spreadMerge", "Wide"],
    ["undefinedAdded", "spreadMerge", "UndWide"],
    ["wideTable", "spreadMerge", "WideTable"],
    ["tableExtraKey", "spreadMerge", "Table"],
    ["tagReplaced", "spreadMerge", "UB"],
    ["several", "spreadMerge", "Both"],
    ["bothSides", "spreadMerge", "F"],
    // No spread: the same record.
    ["optionalPlain", "object", "F"],
    ["nilsPlain", "object", "F"],
    ["tagPlain", "object", "UA"],
  ])("%s is a %s at %s", { timeout: 120000 }, async (name, kind, record) => {
    const x = await extracted()
    const value = x.returned(name)
    expect([value.k, x.nameOf(value)?.split("-")[0]]).toEqual([kind, record])
  })

  it("is refused where no place fixes its record, and where its keys at run time are not the record's", { timeout: 120000 }, async () => {
    expect((await extracted()).refused).toEqual({
      noPlace: "TSL-E116",
      noPlacePlain: "TSL-E116",
      inferred: "TSL-E116",
      castDrops: "TSL-E116",
      castDropsPlain: "TSL-E116",
      castMissing: "TSL-E116",
      castOneSide: "TSL-E116",
      tagOfUnion: "TSL-E116",
      // The program fixes the tag on each side of the conditional (T-P6-462, `literal-at-a-union.test.ts` runs such literals).
      tagSides: "",
      tagMaybe: "TSL-E116",
      tagOneSide: "",
      tagOptional: "TSL-E116",
      keys: "TSL-E305",
      keysBuilt: "TSL-E305",
      // Control: a value whose keys are the record's.
      keysExact: "",
      // The order of two keys is not in the model (T-P6-293).
      keysOrder: "TSL-E214",
      later: "TSL-E305",
      spreadOption: "TSL-E116",
    })
  })
})
