---
id: T-P6-101
title: "An assumption counted per module belongs to the declaration it was recorded in: the second instance of a generic, the second name of a `const` statement"
phase: P6
lane: front
status: done
owner: wf136-impl-T-P6-101
claimed_at: 2026-12-23T10:11:52Z
size: S
priority: critical-path
depends_on: [T-P6-91]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/counted-assumption-owner.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-373
---

# T-P6-101 — whose a counted assumption is when declarations share a span

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf135-impl-T-P6-91, which fixed the same fault for the ids that name their declaration.

## Goal
Every declaration's row in the report, and every theorem about it, lists the casts, non-null assertions and number inputs recorded in it, when several declarations have one span.

## Why
`assembleReport` (`packages/cli/src/commands/verify.ts`) gives an assumption to the first declaration of the smallest span that contains it. Two declarations share a span when they are instances of one generic, or names of one `const` statement. Measured on T-P6-91's branch with `ts-lean verify --project`:

```ts
export function pair<T>(x: T, n: number): T { const m = x as T; const k = [n][0]!; return k > 0 ? m : x }
export const p1 = (n: number): number => pair(1, n)
export const p2 = (n: number): string => pair("a", n)
export const xs: readonly number[] = [1], ca: number = [1][0]!, cb: number = [2][0]!
```

`a:cast.1` and `a:cast.3`, `a:nonNull.2` and `a:nonNull.4`, and the two number inputs are all `pair__lit("a")`'s; `pair__lit(1)` has none. `a:nonNull.5` and `a:nonNull.6`, of `ca` and `cb`, are `xs`'s. A theorem about the declaration that lost its entry does not list it, so the report overstates.

## Read first
- EL-COMP-013 §4, T-P6-79, T-P6-91 (`namedDeclaration`), `packages/front/src/lower/context.ts` (`freshAssumption`), `packages/front/src/trust.ts`

## Instructions
1. Decide where the owner comes from. The TSIR node of a cast or a non-null assertion names its assumption (`assumeCast.assumption`), which decides; a kind no node names (`any`, `tsIgnore`, `numberInput`, the port contract's `external`) belongs to every declaration of the smallest span when the record cannot say which. Never to one of them by order.
2. The corpus report must not change; if it does, explain each entry.
3. EL-COMP-011 §5 states what a Layer binding is assumed to do (neither write nor retain). Add what T-P6-91 records at each port operation call: that the handler answers equal calls equally (T-P6-94 held the file).

## Acceptance criteria
- [x] `npx vitest run packages/cli/test/counted-assumption-owner.test.ts` → exit 0: two instances, two names of one statement, a kind no node names
- [x] `npx vitest run packages/cli` → exit 0
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- New assumption kinds, and any change of the ids.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T10:27Z · wf136-impl-T-P6-101 · in-progress → review
- Did: `assembleReport` (`packages/cli/src/commands/verify.ts`) gives a cast or a non-null assertion to the declarations whose TSIR holds its `assumeCast` node (`castHolders`: bodies, initialisers, `//@` lines), and an assumption no node names to every declaration of the smallest span around it (`smallestAround`). An id that names its declaration, a manifest reliance and a `//@ exact` boundary decide first, as before. The old search of the TSIR's text for the id is gone (a string literal could match it). Spec: EL-COMP-013 1.26 §4, EL-COMP-011 1.16 §5 (Instruction 3), CCR-EL-373. `vitest.config.ts`: the new test in `SPAWNING_TESTS` only (§8).
- Measured with `ts-lean verify --project` on the program of *Why*: `a:cast.1`/`a:nonNull.2` are `pair__lit("a")`'s, `a:cast.3`/`a:nonNull.4` are `pair__lit(1)`'s, `a:nonNull.5` is `ca`'s, `a:nonNull.6` is `cb`'s, `xs` has none; the two number inputs of `pair` are both instances'.
- Instruction 2: the corpus report is unchanged. `report.json` made with `main`'s `verify.ts` and with this one compare equal (`cmp`), and the regenerated digest equals the committed one.
- Acceptance:
  - `npx vitest run packages/cli/test/counted-assumption-owner.test.ts` → exit 0, 11 passed (with `main`'s `verify.ts`, the first version of the file, 9 tests, had 6 failing)
  - `npx vitest run packages/cli tests/vitest-projects.test.ts` → exit 0, 49 files, 998 passed
  - `pnpm check` exits 0: deferred to §9 step 5
- Gates, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-101`; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`; `check-registries`, `check-links`, `check-ccr`; check-steps `10-plan-lint`, `89-generality-proofs`, `90-report-claims` (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step`).
- Tree: base 906f23233; the code is in 5d87b5532, this commit changes the task file only.
- Baseline-only: not determined (no full check run).
- Probes: 19 hand-applied mutants of the rule, 19 killed (run on the new test and the five other report tests). Two survived the first run and got a test each: a node held by two declarations, a manifest reliance in two instances. By the new test: holders ignored; span fallback removed; only the first of the smallest; every span around; the largest; no containment; bodies, `ensures` or constants not walked, `requires` not walked; last holder only; manifest reliance ignored; scope label inverted; module entry on no row; only the first declaration on a row, or in the register. By `function-input-register`: id name ignored. By `reliance-id-collision`: exact boundary ignored; module-wide ids located.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: none under .reports.
- Deviations: 1. The claim commit also added T-P6-101 to the `depends_on` of T-TRK-47 (`todo`, same file `verify.ts`): `check-plan` refuses the claim without it (D-01 V10).
- Open: the number input of an instance is listed on its siblings too. That over-lists and never under-lists; the record names the function only in its note.
- Next: T-TRK-47 waits for this merge.

### 2026-12-23T10:48Z · wf136-rev-T-P6-101 · review → in-progress
- Verdict: **changes requested** (one finding; the attribution rule itself is confirmed).
- Findings:
  - [ ] `smallestAround` (`packages/cli/src/commands/verify.ts:348`) spreads an input-sized array into a call, `Math.min(...around.map(length))`. The repo guard refuses it: `npx vitest run packages/tsir/test/spread-calls.test.ts` → exit 1, 1 failed, 8 passed ("every call that still spreads an array is listed as bounded"); it fails alone too, and passes 9/9 with `main`'s `verify.ts`. `around` grows with the program (the instances of a generic, the names of a statement), so do not list it in `BOUNDED`: use `minOf` (`packages/tsir/src/bulk.ts`) or a `reduce` from `Infinity`. Keep the empty case (no declaration around → `[]`). Probe: the `reduce` form passes this guard and the task's test (20 passed); not committed.
- Did: rebased onto `main` 5fc7d50cb (no conflict); this commit changes the task file only.
- Acceptance:
  - `npx vitest run packages/cli/test/counted-assumption-owner.test.ts` → exit 0, 11 passed
  - `npx vitest run packages/cli packages/tsir tests/vitest-projects.test.ts tests/mutation-scope.test.ts tests/t-p5-08-adapter-boundary.test.ts packages/translate/test/sourcemap.test.ts packages/front/test/adapter-effect.test.ts` → exit 1, 3222 passed, 1 failed (the finding); every `packages/cli` test passed
  - `pnpm check` exits 0: not run (no approval)
- Gates on the rebased tree, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-101`; `check-registries`, `check-links`, `check-ccr`; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`; check-steps `10-plan-lint`, `89-generality-proofs`, `90-report-claims`. Tracker diff empty.
- Tree: 787b74cf7ad19f525b615d2e5745d2db62e149f2; base 5fc7d50cb.
- Baseline-only: no (the finding above is this task's).
- Probes: 18 mutants (16 of the rule, 2 of the new test's program), 18 killed: 16 by the new test; "id name ignored" by `function-input-register`; "module-wide id located by span" by `reliance-id-collision`. `ts-lean verify --project` on two modules (generics, a cast in a callback, a parameter default, a nested function, `const` statements, one id in both modules, refused instances), with `main`'s `verify.ts` and this one: every cast and assertion is of its own instance or name; the only entries that differ are the misattributed ones.
- Regenerated artifacts: unchanged; the corpus `report.json` made with `main`'s `verify.ts` and with this one is byte-identical, and the digest equals the committed one.
- Flakes: none.
- Evidence: none under .reports.
- Deviations: 1. T-TRK-47 `depends_on` T-P6-101: accepted (D-01 V10). 2. The `SPAWNING_TESTS` entry: accepted (§8).
- Open: none.
- Next: fix the finding, then run the whole `packages/tsir` suite with the `packages/cli` suite before review; the next review repeats the finding's test, the mutants of `smallestAround` and the pre-merge gate.

### 2026-12-23T10:58Z · wf136-impl-T-P6-101 · in-progress → review
- Did: fixed the review's one finding. `smallestAround` (`packages/cli/src/commands/verify.ts`) finds the smallest length with `minOf(around.map(length))` from `@ts-lean/tsir`, no longer with a call spread. `minOf` of an empty list is `Infinity`, so no declaration around still gives `[]`. `BOUNDED` in the guard's test is unchanged. No other code changed since the reviewed tree.
- Acceptance:
  - `npx vitest run packages/cli/test/counted-assumption-owner.test.ts packages/tsir/test/spread-calls.test.ts` → exit 0, 20 passed (the guard 9/9, the task's test 11/11)
  - `TSL_CHECK_PROFILE=ci npx vitest run packages/cli packages/tsir tests/vitest-projects.test.ts` → exit 0, 89 files, 3128 passed
  - `pnpm check` exits 0: deferred to §9 step 5
- Gates, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-101`; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`; `check-registries`, `check-links`, `check-ccr`; check-steps `10-plan-lint`, `89-generality-proofs`, `90-report-claims` (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step`).
- Tree: base 5fc7d50cb; the fix is e9fc385f9 (tree eb156db097ec8039b0378d9c5a86543aca9e87d7), this commit changes the task file only.
- Baseline-only: not determined (no full check run).
- Probes: the 4 mutants of `smallestAround` again, 4 killed by the new test: the largest span; every span around; only the first of the smallest; no containment. The other mutants of the first handoff were not re-run: their code is unchanged.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: none under .reports.
- Deviations: none new.
- Open: none.
- Next: the first handoff missed the finding because it ran `packages/cli` only; the repo guard on call spreads is in `packages/tsir`.

### 2026-12-23T11:07Z · wf136-rev-T-P6-101 · review (approved for the train)
- Verdict: **approved (train)**. The finding of the last review is fixed: `smallestAround` uses `minOf` (`packages/tsir/src/bulk.ts`), `BOUNDED` is unchanged, and an empty list still gives `[]`.
- Did: rebased onto `main` 206f7e50b (no conflict); this commit changes the task file only.
- Acceptance:
  - `npx vitest run packages/cli/test/counted-assumption-owner.test.ts` → exit 0, 11 passed
  - `TSL_CHECK_PROFILE=ci npx vitest run packages/cli packages/tsir tests/vitest-projects.test.ts tests/mutation-scope.test.ts tests/t-p5-08-adapter-boundary.test.ts packages/translate/test/sourcemap.test.ts packages/front/test/adapter-effect.test.ts` → exit 0, 93 files, 3223 passed (the whole `packages/cli` and `packages/tsir` suites and the train-bounce guards, `spread-calls` included)
  - `pnpm check` exits 0: not run; left to the merge train (§9.1)
- Gates on the rebased tree, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-101`; `check-registries`, `check-links`, `check-ccr`; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`; check-steps `10-plan-lint`, `89-generality-proofs`, `90-report-claims`. Tracker diff empty.
- Tree: c4d7c3d4bcc23f3fc9ff01cae7e1cf600c7630a2 (f5e96b086); base 206f7e50b.
- Baseline-only: not determined (no full check run).
- Probes: 11 hand-applied mutants, 10 killed by the new test: the largest span; the minimum over every declaration; every span around; only the first, only the last of the smallest; no containment; holders ignored; no span fallback; holders and span together; a module entry on no row. **1 survivor, not equivalent**: the length read as `span.end` alone. It differs when a function is the last name of its statement and both end together (`const beside = 2, within = (b) => { … }`): the mutant lists `within`'s suppression on `beside` too. The code is right on that program (the test with the two names swapped: 11 passed; with the mutant: 1 failed). Accepted: the mutant only over-lists, and the length is the one `main` already used. The other rule mutants and the two-module comparison of the last review were not repeated: their code is unchanged.
- Regenerated artifacts: none listed (R4: nothing to regenerate); the `--check` forms above pass, and `packages/cli/test/verify.test.ts` passes on the committed digest.
- Flakes: none.
- Evidence: none under .reports.
- Deviations: none new; the two accepted in the last review stand.
- Open: swapping the two names of the test's `within` statement would kill the survivor; for the next task that edits this test.
- train: ready

### 2026-12-23T12:02Z · wf136-train-1 · review → done (merge train, §9.1)
- full gate: train wf136-train-1, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; vitest 646 of 647 files, 18095 passed, 3 failed: the 3 known `evaluate-decision.differential` tests (baseline-only: yes). It skips check-step 68 and the 6 Stryker-starting test files (§14).
- Train: T-P6-101, then T-P6-97, stacked on `main` 206f7e50b with no conflict; the gate ran on the top of the stack, 344b91318. `main` had not moved when it ended. Only the handoff commits follow it.
- R4 on the top of the stack: `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` → exit 0; nothing to regenerate.
