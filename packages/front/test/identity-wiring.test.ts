import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const REL = "packages/front/test/fixtures/identity/input.ts"

/** T-P0-30 wires R-Identity (spec 007 §5, TSL-E303) at the lowering for the
 * `===`/`!==` operands: JavaScript compares objects by reference, the
 * functional translation cannot reproduce that, and a structural `==` flips both
 * of the spec's counterexamples. The comparison used to lower to `eq` whatever
 * the operand types; the recursive records of T-P0-29 then had no `BEq`
 * instance and the emitted Lean failed to elaborate. */
describe("R-Identity at the lowering (T-P0-30)", () => {
  let outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ outcomes } = await extractCached("packages/front/test/fixtures/identity/tsconfig.json", repositoryRoot()))
  })
  const status = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)

  it.each(["sameRecord", "differentRecord", "sameRecursive", "sameArray", "optionalArrays", "optionalRecord", "someIdentity"])("%s is refused with TSL-E303", (name) => {
    expect(status(name)).toMatchObject({ status: "refused", codes: ["TSL-E303"] })
  })

  it.each(["sameNumber", "sameString", "sameMode", "sameUser", "isMissing", "hasNext", "sameName"])(
    "%s (primitive operands, enums, aliases of primitives, nullness) stays extracted",
    (name) => {
      expect(status(name)?.status).toBe("extracted")
    },
  )
})
