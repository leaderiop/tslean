import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { encodeFunction } from "../src/encode.ts"
import { resolve } from "node:path"

/** T-P6-20: `<`, `<=`, `>`, `>=` on two strings or on a `string | number` operand lower to the TSIR node `rel`
 * (`tsir/0.13`). The bounded SMT encoding models neither the UTF-16 code-unit order (SMT-LIB `str.<` orders the solver's
 * characters) nor StringToNumber, so a `rel` is reported unsupported (the query is `unknown`, never a verdict), while a
 * comparison of two numbers stays the encoded `num` comparison. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/string-relational-comparison"
const REL = `${DIR}/input.ts`

async function fixture(): Promise<TsirModule> {
  const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return program.modules.find((m) => m.path === REL) as TsirModule
}

const RELATIONAL = "relational comparison on strings or on a string and a number (code-unit order and StringToNumber are not encoded)"

describe("`rel` in the SMT encoder (T-P6-20)", () => {
  it("reports every string and string | number comparison unsupported; two numbers stay encoded", async () => {
    const mod = await fixture()
    for (const name of ["lt", "le", "gt", "ge", "levelBelow", "mixedLt", "mixedGe", "stringAboveUnion"]) {
      expect(encodeFunction(mod, name, 3).unsupported, name).toContain(RELATIONAL)
    }
    expect(encodeFunction(mod, "numLess", 3).unsupported).not.toContain(RELATIONAL)
    expect(encodeFunction(mod, "numLess", 3).unsupported).toEqual([])
  })
})
