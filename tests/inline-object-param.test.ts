/**
 * §93 pilot (CCR-EL-077) — standalone behavioral check of
 * fixtures/apps/inline-object-param.ts's `makeStamp`/`stampLabel`, NOT a
 * differential test: synthetic demos of the SUB-R-185 inline-object-
 * literal-parameter-type capability (qadi's own `makeSubject`/`role`/
 * `decisionSinkRing` idiom), not byte-faithful mirrors of a specific real
 * qadi function.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { makeStamp, stampLabel } from "../fixtures/apps/inline-object-param.ts"

describe("CCR-EL-077: inline-object-param.ts", () => {
  it("makeStamp reads a required inline-object param's own field", () => {
    expect(makeStamp({ id: "s1" })).toBe("s1")
    expect(makeStamp({ id: "s2", count: 3 })).toBe("s2")
  })

  it("stampLabel reads an optional inline-object param via ?.", () => {
    expect(stampLabel({ label: "root" })).toBe("root")
    expect(stampLabel(undefined)).toBe("unlabeled")
  })
})
