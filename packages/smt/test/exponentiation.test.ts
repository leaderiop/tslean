import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { encodeFunction } from "../src/encode.ts"
import { resolve } from "node:path"

/** T-P0-62: `a ** b` lowers to the `Math.pow` libCall, which the bounded SMT encoding does not model. It is reported
 * unsupported (the query is `unknown`, never a verdict), exactly as `Math.pow(a, b)` is; before T-P0-52 the same source
 * lowered to `floorDiv` and was encoded as a floor division (`2 ** 3` = 0). */

const REPO = resolve(import.meta.dirname, "../../..")
const REL = "packages/translate/test/fixtures/exponentiation/input.ts"

async function fixture(): Promise<TsirModule> {
  const { program } = await extractTypeValid("packages/translate/test/fixtures/exponentiation/tsconfig.json", { repoRoot: REPO })
  return program.modules.find((m) => m.path === REL) as TsirModule
}

describe("`**` in the SMT encoder (T-P0-62)", () => {
  it("reports `a ** b` unsupported as the Math.pow library call, like `Math.pow(a, b)`; a `**` inside arithmetic too", async () => {
    const mod = await fixture()
    for (const name of ["power", "viaMath", "affine", "square"]) {
      expect(encodeFunction(mod, name, 3).unsupported, name).toContain("library call lib:es/Math#pow")
    }
  })
})
