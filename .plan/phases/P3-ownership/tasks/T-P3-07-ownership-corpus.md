---
id: T-P3-07
title: "Ownership corpus: positive and negative fixtures"
phase: P3
lane: front
status: done
owner: wf9-impl-T-P3-07
claimed_at: 2026-11-30T04:33:54Z
size: M
priority: normal
depends_on: [T-P3-08]
human_gate: null
touches:
  - "fixtures/ownership/**"
  - "packages/front/test/ownership-corpus.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C5]
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-07 — Ownership corpus: positive and negative fixtures

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-08](T-P3-08-ownership-integration.md)
> **Unblocks:** [T-P3-EXIT](T-P3-EXIT-p3-exit.md), [T-P3-09](T-P3-09-p309-normative.md)

## Goal

`fixtures/ownership/{positive,negative}/*.ts` hold one fixture per rule counterexample from the spec (negative, with its expected `TSL-E3xx` in the file name) and one safe variant each (positive). A test asserts the exact codes.

## Why

The corpus is the P3 gate (KPI-GATES row 1) and later the regression net when P8 relaxes rules.

## Read first

- `spec/components/007-ownership-tier1.md`

## Deliverables

- fixtures + provenance rows + test

## Instructions

1. Each negative fixture has a comment with the JS behaviour that a naive functional translation would get wrong.

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/ownership-corpus.test.ts` passes
- [x] every rule in the spec has ≥ 1 negative and ≥ 1 positive fixture
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (baseline-only: the 3 KNOWN-FAILURE differential tests plus one load flake that passes alone; handoff)

## Pitfalls

- Keep the fixtures type-valid under `fixtures/tsconfig.json` (extend its include), or they're refused for the wrong reason (TSL-E001).

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T06:05Z · wf9-impl-T-P3-07 · in-progress → review
- Did: `fixtures/ownership/negative/` (16 files) holds one fixture per counterexample of spec 007 (§2 readonly cast, §3 R-Escape, §4 R-UniqueParam, §4a R-ReceiverMutation and R-InteriorAssignment, §5 R-Identity `===` and collections, §6 R-Exact, §7 R-LiveIteration, §8 R-ThrowPath, §9 R-Capture and R-External, §10 realm: await, accessor, reflected realm operation, `this`-mutation), named after the code that refuses it, each with a leading comment stating the JS behaviour a naive functional translation gets wrong. `fixtures/ownership/positive/` (14 files) holds one safe variant per rule. `fixtures/ownership/tsconfig.json` extends `fixtures/tsconfig.json`. `packages/front/test/ownership-corpus.test.ts` (112 tests): (1) the fixture list on disk equals the test's manifest; (2) the rule set is READ from the §11 table of spec 007 (TSL-E300..E314), and every code needs a negative fixture named after it that expects it, or a `NO_PRODUCER` row, plus a positive fixture; (3) every declaration of every fixture has its exact status and codes, in production extraction AND with the test-only `keepReceiverMutation` (the passes are the net: E300/E301/E306/E307 appear there, while production refuses the same shapes first with E313/E314, as `ownership-integration.test.ts` pins); (4) extraction uses `onLoaded: assertTypeValid`, so a type-invalid fixture fails the whole corpus (TSL-E001 pitfall); (5) the codes with no producer are emitted nowhere in the corpus; (6) each negative comment names the JS behaviour and the naive translation; (7) the stated JS value of each negative is run in Node (`storeThenZero()[0].timeout === 0`, `aliasObserves() === 5`, `visits() === 4`, `setOfTwins() === 2`, `keyCount({ timeout: 1, debug: true }) === 2`, `redefined() === 2`, `afterAppend() === 4`, `aliasSees() === 2`, the group builder's map, the accessor read twice, the `this` method). Provenance row appended to `fixtures/README.md`.
- Acceptance:
  - `pnpm vitest run packages/front/test/ownership-corpus.test.ts` → exit 0, 112 passed
  - every rule has ≥ 1 negative and ≥ 1 positive: asserted by the test's "every rule of spec 007 §11" block (15 codes, each green)
  - `pnpm check` (worktree, detached) → exit 1; the only failures: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored …)" (fake lake answered empty `lean --version` under load: the documented load flake). Re-run alone: `pnpm vitest run packages/cli/test/oracle-build.test.ts` → exit 0, 22 passed, load 18.49 20.18 20.84. Every other step of the 90 ok (72-tsir-goldens, 74-corpus-lean, 77-regeneration, 12-fixture-types, 10-plan-lint, 90-report-claims included).
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (531 tasks valid, the expected stale-tracker warning on a branch); `node scripts/check-fixture-types.mjs` → exit 0; `node scripts/check-extract-callers.mjs` → exit 0; `npx tsc -p fixtures/ownership/tsconfig.json --noEmit` → exit 0
  - `pnpm vitest run packages/front/test/ownership-corpus.test.ts tests/vitest-projects.test.ts tests/test-tree-purity.test.ts packages/front/test/front-hygiene.test.ts` → exit 0, 776 passed
  - `git diff --stat main...HEAD` → 34 files, all inside `touches`; no tracker diff
- Tree: cb9ace1527b2b66bad7fcd69c32fd90324ed4aae before this entry; base abe17042
- Baseline-only: yes (3 KNOWN-FAILURE differential + 1 load flake passing alone, §11.10)
- Probes (each restored, the suite green after): M1 negative `E305` fixture made non-reflective → 3 failed; M3 positive `===` on records → 2 failed; M4 a rule's only positive untagged → 1 failed; M5 wrong expected `kept` code → 2 failed; M6 negative comment without "naive" → 1 failed; M7 a type-invalid file added → 63 failed (ProjectErrors TSL-E001). Survivors: none.
- Regenerated artifacts: unchanged (no input of the TSIR goldens, Lean corpus or digest changed; steps 72/74/77 ok)
- Flakes: `packages/cli/test/oracle-build.test.ts` (SIGTERM-ignored case) failed in the full run, passed alone, load 18.49
- Evidence: commit d7aee6dd
- Deviations:
  1. The pitfall says to keep the fixtures type-valid by extending the include of `fixtures/tsconfig.json`. Not done: that file is the verified corpus project (`packages/cli/src/pipeline/layout.ts` `CORPUS.tsconfig`, `lower-module.test.ts`, `check-report-claims.mjs`, the extract step whose detail counts every declaration outcome), so 30 ownership modules would join the corpus extraction and its report. Instead the corpus has its own `fixtures/ownership/tsconfig.json` extending it (same compiler options) and the test extracts with `assertTypeValid`, which fails on any TypeScript error (probe M7). `fixtures/tsconfig.json` stays outside `touches`.
  2. The Goal says each negative carries "its expected TSL-E3xx in the file name". Three §11 codes have no producer in extraction today (`rg` over `packages/front/src`): TSL-E309 (R-External, wired by T-P3-10, todo), TSL-E311 (`this`-mutation: v0 refuses object-literal methods, TSL-E214) and TSL-E312 (borrowed mutation: refused as TSL-E313 in production, TSL-E300+TSL-E301 by the passes). Their counterexamples are fixtures named after the code that refuses them TODAY (`E243-uncontracted-external.ts`, `E214-this-mutation.ts`, `E313-readonly-is-not-frozen.ts`), listed in the test's `NO_PRODUCER` table, and the test asserts none of the three codes is emitted. Naming them `E309-…` etc. would assert a code the extractor never produces. All three counterexamples are refused, so nothing is silently accepted.
  3. E300/E301/E306/E307 negatives are refused in production by E313/E314 (the lowering runs first); the file name carries the pass code, asserted with `keepReceiverMutation`, and the production code is asserted too.
- Open: (a) spec 007 §2 and §10 say a borrowed-local write MUST be TSL-E312 and a `this` write TSL-E311, which no pass emits; sound (refused by other codes) but the spec text overstates. For T-P3-09/T-P3-EXIT to decide whether to reword the spec or file a producer. (b) T-P3-10 (touches `packages/front/test/**`) will turn `E243-uncontracted-external.ts`'s rule into a produced code; it should then add an E309 negative and drop the `NO_PRODUCER` row. (c) T-P0-63 (in flight) only removes TSL-E300 over-refusals; the corpus' E300 shapes are true escapes and the R-Escape positive's local builder already extracts under `keepReceiverMutation`, so no conflict is expected, but its reviewer should run this file.
- Next: the reviewer re-runs `pnpm vitest run packages/front/test/ownership-corpus.test.ts` and the cheap gates; T-P3-09 may cite `fixtures/ownership/` as the enforcing corpus for ADR-EL-012 invariants.

### 2026-11-30T05:35Z · wf9-rev-T-P3-07 · review → done
- Reviewed (PROTOCOL §9, order 1-5) from `../tsl-T-P3-07`; the implementer's log was not trusted.
- Diff: 34 files, all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No `spec/` change (no CCR needed), no new diagnostic code, provenance row present (`planned` is the README's birth category, line 21). Every counterexample of spec 007 (§2, §3, §4, §4a, §5, §6, §7, §8, §9 R-Capture and R-External, §10 accessor, reflected realm operation, `await`, `this`) has a negative fixture, and every §11 code has a positive one.
- Deviations, judged against evidence:
  1. Own `fixtures/ownership/tsconfig.json` instead of extending `fixtures/tsconfig.json`: accepted. `packages/cli/src/pipeline/layout.ts:31` makes `fixtures/tsconfig.json` the verified corpus project, and `scripts/check-fixture-types.mjs` checks it, so extending its include would pull 30 refusing modules into the corpus report. Type validity of the ownership corpus is enforced by `assertTypeValid` (probe M7 of the implementer) and by `npx tsc -p fixtures/ownership/tsconfig.json --noEmit` → exit 0.
  2. `NO_PRODUCER` for TSL-E309/E311/E312: accepted. `grep -rnE '"TSL-E31[12]"|E31[12]\b' packages/*/src scripts` → no hit; TSL-E309 appears only in comments (`effects.ts:235`, `lower/module-init.ts:46`). The test is a tripwire: a future producer fails "a code with no producer is not emitted anywhere".
  3. Production codes E313/E314 ahead of the pass codes: accepted; both modes are asserted per declaration.
- Acceptance (re-run):
  - `pnpm vitest run packages/front/test/ownership-corpus.test.ts` → exit 0, 112 passed (before and after the rebase)
  - every rule has ≥ 1 negative and ≥ 1 positive: the "every rule of spec 007 §11" block, 15 codes read from the spec, green; checked by hand against the §11 table
  - `pnpm check` (rebased tree 79120dda, onto main 6d7ebfa4) → exit 0, `run-check: all steps passed`, 90 steps ok (72-tsir-goldens, 74/75/77, 90-report-claims included); vitest 11838 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, ratchet OK; no other failure, no flake. Load during the run up to 81.9.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (531 valid, stale-tracker warning expected on a branch); `node scripts/check-fixture-types.mjs` → 0; `node scripts/check-extract-callers.mjs` → ok; `pnpm vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts packages/front/test/front-hygiene.test.ts packages/front/test/ownership-integration.test.ts` → 702 passed.
- Mutations (independent of the implementer's; each restored, tree clean after): A R-LiveIteration off (`ownership/local.ts`) → 1 failed; B collection R-Identity off (`ownership/integrate.ts`) → 2 failed; C E308 recoded to E302 (`adapters/async.ts`) → 2 failed; D a refused `===` added to a positive fixture → 2 failed; E a negative made safe (`a.n === b.n`) → 3 failed; F the E311 `NO_PRODUCER` row dropped → 2 failed; G a TSL-E315 row added to the spec's §11 table → 2 failed; H the test ignores the `kept` expectations → 9 failed; I the method removed from `E214-this-mutation.ts` → 3 failed; K the JS of `E306-live-iteration.ts` changed → 1 failed; L a positive's `kept: []` dropped → 1 failed. Survivors: none.
- Rebase: onto main 6d7ebfa4; one conflict in the append-only `fixtures/README.md` provenance rows (T-P5-06's `apps/json-keys.ts` row), both rows kept, main's first.
- R4: the task lists no regenerated artifact; steps 72/74/77 and the digest test green on the rebased tree, nothing regenerated.
- Baseline-only: yes
- Nits (non-blocking): (a) the Node test of `E307-throw-after-mutation.ts` checks the throw and the normal return but not the comment's stated partial mutation (`cell.n === -1` after the catch), because `setThenCheck` is module-private; (b) `readsAcrossAwait(0) === 43` depends on the preceding `writesAcrossAwait(41)` in the same file (module state across tests); (c) vite prints a `dynamic-import-vars` warning for the template-literal `import()` in the test (harmless).
- Open (carried over, recommended for filing): spec 007 §2 and §10 say TSL-E312/TSL-E311 MUST be emitted, and no pass emits them. The implementer recorded this for T-P3-09/T-P3-EXIT but filed no task; T-P3-09's Goal does not name it, so the P3 exit should check it.
- Protocol conflict reported: the workflow ran up to 10 agents at once, while PROTOCOL §14 caps concurrent agents at 5.
- Main moved after the full run (749e7e02, the T-P2-33 claim: a task file and both trackers only); rebased again, re-ran what it can affect: `node scripts/check-plan.mjs` → exit 0.
- Main moved again before the merge (T-P5-03c merged, 8197e879: `packages/drt/src/effect.ts`, `packages/drt/src/tsrunner.ts`, `packages/drt/test/effect.test.ts` and plan files; another package). Rebased, re-ran what it can affect: `pnpm typecheck:packages` → 0; check-steps 72-tsir-goldens, 74-corpus-lean, 77-regeneration run individually → 0; `pnpm vitest run packages/drt/test packages/front/test/ownership-corpus.test.ts` → 11 files, 465 passed; `node scripts/check-plan.mjs` → 0.
