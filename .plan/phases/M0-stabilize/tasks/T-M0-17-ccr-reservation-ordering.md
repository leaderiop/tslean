---
id: T-M0-17
title: "Fix check-plan CCR ordering check for pending reservations on active tasks"
phase: M0
lane: process
status: review
owner: omp-reviewer
claimed_at: 2026-09-27T03:21:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/check-plan.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-M0-17 — Fix check-plan CCR ordering check for pending reservations on active tasks

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Depends on:** —
> **Unblocks:** T-P1-06 (review-time `pnpm check`), T-M0-05, T-P1-07, and every later CCR-carrying task landing behind an older pending reservation

## Problem

`scripts/check-plan.mjs:215` rejects any task reservation `ccr: CCR-EL-NNN`
where `NNN` is not strictly above the register high-water read from
`spec/README.md` at validation time. The protocol (PROTOCOL §8) only requires
a reservation to exceed the high-water **at reservation time**. With two lanes
holding concurrent reservations, out-of-order landing breaks the gate:

- T-M0-05 (claimed 2026-09-26T22:41:34Z, no commits yet) reserved `ccr: CCR-EL-102`.
- T-P1-06 landed its normative spec on a parallel branch and registered
  CCR-EL-103 in the `spec/README.md` Change History (revision 1.107), as its
  DoD requires.
- `check-plan` on the T-P1-06 branch now fails with
  `error: .plan/phases/M0-stabilize/tasks/T-M0-05-fix-ill-typed-fixtures.md: CCR-EL-102 is not higher than register high-water CCR-EL-103`,
  so `pnpm check` exits 1 for work that is itself complete and correct, and
  the condition persists on every branch until CCR-EL-102 happens to be
  registered.

Repro: any checkout containing both T-M0-05's task file (`ccr: CCR-EL-102`,
status `claimed`) and a `spec/README.md` that registers CCR-EL-103 →
`node scripts/check-plan.mjs` exits 1.

## Decision

Align the validator with PROTOCOL §8:

- Enforce "reservation must be higher than the register high-water" ONLY for
  tasks that are not currently `claimed` / `in-progress` / `review` /
  `blocked` / `needs-human` (a `todo` task with a stale reservation must
  re-reserve, exactly as today).
- Keep the duplicate-reservation rejection for ALL tasks unchanged.
- Active tasks may carry a reservation below a later-advanced high-water:
  they register their own CCR row when they merge, and `check-ccr` already
  validates that row on their branch.

No gate is weakened for landed work: `check-ccr` (registered ⊆ cited, cited ⊆
registered) and the duplicate check are untouched. The change only stops
penalizing a reservation that was valid when it was made and whose owner has
not yet merged.

## Evidence

- Validator: `scripts/check-plan.mjs:215` (`number <= plan.ccrHighWater && !plan.registeredCcrs.has(task.ccr)`).
- Protocol: `.plan/PROTOCOL.md` §8 — "Reserve the next free number **in the
  claim commit**: the max of … plus 1", i.e. ordering is fixed at reservation.
- Live repro: T-P1-06 branch `tsl/T-P1-06-jsstring` (commit 395f668) with
  main's T-M0-05 task file → `check-plan` exit 1; the same check on `main`
  (high-water 101) exits 0.

## Out of scope

- Any change to `check-ccr.mjs`, `check-registries.mjs`, `check-links.mjs`.
- Any edit to T-M0-05's task file or reservation.

### 2026-09-27T03:55Z · omp-reviewer · in-progress → review
- Did: `scripts/check-plan.mjs` — added `PENDING_CCR_OK` (claimed/in-progress/review/blocked/needs-human); the CCR register-ordering check now skips active tasks; duplicate-CCR rejection unchanged for ALL tasks.
- Acceptance:
  - Pre-fix repro (synthetic CCR-EL-103 Change History row + T-M0-05's pending `ccr: CCR-EL-102`): `node scripts/check-plan.mjs` → exit 1, `CCR-EL-102 is not higher than register high-water CCR-EL-103`.
  - Post-fix, byte-identical tree: exit 0 (T-M0-05 exempted as an active task).
  - Clean tree: `check-plan: 147 tasks valid (3 warning(s))`, exit 0; `pnpm check` in worktree → exit 0.
  - Stale-reservation protection for `todo` tasks retained. Known behavior: `registeredCcrs` counts any CCR citation in `spec/README.md`; every CCR-EL-001…101 is cited today, so that branch is currently vacuous and fires only on register gaps (e.g. an uncited number below a cited higher one).
- Evidence: repro + post-fix transcripts recorded above; diff = `scripts/check-plan.mjs` (+2/−1) + this task file.
- Open: none. Next: LeanImplP106 reviews (reviewer ≠ implementer); after merge, `tsl/T-P1-06-jsstring` and `tsl/T-P1-07-array-builtins` rebase onto main and re-run `pnpm check`.
