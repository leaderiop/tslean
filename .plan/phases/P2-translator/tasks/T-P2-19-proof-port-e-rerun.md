---
id: T-P2-19
title: "Proof port E re-run: RolePermissions, RulePolicyMutual, ChainSafety over the emitted recursive corpus"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P2-11e, T-P0-29]
human_gate: null
touches:
  - "proof/TsLeanProofs/RolePermissions.lean"
  - "proof/TsLeanProofs/RulePolicyMutual.lean"
  - "proof/TsLeanProofs/ChainSafety.lean"
  - ".plan/reports/P2-proof-port/T-P2-19.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-19 — Proof port E re-run

> **Status:** `todo` · **Size:** M · **Lane:** translate
> **Depends on:** [T-P2-11e](T-P2-11e-proof-port-e.md) (which found every declaration refused), [T-P0-29](../../P0-front-end/tasks/T-P0-29-recursive-named-types.md)

## Goal

Prove the 21 legacy theorems (RolePermissions 7, RulePolicyMutual 8, ChainSafety 6) over the emitted definitions once T-P0-29 lands them, following the per-theorem plan in `.plan/reports/P2-proof-port/T-P2-11e.md` ("Plan once unblocked"), with the same honesty rules as T-P2-11b (named satisfiable hypotheses for `ext_*`, coarse shape types, `partial_fixpoint` totality recorded, no axioms).

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [ ] every legacy theorem listed in the report with status proved / restated / blocked (reason)
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
