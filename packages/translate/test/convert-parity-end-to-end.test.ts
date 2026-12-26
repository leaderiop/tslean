import { describe, expect, it } from "vitest"
import { missingOnWidening } from "../../front/src/ownership/exact.ts"
import { indexProgram } from "../src/program.ts"
import { DECLS, IDENTITIES, R, TERMS, option, recordMemberSources } from "./support/conversion-rows.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-FLOW-05 (D-02 Decision 6), the front end's half of the conversion catalogue: for each row that `convert.test.ts` holds
 * the translator to, the front end's `missingOnWidening` sees the absent field the conversion fills with `none`, and none
 * where it fills none. The two disagreeing about which conversions read an absent field is a soundness bug (the translator
 * would rebuild a record exactly where exactness does not refuse the excess key).
 *
 * End-to-end: it calls the front end itself, for the answer is a function of the front end and no TSIR document holds it. */

describe("the front end sees missing what the conversion fills with none (missingOnWidening)", () => {
  // The first absent path is the one `missingOnWidening` reports, and a conversion that fills no field reads no absent one.
  it.each(TERMS)("$name", (row) => {
    expect(missingOnWidening(row.from, row.to, DECLS)?.path).toBe(row.absent[0])
  })

  it.each(IDENTITIES)("identity: $name", (row) => {
    expect(missingOnWidening(row.from, row.to, DECLS)).toBeUndefined()
  })

  it("an option unwrapped by an assertion, then a record of another declaration", () => {
    expect(missingOnWidening(option(R("Src")), R("Dst"), DECLS)?.path).toBe("note")
  })

  it("a union projected to an arm, then a separately declared record that holds the tag", () => {
    expect(missingOnWidening(R("Tag"), R("RWithTag"), DECLS)).toBeUndefined()
  })

  // What the conversion fills there is in `primitive-or-record-union.test.ts` (T-P6-108).
  it("a record into the record member of a union with a primitive, alone and from another union", async () => {
    const { program: extracted } = await recorded("packages/translate/test/fixtures/primitive-or-record-union/tsconfig.json")
    const { sources, to, module } = recordMemberSources(extracted.modules.find((m) => m.path.endsWith("/input.ts"))!)
    const program = indexProgram([module])
    expect(sources).toHaveLength(2)
    for (const source of sources) expect(missingOnWidening({ k: "ref", decl: source.id }, to, program.facts.types)?.path, source.name).toBe("size")
  })
})
