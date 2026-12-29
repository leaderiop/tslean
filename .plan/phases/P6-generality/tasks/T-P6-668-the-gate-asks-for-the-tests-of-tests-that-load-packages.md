---
id: T-P6-668
title: "The gate asks for a test in tests/ when the code of packages/ that it loads or reads changes"
phase: P6
lane: process
status: review
owner: obj-O6
claimed_at: 2026-12-29T22:55Z
size: M
priority: critical-path
depends_on: [T-P6-595]
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/gate.mjs"
  - "scripts/tests-of-packages.mjs"
  - "tests/gate-table.test.ts"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/tests-of-packages.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/declared-inputs.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-668 — The gate asks for a test in tests/ when the code of packages/ that it loads or reads changes

> **Filed 2026-12-29T22:55Z under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order.

## Goal
A change of `packages/*/src` that breaks a test in `tests/` is red in the gate of the landing, not on main after it.

## Why
`script-tests` starts for changes in `scripts/` and `tests/` only. T-P6-643 changed `packages/front/src/extract.ts`, and `tests/noted-extractions.test.ts`, which loads it in a process of its own, was red on main after the landing.

## Instructions
1. Take what each test loads and reads from the records of the runs, which hold the files that a run opened, and from its imports where there is no record. No list by hand.
2. Say what it costs for a gate, in seconds.
3. T-P6-595 changes `gate-rules.mjs` too: agree with its author.

## Acceptance criteria
- [x] For the change of T-P6-643 the gate asks for `tests/noted-extractions.test.ts`; red before
- [x] A test without a record is asked for, not left out
- [x] The cost is in the handoff
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T23:11Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches`: the readers are found by a new script, `scripts/tests-of-packages.mjs`, which `script-tests` starts; there is no `gate-table.mjs`.
- Scope (coordinator): the test files with a declared list of what they read stay with the check of main. The gate names them with the reason, and the full check runs them first.

### 2026-12-29T23:58Z · obj-O6 · claimed → review
- Did: `scripts/tests-of-packages.mjs` (new) names the tests in `tests/` that load or read the changed files of `packages/`, from the records of the runs, and from the imports where there is no record. `script-tests` starts them (`gate-rules.mjs`, `gate.mjs`). The full check runs what the gate left first (`test-reuse.mjs`, `vitest.config.ts`).
- Conditions of the coordinator: (1) the files left to main are told apart by `DECLARED`, no list by hand; (2) the gate prints which files it left and why; (3) the full check runs those left over first. A change in `scripts/` asks for all of them, as before.
- Cost per gate, as sums of the recorded single runs, not a wall time, over the 141 commits of main that change a source of a package: all readers, median 1743 s, min 230 s, max 1975 s. Without the 11 declared files: median 759 s, p90 816 s, max 992 s; accepted by the coordinator. The wall time of a real gate is not measured yet.
- Acceptance: the change of T-P6-643 picks 68 files (with the 11), `tests/noted-extractions.test.ts` among them.
  `node scripts/affected-tests.mjs --run <changed files>`: exit 0, the 34 test files that are asked for here are green, 1165 s at low weight; 22 more that are reached through another script are left to the gate, and 7 Stryker files are excluded (D-21)
- Tree: code head 1e2caa452, on `tsl/T-P6-595-reviewed` (6551c6bbe).
- Baseline-only: no
- Probes: 31 mutants by hand (27 in tests-of-packages and gate-table, 4 in declared-inputs and gate), 31 killed. The four test files are whole and green without a mutant.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: 71428aca2, 1e2caa452
- Deviations: none
- Open: "first" does not hold in the daily check that runs without reuse. The wall time follows when the shared gate has ended.
- Next: `pnpm check` is left to the sentinel (PROTOCOL §9.2).
