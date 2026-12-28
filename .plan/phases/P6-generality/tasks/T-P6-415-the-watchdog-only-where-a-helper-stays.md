---
id: T-P6-415
title: "A change of the watchdog of the Lean helpers makes 356 test files run again: who only starts Lean and reads its answer does not load it"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-27T19:53Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/model-stops.ts"
  - "spec/changes/CCR-EL-457.md"
  - ".plan/ARCHITECTURE.md"
  - ".plan/GLOSSARY.md"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/diagnostics.ts"
  - "packages/cli/src/lean/helper-watch.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/recording.ts"
  - "packages/cli/src/lean/start.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/compiled-fixpoint.test.ts"
  - "packages/cli/test/fixtures/lean/drivers.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/lean-audit.test.ts"
  - "packages/cli/test/lean-scenarios.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verify-matcher-deps.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - "packages/translate/test/spread-merge.test.ts"
  - "packages/translate/test/support/lean-probe-cache.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/check-lean-seam.mjs"
  - "scripts/check-steps/82-lean-seam.mjs"
  - "scripts/lean-scenarios.mjs"
  - "scripts/lib/module-loads.mjs"
  - "spec/README.md"
  - "spec/process/definitions-of-done.md"
  - "tests/drt-mutation-key.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-457
---

# T-P6-415 — The watchdog only where a helper stays

> **Filed 2026-12-27T19:15Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A change of one module of `packages/cli/src/lean` makes only the test files run again that need this module for what they judge.

## Why
Ten lines in `helper-watch.ts` (T-P6-404) made 356 test files run again, 8,731 s of run time. 361 of 888 test files load `packages/cli/src/lean`, which had 7 commits between 2026-12-24 and 2026-12-27.

## Read first
- `packages/cli/src/lean/toolchain.ts`, `helper-watch.ts`, `index.ts`; `scripts/check-lean-seam.mjs`; `packages/translate/test/support/lean-probe.ts`.

## Instructions
1. Measure, from the records: per module of `packages/cli/src/lean`, how many test files load it, and how many need it.
2. Amend `touches` with what the cut changes. Who starts Lean once and reads its answer gets a small module, without the watchdog, the pool and the report. The watchdog is loaded only where a helper stays alive.
3. Nothing loses its protection: a Lean process that hangs in a test is still ended by somebody.
4. A guard that holds the numbers.

## Acceptance criteria
- [ ] The numbers of item 1 before and after, for `helper-watch.ts` (356) and for each other module
- [ ] A row where a Lean process hangs, for each way a test starts Lean: it is ended
- [ ] The guard is red when a module that only starts Lean loads the watchdog again
- [ ] The merge is announced to the coordinator: it makes the same files run once more
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
