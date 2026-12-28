---
id: T-P6-558
title: "A gate that ran nothing says so, with an exit code that is not green"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T19:46Z
size: S
priority: normal
depends_on: [T-P6-551]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/affected-tests.mjs"
  - "tests/gate.test.ts"
  - "tests/affected-tests.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-558 — Nothing ran is not green

> **Filed 2026-12-28T19:46Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O9. Found by a4acaf9379d5cf3d7.

## Goal
Nobody, and no script, takes a run of the gate that judged nothing for a green one.

## Why
- `node scripts/gate.mjs --only <check>` with `--asked-by` and `--front` ends with 0 and prints nothing when the change does not ask for the check. The same for a check that does not exist.
- `--only` beside `--merge` was left aside without a word: the merge went on as if it were not there.

## Instructions
1. `--only` says that nothing ran, and why, and ends with an exit code of its own. A check that was green already is said to be kept.
2. A name that no check has is a usage error.
3. `--only` beside `--merge`, `--list`, `--wait` or `--stress` is a usage error.
4. `gate-together.mjs`, the only caller, knows the new code.
5. Look once at `heavy.mjs`, `gate-together.mjs`, `affected-tests.mjs` and `run-check.mjs --step` for the same silence.

## Acceptance criteria
- [ ] A row for each of points 1 to 3, red before
- [ ] `npx vitest run tests/gate.test.ts tests/gate-together.test.ts tests/affected-tests.test.ts` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
