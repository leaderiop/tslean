---
id: T-P6-21
title: "A union of number literal types (`0 | 1 | -1`, the inferred return type of a comparator) maps to the number model instead of TSL-E103 \"non-string literal union has no enum form\""
phase: P6
lane: front
status: done
owner: wf36-impl-T-P6-21
claimed_at: 2026-12-02T13:28:25Z
size: S
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/number-literal-unions.test.ts"
  - "packages/front/test/fixtures/number-literal-unions/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/front/test/fixtures/adapter-async/input.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/number-literal-unions.test.ts"
  - "packages/translate/test/fixtures/number-literal-unions/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/008-tsl-diagnostics.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-008]
evidence: []
ccr: null
---

# T-P6-21 — A union of number literal types maps to the number model

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from a probe of generality library A: `TSL-E103` *non-string literal union has no enum form in v0*. Not in the census: masked by the first refusal of each comparator of compare-versions (the census counts a declaration's first refusal).
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A union whose members are all number literal types (`0 | 1 | -1`, `1 | 2 | 3`), possibly with `number` itself, maps to the `number` model (`JsNum`) wherever it occurs (parameter, return, local, field, element), so a function whose inferred return type is such a union extracts; equality and narrowing on it keep their number meaning.

## Why

`packages/front/src/types.ts` gives a literal union a form only when it is `true | false` or all strings (an enum); every other literal union is `TSL-E103` "non-string literal union has no enum form in v0". The checker infers `0 | 1 | -1` for any function that returns `1`, `-1` or `0` from its branches, which is the shape of every comparator (`Array#sort` callbacks).

Evidence (scratch copy of compare-versions under `.tmp/`, `ts-lean extract --json`):

- Probe `cmpN(a: string, b: string)` returning `1`, `-1` or `0` with no annotation → `TSL-E103` "The union is not discriminated: non-string literal union has no enum form in v0" at the declaration; with `: number` added the same body extracts, and so do its callers `segP` (a `compareSegments` over `string[]`) and `verP`.
- `compare-versions@497a7e0`: `compareStrings`, `compareSegments` and `compareVersions` all return `0 | 1 | -1` (inferred); the library cannot be annotated (fixtures are pinned, T-P6-01).
- The same probe showed that `compareVersions`'s `TSL-E303` (identity comparison on an operand of type `undefined`) is a consequence: `r !== 0` on the result of a refused callee; it disappears once the callee extracts.

## Read first

- `packages/front/src/types.ts` (the literal-union branch, `literalParts`, the `TSL-E103` site)
- [ADR-EL-008](../../../../spec/decisions/008-jsnum-checked-safe-integers.md) (number literals are `JsNum` values; `-1` is a prefix minus on a literal)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md)

## Deliverables

- the mapping of an all-number-literal union (with or without `number`) to the number type, with tests at each position
- the narrowed `TSL-E103` detail; the regenerated census (and TSIR goldens if any golden had such a union refused)

## Instructions

1. Map the union to the same TSIR type as `number`: the literal refinement is dropped, which is sound (every member is a number value) and loses only information the proofs can re-derive from the function body.
2. Keep refused, with the existing detail: a union mixing number literals with string or boolean literals (that is T-P6-08's primitive union, or an enum question), bigint literals, and a union with `NaN`-like non-literal members the checker cannot spell.
3. Check that `switch (x) { case 0: … }` and `x === -1` on such a value lower as on a `number`.

## Acceptance criteria

- [x] an unannotated comparator returning `1`/`-1`/`0` extracts and translates; a mixed number/string literal union stays `TSL-E103` — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the declarations that moved per library
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 (regenerate per PROTOCOL §8 R1–R3 if a golden changes)
- [x] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- `-0` is a number literal type the checker can spell; `0 | -0` must keep `Object.is` distinctions out of reach (they already are for `number`).
- Do not turn number literal unions into an enum: arithmetic on a comparator result (`-cmp(a, b)`) must keep working.

## Out of scope

- Unions mixing number literals and other kinds (T-P6-08 for primitives)
- bigint literal unions

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/number-literal-unions.test.ts`, `packages/front/test/fixtures/number-literal-unions/**`, `packages/front/test/types.test.ts`, `packages/front/test/union-capability.test.ts`; `packages/translate/test/**` → `packages/translate/test/number-literal-unions.test.ts`, `packages/translate/test/fixtures/number-literal-unions/**`

### 2026-12-02T15:40Z · wf36-impl-T-P6-21 · in-progress → review
- Did: `packages/front/src/types.ts` `mapUnion`: after the T-P6-08 `typeofUnion` step, a union whose members are all number literal types that are not TypeScript `enum` members (`numberLiteralMember`) maps to `{ k: "num" }` (a union with `number` in it is already `number` on the checker). `mapTypeofUnion`: a number group of more than one member (`"a" | 1 | 2`, `true | 1 | 2`) returns the existing TSL-E103 "non-string literal union has no enum form in v0" (Instruction 2). That is a behaviour change: before this, the nested `mapUnion` refused the group. Without this guard the group would now map to `number` inside a `typeofUnion`. Bigint literal unions keep the final TSL-E103 `1n | 2n` (literalValue has no bigint). New fixture `packages/front/test/fixtures/number-literal-unions/` (input.ts: comparator `compareNumbers` with no annotation, `compareSegments`, `descending` (unary minus), `isLess`, `signName` (switch with `case 0`/`case -1`), `isOne`, field `Ranked.rank`, array element, optional param, local `v: 2 | 4`, `0 | -0`, plus refused mixedString/mixedBoolean/bigLiterals; enums.ts: a collected numeric enum (TSL-E114) and an ambient `declare enum` (ambient.d.ts) that the refused-enum check does not know). Tests: `packages/front/test/number-literal-unions.test.ts` (5) and `packages/translate/test/number-literal-unions.test.ts` (3: every function translates; 33 Node rows as Lean `#guard`s through the real compiler; a control). The translate test is added to `SPAWNING_TESTS` (only that array changes, §8). No spec change, so no CCR: the spec 008 TSL-E103 row is generic and still accurate.
- Acceptance:
  - `npx vitest run packages/front/test/number-literal-unions.test.ts packages/translate/test/number-literal-unions.test.ts tests/vitest-projects.test.ts` → exit 0, 15 passed
  - `node scripts/tsl-census.mjs --corpus generality` (run twice, byte-identical) then `--check` → exit 0. No declaration moves to extracted. Moves per library, first refusal code before → after:
    - std-semver: difference, equals, notEquals, comparatorIntersects TSL-E303 → TSL-E217; greaterOrEqual, greaterThan, lessOrEqual, lessThan TSL-E212 → TSL-E217. The comparator callee now gets past its `0 | 1 | -1` result and is refused for another reason, so its callers report the dependency.
    - tempo: fromMilliseconds TSL-E103 → TSL-E230.
    - compare-versions (control): compareVersions TSL-E303 → TSL-E313. compareStrings stays TSL-E230 (destructuring). compareSegments stays TSL-E103: that is its `string | string[] | RegExpMatchArray` parameter (T-P6-22), not a number literal union.
    - zod, luxon: no change.
    - Census code totals: TSL-E103 36 → 35, TSL-E217 13 → 21, TSL-E303 5 → 1, TSL-E212 4 → 0, TSL-E230 42 → 43.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical (no golden changed)
  - spec 008 not changed → the spec checks and CCR do not apply
  - `pnpm check` → deferred to §9 step 5 (no §7 (a)/(b) exception: `vitest.config.ts` changes only by a `SPAWNING_TESTS` entry)
  - check-step 88 `88-census-generality-fresh` → exit 0
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (only warning: stale tracker, expected on a branch); `npx vitest run tests/vitest-projects.test.ts` 7 passed.
- Pre-review gate: `npx vitest run packages/front` exit 0, 115 files, 7493 tests; `npx vitest run packages/translate` exit 0, 116 files, 2056 tests. Check-steps, each run alone with the run() import form: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0 (51 identical), 73-assumptions 0, 74-corpus-lean 0 (138 files identical), 75-lake-corpus 0, 88-census-generality-fresh 0.
- Tree: 3871088418da46d768750af7c2998e471e60266d at a7f17bc9 + this entry; base main 9cdc93d2 (the claim)
- Baseline-only: n/a (no implementer full run, §7)
- Probes (implementer mutations; packages/front/src/types.ts, killing tests in number-literal-unions.test.ts / primitive-unions.test.ts):
  - M1: remove the `rest.every(numberLiteralMember) → num` branch → killed by 3 front tests (comparator, positions, lowering)
  - M2: drop the `enum` test in `numberLiteralMember` → killed by "a union of numeric enum members follows the enum's rules" (the ambient `remoteAOrB` extracts)
  - M3: disable the mixed number-group guard in `mapTypeofUnion` → killed by "number literals mixed with another kind stay TSL-E103"
  - M4: guard `group.length > 1` → `> 0` → killed by 3 primitive-unions tests
  - M5: `typeof literalValue === "number"` → `!== undefined` → killed by 3 primitive-unions tests
  - Survivors: none
- Regenerated artifacts: `.reports/tsl/census/generality/{census.json,report.md}` changed (codes above). TSIR goldens and the Lean corpus are unchanged, so the corpus digest is unchanged (no R3).
- Flakes: none. Load stayed at 28–70 throughout because of other wave agents.
- Deviations:
  1. Touches amended (§6.3), with no overlap with any active task:
     - `packages/front/test/fixtures/adapter-async/input.ts`: the lower-panic sweep ("every contained read and certain wrap … reached") lost `async.ts:284` (`awaitedContextualType`) and `async.ts:159#2`. Their only reacher was `fee`'s `return units > 100 ? 5 : 1`, whose `5 | 1` now maps directly. The new `bigFee` (`5n : 1n` under `Promise<bigint>`) reaches them again. adapter-async.test.ts 56 passed.
     - `packages/translate/test/tuples.test.ts`: `heterogeneousForOf` is now front-extracted. Its TSL-E103 came from the body's `1 | 2` conditional, not from the tuple. The translator refuses it TSL-E500 "`for…of` over a `tuple` value", the same as row 6's homogeneous case, so the row was moved to `where: "translator"`.
     - `packages/translate/test/constant-initialiser-17.test.ts`: `COND_FRAC = (1 > 0 ? 0.5 : 2) + 1` is now extracted. The model run refuses it (frac), like `NULLISH_FRAC`, so it was added to `REFUSED_BY_RUN`.
  2. Instruction 2 was followed literally (mixed number/other-kind literal unions stay refused). Mapping the number member of a `typeofUnion` to `number` would also be sound, but it is out of scope here (T-P6-08's surface). The guard keeps that surface unchanged.
- Open: none filed. The Goal's corpus payoff is blocked elsewhere. compare-versions `compareStrings` is blocked by TSL-E230 (destructuring, T-P6-19) and `compareSegments` by its `string | string[]` parameter (T-P6-22). `0 | -0` is one literal `0` on the checker, so that Pitfall does not arise.
- Next: reviewer runs §9. Its full gate ticks the `pnpm check` line.


### 2026-12-02T16:20Z · wf36-rev-T-P6-21 · review → in-progress (changes requested)
- Reviewed: 10b49a2e (base main e291159a). Tracker diff vs main empty; every changed file is in `touches` (the `vitest.config.ts` hunk is a `SPAWNING_TESTS` entry only, §8). Deviations 1–3 accepted: the front suite (with `bigFee`) and the moved rows are consistent with `1 | 2` now mapping to `num`.
- Acceptance re-run: `npx vitest run packages/front/test/number-literal-unions.test.ts packages/translate/test/number-literal-unions.test.ts tests/vitest-projects.test.ts` → 15 passed; `node scripts/tsl-census.mjs --corpus generality` → 0, tree unchanged (byte-identical to the committed census); `--check` → 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 0 (51 identical).
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 0 (stale-tracker warning only).
- Reviewer probes (throwaway extract + translate of a scratch fixture): narrowed return of `x: 1 | 2`, exhaustive `switch` with no default (falls to `failModel unsupported`, as for a string enum), `typeof x`, comparator lambda in `sort`, generic `T extends 1 | 2` all extract/translate as on a number; numeric discriminated union `{k:1}|{k:2}` stays TSL-E103, `1 | 2 | {a:number}` TSL-E117, `1 | 2 | unique symbol` TSL-E103.
- Reviewer mutations (packages/front/src/types.ts): guard `tag === "number"` → `"string"` → killed (number-literal-unions + 2 primitive-unions tests); `return { k: "num" }` → the first member's own mapping → killed (3 tests); **`rest.every(numberLiteralMember)` → `rest.some(...)` → SURVIVES** the two new test files, primitive-unions.test.ts and the whole `npx vitest run packages/front` (115 files, 7493 passed). The mutant is unsound and reachable: `mixObj(x: 1 | 2 | { readonly a: number })`, `mixOneObj(x: 1 | { a: number })` and `mixSym(x: 1 | 2 | typeof sym)` extract with `x : TsLean.JsNum`, and `typeof x === "number" ? x : x.a` translates to `if true then x else x.a`.
- Findings (fix, then re-request review):
  - [ ] Add a test that kills `every` → `some` in the T-P6-21 branch of `mapUnion`: number literal members mixed with a non-primitive member stay refused with their existing codes, e.g. fixture rows `x: 1 | 2 | { readonly a: number }` → TSL-E117 (and `1 | { readonly a: number }` → TSL-E117), `x: 1 | 2 | typeof uniqueSym` → TSL-E103, asserted in `packages/front/test/number-literal-unions.test.ts`. Record the mutation and its killing test in the handoff.
  - [ ] (optional) a number literal mixed with a numeric enum member (`E.A | 3`, ambient enum) stays refused, so the `every` condition is pinned on the enum side too.
- Not run: §9 step 5 (pre-merge gate) — the outcome is not approve.
- baseline-only: n/a (no full run)

### 2026-12-02T16:20Z · wf36-impl-T-P6-21 · in-progress → review
- Did (reviewer findings of wf36-rev-T-P6-21):
  - [x] `every` → `some` survivor killed. New fixture file `packages/front/test/fixtures/number-literal-unions/mixed.ts` (added to the fixture tsconfig `files`): `mixObj(x: 1 | 2 | { readonly a: number })`, `mixOneObj(x: 1 | { readonly a: number })` (both `typeof x === "number" ? x : x.a`), `mixSym(x: 1 | 2 | typeof uniqueSym)`. New test "number literals mixed with an object member stay TSL-E117, and with a unique symbol TSL-E103 (every member, not some)" in `packages/front/test/number-literal-unions.test.ts`: `mixObj`/`mixOneObj` → TSL-E117, `mixSym` → TSL-E103 (one TSL-E103 in mixed.ts).
  - [x] (optional) enum side pinned: `remoteAOrThree(r: Remote.A | 3)` in `enums.ts` (ambient enum member + number literal) stays TSL-E103 with the existing detail, asserted in "a union of numeric enum members follows the enum's rules".
  - No source change; all edits inside `touches` (`packages/front/test/number-literal-unions.test.ts`, `packages/front/test/fixtures/number-literal-unions/**`). The fixture directory has only two consumers (the front and translate number-literal-unions tests; `grep -rln fixtures/number-literal-unions packages scripts tests`); the translate test imports `input.ts` only.
- Implementer mutation (added to the list of the previous entry):
  - M6: `rest.every((p) => numberLiteralMember(ctx, p))` → `rest.some(...)` in `mapUnion` → killed by 2 tests of `packages/front/test/number-literal-unions.test.ts`: "number literals mixed with an object member stay TSL-E117, and with a unique symbol TSL-E103 (every member, not some)" and "a union of numeric enum members follows the enum's rules, collected (TSL-E114) or ambient (TSL-E103)" (via `remoteAOrThree`). Source restored (`git diff packages/front/src/types.ts` empty against the reviewed commit).
- Acceptance / tests:
  - `npx vitest run packages/front/test/number-literal-unions.test.ts` → exit 0, 6 passed
  - `npx vitest run packages/translate/test/number-literal-unions.test.ts` → exit 0, 3 passed (the shared fixture's tsconfig changed)
  - `pnpm check` → deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (stale-tracker warning only, expected on a branch).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 115 files, 7494 passed (second run). The first run (load 40–54) reported 1 failed / 7493 passed; its output was lost to a pipe timeout before the failing name was read, and the immediate full re-run was green at load avg 42.74 54.24 51.35 (§11.10 load flake, recorded). `packages/translate`: only the fixture of `number-literal-unions.test.ts` changed, re-run above; the previous whole-suite run (2056 passed) stands for the unchanged translate tree. Check-steps: no input of 71/72/73/74/75/88 changed (front test fixtures only; no source, golden, corpus or census change), so none re-run.
- Baseline-only: n/a (no implementer full run, §7)
- Open: none. Next: reviewer re-runs §9 for the new diff (finding-specific test and the `every` → `some` mutation) and the pre-merge gate.

### 2026-12-02T17:05Z · wf36-rev-T-P6-21 · review (approved (train))
- Reviewed: da2f0998 (the fix of the change request) on top of 10b49a2e; rebased onto main e5725e82 (branch head before this entry c6f3ac09, clean rebase, the `SPAWNING_TESTS` hunk kept). New diff: test and fixture only (`mixed.ts`, `enums.ts` `remoteAOrThree`, fixture tsconfig `files`, `number-literal-unions.test.ts`), all inside `touches`. Tracker diff vs main empty. Findings of the previous review: both closed.
- Acceptance re-run (rebased tree): `npx vitest run packages/front/test/number-literal-unions.test.ts packages/translate/test/number-literal-unions.test.ts tests/vitest-projects.test.ts` → exit 0, 16 passed; `node scripts/tsl-census.mjs --corpus generality` → census byte-identical to the committed one (git status clean), `--check` → 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 0 (51 identical); spec 008 unchanged (no CCR needed).
- Reviewer mutations (packages/front/src/types.ts:1636, restored after each):
  - `rest.every(numberLiteralMember)` → `rest.some(...)` → killed by 2 tests of number-literal-unions.test.ts (mixed object/symbol; numeric enum rules via `remoteAOrThree`)
  - → first member only (`numberLiteralMember(ctx, rest[0])`) → killed by the same 2 tests
  - → last member only (`numberLiteralMember(ctx, rest[rest.length - 1])`) → survives the test file; judged equivalent on reachable inputs: throwaway probes with the non-number member written and created first (`{ readonly zz: string } | 98765`, `typeof sym | 43210`, an interface used before `I | 77777`, a class `K | 66666`) stay TSL-E117/TSL-E103 under the mutant, as the checker orders the number literal members before object and symbol members. Recorded, not a bounce.
- R4: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` (51, no change) and `node scripts/tsl-census.mjs --corpus generality` (no change) re-run after the rebase; Lean corpus and digest not in `touches` and unchanged (74/75 green). No regeneration commit.
- Pre-merge gate (rebased onto fdb2599d; the later main commit e5725e82 is a plan-only claim, re-checked with check-plan):
  - `npx vitest run packages/front` → 1 failed / 7495 passed (116 files): `scale-sweep.test.ts` "10,000 interfaces, each with an object literal of its record, are extracted within 20 s" took 20656 ms at load ~45; re-run alone → passed (load 36.75 39.88 44.25). §11.10 timing load flake, not related to the diff.
  - `npx vitest run packages/translate` → exit 0, 118 files, 2062 passed
  - check-steps, one module at a time (run() import form): 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0, 88-census-generality-fresh 0
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 0 (warnings: stale tracker, expected on a branch; V9 active overlap with T-P6-37 on `spec/components/008-tsl-diagnostics.md`, which this branch does not change); `npx vitest run tests/vitest-projects.test.ts` passed.
- Implementer deviation (lost name of 1 front failure at load 40–54): the reviewer's own whole-suite run reproduces only the scale-sweep timing test above, which passes alone; accepted as a load flake.
- `pnpm check`: not run by the reviewer (merge train, §9.1); the train's full gate ticks that acceptance line.
- baseline-only: n/a (no full run here)
- Verdict: approved (train)
train: ready

### 2026-12-02T16:28Z · wf36-train-2 · review → done
- full gate: train wf36-train-2, pnpm check exit 0 on the stack top 813f831c (main e5725e82 + T-P6-37 + T-P6-21), run-check: all steps passed; vitest 3 failed | 13877 passed, the 3 failures being the baseline KNOWN-FAILURE evaluate-decision.differential tests only (baseline-only: yes); load 1-min 22 to 46 during the run
- Merged by the train in stack order (2 of 2), rebased onto T-P6-37 (clean; no conflict, `spec/components/008-tsl-diagnostics.md` changed only by T-P6-37). R4 on the stack top: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` (51, no change), `node --experimental-strip-types scripts/gen-corpus-lean.mjs` (138, no change), `node scripts/tsl-census.mjs --corpus generality` (no change: T-P6-37's TSL-E008 moves no generality declaration); digest not listed. No regeneration commit.
