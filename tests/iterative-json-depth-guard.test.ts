/**
 * §93 pilot (CCR-EL-082) — standalone behavioral check of
 * fixtures/apps/iterative-json-depth-guard.ts's `exceedsJsonDepth`: a
 * byte-faithful copy of real qadi's own `exceedsJsonDepth`
 * (DecodeDepthGuard.ts), not a differential test against it — there is only
 * one mechanism here, so there is nothing to differentially compare against
 * (unlike json-depth-guard.ts's CCR-EL-064 curated reformulation).
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { exceedsJsonDepth } from "../fixtures/apps/iterative-json-depth-guard.ts"

describe("CCR-EL-082: iterative-json-depth-guard.ts's exceedsJsonDepth", () => {
  const cases: ReadonlyArray<{ label: string; value: unknown; maxDepth: number; expected: boolean }> = [
    { label: "scalar at depth 0, maxDepth 0", value: 1, maxDepth: 0, expected: false },
    { label: "null root", value: null, maxDepth: 0, expected: false },
    { label: "empty array", value: [], maxDepth: 0, expected: false },
    { label: "empty object", value: {}, maxDepth: 0, expected: false },
    { label: "flat array, within budget", value: [1, 2, 3], maxDepth: 1, expected: false },
    { label: "flat array, exact budget", value: [1, 2, 3], maxDepth: 0, expected: true },
    { label: "flat object, within budget", value: { a: 1, b: 2 }, maxDepth: 1, expected: false },
    { label: "flat object, exact budget", value: { a: 1, b: 2 }, maxDepth: 0, expected: true },
    { label: "nested array within budget", value: [[1, [2, 3]]], maxDepth: 3, expected: false },
    { label: "nested array exceeds budget", value: [[1, [2, 3]]], maxDepth: 2, expected: true },
    { label: "nested object within budget", value: { a: { b: { c: 1 } } }, maxDepth: 3, expected: false },
    { label: "nested object exceeds budget", value: { a: { b: { c: 1 } } }, maxDepth: 2, expected: true },
    { label: "mixed array-of-objects within budget", value: [{ a: [1, { b: 2 }] }], maxDepth: 4, expected: false },
    { label: "mixed array-of-objects exceeds budget", value: [{ a: [1, { b: 2 }] }], maxDepth: 2, expected: true },
    { label: "wide flat array (fan-out, no depth)", value: Array.from({ length: 50 }, (_, i) => i), maxDepth: 0, expected: true },
  ]

  for (const { label, value, maxDepth, expected } of cases) {
    it(`${label} (maxDepth=${maxDepth})`, () => {
      expect(exceedsJsonDepth(value, maxDepth)).toBe(expected)
    })
  }

  it("agrees across a range of budgets for one fixed deep payload", () => {
    const deep = { a: { b: { c: { d: { e: 1 } } } } } // 5 levels deep
    for (let maxDepth = 0; maxDepth <= 6; maxDepth++) {
      expect(exceedsJsonDepth(deep, maxDepth)).toBe(maxDepth < 5)
    }
  })
})
