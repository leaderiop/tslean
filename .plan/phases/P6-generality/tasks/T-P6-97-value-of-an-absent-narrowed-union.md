---
id: T-P6-97
title: "The value of an absent union narrowed to one member: `return x`, `x || d`, `x ?? d` and `x?.length` after `if (x instanceof Date) …` emit ill-typed Lean"
phase: P6
lane: translate
status: done
owner: wf136-impl-T-P6-97
claimed_at: 2026-12-23T10:11Z
size: S
priority: normal
depends_on: [T-P6-92]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/value-of-narrowed-unions.test.ts"
  - "packages/translate/test/fixtures/value-of-narrowed-unions/**"
  - "packages/translate/test/mutation-expr-s03.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-97 — the value of an absent, narrowed union

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf134-impl-T-P6-92`. T-P6-92 fixes the reads of such a value for its truthiness only; the reads of the value itself have the same cause and are not truthiness tests.

## Goal
A read of the value of a `T | null | undefined` whose `T` is a union of primitive members (or with a `Date`), after the checker has narrowed `T` to fewer members and while a nil is still possible, emits Lean that compiles and agrees with Node, or is refused.

## Why
Measured on T-P6-92's branch, extracted with no diagnostic, emitted with no refusal and rejected by Lean:

```ts
export function ret(x: string | Date | undefined): string | undefined { if (x instanceof Date) return "d"; return x }
export function orValue(x: string | Date | null): string { if (x instanceof Date) return "d"; return x || "none" }
export function nullish(x: string | Date | null | undefined): string { if (x instanceof Date) return "d"; return x ?? "none" }
export function chain(x: string | Date | undefined): number | undefined { if (x instanceof Date) return 1; return x?.length }
```

The read is typed `Option JsString` and its Lean value is still the `Option` of the declared sum (`narrow` in `expr.ts` returns no narrowing when the use type is an option): "Application type mismatch: … has type `Option Sum_StringOrDate`". The failure is loud (the module does not build), never a wrong value. Fields, tuple members and array elements read the declared option the same way.

Also measured by the reviewer of T-P6-92, the same cause in a second `typeof` test: `x: string | number | boolean | null`, `if (typeof x === "string" || typeof x === "boolean") …` emits `Sum_NumberOrBoolean.tsTypeof present_2` over a payload that is still `Sum_StringOrNumberOrBoolean` ("Application type mismatch", loud; `typeofTerm` in `expr.ts`). Fix it here with a row of its own.

## Read first
- `narrow`, `heldType` and `storedType` of `packages/translate/src/expr.ts` (hub), `typeofNarrowing` (`typeof-unions.ts`), T-P6-92, T-P6-57, T-P6-56

## Instructions
1. Record the four failures red through the real compiler, for `Option` and for `TsLean.Nilable`.
2. Narrow the payload where the value is read: an absent value stays absent, a present one is taken through `tsAs_<tag>`, a wrong narrowing a model failure, never a wrong value. Decide whether a nil test (`x === undefined`) and T-P6-92's truthiness test keep reading the declared option (their emission is right without a narrowing).
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/value-of-narrowed-unions.test.ts` → exit 0: Node-vs-Lean rows for a returned value, an argument, `||`, `&&`, `??` and `?.`, over a local, a field, a tuple member and an array element, with `null`, `undefined` and both
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] The same test has Node-vs-Lean rows for a second `typeof` test of an already narrowed union that may still be absent
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Narrowings the checker does not make.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T11:01Z · wf136-impl-T-P6-97 · in-progress → review
- Did: `emitExpr` narrows the payload of a read whose Lean value is an option of the declared union and whose type is the option of fewer members (`narrowedPayload` in `packages/translate/src/expr.ts`, on T-P6-92's `heldType`): an absent value stays absent, `null` and `undefined` apart, and a present one is taken through `tsAs_<tag>` (or the sub-union's rebuild) with the failing `getDM`. One place serves a local, a module constant, a field, a tuple member, an array element and an optional chain, wherever the value lands.
- Did: instruction 2's decision. A truthiness test (T-P6-92), a nil test (`=== null`, `=== undefined`) and a type test keep reading the declared option, pure, through the new `held` flag of `ConversionOverride`. A type test (`typeof`, `Array.isArray`, `instanceof Date`) is emitted at the type the value is held at, which fixes the second `typeof` test. The `some` binder of the `Array.isArray` test was a fixed `u`; it is a fresh name now (left open by T-P6-92; the new fixture emits it).
- Red first: with `expr.ts` of `main`, the new Node-vs-Lean test fails in the real compiler ("Application type mismatch", "Type mismatch"), for `Option` and `TsLean.Nilable`. The fixture then had no loop, closure, object, list, long chain, `switch` or lying-predicate functions; those were added after the change.
- Acceptance:
  - `npx vitest run packages/translate/test/value-of-narrowed-unions.test.ts` → exit 0, 4 passed. Rows: a returned value, an argument, `||`, `&&`, `??`, `?.` and more, over a local, a field, a tuple member and an array element; a second type test over each; a lying predicate is a model failure
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: 15 of 15 killed (below)
  - `npx vitest run packages/translate` → exit 0, 219 files, 3389 passed, on the rebased tree. An earlier run had one failure: `mutation-expr-s03.test.ts` pinned the ill-typed text `return r.osn` for a `string | number | undefined` field read at `string | undefined`. The pin is the narrowed read now.
  - `pnpm check` exits 0 → deferred to §9 step 5 (`TSL_CHECK_PROFILE=ci pnpm check`). baseline-only: not measured, no full check was run.
- Gates, on the rebased tree, each → exit 0: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-97` (7 paths, all inside), `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh; `npx vitest run tests/vitest-projects.test.ts` (the new test is in `SPAWNING_TESTS`).
- Implementer mutations → killing test. "rows" is the Node-vs-Lean test and "text" the emitted-form test of `value-of-narrowed-unions.test.ts`; "T-P6-92" is `truthiness-of-narrowed-unions.test.ts`:
  - M1 payload never narrowed → rows, text, alias; M2 `held` ignored → rows, text, T-P6-92; M3 truthiness reads the narrowed value → T-P6-92
  - M4 a nil test reads the narrowed value → text; M5 every equality reads the held value → rows; M6 a type test reads the narrowed value → rows, text
  - M7 `typeof`, M8 `Array.isArray`, M9 `instanceof` at the type of the read → rows
  - M10 both nils taken as an `Option`, M11 the two nils swapped → rows; M12 a wrong narrowing absent instead of a failure → rows (`lied`), text, alias
  - M13 no early return for a node that reads no place → rows, text, alias; M14 the fixed `u` binder → `name-capture.test.ts`; M15 a present read taken as held → T-P6-92
  - Not mutated: `held.k !== "option"` in `narrowedPayload`. It narrows the type for the compiler; a held type that differs from the read's is always an option.
- Regenerated artifacts: unchanged. Flakes: none.
- hub packages/translate/src/expr.ts: clean (no co-holder on `main` at the handoff).
- Deviations: `touches` amended on `main` (+`mutation-expr-s03.test.ts`, the pin above).
- Open, both loud (Lean rejects the module), measured in probes and filed: T-P6-104, a present element or tuple member narrowed to one kind (`return t[1]`); T-P6-105, a library call through `?.` on `T | null | undefined` (`x?.getTime()`), which needs no narrowing. `x && y` and `typeof x` over `T | null | undefined` stay refused TSL-E500, as before.

### 2026-12-23T11:19Z · wf136-rev-T-P6-97 · review → review (approved (train))
- Diff against `main` 206f7e50b (`main` had not moved; the rebase was a no-op): the change is `narrowedPayload` and the `held` flag in `expr.ts`, one fixture, one test file, one pin and the `SPAWNING_TESTS` row. No tracker edit.
- Deviations accepted: the pin in `mutation-expr-s03.test.ts` was amended on `main` (206f7e50b) before the branch commit, and it had pinned text Lean rejects. The fresh binder in the `Array.isArray` test is correct. `typeof` and `Array.isArray` on `T | null | undefined` are explicit TSL-E500 refusals (seen in probes); so is `x && x.length` with a `string | number | null` result.
- Acceptance, re-run:
  - `npx vitest run packages/translate/test/value-of-narrowed-unions.test.ts` → exit 0, 4 passed. With `expr.ts` of `main`, 3 of the 4 fail ("Type mismatch", "Application type mismatch"); the control passes
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate` → exit 0, 219 files, 3389 passed
  - `pnpm check` exits 0 → the merge train (§9.1), not run here. baseline-only: not measured
- Independent probes (throwaway fixture, removed), Node against Lean over a pool of values: about 60 functions. Covered: ternary, `&&` and `||` guards whose right side reads the value, wider and nil-widening arguments, literal unions, equality of two narrowed values, sub-unions, closures, library callbacks, loops, reassignment, recursion, `try`, destructuring, object spread, `??=`, `switch`, array members. Every emitted function that can be evaluated agrees with Node. The others are explicit refusals, and one (`includes`) elaborates but calls an opaque external.
- Reviewer mutations, on the new test and T-P6-92's: 9 of 10 killed.
  - Killed: the nil kind taken from the stored option; an array element, a chained field, a tuple member and a local each not treated as a place; `Array.isArray` of an absent value true; a `Nilable` null turned into undefined; the read's own bindings dropped; the payload's extractor taken at the narrowed type
  - Survivor, equivalent: a `held` read that skips the conversion of its flow site. The operands of a condition are converted to their own type, and a nil test or a type test operand reads at its own type, so there is no conversion to skip; the line is not in the diff
- Pre-merge gate, each → exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-97` (7 paths, all inside); the `--check` of `gen-tsir-goldens` (53), `gen-corpus-lean` and `gen-loop-examples`; `node scripts/drt-mutation.mjs --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh; the train-bounce guards (8 files, 312 passed); `npx vitest run packages/tsir` (40 files, 2130 passed).
- R4: the task lists no regenerated artifact, and none changes. Flakes: none. hub `packages/translate/src/expr.ts`: clean (no active co-holder on `main`).
- Verdict: approved (train)

train: ready

### 2026-12-23T12:02Z · wf136-train-1 · review → done (merge train, §9.1)
- full gate: train wf136-train-1, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; vitest 646 of 647 files, 18095 passed, 3 failed: the 3 known `evaluate-decision.differential` tests (baseline-only: yes). It skips check-step 68 and the 6 Stryker-starting test files (§14).
- Train: T-P6-101, then T-P6-97, stacked on `main` 206f7e50b with no conflict; the gate ran on the top of the stack, 344b91318. `main` had not moved when it ended. Only the handoff commits follow it.
- R4 on the top of the stack: `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` → exit 0; nothing to regenerate.
