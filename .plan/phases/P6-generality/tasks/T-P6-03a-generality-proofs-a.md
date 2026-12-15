---
id: T-P6-03a
title: "Demo properties on generality library A"
phase: P6
lane: translate
status: claimed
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

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** critical-path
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

- [ ] ≥ 3 PROVEN properties for this library in `report.json`
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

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
