---
id: T-P6-354
title: "A compiled recursion keeps every call that may never end (Lean issue 16887): the oracle never answers for a run the model gives no value"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: 2026-12-30T15:38Z
size: M
priority: normal
depends_on: [T-P6-315]
human_gate: null
touches:
  - ".reports/tsl/verify/report.json"
  - "lean/TsLean/Result.lean"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/funs.test.ts"
  - "packages/translate/test/mutation-emit-translation.test.ts"
  - "packages/translate/test/backward-mode.test.ts"
  - "packages/translate/test/recorded/**"
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "proof/TsLeanProofs/RolePermissions.lean"
  - "proof/TsLeanProofs/JsonDepthGuard.lean"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - "proof/TsLeanProofs/JsonGetByPath.lean"
  - "proof/TsLeanProofs/PermissionProvenance.lean"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/nightly.json"
  - "packages/cli/test/compiled-fixpoint.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/run.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "spec/changes/CCR-EL-692.md"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/mutation.json"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-692                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-354 — a compiled recursion keeps every call that may never end

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf194-impl-T-P6-315, which measured the defect on Lean 4.34.0, wrote what the DRT may conclude (EL-COMP-009 §7.2) and named the blind spot in the report. This task removes the blind spot.

## Goal
Where the model of an emitted function is `none`, its compiled code gives no answer, so an agreement of the DRT is an agreement with the model.

## Why
Lean's compiler takes a `partial_fixpoint` for a function that always ends. From `spin` below it infers "always `some (ok _)`", drops the `none` and `error` branches at each call, and then drops the call itself when its value is not used and its arguments are constants:

```lean
def spin {ε : Type} (n : JsNum) : JsResult ε JsNum := do
  if n == JsNum.int (-1) then return n
  spin n
partial_fixpoint
def f {ε : Type} (n : JsNum) : JsResult ε JsNum := do
  let _ ← spin (JsNum.int 0)
  return n              -- the model: none; compiled: ok n
```

The same inside `Array.mapM`, a `for`, a `try` and a loop body. A recursion that can fail (`JsNum.add`) and a `Loop.run` are not affected. A translation defect that makes such a call run for ever would count as an agreement.

## Read first
- `packages/cli/test/compiled-fixpoint.test.ts`: the rows that show it
- EL-COMP-009 §7.2, *A compiled answer and the model*
- `packages/translate/src/funs.ts`: the emission of `partial_fixpoint`
- Lean 4.34.0, `src/lean/Lean/Compiler/LCNF/ElimDeadBranches.lean`

## Instructions
1. The compiler must not infer a constructor for a recursive function. A first try that works: a library identity it cannot see through, `@[noinline] def mark (x : JsResult ε Unit) : JsResult ε Unit := x`, and `mark (pure ())` as the first element of each recursive body. The call then stays, and the recursion stays a tail call. Measure this against the alternatives (a mark emitted in the oracle only does not reach the definitions the proofs are about).
2. Keep the proofs: `mark x = x` is a `simp` lemma and needs a monotonicity lemma only if a recursive call goes under it. `@[implemented_by]`, `@[extern]` and `set_option compiler.*` stay refused (INV-EL-003).
3. Look at the mutual recursion, the backward mode and an Effect function (`EffM`), which has its own carrier.
4. Remove the blind spot from `packages/drt/src/run.ts` and rewrite EL-COMP-009 §7.2 only when no form is left.

## Acceptance criteria
- [ ] every row of `packages/cli/test/compiled-fixpoint.test.ts` that answers today gives no answer, red before the change
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and check-steps 75, 76, 80-lake-oracle → exit 0; `corpus.report.digest.json` regenerated (check-step of `packages/cli/test/verify.test.ts`) with each change of the claims part explained
- [ ] `node scripts/drt-mutation.mjs --check-fresh` → exit 0 after one complete run (D-22)
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The corpus text changes for each recursive function, so this task takes the DRT mutation report (D-22, rules M1 to M5).
- If a newer Lean fixes the issue first, the rows of T-P6-315 turn red on the upgrade; then this task is only the removal of the blind spot.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
