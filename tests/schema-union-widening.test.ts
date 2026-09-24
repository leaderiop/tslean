/**
 * §93 pilot (CCR-EL-068) — standalone behavioral check of
 * fixtures/apps/schema-union-widening.ts's `refText`/`isPathRef`, NOT a
 * differential test: synthetic demos of the SUB-R-176/177/178
 * `Schema.Union`-of-`Schema.TaggedStruct` union capability, not
 * byte-faithful mirrors of qadi's own `Match.tag`-based `refText`
 * (Explanation.ts).
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { action, isPathRef, literal, refText, resource, subject, subjectId } from "../fixtures/apps/schema-union-widening.ts"

describe("CCR-EL-068: schema-union-widening.ts", () => {
  it("refText dispatches on every ValueRef variant", () => {
    expect(refText(subject("email"))).toBe("subject.email")
    expect(refText(subjectId())).toBe("subject.id")
    expect(refText(resource("owner"))).toBe("resource.owner")
    expect(refText(action())).toBe("action")
    expect(refText(literal(42))).toBe("literal")
  })

  it("isPathRef is true only for SubjectRef/ResourceRef", () => {
    expect(isPathRef(subject("email"))).toBe(true)
    expect(isPathRef(resource("owner"))).toBe(true)
    expect(isPathRef(subjectId())).toBe(false)
    expect(isPathRef(action())).toBe(false)
    expect(isPathRef(literal("x"))).toBe(false)
  })
})
