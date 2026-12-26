---
id: T-P6-391
title: "A helper program never outlives the test or command that started it"
phase: P6
lane: drt
status: in-progress
owner: wf199-impl-T-P6-391
claimed_at: 2026-12-26T23:52Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/support/oracle-process.ts"
  - "packages/drt/src/run.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/drt/test/helper-ends.test.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/translate/test/oracle-process.test.ts"
  - "packages/drt/src/helper-watch.ts"
  - "packages/drt/src/index.ts"
  - "packages/cli/src/lean/helper-watch.ts"
  - "tests/helper-watch-copy.test.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/translate/test/support/node-oracle.d.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/translate/test/oracle-post-state.test.ts"
  - "packages/translate/test/effect-oracle.test.ts"
  - "packages/translate/test/effect-data-channel.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-391 — A helper program never outlives the test or command that started it

> **Filed 2026-12-26 by the orchestrator** on the owner's request to find every way to use less processor without working less ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), "Processor").

## Goal
When the parent ends in any way, a kill included, every oracle, `lean` and `lake` it started ends within seconds.

## Why
On 2026-12-26 a compiled oracle used one full core for 5 h 28 min after its agent was stopped. A program that is busy in an endless request never looks at its closed input, and `afterAll` does not run when the test process is killed.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)

## Instructions
1. Look at every place in `packages/*/src`, `packages/*/test/support` and `scripts/` that starts a long-lived program. `scripts/heavy.mjs` has a watchdog that ends a process group; judge whether that design can be shared.
2. Prefer a guarantee of the system over a clean-up handler: the helper must end also when its parent gets SIGKILL and also while it computes.
3. Keep the order of ends of T-TRK-03 (a watched, divergent request).

## Acceptance criteria
- [ ] Kill the parent with SIGKILL while the helper is in an endless loop: the helper is gone within 5 s, for each kind of helper
- [ ] The same for a normal end, a thrown error and a time-out
- [ ] No extra process per request
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Less processor time never costs truth: no test is removed, weakened or run less often, unless nothing it reads has changed.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
