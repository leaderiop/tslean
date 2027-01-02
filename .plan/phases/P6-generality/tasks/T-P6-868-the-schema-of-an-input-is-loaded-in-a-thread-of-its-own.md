---
id: T-P6-868
title: "The module of a schema that inputs are drawn from runs in a thread of its own, with a clean start"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T02:20Z
size: M
priority: normal
depends_on: [T-P6-867]
human_gate: null
touches:
  - "packages/drt/src/schema.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/schema.test.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "tests/program-runs.test.ts"
  - "spec/components/009-drt-encoding.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-868 — The module of a schema that inputs are drawn from runs in a thread of its own

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, from a question of the coordinator in T-P6-867.

## Goal

No code of the program runs in the thread of ts-lean.

## Why

`loadSchema` (`packages/drt/src/schema.ts`) imports the module of an Effect schema into ts-lean's own thread. Its top level runs there, and so do the checks of the schema, when inputs are drawn and when a given input is judged to be in the domain. All other code of the program runs in a worker or in a process of its own (the table in EL-COMP-009 §8.3).

- A file that the user loads first (`--require`, `--import`, `NODE_OPTIONS`) is active there, so the domain can be another one than the program has.
- A module that changes a built-in, ends the process or leaves something behind does it to ts-lean itself.

## Plan

1. Measure what goes between the two threads: what a decoded value of a schema can be (an object of Effect has its tag on its prototype, which a copy loses), and what the codec does with it.
2. The schema lives in a worker with the start of `tsrunner.ts`. It draws the values and judges them, and ts-lean gets the result.

## Acceptance

- [ ] A schema whose check uses what a `--require` file changes: the same inputs and the same domain as without the file; red before
- [ ] A module of a schema that changes `Math.max` or calls `process.exit` at its top level does nothing to ts-lean, and the report says what happened
- [ ] The inputs that the corpus draws for a seed are the same as before
- [ ] The row of `schema.ts` in `tests/program-runs.test.ts` and in the table of EL-COMP-009 is closed

## Handoff log
