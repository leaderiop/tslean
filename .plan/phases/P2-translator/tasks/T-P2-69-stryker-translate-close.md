---
id: T-P2-69
title: "@ts-lean/translate reaches a Stryker mutation score ≥ 80, attested by the runner at the landing commit (DoD merge-gate 45)"
phase: P2
lane: translate
status: claimed
owner: wf86-impl-T-P2-69
claimed_at: 2026-12-16T00:06:43Z
size: M
priority: normal
depends_on: [T-P2-65, T-P2-68, T-P2-70, T-P2-71, T-P2-72, T-P2-73, T-P2-74, T-P2-75, T-P2-76, T-P2-83, T-P2-84, T-P2-85, T-P2-86, T-P2-87, T-P2-88, T-P2-89, T-P2-90, T-P2-91, T-P2-92, T-P2-96, T-P2-97, T-P2-98, T-P2-99, T-P2-100, T-P2-101, T-P2-109, T-P2-111, T-P2-112, T-P2-113, T-P2-114, T-P2-115, T-P2-118, T-P4-25]
human_gate: null
touches:
  - "packages/translate/test/mutation-*.test.ts"
  - "packages/translate/test/fixtures/mutation-*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-69 — @ts-lean/translate reaches a Stryker mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Re-scoped 2026-12-02** by the owner-delegated agent panel (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md): the package claim is a runner attestation, not a hand-made composite.
> **D-16 (2026-12-14):** [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) leaves translate's binding unchanged (strict full-denominator audit attestation ≥ 80, Phases A, B and C). Agents start no Stryker or enumerate run; narrowed surveys go through the T-P2-156 runner spool. Translate's Phase A figure of 92.84 is not a claim, and Phase C must not be skipped (in the T-P2-99 pilot, Phase C reversed a Phase A kill at `scope.ts:114`).
> **Owner decision (2026-12-01):** "Skip-Lean switch, then split". T-P2-65 lands the first file; T-P2-68 adds the switch and re-measures; the orchestrator then files one M task per area from T-P2-68's table (candidates, worst first in T-P2-65's partial run: model-run, expr, funs, stmt, convert, backward-mode, facade/print/program, sourcemap/codec/externals/names) and adds each to this task's `depends_on`. This task is the package acceptance that T-P2-65 carried before.

## Goal

A verified audit-profile attestation of `@ts-lean/translate` with a full-denominator score ≥ 80 exists on the `mutation-ledger` branch for this task's **landing commit**, made by the T-P2-101 runner and verified from `main` by check-step 66 (T-P2-96). No change to the threshold, the `mutate` set or the skip list.

## Why

D-15: line-range slices drop cut-spanning mutants, slices and areas are scored at different commits, and `ignoreStatic` is not a sound score definition. A package claim therefore comes only from one measurement of the whole package at one pinned commit, made by the committed runner in a clean worktree. The 2026-12-02 re-plan's "full run plus narrowed proofs" composite is withdrawn: narrowed proofs at other commits are not evidence of the package's score.

## Read first

- D-15 in full; the handoffs of T-P2-65, T-P2-68, T-P2-70..76 and T-P2-83..92; T-P2-96 (ledger, verifier, seeded primitive), T-P2-97 (exactness rule), T-P2-98 (timeouts), T-P2-100 (audit profile), T-P2-101 (runner), T-P2-109 (equivalence register).

## Instructions

1. **First attestation.** The orchestrator has the T-P2-101 runner attest translate at a pinned `main` commit **C0** under the audit profile (Phases A, B, C, full scope, timeouts re-confirmed). The implementer starts from that attestation's report on the ledger, never from an agent-session run.
2. **Kill survivors** from the latest ledger report below 80 in `packages/translate/test/mutation-*.test.ts` files (fixtures under `packages/translate/test/fixtures/mutation-*/`). Verify each kill by hand-applying the mutant and running the targeted vitest file, and list it in the handoff as `mutation -> killing test` (§7). No agent-run Stryker or `mutation-enumerate` (D-16, PROTOCOL §14); a narrowed survey, if needed, is a T-P2-156 runner job and is progress evidence only. Equivalent mutants count as undetected unless they are entries of `.plan/mutation-equivalents.json` that passed §9 review (above 2 % of the package: stop, §10).
3. **Second attestation** at the landing commit (the rebased head that merges), by the runner: exactness-rule incremental from C0 (T-P2-97; allowed only when C0..head changes nothing but in-body test hunks) or cold. It is verified from the ledger by check-step 66.
4. There is no hand-made "full run plus narrowed proofs" composite. If the second attestation is below 80, go back to step 2.

## Acceptance criteria

- [ ] a verified attestation ≥ 80 (strict full-denominator, audit profile) of translate at the landing commit on the `mutation-ledger` branch — `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation` names the commit, input hash, score and report sha256
- [ ] `npx vitest run packages/translate` green
- [ ] `git diff main...HEAD -- 'stryker.config.*'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A merge after the landing commit that touches translate's inputs makes the attestation stale; T-P2-108 handles re-attestation.
- Cut-spanning mutants (for example the `emitExprInner` body `BlockStatement`) are covered only here, not by any slice.

## Out of scope

- The gate, its threshold or scope (T-P2-16, DoD 45); other packages; the runner and verifier themselves (T-P2-96..101).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed on the owner decision for T-P2-65's blocker; takes over T-P2-65's package acceptance.

### 2026-12-01 · orchestrator · re-scoped
- T-P2-68 measured that a static mutant runs all 994 tests (about 5.5 min), so a full run is infeasible. Decision (orchestrator recommendation, owner standing instruction): `ignoreStatic` for translate (T-P2-70); per-area tasks T-P2-71..76 filed and added to depends_on.

### 2026-12-02 · orchestrator · re-planned (the package run is long-running)
- T-P2-72 measured 11.5 to 31 s per mutant. A full package run is therefore tens of hours, even with `ignoreStatic`, and it cannot be waited on inside one implementer session.
- Plan for this task's run:
  - Once every area and slice task is merged, the orchestrator starts the full run on a clean worktree at a pinned main commit.
  - The run is detached and owned outside any agent context. It runs under the §14 load guard at the config's concurrency.
  - The implementer starts from that run's report. It kills what remains below 80 and proves each kill with a narrowed run of the lines involved.
  - Added tests can only kill more mutants, so the full run's score plus those narrowed runs is the acceptance evidence.
- depends_on += T-P2-83..T-P2-92 (the expr.ts slices).

### 2026-12-02 · orchestrator · re-scoped (agent panel)
- Decision: owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15. The sequence is: runner attestation of translate at pinned main commit C0 under the audit profile; the implementer kills survivors; a second runner attestation at the landing commit (exactness-rule incremental from C0, or cold), verified from the ledger. No hand-made composite; the previous entry's "full run plus narrowed proofs" plan is withdrawn.
- Acceptance: a verified attestation ≥ 80 at the landing commit.
- depends_on += T-P2-96, T-P2-97, T-P2-98, T-P2-99, T-P2-100, T-P2-101, T-P2-109. The area and slice tasks stay as dependencies (work units).

### 2026-12-14 · orchestrator · todo → todo (rescoped, D-16)
- [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md): acceptance unchanged (runner audit attestation of translate, Phases A, B and C, strict ≥ 80, at the landing commit). Instruction 2 reworded: kills come from the latest ledger report and are verified by hand-applied mutants (`mutation -> killing test`); no agent-run Stryker or enumerate; narrowed surveys via the T-P2-156 spool. Phase A 92.84 is not a claim; Phase C is not skippable. T-P4-25 (Phase B crash, done 1c8e10e46) added to depends_on.
