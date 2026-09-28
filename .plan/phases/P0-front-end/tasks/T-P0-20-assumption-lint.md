---
id: T-P0-20
title: "Assumption-completeness lint (TSL-S4)"
phase: P0
lane: front
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-27T23:49:27Z
size: S
priority: normal
depends_on: [T-P0-10]
human_gate: null
touches:
  - "scripts/check-assumptions.mjs"
  - "scripts/check-steps/73-assumptions.mjs"
  - "packages/front/test/assumption-lint.test.ts"
kpis: [TSL-S4]
adrs: [ADR-EL-006]
evidence: []
---

# T-P0-20 — Assumption-completeness lint (TSL-S4)

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-10](T-P0-10-effects-trust.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md)

## Goal

An independent **syntactic** scan of every extracted file (casts, `!`, `any`-typed declarations, `@ts-ignore`/`@ts-expect-error`, JSON.parse, external calls) must find each occurrence as an `Assumption` in the TSIR. Any unmatched occurrence fails `pnpm check`.

## Why

TSL-S4 (0 undeclared assumptions) is a hard gate from P0 in `.research/09`, but no task measured it (review, gate consistency). A second, independent detector is what makes the count trustworthy.

## Read first

- `.research/09-kpis.md` TSL-S4
- `packages/front/src/trust.ts`

## Deliverables

- the lint + step + tests

## Instructions

1. Use the TS 7 **parser** only (no checker), so the lint doesn't share code paths with `trust.ts`.

## Acceptance criteria

- [ ] the step passes on the corpus
- [ ] removing one assumption from a TSIR golden (scratch) makes it fail
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- The report-side register (T-P2-10)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T01:00Z · omp-lean-p1-04 · in-progress → review
- Did: `scripts/check-assumptions.mjs` — the independent assumption-completeness lint (TSL-S4): extracts the fixtures corpus via the front API, then re-opens the project through a separate tsgo API session and scans every extracted module's syntax tree PARSER-ONLY (no checker — no shared code paths with `trust.ts`), finding `as` casts (cast), `!` (nonNull), `any`-typed declarations (any), `@ts-ignore`/`@ts-expect-error` (tsIgnore), and JSON.parse calls (external). Each occurrence must be covered by a TSIR `Assumption` at (file, line, kind); occurrences inside refused declarations are out of scope (refused code is never verified — the lint scopes by extracted declaration spans, staying checker-free). `scripts/check-steps/73-assumptions.mjs` wires it into the gate chain. `scripts/check-assumptions.d.mts` types the engine for workspace typecheck. `packages/front/test/assumption-lint.test.ts` — 5 tests: undeclared cast flagged, removing the covering assumption from an otherwise clean program flips the gate (scratch negative-control), refused-declaration occurrences skipped, (file, line, kind) matching granularity, and a real tsgo scan finding all five kinds with correct line numbers. `spec/process/definitions-of-done.md` 1.91 — merge-gate row 26 + planned-gate reservations re-pointed (26–31 → 27–32).
- Acceptance: the step passes on the corpus — `node scripts/check-assumptions.mjs` → "47 modules, 22 assumptions, 0 undeclared", exit 0; removing one assumption from a TSIR golden (scratch) makes it fail — test 2 proves the flip (0 violations with the assumption, 1 without); `pnpm check` → exit 0 (73 files / 496 tests; 26 merge-gate rows and 13 check-step modules agree; planned reservations 6; `check-lean-axioms.mjs TsLean` clean); `node scripts/check-plan.mjs` → exit 0.
- Evidence: branch `tsl/T-P0-20-assumption-lint` (rebased onto 53b95ee); commits: start + implementation; corpus run logged in the check chain.
- Deviations: (1) `spec/process/definitions-of-done.md` is outside `touches` — REQUIRED: T-M0-16's bidirectional check-dod-table rule fails the chain when a new check-step lacks a merge-gate row; the row + reservation re-point follow the T-M0-16/T-P0-04 re-pointing precedent. (2) The "external calls" detector covers JSON.parse only: TS 7 exposes no standalone parser entry (tsgo parses inside the service), so parser-only import resolution is impossible; unmodelled-import `external` assumptions stay registry-driven on the extraction side, and the modelled namespace builtins (Array.isArray, Object.entries, Math.*) are deliberately not trust points (corpus-verified: the only lint finding outside declared assumptions was a cast inside a fully-refused module). (3) Process slip, corrected: two edit-tool hunks initially landed on the primary checkout's copy of definitions-of-done.md (session cwd vs worktree); both were reverted with `git checkout --` before any commit, and the primary checkout is verified clean of my changes; the edits were re-applied in the worktree.
- Open: none. T-P0-EXIT unblocked.
- Next: T-P0-EXIT can cite TSL-S4 = 0 undeclared assumptions, measured by merge-gate 26.
