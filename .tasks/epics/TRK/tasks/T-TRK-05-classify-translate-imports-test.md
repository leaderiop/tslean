---
id: T-TRK-05
title: "Hotfix: classify tests/check-translate-imports.test.ts as a spawning test (main is red on vitest-projects rule (d))"
phase: TRK
lane: process
status: done
owner: impl-T-TRK-05
claimed_at: 2026-10-04T20:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T6]
fulfils: []
relates: [T-TRK-02, T-OUT-02]
---

# T-TRK-05 — Classify `check-translate-imports.test.ts` as spawning

> **Filed 2026-10-04 under PROTOCOL §6.5 as a hotfix.** `main` is red: `tests/vitest-projects.test.ts` rule (d) fails.

## Goal
`tests/check-translate-imports.test.ts` is listed in `SPAWNING_TESTS` (`vitest.config.ts`), so `pnpm vitest run tests/vitest-projects.test.ts` exits 0 again, and no other test file violates rule (d) or is in no project.

## Why
T-OUT-02 (commit 736ece6c) added `tests/check-translate-imports.test.ts`, which imports `execFileSync`. It was reviewed against the runner as it was before T-TRK-02's classification rule (d) landed; the two merges crossed and nothing re-ran the classification test on the merged tree (PROTOCOL §9.5 guard). Rule (d) therefore reports the file as unclassified.

## Findings addressed
- **T6** (new, `.tasks/FINDINGS.md`): closed in full by the deliverable.

## Decision
- **D-01**: process task of the TRK epic; it adds no rule and weakens no gate (PROTOCOL §11.4): the file is moved into the stricter-isolated spawning project, the test is untouched.

## Read first
- `vitest.config.ts` (`SPAWNING_TESTS`, kept sorted); `tests/vitest-projects.test.ts` rule (d); `scripts/check-steps/README.md` line 56.

## Deliverables
1. `vitest.config.ts`: add `"tests/check-translate-imports.test.ts"` to `SPAWNING_TESTS` in sorted position.
2. Scan: run the full `tests/vitest-projects.test.ts` and list every violator (rule (d), (b), (c)); add any other genuine violator found, or file it.

## Acceptance criteria
- [x] Before: `pnpm vitest run tests/vitest-projects.test.ts` → exit 1, naming `tests/check-translate-imports.test.ts`. After: exit 0.
- [x] The scan lists no other violator (or each is added/filed).
- [x] Cheap gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node .tasks/tracker.mjs`, `node scripts/check-plan.mjs` exit 0. The full `pnpm check` is required by PROTOCOL §7 (the diff touches `vitest.config.*`); the reviewer runs it once.

## Out of scope
- Changing rule (d) or the test file under classification.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T20:20Z · impl-T-TRK-05 · claimed → review
- Did: added `"tests/check-translate-imports.test.ts"` to `SPAWNING_TESTS` in `vitest.config.ts` (sorted, after `tests/check-slots.test.ts`). One line; the test file and rule (d) are untouched.
- Acceptance:
  - RED, on the branch before the edit: `pnpm vitest run tests/vitest-projects.test.ts` → exit 1, 1 failed 4 passed; message `tests/check-translate-imports.test.ts (reaches a child-process API via tests/check-translate-imports.test.ts): add it to SPAWNING_TESTS in vitest.config.ts`.
  - GREEN, after the edit: same command → exit 0, 5 passed.
  - Scan: the rule (d) assertion reports every violator in one array and listed only that file; rules (a), (b), (c) and the detector self-test pass, so no other file on main violates rule (d) or is in no project or in two. Violators: 1.
  - `pnpm vitest run tests/check-translate-imports.test.ts` (now in the spawning project) → exit 0, 6 passed.
  - Cheap gate: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node .tasks/tracker.mjs` → 0; `node scripts/check-plan.mjs` → 0.
- Evidence: filing (finding T6, epic README, T-TRK-EXIT dependency, TRACKER) is in the claim commit d0a1c3ff on main.
- Open: the diff touches `vitest.config.ts`, so PROTOCOL §7 requires the full `pnpm check`; NOT run by the implementer (hotfix instruction: the reviewer runs it once). Load average at test time 26/46/46. baseline-only: not yet assessed. Note for the process: a merge that adds a test file should re-run `tests/vitest-projects.test.ts` after rebasing (§9.5 interim guard).

### 2026-10-04T22:10Z · rev-T-TRK-05 · review → done (approved)
- Diff: exactly the one `SPAWNING_TESTS` line plus the task file; test file and rule (d) untouched. The file imports `execFileSync` and spawns the gate (lines 1, 65, 77): spawning is correct.
- Independent RED/GREEN on `tests/vitest-projects.test.ts`: without the line exit 1 naming `tests/check-translate-imports.test.ts`; with it exit 0 (5 passed). Rule (d) lists no other violator.
- `vitest list --filesOnly` per project vs main: gherkin identical; unit loses and spawning gains only `tests/check-translate-imports.test.ts` (unit 145, spawning 63 on the branch).
- Full gate, once, on the tree rebased onto main `d0a1c3ff` (already up to date): `pnpm check` exit 0, 11 min 48 s wall, load 22 -> 23; 3 KNOWN-FAILURE lines (the INV-QD-018 evaluate-decision differential, ../qadi effect version), no timeout. Baseline-only: yes, nothing new.
- Merged ff-only; main was unmoved since the check, so no re-run needed.
