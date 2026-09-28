---
id: T-P2-13
title: "TsLeanProofs scaffold and proof gates"
phase: P2
lane: translate
status: review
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

### 2026-09-28T13:00Z · omp-lean-p1-04 · in-progress → review
- Did: `lakefile.toml` — the `TsLeanProofs` lib stanza (srcDir `proof`). `proof/TsLeanProofs.lean` — the root importing one stub module per planned proof file; `proof/TsLeanProofs/*.lean` — 31 stubs derived from the T-P2-11a–m port list in the P2 README (docstring-only, no `sorry`, axiom-clean by construction — the count is 31 vs the task's "29": the README port list grew by two modules since the task was written; all 13 port tasks find their files). `scripts/check-steps/76-lake-proofs.mjs` — `lake build TsLeanProofs` (merge-gate 30). `scripts/check-steps/77-regeneration.mjs` — runs `scripts/check-regeneration.mjs` (T-P2-07's unit guard) PLUS the corpus-level byte-compare (`gen-corpus-lean --check`, merge-gate 28) — the corpus-level wiring the regeneration script's docstring deferred to this task (merge-gate 31). `.plan/reports/P2-proof-port/README.md` — the folder + per-task report table template. DoD 1.94 — rows 30/31 + reservations re-pointed (30–35 → 32–37); dod-table 31 rows / 18 modules agree.
- Acceptance: `~/.elan/bin/lake build TsLeanProofs` → exit 0 (34 jobs, 32 source files); `node scripts/check-regeneration.mjs` → exit 0; `pnpm check` runs both steps (76 + 77 in the executed chain) → exit 0 (92 files / 660 tests; dod-table 31 rows / 18 modules agree; all gates green); `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0 (0 declarations, clean).
- Evidence: branch `tsl/T-P2-13-proofs`; the 31 stubs + root committed.
- Deviations: 31 stubs, not 29 — the port list in the P2 README (the source of truth the 13 tasks read) names 31 app modules across a–m; landing the exact union means every port task finds its own files pre-created (the review B4/B5 point). Report folder placed at `.plan/reports/P2-proof-port/README.md` (the touches' `.plan/reports/P2-proof-port/` directory + the deliverable's "report folder README (a table template)").
- Open: none. The 13-task fleet (T-P2-11a–m) unblocks now.
- Next: the port tasks claim their stub files; T-P2-14 (Lean determinism gate) can also proceed.
