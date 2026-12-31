---
id: T-P6-784
title: "The test of the plan step makes a small plan instead of three copies of the real one"
phase: P6
lane: process
status: review
owner: obj-O3
claimed_at: 2026-12-31T15:35Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "tests/check-step-10-adapter.test.ts"
  - "tests/gate-table.test.ts"
  - "scripts/lib/gate-rules.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-784 — The test of the plan step makes a small plan instead of three copies of the real one

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal

`tests/check-step-10-adapter.test.ts` does not come near its limit on a loaded machine, and every row keeps its meaning.

## Why

On 2026-12-31 its `beforeAll` passed 120 s twice, only from load: at 15:30 in the plan check of main, which stopped the watcher of main, and in a hold of landing place 1. Alone the whole file takes 24 to 64 s. The setup copies `.plan`, `.tasks` and `scripts` (1,970 files) three times, and the rows then check that whole plan again and again.

No row asks about the real plan. They ask what the adapter and the step do with a plan that passes, one that the loader rejects and one whose tracker is stale.

## Plan

1. A plan of a few files, written by the test, with the real `scripts/check-plan.mjs` on it. Its modules are linked, not copied.
2. The file then reads neither the plan nor the folder of the scripts, so it leaves the lists of `scripts/lib/gate-rules.mjs` that say so, and the plan check of main no longer runs it.
3. The limit is not raised.

## Acceptance

- [x] Processes, files copied and processor time, before and after
- [x] Every row is still there, and still red for the fault it is about
- [x] No list names the file for something it no longer reads; `gate-readers` green

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T15:41Z · a091-successor-2 · claimed → review
- Did: `tests/check-step-10-adapter.test.ts` writes a plan of seven files (one task under `.plan`, two under `.tasks`) and copies only the real `check-plan.mjs`; `scripts/lib` and `node_modules` are links. `broken` and `stale` are copies of `good` with its `.git`. No row and no expectation changed, nor the limit. The file is off three lists of `scripts/lib/gate-rules.mjs`: `PLAN_READERS`, `READ_THE_FOLDER` and the row `spec/README.md`; one row of `tests/gate-table.test.ts` follows.

| | before | after |
|---|---|---|
| files the setup copies | 5,916 | about 30, small ones |
| git processes of the setup, from its text | 6 | 2 |
| processes of the rows | | the same ones; `check-plan` runs ten times, on 3 tasks instead of all |
| paths in the record | 2,787, of them 1,822 of the plan | 193, none of the plan |
| processor time of the whole vitest run | 8.4 and 8.8 s | 3.5 s, twice |

- So the plan check of main does not run this file any more, and a change of a task does not ask for it.
- Acceptance: `npx vitest run tests/check-step-10-adapter.test.ts` → exit 0, 11 passed. `node scripts/check-test-types.mjs` → exit 0. `node scripts/check-gate-readers.mjs --any` → exit 0.
- **Not run:** `tests/gate-table.test.ts` (its changed row too), `tests/ci-scope.test.ts` and the other tests that read `gate-rules.mjs`. The coordinator allows runs of this one file only until T-P6-779 is on main.
- Tree: ecb185d8b90051ea2d31d11ddc1f3e467981f404
- Probes: 12 faults, each alone, in the adapter, the step, `plan-lint-run.mjs` and `check-plan.mjs`; all red. Eleven turn the rows red that are about them. The twelfth, a loader that accepts any status, stops the setup, as it did in the old file. Put at the place for `.plan` tasks alone it stays green, since the broken task is one of `.tasks`, as before.
- Flakes: none
- Deviations: none
- Open: T-P6-312 and T-P6-320 have `scripts/lib/gate-rules.mjs` in their touches too; `check-plan` warns of it. Other lines there.
- Next: run the tests that read `gate-rules.mjs` before the `done`.
