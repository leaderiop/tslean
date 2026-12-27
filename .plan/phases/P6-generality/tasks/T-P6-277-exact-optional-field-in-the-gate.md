---
id: T-P6-277
title: "The DRT gate gives a spread source an explicit `undefined` in an optional field, which its type does not allow: a false divergence"
phase: P6
lane: drt
status: done
owner: obj-O1-277
claimed_at: 2026-12-27T02:50Z
size: S
priority: critical-path
depends_on: [T-P6-208, T-P6-293, T-P6-295, T-P6-383]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/exact-optional-field.test.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/cli/test/drt-exact-optional-field.test.ts"
  - "packages/cli/test/fixtures/exact-optional-field/**"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/optional-undefined-marker.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/ownership/exact.ts"
  - "spec/components/007-ownership-tier1.md"
  - "packages/front/test/optional-undefined-marker.test.ts"
  - "packages/front/test/fixtures/optional-undefined-marker/**"
  - "packages/front/test/nilable-union-alias.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/verify/report.json"
  - "proof/TsLeanProofs/SchemaStructWidening.lean"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "packages/front/test/spread-with-an-empty-array.test.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-406
---

# T-P6-277 — an optional field that is there and `undefined`

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf185-impl-T-P6-254, from a fixture of T-P6-254. A gate that reports a divergence where the translation is right.

## Goal
The DRT gate samples only values the declared types allow.

## Why
```ts
//@ exact a
//@ exact b
export function mergedOf(a: { readonly rec: number }, b: { readonly rec?: number; readonly mk: number }): { readonly rec: number; readonly mk: number } {
  return { ...a, ...b }
}
```

Under `exactOptionalPropertyTypes` the gate calls it with `[{ rec: 0 }, { rec: undefined, mk: 0 }]` and reports a confirmed divergence: Node gives `{ rec: undefined, mk: 0 }` ("unencodable result: $.rec: expected a number, got a undefined"), Lean `{ rec: 0, mk: 0 }`. Measured (`runDrt`, seed 0x254, 17 cases of 40). The input is ill-typed: `rec?: number` admits no `undefined` under that flag, and a field declared `rec?: number | undefined` is refused as a spread source (`TSL-E216`, EL-COMP-005). The function runs through its helper in the fixture of T-P6-254, so the gate does not see it there.

## Read first
- `packages/drt/src/arbitrary.ts`: how an optional field of a record is drawn
- `spec/components/005-tsir-v0.md`, the node `spreadMerge`; `spec/components/009-drt-encoding.md`, the equivalence of an absent field and one that is `undefined`

## Instructions
1. Red first: the function above, and the same through a nested record, a union's variant and an array.
2. Find out what the TSIR says of a field that admits `undefined` when present, and draw a present `undefined` only there. Where the flag is off, `rec?: number` does admit it: say what the gate does then.

## Acceptance criteria
- [x] `npx vitest run packages/drt/test/exact-optional-field.test.ts` → exit 0, red before the fix (exit 0, 6 passed; without the generator's part of the fix 4 of the 6 fail)
- [x] Hand-applied mutants of the changed rule are killed (48 mutants: 43 killed, 3 equivalent, 2 guard one thing and are killed together; list in the handoff)
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The emission of a spread of several sources.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T07:19Z · wf188-impl-T-P6-277 · claimed → blocked
- Measured on 0a99db1d3 (`runDrt`, seed 0x254, 60 cases, the function of *Why* with the fields `n` and `m`): 20 confirmed divergences, each with `n` present and `undefined`.
- Instruction 2, the answer: the TSIR says nothing. `rec?: number` and `rec?: number | undefined` are one field, `{ type: num, optional: true }`; the front strips the `undefined` (`mapPropertyField`). The checker does tell them apart: an exact optional property has the *missing* type beside its own, the other the type `undefined` (through an alias, `Partial`, a generic instance and an intersection too), and with the flag off every optional property has the type `undefined`.
- Not taken: drawing no present `undefined` at all. It is one line, and it would hide what the gate is for where the type admits the value: the front refuses each construct that tells a present `undefined` from an absent key (TSL-E216, TSL-E246, TSL-E201), and only such a draw checks that the list is complete.
- So the field says it: a marker on an optional field whose present value may be `undefined` (`tsir/0.19`), written by the front from the checker, read by the generator. estimate miss: 6 `src` files and two packages more.
- Blocked by T-P6-208, which holds `types/{naming,map-type,collect,structural}.ts` (PROTOCOL §6.3 c). Unblocking condition: T-P6-208 `done`; then rebase onto `main` and resume. The TSIR, checker-adapter and generator parts are prepared meanwhile: no active task holds their files.

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `priority` normal → critical-path: T-P6-298, T-P6-313 and T-P6-316 wait for it. T-P6-208, the task it was blocked on, is done.

### 2026-12-26T14:07Z · wf189-impl-T-P6-277 · blocked (still): waits for T-P6-293 and T-P6-295
- T-P6-208 and T-P6-212 are done and the branch is rebased onto them, the front part included. One corpus record holds a field that admits a present `undefined` (`signerRole` of `apps/schema-struct-widening.ts`), so its anonymous name changes, and with it the corpus text, one proof that names it (check-step 76 red until it is edited), the verify report and the DRT pin.
- `node scripts/drt-mutation.mjs --check-fresh` exits 1 on the branch and 0 on `main` (D-22 M1), so `mutation.json` is regenerated here. T-P6-295 holds it and `verify/report.json`; T-P6-293 holds `drt/pr.json` (PROTOCOL §6.3 c). Unblocking condition: both `done`; then rebase, run the generators in order (goldens, corpus, digest and verify report, DRT pin, mutation report) and hand off.

### 2026-12-26T16:11Z · wf189-impl-T-P6-277 · blocked: what is ready on the branch, and what is left
- Ready and committed on `tsl/T-P6-277-exact-optional-field` (on `main` at e95443aad): the marker, the generator, the front, tests, spec, goldens, corpus, the proof's new name. The worktree `tsl-T-P6-277-draft` is absorbed and holds nothing more.
- Runs on that tree, exit 0: 38 test files (2681 tests), then 56 (1319 tests, `mutation-expr-s01` to `s10`, the panic sweeps and `drt-exact-optional-field` included); `pnpm typecheck:packages`; front hygiene; the goldens, corpus and loop-example `--check`; the three spec checks; check-steps 71 (both), 73, 75, 76 (after the proof edit), 79, 80-lake-oracle, 81, 82, 83, 84, 85, 88.
- 29 hand mutants: 26 killed. `present-nonundef-none` is equivalent: an option whose `none` is `null` in an optional field has no codec (TSL-E123 in the front). `same-named` and `signature` guard the same thing twice, and both together are killed. Script: `/home/yopu/.local/state/tslean-drafts/T-P6-277/mut277.py`.
- Left, in this order, once T-P6-293 and T-P6-295 are `done`: rebase; goldens, corpus, digest and verify report, DRT pin (`ts-lean drt --profile pr`); check-steps 72, 74, 76, 80-drt-pr, 86; one full `node scripts/drt-mutation.mjs --jobs 3` (about 3 hours); the targeted tests again; handoff to review.

### 2026-12-26T20:49Z · wf196-impl-T-P6-277 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/front/src/ownership/exact.ts`, `spec/components/007-ownership-tier1.md`: two types in place that differ by the marker are two records, so a value made at one and read by `JSON.stringify` or `Object.keys` at the other was refused TSL-E305, and it was accepted before. The same for the argument of `new Map` is T-P6-396.

### 2026-12-27T01:03Z · wf196-impl-T-P6-277 · stays blocked (PROTOCOL §6.3 (c))
- T-P6-293 and T-P6-295 are done. While this task was blocked its files were free, and two other owners claimed some of them:
  - `obj-O5`: T-P6-279, T-P6-305, T-P6-349 hold `types/map-type.ts`, `types/naming.ts`, `types/structural.ts`, `lower-panic-sweep.ts`. Their branch `tsl/O5-one-type-of-a-union` rewrites `recordKey`, `anonymousRecordIdentity` and `mapUnion`, which the marker of this task passes through.
  - `obj-O7`: T-P6-383 holds `packages/front/src/tsapi.ts` and `lower-panic-sweep.ts`.
- **Unblocking condition:** T-P6-279, T-P6-305, T-P6-349 and T-P6-383 `done`. Then set this task `claimed` in the first plan commit, so that its files are held.
- The fix is written and is on `tsl/T-P6-277-exact-optional-field`, rebased onto `main` at 8c5b9d42a.

### 2026-12-27T02:47Z · wf196-impl-T-P6-277 · stays blocked (the 2 hours of waiting are over)
- T-P6-383 is done. T-P6-279, T-P6-305 and T-P6-349 (`obj-O5`) are active: their review of 02:36Z asks for changes. They hold `types/map-type.ts`, `types/naming.ts` and `types/structural.ts`; `git merge-tree` of the two branches conflicts in these three files and in `spec/README.md`. Correction of the entry above: `lower-panic-sweep.ts` was no longer held by `obj-O5` or `obj-O7` when that entry was committed.
- **Branch:** `tsl/T-P6-277-exact-optional-field` at 67c8a8089, two commits on `main` 8c5b9d42a (the earlier commits are folded into the first). Worktree `../tsl-T-P6-277`. The worktrees `-draft` and `-base` are removed.
- **New since the last implementer:** R-Exact compared types with `sameType`, so a value read by `JSON.stringify` or `Object.keys` at a type that differs by the marker alone was refused. `sameKeys` in `ownership/exact.ts` asks for the same field names in the same order with the same optionality, and compares the types only in the deep reading (EL-COMP-007 revision 1.50).
- **Run at 27924cc96** (all exit 0): `pnpm typecheck:packages`; `record-tsir --check` (401); goldens (53) and corpus (158) `--check`; front hygiene; the three spec checks; 14 targeted test files, 1024 passed.
- **Run before the rebase over the final T-P6-293, not repeated since:** 193 affected test files, 188 passed. Of the 5 that failed: `drt-gate` and `schema-domain-report` wait for the new `pr.json`; `optional-undefined-marker` and `spread-with-an-empty-array` met T-P6-293 and pass now; `unsound-programs-open-tasks` was red without this task and passes now. Check-steps 71 (both), 72, 73, 74, 76, 77, 79, 82, 83, 84, 85: ok.
- **DRT mutation (D-22):** `node scripts/drt-mutation.mjs --jobs 3` → exit 0: "600 mutants: killed 416 (4 by the nightly profile), survived 0, equivalent 6, uncompared 171, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %". Every mutant has the status it has on `main`. It ran at 2e19dba9e, a commit from before the folding. The report is on the branch and `--check-fresh` → exit 0 (corpus 4d7384eaa4f1ba4d). It took about 4 hours, most of it on 5 mutants that time out: do not run it again while `--check-fresh` exits 0.
- **Mutants by hand:** `exact.ts` 19, 17 killed, 2 equivalent (`none-kind`, `tagField`). The marker and the generator 29, 26 killed; `present-nonundef-none` is equivalent; `same-named` and `signature` guard one thing twice and are killed together.
- **Lost programs:** `new Map<K, V>(entries)` where the two value types differ by the marker (`TSL-E205`, loud): T-P6-396. **Found:** `JSON.stringify` of a class instance held at a plain type ignores `toJSON`, silent: T-P6-395.
- **Left, in order:** (1) wait for the three tasks of `obj-O5`; (2) claim in the first plan commit, so that the files are held; (3) rebase. `recordKey` must keep both parts, the marker of a field and `tagged` of a variant; take the recordings of `main` and run `record-tsir.mjs --all`; (4) `--check-fresh`; (5) regenerate the digest, `verify/report.json` and `drt/pr.json`, none of which is done, and list each change of the claims part against `main`; (6) the affected tests and the check-steps again, with 75, 80, 81, 86 and 88; (7) hand off. No acceptance criterion is ticked yet.

### 2026-12-27T02:50Z · obj-O1-277 · blocked → claimed
- By a decision of the orchestrator this task goes before the slice of `obj-O5`, which is being rebuilt: T-P6-279, T-P6-305 and T-P6-349 leave `depends_on`, and give up `types/map-type.ts`, `types/naming.ts`, `types/structural.ts` and `lower-panic-sweep.ts` for now.
- Shared, by the same decision: `packages/drt/src/arbitrary.ts` with T-P6-352, the function `buildRecordAt` included (this task merges first, T-P6-352 rebases over it); `packages/front/src/ownership/exact.ts` with T-P6-344 and T-P6-398, `spec/components/007-ownership-tier1.md` with T-P6-299, T-P6-322 and T-P6-344, and `spec/components/009-drt-encoding.md` with T-P6-352, in other functions and sections.

### 2026-12-27T10:14Z · obj-O1-277 · claimed → review
- **Rebase:** on `main` at 2c5ee0f3d. Conflicts in `spec/README.md` only (revision 1.434). The branch changes nothing in `packages/front/src/lower` or `packages/translate/src`, so no old copy of a moved function came back; `moved.cjs` finds 0 declarations in another file. The recordings that T-P6-388 and T-P6-274 brought are made again at `tsir/0.19`.
- **Changed since 67c8a8089:** `packages/cli/test/drt-exact-optional-field.test.ts` reads recordings and starts no front end. The guard of T-P6-370 (`translate-front-free-guard`) asks for it and was red. Same assertions.
- **Reports, claims part against `main`** (`jq '{verdict, steps, summary, register, theorems}'`), two differences: the step detail says `tsir/0.19`, and the record `RecordMeaningSignedAtSignerIdSignerRole` has another hash in its name, because `signerRole` admits a present `undefined`. Verdict pass, 956 of 956 theorems PROVEN, no status and no register id changed. The verify report was made again after `drt/pr.json`, which it reads; the digest follows it.
- **`drt/pr.json`:** PASS, 0 divergences. Two TSIR hashes. `describeSignature`: ok 124 → 112, outside the model 76 → 88 (`nonIntegral` 39 → 52, `unsafeNumber` 37 → 36), a rise of the outside pin: its cases are other random draws, since an optional field is drawn in another way, and its Lean text changes by the name of the record alone. `distinctInputs` of six functions. One more line in `blindSpots`, which T-P6-315 added to the source without making this report again.
- `drt/mutation.json`: `--check-fresh` → exit 0 (corpus 4d7384eaa4f1ba4d, 600 mutants), no new run.
- **Tests:** `npx vitest run --maxWorkers=8` over 172 affected files, all guards and source readers included → exit 0, 5933 passed. It ran at 5000495af; after it `main` brought plan files, `scripts/check-plan.mjs` and `tests/check-plan.test.ts` only.
- **Check-steps**, each alone, exit 0: 10, 11, 12, 13, 53, 60, 65, 66, 67, 70, 71 (both), 72, 73, 74, 75, 76, 77, 79, 80 (both), 81, 82, 83, 84, 85, 86, 88. After the last rebase, 10 again (exit 3, its pass). `record-tsir.mjs --all` wrote what is committed; the three spec checks → 0; `check-plan.mjs --touches-diff T-P6-277` → all inside.
- **Outputs:** "compare-outputs: 616 of 621 programs changed (outcome 21, TSIR 616, Lean 21); 5 new, 0 gone; 1 with an error thrown on both sides; 7ed4e85be → worktree". Every TSIR has the new version. The 21 were read at full width: no declaration is refused that was accepted. They are records with another name, records that are now two (7 fixtures), and in `panic` and `spread-with-an-empty-array` a result at another declared record of the same shape.
- **Mutants:** the 48 of the entries above ran on earlier trees; the code they change is the same. Run again now: `true ? fc.oneof(` in place of `field.admitsUndefined ? fc.oneof(` → 4 tests of `exact-optional-field` and the end-to-end test fail.
- **Lost programs:** `new Map<K, V>(entries)` and `new Map<K, V>(m)` whose two value types differ by the marker. The refusal is located at the call and says why: "new Map: a mismatched element type: the entries' key or value type differs from the constructed Map's" (T-P6-396). 32 functions that bring such a value into a place in other ways (`concat`, `push`, `Array.from`, spreads, `flat`, `splice`, `Object.entries`, a callback, a conditional, and others) were compared on this branch and on `main` at 900896740: these two are the only difference (8 others are refused on both sides, with the same codes), and what is extracted builds in Lean.
- **For who rebases over this:** `obj-O5` conflicts in `types/map-type.ts`, `types/naming.ts`, `types/structural.ts` and `spec/README.md`, and shares `ownership/exact.ts`, `support/lower-panic-sweep.ts`, `fixtures/README.md`, `vitest.config.ts` and EL-COMP-005 without a conflict. `recordKey` must keep both parts, the marker of a field and the tag of a variant. Recordings are made again, never merged. T-P6-371 lists all six front files of this task.
- **Deviations:** `pnpm check` deferred to the sentinel (§9.2). No whole package suite was run: it is the reviewer's gate.

### 2026-12-27T12:10Z · obj-O1-rev-277 · review → done
- Verdict: approved. No repair in the source. One commit of the review: the recording of `every-test-is-a-boolean` (T-P6-399) made again, only the version and the content hash moved.
- Truth, own programs with `runDrt` (compiled Lean against Node, seed 0x277), main 2c5ee0f3d against the branch: the function of *Why* 45 of 100 diverge → 100 agree; three more spreads (record, `Partial`, reference) 52, 60 and 59 of 100 diverge → all agree. About 100 more functions (reflection at another type, tags, classes, one optional key, ordinary code with the flag on and off): no new false result.
- Two divergences on both sides, not of this task: a cast (recorded assumption) and a type predicate that says a key is never a present `undefined` (filed as T-P6-401).
- Loss: `new Map<K, V>(xs.map(...))` with explicit type arguments over inline types that differ by the marker is `TSL-E205`, with the flag on only (T-P6-396). Rare, and a refusal.
- `compare-outputs`: 616 of 621 changed: 577 version and hash only, 13 the marker too, 17 the names by hash too (each checked), 9 real, all of them two records where there was one. No diagnostic, function set or refusal of the translator changed.
- `.reports/tsl/drt/pr.json`, `describeSignature` 76 → 88 outside: chance. Over 40,000 draws the rate is 46.97 % before and 46.75 % after.
- 25 hand-applied mutants of the review: 23 killed, 2 equivalent (the field with `null` is refused `TSL-E123`; `n?: undefined` is refused `TSL-E116`).
- Gate (§9.2) on tree e55d3d095 over main 8466b8b1c: suites tsir 2253, drt 589, translate 4899, all passed; `record-tsir --check`, the static steps, the guards, the verify digest, steps 53, 71 to 76, 80, 81, 88, the three spec checks green; `drt-mutation --check-fresh` exit 0. The front suite ran whole on c7b288aba (11,802 passed, one time limit, repaired on main by 7d7f57469); since then no front source changed on main, and the changed test files ran on e55d3d095 (24 files, 4713 passed).
