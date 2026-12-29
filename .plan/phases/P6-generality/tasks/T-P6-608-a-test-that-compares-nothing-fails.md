---
id: T-P6-608
title: "A test that compares nothing fails, and the rows that compared nothing are repaired"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T05:55Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "vitest.config.ts"
  - "tests/vitest-projects.test.ts"
  - "tests/differential/service-port.differential.test.ts"
  - "tests/differential/simplify-policy.differential.test.ts"
  - "tests/differential/label-lattice.differential.test.ts"
  - "tests/differential/predicate-agreement.differential.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/fixtures/panic-trust-analysis/**"
  - "packages/front/test/fixtures/panic-trust-loader/**"
  - "packages/cli/test/drt.test.ts"
  - "packages/translate/test/eq-audit.test.ts"
  - "packages/tsir/test/builtins-catalogue.test.ts"
  - "packages/tsir/test/value.test.ts"
  - "packages/front/test/recurring-panic-reads.test.ts"
  - "packages/drt/test/compare.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/translate/test/oracle-native.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/test-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-608 — A test that compares nothing fails

> **Filed 2026-12-29T05:55Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order: the first part of T-P6-606, which lands on its own behind gate B. Reviewer: a16a6959638695214.

## Goal
A row that ends without one comparison is red in every project of vitest.

## Why
The search of T-P6-606 found rows that were green and compared nothing:

| Row | Why it compared nothing |
| --- | --- |
| `service-port.differential`, "stub satisfies the Lean contract on every row" | it reads `_tag` and `right`, which the outcome never has |
| `panic-survivors`, five of 22 rows "a checker panic at any … read never narrows the refusals" | the analysis of their program never asks that query; four other queries had no row |
| `value`, "decodes every input of `.reports/tsl/drt/*.json`", three rows | the reports hold no input today; a report of another form would look the same |
| `drt`, "an oracle entry refused with a codec text …" | no entry is refused that way today |

One more compared too little: "Not/Labeled/Obliged recurse into their own child, unchanged otherwise" (`simplify-policy.differential`) looked at neither the label nor the obligation, and gave qadi an obligation of a form that it does not take.

## Instructions
1. Each row above is repaired in a commit of its own, or goes where another row does its work.
2. `expect.requireAssertions` is on in every project. Rows that asserted only on a mismatch state what they found. The scenarios are the one exception: their steps ask `node:assert`, which vitest does not count.
3. The table of `panic-survivors` is held against the queries in `module-init.ts`. T-P6-605 lands after this task (agreed with a506a7f575ffdb1ad).

## Acceptance criteria
- [ ] Each repaired row is red on wrong code or wrong data
- [ ] A report of another form, and a case without an input, turn the rows of `value.test.ts` red
- [ ] Each project of the resolved configuration but `gherkin` requires assertions, and a row says so
- [ ] Every test file ran once with the option, and the handoff says which did not
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
