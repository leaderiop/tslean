---
id: T-P2-13
title: "TsLeanProofs scaffold and proof gates"
phase: P2
lane: translate
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-28T17:42:30Z
size: M
priority: normal
depends_on: [T-P2-09, T-P2-07]
human_gate: null
touches:
  - "lakefile.toml"
  - "proof/TsLeanProofs.lean"
  - "proof/TsLeanProofs/*.lean"
  - ".plan/reports/P2-proof-port/README.md"
  - "scripts/check-steps/76-lake-proofs.mjs"
  - "scripts/check-steps/77-regeneration.mjs"
kpis: [TSL-E2, TSL-S5]
adrs: [ADR-EL-013]
evidence: []
---

# T-P2-13 — TsLeanProofs scaffold and proof gates

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-09](T-P2-09-corpus-lean.md), [T-P2-07](T-P2-07-externals-regeneration.md)
> **Unblocks:** [T-P2-11a](T-P2-11a-proof-port-a.md), [T-P2-11b](T-P2-11b-proof-port-b.md), [T-P2-11c](T-P2-11c-proof-port-c.md), [T-P2-11d](T-P2-11d-proof-port-d.md), [T-P2-11e](T-P2-11e-proof-port-e.md), [T-P2-11f](T-P2-11f-proof-port-f.md), [T-P2-11g](T-P2-11g-proof-port-g.md), [T-P2-11h](T-P2-11h-proof-port-h.md), [T-P2-11i](T-P2-11i-proof-port-i.md), [T-P2-11j](T-P2-11j-proof-port-j.md), [T-P2-11k](T-P2-11k-proof-port-k.md), [T-P2-11l](T-P2-11l-proof-port-l.md), [T-P2-11m](T-P2-11m-proof-port-m.md)

## Goal

`[[lean_lib]] TsLeanProofs` (srcDir `proof`) exists, with a root `proof/TsLeanProofs.lean` importing one stub module per planned proof file (29 files, each containing only a module docstring). Steps build it, run the axiom check on it, and run `check-regeneration.mjs`. The per-task report folder `.plan/reports/P2-proof-port/` exists.

## Why

Review B4/B5: the four port tasks previously shared the same lakefile, root and report file (so they were mutually exclusive), and nothing gated the proofs or the regeneration check. Pre-creating the stubs lets each port task touch only its own files.

## Read first

- `lakefile.toml`
- the P2 README proof-port list

## Deliverables

- the lib stanza + root + 29 stubs + two steps + the report folder README (a table template)

## Instructions

1. Stub modules must compile (a docstring only; no `sorry`).

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [ ] `node scripts/check-regeneration.mjs` exits 0
- [ ] `pnpm check` runs both steps
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- The proofs

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
