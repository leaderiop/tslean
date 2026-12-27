---
id: T-P6-419
title: "The kernel audit takes 6 s for a project with no declarations to replay, paid by every ts-lean verify: it costs what it audits, and finds exactly what it finds today"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-27T20:20Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/test/lean-audit.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-419 — The audit costs what it audits

> **Filed 2026-12-27T19:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
`ts-lean verify` of a small project does not pay seconds for the constants of the toolchain.

## Why
Measured on a project with one function: of 7.8 s for the audit 5.9 s are the interpretation of the audit program, with 0 declarations replayed. Every verify pays it, in tests, check steps and for users.

## Read first
- `packages/cli/src/lean/kernel-audit.ts`, ADR-EL-013.

## Instructions
1. Measure which loops take the time before changing one.
2. The audit judges the same declarations and axioms.
3. Compiled instead of interpreted is allowed only if the compiled program is built from the committed source and its hash is checked.

## Acceptance criteria
- [ ] The output is byte for byte the same on the corpus, the proofs and the foreign projects
- [ ] Each kind of violation is still found: a planted `sorry`, an axiom, a changed `.olean`, `native_decide`
- [ ] Seconds before and after, for no declarations and for the corpus
- [ ] A reviewer of its own who looks at soundness only
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
