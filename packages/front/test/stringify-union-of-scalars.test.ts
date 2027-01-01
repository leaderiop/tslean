import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-339: a union of texts, or of scalars, has no key that its type does not show. `JSON.stringify` of one was refused as a value that is
 * not exact. The values are in `packages/translate/test/stringify-union-of-scalars.test.ts`. */
const DIR = "packages/front/test/fixtures/stringify-union-of-scalars"
const REPO = resolve(import.meta.dirname, "../../..")
const load = () => extractCached(`${DIR}/tsconfig.json`, REPO)

describe("`JSON.stringify` of a union of scalars (T-P6-339)", () => {
  it.each(["texts", "alias", "mixed", "nullable", "named", "namedNullable", "field", "element", "inRecord", "inList"])("%s is modelled", async (name) => {
    const { program } = await load()
    const text = JSON.stringify((program.modules.flatMap((m) => m.functions) as readonly TsirFunction[]).find((f) => f.name === name)?.body)
    expect(text).toContain('"form":"JSON.stringify"')
    expect(text).not.toContain('"extCall"')
  })

  it.each(["replaced", "replacedNullable", "indented", "bigint", "widened", "widenedToRecord"])("%s is accepted, as an external", async (name) => {
    const { program } = await load()
    const text = JSON.stringify((program.modules.flatMap((m) => m.functions) as readonly TsirFunction[]).find((f) => f.name === name)?.body)
    expect(text).toContain('"extCall"')
  })

  it("what may be absent, and what may hold a key that its type does not show, stays refused", async () => {
    const { outcomes } = await load()
    const refused = outcomes.filter((o) => o.status === "refused").map((o) => [o.decl.split("#")[1]!, o.codes])
    expect(Object.fromEntries(refused)).toEqual({ absent: ["TSL-E214"], withRecord: ["TSL-E305"], recordInUnion: ["TSL-E305"], nullableRecord: ["TSL-E305"], box: ["TSL-E305"] })
  })
})
