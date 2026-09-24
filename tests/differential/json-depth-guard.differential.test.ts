/**
 * INV-PILOT-013 differential (json-depth-guard tranche, CCR-EL-064) — the
 * corpus `exceedsJsonDepth` (a curated recursive reformulation, structurally
 * recursing on `Json` fan-out via `.some()`) vs the REAL, unmodified,
 * exported qadi `exceedsJsonDepth` (DecodeDepthGuard.ts, an explicit
 * array-backed stack walk, deliberately not recursion — its own doc
 * comment: "so the guard itself cannot be the thing that overflows").
 *
 * Genuinely different mechanisms, same real qadi module doc'd contract:
 * "true once any value in root is nested deeper than maxDepth" — this test
 * is the honest substitute for a formal equivalence proof (the same limit
 * predicate-tree.ts's own `evalTreeDirect` differential already accepts):
 * agreement over a fixed grid, not a machine-checked proof that the two
 * mechanisms compute the same function for every input.
 *
 * Deterministic: fixed payloads, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { exceedsJsonDepth as corpusExceeds } from "../../fixtures/apps/json-depth-guard.ts"
import { exceedsJsonDepth as realExceeds } from "../../../qadi/packages/core/src/DecodeDepthGuard.ts"

describe("CCR-EL-064: json-depth-guard.ts's exceedsJsonDepth vs real qadi", () => {
  const cases: ReadonlyArray<{ label: string; value: unknown; maxDepth: number }> = [
    { label: "scalar at depth 0, maxDepth 0", value: 1, maxDepth: 0 },
    { label: "scalar root, ample budget", value: "x", maxDepth: 5 },
    { label: "null root", value: null, maxDepth: 0 },
    { label: "empty array", value: [], maxDepth: 0 },
    { label: "empty object", value: {}, maxDepth: 0 },
    { label: "flat array, within budget", value: [1, 2, 3], maxDepth: 1 },
    { label: "flat array, exact budget", value: [1, 2, 3], maxDepth: 0 },
    { label: "flat object, within budget", value: { a: 1, b: 2 }, maxDepth: 1 },
    { label: "flat object, exact budget", value: { a: 1, b: 2 }, maxDepth: 0 },
    { label: "nested array within budget", value: [[1, [2, 3]]], maxDepth: 3 },
    { label: "nested array exceeds budget", value: [[1, [2, 3]]], maxDepth: 2 },
    { label: "nested object within budget", value: { a: { b: { c: 1 } } }, maxDepth: 3 },
    { label: "nested object exceeds budget", value: { a: { b: { c: 1 } } }, maxDepth: 2 },
    { label: "mixed array-of-objects within budget", value: [{ a: [1, { b: 2 }] }], maxDepth: 3 },
    { label: "mixed array-of-objects exceeds budget", value: [{ a: [1, { b: 2 }] }], maxDepth: 2 },
    { label: "wide flat array (fan-out, no depth)", value: Array.from({ length: 50 }, (_, i) => i), maxDepth: 0 },
    { label: "one deep chain, many siblings shallow", value: { a: 1, b: 2, c: { d: { e: 1 } } }, maxDepth: 2 },
  ]

  for (const { label, value, maxDepth } of cases) {
    it(`agrees with real qadi: ${label} (maxDepth=${maxDepth})`, () => {
      expect(corpusExceeds(value, maxDepth)).toBe(realExceeds(value, maxDepth))
    })
  }

  it("agrees with real qadi across a range of budgets for one fixed deep payload", () => {
    const deep = { a: { b: { c: { d: { e: 1 } } } } } // 5 levels deep
    for (let maxDepth = 0; maxDepth <= 6; maxDepth++) {
      expect(corpusExceeds(deep, maxDepth)).toBe(realExceeds(deep, maxDepth))
    }
  })
})
