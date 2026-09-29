---
id: T-P0-34
title: "R-Capture read half: a closure over a local the enclosing function reassigns later (silently wrong today)"
phase: P0
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P0-30]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/test/**"
  - "packages/translate/test/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null  # reserve the next free CCR-EL-NNN in the claim commit (spec 007 changes)
---

# T-P0-34 — R-Capture read half: a closure over a local the enclosing function reassigns later (silently wrong today)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-30

## Goal

Refuse (TSL-E302, R-Capture) a function value that reads a local which the ENCLOSING function assigns after the closure is created and that can be called afterwards. Today only the write half of R-Capture is enforced (a lambda writing a captured local, T-P0-30).

## Why (probed 2026-09-29 by the T-P0-30 reviewer): SILENT WRONG MEANING

```ts
export const lateBlock = (n: number): number => {
  let k = 1
  const f = (x: number): number => { return x + k }
  k = n
  return f(1)          // JS: 1 + n
}
```

extracts (also with the expression-bodied `(x) => x + k`, so it predates T-P0-30, which made block-bodied lambdas reachable too) and emits `let mut k := 1; let f := (fun x => ... k ...); k := n; f 1`. Lean captures `k` when the closure is created: `#eval lateBlock (ε := Empty) (JsNum.int 10)` is `some (Except.ok (JsNum.int 2))`; JavaScript returns `11`. Spec 007 §9 states the rule ("invoked while the capturing function can still observe the local through another path is refused: TSL-E302") but nothing enforces the read half. A callback consumed immediately by a library call (`xs.map((x) => x + k)`, then `k = n`) is unaffected: the callback runs before the reassignment.

## Deliverables

- front: at `lowerLambda`, for every captured local declared with `let` (mutable), refuse with TSL-E302 when the enclosing function assigns it anywhere outside the lambda AND the closure is not consumed in place (an argument of a call the lowering models or treats as an external that only calls it synchronously). Start conservative: refuse whenever a stored closure (initializer of a `let`/`const`, returned, assigned, or placed in a record) captures a `let` local that is assigned after its declaration anywhere in the enclosing function; measure the over-refusal on the corpus and report it.
- tests: the probe above (block and expression body, must be refused TSL-E302), the same closure with a `const` capture (extracted), a `map`/`filter`/`reduce` callback reading a reassigned local (extracted: consumed in place), a closure returned from the function, a closure stored in a record; real-Lean `#guard` for the accepted shapes.
- spec 007 §9: state which half is enforced where (CCR reserved at claim).

## Acceptance criteria

- [ ] the probe is refused TSL-E302 (front-end test, fails on `main` at `T-P0-30`)
- [ ] the corpus census before/after is recorded (expected: no change; any status change listed with the reason)
- [ ] `lake build TsLeanCorpus`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, spec gates (`check-registries`, `check-links`, `check-ccr`), `pnpm check` exit 0

## Pitfalls

- Reassignment inside a loop body counts as "after" (the closure may be created in an earlier iteration).
- Do not weaken the T-P3-06 write-half checks; do not turn the callback-in-place case into a refusal without measuring the corpus.
- T-P3-08 integrates the ownership passes; coordinate: this task lands the lowering-time check, T-P3-08 must not duplicate it.

## Out of scope

- Writes through a captured object (`o.n = ...`): ownership (T-P3-08).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-30 review)
- Evidence: Lean `#eval` and the probe above; the write half is in `lowerLambda` (`scanCaptureMutations`, `foreignWrite`).
