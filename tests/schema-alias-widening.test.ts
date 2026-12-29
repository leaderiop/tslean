/**
 * §93 pilot (CCR-EL-066) — standalone behavioral check of
 * fixtures/apps/schema-alias-widening.ts's `describeRole`, NOT a
 * differential test: this is a synthetic demo of the SUB-R-172/173 type
 * widenings (`typeof X.Type` on a string-shaped Effect Schema, and
 * `string & Brand.Brand<Tag>`), not a byte-faithful mirror of a specific
 * real qadi function — no single real qadi function isolates this
 * widening without needing capability outside this round's scope. What
 * the widening actually unblocks is measured in
 * .reports/pilot/QADI-CENSUS.md (11 real qadi type-alias declarations),
 * not by a differential comparison here.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import * as Brand from "effect/Brand"
import * as Schema from "effect/Schema"
import { describeRole, RoleName, type SubjectId } from "../fixtures/apps/schema-alias-widening.ts"

describe("CCR-EL-066: schema-alias-widening.ts's describeRole", () => {
  it("formats a widened RoleName/SubjectId pair as a plain string", () => {
    const role = Schema.decodeUnknownSync(RoleName)("admin")
    const subject = Brand.nominal<SubjectId>()
    expect(describeRole(role, subject("user-1"))).toBe("user-1 has role admin")
    expect(describeRole(role, subject(""))).toBe(" has role admin")
  })
})
