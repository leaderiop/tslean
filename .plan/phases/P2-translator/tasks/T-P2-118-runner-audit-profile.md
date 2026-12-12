---
id: T-P2-118
title: "Runner attests an ignoreStatic package (translate) through the audit profile's Phases A, B and C"
phase: P2
lane: process
status: done
owner: wf49-impl-T-P2-118
claimed_at: "2026-12-12T07:02:58Z"
size: S
priority: normal
depends_on: [T-P2-100]
human_gate: null
touches:
  - "scripts/mutation-runner.mjs"
  - "tests/mutation-runner.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-118 — Runner attests translate through the audit profile

> **Status:** `done` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 2 and 8. Filed by wf48-impl-T-P2-100 (§6 step 5): T-P2-100 delivers `auditRuns` in `scripts/mutation-ledger.mjs`, but the runner (T-P2-101, `scripts/mutation-runner.mjs`, outside T-P2-100's touches) still skips every package whose Stryker config sets `ignoreStatic`. **§7 exception (a):** the diff touches `scripts/**`.

## Goal

`node scripts/mutation-runner.mjs` attests `@ts-lean/translate` under the audit profile: Phase A, then Phases B and C through `auditRuns` (T-P2-100), then the timeout re-confirmation, verify and publish. No package is skipped for `ignoreStatic` any more.

## Why

T-P2-69's sequence needs "the T-P2-101 runner attest translate at a pinned `main` commit C0 under the audit profile (Phases A, B, C)". The runner's `attestPackage` returns `skipped` with "its Stryker config sets ignoreStatic (the iterate profile), which no attestation accepts until the audit profile (T-P2-100) exists" (`scripts/mutation-runner.mjs`, `DEFAULT_STAGES.ignoresStatic`).

## Read first

- `scripts/mutation-ledger.mjs`: `auditRuns`, `auditTargets`, `resultPhases`, the `profile` clause of `verify` (T-P2-100).
- `stryker.config.gate.mjs` `PROFILES`, `ignoreStaticOf`; `stryker.config.mjs` (`TSL_STRYKER_PROFILE`, `TSL_STRYKER_PHASE`).
- `scripts/mutation-runner.mjs` `attestPackage`, `DEFAULT_STAGES`; `.reports/tsl/mutation-pilot/README.md` (T-P2-99: Phase B and C costs, translate cycle 5.4 to 11.9 wall-days at one slot).

## Deliverables

- `scripts/mutation-runner.mjs`: the cold stage becomes the audit stage (`auditRuns` with the package and concurrency env); the evidence carries its runs (each with its phase); the `ignoresStatic` skip is removed; the header and the slot/load waits cover each phase run (every Phase B and C run is a Stryker run under §14's cap of 3).
- `tests/mutation-runner.test.ts`: an `ignoreStatic` fixture package is attested with Phases A to C (fake stages), and its manifest records the phases.

## Instructions

1. Test first: replace the "skips an ignoreStatic (iterate-profile) package" test with one that attests it through fake `auditRuns` stages.
2. Wait for the load and the Stryker slot before each phase run, not only before Phase A.

## Acceptance criteria

- [x] `npx vitest run tests/mutation-runner.test.ts tests/mutation-gate.test.ts tests/mutation-ledger.test.ts` → exit 0, including the ignoreStatic package attested with Phases A, B and C
- [x] `rg -n "until the audit profile" scripts/mutation-runner.mjs` → no match
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- Running the translate attestation itself (T-P2-69, by the orchestrator); the profile table and the verifier (T-P2-100).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf48-impl-T-P2-100 · created
- Filed from T-P2-100 (§6 step 5): the audit profile exists in `scripts/mutation-ledger.mjs` (`auditRuns`), and the runner, outside T-P2-100's touches, still skips translate. T-P2-69 gains `depends_on` T-P2-118.

### 2026-12-12T07:55Z · wf49-impl-T-P2-118 · in-progress → review
- Did: `scripts/mutation-runner.mjs`: the cold stage became the audit stage. `DEFAULT_STAGES` is now `{ install, enumerate, audit: auditRuns, cold: coldRun, seeded: seededRerun, attest }`; `attestPackage` hands `audit` the run functions `cold` and `seeded`, each behind its own `waitForSlot` (load ≤ 24 and < 3 Stryker runs, PROTOCOL §14) and run at the concurrency of the load that admitted it (`TSL_STRYKER_CONCURRENCY` per phase run, plus `TSL_STRYKER_PACKAGE`); `auditRuns` adds `TSL_STRYKER_PROFILE=audit` and the phase. The attest stage (timeout re-confirmation, a Stryker run, then verify and publish) also waits for its own slot. The evidence carries every phase run, each with its phase (auditRuns stamps it). The `ignoresStatic` stage and its skip are removed; the header and the §14 note describe each phase run and its wait. `pathToFileURL` import dropped (only the removed stage used it).
- Tests (`tests/mutation-runner.test.ts`): (1) the "skips an ignoreStatic package" test is replaced by a describe that attests a real ignoreStatic fixture package end to end through `runOnce`: the fixture's Stryker config sets `ignoreStatic` in Phase A only (as `ignoreStaticOf` does for translate) and `limits.ts` adds an only-static mutant (`scale(5) + 1`) and hybrid ones (`scale`'s body). Asserted: attested green (not skipped), 1 cold and 2 seeded runs; evidence runs `phase-A/A/cold/ignoreStatic true`, `phase-B/B/seeded/false`, `phase-C/C/seeded/false`; B/C targets equal `auditTargets` of Phase A (B = exactly the `scale(5) - 1` mutant); manifest `provenance` and `phases` record the three phases and every result; nothing stays Ignored for `STATIC_REASON`; check-step 66 verifies it. (2) the slot-wait test now checks a wait before the enumeration, before Phase A, B and C each and before attest, each run at its own admitting load's concurrency (3, 4, 2, 1), with the package env. (3) the shared `stages()` spreads `DEFAULT_STAGES` so the default audit stage is exercised by every `runOnce` run; the green manifest now records `phase-A` and its phases; the killed-worktree and pin probes no longer use the removed stage.
- Deviation (local, keeps the Goal and D-15): the Deliverable says "auditRuns with the package and concurrency env". The concurrency is set per phase run (each at the load of its own admission) instead of once for the whole audit, which is what Instruction 2 (a wait before each phase run) implies; a single concurrency picked before Phase A would be stale by Phase C (T-P2-99: translate's cycle is days).
- Acceptance:
  - `npx vitest run tests/mutation-runner.test.ts tests/mutation-gate.test.ts tests/mutation-ledger.test.ts` → exit 0, 3 files, 132 passed (incl. the ignoreStatic package attested with Phases A, B and C)
  - `rg -n "until the audit profile" scripts/mutation-runner.mjs` → no match (exit 1)
  - `pnpm check` (§7 exception (a): `scripts/**`; the implementer's one full run, detached, branch head 622e2890) → exit 0, `run-check: all steps passed`; vitest 470/471 files, 3 failed | 15646 passed: the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILURE baseline. baseline-only: yes. Load during the run peaked at ~59 (1-min) from other agents; no flake seen.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (656 tasks valid; warnings: stale tracker on the branch by design, and the pre-existing T-P0-74/T-P5-09 active overlap); `npx vitest run tests/vitest-projects.test.ts` → 7 passed (no new test file; `tests/mutation-runner.test.ts` was already in SPAWNING_TESTS). No generator's output can change (no TSIR/Lean/digest/census input touched).
- Pre-review gate: no `packages/**` touched; no check-step's input changes (the runner is read by no check-step; check-step 66 reads the ledger and ran green inside the full check).
- Implementer mutations (each applied alone to `scripts/mutation-runner.mjs`, the test file run, restored; script in my private scratch dir):
  - M1 no slot wait before the Phase A cold run → killed by "attestPackage waits for a slot … before each audit phase run (A, B, C) and before attest …"
  - M2 no slot wait before the seeded Phase B/C runs → killed by the same test
  - M3 no slot wait before attest (the re-confirmation run) → killed by the same test
  - M4 one concurrency for every stage (the first sample) → killed by the same test
  - M5 audit stage given ungated run functions (wait result ignored) → killed by the same test
  - M6 evidence keeps Phase A only → killed by "attests it (green), not skips it …" (+4 more)
  - M7 the ignoreStatic skip reinstated (after Phase A) → killed by "attests it (green), not skips it …" (+3 more)
  - M8 audit stage called without the package env → killed by the slot-wait test
  - M9 default audit stage runs Phase A only → killed by "attests it (green), not skips it …" and "the evidence carries the phase runs in order …"
  - M10 no slot wait before the enumeration → killed by the slot-wait test
  - M11 attest env without the concurrency → killed by the slot-wait test
  - survivors: none
- `git diff --stat main...HEAD` → only `scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts` and this task file; no tracker edits.
- Open: none. / Next: T-P2-69 can run the translate attestation through the runner (the Phase B and C costs are in `.reports/tsl/mutation-pilot/README.md`).

### 2026-12-12T09:50Z · wf49-rev-T-P2-118 · review → done
- Verdict: **approved (solo)**. `train: solo`: the diff touches `scripts/**` (§7 exception (a)), so the reviewer ran the full gate once and merges alone.
- §9 step 1: the diff is inside `touches` (`scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts`, this task file); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables met: the cold stage is the audit stage (`DEFAULT_STAGES.audit` = `auditRuns`), evidence carries every phase run with its phase, the `ignoresStatic` skip is gone, header and §14 note cover each phase run. Deviation (concurrency per phase run instead of once per audit) accepted: Instruction 2 asks for a wait before each phase run, and a concurrency from an earlier admission would contradict §14's load-aware intent; env merge checked (`auditRuns` sets `TSL_STRYKER_PROFILE=audit` and the phase, the runner's `admitted` adds the package and concurrency on top, `runWorker` merges with `process.env`). The extra slot wait before `attest` is consistent with §14 (its re-confirmation is a Stryker run).
- §9 step 2 (acceptance, re-run from the branch):
  - `npx vitest run tests/mutation-runner.test.ts tests/mutation-gate.test.ts tests/mutation-ledger.test.ts` → exit 0, 3 files, 132 passed (incl. the ignoreStatic fixture attested through Phases A, B and C)
  - `rg -n "until the audit profile" scripts/mutation-runner.mjs` → no match (exit 1)
  - `pnpm check` → see step 5
- §9 step 3 (independent probes, each applied alone, `tests/mutation-runner.test.ts` run, restored):
  - R1 admit takes the first load sample, not the admitting one → killed (slot-wait test)
  - R2 default audit stage ignores the gated cold function → killed (5 tests incl. "attests it (green)…")
  - R3 default audit stage ignores the gated seeded function → killed ("attests it (green)…")
  - R4 `DEFAULT_STAGES.seeded` drops its targets → **survived**: the test's `stages()` overrides `seeded` (and `cold`, a pre-existing pattern from T-P2-101) with direct `seededRerun`/`coldRun` calls, so the default pass-through lines are never exercised. Probe: with the test's counters routed through `DEFAULT_STAGES.seeded`/`.cold`, R4 is killed by 4 tests and the attestation is refused (outcome not attested green), i.e. a fault here fails loudly, never attests wrongly. Recorded, not blocking; a follow-up may route the counters through `DEFAULT_STAGES`.
  - R5 cold wrapper drops its options → killed (5+ tests)
  - R6 seeded wrapper ignores the seed → killed (manifest-phases and slot-wait tests)
  - R7 `admitted` drops the phase env of `auditRuns` → killed (4 tests of the ignoreStatic describe)
  - R8 attest env without the package → killed (slot-wait test)
  - R9 evidence runs reversed → killed (4 tests)
  - R10 audit stage called without `root` → killed (5+ tests)
  - T1 (test) fixture config without `ignoreStatic` → killed (4 tests); T2 (test) fixture without the only-static mutant → killed (4 tests)
- §9 step 4 (cheap gates, on the rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (672 tasks valid; warnings: stale tracker on the branch by design, pre-existing T-P0-74/T-P5-09 overlap); `npx vitest run tests/vitest-projects.test.ts` → 7 passed. No generator output can change; no `packages/**` touched.
- §9 step 5: rebased onto main `badb5b2d` (clean). R4 duty: no regenerated artifact listed, none changed. Full gate once, detached, on rebased head `45dfcbcf`: `pnpm check` → exit 0, `run-check: all steps passed`; vitest 1 failed | 470 passed files, 3 failed | 15646 passed tests, the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILURE baseline. **baseline-only: yes**. Load 1-min 5 to 24 during the run. Ticks "`pnpm check` exits 0".
- Main moved after the full gate (`badb5b2d` → `e321fb78`: T-P2-108, new `scripts/mutation-policy.mjs`, check-step 67, `tests/mutation-gate.test.ts`, which imports `requestDir` from the runner, unchanged here). Rebased cleanly and re-ran what those commits can affect (§9 step 3 rule): `npx vitest run tests/mutation-runner.test.ts tests/mutation-gate.test.ts tests/mutation-ledger.test.ts` → 3 files, 165 passed; check-steps `66-mutation-attestation` → 0 and `67-mutation-policy` → 0 (one module at a time); `pnpm typecheck:packages` → 0; `node scripts/check-plan.mjs` → 0. No `packages/**` touched by either side, so no full re-run.
