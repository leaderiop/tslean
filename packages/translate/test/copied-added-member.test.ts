import { beforeAll, describe, expect, it } from "vitest"
import { translate, type Translation } from "../src/translation.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-266: `interface G extends Added {}` in another file gives `G` a member that its values are made without, and a mapped type copies
 * it (`Pick<G, "isEmpty">`). The front end refuses the read of a member that is written in `G` (`TSL-E214`), and cannot see that a copied one came
 * by an `extends`: the checker does not say which type a mapped type copies. The translator holds the line, whoever wrote the member: a
 * field that the stored value does not have is no projection, also where Lean's own type has one of that name (`List.isEmpty`). */
const DIR = "packages/translate/test/fixtures/copied-added-member"

const READS = [
  "listEmpty", "listHead", "listReverse", "listHint", "listTwice", "listPartial", "listOmit",
  "listOwn", "listHeir", "textEmpty", "textUnits", "textHint", "pairFst", "pairSnd",
  "setKeys", "numberVal", "flagHint", "recordUnits", "recordHint", "unionHint", "dictHint",
  "dictUnits", "maybeHint", "closureEmpty", "keyedEmpty",
]

describe("a copied member that its source has by an added `extends` (T-P6-266)", () => {
  let declarations: Translation["declarations"]
  let extracted: ReadonlySet<string>
  beforeAll(async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    extracted = new Set(outcomes.filter((o) => o.status === "extracted").map((o) => o.decl))
    declarations = translate(program.modules).declarations
  })

  it.each(READS)("%s: no read of it is emitted, at a value that is made without it", (name) => {
    const id = `v:${DIR}/input.ts#${name}`
    expect(extracted.has(id)).toBe(true)
    expect(declarations.get(id)).toMatchObject({ status: "refused", code: "TSL-E500" })
  })

  it.each(["listLength", "textLength", "copied"])("%s: the member is there, and its read is emitted", (name) => {
    expect(declarations.get(`v:${DIR}/input.ts#${name}`)).toMatchObject({ status: "emitted" })
  })
})
