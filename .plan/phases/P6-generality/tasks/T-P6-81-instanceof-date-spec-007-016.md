---
id: T-P6-81
title: "Spec 007 §10 and spec 016 state the `instanceof Date` test: its located realm.7 reliance and its coverage row"
phase: P6
lane: process
status: done
owner: wf132-impl-T-P6-81
claimed_at: 2026-12-22T23:24:30Z
size: S
priority: normal
depends_on: [T-P6-57, T-P6-60]
human_gate: null
touches:
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-362                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-81 — the `instanceof Date` test in spec 007 §10 and spec 016

> **Found by:** T-P6-57 (2026-12-22), filed by its implementer (wf128-impl-T-P6-57) under PROTOCOL §6 step 5. T-P6-60, of the same wave, lists both files; T-P6-57 left them out of its claim so that both tasks could run.

## Goal
The two specs that describe realm assumption 7 and the construct coverage say what the code does since T-P6-57.

## Why
T-P6-57 (CCR-EL-360) lowers `x instanceof Date` to the `typeTest` operation `instanceof` and records a located `a:realm.7.<name>.<n>` at each test. EL-COMP-005 §6 states it. EL-COMP-007 §10, *Located reliances*, still says that only a member call on a `Date` that is not fresh relies on the seventh assumption, and calls that list the assumption's whole trusted surface. The `BinaryExpression` row of EL-COMP-016 does not mention `instanceof`.

## Read first
- `spec/components/005-tsir-v0.md` §3 (`typeofUnion`) and §6 (`typeTest`), revision 1.36
- `packages/front/src/ownership/realm.ts` (`dateReliances`), `packages/front/src/lower/expr.ts` (`lowerInstanceofDate`, `mayHoldDate`, `lowerAsCast`)

## Instructions
1. EL-COMP-007 §10: add the `instanceof Date` test to *Located reliances* (numbered with the member calls, in source order), and the union with a `Date` member to the refused flows into `Date` (`TSL-E305`).
2. EL-COMP-016: add `instanceof` to the `BinaryExpression` row (modelled for `Date` over a value typed `Date` or a union of primitive members and `Date`; every other one `TSL-E213`).
3. Change no code.

## Acceptance criteria
- [x] both specs state the behaviour of `packages/front/test/string-or-date-union.test.ts` — `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- The statement of realm.7.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T23:25Z · wf132-impl-T-P6-81 · in-progress → review
- Did: EL-COMP-007 revision 1.37: §10 *Located reliances* (each `x instanceof Date` test relies on realm.7, one numbering with the member calls, in source order), *No other value becomes one* (a cast into a union with a `Date` member, `TSL-E305`), *Excluded inputs* (the answer of the test), §13 (the reliances list). EL-COMP-016 revision 1.25: `BinaryExpression` names `instanceof`, `UnionType` names the union. `spec/README.md` revision 1.368, CCR-EL-362. No code changed.
- Acceptance:
  - `node spec/scripts/check-registries.mjs` → exit 0, 5 registries; `node spec/scripts/check-links.mjs` → exit 0, 288 links; `node spec/scripts/check-ccr.mjs` → exit 0, 358 registered, 358 cited
  - `npx vitest run packages/front/test/{construct-coverage,ownership-corpus,ownership-realm,string-or-date-union}.test.ts packages/tsir/test/schema.test.ts tests/check-builtin-ids.test.ts tests/check-plan.test.ts` → exit 0, 7 files, 448 passed (before this entry was written)
  - `TSL_CHECK_PROFILE=ci pnpm check`: deferred to §9 step 5 / the merge train
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 11-dod-table` → exit 0. No generator reads `spec/`, and the diff touches no package, so no whole-package suite or other check-step applies.
- Baseline-only: no failing test in the files run; the full gate was not run.
- Probes: no guard or branch added, so no mutations. Two claims that no committed test covers were checked with a throwaway fixture (removed): `new Date(t) instanceof Date` is extracted with `a:realm.7.fresh.1`, so a fresh receiver is not exempt as it is for a member call, and the same test in a module constant carries `a:realm.7.k.1`. In Node, `instanceof Date` is `false` for a `vm` Date and for one whose prototype was set to `{}`, and `true` for `Object.create(Date.prototype)` and a subclass instance.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commits of this branch
- Deviations: (1) beyond the two instructions, within the Goal and the same files: the `UnionType` row of 016, whose "otherwise TSL-E103" was false for `string | Date`, and the reliances sentence of 007 §13. (2) *Excluded inputs* said that Node throws or calls user code on each excluded input; a cross-realm Date's `getTime()` does neither (it runs the other realm's intrinsic), so the sentence now says "throws, or calls a member that is not this realm's intrinsic".
- Open: the `UnionType` row still does not name the older `typeofUnion` forms (`string | number`, `string | string[]`); out of this task's goal, not filed.
- Next: main's `spec/README.md` may take other CCR entries first; the Change History conflict is append-only (§8).

### 2026-12-22T23:29Z · wf132-rev-T-P6-81 · review: approved (train)
- Reviewed: the diff against the Goal, Instructions and Out of scope, and each new sentence against `ownership/realm.ts` (`dateReliances`), `extract.ts` (numbering) and `lower/expr.ts` (`lowerInstanceofDate`, `mayHoldDate`, `lowerAsCast`). Text only; the statement of realm.7 is unchanged; no tracker edit on the branch.
- Rebased onto main 0eca1a91e (both commits identical in `git range-diff`, no conflict). R4: no regenerated artifact listed, none changed.
- Acceptance, on the rebased tree: `node spec/scripts/check-registries.mjs` → exit 0; `node spec/scripts/check-links.mjs` → exit 0 (288 links); `node spec/scripts/check-ccr.mjs` → exit 0 (358 registered, 358 cited).
- Pre-merge gate, on the rebased tree: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-81` → exit 0; check-step `11-dod-table` → exit 0; `npx vitest run` of the test files that read these specs, `string-or-date-union`, `check-builtin-ids` and `check-plan` → exit 0 (7 files, 431 passed); the train-bounce guards → exit 0 (8 files, 312 passed). The diff touches no package, so no whole-package suite applies.
- Probes (throwaway fixture, 23 declarations, removed): a fresh receiver, a module constant, an absent operand and unions with literal, `boolean` and several primitive members are extracted with one located `a:realm.7.<name>.<n>` per test; a member call, a test, a `+a` coercion and a second test in one function are numbered 1 to 4 in source order; `new Date(d)` and `new Date(t).getTime()` carry none. Casts of a primitive, a `Date` and a narrower such union are admitted; of an `object`, an `unknown` and a `string | string[]` refused `TSL-E305`. `x instanceof Map` over a `Map` is `TSL-E213`. In Node, `instanceof Date` / `getTime()`: cross-realm `false` / 0, prototype `{}` `false` / TypeError, `Object.create(Date.prototype)` `true` / TypeError, overriding subclass `true` / the override.
- Mutations (does a test hold each stated behaviour): 8 of 9 killed. Killed by `string-or-date-union.test.ts`: the test's reliance dropped; the cast into the union admitted; a primitive no longer exempt from that refusal; any operand; any constructor; the numbering sort of `extract.ts` reversed. Killed by `check-ccr`: the CCR citation removed from 007 and 016. Killed by `construct-coverage.test.ts`: the `BinaryExpression` row removed. Survivor: the sort inside `dateReliances` reversed, equivalent, since `extract.ts`, its only caller, sorts the list again.
- Deviations judged: (1) accepted, "otherwise TSL-E103" was false for `string | Date` and §13 listed member calls only; (2) accepted, reproduced in Node (a cross-realm `getTime()` returns its value).
- Nit, not blocking: one over-long unwrapped line in 007 §10 *Excluded inputs*.
- `pnpm check` exits 0: not run here, left to the merge train (§9.1), box unticked.
- Baseline-only: no failing test in the files run. Flakes: none.

train: ready

### 2026-12-23T00:50Z · wf132-train-1 · review → done (merge train §9.1)
- full gate: train wf132-train-1, `TSL_CHECK_PROFILE=ci pnpm check` exit 0 on the stack top c4b4a632c ("run-check: all steps passed"; Test Files 1 failed | 626 passed, Tests 3 failed | 17549 passed: the 3 failures are the KNOWN-FAILURE baseline `tests/differential/evaluate-decision.differential.test.ts`; baseline-only: yes). 1-minute load at start 20.35.
- Stack: T-P6-81, T-P6-84, no conflict. Position 1 of 2. R4: neither task lists a regenerated artifact, none changed.
- `main` moved during the gate (95af1c77f to fd39f3951, `.plan/` files only). On the stack rebased onto fd39f3951, whose files outside `.plan/` are identical to the gated tree: `node scripts/check-plan.mjs`, `pnpm typecheck:packages`, `gen-tsir-goldens.mjs --check` (53), `gen-corpus-lean.mjs --check` (158), `npx vitest run tests/check-plan.test.ts` (235 passed), `check-registries`, `check-links`, `check-ccr` → each exit 0.
