/**
 * §93 pilot (CCR-EL-069/071/072) — standalone behavioral check of
 * fixtures/apps/matcher-union.ts's `isLeafMatcher`/`fieldMatchField`/
 * `matcherDepth`/`matcherKind`/`valueRefKind`, NOT a differential test:
 * synthetic demos of the SUB-R-179 hand-written-discriminated-union
 * capability (a self-recursive `Matcher` union), its own recursive walk
 * (CCR-EL-071), and `switch` statement support (CCR-EL-072), not
 * byte-faithful mirrors of real qadi's own `Matcher.ts` combinators.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import {
  eq,
  everyMatch,
  exists,
  fieldMatch,
  fieldMatchField,
  gte,
  isLeafMatcher,
  matcherDepth,
  matcherKind,
  someMatch,
  valueRefKind,
} from "../fixtures/apps/matcher-union.ts"

describe("CCR-EL-069/071/072: matcher-union.ts", () => {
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

  it("matcherDepth counts every FieldMatch/SomeMatch/EveryMatch layer, recursively", () => {
    expect(matcherDepth(exists())).toBe(0)
    expect(matcherDepth(eq({ _tag: "SubjectIdRef" }))).toBe(0)
    expect(matcherDepth(fieldMatch("a", exists()))).toBe(1)
    expect(matcherDepth(fieldMatch("a", someMatch(everyMatch(exists()))))).toBe(3)
  })

  it("matcherKind labels every tag via an exhaustive switch, no default", () => {
    expect(matcherKind(eq({ _tag: "SubjectIdRef" }))).toBe("eq")
    expect(matcherKind(exists())).toBe("exists")
    expect(matcherKind(fieldMatch("a", exists()))).toBe("field")
    expect(matcherKind(everyMatch(exists()))).toBe("every")
  })

  it("valueRefKind labels every real tag; the default's exhaustiveness idiom never fires", () => {
    expect(valueRefKind({ _tag: "SubjectRef", path: "a" })).toBe("subject")
    expect(valueRefKind({ _tag: "SubjectIdRef" })).toBe("subjectId")
    expect(valueRefKind({ _tag: "ActionRef" })).toBe("action")
    expect(valueRefKind({ _tag: "LiteralRef", value: 42 })).toBe("literal")
  })
})
