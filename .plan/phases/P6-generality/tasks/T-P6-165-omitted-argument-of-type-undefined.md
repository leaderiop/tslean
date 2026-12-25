---
id: T-P6-165
title: "A call that omits an optional parameter whose type is only `undefined` is refused"
phase: P6
lane: translate
status: review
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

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
