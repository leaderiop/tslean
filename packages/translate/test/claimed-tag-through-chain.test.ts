import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { recordings } from "./support/recorded-tsir.ts"

/** T-P6-304: the translator threw a `TypeError` where a tag that a type predicate claims was read through `?.`: the message named the record of a
 * type that also has `undefined`. It is refused as without the chain. */

const DIR = "packages/translate/test/fixtures/claimed-tag-through-chain"
const recorded = recordings(import.meta.url)

describe("a claimed tag through an optional chain (T-P6-304)", () => {
  it("is refused with the record that has no such field, and is no defect", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const { declarations, defects } = translate(program.modules)
    expect(defects).toEqual([])
    const of = (fn: string): unknown => declarations.get(`v:${DIR}/input.ts#${fn}`)
    for (const [fn, field] of [["same", "_tag"], ["literalFirst", "_tag"], ["differs", "_tag"], ["plain", "_tag"], ["otherName", "kind"], ["checked", "_tag"]] as const) {
      expect(of(fn), fn).toMatchObject({ status: "refused", code: "TSL-E500" })
      expect(JSON.stringify(of(fn)), fn).toContain(`the field \`.${field}\` has no emission here: the value is a \`B\` where it is stored`)
    }
    expect(of("declared")).toMatchObject({ status: "emitted" })
  })
})
