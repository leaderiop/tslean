---
id: T-P2-23
title: "Proof port G/H re-run: JsonPredicates, JsonGetByPath, JsonDepthGuard, IterativeJsonDepthGuard over the emitted corpus"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P2-11g, T-P2-11h, T-P0-45]
human_gate: null
touches:
  - "proof/TsLeanProofs/JsonPredicates.lean"
  - "proof/TsLeanProofs/JsonGetByPath.lean"
  - "proof/TsLeanProofs/JsonDepthGuard.lean"
  - "proof/TsLeanProofs/IterativeJsonDepthGuard.lean"
  - ".plan/reports/P2-proof-port/T-P2-23.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-23 — Proof port G/H re-run

> **Status:** `todo` · **Size:** L · **Lane:** translate
> **Depends on:** [T-P2-11g](T-P2-11g-proof-port-g.md) and [T-P2-11h](T-P2-11h-proof-port-h.md) (which found every declaration refused), [T-P0-45](../../P0-front-end/tasks/T-P0-45-inspected-unknown-values.md)

## Goal

Prove the 45 legacy theorems (JsonPredicates 24, JsonGetByPath 6, JsonDepthGuard 8, IterativeJsonDepthGuard 7) over the emitted definitions
once T-P0-45 lands them, following the per-theorem plans and divergence tables D1-D5 (JsonPredicates), G1-G3 (JsonGetByPath) and
J1-J5 (the depth guards) in `.plan/reports/P2-proof-port/T-P2-11g.md` and `T-P2-11h.md`, with the same honesty rules as T-P2-19 (named
satisfiable hypotheses for any remaining `ext_*`, coarse shape types, `partial_fixpoint` totality recorded, no axioms, JS operators on
`JsNum`, tags through field values). Witness every legacy claim that is false for the TS program with a concrete theorem
(`-1`/`NaN` depth budgets, sparse arrays, UTF-16 length, SameValueZero, `undefined`-valued keys).

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [ ] every legacy theorem listed in the report with status proved / restated / blocked (reason), refused declarations listed with codes
- [ ] `IterativeJsonDepthGuard` is proved over the actual loop (T-P1-10 pattern: termination measure + invariant), NOT over a recursive resynthesis
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
