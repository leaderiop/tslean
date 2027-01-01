---
id: T-P6-865
title: "The accounts of the corpus read the committed TSIR instead of extracting the corpus again"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2027-01-01T22:20Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/corpus-accounting.test.ts"
  - "packages/front/test/record-field-accounting.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/support/corpus-goldens.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-865 — The accounts of the corpus read the committed TSIR instead of extracting the corpus again

> **Filed 2027-01-01 under PROTOCOL §16** (O6) by obj-O6, by the coordinator's word, from GitHub's run 53182499458 of T-P6-829.

## Goal

The rows that account for fixtures/apps are far below their limit of 30 s on GitHub's machine, without a higher limit.

## Why

- "accounts for every exported declaration and every callee of fixtures/apps" took 33.3 s in run 53182499458 and 20.9 s in main's run 53174012363; its limit is 30 s. Its sister in record-field-accounting.test.ts took 20.2 s and has the same limit.
- The limit was written for 2.7 s, with 47 files in fixtures/apps (5af334c68, 2026-09-29). There are 53 now. So the number of programs is not the reason: one extraction costs more.
- One extraction now takes about 6.2 s of processor time in Node and 10 to 11 s with the compiler's process and the start (this machine, load 100 to 140). It asks the compiler 86,468 questions; 40,566 of them come from the judgement of how a module loads (`moduleInitJudgement`). That part is O7's.
- `72-tsir-goldens` and a row of type-order.test.ts already hold the committed TSIR of the same project, byte for byte, against a fresh extraction. The accounts do not need one of their own.

## Plan

1. `support/corpus-goldens.ts` reads the modules and the manifest of `fixtures/golden/tsir`.
2. The three rows with the limit of 30 s ask those. What they claim stays: each exported declaration is in its module's TSIR or refused with an error at its site, each callee resolves, each record has the fields of its interface, and the program decodes.

## Acceptance

- [ ] The rows are red when a declaration, a field or a callee is taken out of the goldens, and when a refusal has no error
- [ ] The processor time of the three files before and after is written here
- [ ] No limit is higher than before
- [ ] The nine quick checks and the front files that are touched are green

## Handoff log
