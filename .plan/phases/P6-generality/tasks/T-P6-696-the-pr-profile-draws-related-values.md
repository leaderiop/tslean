---
id: T-P6-696
title: "The generator of the DRT draws values that are related to each other and to the source, so that the pr profile kills the 15 mutants that only the nightly one kills"
phase: P6
lane: drt
status: claimed
owner: obj-O5
claimed_at: 2026-12-30
size: M
priority: normal
depends_on: [T-P6-458]
human_gate: null
ccr: CCR-EL-694
touches:
  - "scripts/lib/gate-rules.mjs"
  - ".reports/tsl/census/generality/against-node.md"
  - ".reports/tsl/census/generality/census.json"
  - ".reports/tsl/census/generality/report.md"
  - "vitest.config.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/**"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "spec/changes/CCR-EL-694.md"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/ceilings.json"
  - ".reports/tsl/drt/mutation.json"
kpis: [TSL-S3]
adrs: []
evidence: []
---

# T-P6-696 — The pr profile draws related values

> **Filed 2026-12-30 under PROTOCOL §16** by obj-O5, by order of the coordinator.

## Goal
The pr profile kills these mutants with the number of cases that it has.

## Why
15 of the 717 mutants of `.reports/tsl/drt/mutation.json` are killed by the nightly profile alone (14 before T-P6-458). A pull request that makes such a mistake is not stopped. The last one shows how thin it is: `evalTreeDirect` was killed by one case of 600, and by none when the fields of a record changed their order.

What they need is mostly not a boundary but two inputs that fit each other. (First case that shows it; divergences of the cases of the nightly run.)
- `apps/field-path-project.ts#projectRec`, ten: `eq-negate:0`, `const+1:0`, `const-1:0`, `const+1:1`, `const-1:1`, `if-negate:3` (2038; 1 to 5 of 4505), `eq-negate:1`, `const+1:2`, `if-negate:4` (319; 5 or 6 of 4505), `drop-right-and:2` (435; 13 of 4505). They sit at a list with one element whose text decides, probably a path that has to fit the key of the record.
- `apps/json-parse.ts`, three: `scoreOf:const+1:0`, `scoreOf:const-1:0` (334; 22 of 31536), `entryCount:drop-right-and:0` (none of 31536 cases differs: the report says how it is killed). Probably a text that is JSON of the form that the function reads.
- `apps/number-guard-erasure.ts#isBoundedValue:drop-left-and:0` (315; 33 of 18020): a number that is not finite beside one that is.
- `apps/predicate-tree.ts#evalTreeDirect:rel-swap:ge->le:0` (285; 32 of 13515): a comparison of a field with a bound that is reached.

## Instructions
1. For each of the 15, look at the input that kills it, and write down what is rare in it.
2. Draw such values more often: a value that is equal to one already drawn for the same call, one next to it, one next to a number of the source, a text of the source, a short list of keys that the record has, JSON of a form that the source reads. No case more, and what is drawn today is still drawn.
3. The results depend on the generator, so all 717 are repeated once at the end.

## Acceptance criteria
- [ ] None of the 15 needs the nightly profile, or the handoff says why it does; no mutant is lost to the pr profile.
- [ ] The pr profile has as many cases as before, and its time is compared.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
