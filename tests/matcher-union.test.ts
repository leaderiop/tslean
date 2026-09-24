/**
 * §93 pilot (CCR-EL-069) — standalone behavioral check of
 * fixtures/apps/matcher-union.ts's `isLeafMatcher`/`fieldMatchField`, NOT a
 * differential test: synthetic demos of the SUB-R-179 hand-written-
 * discriminated-union capability (a self-recursive `Matcher` union), not
 * byte-faithful mirrors of real qadi's own `Matcher.ts` combinators.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { eq, everyMatch, exists, fieldMatch, fieldMatchField, gte, isLeafMatcher, someMatch } from "../fixtures/apps/matcher-union.ts"

describe("CCR-EL-069: matcher-union.ts", () => {
  it("isLeafMatcher distinguishes leaves from composites", () => {
    expect(isLeafMatcher(eq({ _tag: "SubjectIdRef" }))).toBe(true)
    expect(isLeafMatcher(exists())).toBe(true)
    expect(isLeafMatcher(gte(3))).toBe(true)
    expect(isLeafMatcher(fieldMatch("a", exists()))).toBe(false)
    expect(isLeafMatcher(someMatch(exists()))).toBe(false)
    expect(isLeafMatcher(everyMatch(exists()))).toBe(false)
  })

  it("fieldMatchField reads the outermost FieldMatch's own field, at any nesting depth", () => {
    expect(fieldMatchField(fieldMatch("role", exists()))).toBe("role")
    expect(fieldMatchField(fieldMatch("a", fieldMatch("b", exists())))).toBe("a")
    expect(fieldMatchField(exists())).toBe("")
  })
})
