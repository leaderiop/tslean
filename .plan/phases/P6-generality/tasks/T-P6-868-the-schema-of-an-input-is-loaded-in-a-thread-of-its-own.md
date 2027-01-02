---
id: T-P6-868
title: "The module of a schema that inputs are drawn from runs in a thread of its own, with a clean start"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T02:20Z
size: M
priority: critical-path
depends_on: [T-P6-867]
human_gate: null
touches:
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/emitted-form.test.ts"
  - "packages/cli/test/schema-domain-report.test.ts"
  - "packages/drt/src/clean-start.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/schema-draw.ts"
  - "packages/drt/src/schema-thread.ts"
  - "packages/drt/src/schema.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/without-runner.ts"
  - "packages/drt/test/one-throw.test.ts"
  - "packages/drt/test/schema-gate.test.ts"
  - "packages/drt/test/schema.test.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/support/node-stubs.d.ts"
  - "scripts/lib/drt-mutation-key.mjs"
  - "spec/changes/CCR-EL-869.md"
  - "spec/components/009-drt-encoding.md"
  - "tests/drt-mutation-key.test.ts"
  - "tests/program-runs.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-869
---

# T-P6-868 — The module of a schema that inputs are drawn from runs in a thread of its own

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, from a question of the coordinator in T-P6-867.

## Goal

No code of the program runs in the thread of ts-lean.

## Why

`loadSchema` (`packages/drt/src/schema.ts`) imports the module of an Effect schema into ts-lean's own thread. Its top level runs there, and so do the checks of the schema, when inputs are drawn and when a given input is judged to be in the domain. All other code of the program runs in a worker or in a process of its own (the table in EL-COMP-009 §8.3).

- A file that the user loads first (`--require`, `--import`, `NODE_OPTIONS`) is active there, so the domain can be another one than the program has.
- A module that changes a built-in, ends the process or leaves something behind does it to ts-lean itself.

Tried on 2027-01-02 with `runDrt`, a module of a schema and a model that answers every case wrongly (12 of 12 divergences without the change, verdict `fail`):

| What the top level of the module does | What comes out |
|---|---|
| it puts another function in the place of `BigInt` | verdict `pass`, 12 of 12 agree |
| it changes `Array.prototype.some` | the entry of the domain: 10 of 12 arguments outside, none before |
| `process.exit(0)` | the process ends with exit code 0, without a report |
| a promise that never ends, at the top level | the process ends with exit code 13, without a report |
| `for (;;) {}` | no end and no limit |

Only `ts-lean drt` loads a schema (`withSchemaDomains`, `packages/cli/src/commands/drt.ts`). In the same process follow the drawing of the cases, the comparison, the verdict, and the report. The translation, the build of Lean, the axioms and the theorems run in other processes: `verify` is a command of its own. It reads the report of the DRT, and takes from it whether the assumption on a domain is `validated` (`judgeInputDomain`). So no theorem becomes PROVEN by this, but a verdict of the DRT and an entry of `verify` can change.

## Plan

1. Measure what goes between the two threads: what a decoded value of a schema can be (an object of Effect has its tag on its prototype, which a copy loses), and what the codec does with it.
2. The schema lives in a worker with the start of `tsrunner.ts`. It draws the values and judges them, and ts-lean gets the result.

## Acceptance

- [ ] A schema whose check uses what a `--require` file changes: the same inputs and the same domain as without the file; red before
- [ ] A module of a schema that changes `Math.max` or calls `process.exit` at its top level does nothing to ts-lean, and the report says what happened
- [ ] A module of a schema that ends the process, or never returns, gives no result that looks like one: no exit code 0, and a reason at the declaration; a row for each
- [ ] The row with another `BigInt`: the verdict stays `fail`
- [ ] The inputs that the corpus draws for a seed are the same as before
- [ ] The row of `schema.ts` in `tests/program-runs.test.ts` and in the table of EL-COMP-009 is closed

## Handoff log
