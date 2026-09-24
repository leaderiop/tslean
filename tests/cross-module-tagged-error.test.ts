/**
 * §93 pilot (CCR-EL-080) — standalone behavioral check of
 * fixtures/apps/cross-module-tagged-error.ts's `failureSubjectId`, NOT a
 * differential test: synthetic demo of the SUB-R-189/190/191 cross-
 * module schema-const resolution, `Schema.Defect()`, and `Schema.Array`
 * capabilities (qadi's own `Errors.ts` importing `SubjectIdSchema` from
 * `Identity.ts` idiom), not byte-faithful to a specific real qadi
 * function, constructed via the REAL `Schema.TaggedError` runtime.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { AccessFailure, failureSubjectId } from "../fixtures/apps/cross-module-tagged-error.ts"

describe("CCR-EL-080: cross-module-tagged-error.ts", () => {
  it("failureSubjectId reads a cross-module-schema-typed field", () => {
    const failure = new AccessFailure({
      subjectId: "s1" as never,
      reason: "denied",
      cause: new Error("boom"),
      tags: ["admin"],
    })
    expect(failureSubjectId(failure)).toBe("s1")
  })
})
