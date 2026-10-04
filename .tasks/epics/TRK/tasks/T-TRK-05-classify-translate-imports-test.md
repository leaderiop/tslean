---
id: T-TRK-05
title: "Hotfix: classify tests/check-translate-imports.test.ts as a spawning test (main is red on vitest-projects rule (d))"
phase: TRK
lane: process
status: claimed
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
- [ ] Before: `pnpm vitest run tests/vitest-projects.test.ts` → exit 1, naming `tests/check-translate-imports.test.ts`. After: exit 0.
- [ ] The scan lists no other violator (or each is added/filed).
- [ ] Cheap gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node .tasks/tracker.mjs`, `node scripts/check-plan.mjs` exit 0. The full `pnpm check` is required by PROTOCOL §7 (the diff touches `vitest.config.*`); the reviewer runs it once.

## Out of scope
- Changing rule (d) or the test file under classification.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
