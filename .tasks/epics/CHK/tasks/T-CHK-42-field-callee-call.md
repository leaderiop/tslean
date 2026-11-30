---
id: T-CHK-42
title: "Calling a function-typed record field directly (`h.run(n)`, `BOX.run(n)`) is refused TSL-E213 (callee does not resolve) although `const run = h.run; run(n)` extracts"
phase: CHK
lane: front
status: done
owner: wf6-impl-T-CHK-42
claimed_at: 2026-11-29T22:38:48Z
size: S
priority: normal
depends_on: [T-CHK-41, T-FLOW-23, T-BLT-24, T-BLT-31, T-BLT-36]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/field-callee.test.ts"
  - "packages/front/test/fixtures/field-callee/**"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/front/test/optional-call-lowering.test.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/front/test/fixtures/expr/input.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.45]
fulfils: []
relates: [T-OUT-11, T-OUT-13]
---

# T-CHK-42 — A function-typed record field as a callee

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-13 implementation (`[impl-out13]`). Pre-existing on `main`; a located refusal (coverage), not a miscompile.

## Goal
A call whose callee is a property access that reads a function-typed record field (`h.run(n)`, `BOX.run(n)`, `o.f.g(n)`) is lowered as the call of the field's value, or refused with a code that says the callee is a function-typed field.

## Why
- `lower/expr.ts` (`callee does not resolve to a local or a collected declaration`, TSL-E213) refuses `export const f = (h: Holder, n: number): number => h.run(n)` for `type Holder = { readonly k: number; readonly run: (n: number) => number }`, while `const run = h.run; return run(n)` extracts and translates (T-OUT-11 pins the translator side for every such read). The two are the same program; the refusal is a front gap that hides the T-OUT-11 shapes behind a local. The code (`TSL-E213`, "unresolved identifier") also misdescribes it.
- Reproduced on `main` @ the T-OUT-13 branch (`extractProgram` outcome `refused`, `TSL-E213`) while writing `constant-names-function.test.ts` (`useBox`).

## Findings addressed
- **C09.45**: closed by Deliverables.

## Decision
- **D-09:** lowering reads through the checker adapter; a callee that is a property access is classified by its type (function-typed field) instead of resolving to a declaration.

## Read first
- `packages/front/src/lower/expr.ts` (the callee cascade near `refuseExpr(ctx, "TSL-E213", callee, …)`), `packages/translate/test/record-fn-field-error-type.test.ts`.

## Deliverables
1. The lowering of a field-callee call (or a located, accurate refusal), in `lower/expr.ts`.
2. `field-callee.test.ts` + fixtures: `h.run(n)`, `h.a.run(n)`, an optional field (`h.run?.(n)`), a field read from an array element, and the control that the local form is unchanged; a translate-and-Lean row for each lowered form.

## Instructions
1. Reproduce. 2. Test first, then the fix; `pnpm exec vitest run packages/front packages/translate`; `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `field-callee.test.ts`.

## Acceptance criteria
- [x] Each form lowers and agrees with Node under real Lean, or is refused with an accurate code — `pnpm exec vitest run packages/front/test/field-callee.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED, at least 10.
- [x] Goldens and corpus byte-identical or each change justified.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Out of scope
- The error type of a function that reads a field (T-OUT-11).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T23:33Z · wf6-impl-T-CHK-42 · in-progress → review
- Did: reproduced on `main` (all seven field-callee forms `extractProgram` → refused `TSL-E213` "callee does not resolve"), test first, then the fix. `packages/front/src/lower/expr.ts`: before the last `TSL-E213` of `lowerCall`, `functionFieldCallee` classifies a property or element access callee by the checker (D-09): its symbol (at the access, or at the key of `h["run"]`) has the `property` fact and its non-nullable type has a call signature. Such a call is refused **`TSL-E214`** (an expression form outside the verified subset), located at the callee, message `callee <text> reads a function-typed record field, and a call names a declaration or a local only: read the field into a local first (\`const f = <text>; f(…)\`)`. A method member and a namespace member stay `TSL-E213`; a getter stays `TSL-E310`; a call-result callee (`m.get(k)?.(x)`, `mk()(n)`) and an element callee (`gs[0](n)`) stay `TSL-E213`. New `packages/front/test/field-callee.test.ts` + `fixtures/field-callee/**` (`h.run(n)`, `o.a.run(n)`, `h.run?.(n)`, `hs[0]?.run(n)`, `BOX.run(n)`, `OUTER.a.run(n)`, `h["run"](n)`; the local-form controls of each, extracted as a `call` of the local and emitted by `translate()`; method, namespace, getter and `Function`-typed controls).
- Acceptance:
  - `pnpm exec vitest run packages/front/test/field-callee.test.ts` → exit 0, 7 passed. No form lowers (see Deviation 1), so every form is "refused with an accurate code"; there is no lowered form to run under Lean. The local form's Node-vs-Lean rows are T-OUT-11's `packages/translate/test/record-fn-field-error-type.test.ts` (green in both full runs); this test pins that the local form is unchanged (extracted, `call` of `l:run…`, emitted).
  - Mutation proof (script `mutate-t-chk-42.py` in the implementer's scratch dir; each mutant of `expr.ts` run against `field-callee`, `scope`, `optional-call-lowering` tests): 14 run, 13 KILLED, 1 SURVIVED. KILLED: M1 element access not a candidate shape; M2 no key-symbol fallback (`h["run"]`); M3 any symbol accepted (namespace member turns E214); M4 property check replaced by not-a-method; M5 the kind guard inverted; M6 no `nonNullable` (the optional field); M8 code kept `TSL-E213`; M9 located at the call instead of the callee (span length check); M10 message loses "function-typed record field"; M11 message loses the local-form hint; M12 names the receiver instead of the callee; M13 branch deleted; M14 no field symbol ever found. SURVIVED: M7 drop the call-signature requirement — equivalent on type-valid input: a called property has a callable type, and the only callable types without a call signature (`any`, `Function`) are refused by the mapper (`TSL-E100`) before the body lowers (`untypedCall` pins it).
  - Goldens and corpus: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 49 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 132 byte-identical; the digest test (`packages/cli/test/verify.test.ts`) green in both full runs.
  - `pnpm check` (detached, worktree): run 1 on 2159c996 → exit 0, `run-check: all steps passed`, 10833 tests, only the 3 KNOWN-FAILURE `evaluate-decision.differential` tests. Run 2 on the final tree (90df64ad; the commit after run 1 drops two redundant guards and adds controls) → exit 1 with one unexpected failure, `packages/translate/test/scale-translate.test.ts` "20,000 locals in one function" (timing ratio 3.22 > 3, untouched by this diff); re-run alone → exit 0, 5 passed (load 7.15 8.89 8.95), §11.10.
  - `node scripts/check-plan.mjs` → exit 0, 526 tasks valid (2 warnings: both trackers stale on the branch, by design).
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-fixture-types.mjs` → exit 0 (baseline matches); `node scripts/check-translate-imports.mjs` → exit 0 (the new test imports `packages/translate/src/index.ts`, the entry); affected vitest: `field-callee`, `lower-panic`, `internal-error-sweep`, `scope`, `optional-call-lowering`, `lower-expr`, `callee-identity`, `translate/callee-option-unwrap` → exit 0, 419 passed.
  - `git diff --stat main...HEAD` → 11 files, all inside the amended `touches`; no tracker change.
- Tree: 28db8202b3aa0e41314e44c9747b19244e03e804 (HEAD 90df64ad); base e941bec1 (main has since moved to 972801d9).
- Baseline-only: yes (run 1: only the 3 known `evaluate-decision.differential`; run 2: those plus the `scale-translate` timing flake, green alone).
- Probes: the mutation run above; a probe of the unfixed tree (all seven forms `TSL-E213`).
- Regenerated artifacts: unchanged (none listed).
- Flakes: `packages/translate/test/scale-translate.test.ts > … 20,000 locals in one function` (full run 2), passed alone at load 7.15. In a parallel `vitest run packages/front packages/translate` before the full run, `adapter-effect` and `oracle.test.ts` failed on a concurrent `lake build` of the same `.lake` (missing `Shapes.olean`); both green in both full runs.
- Deviations:
  1. Refusal instead of lowering (the Goal's second branch). TSIR's `call` names a `DeclId | LocalId` only (`packages/tsir/src/schema.ts`), and TSIR has no let-expression, so a call of a field's value cannot be expressed without a schema change (a `tsir/` version, the translator, out of `touches` and size S). The code is the existing `TSL-E214` (accurate: an expression form outside the subset) with a message that says the callee reads a function-typed field; a dedicated code would need a spec 008 row and a CCR (no spec change here, no CCR).
  2. `touches` amended (§6.3; no overlap with any claimed/in-progress/review task; `check-plan` V8 clean): `internal-error-sweep.test.ts` ("property (direct)" cells E213 → E214), `optional-call-lowering.test.ts` and `translate/test/callee-option-unwrap.test.ts` (the field callees `o.g?.(x)`, `o.a?.b?.(x)`, `o.g(n)` now E214; the call-result callee keeps E213), `scope.test.ts` (`localArray`: `Array.isArray(xs)` on a local object's function-typed field, now E214), and `fixtures/expr/input.ts` (one `fieldCallee` declaration so the `lower-panic` sweep reaches the new reads; adding the new fixture to `lower-panic.test.ts` instead would overlap T-FLOW-29 and T-CHK-47, V8).
- Open: a lowering of the field-callee call needs TSIR to call a value (a `call` whose callee is an expression, or a let-expression); proposed as a follow-up for the plan owner, not filed here.
- Next: reviewer — the guard is `symbolFacts(symbol).has("property")` alone (a TS symbol flag kind: methods, accessors, functions, variables and namespace members never carry it).

### 2026-11-30T00:04Z · wf6-rev-T-CHK-42 · review → done
- Reviewed (PROTOCOL §9, a different agent from the implementer): the diff against Goal, Deliverables, Out of scope and D-09; §7; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Every changed file is inside the amended `touches`.
- Deviations judged:
  1. Refusal instead of lowering: accepted. The Goal allows "or refused with a code that says the callee is a function-typed field", and the acceptance asks for "an accurate code". `packages/tsir/src/schema.ts` confirms `call.callee: DeclId | LocalId` and no let-expression. `TSL-E214` (an expression form outside the verified subset) is accurate, and the message names the field and the local form. Deliverable 2's "translate-and-Lean row for each lowered form" is vacuous because no form lowers. The local-form Node-vs-Lean rows are T-OUT-11's `record-fn-field-error-type.test.ts`, which was green in the full run. A dedicated code (spec 008 row + CCR) is left as a plan-owner follow-up, as the implementer says.
  2. §6.3 touches amendment: accepted. Each added test pinned TSL-E213 for a field callee. `fixtures/expr/input.ts` gets one declaration so the lower-panic sweep reaches the new reads. `check-plan` V8 is clean.
- Acceptance re-run (clean worktree, not trusting the implementer's log): `pnpm exec vitest run packages/front/test/field-callee.test.ts internal-error-sweep optional-call-lowering scope lower-panic callee-identity packages/translate/test/callee-option-unwrap.test.ts` → exit 0, 7 files, 372 passed.
- Reviewer mutations (own script; each mutant run against `field-callee`, `optional-call-lowering` and `scope`): 11 run, 9 KILLED, 2 SURVIVED.
  - KILLED:
    - R1: any symbol counts as a field.
    - R2: no element-key fallback.
    - R3: no `nonNullable`.
    - R4: the code stays E213.
    - R5: the refusal is located at the call, not at the callee.
    - R6: a property access is not a candidate.
    - R7: the call-signature test is inverted.
    - R9: the message names the receiver.
    - R10: a `method` fact is accepted too.
  - SURVIVED:
    - R8: skip `symbolAt(callee)` for an element access. Equivalent: the key fallback finds the same property symbol for `h["run"]`, so the two lookups are redundant on that form.
    - T1 (a test mutation): drop the span-length assertion while applying R5. The span-start check alone cannot tell the call from the callee, because both start at the same column. The span-length assertion is the only guard, and it is present.
- Throwaway interface probe (deleted): `interface I { run }` with `h.run(n)` → E214. Union holder → E103 first. Generic holder → E122 first. `h.mk(n)(n)` → E213 (call-result callee, as intended). An overloaded field → E230. Observation, not a finding: `h[k](n)` with `const k = "run"` stays E213, because the key symbol is the variable `k`. Deliverables name only the literal `h["run"]`.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (526 tasks, 2 stale-tracker warnings by design); `gen-tsir-goldens.mjs --check` → 49 byte-identical; `gen-corpus-lean.mjs --check` → 132 byte-identical; `check-fixture-types` → baseline matches; `check-translate-imports` → ok.
- Rebase and R4: the branch was rebased onto 972801d9. No regenerated artifact is listed, so R4 has nothing to regenerate. Goldens, corpus and digest were checked by the full run.
  - Full `pnpm check` on that tree → exit 0, `run-check: all steps passed`. Tests: 3 failed, 10849 passed. The only failures were the 3 KNOWN-FAILURE `evaluate-decision.differential` tests.
  - `main` then moved to 374e2674 (T-FLOW-26: `packages/translate/src/{convert,expr}.ts`, the same package as this task's `callee-option-unwrap.test.ts`). I rebased again and re-ran the full gate (§9 "same package").
  - Full `pnpm check` on b6f0f8f8 → exit 0, `run-check: all steps passed`. Tests: 3 failed, 10862 passed, the same 3 KNOWN-FAILURE tests only. Load afterwards: 3.08 5.09 6.54.
- Baseline-only: yes.
- Outcome: approved, status done, merged by the `.tasks/README.md` merge snippet.
