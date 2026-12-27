---
id: T-P6-411
title: "`ts-lean drt` prints PASS and exits 0 when it compared no case, and no summary says how many functions, theorems and mutants were never compared with Node"
phase: P6
lane: drt
status: done
owner: obj-O9
claimed_at: 2026-12-27T18:33Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - ".plan/GLOSSARY.md"
  - ".plan/KPI-GATES.md"
  - ".reports/tsl/drt/ceilings.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/drt/nightly.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "docs/cli.md"
  - "features/step-definitions/AnalyzeSteps.ts"
  - "features/step-definitions/DrtSteps.ts"
  - "features/ts_lean_drt.feature"
  - "fixtures/README.md"
  - "fixtures/analyze-claims/drt-ran-nothing.json"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/report.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/drt-nothing-compared.test.ts"
  - "packages/cli/test/drt-primitive-unions.test.ts"
  - "packages/cli/test/drt-zones.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/schema-domain-report.test.ts"
  - "packages/cli/test/support/claims-world.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/clock-reads.test.ts"
  - "packages/drt/test/mutation.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/schema-gate.test.ts"
  - "scripts/check-report-claims.mjs"
  - "scripts/check-steps/80-drt-pr.mjs"
  - "scripts/check-steps/86-drt-mutation-fresh.mjs"
  - "scripts/drt-mutation.d.mts"
  - "scripts/drt-mutation.mjs"
  - "scripts/lib/drt-ceilings.mjs"
  - "scripts/lib/drt-mutant-run.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "spec/README.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/013-tsl-report.md"
  - "spec/invariants.md"
  - "tests/drt-ceilings.test.ts"
  - "tests/drt-mutation-fresh.test.ts"
  - "tests/drt-mutation-key.test.ts"
  - "tests/drt-mutation-post-state.test.ts"
  - "tests/drt-mutation-survivors-nightly-baseline.test.ts"
  - "tests/drt-mutation-survivors.test.ts"
  - "tests/id-grammar-callers.test.ts"
  - "tests/step-record.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-454
---

# T-P6-411 — Nothing compared is no agreement

> **Filed 2026-12-27T18:33Z under PROTOCOL §16** by obj-O9, on the coordinator's order.

## Goal
Whoever reads a verdict of the DRT, a theorem or the mutation summary sees how much was never compared with Node.

## Why
`ts-lean drt --only v:apps/field-path-project.ts` prints "0 functions, 0 cases", PASS, and exits 0. In 8 of the 50 corpus modules of the DRT report no function runs; 188 PROVEN theorems are about them, and nothing says that their model was never compared. The mutation run ends with "score 100 %" while 171 of 600 mutants were not compared. TSL-S3 asks for 0 divergences, which a function that never runs meets.

## Read first
- `finalizeReport` in `packages/drt/src/run.ts`, `summaryLine` and the exit code in `packages/cli/src/commands/drt.ts`
- `judgeFidelity` and `theoremBoundaries` in `packages/cli/src/claims.ts`
- `totalsOf` and `checkFresh` in `scripts/drt-mutation.mjs`

## Instructions
1. A run with exported functions of which none was compared has the verdict `nothing-compared` and an exit code of its own, 3. So has a run without an exported function when `--only` names a declaration, or when the front end refused a function or constant of the selection. Only a run over whole modules that export nothing at all says so and exits 0 (coordinator, 2026-12-27, after the review).
2. A run that compared some says "compared n of N exported functions" in the PASS line and names each that did not run, with its reason. The reason "reached through the exported functions" is given only where one of those was compared.
3. Every reader of the verdict and of the exit code knows the new one: CI, the corpus steps, `verify`, `report`, the mutation run. The report gets a new format version if its shape or its verdicts change.
4. A PROVEN theorem about a declaration that was never compared stays PROVEN and carries a boundary that says so, in its line and in the summary, as `fidelity-refuted` does.
5. The mutation summary is "K killed, S survived, U not compared" and every other status, which add up to all mutants, then the kill rate over all of them. The score of 100 % goes. Step 86 prints the same line.
6. One committed file holds the ceilings: the names of the exported functions not compared and of the modules with nothing compared, and the counts of the mutants that nothing caught. A higher number fails, and a lower one fails until the file is lowered in the same commit.
7. TSL-S3 in KPI-GATES gets the number compared beside the divergences.

## Acceptance criteria
- [x] `npx vitest run packages/cli/test/drt-nothing-compared.test.ts tests/drt-ceilings.test.ts` → exit 0, red before the change
- [x] `ts-lean drt` on `field-path-project` alone does not exit 0 and does not print PASS
- [x] Rows for: no exported function, all compared, some compared, none compared, all cases outside the model
- [x] The statuses in the summary add up to the number of mutants
- [x] A ceiling that is passed and one that is not lowered both fail their step
- [x] Hand-applied mutants of each new branch are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A wire form for `unknown`: T-P6-412.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T20:10Z · obj-O9-rev-411 · claimed → done (review, approved)
- Did: obj-O9 wrote it (3 commits, and 1 after the first findings). The review found two wrong answers in `verify`: a compared function was called "never compared with Node" when a theorem was about it and another one, and a function of a changed module lost the boundary when a compared function called it. Both are repaired, the second in the claims report too.
- Added in the review, on the coordinator's order: exit 3 for a selection without a comparison (instruction 1), the functions and modules of `ceilings.json` by name, since one won would hide one lost (instruction 6), ceilings for the 5 `outside-only` and the 2 `unreachable` mutants, and a row for a constant.
- Numbers: 142 of 173 extracted exported functions compared, 8 modules with nothing compared, 600 mutants = 416 killed + 0 survived + 171 not compared + 6 equivalent + 5 outside only + 2 unreachable, kill rate 69.33 %. 7 functions and constants of the corpus are refused by the front end and in no number.
- The 5 `outside-only` do not stand with the 171: their functions are compared in the unmutated run, and the mutant never answers.
- Open: `.reports/tsl/drt/nightly.json` is still `tsl-drt-report/1`; it comes in the new format with the complete run that is owed before the phase exit. `mutation.json` was written by its script with `--scope program`: no mutant ran again, all 600 results are kept.
- `pnpm check`: left to the sentinel (PROTOCOL §9.2).
