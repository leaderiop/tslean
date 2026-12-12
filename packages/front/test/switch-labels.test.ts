import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const REL = "packages/front/test/fixtures/switch-labels/input.ts"

/** T-P0-35 audit of the `switch` path: a label is compared with the scrutinee by
 * strict equality, and a fractional number label would compare two value-erased
 * `frac` payloads structurally (true for every fractional scrutinee). Refused. */
describe("T-P0-35 switch labels", () => {
  let outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ outcomes } = await extractCached("packages/front/test/fixtures/switch-labels/tsconfig.json", repositoryRoot()))
  })
  const status = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)

  it("keeps integer labels, refuses fractional ones (TSL-E235)", () => {
    expect(status("intLabels")?.status).toBe("extracted")
    expect(status("fractionalLabel")).toMatchObject({ status: "refused", codes: ["TSL-E235"] })
    expect(status("fractionalOptional")).toMatchObject({ status: "refused", codes: ["TSL-E235"] })
  })
})
