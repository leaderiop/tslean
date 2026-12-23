---
id: T-P6-98
title: "A function type written alike in each signature of an overload set is one type: `format` of tempo"
phase: P6
lane: front
status: done
owner: wf136-impl-T-P6-98
claimed_at: 2026-12-23T15:47Z
size: S
priority: normal
depends_on: [T-P6-93]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/overload-function-types.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/overloaded-functions.test.ts"
  - "packages/front/test/fixtures/overloaded-functions/refused/input.ts"
  - ".reports/tsl/census/generality/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-375
---

# T-P6-98 — function types written in each signature

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf134-impl-T-P6-93`.

## Goal
An overload set whose signatures each write the same function type (`partFilter?: (part: Part) => boolean`) is not refused for it.

## Why
`overloadGap` compares types by the checker's identity, and a type literal is a new type wherever it is written. Since T-P6-93 that is the refusal of tempo's `format` (`TSL-E230`, "written alike but two types to the checker"); the source is upstream's, so naming the type is no option there. Its next refusal is `TSL-E103` (`DateInput | FormatOptions` is not discriminated), so this task alone does not extract it.

## Read first
- `packages/front/src/lower/module.ts` (`overloadGap`, `foreignArguments`), the handoffs of T-P6-85 (F3) and T-P6-93

## Instructions
1. Two anonymous function types with one call signature each, no construct signature, no property and no type parameter are the same type when their parameters (count, optionality, rest) and results are, by identity. Assignability both ways is not enough (it is not transitive, and `any` passes).
2. An object literal type maps to a declaration of its own per site: leave it refused, or prove the mapped types agree.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/overload-function-types.test.ts packages/front/test/overloaded-functions.test.ts` → exit 0: the filter parameter of `format`, optional and not, and pairs that differ in one parameter, the result, optionality or a rest (refused)
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- `DateInput | FormatOptions`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T16:21Z · wf136-impl-T-P6-98 · claimed → in-progress → review
- Did: `overloadGap` and `foreignArguments` (`lower/module.ts`) compare types by `typeKey`: the checker's identity, except that a function type literal, alone or as a constituent of a union, is keyed by what it states (`functionTypeKey`: each parameter's type, optional, rest; the result; each type by identity). No key, so refused as before when written twice: type parameters, a `this` parameter, a type predicate or an assertion, and any type whose declaration is not a `FunctionType` node.
  - The parameter types are read from the call signature, so a generic alias counts with its arguments (`Map1<number>` is `(n: number) => number`). The mapper gives an alias of a function type and the literal the same `fn`, so the two may be mixed.
  - Object type literals stay refused (instruction 2, first choice), inside a function type too.
  - spec: EL-COMP-005 §2 revision 1.39, EL-COMP-008 revision 1.107, CCR-EL-375.
- Acceptance:
  - `npx vitest run packages/front/test/overload-function-types.test.ts packages/front/test/overloaded-functions.test.ts` → exit 0. Nine functions written with literals have the TSIR, spans aside, of the same functions with the types named once; 24 pairs, each in a set of one overload and of two (there optional in the implementation), 6 admitted and 18 refused
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census: tempo `TSL-E230` 4 → 3, `TSL-E103` 7 → 8 (`format`: `string | Date | FormatOptions`); nothing more is extracted, as the task says
  - hand-applied mutants → 19 of 19 killed (Probes)
  - `npx vitest run packages/front` → exit 0, 207 files, 9701 passed (it includes the panic sweep, `lower-panic.test.ts`). The commit after it adds two tests to `overload-function-types.test.ts` only, run by the first line above
  - `pnpm check` → deferred to §9 step 5
- Gates → exit 0 each: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-98`, `check-registries`, `check-links`, `check-ccr`, `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `drt-mutation.mjs --check-fresh`, `npx vitest run tests/vitest-projects.test.ts tests/check-plan.test.ts`, `npx vitest run packages/front/test/overload-implementations.test.ts packages/translate/test/overloaded-functions.test.ts packages/translate/test/overload-implementations.test.ts`; `run-check.mjs --step` 10, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 83, 84, 85, 86, 88
- Baseline-only: yes (no failure in the suites run)
- Probes (mutation → a killing test of `overload-function-types.test.ts`):
  - compared by `typeId` again: the result → adder; one overload's parameter → single; the implementation's constituents → format
  - every function type literal passes → parameterType; a lone type gets no key → format; a union always keeps its identity → singleOptional
  - a union never keeps it; its other constituents not compared; its constituents not sorted → the union test (kind; absent; other)
  - any declaration with parameters taken for a literal → declaration; type parameters admitted → generic; predicate admitted → predicate; `this` admitted → thisParameter
  - rest not compared → rest; optional not compared → optional; parameter types not compared → parameterType; result not compared → result
  - a rest read at its element type → restReadonly; parameter types read at the written names → aliasArguments
- Regenerated artifacts: generality census (above); goldens, Lean corpus and DRT mutation report unchanged
- Hubs: none held
- Flakes: none
- Deviations: 1. `touches` amended on `main` before the edits (d967f4b7a): `overloaded-functions.test.ts` and its refused fixture, whose row `literalSingle` was the form this task admits (it now writes an object literal; a new row `functionSingle` is a refused pair of function types), and the generality census. 2. `{ (n: number): number }`, a type literal holding one call signature, is not compared by content: it is still refused when written in each signature, with the advice to name it. 3. The pairs are extracted without the type check, because TypeScript itself rejects some of them.
- Open: `format` needs `DateInput | FormatOptions` (`TSL-E103`, out of scope). A probe of a similar body suggests a further refusal behind it: `.filter(partFilter ?? …)`, a function value handed to `filter` over a local, is `TSL-E309`.

### 2026-12-23T16:34Z · wf136-rev-T-P6-98 · review → in-progress (changes requested)
- Reviewed `05233354a` on `main` `d967f4b7a` (unmoved, no rebase needed). The rule is right on every probe and the code needs no change; the bounce is for a part of it no test holds.
- Findings:
  - [ ] **F1 (blocking, tests only): the comparison of the result by identity, and the refusal of a function type literal inside another, are untested.** EL-COMP-008 (1.107) states both as refused. Three mutants of `functionTypeKey` survive `overload-function-types.test.ts`; the first two were also run against `overloaded-functions.test.ts`:
    - result by text: `ctx.adapter.typeId(result)` → `certain(() => ctx.adapter.typeText(result))`. It extracts `mk` with `(n: number) => { readonly a: number }` as the result of each signature, which the branch refuses `TSL-E230` (instruction 2);
    - result by `typeKey(ctx, result)`, and parameters by `typeKey(ctx, declared)`: nested function type literals become one type.

    Fix, tried in a reverted edit (the unmutated file passes, all three mutants are killed): add to `PAIRS`, beside `objectLiteral`:

    ```ts
    ["objectLiteralResult", "(n: number) => { readonly a: number }", "(n: number) => { readonly a: number }", false],
    ["functionParameter", "(f: (n: number) => number) => number", "(f: (n: number) => number) => number", false],
    ["functionResult", "(n: number) => (m: number) => number", "(n: number) => (m: number) => number", false],
    ```

    The acceptance box "Hand-applied mutants of the new rule are killed" is unticked until then.
  - [ ] **F2 (not blocking): file the next refusals of `format` (§6 step 5).** No open task names `DateInput | FormatOptions` (`TSL-E103`) or `.filter(partFilter ?? …)` (`TSL-E309`, deviation "Open"); once this task is `done`, only its log does.
- Step 1: tracker diff empty; `check-plan.mjs --touches-diff T-P6-98` → exit 0. Deviations 1 to 3 accepted (2 is conservative and its message gives the way out).
- Step 2, exit 0 each: the two task test files (79 passed); `tsl-census.mjs --corpus generality --check`; `npx vitest run packages/front`. The census diff is `format` alone, `TSL-E230` → `TSL-E103`, and ranks.
- Step 3: 19 independent mutants, 16 killed; the 3 survivors are F1. Killed: type parameters, `this`, predicate, rest, optional, only the first parameter compared, equal parameters counted once, parameter by text, union order, `every` → `some`, the union's own identity, other constituents dropped, any of the three call sites back on `typeId`, a function declaration taken for a literal.
  - 32 pairs of throwaway sets (destructured parameters, rest over a tuple alias, conditional and mapped types, assertions, constructors, intersections, unions, `typeof x`), each beside its two types mapped alone: every pair extracted has the same `fn` on both sides; no crash.
- Step 4, exit 0 each: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr`, `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `drt-mutation.mjs --check-fresh`. Load 9 to 12.
- Not run: the check-steps, the train-bounce guards and the full check (§9 step 5, only when approving). Baseline-only: n/a.
- Next: after F1, this review repeats steps 1 to 4 for the new diff, then the pre-merge gate.

### 2026-12-23T16:49Z · wf136-impl-T-P6-98 · in-progress → review
- Did: tests and filing only; `lower/module.ts` and the spec are as reviewed.
  - F1: `objectLiteralResult`, `functionParameter` and `functionResult` added to `PAIRS` of `overload-function-types.test.ts`, as the review gives them; the comment above them names both kinds of literal.
  - F2: filed on `main` (08ebe4e05, path corrected in 6deb3f790), `T-P6-EXIT` waits on all three: T-P6-108 (`string | Date | FormatOptions`, `TSL-E103`; `parse` and `formatDuration` have the same shape), T-P6-110 (a record handed to a supplied function, `TSL-E309`; `calendarDiff` too), and T-P6-109, which the review did not name: `FormatOptions.format` mixes literals and a record (`TSL-E117`), met between the two.
- Rebased onto `main` 6deb3f790, no conflict.
- Acceptance:
  - `npx vitest run packages/front/test/overload-function-types.test.ts packages/front/test/overloaded-functions.test.ts` → exit 0, 82 passed
  - hand-applied mutants → the 3 survivors of the review are killed (Probes); box ticked again
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, census unchanged
  - `npx vitest run packages/front tests/vitest-projects.test.ts tests/check-plan.test.ts` → exit 0, 209 files, 9948 passed
  - `pnpm check` → deferred to §9 step 5
- Gates → exit 0 each: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-98`, `check-registries`, `check-links`, `check-ccr`, `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `drt-mutation.mjs --check-fresh`; `run-check.mjs --step` 10, 71-census-freshness, 71-tsir-determinism, 72, 74, 86, 88
- Baseline-only: yes (no failure in the suites run)
- Probes (mutation of `functionTypeKey` → killing tests):
  - result by text, `typeId(result)` → `typeText(result)` → objectLiteralResult, functionResult
  - result by content, `typeId(result)` → `typeKey(ctx, result)` → functionResult
  - parameters by content, `typeId(declared)` → `typeKey(ctx, declared)` → functionParameter
- Regenerated artifacts: unchanged
- Hubs: none held
- Flakes: none
- Deviations: none
- Open: `format` has further refusals, measured on a scratch copy of tempo with its earlier ones rewritten away: `Date#toISOString` (`TSL-E214`), and `deviceOffset`, which it calls, writes a local `Date` (`TSL-E313`, the refusal of `addMonth` and six more). They are recorded here and not filed; T-P6-108 names the first.

### 2026-12-23T17:04Z · wf136-rev-T-P6-98 · review → approved (train)
- Reviewed `81e181e64` on `main` `6deb3f790` (unmoved: the rebase is a no-op). Since the last review only `overload-function-types.test.ts` changed; code, spec and census are as reviewed.
- F1 closed: the three rows are in `PAIRS` and the three survivors are killed. F2 closed: T-P6-108, T-P6-109 and T-P6-110 are on `main` and `T-P6-EXIT` waits on them. Filing T-P6-109 as well is accepted: it is a refusal of the same function.
- Step 1: tracker diff empty; `check-plan.mjs --touches-diff T-P6-98` → exit 0 (11 paths).
- Step 2, exit 0 each: `npx vitest run packages/front/test/overload-function-types.test.ts packages/front/test/overloaded-functions.test.ts` (82 passed); `tsl-census.mjs --corpus generality --check`; `packages/front`, in the suites below.
- Step 3: 12 mutants of `typeKey` and `functionTypeKey` against `overload-function-types.test.ts`, 12 killed: result by text, by `typeKey`, dropped; parameters by text, by `typeKey`, only the first compared; optional, rest; `this` and type parameters admitted; a lone type without a key; `every` → `some`. The 19 mutants and 32 pairs of the first review stand for the unchanged code.
- Step 4, exit 0 each: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr`, `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `drt-mutation.mjs --check-fresh`.
- Step 5, pre-merge gate, exit 0 each: `npx vitest run packages/front packages/tsir` (247 files, 11840 passed); `run-check.mjs --step` 10, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 83, 84, 85, 86, 88; the eight train-bounce guard files with `tests/check-plan.test.ts` and the two overload test files of `packages/translate` (551 passed).
- R4: generality census fresh (step 88), nothing to regenerate.
- Full check: not run, left to the merge train (§9.1); its acceptance line stays unticked.
- Baseline-only: yes (no failure in the suites run). Flakes: none. Hubs: none held.

train: ready

### 2026-12-23T18:50Z · wf136-train-4 · review → done (merge train, §9.1)
- full gate: train wf136-train-4, `TSL_CHECK_PROFILE=ci pnpm check` → exit 1, vitest the only step not ok (97 others ok): 655 of 660 files, 18255 passed, 16 failed: the 3 known `evaluate-decision.differential` tests and 13 load flakes (below). Accepted as green under §11 rule 10 (baseline-only: yes apart from those flakes); the "`pnpm check` exits 0" box is ticked on that basis, no run exited 0. It skips check-step 68 and the 6 Stryker-starting test files (§14).
- Flakes: 13 tests in 4 files, each a timeout of the test or of a process it starts. Load (1 minute): 22.33 at the start of the gate, 209.31 at the highest reading during it, 20.45 at the end; not recorded at each failure. Each file re-run alone once, whole, on the same tree → exit 0 (load before, after):
  - `packages/translate/test/oracle.test.ts` (3 failed: "loops agree with Node; …", "`++`/`--`, compound assignment, …", "a plain `export default function f` …"): 16 passed (19.36, 23.05)
  - `packages/cli/test/pipeline.test.ts` (1: "project-sorry: …"): 60 passed (23.05, 23.98)
  - `tests/mutation-gate.test.ts` (7: five of "(a) a red package admits only its remediation …", "exit-scope", "exit-hash"): 107 passed (23.98, 22.90)
  - `packages/cli/test/verify.test.ts` (2: "exits 0, writes a schema-valid report …", "a well-typed project: …"): 42 passed (22.90, 32.72)
- Train: T-P6-98 alone, on `main` b4661d8ad (after train wf134-train-3), no conflict; the gate ran on fa7b0e09a. `main` then moved by plan commits only (to 602b0a331); the branch was rebased onto it without conflict, identical to the gated tree outside `.plan` and `.tasks`, and `check-plan`, `check-plan --touches-diff T-P6-98`, `tests/check-plan.test.ts`, `typecheck:packages`, `check-registries`, `check-links`, `check-ccr` were re-run → exit 0.
- R4 on the top of the stack: `--check` of `gen-tsir-goldens`, `gen-corpus-lean` and the generality census, `drt-mutation.mjs --check-fresh` → exit 0; nothing to regenerate.
