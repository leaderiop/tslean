---
id: T-M0-00
title: "Human kickoff: commit the plan, resolve H-1/H-2/H-8/H-9, pin qadi"
phase: M0
lane: process
status: done
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: []
human_gate: H-2
touches:
  - ".plan/**"
  - ".research/**"
  - ".plan/DECISIONS-NEEDED.md"
kpis: []
adrs: []
evidence: []
---

# T-M0-00 — Human kickoff: commit the plan, resolve H-1/H-2/H-8/H-9, pin qadi

> **Status:** `done` · **Size:** S · **Lane:** process · **Priority:** critical-path · Human gate: **H-2** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** —
> **Unblocks:** [T-M0-01](T-M0-01-baseline-and-freeze.md), [T-M0-03](T-M0-03-license.md)

## Goal

The plan (`.plan/`) and research (`.research/`) are committed on `main` (worktrees need them). The human has resolved H-2 (the in-flight legacy work is landed or parked), H-1 (license), H-8 (Node version) and H-9 (patched-TypeScript policy), and recorded them in DECISIONS-NEEDED.md. Every task waiting only on those gates has been flipped from `needs-human` to `todo`.

## Why

Agents create worktrees from `main`. Uncommitted plan files are invisible to them (review B1). These four gates block the critical path's first tasks (review B14).

## Read first

- [DECISIONS-NEEDED.md](../../../DECISIONS-NEEDED.md)
- [PROTOCOL.md](../../../PROTOCOL.md)
- `git status --short`

## Deliverables

- a commit on `main` containing `.plan/` and `.research/`
- the resolution-log rows for H-1, H-2, H-8, H-9
- status flips: T-M0-02, T-M0-03 → `todo` (T-P4-06 too, once H-1 is resolved)

## Instructions

1. Human: decide the four gates. Record them in the resolution log.
2. Human (or an agent on explicit instruction): `git add .plan .research && git commit -m "plan: ts-lean migration plan v1.1 and research"`.
3. Flip the gated tasks' `status` to `todo` and regenerate TRACKER (by hand until T-M0-12).

## Acceptance criteria

- [ ] `git ls-files .plan | wc -l` > 100 on `main`
- [ ] DECISIONS-NEEDED.md shows H-1, H-2, H-8, H-9 as Resolved with dates
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Nothing else can start before this. It's the root of the graph.

## Out of scope

- Any implementation

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T04:40Z · claude (on explicit owner instruction: "go with recommendations") · needs-human → done
- Did: resolved H-1…H-10 with the recorded recommendations (DECISIONS-NEEDED resolution log). H-2: verified the in-flight round green (`pnpm check` exit 0; all proof legs PROVEN; 45 test files / 244 tests), then landed it as-is in `abe2d6f` (CCR-EL-089/090). The idiom freeze applies from this commit. Flipped T-M0-02, T-M0-03, T-P4-06, T-P6-01, T-P7-04 to `todo`. Committed `.plan/` and `.research/` on `main`.
- Acceptance: `git ls-files .plan | wc -l` > 100 (see the plan commit); H-1, H-2, H-8, H-9 resolved in the log.
- Evidence: `abe2d6f` (legacy round), the plan commit (next), `pnpm check` log (53 s).
- Deviations: an agent, not the human, executed the commit steps, as the task allows on explicit instruction.
- Open: H-4 resolved at criteria level (T-P6-01 proposes 3 concrete libraries for owner veto). H-10 approved, but the push and CI enabling remain an owner action.
- Next: T-M0-01 (baseline record). CCR high-water mark is now CCR-EL-090.
