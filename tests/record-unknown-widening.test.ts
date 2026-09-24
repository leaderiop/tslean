/**
 * §93 pilot (CCR-EL-076) — standalone behavioral check of
 * fixtures/apps/record-unknown-widening.ts's `stamp`/`resourceIdentity`,
 * NOT a differential test: synthetic demos of the SUB-R-184
 * `Readonly<T>`/`Record<string, unknown>` widening capability (qadi's own
 * `Resource.ts`/`Obligation.ts`/`AuthSubject.ts` idiom), not byte-faithful
 * mirrors of a specific real qadi function.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { resourceIdentity, stamp } from "../fixtures/apps/record-unknown-widening.ts"

describe("CCR-EL-076: record-unknown-widening.ts", () => {
  it("stamp wraps id and an open, never-inspected attributes bag", () => {
    const attrs = { role: "admin", level: 3 }
    expect(stamp("s1", attrs)).toEqual({ id: "s1", attributes: attrs })
  })

  it("resourceIdentity passes an open attributes bag through unchanged", () => {
    const attrs = { region: "eu", active: true }
    expect(resourceIdentity(attrs)).toBe(attrs)
  })
})
