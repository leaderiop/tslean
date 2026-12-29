/**
 * §93 pilot (CCR-EL-073/074/075) — standalone behavioral check of
 * fixtures/apps/tagged-data-union.ts's `missingAttribute`/`errorCode`/
 * `isAllow`/`traceLabel`/`tracePolicyTag`/`stampSubjectId`, NOT a
 * differential test: byte-faithful to real qadi's own `Errors.ts`/
 * `Decision.ts` class-form tagged-data idiom (down to the `attribute`
 * field name), its own `Trace.policyTag: Policy["_tag"]` indexed-access
 * idiom, and `DecisionHistory.ts`'s bare `Data.Class<Input>` wrapper
 * idiom — constructed via the REAL `Schema.TaggedError`/
 * `Data.TaggedError`/`Data.TaggedClass`/`Data.Class` runtime.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import {
  Allow,
  CircularRoleInheritance,
  Deny,
  errorCode,
  InvalidBoundedPermits,
  isAllow,
  MissingResource,
  missingAttribute,
  Stamp,
  stampSubjectId,
  tracePolicyTag,
  traceLabel,
  type Trace,
} from "../fixtures/apps/tagged-data-union.ts"

describe("CCR-EL-073/074/075: tagged-data-union.ts", () => {
  it("missingAttribute reads a standalone tagged-data class's own field", () => {
    expect(missingAttribute(new MissingResource({ attribute: "role" }))).toBe("role")
  })

  it("errorCode dispatches over the named, flattened QadiError union", () => {
    expect(errorCode(new MissingResource({ attribute: "role" }))).toBe("ACL001")
    expect(errorCode(new CircularRoleInheritance({ roleName: "a", cycle: ["a", "b"] }))).toBe("ACL002")
    expect(errorCode(new InvalidBoundedPermits({ permits: 5 }))).toBe("ACL003")
  })

  it("isAllow discriminates the named Decision union (Data.TaggedClass)", () => {
    expect(isAllow(new Allow({ subjectId: "s1", durationMillis: 60000 }))).toBe(true)
    expect(isAllow(new Deny({ subjectId: "s1", reason: "denied" }))).toBe(false)
  })

  it("traceLabel/tracePolicyTag read Trace's own fields, policyTag via X[\"_tag\"] widening", () => {
    const t: Trace = { policyTag: "Allow", label: "root" }
    expect(traceLabel(t)).toBe("root")
    expect(tracePolicyTag(t)).toBe("Allow")
  })

  it("stampSubjectId reads a bare Data.Class wrapper's own field", () => {
    expect(stampSubjectId(new Stamp({ subjectId: "s1", event: "login" }))).toBe("s1")
  })
})
