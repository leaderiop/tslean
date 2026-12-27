---
id: T-P6-322
title: "A modelled built-in counts as one that may throw anything: `out.push(x)` beside a `throw`, and `toFixed` inside a `try`, are refused (TSL-E240, TSL-E239)"
phase: P6
lane: front
status: blocked
owner: obj-O9
claimed_at: 2026-12-27T03:06:48+01:00
size: M
priority: normal
depends_on: [T-P6-277]
human_gate: null
touches:
  - "packages/translate/test/lambda-builders.test.ts"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/verify/report.json"
  - "packages/front/test/restricted-on-return.test.ts"
  - "packages/translate/test/restricted-on-return.test.ts"
  - "packages/translate/test/fixtures/restricted-on-return/**"
  - "vitest.config.ts"
  - "features/ts_lean_extract.feature"
  - "features/step-definitions/ExtractSteps.ts"
  - "fixtures/golden/tsir/**"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/mutation-ownership-params-realm.test.ts"
  - "packages/front/test/date-local-time.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/src/t322.ts"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/components/013-tsl-report.md"
  - "spec/invariants.md"
  - "packages/cli/test/fixtures/lean/project-external-hypothesis.scenario.json"
  - "proof/TsLeanProofs/IterativeRoleNames.lean"
  - "proof/TsLeanProofs/IterativeJsonDepthGuard.lean"
  - "proof/TsLeanProofs/GroupByHead.lean"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "lean/TsLeanCorpus/**"
  - "packages/translate/src/program.ts"
  - "packages/translate/test/unknown-holder-loop.test.ts"
  - "packages/translate/test/taken-nilable-elements.test.ts"
  - "packages/translate/test/splice-rebinding.test.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/lambda-result-exactness.test.ts"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "packages/translate/test/flatmap-result.test.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/collection-constructors.test.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/apps__field-path-project.tsir.json"
  - "fixtures/golden/tsir/apps__json-parse.tsir.json"
  - "fixtures/golden/tsir/apps__iterative-role-names.tsir.json"
  - "fixtures/golden/tsir/apps__iterative-json-depth-guard.tsir.json"
  - "fixtures/golden/tsir/apps__group-by-head.tsir.json"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/front/test/fixtures/error-constructors/input.ts"
  - "packages/front/test/fixtures/throws/input.ts"
  - "packages/front/test/support/lib-members.ts"
  - "packages/front/src/call-throws.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/throws.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "packages/tsir/src/builtins/es/array.ts"
  - "packages/tsir/src/builtins/es/collections.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/builtins/es/globals.ts"
  - "packages/tsir/src/builtins/es/members.ts"
  - "packages/tsir/src/builtins/es/misc.ts"
  - "packages/tsir/src/builtins/es/number.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/test/built-ins-that-cannot-throw.test.ts"
  - "packages/front/test/built-ins-that-cannot-throw.test.ts"
  - "packages/front/test/fixtures/built-ins-that-cannot-throw/**"
  - "packages/front/test/builtins-lib.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/translate/test/built-ins-that-cannot-throw.test.ts"
  - "packages/translate/test/fixtures/built-ins-that-cannot-throw/**"
  - "fixtures/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-431                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-322 — A modelled built-in counts as one that may throw anything: `out.push(x)` beside a `throw`, and `toFixed` inside a `try`, are refused (TSL-E240, TSL-E239)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
What each built-in can throw is a fact of its catalogue row, taken from the standard.

## Why
`throw new Error(m)` and `out.push(x)` in one function is ordinary "validate and collect" code. `throws.ts:113, 128` takes every call for a throw of unknown type.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3 and 4.7
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/throws.ts`
- `packages/tsir/src/builtins/catalogue.ts`
- `packages/tsir/src/builtins/flow-facts.ts`

## Instructions
1. Add to each row: throws nothing, throws a `RangeError` or `TypeError` under a stated condition, or runs a callback (then the callback's throws). The value comes from the ECMAScript text; a row with no entry stays "anything".
2. Use it in E240 and E239, also for `try … finally` with no `catch`.
3. Check the table: for each row that claims a throw, run the case in Node; for each that claims none, run the DRT's inputs.

## Acceptance criteria
- [ ] the programs of report section 2.3 extract and equal Node
- [ ] `(1).toFixed(101)` inside a `try` gives the `RangeError`
- [ ] B15 and B16 of appendix D equal Node
- [ ] `npx vitest run packages/front/test/built-ins-that-cannot-throw.test.ts packages/translate/test/built-ins-that-cannot-throw.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T09:53Z · obj-O9 · claimed → claimed
- Did: takes the task over from wf200-impl-T-P6-322, which a usage limit stopped and which does not come back. Branch `tsl/T-P6-322-built-ins-that-cannot-throw` at dffd43da1 is kept, with its worktree.
- Next: rebase onto `main` (T-P6-361, T-P6-360, T-P6-372 moved the modules), finish the evidence, review.

### 2026-12-27T11:07Z · obj-O9 · claimed → blocked
- Why: the Lean text of four corpus modules and the TSIR of five change, so the outside pin `.reports/tsl/drt/pr.json` (check-step 80-drt-pr) and the mutation report `.reports/tsl/drt/mutation.json` (check-step 86, D-22) are stale. T-P6-277 is active, holds both and has them regenerated on its branch (PROTOCOL §6.3 c, D-22 M2).
- Unblocking condition: T-P6-277 `done`. Then rebase and run the generators. The code is finished and can be reviewed now: the handoff entry is on the branch.

### 2026-12-27T11:40Z · obj-O9 · plan amendment (PROTOCOL §6.3), after the review
- `touches` += the ninth realm assumption (`realm.ts`, its tests, the goldens, three spec files) and the suite of unsound programs, whose externals can now throw.
- Shared: `ownership/realm.ts` with T-P6-382 (here only the list `REALM_ASSUMPTIONS` and its comments), `spec/invariants.md` with T-P6-371 (here INV-EL-015), `unsound-programs/**` with T-P6-262 and T-P6-302 (here `answer`, `choices`, `report` and one new file), the goldens and the two migration tests with T-P6-277, which merges first.
