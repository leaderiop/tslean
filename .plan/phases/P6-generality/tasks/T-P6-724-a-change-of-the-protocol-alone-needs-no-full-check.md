---
id: T-P6-724
title: "A change of PROTOCOL.md alone runs the checks of the plan, not the full check"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-30T19:36Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/ci-scope.mjs"
  - "scripts/plan-checks.mjs"
  - "scripts/check-gate-readers.mjs"
  - "tests/ci-scope.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/gate-table.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-724 — A change of the protocol alone needs no full check

> **Filed 2026-12-30T19:36Z under PROTOCOL §16** (O7) on the coordinator's order.

## Goal
A commit that changes `.plan/PROTOCOL.md`, alone or beside task files, is judged by `scripts/plan-checks.mjs`, on GitHub, in the gate and by the sentinel.

## Why
The full checks of main on 32baee3b6 (22.6 min) and 84346520d (23.7 min) ran because `PROTOCOL.md` had changed; everything else in them was task files. The nine tasks that merged on 2026-12-30 at 20:22:54 stood behind the second one until 20:34.

## What is there
`PLAN_PATHS` of `scripts/lib/gate-rules.mjs` says which files the checks of the plan answer for. `ci-scope.mjs` asks it, and `check-gate-readers.mjs` is red when the record of a test outside `PLAN_READERS` says that it read one of them. `PROTOCOL.md` is not on the list.

On 2026-12-30 all 1,220 test files have a record. Four of them read `PROTOCOL.md`: `check-plan`, `check-step-10-adapter`, `check-step-10-plan-lint` and `qadi-figure-guard`. All four are in `PLAN_READERS`.

## Scope
1. `PROTOCOL.md` is on that one list. No other file of `.plan/` or `.tasks/` joins it.
2. A test that begins to read `PROTOCOL.md` and is not in `PLAN_READERS` turns `check-gate-readers` red, as it is for the task files. What nobody can say is the full check.
3. (Coordinator, 2026-12-30.) `tests/import-layers.test.ts` runs in the first checks of the gate: T-P6-697 added a file of the front end without a layer, and that was red only after 19 minutes of a gate. The pattern of the check `guards` had `import-layers-*` and missed the file without a hyphen. `check-gate-readers` names each test whose record lists the source folder of a package and that no first check starts.

The line of the sentinel is the coordinator's: it follows when this is on main.

## Acceptance criteria
- [ ] A row: a push of `PROTOCOL.md`, alone and beside a task, is `plan`; one of `.plan/mutation-scope.json` or of code beside it is `whole`.
- [ ] A row: a reader of `PROTOCOL.md` outside `PLAN_READERS` is named.
- [ ] `plan-checks.mjs` is red for a `PROTOCOL.md` that is broken (by hand, in the handoff).
- [ ] A new file of `packages/front/src` starts `tests/import-layers.test.ts` in a first check, and a row names a test like it that is in none.

## Log
