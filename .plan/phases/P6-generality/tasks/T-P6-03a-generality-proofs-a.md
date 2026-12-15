---
id: T-P6-03a
title: "Demo properties on generality library A"
phase: P6
lane: translate
status: done
owner: wf79-impl-T-P6-03a
claimed_at: 2026-12-15T01:12:32Z
size: L
priority: critical-path
depends_on: [T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06, T-P6-01b, T-P6-26, T-P6-27, T-P6-07, T-P6-08, T-P2-31, T-P6-17, T-P6-18, T-P6-19, T-P6-20, T-P6-21, T-P6-31]
human_gate: null
touches:
  - "proof/TsLeanProofs/Generality/A/**"
  - ".plan/reports/P6-generality-a.md"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
kpis: [TSL-C3, TSL-E1]
adrs: []
evidence: []
---

# T-P6-03a — Demo properties on generality library A

> **Status:** `done` · **Size:** L · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md), [T-PS-07](../../PS-smt/tasks/T-PS-07-claim-levels.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md); the D-13 re-admission (library A = **@std/semver@f834d02**, expected, confirmed by [T-P6-01b](T-P6-01b-generality-readmission.md)) and the type-input work scheduled before any scoring: [T-P6-26](T-P6-26-per-flag-strict-gate.md), [T-P6-27](T-P6-27-clause-e-flag-dependent-types.md); the construct tasks on the path to `compare` and `_shared.ts`: [T-P6-07](T-P6-07-regex-literal.md), [T-P6-08](T-P6-08-primitive-unions.md), [T-P2-31](../../P2-translator/tasks/T-P2-31-local-builder-rebinding.md), [T-P6-17](T-P6-17-error-constructors.md), [T-P6-18](T-P6-18-es-global-functions.md), [T-P6-19](T-P6-19-destructuring-declarations.md), [T-P6-20](T-P6-20-string-relational-comparison.md), [T-P6-21](T-P6-21-number-literal-unions.md), [T-P6-31](T-P6-31-default-parameter-values.md)
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

For generality library A (the semver kind of H-4; **@std/semver** under D-13, H-14), at least 3 meaningful properties are PROVEN, with DRT TESTED evidence and SMT BOUNDED checks where applicable.

## Why

The generality claim needs proofs, not only extraction rates (KPI-GATES P6 row 3).

## Read first

- the library docs/tests
- `lean/TsLean/Spec.lean`

## Deliverables

- the proofs + a report file

## Instructions

1. Prove at least 3 of the properties pre-registered in [D-13 §6](../../../../.tasks/decisions/D-13-generality-corpus-readmission.md) for @std/semver (reflexivity and antisymmetry of `compare`, build metadata ignored, pre-release below release, `greaterThan`/`lessThan` against `compare`), or other properties taken from the same upstream tests (name the test). Never replace them by properties chosen after seeing extraction results.

## Acceptance criteria

- [x] ≥ 3 PROVEN properties for this library in `report.json`
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Avoid trivial properties (a reviewer checks meaningfulness).

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T01:50Z · wf17-impl-T-P6-03a · claimed → blocked (PROTOCOL §10: the plan is wrong)
- Did: claimed (plan commit 1788be66), worktree `../tsl-T-P6-03a`, branch `tsl/T-P6-03a-generality-proofs-a`. Library A = the first kind in H-4's list (semver) = `fixtures/generality/compare-versions@497a7e0` (T-P6-01). Ran the end-to-end project pipeline on it before writing any proof: `pnpm -s ts-lean verify --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --report .tmp/cv/report.json --gate` → exit 0, verdict pass, "21 declarations: 7 extracted, 14 refused by the front end; 7 translated; 7 built; 0 theorems". The pipeline (with `--proofs <Lib> --proof-dir proof/TsLeanProofs/Generality/A`) is the right vehicle for the acceptance's `report.json`, inside touches.
- Finding (evidence, from that report): of the 7 extracted declarations, 6 are type-level (`CompareOperator` enum/record shapes) and the only **value** declaration is `isWildcard(s) = s === '*' || s === 'x' || s === 'X'`. Every function the library exists for is refused by the front end:
  - `semver`, `validate`, `validateStrict`, `satisfies`: TSL-E208 regular expression literal (→ T-P6-07, todo)
  - `compareSegments` (TSL-E103 union of array/object/primitive members), `forceType` (TSL-E103 union of primitive members) (→ T-P6-08, todo)
  - `validateAndParse`, `assertValidOperator`: TSL-E205 `new TypeError` / `throw` (no open construct task found)
  - `tryParse`: TSL-E213 callee `parseInt` (and `isNaN`) is an ambient declaration (no open task; T-P6-07 mentions E213 only for `RegExp`)
  - `compareStrings`: TSL-E230 destructuring declaration binds several names
  - `compareVersions`: TSL-E303 identity comparison on non-primitive operand(s) (consequence of the array-typed match result)
  - `compare`: TSL-E214 element access on `operatorResMap` with a non-constant key; `operatorResMap`: TSL-E244; `allowedOperators`: TSL-E305
- Why this blocks: the Goal and the hard KPI (KPI-GATES P6 row 3) need ≥ 3 **meaningful** PROVEN properties (Pitfall: no trivial properties; the reviewer checks meaningfulness) about this library, inspired by its own tests (`test/*.ts`: compareVersions ordering/antisymmetry, validate, satisfies ranges). With one translatable value declaration, a three-way character test, there is no non-trivial property to prove: at most a characterisation of `isWildcard`, which is the trivial kind the Pitfall excludes. Proving properties of hand-written Lean models of `compareVersions` instead would not be properties of the translated library and would not appear as PROVEN theorems about its declarations in `report.json` (the theorems step ties a theorem to the translated declarations it mentions). The task's `depends_on` (T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06) omits the construct-gap tasks that make the library translatable; T-P6-02 itself filed them (T-P6-04…16) and made T-P6-EXIT depend on them, but not T-P6-03a/b/c.
- Proposed correction (plan commit, not mine to take on a task branch; for the orchestrator/human): (1) add `T-P6-07` (regex literal) and `T-P6-08` (primitive unions) to T-P6-03a `depends_on`; (2) file construct tasks for the remaining compare-versions refusals that are not covered by an open task: TSL-E205 `throw new TypeError/Error` in a function body, TSL-E213 ambient `parseInt`/`isNaN` (ES built-in catalogue rows, `packages/tsir/src/builtins/es/<area>.ts`), TSL-E230 multi-name destructuring declarations, TSL-E214 element access on a const record with an operator-typed key; E303/E244/E305 are likely consequences and should be re-measured after those land; (3) add them to T-P6-03a `depends_on`. Minimum for three meaningful properties (e.g. `compareVersions` antisymmetry, `compareVersions v v = 0` for valid v, `validate` ↔ parse succeeds; all from `test/compareVersions.ts`/`test/validate.ts`): T-P6-07 + T-P6-08 + E205 + E213 + E230 + E303. The same check should be run for T-P6-03b (luxon: 13/292 extracted) and T-P6-03c (zod: 5/304) before they are scheduled.
- Acceptance: none ticked (blocked). No code, proof or report written; `git diff --stat main...HEAD` → this task file only.
- Unblocking condition: the library's core functions (`compareVersions`, `validate`, `satisfies` or `compareSegments`) extract and translate under `ts-lean verify --project …compare-versions…`, i.e. the construct tasks above are `done`.

### 2026-12-01T02:10Z · wf17-plan-P6 · blocked → todo (plan correction for the §10 finding above; claim released like a stale claim, PROTOCOL §5)
- Did: carried the implementer's entry above from branch `tsl/T-P6-03a-generality-proofs-a` (fb7e9f33; the branch is kept, its worktree removed) into `main`; set `status: todo`, `owner: null`, `claimed_at: null`; amended `depends_on` with the construct tasks on the path to `compareVersions`: existing T-P6-07 (regex literal: `semver`, `version.match`), T-P6-08 (`string | number`: `forceType`, `tryParse`), T-P2-31 (`match.shift()`, `n1.pop()` on an owned local: `TSL-E313`, probed); new T-P6-17 (`new TypeError`/`new Error`, E205, and one thrown type for both), T-P6-18 (global `parseInt`/`isNaN`, `String(x)`: E213), T-P6-19 (`const [ap, bp] = …`: E230), T-P6-20 (`ap > bp` on strings and `string | number`: E212, found by probe), T-P6-21 (inferred return type `0 | 1 | -1`: E103 "non-string literal union", found by probe), T-P6-22 (`string | string[] | RegExpMatchArray` with shared `length`/`[i]`: E103, not T-P6-08's scope). Also filed T-P6-23 (E214 `operatorResMap[operator]`) and T-P6-24 (E305 `Object.keys(operatorResMap)`) for `compare`/`assertValidOperator`; they are in T-P6-EXIT's `depends_on`, not in this task's (not needed for the three properties below).
- Measurement: `pnpm -s ts-lean verify --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --report .tmp/cv/report.json --gate` → 21 declarations, 7 extracted (one value, `isWildcard`). `ts-lean extract --json` gives one refusal per declaration (the first), so the deeper path was found by probes in a scratch copy (`.tmp/cvprobe`, not committed) that remove one known refusal at a time.
- Verified consequences: `compareVersions`'s `TSL-E303` (`r !== 0`, operand typed `undefined`) is a consequence of its callee's refusal (a probe `segP`/`verP` over an extracted comparator extracts); `operatorResMap`'s `TSL-E244` is a consequence of `compare`'s refusal (a probe copy with no refused reader extracts). `TSL-E305` is NOT a consequence (a probe on an extracted literal is still refused): T-P6-24.
- Chosen core and properties (minimum for 3 non-trivial ones, inspired by `test/compare.ts` and `test/sort.ts`): `compareVersions` with `validateAndParse`, `compareSegments`, `compareStrings`, `forceType`, `tryParse`, `isWildcard`: (1) `compareVersions v v = 0` for a valid `v`; (2) antisymmetry `compareVersions a b = -(compareVersions b a)`; (3) trailing-zero equivalence (`"1.0"` vs `"1.0.0"`, "should sort different digits"), stated on `compareSegments`. None needs a regex engine: they hold for any deterministic `match` result, so T-P6-07's opaque model (its option a) suffices. A smaller fallback (properties of `compareSegments` alone) drops T-P2-31 and T-P6-17 but not T-P6-07 (T-P6-22 needs `RegExpMatchArray`).
- Unblocking condition: every task in `depends_on` is `done`; then re-run the verify command above first: `compareVersions`, `compareSegments` and `compareStrings` must be extracted and translated. A refusal still on that path is filed as a further construct task (the probes cannot see past the `string | number` union).
- Acceptance: none ticked (no work done). `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --check-trackers` → exit 0 (plan commit).

### 2026-12-01T12:00Z · wf17-plan-H14 · todo → todo (plan amendment, PROTOCOL §6.3: retargeted to @std/semver under H-14 / D-13)
- H-14 (owner, 2026-12-01) retires compare-versions@497a7e0 (245 lines, under H-4's window) to the census `controls`; library A is now **@std/semver** (`denoland/std@f834d02`, `semver/`, MIT), expected under D-13 and confirmed by T-P6-01b. The compare-versions core and properties in the two entries above are superseded; T-P6-03a's branch `tsl/T-P6-03a-generality-proofs-a` (fb7e9f33) holds no proof work.
- `depends_on`: += T-P6-01b (vendoring), T-P6-26 (per-flag strict gate) and T-P6-27 (clause (e)): no D-13 library is scored before the last two land (H-14). += T-P6-31 (default parameter values: `checkIdentifier`/`compareIdentifier` in `_shared.ts` take `= []`). −= T-P6-22 (`string | string[] | RegExpMatchArray`: compare-versions only; it stays in T-P6-EXIT). Kept, because @std/semver uses them too or it cannot be told without a measurement: T-P6-07 (`FULL_REGEXP`, `parse`), T-P6-08 (`ReadonlyArray<string | number>`, `typeof` narrowing), T-P2-31 (`values.push` in `increment`), T-P6-17 (`throw new Error`/`TypeError` in `compareNumber`, `parse`), T-P6-18 (`isNaN`, `Number(id)`), T-P6-19 (`const { operator } = …` object patterns), T-P6-20 (`a < b` on `string | number` in `compareIdentifier`), T-P6-21 (results typed `1 | 0 | -1`). T-P6-30 (unary `+`) is reached only from `parse_range.ts`, outside the core: not added here (it is in T-P6-EXIT).
- Risk to check first, not settled here: `compare` begins `if (version1 === version2) return 0;` on two `SemVer` records, an identity comparison that R-Identity (spec 007 §5) refuses `TSL-E303` (H-11 kept that rule). If it is still refused after the constructs land, properties 1-3 must be stated on what does extract (the `_shared.ts` comparators) or the case goes to PROTOCOL §10; do not change the fixture (D-13 C6).
- Unblocking condition: every task in `depends_on` is `done`; then run `pnpm -s ts-lean verify --project fixtures/generality/<std-semver dir>/tsconfig.ts-lean.json --report .tmp/semver/report.json --gate` first and check that `compare` and the `_shared.ts` comparators extract and translate.

### 2026-12-01 · orchestrator · touches amended
- §6.3: added `packages/tsir/test/fixtures/mutation-catalogue/**`. T-P2-63's catalogue golden pins every built-in row; a catalogue change regenerates it with `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts` (byte-stable).

### 2026-12-15T05:30Z · wf79-impl-T-P6-03a · claimed → in-progress → review
- Claim: plan commit 716ce79b (from main 3bcfd0e5, load 5.5). The first claim attempt failed `check-plan` V10 (T-BLT-EXIT touches `packages/tsir/test/fixtures/mutation-catalogue/**` of in-flight T-P6-03a); as in T-P6-07's claim (f33c8984), the claim commit adds T-P6-03a to T-BLT-EXIT's `depends_on`. Branch `tsl/T-P6-03a-generality-proofs-a` moved onto main with `git rebase --onto main fb7e9f33` (its only commit, the 2026-12-01 blocked entry, is already on main); worktree `../tsl-T-P6-03a`.
- Measured first (the plan entry's unblocking step): `pnpm -s ts-lean verify --project fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json --report .tmp/semver/report.json --gate` → exit 0, verdict pass, 195 declarations, 140 extracted, 139 translated. In the D-13 §6 core: `compareNumber`, `compareIdentifier` translated; `checkIdentifier` refused by the translator `TSL-E500` (`v1.length && !v2.length`, `&&` over num and bool); `compare` refused `TSL-E303` (`version1 === version2` on two records: the risk the 2026-12-01 entry named, R-Identity kept by H-11); `equals`/`greaterThan`/`lessThan` `TSL-E217` (callers of `compare`). Per that entry, properties are stated on the comparators that extract; fixture unchanged (D-13 C6).
- Did: `proof/TsLeanProofs/Generality/A/SemverProofs.lean` (library `SemverProofs`, imports the generated `TsLeanProject.Semver.Shared`): `compareNumber_refl`, `compareNumber_antisymm` (no premise), `compareNumber_nan` ("compare() throws on NaN"), `compareIdentifier_refl` (no `frac` element), `compareIdentifier_antisymm` (no premise but `ArrLen`, < 2^32 elements, ECMA-262 §10.4.2), `compareIdentifier_string_above_number` ("handles prerelease", `alpha.0.pr.1` vs `alpha.0.2`), `compareIdentifier_alpha_below_beta` (table row). The emitted `Loop.run` is proved equal to a list recursion (`compareIdentifier_eq`), not re-modelled. Report `.plan/reports/P6-generality-a.md`.
- Filed (plan commit f7867c7f, under the lock): T-P6-50 (mixed `&&`/`||` read for truthiness: `checkIdentifier`, D-13 §6.4) and T-P6-51 (a check-step that rebuilds the generality proof libraries; nothing in `pnpm check` builds this one, it is outside `TsLeanProofs`). Neither blocks this task; T-P6-EXIT's `depends_on` was not changed (orchestrator's call).
- Acceptance:
  - ≥ 3 PROVEN: `pnpm -s ts-lean verify --project fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json --proofs SemverProofs --proof-dir proof/TsLeanProofs/Generality/A --report .tmp/semver/report.json --gate` → exit 0, verdict pass; `build: pass — lake build TsLeanProject SemverProofs: ok`; `audit: pass — check-lean-axioms TsLeanProject SemverProofs: clean`; `theorems: pass — 27 theorems in SemverProofs, 27 PROVEN, 0 UNPROVEN; kernel replay of 277 declarations ok`; 7 property theorems `about` `v:semver/_shared.ts#compareNumber` (3) / `#compareIdentifier` (4), kernelChecked true, axioms ⊆ {propext, Quot.sound, Classical.choice}; 3 declarations have PROVEN theorems.
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: no scripts/package/lake/vitest-config change).
- Cheap gates (on f7867c7f + this diff): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → 0 (710 tasks valid). Pre-review gate: no `packages/*` in the diff (no package suite); check-steps whose input changes: none of 71–75 (no TSIR/translator/census input); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → 0 (unaffected: the new library is not imported by `TsLeanProofs`). Axiom audit of the new library: the verify `audit` step above (`check-lean-axioms … SemverProofs: clean`).
- Determinism: the verify command run twice → `report.json` byte-identical (sha256 5bcb0ac3…aeda).
- Implementer mutations (no guard/branch added; the mutants are of the proven source, scratch copies `.tmp/mutN` of the fixture, same command with `--project .tmp/mutN/tsconfig.ts-lean.json`): M1 `if (a === undefined) return -1` → `return 1` → exit 1, build fails at `SemverProofs.lean:248` [in compareIdentifier_eq] located at `semver/_shared.ts:26:1`; M2 `a < b ? -1 : 1` → `a < b ? -1 : 0` → exit 1, 3 errors [in compareNumber_antisymm] at `_shared.ts:5:1`; M3 delete `if (a > b) return 1` → exit 1 [in compareIdentifier_eq]. No survivor.
- Not done (reported in the report): D-13 §6.3/§6.5 (refused `compare`, by design), §6.4 (T-P6-50); DRT TESTED / SMT BOUNDED: `ts-lean drt` takes the corpus only (no `--project`), so not applicable to a D-13 library today. No Stryker run (D-16: only the runner starts one).
- Conflicts reported: the orchestration prompt said a reviewer had requested changes and that the worktree existed; neither held (status was `todo`, no review entry, no worktree), so this is a fresh claim per its NEW CLAIM line. The prompt's Stryker cap (3) is stale against PROTOCOL §14 (2, runner-only since D-16); the protocol was followed.
- Diff: `git diff --stat main...HEAD` → the task file, `.plan/reports/P6-generality-a.md` (touches), `proof/TsLeanProofs/Generality/A/SemverProofs.lean` (touches); no tracker.

### 2026-12-15T07:10Z · wf79-rev-T-P6-03a · review → review (approved (train))
- Verdict: **approved (train)**. Reviewer is a different agent from the implementer (wf79-impl-T-P6-03a); nothing below is taken from the implementer's log.
- §9.1 diff: `git diff --stat main...HEAD` → the task file, `.plan/reports/P6-generality-a.md`, `proof/TsLeanProofs/Generality/A/SemverProofs.lean`, all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No `sorry`/`admit`/`axiom`/`native_decide` in the new file (grep exit 1). Not a §7 (a)/(b) diff, not an exit task: train applies.
- Refusals re-measured from the acceptance run's `report.json`: `v:semver/compare.ts#compare` extraction refused `TSL-E303` (source line 36 `if (version1 === version2) return 0;` on two `SemVer` records); `equals`/`greaterThan`/`lessThan` `TSL-E217`; `checkIdentifier` extracted, translation refused `TSL-E500`. The upstream tests named in the report exist in `compare_test.ts` ("handles prerelease" rows 39, 43, 45; "throws on NaN" line 59).
- Meaningfulness (Pitfall) and D-13 §6: accepted. `compareNumber` and `compareIdentifier` are in D-13 §6's registered core; `compare` is their lexicographic `||` chain (with `checkIdentifier`), so reflexivity and antisymmetry of these two components are the substance of §6.1/§6.2 for 4 of `compare`'s 5 calls. Restating them on the components was prescribed by the 2026-12-01 plan entry before any measurement, so it is not a choice made after seeing extraction results. `compareNumber_nan` and `compareIdentifier_string_above_number` are "other properties from the same upstream tests, with the test named" (D-13 §6). `compareIdentifier_eq` proves the emitted `Loop.run` equal to a list recursion (non-trivial). `compareIdentifier_alpha_below_beta` is a closed computation; the other six carry the count. Premises (`a ≠ nan`, `≠ frac`, `ArrLen`) are satisfiable and justified in the report; §6.3–§6.5 and DRT/SMT gaps are stated honestly (`ts-lean drt --help`: corpus TSIR and the corpus oracle only, no `--project`).
- Deviations: 1 (stale prompt), 4 (rebase --onto) confirmed harmless; 2 correct (PROTOCOL §14/D-16: no agent Stryker run; none run by the reviewer either); 3 the T-BLT-EXIT `depends_on` edge is on main (716ce79b), required by V10 and matches T-P6-07's precedent; 5 accepted as above.
- Acceptance re-run (clean branch head e6c7526c, load 7.9):
  - `pnpm -s ts-lean verify --project fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json --proofs SemverProofs --proof-dir proof/TsLeanProofs/Generality/A --report .tmp/rev-semver/report.json --gate` → exit 0, verdict pass; `build: pass`; `audit: pass — check-lean-axioms TsLeanProject SemverProofs: clean`; `theorems: pass — 27 theorems in SemverProofs, 27 PROVEN`; 7 properties `about` `v:semver/_shared.ts#compareNumber` (refl, antisymm, nan) / `#compareIdentifier` (refl, antisymm, string_above_number, alpha_below_beta), all `kernelChecked: true`, axioms ⊆ {propext, Quot.sound, Classical.choice}. ≥ 3 PROVEN: ticked by the implementer, confirmed.
  - Determinism: run twice → `report.json` sha256 5bcb0ac3…aeda both times (equals the implementer's).
  - `pnpm check` exits 0: left to the merge train (§9.1 step 4).
- Reviewer mutations (independent of the implementer's M1–M3; scratch copies under `.tmp/rmut-*` / `.tmp/rpmut-*`, same verify command):
  - source R1 `typeof a === "string" && typeof b === "number") return 1` → `return -1` → exit 1, killed by `compareIdentifier_eq` (SemverProofs.lean:254)
  - source R2 `if (b === undefined) return 1` → `return 0` → exit 1, killed by `compareIdentifier_eq` (:249)
  - source R3 `a === b ? 0 :` → `a === b ? 1 :` → exit 1, killed by `compareNumber_refl` (:56) and `compareNumber_antisymm`
  - source R4 `isNaN(a) || isNaN(b)` → `isNaN(a)` → exit 1, killed by `compareNumber_nan` (:80) and `compareNumber_antisymm`
  - statement P1 `alpha_below_beta` result `-1` → `1` → exit 1 (:363); P2 `compareNumber_antisymm` without `>>= JsNum.neg` → exit 1; P3 `string_above_number` result `1` → `-1` → exit 1 (:353); P4 `compareNumber_refl` without the `a ≠ .nan` premise → exit 1 (:56, premise needed); P5 `compareIdentifier_antisymm` without `>>= JsNum.neg` → exit 1 (:334). Survivors: none (9/9 killed).
- Cheap gates / pre-merge gate (branch already on main f7867c7f, no rebase needed; no regenerated artifact listed or changed, so R4 is empty): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 (ok); `node scripts/check-plan.mjs` → 0 (710 tasks valid; stale-tracker warnings only, by design on a branch); no `packages/*` in the diff (no package suite); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → 0 (load 15.4); `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean. Check-steps 71–75 unaffected (no TSIR, translator or census input changed).
- Observations, non-blocking: (a) no `pnpm check` step builds this library, so a translator change could break it silently until T-P6-51 lands; (b) the verify error localisation lists `compareIdentifier` as well as `compareNumber` for a `compareNumber_nan` failure (both names reach the theorem's environment); cosmetic, not filed.
- baseline-only: n/a (no full gate run by the reviewer; the train's run decides).
train: ready

### 2026-12-15T02:55Z · wf79-train-1 · review → done (merge train, PROTOCOL §9.1)
- Board: `.git/tsl-train` = train wf79-train-1, T-P6-03a at 0b32f287 (main f7867c7f). Stack: detached worktree `../tsl-train-wf79-1`; the branch already sits on main f7867c7f (no rebase needed, applies cleanly). R4: no regenerated artifact listed or changed, nothing to regenerate.
- full gate: train wf79-train-1, `pnpm check` on stack top 0b32f287 (detached, load 19.3 at start) → exit 0, `run-check: all steps passed`; vitest 513 files, 16532 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests only. baseline-only: yes. Ticks the "`pnpm check` exits 0" acceptance line.
- main did not move during the gate (f7867c7f before and after).
