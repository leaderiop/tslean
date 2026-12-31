---
id: T-P6-320
title: "TSL-C3 counts the code that runs, at level L3, and is not valid while a false statement is open (D-32)"
phase: P6
lane: evidence
status: in-progress
owner: obj-O7-rev-421
claimed_at: 2026-12-31T12:22Z
size: M
priority: critical-path
depends_on: [T-P6-318, T-P6-317, T-P6-309, T-P6-310]
human_gate: null
touches:
  - "packages/cli/src/tsl-c3.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/front/src/class-members.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/tsir/src/goldens.ts"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/census-generality.mjs"
  - "scripts/lib/census-score.mjs"
  - "scripts/lib/open-false-statements.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "packages/cli/test/score-definition.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "tests/census-generality.test.ts"
  - "tests/open-false-statements.test.ts"
  - ".plan/KPI-GATES.md"
  - "docs/cli.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-784.md"
  - ".reports/tsl/census/generality/**"
  - "fixtures/golden/tsir/manifest.json"
  - "packages/translate/test/recorded/**"
  - "scripts/lib/gate-rules.mjs"
  - ".plan/mutation-scope.json"
  - "vitest.config.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/import-layers.test.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "tests/worker-result.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-784
---

# T-P6-320 — TSL-C3 counts the code that runs, at level L3, and is not valid while a false statement is open (D-32)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The census and `verify` print the new score, the old one beside it, and "not valid" while the unsound suite or the false-theorems suite has an expected failure, or a `critical-path` soundness task is open.

## Why
The present number can rise with no better verification and falls when classes start to work (525 rows become 787 or 1,867). See D-32.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 7.2 and 7.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/tsl-c3.ts`

## Instructions
1. Rows: values and own class members (558 at 71744b2c2). Inherited copies and re-exports are no rows; types are reported beside the score.
2. A row counts at L3. L1, L2, L4, L5 and the H-15 score are printed beside it.
3. Print the rate per library, and the floors of D-32.
4. Regenerate the census and move the definition text of KPI-GATES to the new one in the same commit.

## Amendment, 2026-12-31T12:32Z (obj-O7-rev-421)
- The members of a refused class are in no file that `verify` or the census reads, so nobody could count 558 rows. The front end lists them (`class-members.ts`), and the manifest carries them (`classMembers`, CCR-EL-784).
- What the plan says is not in the committed census: a task filed on main would make the file stale. The command prints it, and the committed report never says "valid".
- `ts-lean verify` reads the list of the two suites and not the plan: every commit of the plan would make each kept answer of its tests worthless.
- `packages/front/src/lower/module.ts` is added to the touches (review, 2026-12-31; allowed by the coordinator): an instance of a generic function names that function in its outcome. T-P6-325 holds the file too: T-P6-320 lands first and T-P6-325 rebases.

## Acceptance criteria
- [ ] on the tree of 71744b2c2 the denominator is 558 and the accepted-only numerator is 97, or the difference is explained row by row
- [ ] adding a subclass to a fixture does not change the denominator by its inherited members
- [ ] a red row in either suite makes the census print "not valid"
- [ ] `npx vitest run packages/cli/test/score-definition.test.ts` → exit 0, red before the change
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
