---
id: T-P6-569
title: "The ten costliest test files take half the time, with the same rows"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-28T21:49Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "packages/cli/test/verdict.test.ts"
  - "tests/drt-mutation-key.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/translate/test/large-types.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/cli/test/gave-up.test.ts"
  - "packages/front/test/lower-panic-queries.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-569 — The ten costliest test files

> **Filed 2026-12-28T21:49Z under PROTOCOL §16** (O3) by obj-O3-375, on the coordinator's order.

## Goal
The ten test files that cost the landings most take half the time, and every row stays and still catches what it catches today.

## Why
A calculation: the last 100 landings on main, replayed against the records of 974 test files (18,223 s for all). 10 files hold 24 % of all test time asked, 50 hold 54 %. Half of the ten would save about 12 %. That half is a goal and no finding.

| File | Time | Asked by, of 100 landings | Share |
|---|---|---|---|
| `packages/cli/test/library-takes-no-part.test.ts` | 802 s | 45 | 4.1 % |
| `packages/cli/test/verify-shipped-build.test.ts` | 411 s | 72 | 3.4 % |
| `packages/cli/test/verdict.test.ts` | 649 s | 45 | 3.4 % |
| `tests/drt-mutation-key.test.ts` | 333 s | 66 | 2.5 % |
| `packages/cli/test/verify-project.test.ts` | 259 s | 72 | 2.1 % |
| `packages/translate/test/large-types.test.ts` | 465 s | 38 | 2.0 % |
| `packages/cli/test/analyze-lean-replay.test.ts` | 199 s | 76 | 1.7 % |
| `packages/front/test/long-programs.test.ts` | 252 s | 55 | 1.6 % |
| `packages/cli/test/gave-up.test.ts` | 184 s | 75 | 1.6 % |
| `packages/front/test/lower-panic-queries.test.ts` | 252 s | 53 | 1.5 % |

The times are wall times of one record each, on a busy machine: the first file took between 553 and 1,024 s on one day.

Splitting the changed sources, reading them by name or not reading them saves far less: 0.1 % by name, about 2 % for what comes only through an index file.

## Instructions
1. By reading and from logs that exist, for each file: what it starts (Lean, lake, Node, the TypeScript checker), how often with the same input, and what one shared build or one oracle for several cases would save. Processor seconds stand beside wall time.
2. **Stop rule.** A file with less than a third to gain is left out. When the rest brings less than 5 % together, the task is dropped.
3. A file that an open task holds is changed after that task has landed.
4. What is shared between cases must not let one case hide the fault of another. Where that is not certain, nothing is shared.

## Acceptance criteria
- [ ] The table of instruction 1 is in the handoff
- [ ] The number of rows of each changed file is the same as before, and no row can turn red on less
- [ ] One planted fault per changed file is caught before and after the change
- [ ] Processor seconds and wall time of each changed file, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
