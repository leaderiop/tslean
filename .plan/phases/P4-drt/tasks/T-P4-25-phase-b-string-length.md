---
id: T-P4-25
title: "The runner's Phase B dies on 'Invalid string length' after a 27 h translate Phase A: stream the seed, keep Phase A's result, log the stack"
phase: P4
lane: drt
status: in-progress
owner: wf72-impl-T-P4-25
claimed_at: 2026-12-13T16:21:02Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/mutation-ledger.mjs"
  - "scripts/mutation-runner.mjs"
  - "tests/mutation-ledger.test.ts"
  - "tests/mutation-runner.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-25 — The runner's Phase B dies on "Invalid string length" after a 27 h translate Phase A

## Goal
A full-package attestation whose Phase A report is large (translate at main 1281d1f4) gets through Phase B and attests, and a failure after Phase A no longer throws away Phase A's hours of work.

## Why
The systemd runner (`tsl-mutation-runner.service`) ran translate at 1281d1f48f73:
- Phase A, cold full-scope at concurrency 3: 2026-12-12T13:10:58Z → 2026-12-13T16:18:47Z ("Done in 1,627 minutes", final score 92.84, break threshold 80).
- `2026-12-13T16:18:49.080Z mutation-runner: translate: phase-B: seeded full-scope re-run of 687 mutant(s) at concurrency 4`
- `2026-12-13T16:18:50.458Z mutation-runner: translate: failed: Invalid string length` — 1.4 s later, before any Stryker output, so it is the runner/ledger (seed or report handling, probably a `JSON.stringify` or a string concatenation of the whole Phase A report with its per-test coverage), not Stryker.
- The unit then exited 1 and removed its worktree, so the Phase A report is gone: 4 days 1 h of CPU lost. The log has no stack trace, only the message.
Without a fix, translate can never attest on this host, and every retry costs another ~27 h.

## Read first
- `scripts/mutation-ledger.mjs`: the seeded primitive (`seededRerun`, the seed builder near "A report without the mutants whose keys are in `targets`"), the profile phases A/B/C, every place a whole report is stringified, read or written.
- `scripts/mutation-runner.mjs`: `stages.seeded`, how a phase failure is reported, the worktree cleanup in `finally`.
- `journalctl --user -u tsl-mutation-runner --since "2026-12-13 17:00"` (read only).
- `.reports/tsl/mutation-cost/README.md` and `coverage-copy-fix.md` (T-P2-141 met the same V8 limit in Stryker's dry-run coverage; the fix spilled to a file).

## Deliverables
1. Find the exact site: reproduce the error with a synthetic report the size of translate's (mutants × tests × coverage arrays: build it in the test, never run Stryker), and name the call in the handoff.
2. Fix it without changing what is attested: stream or chunk the large JSON (write per-mutant, or drop fields the seed does not need, such as per-test coverage the seeded primitive never reads; prove which fields are unused), so no single JS string exceeds V8's limit (~512 MiB / 2^29−24 chars).
3. Keep Phase A's result: before Phase B starts, the runner saves the Phase A report (and its run record) under the runner's state directory outside the worktree, keyed by package and commit; a later run of the same package at the same commit resumes at Phase B from that saved report instead of re-running Phase A, under the same ledger validation (incremental, seedFrom, dry-run green). Clean the saved report once that package attests or the commit is no longer main's.
4. A failure prints the error's stack, not only its message.
5. Tests: the synthetic oversize report goes through the seed and the ledger without the error (fails before the fix); the resume-from-saved-Phase-A path; the stack is logged.

## Instructions
1. Never stop, restart or edit the live `tsl-mutation-runner` unit or `~/.local/state/tsl-mutation-runner`; tests use temporary state directories.
2. Never run Stryker (no `TSL_MUTATION`, no mutant runs) in tests: build reports in memory. §14 Stryker cap applies to anything else.
3. Keep every ledger rule (merge-by-key, seeded byte-identity, profile phases) unchanged; the saved Phase A is evidence of the same run, not a new kind.

## Acceptance criteria
- [ ] The synthetic translate-size report reproduces "Invalid string length" before the fix and passes after — `npx vitest run tests/mutation-ledger.test.ts tests/mutation-runner.test.ts` → passes
- [ ] A run at the same package and commit after a Phase B failure resumes from the saved Phase A (test) and the saved report is removed after attestation (test)
- [ ] A phase failure logs the stack (test)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5; solo merge, `scripts/**`)

## Pitfalls
- The fix must hold for front too (its report is larger: 26k static mutants on main, 574 after T-P2-121).
- Streaming JSON must stay byte-identical to what `JSON.stringify` would produce where the ledger compares bytes (seeded byte-identity).

## Out of scope
- Reinstalling or re-patching Stryker (T-P2-141, done). Mutation testing on CI (owner decision 2026-12-13: none).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 orchestrator: filed
- Filed from the runner journal of 2026-12-13 (translate Phase A done at 92.84 after 27 h, Phase B failed in 1.4 s with "Invalid string length", worktree removed).
