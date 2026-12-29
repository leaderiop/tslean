---
id: T-P6-618
title: "A failed answer of the checker ends the judgement of module state nowhere, and the test asks at every place"
phase: P6
lane: front
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T11:17Z
size: S
priority: normal
depends_on: [T-P6-608]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/fixtures/panic-trust-analysis/**"
  - "packages/front/test/fixtures/panic-trust-loader/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-618 — A failed answer of the checker ends the judgement of module state nowhere

> **Filed 2026-12-29T11:17Z under PROTOCOL §16** (O1) by obj-O7-rev-421, on the coordinator's question about the reads past the 400th. It lands behind T-P6-608 (gate E).

## Goal
Whichever answer of the checker fails while `module-init.ts` judges the module state, the extraction goes on, with the widest reading of that place.

## Why
`panic-survivors.test.ts` lets the first 400 answers of each query fail, one by one. The largest case has up to about 2,200. All of them, tried by hand on 2026-12-29: none loses a refusal, so there is no false result. But the names that a class and its bases declare (`membersOf`, T-P6-468) are asked where nobody catches the failure. It ends the extraction of the whole project: the names behind `extends` in the 1,228th answer of `symbolAt`.

## Instructions
1. `membersOf` reads a failure as "also others", as it does for a class whose names it does not know. Any other error is thrown.
2. Look for more such places in all that `module.ts` asks of `module-init.ts`, in programs beyond those of the test, and repair them with a row each.
3. The test lets one answer fail at each place of the code that asks, wherever it stands in the order, and then others spread evenly, at no more cost than today. The row says what it does not look at.

## Acceptance criteria
- [ ] A row for each repaired place, red before the repair
- [ ] The rows find the fault of `membersOf` in the case where it was found, without knowing it
- [ ] Every answer of every query was let fail once by hand after the repair: no refusal lost, no analysis ended, no defect swallowed
- [ ] The cost of the test file before and after is in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
