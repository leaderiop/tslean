---
id: T-P2-64
title: "Raise the Stryker mutation score of @ts-lean/front to ≥ 80: census, per-file areas, audit attestation (DoD merge-gate 45)"
phase: P2
lane: front
status: claimed
owner: wf49-impl-T-P2-64
claimed_at: 2026-12-12T07:03:08Z
size: L
priority: normal
depends_on: [T-P2-16, T-P2-94, T-P2-96, T-P2-100, T-P2-101, T-P2-102, T-P2-109, T-P2-120, T-P2-121, T-P2-122, T-P2-123, T-P2-124, T-P2-128, T-P2-132, T-P2-133, T-P2-134, T-P2-135, T-P2-145, T-P2-146, T-P2-147, T-P2-148, T-P2-149, T-P2-150, T-P2-151, T-P2-152, T-P2-153]
human_gate: null
touches:
  - "packages/front/test/mutation-*.test.ts"
  - "packages/front/test/fixtures/mutation-*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-64 — @ts-lean/front reaches a Stryker mutation score ≥ 80

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Re-scoped 2026-12-02** by the owner-delegated agent panel (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md).
> **Found by:** T-P2-16 (wf19-impl-T-P2-16, 2026-12-01). **Owner decision (2026-12-01):** T-P2-16 lands the gate mechanics now; its acceptance "scores ≥ 80 for the three packages" moves to T-P2-64 (@ts-lean/front), T-P2-63 (tsir), T-P2-64 (front) and T-P2-65 (translate). The 80 threshold stays, and nothing is excluded from Stryker's `mutate` set.

## Goal

A verified **audit-profile attestation** of `@ts-lean/front` with a strict full-denominator score ≥ 80 exists on the `mutation-ledger` branch (T-P2-96, T-P2-101), with no change to the threshold, the `mutate` set or the skip list. No `ignoreStatic` for the authoritative score.

## Why (measured)

T-P2-16's dry run: 25,211 mutants; the instrumented suite exceeds 5 min (`dryRunTimeoutMinutes: 30`). D-15: front's registry adapter tables decide soundness, so their only-static mutants are measured (audit Phase B), not ignored. Package truth comes only from an attestation in the ledger; per-file work units are accepted on cold narrowed runs as progress evidence.

## Read first

- D-15 in full; T-P2-16's handoff (`TSL_STRYKER_MUTATE`, the skip list, reports under `.reports/tmp/stryker/front/`).
- `scripts/mutation-enumerate.mjs` (T-P2-94), T-P2-102's cost table, `.plan/mutation-equivalents.json` (T-P2-109).
- PROTOCOL §14 load guard: never two Stryker runs at once from this task.

## Instructions

0. **Census.** Run the T-P2-94 enumerator over front: per file, the mutant, static, hybrid and only-static counts and the covering-test time; put T-P2-102's cost profile beside it. Record the table in the handoff.
1. **File area tasks** per top-level file (or group of small files), worst first, under the §5 lock (PROTOCOL §6 step 5), each accepted on a **cold narrowed run** at its own head with a **strict full-denominator** score ≥ 80; add them to this task's `depends_on`, and set this task `blocked` until they are done (name them in the handoff). The iterate profile (`ignoreStatic`) is allowed inside areas as a work aid; the cited score is always the strict one.
2. Areas write their kills in new files `packages/front/test/mutation-<area>.test.ts` (fixtures under `packages/front/test/fixtures/mutation-<area>/`). Tests assert behaviour the spec or a model states, not the mutant's text; a data row of a built-in table is killed by a test that reads that row's observable effect.
3. **Equivalents** (amended by D-15): an equivalent mutant counts as undetected unless it is an entry of the committed register `.plan/mutation-equivalents.json` (T-P2-109) that passed §9 review; handoff-only equivalence never adjusts a score. More than 2 % registered equivalents in the package: stop and report (§10). `// Stryker disable` stays forbidden without an owner decision.
4. **Package acceptance:** the T-P2-101 runner attests front under the audit profile at a pinned commit; verify it from `main` with check-step 66.
5. If an existing test file must change, amend `touches` per §6.3 in the first commit.

## Acceptance criteria

- [ ] the census table (step 0) is recorded in the handoff, and an area task is filed for every file (or group) below 80, worst first
- [ ] a verified audit-profile attestation ≥ 80 (strict full-denominator) of front on the `mutation-ledger` branch — `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation` names the commit, input hash, score and report sha256
- [ ] `npx vitest run packages/front` green
- [ ] the threshold (80), the `mutate` set and `stryker.config.skip.json` are unchanged — `git diff main...HEAD -- 'stryker.config.*'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Changing the gate, its threshold or its scope (T-P2-16, DoD 45).
- Other packages (T-P2-63 tsir, T-P2-69 translate).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed on the owner decision that unblocks T-P2-16 (land the mechanics; the ≥ 80 acceptance moves here, per package).

### 2026-12-02 · orchestrator · re-scoped (agent panel)
- Decision: owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15. Step 0 is the T-P2-94 census plus the T-P2-102 profile; then per-file area tasks, worst first, each accepted on a cold narrowed run at strict full-denominator ≥ 80. No `ignoreStatic` for the authoritative score; the iterate profile is allowed inside areas. Package acceptance is an audit-profile attestation ≥ 80 in the ledger. Step 3 amended: equivalents count as undetected unless in the T-P2-109 committed register; handoff-only equivalence never adjusts a score.
- depends_on += T-P2-94, T-P2-96, T-P2-100, T-P2-101, T-P2-102, T-P2-109 (the census, the cost profile and the register for step 0 and the areas; the ledger, audit profile and runner for the package acceptance).
