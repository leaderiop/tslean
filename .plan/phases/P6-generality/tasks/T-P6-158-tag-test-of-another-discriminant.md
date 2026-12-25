---
id: T-P6-158
title: "`k._tag === \"q\"` on a union discriminated by another field (`kind`) compares the `kind`, a wrong value"
phase: P6
lane: translate
status: done
owner: wf152-impl-T-P6-158
claimed_at: 2026-12-24T23:45Z
size: S
priority: critical-path
depends_on: [T-P6-145]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/tag-test-of-another-discriminant.test.ts"
  - "packages/translate/test/fixtures/tag-test-of-another-discriminant/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-158 — a `_tag` test on a union that `_tag` does not discriminate

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf149-impl-T-P6-145`, who met it in a probe. Not caused by T-P6-145.

## Goal
`x._tag === "…"` compares the field `_tag` of the value, or is refused; never the union's discriminant when that is another field.

## Why
Extracted and emitted with no diagnostic. The emitted text, read on T-P6-145's branch (not yet run in Lean):

```ts
type K = { readonly kind: "x"; readonly _tag: string } | { readonly kind: "y"; readonly _tag: string }
export function kindTag(k: K): boolean { return k._tag === "q" }                      // Union_K.tsTag k == "q": compares `kind`
export function kindTagN(k: K): boolean { return k.kind === "x" && k._tag === "q" }   // the constant false after the narrowing
```

With `{ kind: "x", _tag: "q" }` Node answers `true` to both. The front writes `typeTest tagEq` for every `x._tag === "…"` (`typeTestFromComparison`), and the `tagEq` branch of `emitExpr` reads the union's tag, or the narrowed variant's, without asking whether `tagField` is `_tag`. The field read `k._tag` does ask, and is refused.

## Read first
- the `typeTest` case of `emitExpr`, `storedUnionTag`, `optionTagFn` (called with no name there) in `packages/translate/src/expr.ts`; `typeTestFromComparison` in `packages/front/src/lower/expr.ts`

## Instructions
1. Record both wrong values red through the real compiler, and the option form `k?._tag === "q"`.
2. Where the union's (or the variant's union's) `tagField` is not `_tag`: refuse the test on the whole union, as the field read is, and compare the variant record's own `_tag` field on a narrowed value.
3. Check the same case in `packages/translate/src/model-run.ts` (`tagEq` reads the union's `tagField`).
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/tag-test-of-another-discriminant.test.ts` → exit 0: Node-vs-Lean rows for the narrowed value, a refusal or Node's value for the whole union and for the option
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The tag of a value a predicate narrowed wrongly (T-P6-145).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T23:51Z · wf152-impl-T-P6-158 · claimed → in-progress → review
- Did: `packages/translate/src/expr.ts`: new function `tagFieldComparison`, called first in the `tagEq` branch of `emitExpr`. Where the union of the receiver (or of the variant it is typed at, or of an option of either) has a `tagField` other than `_tag`, the test is emitted as the comparison of the field read `x._tag`. The read's own rules then apply: the variant record's `_tag`, or the refusal `TSL-E500` on a value that may be any variant. Unions discriminated by `_tag` are emitted as before. `packages/translate/src/model-run.ts`: `tagEq` had the same defect (it read the union's `tagField`); it reads `_tag`. New test, fixture (`input.ts`, `refused.ts`, `constants.ts`), provenance row, `SPAWNING_TESTS` entry.
- Red first: the new test on `main`'s two source files fails 4 of 4: 33 `#guard`s do not evaluate to `true` in the real compiler, the option forms `declared*` included; the whole-union tests are emitted, not refused; the constant `holds` runs to `false` where Node has `true`.
- Acceptance:
  - `npx vitest run packages/translate/test/tag-test-of-another-discriminant.test.ts` → exit 0, 4 passed (again after the rebase)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 corpus files byte-identical (again after the rebase)
  - `npx vitest run packages/translate` → not run: the reviewer's (§9.2)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Affected tests: `npx vitest run --maxWorkers=4` on `mutation-expr-s*`, `expr`, `recursive`, `tuples`, the tag, narrowing and `model-run*` test files and `tests/vitest-projects.test.ts` → exit 0, 29 files, 1048 passed (before the rebase, which brought no change under `packages/translate`)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-158`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0 each; the static steps of §9.2 rule 3 with `node scripts/run-check.mjs --step …` → exit 3 (its pass)
- Tree: `9d9e72ea14029047cedbbca2a6a57f418eb12e35` before this entry; base `1c7d1ebd5`
- Baseline-only: no failure in what was run
- Probes (mutation → killing test; `new` is the test of this task):
  - the call of `tagFieldComparison` removed (`main`'s file) → `new`, all rows; `model-run.ts` as on `main` → `new`, the reference-run row
  - `union.tagField === "_tag"` guard removed → `mutation-expr-s05`, "`_tag` of a narrowed variant is decided statically"
  - `variantOf` dropped; `unionOf` dropped; the option not unwrapped; the field's type replaced by `string`; an optional field wrapped twice; a plain field wrapped; an option's read never wrapped; `negate` inverted → `new`, each
  - survivor: `optionalChain: false`. Equivalent: the translator reads that flag in `memberFieldReceiver`, where it only matters for a merged record, which is neither a union nor a variant and never gets here, and in `backward-mode.ts`, which reads it on the arguments of a backward call, and this read is none.
- Regenerated artifacts: unchanged
- Flakes: none
- Hubs: `hub packages/translate/src/expr.ts: clean` (`git merge-tree` with `tsl/T-P6-134-narrowing-filters`, the co-holder: 0 commit(s) of its own at that time)
- Deviations: 1. `model-run.ts` was added to `touches` in the claim commit (Instructions, step 3).
- Open: `isMore(k) && k._tag === "q"`, where the predicate narrows to an intersection with a record the union does not hold, stays refused (row `merged`), although the plain read `k._tag` there is emitted. No wrong value; no task filed.
- Next: the reviewer runs the translate suite once.

### 2026-12-25T00:04Z · wf152-rev-T-P6-158 · review → done (approved, §9.2)
- Diff against Goal, Instructions and Out of scope: conforms; tracker diff empty; `node scripts/check-plan.mjs --touches-diff T-P6-158` → exit 0. Deviation 1 (`model-run.ts`, step 3 of the instructions) accepted. The open point (`isMore(k) && k._tag === "q"`) is a refusal and gives no wrong value: accepted.
- Added by the reviewer: two rows of the reference run in `constants.ts`, `absent` and `held` (`k?._tag === "q"` on an absent and a present option). `absent` kills "`isRec(v) &&` dropped in `tagEq` of `model-run.ts`", which survived the test before it.
- Acceptance: the test of the task → exit 0, 4 passed; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 250 files, 3801 passed (record 0134eaaed26bc44f); `pnpm check` → deferred to the sentinel (§9.2)
- Mutations of the reviewer (killed by the test of the task, with its new rows): the comparison skipped for a whole union; skipped for an option; `union.tagField` read in place of `_tag`; the read compared with itself; `model-run.ts` reading `kind`; `!==` there; `isRec` dropped there. Survivors, both equivalent: `strict: false` (the translator never reads `strict`), and `none: "null"` in place of `"undef"` (both are carried by `Option`, and the other operand is a string).
- Probes (throwaway, emitted text read and compiled in Lean): aliases of the union and of a variant, interfaces, a generic record, `!`, a cast, `let`, an early return, `some`, a chain of two `?.`, unions where both `kind` and `_tag` discriminate (`_tag` is taken, unchanged), members shared by a union on `kind` and one on `_tag` in both name orders with their options (guarded against Node). No wrong value. A whole-union `switch (k._tag)` and `filter((k) => k._tag === "q")` are refused.
- Pre-merge gate on the tree rebased onto `7896d46ce` (tree `346e7bfd3f09806afd9c39e4d27dbdd1ec974994` before this entry): the translate suite above; check-steps 53, 74, 75 → exit 0; the static steps of §9.2 rule 3 → exit 3 (their pass); the eight cross-package test files named by the wave → exit 0, 312 passed; `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs` → exit 0 each
- R4: no regenerated artifact listed, none changed
- Hubs: `hub packages/translate/src/expr.ts: clean` with `tsl/T-P6-134-narrowing-filters`; that branch conflicts in `fixtures/README.md` (both append a row): T-P6-134 keeps both rows when it rebases
- Baseline-only: yes (no failure)
- Flakes: none
- After `main` moved to `a637a502f` (T-P6-147, `packages/front/src/types/map-type.ts`): rebased; the test of the task, `object-prototype-field`, `vitest-projects` and the six translate test files with a field of an `Object.prototype` name → exit 0, 146 passed; typecheck, TSIR goldens, corpus and loop examples `--check` → exit 0; static steps → exit 3 (their pass)
