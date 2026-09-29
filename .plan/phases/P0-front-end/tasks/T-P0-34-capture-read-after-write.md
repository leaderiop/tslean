---
id: T-P0-34
title: "R-Capture read half: a closure over a local the enclosing function reassigns later (silently wrong today)"
phase: P0
lane: front
status: done
owner: omp-front-34
claimed_at: 2026-09-29T12:48Z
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
ccr: CCR-EL-147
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

- [x] the probe is refused TSL-E302 (front-end test, fails on `main` at `T-P0-30`)
- [x] the corpus census before/after is recorded (expected: no change; any status change listed with the reason)
- [x] `lake build TsLeanCorpus`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, spec gates (`check-registries`, `check-links`, `check-ccr`), `pnpm check` exit 0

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

### 2026-09-29 · omp-front-34 · claimed → review
- Did (branch `tsl/T-P0-34-capture-read-after-write`, base `main` 9b2b453, code commit 0b89700): `lateCapturedWrite` (`packages/front/src/ownership/captures.ts`) called from `lowerLambda`. Rule (spec 007 §9, decided from the spec text "capture set contains only values non-mutated for the closure's lifetime; refused if invoked while the function can still observe the local"): a captured `let`/parameter binding, resolved by CHECKER SYMBOL (shadowing-safe), is refused TSL-E302 when the declaring function assigns it (`=`, compound/logical, `++/--`, destructuring, `for in/of` head; nested functions included) (a) inside the lambda, (b) textually after the lambda, or (c) inside a loop that also contains the lambda while the binding is declared outside that loop. Accepted: assignment(s) before creation outside such loops, const/param never reassigned, per-iteration bindings (body-local, `for (let …)` head), and a callback consumed in place (argument of an `Array`/`ReadonlyArray` method call, or an immediately invoked lambda), for which only (a) applies. A closure passed to any other function (user or external) is NOT in place (it may be retained). Function declarations inside bodies are already TSL-E232, module-level `let` TSL-E231 (test documents both). Expression and block lambdas, nested lambdas, loops covered.
- Acceptance / evidence:
  - probe refused: `packages/front/test/capture-read.test.ts` (6 tests); failing first: with `packages/front/src` stashed 4 of 6 fail (the probe, every late form, destructuring/for-of, message).
  - real-Lean `#guard`s for the accepted shapes: `packages/translate/test/capture-read.test.ts` (const, param, assigned-before, reassigned-before, in-place map/filter/reduce with later reassignment, nested lambda param; values checked against Node; control guard fails). Loop shapes are front-end tests only: that harness emits functions without their loop helpers.
  - census: `node scripts/gen-tsir-goldens.mjs && node scripts/gen-corpus-lean.mjs` → git status clean for fixtures/golden and lean/TsLeanCorpus (48 goldens / 97 corpus files byte-identical to main): NO declaration changes status, no over-refusal; `--check` twice each → byte-identical. No generated name changed, proofs untouched.
  - per-module `lake build TsLeanCorpus.Apps.<M>` 47/47; `lake build TsLeanCorpus` ok; `check-lean-axioms TsLeanCorpus` → 50 files, 1788 declarations, clean.
  - spec: `check-registries`, `check-links`, `check-ccr`, `check-plan` ok (CCR-EL-147: spec README 1.149, EL-COMP-007 1.2 §9, EL-COMP-008 1.12).
  - `pnpm check` → exit 0 (`scratchpad/check-omp-front-34-1.log`; 113 files, 852 tests; load 17-27, no timeout failure).
- Deviations: none. Conservative choices recorded in spec 007 §9 (textual order stands in for execution order, so an assignment in the `else` arm after a closure created in the `then` arm is refused; a stored closure never called after the assignment is refused). Corpus cost of that conservatism: zero.
- Residuals: (1) `scanCaptureMutations` (write half) only knows `= += -= *= /= %= ++ --`; logical/`**=`/bitwise assignment inside a lambda are caught only by my new "inside" case (same TSL-E302), fine. (2) `check-plan` warns of touch overlap with T-P0-33 on goldens/corpus (generated, regenerate on rebase; both are unchanged by this task). (3) A function-level `x = …` on a parameter still emits invalid Lean (T-P0-36).

### 2026-09-29 · omp-reviewer · review → done (merged ff-only)
- Rebased on main 2dc21af (claims only). Re-ran: `pnpm check` exit 0 (852 tests; load 21-46 from unrelated processes, no timeout failure); generators `--check` twice byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` ok; `check-lean-axioms` TsLean 1061 / TsLeanCorpus 1788 / TsLeanProofs 432 declarations clean; check-registries, check-links, check-ccr, check-dod-table, check-plan ok; per-module `lake build TsLeanCorpus.Apps.<M>` 47/47.
- Failing-first verified: main's `lower/expr.ts` restored -> 4/6 capture-read tests fail. Lean `#guard` expected values re-derived by hand against ECMAScript semantics (constCapture(4)=6, assignedOnceBefore(5)=6, reassignedBeforeOnly(7)=10, inPlaceMap=12, filter=11, reduce=15, nestedParam=[3,3], noCapture(3)=8): all agree.
- Adversarial probes (scratch fixture, deleted), all refused TSL-E302 as required: closure returned after later write, closure in object literal, in array, `x++`, `--x`, `||=`, `**=`, `|=`, write by a nested lambda, closure in `switch` case, in `try` with a later write in `finally`, generator, captured param, destructuring array/object assignment, `number|undefined` capture, `cb` alias passed to `xs.map(cb)` after `k = n` (cb is not an argument literal -> not in place), a `map` whose callback returns a closure with a later write. Extracted correctly: write before the closure (`retDirect`), shadowing param, in-place `map`/`filter` with later write. `var` is TSL-E231, `for(let)` loops TSL-E215, IIFE TSL-E213, generator without capture TSL-E238 (refused earlier). Conservative over-refusals (fine, per spec): a `cb` alias used in a `map` BEFORE a later write is refused; `xs.map(x => f(x))` where `f` captured `k` and `k` is written later is refused.
- Census: goldens/corpus byte-identical to main (zero status changes). Spec 007 rev 1.2 / 008 rev 1.12 / README 1.149; CCR-EL-147 registered once (check-ccr ok).
- No findings requiring changes.
