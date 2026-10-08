---
id: T-CHK-22
title: "A `switch` with only a default arm emits well-formed Lean (no dangling `else`), whether or not the TSIR is synthetic"
phase: CHK
lane: translate
status: in-progress
owner: impl-T-CHK-22
claimed_at: 2026-10-08T10:20Z
size: S
priority: normal
depends_on: [T-CHK-06, T-BLT-08, T-BLT-15, T-OUT-03]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/fixtures/switch-default-only/input.ts"
  - "packages/translate/test/fixtures/switch-default-only/tsconfig.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C09.21]
fulfils: []
relates: [T-CHK-06]
---

# T-CHK-22 — A default-only `switch` never dangles an `else`

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[claude-filer21]`), from the T-CHK-06 round-1 implementer. Not tuple-specific.

## Goal
`emitSwitch` (`packages/translate/src/stmt.ts`, the arm loop around :410-444) on a TSIR `switch` with zero cases and a non-null `default` produces valid Lean (the default block alone) instead of an `else` with no preceding `if`. Reachability from source is checked and recorded: if the front end can emit such a TSIR (`switch (x) { default: ... }`), the source-level case is the primary test; if only synthetic TSIR reaches it, a hand-built TSIR test is the evidence.

## Why
Observed on synthetic TSIR by the T-CHK-06 implementer: the arm loop writes `else` for the default unconditionally after the first position, so with no preceding arm the output starts with `else`. An invalid Lean fragment fails the Lean build instead of being refused per declaration.

## Findings addressed
- C09.21: closed.

## Decision
- D-05 (per-declaration outcomes): a declaration either translates to valid Lean or is refused with a located code, never emits text that cannot elaborate.

## Deliverables
- `stmt.ts#emitSwitch`: with no arms emit the default's statements directly (the scrutinee is still evaluated once if it has effects, preserving order); with arms keep today's chain. Keep `break` handling (`stripSwitchBreaks`) correct for the default-only shape.
- `switch-default-only.test.ts`: (1) hand-built TSIR with `cases: []`, `default: [...]` translates to text with no leading `else` and elaborates in real Lean (use the lean-probe support; add to SPAWNING_TESTS) and agrees with Node for a `break`-containing and a `return`-containing default; (2) the same from source if the front end lowers it; (3) a scrutinee with an effect is evaluated exactly once.

## Acceptance criteria
- [ ] The tests above pass; mutation: restore the unconditional `else` and (1) fails by name.
- [ ] Goldens, corpus `--check` byte-identical (or generators run in D-11 order with a justified digest delta).
- [ ] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- Any other switch shape.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
