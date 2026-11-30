---
id: T-P0-53
title: "The type mapper tests the wrong ElementFlags bits: every fixed tuple is refused TSL-E115"
phase: P0
lane: front
status: done
owner: wf10-impl-T-P0-53
claimed_at: 2026-11-30T05:04:17Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/types.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P0-53 — Tuple element flags

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P5-02 (omp-adapters, 2026-09-29): `Effect.all([a, b])` has a tuple result.

## Goal

A fixed-length tuple type (`[number, string]`, `readonly [A, B]`) maps to TSIR `tuple`; a tuple with a rest, variadic or optional element keeps refusing with `TSL-E115`.

## Why

`mapTuple` (`packages/front/src/types.ts`) refuses when `elementFlags[i] & 0b11` is set, with the comment "rest (bit 0) and variadic (bit 1)". The TypeScript 7 `ElementFlags` are `Required = 1`, `Optional = 2`, `Rest = 4`, `Variadic = 8` (`typescript/unstable/sync` `ElementFlags`). So the test refuses Required and Optional elements, and would ACCEPT a Rest or Variadic one. Measured on `main` (1e9cfd1, `extractProgram` on a scratch project): `(p: [number, string]) => p[0]`, `readonly [number, string]`, a function returning `[1, "a"]`, `[number, ...string[]]` and `[number, string?]` are ALL refused `TSL-E115 tuple with rest or variadic member` — no silent wrong meaning today (a rest tuple is refused because its first element is Required), but no tuple is ever admitted. Every `Effect.all` over a tuple (EL-COMP-011 §7) is blocked by it (`packages/front/test/adapter-effect.test.ts` pins `allRow` at `TSL-E115`).

## Read first

- `packages/front/src/types.ts` `mapTuple`, `mapAliasTargetNode` (TupleType branch, which checks the SYNTAX for rest/optional and is correct)
- `packages/translate/src/types.ts` (`tuple → T × U`) and how the translator emits tuple values and `p[0]`

## Instructions

1. Refuse when `flag & (Optional | Rest | Variadic)` (14, `ElementFlags.NonRequired`); keep the syntactic check of the alias path.
2. Measure what the translator does with the newly admitted tuples (literal, index read, destructuring is refused by the lowering) against Node; refuse at the front what the emission would get wrong.
3. Regenerate goldens/corpus, list the status changes, re-measure the corpus build.

## Acceptance criteria

- [x] `[number, string]` maps to `tuple`; `[number, ...string[]]`, `[number, string?]`, `[...T]` refuse `TSL-E115` — unit tests in `packages/front/test/types.test.ts`
- [x] every newly extracted declaration builds and its Lean agrees with Node (a `#guard` probe)
- [x] `pnpm check` exits 0 (baseline-only, see the handoff)

## Out of scope

- Effect adapter changes: `Effect.all`'s lowering already builds its tuple TSIR member by member (T-P5-02).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T06:40Z · wf10-impl-T-P0-53 · in-progress → review
- Finding (§10, local deviation, Goal and Instructions kept): the defect is already fixed on `main`. T-P0-67 (same title, filed by the T-P3-15 reviewer) was delivered by T-CHK-06 (`fulfils: [T-P0-67]`, both `done`): `tupleKind` in `packages/front/src/tsapi.ts` decodes `ElementFlags` by the enum (Variadic, Rest, Optional; else required), and `mapTuple` refuses any non-required member `TSL-E115` naming kind and index. Instruction 1 is therefore met (the alias path's syntactic check is unchanged); Instruction 2 is measured by `packages/translate/test/tuples.test.ts` (literal, index read, narrowed optional reads, refused positions, real Lean + Node agreement); Instruction 3 produces no change (goldens and corpus byte-identical, so no status changes and no corpus re-measure). `adapter-effect.test.ts` already pins `allRow` as extracted. No production code changed; the reviewer may prefer to treat this task as a duplicate of T-P0-67.
- Did: one regression test in `packages/front/test/types.test.ts` (the file the acceptance names): `firstOf(p: [number, string])` maps through the checker path to `tuple [num, str]`, and `NoRest = [string, ...number[]]` (alias path) stays `TSL-E115`. `[number, string?]`, `[number, ...string[]]`, `[...T]` (checker path) are covered by `packages/front/test/tuple-types.test.ts` (withOptional, withRest, withLeadingRest, withVariadic, withInnerVariadic); `lastOf` (`[number, string?, ...boolean[]]`) in types.test.ts. Not duplicated (the types fixture is outside touches).
- Plan commit: the claim (6d7ebfa4) added T-P0-53 to T-CHK-45's `depends_on` (V10: T-CHK-45 touches `packages/front/src/types.ts`), as in e0d15160.
- Acceptance:
  - `pnpm vitest run packages/front/test/types.test.ts packages/front/test/tuple-types.test.ts` → exit 0, 55 passed
  - `pnpm vitest run packages/translate/test/tuples.test.ts packages/front/test/adapter-effect.test.ts` → exit 0, 78 passed (real Lean compiler + Node agreement rows)
  - `pnpm check` (detached, worktree) → exit 1, baseline-only: yes. Failures: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, plus 2 known load flakes: `packages/cli/test/drt.test.ts` "the right version but `lake build tsl-oracle` fails" (fake lake printed empty `lean --version`) and `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored ...)". Both re-run alone: drt.test.ts 30 passed, oracle-build.test.ts 22 passed; loadavg 69.31 71.36 58.37 at the re-run (68-71 during the full run). Every check-step ran ok.
- Mutation: reintroducing `(flag & 0b11) !== 0 → "rest"` in `tupleKind` makes 2 types.test.ts tests fail (the new one and the T-CHK-06 one); reverted.
- Gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 (ok); `node scripts/check-plan.mjs` → 0 (531 valid, 2 stale-tracker warnings, by design on a branch); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; digest not touched.
- `git diff --stat main...HEAD`: the task file and `packages/front/test/types.test.ts` only; no tracker edits.
- Open: none.

### 2026-11-30T06:10Z · wf10-rev-T-P0-53 · review → done
- Diff (§9.1): `git diff --stat main...HEAD` = the task file and `packages/front/test/types.test.ts` only, inside touches; tracker diff on the branch empty. No `src/` change.
- Deviations judged against reproduced evidence: (a) duplicate of T-P0-67 — accepted. On `main`, `tupleKind` (`packages/front/src/tsapi.ts`) decodes `ElementFlags` by the enum (Variadic, Rest, Optional, else required) and `mapTuple` (`packages/front/src/types.ts`) refuses the first non-required member `TSL-E115` naming kind and index; T-P0-67 and T-CHK-06 (`fulfils: [T-P0-67]`) are both `done`. Instructions 1-3 are met with no production change; goldens and corpus byte-identical (reproduced below). (b) optional, rest and variadic checker-path cases left in `tuple-types.test.ts` rather than `types.test.ts` — accepted: `types.test.ts` already pins the optional case on the checker path (`lastOf`, T-CHK-06) and the rest alias (`NoRest`); `[...T]`/variadic is pinned in `tuple-types.test.ts` (withVariadic, withInnerVariadic), and the types fixture is outside touches. Nit (not a bounce): the `NoRest` half of the new test repeats the existing "refuses tuple rest members (TSL-E115)" assertion. (c) the V10 edge T-CHK-45 → T-P0-53 in the claim commit — accepted: T-CHK-45 touches `packages/front/src/types.ts`; the edge is satisfied once this task is done.
- Acceptance re-run (clean worktree of the branch):
  - `pnpm vitest run packages/front/test/types.test.ts packages/front/test/tuple-types.test.ts` → exit 0, 55 passed
  - `pnpm vitest run packages/translate/test/tuples.test.ts packages/front/test/adapter-effect.test.ts` → exit 0, 78 passed (real Lean + Node agreement)
- Mutations (all killed, no survivor): M1 `tupleKind` → `(flag & 0b11) !== 0 ? "rest" : "required"` (the original bug): 12+ tuple tests fail; M2 `mapTuple` never refuses (`offending = -1`): 9 fail incl. the new test (its `NoRest` half) and T-CHK-06; M3 `mapTuple` always refuses (`offending = 0`): the new test fails (plus every fixed-tuple test); test mutation (expected elems `[num, num]`): the new test fails. All reverted (`git status` clean).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (stale-tracker warnings by design on a branch); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical.
- Rebased onto main 9044b497. R4: `gen-tsir-goldens.mjs` then `gen-corpus-lean.mjs` re-run → no diff (nothing to commit); digest not listed, not touched.
- Full run: `pnpm check` (detached, worktree, rebased on 9044b497) → exit 0, "run-check: all steps passed"; vitest 3 failed | 11877 passed, the only failures the 3 KNOWN-FAILURE `evaluate-decision.differential` tests. No load-flake re-runs needed (loadavg 42-54 during the run). baseline-only: yes.
- Main moved during the run (9044b497 → b1b19209: T-PS-23 merge and the T-TRK-38 filing, plan/task files only, no package touched): rebased again; re-ran `node scripts/check-plan.mjs` → 0. Nothing else those commits can affect.
- Open: none.
