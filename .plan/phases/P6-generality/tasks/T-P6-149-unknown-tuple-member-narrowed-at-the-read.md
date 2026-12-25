---
id: T-P6-149
title: "A tuple member of type `unknown` narrowed where it is read: `typeof t[0] === \"string\" ? t[0].length : 0` emits ill-typed Lean"
phase: P6
lane: translate
status: done
owner: wf153-impl-T-P6-149
claimed_at: 2026-12-25T02:12Z
size: S
priority: normal
depends_on: [T-P6-111]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
  - "packages/translate/test/fixtures/unknown-tuple-member-narrowing/**"
  - "packages/translate/test/fixtures/typeof-value-in-constants/narrowed.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-149 — A tuple member of type `unknown` narrowed where it is read emits ill-typed Lean

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf146-impl-T-P6-111`, who met it in a probe for T-P6-111.

## Goal
A read `t[k]` of a tuple member of type `unknown`, at a kind the checker narrowed it to, extracts that kind from the carrier, as a read of an element of `unknown[]` does.

## Why
Measured on the branch of T-P6-111, through the real Lean compiler:

```ts
function direct(t: [unknown, string]): number { return typeof t[0] === "string" ? t[0].length : -1 }
```

is emitted as `TsLean.JsString.length t.1`, and Lean rejects the module (`t.fst has type Unknown but is expected to have type JsString`). The same read of an `unknown[]` goes through `carrierAt`; `emitTupleRead` never calls it. `const x = t[0]` followed by a test of `x` is right. Loud, never a wrong value, but the whole module does not build.

## Read first
- `emitTupleRead`, `emitIndex`, `carrierAt` and `isMonadic` (case `index`) in `packages/translate/src/expr.ts`; T-P6-100, T-P6-104, T-P6-111

## Instructions
1. Record the constant and the function red.
2. Take the projection through `carrierAt` when the member is `unknown`. The extraction binds, so the tuple case of `isMonadic` must say so.
3. The reference run (`model-run.ts#indexRead`) already narrows such a member. Drop the sentence about the rejected emission from the header of the fixture `typeof-value-in-constants/narrowed.ts`.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/unknown-tuple-member-narrowing.test.ts` → exit 0: every kind, Node against the real Lean compiler, in a `?:`, an `if` and a lambda body
- [x] `npx vitest run packages/translate/test/typeof-value-in-constants.test.ts` → exit 0
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A computed tuple index; an optional tuple member (`[string, unknown?]`, refused by the front end).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T02:24Z · wf153-impl-T-P6-149 · in-progress → review
- Did: `emitTupleRead` takes the projection of a member of type `unknown` through `carrierAt`, as an element of `unknown[]`; `isMonadic` says that such a read binds when it lands at a kind. Both ask one new function, `readsCarrierMember` (`packages/translate/src/expr.ts`). New test and fixture `unknown-tuple-member-narrowing` (string, number, boolean, list, `null`, `undefined`, a literal; `?:`, `if`, `&&`, three lambda bodies; aliases, a one-member tuple, a nested one, a record field, a receiver that binds; the un-narrowed carrier). The sentence about the rejected emission is gone from `typeof-value-in-constants/narrowed.ts`. A `SPAWNING_TESTS` entry and a `fixtures/README.md` row.
- Red first: with `expr.ts` of `main`, `npx vitest run packages/translate/test/unknown-tuple-member-narrowing.test.ts` → exit 1, 3 of the 4 tests of that moment failed (Lean rejects the module).
- Acceptance:
  - `npx vitest run packages/translate/test/unknown-tuple-member-narrowing.test.ts` → exit 0, 5 passed: 42 constants hold Node's value in the real Lean compiler, and Lean rejects exactly the 4 whose member does not hold the kind (a model failure, TSL-E502 with the reference run)
  - `npx vitest run packages/translate/test/typeof-value-in-constants.test.ts`, with `mutation-expr-s*` (10 files), `unknown-*`, `tuples`, `expr` and `tests/vitest-projects.test.ts`, `--maxWorkers=4` → exit 0, 22 files, 379 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate` → not run (§9.2 rule 1: the reviewer's), unticked
  - `pnpm check` → deferred to the sentinel (§9.2), unticked
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-149` → exit 0, 9 paths inside; `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 12-fixture-types 13-idiom-freeze 60-typecheck-packages 70-front-hygiene 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers 74-corpus-lean` → exit 0
- Tree: all runs above were made before the rebase onto e76047136, which brought only plan files.
- Baseline-only: no full run (§9.2)
- Probes (hand-applied to `expr.ts`, 6 of 6 killed by `unknown-tuple-member-narrowing.test.ts`):
  - the `carrierAt` line of `emitTupleRead` removed → "every constant holds Node's value", the control and "is refused at a type"
  - the clause of `isMonadic` removed → "binds only at a kind"
  - `!isUnknownType(expr.type)` dropped from it → "binds only at a kind"
  - `unaliased` dropped from `readsCarrierMember` → "binds only at a kind" (the front end already writes `type Any = unknown` out, so only a hand-built node reaches it)
  - any member counts as `unknown` → 4 tests
  - the bindings of the receiver dropped → "every constant holds Node's value" (`BOUND`) and the control
  - not mutated: the literal-index guard of `readsCarrierMember`; the types need it, and `emitTupleRead` has refused a computed index before it asks
- Regenerated artifacts: unchanged
- hub packages/translate/src/expr.ts: clean (`git merge-tree` with `tsl/T-P6-155-void-element-read`). That merge has one conflict, in the append-only `fixtures/README.md`: keep both rows.
- Flakes: none
- Deviations: 1. the row for a list uses a predicate `v is unknown[]`: `Array.isArray(t[0])` read in place is refused by the front end (TSL-E100), and so is `Array.isArray(xs[0])`; filed as T-P6-173. 2. `fixtures/README.md` added to the touches in the claim commit.
- Open: a literal `["ab"]` at `[unknown]`, and `[["a", "b"], "c"]` at `[[string, unknown], string]`, have no conversion (TSL-E512; T-P6-74 models only the direct members of a tuple of two or more). Loud, not of this task; the fixture passes a value already typed `unknown` there.
- Next: the reviewer runs the translate suite and merges (§9.2).

### 2026-12-25T02:35Z · wf153-rev-T-P6-149 · review → done (approved)
- Did: read the diff against the Deliverables, Out of scope and the touches on `main`; tracker diff empty. Rebased onto 365c78e22 without a conflict; everything under *Gate* ran on that tree.
- Added by the reviewer (§9.2 rule 2): the function `tagged` in `refused.ts` and its row in "is refused at a type the carrier has no extraction for". `t[0] !== undefined && typeof t[0] === "number"` reads the member at `{} | null`. `main` emitted the constant `false` for the second test, so `tagged([3, "a"])` was "no" in Lean and "num" in Node: a wrong value, not only the ill-typed module that *Why* describes. This task makes it a loud refusal.
- Probes: 12 further functions (`switch (typeof t[0])`, `||`, `for…of`, `filter`, template, `=== "go"`, `=== 3`, nested tests, a carrier landing) → what is emitted equals Node in the real Lean compiler. A read after a nil test, or after `typeof … === "object"`, is refused, as for an element of `unknown[]`; on `main` the tuple forms were refused, ill-typed or, as above, wrong. None of the probed functions that was right on `main` is refused now.
- Mutations (hand-applied to `expr.ts`, 8 of 8 killed by `unknown-tuple-member-narrowing.test.ts`): an option type falls through → "is refused at a type" (only by the new row `tagged`); the clause of `isMonadic` dropped → "binds only at a kind"; an un-narrowed read binds → the same; `unaliased` dropped → the same; the bindings of the receiver dropped → "every constant" and the control; member 0 for every index → 3 tests; a nil type falls through → the control; the failure of `carrierAt` replaced by a default → "every constant" and the control.
- Gate, on the rebased tree:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 258 files, 3945 passed (record 051e2e48ac839a3e)
  - `npx vitest run` of `unknown-tuple-member-narrowing` and `typeof-value-in-constants` → exit 0
  - the 8 cross-package files of the wave prompt (`tests/vitest-projects.test.ts` … `packages/front/test/adapter-effect.test.ts`) → exit 0, 312 passed
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-149`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0 each
  - the static steps of §9.2 rule 3 → exit 3 (their pass); check-steps `74-corpus-lean` and `88-census-generality-fresh` → exit 0
  - `pnpm check` → deferred to the sentinel (§9.2)
- `main` moved: T-P6-155 (shared hub `expr.ts`) merged first. Second rebase onto 023ef5d5f: one conflict, append-only `fixtures/README.md`, both rows kept; `expr.ts` clean. Run again on that tree: the whole `packages/translate` suite → exit 0, 259 files, 3950 passed (record 7a15f257b7eb0a10), and every other line of *Gate* with the same result, except check-step 88, which was not repeated (this task leaves the census unchanged; T-P6-155 had its own gate). Commits after it are plan files only.
- Deviations of the implementer: 1 to 4 accepted. `Array.isArray(t[0])` in place is T-P6-173.
- Regenerated artifacts (R4): none listed, none changed
- Baseline-only: no full run (§9.2)
- Flakes: none
- Follow-up: T-P6-175 (a nil test narrows an element of `unknown` values, and its next read is refused), filed on `main`.
