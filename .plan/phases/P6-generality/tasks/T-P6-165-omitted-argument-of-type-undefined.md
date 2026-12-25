---
id: T-P6-165
title: "A call that omits an optional parameter whose type is only `undefined` is refused"
phase: P6
lane: translate
status: done
owner: wf159-impl-T-P6-165
claimed_at: 2026-12-25T07:52Z
size: S
priority: normal
depends_on: [T-P6-155]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/omitted-undefined-argument.test.ts"
  - "packages/translate/test/fixtures/omitted-undefined-argument/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-165 — an omitted argument whose parameter holds only `undefined`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf151-rev-T-P6-155`.

## Goal
A call that omits a trailing optional parameter of type `undefined` passes the value `undefined`.

## Why
Refused `TSL-E500` ("omits its parameter 1 of 1, which is not optional"). Loud, never a wrong value. `x?: undefined` was always refused. `x?: void`, and `x?: T` with `T` bound to `void`, were accepted until T-P6-155 gave them the type `undef` instead of an option of `void`:

```ts
function tail(n: number, x?: void): number { return x === undefined ? n : 9 }
export function omitted(): number { return tail(4) }
function maybe<T>(x?: T): number { return x === undefined ? 1 : 9 }
export function generic(): number { return maybe<void>() }
function only(x?: undefined): number { return x === undefined ? 1 : 9 }
export function undef(): number { return only() }
```

## Read first
- `omittedArguments` in `packages/translate/src/expr.ts` (T-FLOW-27): only an option has an absent value to pass

## Instructions
1. Record the three refusals red.
2. Pass the value of `undefined` where the omitted parameter's resolved type is `undef`. A parameter of any other type that is no option stays refused.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/omitted-undefined-argument.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The default of a parameter of type `undefined` (`x: undefined = undefined`, `TSL-E230`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T08:02Z · wf159-impl-T-P6-165 · in-progress → review
- Did: `omittedArguments` (`packages/translate/src/expr.ts`) passes `()` for an omitted parameter whose resolved type is `undef`. One line; its comment is corrected.
- Red first: without the line, the three functions of *Why* and 13 more of the fixture are refused; 3 of the 4 tests fail.
- Acceptance:
  - `npx vitest run packages/translate/test/omitted-undefined-argument.test.ts` → exit 0, 4 passed: 36 rows, Node against the real Lean compiler
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, no file changed
  - `pnpm check` → not run, deferred to the sentinel (§9.2)
- Mutants (mutation → failing tests of that file), 5 of 5 killed: line removed → 3; `none` for `()` → 2; test inverted → 4; `void` taken too → the refused row; every type that is no option taken → the refused row. Survivor: `type.k` for `resolved.k`. It is equivalent on every program the front end extracts, because it inlines aliases (row `aliased`; same finding in T-P6-155); the function already resolved the type.
- Affected tests: `npx vitest run --maxWorkers=4 tests/vitest-projects.test.ts` with `omitted-undefined-argument`, `omitted-optional-argument`, `mutation-expr-s10`, `callee-option-unwrap`, `void-element-reads`, `void-discards-option-void`, `null-undef` (translate) → exit 0, 8 files, 46 passed. After the rebase the first three translate files again → exit 0, 19 passed.
- Cheap gates, each exit 0: `pnpm typecheck:packages` (again after the rebase); `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-165`; `gen-tsir-goldens.mjs --check`; `gen-loop-examples.mjs --check`; steps `74-corpus-lean`, `71-census-freshness`, `88-census-generality-fresh`. The ten static steps of §9.2 rule 3 → exit 3, their pass. All ran before the rebase, which brought in one plan commit; the later commits of the branch change only a comment.
- Hub `packages/translate/src/expr.ts`: clean (`git merge-tree` with tsl/T-P6-197-array-claimed-nils at ed2953b70; the one conflict is the append-only `fixtures/README.md`).
- Tree: 098465ef7599309229243dfd6e36e215f3e1acb0 before this entry
- Baseline-only: not measured (no package suite and no full check by the implementer, §9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: a callee that writes its parameter (backward mode) has no row, because the front end refuses such a function (`TSL-E314`). The padding is the same code for it.
- Open: TypeScript also lets a call omit a required `x: void`. It stays refused, as the Instructions say, and is pinned in `refused.ts`. Filed as T-P6-199.
- Next: the reviewer runs the translate suite (§9.2 rule 3).

### 2026-12-25T08:22Z · wf159-rev-T-P6-165 · review → done (approved)
- Diff: matches the instructions and *Out of scope*; no tracker edit; `check-plan --touches-diff T-P6-165` → 0. Both deviations accepted: a function that writes its parameter is outside the rule and the padding is shared code; the `SPAWNING_TESTS` entry is exempt (§8). The required `x: void` that stays refused is what the Instructions ask (T-P6-199).
- Acceptance re-run: `omitted-undefined-argument.test.ts` with `TSL_LEAN_PROBE_CACHE=off` → exit 0, 4 passed; `gen-corpus-lean --check` → 0, 158 files byte-identical.
- Mutations (hand-applied), 5 of 5 killed by that file: line removed → 3 tests; `none` for `()` → 2; `void` taken too → the refused row; only the first omitted parameter → 2; only one omitted argument passed → 1.
- Probe (throwaway, removed): 16 functions, each at 0 and 4. 11 are emitted and agree with Node in real Lean: an imported function and an imported arrow constant, a rest parameter after the omitted one (empty and given), two omitted at once, a loop, an element callee, a generic that returns its parameter, a conditional type, `x?: never`, a nested call and a callback. The other 5 are loud front-end refusals outside this task (generic wrapper, function field, class, `x?: null`, the `undefined` default).
- Changed by the reviewer (§9.2 rule 2): the comment at the call site in `expr.ts` said an omitted parameter is passed as `none`; it now says its absent value.
- Pre-merge gate, on the tree rebased onto `979787435`:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 281 files, 4051 passed (record 1020b8e0addff27f)
  - `run-check --step 74-corpus-lean 71-census-freshness 88-census-generality-fresh` → exit 0
  - the ten static steps of §9.2 rule 3 → all ok (exit 3, partial); the source guards → exit 0, 259 passed; the eight cross-package files of the wave prompt → exit 0, 312 passed
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `gen-tsir-goldens --check`, `gen-loop-examples --check` → 0
- `main` then moved to `73616bc9a` (T-P6-194, enum values in the front end). Rebased (one append-only conflict in `fixtures/README.md`, both rows kept) and re-run on tree `6f83e3f420a450c99f95fbcc41775a0e6cdacde2`: this test, the tests T-P6-194 changed, the source guards and `vitest-projects` → exit 0, 335 passed; the static steps, typecheck, hygiene and the three generators' `--check` → green as above. The translate suite and the census steps were not repeated.
- R4: no regenerated artifact listed; goldens and corpus unchanged.
- Hub: `packages/translate/src/expr.ts`: clean (`git merge-tree` against T-P6-197; the one conflict, before the second rebase, was the append-only `fixtures/README.md`)
- `pnpm check`: deferred to the sentinel (§9.2). Baseline-only: not measured (no full check). Flakes: none.
