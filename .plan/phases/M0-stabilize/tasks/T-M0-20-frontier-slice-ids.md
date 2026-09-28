---
id: T-M0-20
title: "Plan lint: accept frontier-slice ids (T-<phase>-<NN>-F<k>) and normalise their priority"
phase: M0
lane: process
status: done
owner: omp-orchestrator
claimed_at: 2026-09-28T20:40:00Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
  - ".plan/phases/P2-translator/tasks/T-P2-09-F1-facade-functions.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-M0-20 — Plan lint: accept frontier-slice ids and normalise their priority

> **Status:** `done` · **Size:** S · **Lane:** process · **Priority:** critical-path
> **Depends on:** —
> **Unblocks:** T-P2-09-F1, T-P2-09-F2 and every later frontier slice (their `pnpm check` is red at plan-lint step 10 today)

## Problem

`T-P2-09-F1` and `T-P2-09-F2` were registered on `main` (frontier slices of T-P2-09), but `scripts/check-plan.mjs` only accepts ids of the form `T-<PHASE>-<digits><letters>` or `T-<PHASE>-EXIT`, and F1 carries `priority: high`, which PROTOCOL §2 does not allow. `pnpm check` therefore exits 1 at step 10 on `main` and on every task branch, independent of the branch's own work. Evidence: F1 handoff (`edd5b56`), every other gate exits 0.

## Decision

The slice ids are already committed and referenced across the board, so the lint learns the grammar rather than the ids being renamed:

- id grammar becomes `T-<PHASE>-<digits><letters>[-F<digits>]` | `T-<PHASE>-EXIT`; the `-F<k>` suffix is a *frontier slice* of the parent task `T-<PHASE>-<digits><letters>`.
- ordering: a slice sorts immediately after its parent and before the parent's next sibling, by numeric `k`.
- phase derivation, tracker rendering and the filename-prefix rule work unchanged for slice ids.
- the priority vocabulary is NOT widened: F1's `priority: high` is corrected to `critical-path`.
- PROTOCOL §2 documents the grammar in the `id:` comment.
- No other validation is loosened: unknown suffixes (`-G1`, `-F`, `-F1a`, `-f1`) are still rejected.

## Deliverables

- `scripts/check-plan.mjs`: grammar, phase derivation, ordering.
- `tests/check-plan.test.ts`: accepts `T-P2-09-F1`; rejects `T-P2-09-G1`, `T-P2-09-F`, `T-P2-09-F1a`, `T-P2-09-f1`; a slice sorts after its parent and before the next sibling; invalid priority `high` is still rejected.
- `.plan/PROTOCOL.md`: the `id:` grammar comment.
- T-P2-09-F1 task file: `priority: critical-path`.

## Acceptance criteria

- [ ] `pnpm vitest run tests/check-plan.test.ts` exits 0 with the new cases
- [ ] `node scripts/check-plan.mjs` exits 0 on the branch (both -F tasks now lint clean)
- [ ] `node scripts/check-plan.mjs --write` leaves TRACKER byte-identical apart from slice-row order
- [ ] `pnpm check` exits 0 on the branch

## Out of scope

- Widening the priority vocabulary; renaming task ids.

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28 · omp-orchestrator · review

- Did: id grammar `T-<PHASE>-<NN><letters>[-F<k>]` in both regexes of `scripts/check-plan.mjs`; ordering key `[number, letters, slice]` (slice sorts after its parent, numeric); PROTOCOL §2 `id:` comment; F1 `priority: high` → `critical-path`; 4 new test groups (accept slice id, reject 5 malformed ids, priority vocabulary unchanged, ordering).
- Verified: `pnpm vitest run tests/check-plan.test.ts` → 13 passed; `node scripts/check-plan.mjs` → "160 tasks valid"; `pnpm check` → all steps green (final step: 48 corpus files byte-identical, no error lines).
- TRACKER not edited on the branch (PROTOCOL §5); the merge commit on main regenerates it (adds T-M0-20, F1, F2 rows).
- Reviewer: re-run every command independently.

### 2026-09-28 · omp-reviewer · done

- Decision: approved. Diff limited to id grammar (two regexes), ordering key, PROTOCOL §2 comment, F1 priority `critical-path`, tests. Priority vocabulary unchanged; malformed ids (-G1, -F, -F1a, -f1, -F1-F2) still rejected; slice sorts after parent, numeric.
- Re-ran on the branch: `pnpm vitest run tests/check-plan.test.ts` 13 passed; `node scripts/check-plan.mjs` "160 tasks valid" rc=0; `--write` changed TRACKER only by adding T-M0-20/F1/F2 rows and counts (stale on main); `pnpm check` rc=0.
- Merged ff-only; TRACKER regenerated on main.
