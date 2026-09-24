/**
 * §93 pilot (CCR-EL-067) — standalone behavioral check of
 * fixtures/apps/schema-struct-widening.ts's `describeObligation`/
 * `describeSignature`, NOT a differential test: synthetic demos of the
 * SUB-R-175 `Schema.Struct`-alias widening, not byte-faithful mirrors of
 * a specific real qadi function.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { describeObligation, describeSignature } from "../fixtures/apps/schema-struct-widening.ts"

describe("CCR-EL-067: schema-struct-widening.ts", () => {
  it("describeObligation branches on advisory, ignoring attributes", () => {
    expect(describeObligation({ id: "log-access", attributes: {}, advisory: true })).toBe("advisory: log-access")
    expect(describeObligation({ id: "log-access", attributes: { note: "x" }, advisory: false })).toBe("binding: log-access")
  })

  it("describeSignature formats every field", () => {
    expect(describeSignature({ signerId: "user-1", meaning: "reviewed", signerRole: "manager", signedAt: 1000 })).toBe(
      "user-1 attested reviewed at 1000",
    )
    expect(describeSignature({ signerId: "user-2", meaning: "authored", signerRole: undefined, signedAt: 0 })).toBe(
      "user-2 attested authored at 0",
    )
  })
})
