---
id: T-P6-866
title: "A generic constant whose every instance is refused, and that can run too early, is no internal error"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-02T00:30Z
size: S
priority: normal
depends_on: [T-P6-862]
human_gate: null
touches:
  - "packages/front/src/held-early.ts"
  - "packages/front/test/held-early.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-866 — A generic constant whose every instance is refused, and that can run too early

> **Filed 2027-01-02 under PROTOCOL §16** (O5) by obj-O5, on the order of the coordinator.

## Goal
The rule of T-P6-640 accounts for a generic constant by its instances, so that ts-lean gives a result and no internal error.

## Why
Found with qadi's `http` compiled as CommonJS, and older than T-P6-862: the run ends with "ts-lean internal error: packages/core/src/Explanation.ts:218:14 can run before a value it reads is there, and nothing says what became of it". Nothing false came out. As it ships, as ES modules, qadi is not touched.

Of a generic constant the model has the instances alone. Where each is refused, no outcome has the name of the constant, and the rule looked for the name only. An ES module with a cycle of two files and six lines does it too.

## Instructions
1. Ask an outcome for `instanceOf`, and not for a beginning of its name: `fold__b` can be another constant.

## Acceptance criteria
- [ ] The small program is a row, red without the repair → exit 0
- [ ] An instance of a constant of another name still ends with the error
- [ ] qadi's `core`, `audit`, `http` and `predicate-sql` as CommonJS end without an internal error
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Modelling a cycle of files.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
