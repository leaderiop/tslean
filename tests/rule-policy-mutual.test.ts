/**
 * §93 pilot (CCR-EL-070) — standalone behavioral check of
 * fixtures/apps/rule-policy-mutual.ts's `ruleEffect`/`isRules`/
 * `ruleCount`, NOT a differential test: synthetic demos over a REDUCED
 * `Policy` shape (the `Rule`↔`Policy` mutual-recursion capability), not
 * byte-faithful mirrors of real qadi's own full `Policy`/`Rule`.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { allOf, hasRole, isRules, makeRule, not, ruleCount, ruleEffect, rules } from "../fixtures/apps/rule-policy-mutual.ts"

describe("CCR-EL-070: rule-policy-mutual.ts", () => {
  it("ruleEffect/isRules/ruleCount agree across the Rule<->Policy cycle", () => {
    const r1 = makeRule(hasRole("admin"), "Permit")
    expect(ruleEffect(r1)).toBe("Permit")
    expect(isRules(hasRole("admin"))).toBe(false)
    expect(isRules(rules([r1]))).toBe(true)
    expect(ruleCount(rules([r1, makeRule(not(hasRole("admin")), "Deny")]))).toBe(2)
    expect(ruleCount(allOf([hasRole("a"), hasRole("b")]))).toBe(0)
  })

  it("nests a Rule inside a Rules policy inside another Rule", () => {
    const inner = makeRule(hasRole("x"), "Permit")
    const outer = makeRule(rules([inner]), "Deny")
    expect(ruleCount(rules([outer]))).toBe(1)
  })
})
