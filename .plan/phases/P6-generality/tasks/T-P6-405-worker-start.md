---
id: T-P6-405
title: "The start of a worker of the TypeScript runner costs what a thread costs"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-27T14:28Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/compile-cache.ts"
  - "packages/drt/test/compile-cache.test.ts"
  - "packages/drt/test/worker-isolation.test.ts"
  - "docs/cli.md"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/index.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/drt/test/not-begun.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-450
---

# T-P6-405 — The start of a worker costs what a thread costs

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O2, on the coordinator's order, after a finding of T-P6-403.

## Goal
A call that runs alone (`isolation: "per-call"`) starts a worker thread. The start is as cheap as it can be while the next call still sees nothing of the one before.

## Why
`drt-derived-field-names` starts about 1,400 workers, `ts-lean drt --profile pr` 1,240, of which 1,199 are for `volume-quote.ts`. The user waits for them.

## Instructions
1. Say where the time of a start goes, and count the starts of the whole test part, of step 80 and of one full `drt-mutation` run: the ceiling of the saving.
2. Write down what the isolation keeps, each property with a test that fails when it is lost: globals, prototypes, module state, modules of Node, timers, a call that never ends, a call that uses up the memory, a program that is edited between two calls.
3. Then take the cheapest form that keeps all of them.
4. The answers are the same, the outcomes of time limits included: all functions of step 80 and the fixtures, old against new.
5. **Stop rule:** under 5 % of the processor time of the whole test part, the numbers are handed off and nothing is built.

6. **The coordinator's decision of 2026-12-27, above the stop rule:** a call is made exactly as often as it is asked for (200 asked, 200 made, counted from outside), and the workers use Node's compile cache. No thread is started ahead. The docs of `ts-lean drt` say where a case is meant to run again. The code lands with the train that makes the DRT mutation results older anyway.

## Acceptance criteria
- [ ] The handoff has the parts of a start, the counts, the ceiling, and the time a user waits for `ts-lean drt --profile pr`, old and new
- [ ] `npx vitest run packages/drt/test/worker-isolation.test.ts` → exit 0, with a row for each property
- [ ] The reports of step 80 by the old and the new runner are equal
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Which modules need a worker for each call (`mutatesCaptures`), and how many cases are run.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
