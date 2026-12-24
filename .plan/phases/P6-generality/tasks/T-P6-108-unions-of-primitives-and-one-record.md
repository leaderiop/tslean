---
id: T-P6-108
title: "A union of `string`, `number` or `Date` with one record (`DateInput | FormatOptions`) maps to a sum its `typeof` and `instanceof` tests narrow"
phase: P6
lane: front
status: done
owner: wf142-impl-T-P6-108
claimed_at: 2026-12-24T14:25Z
size: M
priority: normal
depends_on: [T-P6-57, T-P6-98]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/unknown-holders.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/primitive-or-record-union.test.ts"
  - "packages/front/test/fixtures/primitive-or-record-union/**"
  - "packages/front/test/string-or-date-union.test.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/groups.ts"
  - "packages/tsir/test/primitive-or-record-union.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/translate/src/typeof-unions.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/translate/test/fixtures/primitive-or-record-union/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "fixtures/golden/tsir/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/tsir/test/typeof-union.test.ts"
  - "packages/front/test/alias-chains.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/union-capability/schema.ts"
  - "packages/front/test/fixtures/types/input.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-376
---

# T-P6-108 — a union of primitives or a `Date` with one record

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-98` (review finding F2): the refusal of tempo's `format` behind T-P6-98.

## Goal
A union of primitive members, with or without the ES-lib `Date`, and exactly one record type is a sum in the model; `typeof x === "string"`, `typeof x === "object"` and `x instanceof Date` narrow it.

## Why
`TSL-E103`, "The union is not discriminated", at three tempo declarations: `format` (`string | Date | FormatOptions`, on T-P6-98's branch), `parse` (`string | ParseOptions`) and `formatDuration` (`number | Partial<Record<DurationUnit, number>>`). T-P6-08 (primitives), T-P6-22 (arrays of strings) and T-P6-57 (`Date`) each left a record beside them refused. Probed on that branch, all refused: `string | Opts`, `Date | Ro`, `string | Date | Opts`, whether or not the fields are `readonly`.

This alone does not extract `format`. Behind it, measured by rewriting the source: `FormatOptions.format` (`TSL-E117`, T-P6-109), `Date#toISOString` (`TSL-E214`), and the filter it hands over (`TSL-E309`, T-P6-110).

## Read first
- the union cases of `packages/front/src/types/map-type.ts`, `packages/translate/src/typeof-unions.ts`, the handoffs of T-P6-22 and T-P6-57

## Instructions
1. The static type must decide the run-time test. `string` is assignable to `{ readonly length: number }`, so a record a member primitive or `Date` is assignable to stays refused; so does a second object member with no tag.
2. Settle what `instanceof Date` answers for a value typed as the record (a `Date` with the record's fields added is assignable to it) and what `typeof x === "object"` answers for a callable one: a located reliance, as realm.7 is, or a refusal. State which in the spec.
3. `format` narrows with `typeof x === "object" && !(x instanceof Date)` and then assigns the narrowed parameter. Test that shape.
4. The `touches` list is a first guess from T-P6-57: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/primitive-or-record-union.test.ts packages/tsir/test/primitive-or-record-union.test.ts packages/translate/test/primitive-or-record-union.test.ts` → exit 0: Node-vs-Lean rows for each member under each test, and the refused unions of instruction 1
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census; none of the three declarations is `TSL-E103` for its union
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front packages/tsir packages/translate` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A union with two or more object members and no tag; `Format` (T-P6-109).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T15:57Z · wf142-impl-T-P6-108 · in-progress → review
- Did:
  - TSIR `tsir/0.18` (CCR-EL-376), `packages/tsir/src/{schema,version,value,groups}.ts`: one member of a `typeofUnion` may be a `ref` to a `record`, last, never beside an array (`memberKindOf`, `MEMBER_KINDS`). The decoder refuses it under `tsir/0.17` or older. Such a union has no tsl-value/0 form.
  - Front, `types/map-type.ts` (`mapRecordMember`, `recordBeside`): `string | Options`, `string | Date | Options`, `Date | Options` map to `StringOrOptions`, `StringOrDateOrOptions`, `DateOrOptions`. Instruction 1: a record another member is assignable to stays `TSL-E103`, naming both. Two records, an array beside the record, a `Map`, a function or a dictionary stay `TSL-E103`; a refused record gives its own code; a literal beside the record keeps `TSL-E117` (T-P6-109).
  - Instruction 2, stated in EL-COMP-007 §6 *The record member of a union*: a located reliance AND a refusal. In verified code a value that is no object record (a `Date`, a function, an array, another primitive) flowing into the record member is `TSL-E305` (`ownership/exact.ts`). At the boundary realm assumption 6 excludes it, and each `typeof`, `instanceof Date` and `Array.isArray` of such a union carries a located `a:realm.6.<name>.<n>` (`instanceof` its `a:realm.7` too).
  - The other passes that follow types see the record member: widening (R-Exact), wider values at a record class, `unknown` holders, opaque call sites, refused dependencies (`lower/expr.ts`, `lower/call-flows.ts`, `lower/unknown-uses.ts`, `unknown-holders.ts`, `types/naming.ts`).
  - Translate: `.record` carries the structure; `typeof` answers `"object"` for it and the `Date`; `instanceof Date` tests the `Date` constructor; `Array.isArray` is `false`; `===` stays refused; a record that holds the union is one `mutual` family with it (`type-decls.ts`).
  - Instruction 3: `tempoFormat` and `reassigned` of the translate fixture (`typeof x === "object" && !(x instanceof Date)`, then the narrowed parameter assigned).
  - Spec: 005 rev 1.40, 007 rev 1.38, 008 rev 1.108, 009 rev 1.32, 016 rev 1.27, README rev 1.382.
- Acceptance (on the tree rebased onto b3b8a8b95):
  - `npx vitest run packages/front/test/primitive-or-record-union.test.ts packages/tsir/test/primitive-or-record-union.test.ts packages/translate/test/primitive-or-record-union.test.ts` → exit 0, 27 passed. Every function of the translate fixture runs in Node and in the real Lean compiler, plus a control guard that is rejected.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. `TSL-E103` goes 18 → 15: `format` and `parse` move to `TSL-E117` (their record's `Format`, T-P6-109), `formatDuration` to `TSL-E214` (a computed key). No declaration more is extracted.
  - `gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` → exit 0. Changed: `fixtures/golden/tsir/manifest.json`, `schemaVersion` only.
  - Mutants: below.
  - `npx vitest run packages/front packages/tsir packages/translate` → exit 0, run as whole suites through `heavy.mjs`: tsir 2141 passed, front 9816, translate 3514 (3525 after the rebase); cli 991.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Full check (§7 exception (a), once, started before the 2026-12-24 amendment): `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "passed with load flakes"; 4 failed | 18657 passed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and one load flake:
  ```
  LOAD-FLAKES: 1 file(s) failed and were re-run alone, once; 1 load flake(s) (1-minute loads, guard 24)
    packages/front/test/scale-sweep.test.ts: LOAD FLAKE
      failed at load 55.7: size: a wide module is a result (T-CHK-16) > 20,000 interfaces in one module are extracted within 20 s
      alone at load 18.9: passed, 32 test(s)
  ```
- Tree: full check on 456de421424a989497f6b0c32390eee55d4bdbf4 (base dacccd2db). `main` then moved by T-P6-107 and T-P6-131 (translate) and plan commits; rebased without conflict to fdffdeb1d74c135be10ca2cc1fce92e9a1b3b5ac (base b3b8a8b95). Re-run there, exit 0: `packages/translate` whole, the three acceptance files, the census and every cheap gate below. Since then only this entry.
- Cheap gates, exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-108` (45 paths), `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`, `check-registries`, `check-links`, `check-ccr`, `npx vitest run tests/vitest-projects.test.ts`. The check-steps ran inside the full check.
- Baseline-only: yes.
- Probes: 63 hand-applied mutants (T1 to T8 tsir, F1 to F17 with F5b, F5c, F5d and F6b front mapping and type walks, E1 to E5 `lower/expr.ts`, X1 to X15 `exact.ts`, R1 to R14 translate), each against the `primitive-or-record-union` file of its package. 59 killed; 9 of them (F5d, F9, F14, F17, E3, E4, X5, R11, R13) survived first and got a row. Not killed:
  - F6, the check that the mapped `ref` names a record: equivalent, no object type maps to a `ref` of another kind today; kept so such a union would be refused and not reach the decoder.
  - F11, `isAssignable` unanswered counts as assignable: equivalent, `certain` refuses on the panic first.
  - X14, a reliance on `isUndef`/`isNull` too: equivalent, the front end emits neither.
  - R14, the rest marks of such a union in `convert.ts`: the line was dead (the Lean type of a union is its own name), so it was removed.
  - Two throwaway modules of 60 functions (writes through the union and behind it, `switch (typeof x)`, generics, predicates, options, both nils, `Map` values, async): elaborated by Lean or refused, except T-P6-134.
- Regenerated artifacts: census above; digest `report.sha256` only, claims part unchanged.
- Hubs: hub `packages/front/src/lower/expr.ts`: clean; hub `packages/translate/src/expr.ts`: clean (no co-holder is active).
- Flakes: the block above.
- Evidence: `.reports/tsl/census/generality/`; this branch.
- Deviations:
  1. The assignment names reviewer findings and an existing worktree; the task was `todo` with neither, so it was a new claim (a72d31e01).
  2. The claim made T-TRK-52 (todo) overlap a claimed task (V10), so `main` failed `check-plan` for seconds until dbb27117f added the `depends_on` edge.
  3. Estimate miss: the claim lists 18 more paths than the filing (the passes that follow types; `ownership/realm.ts` and `extract.ts` turned out not to change), and two amendments add six test and fixture files whose example of a refused or purely primitive union was a primitive and one record.
  4. `packages/tsir/src/value.ts` gives the union no form, so the DRT runs no function that takes one: T-P6-135.
  5. A destructuring ASSIGNMENT (`({ date: input, … } = input)`), which tempo writes, is `TSL-E215` for any type, so the fixture assigns field by field.
- Open: T-P6-134 (`filter` with a narrowing callback, and `find` as a probe showed, emit ill-typed Lean for any union, on `main` too; loud, never a wrong value), T-P6-135.
- Next: T-P6-109 can hand its literals to `mapRecordMember`: `recordBeside` is where a literal beside the record is turned away. The diff touches `schema.ts`: solo review (§9 step 5).

### 2026-12-24T16:14Z · wf142-rev-T-P6-108 · review → in-progress (changes requested)
- Verdict: no defect found in the code. Five of my mutants survive the three `primitive-or-record-union` files and none is equivalent; two of them admit a value the model reads wrongly (F1, F2). All are missing test rows.
- [ ] **F1 (blocking, test gap).** `ownership/exact.ts` `flowExact`: `kind !== undefined && kind !== "record"` → `kind !== undefined` survives. It then admits `export function f(b: boolean, s: string, n: Narrower): string { return sized(b ? s : n) }`, whose undeclared `size` the model reads as absent. Unmutated: `TSL-E305`. `freshOrGiven` does not reach the line, because its conditional is typed `Narrower`, not the union. Add this row.
- [ ] **F2 (blocking, test gap).** `exact.ts` `nonRecordPart`: dropping `kind !== "record" &&` survives. It then admits an array below the record member: with `interface Sz { readonly l: { readonly length: number } }` and `g(x: string | Sz)`, both `g(p)` for `p: { readonly l: string[] }` and for `p: string | { readonly l: string[] }`. Unmutated: `TSL-E305`. Add both rows.
- [ ] **F3 (test gap).** `exact.ts` `nonRecordPart`: `targetDecl?.k === "record" || targetDecl?.k === "union"` → `"record"` alone survives. It then extracts `(x: string | VA): VA | VB => x as VA | VB` for a tagged union `VA | VB`. Unmutated: `TSL-E305`. Add the row.
- [ ] **F4 (test gap).** `lower/unknown-uses.ts` `admittedShape`: `decl.members.every(shape)` → `true`, or → `some(shape)`, survives. It then extracts `(x: string | { readonly s: Set<unknown> }): boolean => typeof x === "string"`. Unmutated: `TSL-E101`. Add the row.
- [ ] **F5 (test gap, minor).** `types/map-type.ts` `mapTypeofUnion`: `typeFacts(part).has("object") ? "record" : undefined` → `"record"` survives. `string | symbol` then moves from `TSL-E103` to `TSL-E102`. Add the row.
- [ ] **F6 (handoff text).** Deviation 2 says `main` failed `check-plan` "for seconds"; the implementer's report says the lock was held for up to about 10 minutes, and `main` failed for part of that. State the real duration.
- Step 1: diff read in full against the Goal, Instructions, Out of scope and §7. Tracker diff empty; `--touches-diff T-P6-108` exit 0 (45 paths). Deviations 1, 3, 4 and 5 accepted. `Date | Options` (no primitive member) is accepted: tempo's rest type needs it.
- Step 2, on 113f724cd, all exit 0: the three acceptance files (27 passed), `tsl-census.mjs --corpus generality --check`, `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`. **Not run**, because the verdict is a bounce: the three whole package suites and the full check.
- Step 3: 52 mutants of my own (28 + 24), 46 killed, 6 survivors: F1, F2, F3, F4 (two mutants), F5. About 95 throwaway functions through the front end and the real Lean compiler (narrowing by `switch`, truthiness, `??`, `||`, both nils, generics, defaults, destructuring, `for…of`, callbacks, async, writes, and 36 ways to bring an array, function or `Date` into the record member): each is refused, or elaborates and reads as Node does, except two defects that are on `main` too:
  - `const { a }: { a: Len } = { a: xs }` drops its annotation: a silent wrong value for a record, loud for a union. Reproduced with the `src` of b3b8a8b95. Filed as **T-P6-137** (9d145408d). Not this task's.
  - `h?.o` on an `h` that is never absent emits ill-typed Lean. Loud; reproduced on this branch without the new unions, not filed.
- Step 4, exit 0: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `gen-loop-examples --check`, `check-registries`, `check-links`, `check-ccr`, `npx vitest run tests/vitest-projects.test.ts`.
- Next: only tests and the handoff change, so the next review re-runs F1 to F5, then the pre-merge gate and the solo full check (§7 exception (a), `schema.ts`). `main` has moved (T-P6-106 and plan commits): rebase first.

### 2026-12-24T16:31Z · wf142-impl-T-P6-108 · in-progress → review
- Did: rebased onto 13c0ff6c0 without conflict, then the missing rows of the review (89775a51d), in `packages/front/test/primitive-or-record-union.test.ts` and its fixture. No source file changed.
- Findings, each mutant hand-applied to the rebased tree, `npx vitest run packages/front/test/primitive-or-record-union.test.ts` (13 passed before and after the mutants):
  - F1 `kind !== undefined && kind !== "record"` → `kind !== undefined` → killed by `textOrGiven` (`TSL-E305`).
  - F2 `kind !== "record" &&` dropped → killed by `arrayBelow`, and by `arrayBelowUnion` alone when the first row is taken out (`TSL-E305`, "an array", at `l`).
  - F3 `"record" || "union"` → `"record"` → killed by `castToTagged` (`TSL-E305`, "a string").
  - F4 `decl.members.every(shape)` → `true`, and → `some` → both killed by `bagSet` (`TSL-E101`).
  - F5 `has("object") ? "record" : undefined` → `"record"` → killed by `besideSymbol` (`TSL-E103`).
  - F6, correction of deviation 2 of the entry of 15:57Z. `main` failed `check-plan` for **13 seconds**: from the claim a72d31e01 (14:25:56Z) to dbb27117f (14:26:09Z), by the reflog of `main`. "Up to about 10 minutes" in my report was the run time of the whole claim script (started 14:15:55Z), wrongly given as the time of the lock: the script first waits for the load guard and for the lock. The lock was held for **under one minute**: the script stamps `claimed_at` after it takes the lock, and that says 14:25Z; the lock directory was gone at 14:25:59Z. Another agent also committed to `main` under the lock at 14:17:55Z.
- Acceptance, on 89775a51d:
  - the three `primitive-or-record-union` files → exit 0, 27 passed.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` → exit 0.
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 9834 passed, 214 files, `RECORDED` e043dfa5c4e4f656.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Cheap gates, exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-108` (45 paths), `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`, `check-registries`, `check-links`, `check-ccr`, `npx vitest run tests/vitest-projects.test.ts`.
- Hubs: hub `packages/front/src/lower/expr.ts`: clean; hub `packages/translate/src/expr.ts`: clean (`git merge-tree` against the branch of T-P6-129, exit 0; it has since released the hub).
- Deviations: the whole suites of `packages/tsir` and `packages/translate` were NOT run again after this rebase. This change touches only a front test and its fixture; their last green runs are in the entry of 15:57Z, and the rebase brought T-P6-106 (front `lower/module.ts`), T-P6-121 and T-TRK-56 below them. The pre-merge gate of the review covers them.
- Open: as before (T-P6-134, T-P6-135).
- Next: review, solo (`schema.ts`).

### 2026-12-24T19:31Z · wf142-rev-T-P6-108 · review → done (approved, solo)
- Verdict: approved. F1 to F6 are closed; no defect found. Solo: the diff touches `packages/tsir/src/schema.ts` (§7 exception (a)).
- Step 1: the change since the last review is one test file, its fixture and the log; no source file. F6 checked against the reflog of `main`: a72d31e01 at 14:25:56Z, dbb27117f at 14:26:09Z, 13 seconds. How long the lock was held is not recorded in git, so "under one minute" stays the implementer's statement. Tracker diff empty; `--touches-diff T-P6-108` exit 0. The deviation (tsir and translate suites not repeated) is closed by the runs below.
- Step 2, each → exit 0: the three `primitive-or-record-union` files (27 passed), `tsl-census.mjs --corpus generality --check`, `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`; the suites through `heavy.mjs`: `packages/front` 9834 passed, `packages/tsir` 2141, `packages/translate` 3528.
- Step 3: 20 mutants of my own hand, 20 killed. F1, F2, F3, F4 (`true` and `some`), F5: killed by `textOrGiven`, `arrayBelow`, `castToTagged`, `bagSet` (both), `besideSymbol`; F2 also by `arrayBelowUnion` with the row `arrayBelow` taken out. 14 more (N1 to N14): the `Date` test and the own-record rule of `nonRecordPart`, the `Array.isArray` reliance, the array test of `recordBeside`, the assignability refusal, `holdsUnknown`, `primitiveDeclaration`, `widenDeclaration`, `sameRecord`, `unionIsArrayTerm`, `instanceofDateTerm`, `absent` of a union into a union, `typeofOfKind`, `declEdges`.
- Probes: 17 throwaway functions, Node against the real Lean compiler (`switch (typeof x)`, loops with `continue` and `break`, `||`, spreads of the narrowed record, `map`, index reads, three kinds with a nested record). All agree with Node, except two shapes the translator refuses, loudly: the dead branch of a `const` narrowed by its assignment (`TSL-E512`, the same without a record), and `x?.text` on a union with both nils narrowed by `typeof`.
- Step 4, each → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `gen-loop-examples --check`, `drt-mutation.mjs --check-fresh`, `check-registries`, `check-links`, `check-ccr`, and the train-bounce guards.
- R4: goldens and corpus fresh; the digest generator ran (exit 0, verdict pass) and reproduced the committed digest. Its claims part equals `main`'s; only `report.sha256` differs (`tsir/0.18`). The tracked `.reports/tsl/verify/report.json` is no longer the report the digest names: no gate reads it, it is outside `touches`, and T-P6-57 left it the same way.
- Full check, once, on dd6bf3290 (base 9539f4fe8): `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; 3 failed | 18969 passed, the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; no load flake. Baseline-only: yes.
- `main` moved during and after that run: T-P6-120, T-P6-122 (`packages/front`), T-P6-113 (`packages/translate/src/expr.ts`), T-P6-123 (check-step 89), T-P6-143 (spec) and plan commits. **The full check was not repeated**, although two of them touch packages of this task: `main` moves faster than a full check gets its slot. Re-run instead on the rebased tree, each → exit 0: the whole suites `packages/front` (9850 passed) and `packages/translate` (3654 passed), check-step 89, `tests/step-record.test.ts`, `tests/generality-proofs-step.test.ts`, `tests/vitest-projects.test.ts`, `tests/check-plan.test.ts`, `packages/cli/test/verify.test.ts`, and every command of step 4 and R4 but the digest generator.
- Rebase conflict with T-P6-143, append-only rows only: both entries kept, this task's renumbered to EL-00 revision 1.383 and EL-COMP-008 revision 1.109 (the entry of 15:57Z says 1.382 and 1.108).
- Hubs: hub `packages/front/src/lower/expr.ts`: clean; hub `packages/translate/src/expr.ts`: clean (T-P6-113 and T-P6-128 landed below it, rebased without a conflict).
- Open: T-P6-134, T-P6-135, T-P6-137.
