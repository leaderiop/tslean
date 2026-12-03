---
id: T-P2-107
title: "Audit of done mutation areas: recompute the strict full-denominator score of tsir (T-P2-63), T-P2-65, T-P2-71, T-P2-73, and of T-P2-72/74/75/76 if they merge under their old acceptance"
phase: P2
lane: process
status: in-progress
owner: wf38-impl-T-P2-107
claimed_at: "2026-12-03T02:46:08Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - ".reports/tsl/mutation-audit/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-107 — Audit of done mutation areas

> **Status:** `in-progress` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) ("Areas": done areas are audited by recomputing the full-denominator score).

## Goal

A recorded table gives the strict full-denominator score of every mutation area accepted before D-15, recomputed from its saved report with sources verified against their commits where available, and every area below 80, unverifiable, or resting on reused incremental results has a filed follow-up.

## Why

The areas accepted before D-15 cited Stryker's standard score under `ignoreStatic`, sometimes from incremental runs that reused results across commits (T-P2-74's area2 report reused 1,920 of 2,515). D-15 counts Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants as undetected. An area that met the old acceptance may not meet the new one (T-P2-75: 95.75 standard, 78.72 full-denominator).

## Read first

- D-15 Findings and Decision 8 to 10; the handoffs of T-P2-63, T-P2-65, T-P2-71, T-P2-73 (report paths, commits); `fullDenominatorScore` once T-P2-95 lands (until then, compute the same formula by hand and show it).

## Deliverables

- `.reports/tsl/mutation-audit/README.md`: per area (tsir = T-P2-63's package score, T-P2-65's first translate file, T-P2-71, T-P2-73, and the four below): report path, report commit, source verification result (`git show <commit>:<path>` byte-equal to the report's sources, or "unverifiable" with the reason), counts, standard score, strict full-denominator score, timeout split, reused-result count where the report shows reuse.
- The same table in the handoff.

## Instructions

1. Recompute the strict full-denominator score for **tsir (T-P2-63), T-P2-65, T-P2-71 and T-P2-73** from the saved reports, verifying sources against their commits where available. (The panel's plan change names "T-P2-65 (tsir)"; its decision text names "tsir", and T-P2-65 is translate's first area, so both are audited.)
2. **ALSO, for the claimed tasks T-P2-72, T-P2-74, T-P2-75 and T-P2-76:** if any of them merges under its old acceptance (the D-15 amendment delivered through its owner was not applied), recompute its strict full-denominator score from the report its reviewer cited, the same way.
   - A task among the four that is already `done` when this task is claimed is audited here.
   - A task among the four that is still open when this task is claimed: record it as pending in the table, and file (PROTOCOL §6 step 5) a follow-up audit task that depends on it, so no area escapes the audit.
3. File a follow-up task (PROTOCOL §6 step 5, under the §5 lock) for **every area below 80, every unverifiable area, and every area whose score rests on reused incremental results** (cross-commit reuse, or reuse not permitted by the T-P2-97 exactness rule). Each follow-up is accepted on a cold run under D-15.

## Acceptance criteria

- [ ] a recorded table in the handoff (and in `.reports/tsl/mutation-audit/README.md`) covering tsir (T-P2-63), T-P2-65, T-P2-71, T-P2-73, and each of T-P2-72/74/75/76 that merged under its old acceptance (or recorded pending with its follow-up filed)
- [ ] a follow-up task id for every area below 80, unverifiable, or resting on reused incremental results
- [ ] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' 'packages/*/test'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Killing survivors (each follow-up does that); the ledger (T-P2-96).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-107"; record D-15. Instruction 2 added at filing: the claimed tasks T-P2-72/74/75/76 are not edited on `main` (§6.3, §11.9); their amendments go to their owners, and this task catches any that merges under the old acceptance.
