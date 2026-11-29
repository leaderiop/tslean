---
id: T-TRK-14
title: "Test the real check-step 10 spawn adapter and step wrapper in a SPAWNING_TESTS test (exit-status propagation, cwd, stderr, root)"
phase: TRK
lane: process
status: in-progress
owner: wf2-impl-T-TRK-14
claimed_at: 2026-11-29T12:09:05Z
size: S
priority: normal
depends_on: [T-TRK-13, T-FLOW-05, T-PIPE-07, T-FLOW-19, T-OUT-16, T-CHK-25, T-BLT-25]
human_gate: null
touches:
  - "tests/check-step-10-adapter.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T15]
fulfils: []
relates: [T-TRK-13, T-TRK-11, T-TRK-02]
---

# T-TRK-14 — The real spawn adapter and step wrapper of check-step 10, tested

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-13 review (`[claude-filer17]`, its recommended follow-up). T-TRK-13 (`done`) is not edited.
>
> **V8 edges (read from `touches`, 2026-10-05):** the open tasks that list `vitest.config.ts` are T-FLOW-05 (`review`), T-PIPE-07 (`todo`) and the `.plan` task T-P7-03 (`todo`). This task depends on T-FLOW-05 and T-PIPE-07. T-P7-03 (delete the legacy pipeline, a `.plan` task) lists it too but is `todo`, so V8/V10 do not apply (the same call T-TRK-02 made); whoever claims T-P7-03 must rebase over this task's one-line `SPAWNING_TESTS` addition. No other open task lists `vitest.config.ts` (T-RUN-07, T-TRK-09, T-CHK-13 and T-CHK-14 were checked and do not).

## Goal
`scripts/lib/plan-lint-spawn.mjs` and `scripts/check-steps/10-plan-lint.mjs` are exercised for real: a failing `check-plan` makes the step fail, a passing one makes it pass, the child runs in `root`, its stderr reaches the caller, and a step bound to the wrong root fails.

## Why
The T-TRK-13 reviewer left four mutants alive because neither file is tested (testing them is a spawning test, which T-TRK-13 was forbidden to classify because `vitest.config.ts` is contended, tracker V8):
- **(a)** the adapter drops `cwd`;
- **(b)** the adapter ignores the exit status and returns 0. This is the serious one: step 10 could then never fail, and only a manual end-to-end comparison would notice;
- **(c)** the adapter drops stderr (`stdio` ignore);
- **(d)** the step wrapper passes the wrong root.
A fifth class also slips through: the wrapper stops calling `runPlanLint` but keeps the doc comment that names `scripts/check-plan.mjs`, which is all check-step 11 (the DoD-table check, a textual scan) looks for.

## Findings addressed
- **T15** (new, `.tasks/FINDINGS.md`): the spawn adapter and the step wrapper of check-step 10 have no test; (a) to (d) and the wrapper-not-calling-`runPlanLint` mutant survive.

## Decision
- **D-01** (federation, step 10 gate); no behaviour change.

## Why a SPAWNING_TESTS test and not a negative end-to-end check step
A self-test check step would also kill these mutants, but a check step is a registered gate: it needs a DoD-table row and a CCR, adds a permanent step to every `pnpm check`, and a gate that checks the gate is harder to read than a test. The test route needs one line in `SPAWNING_TESTS` (rule (d) of `tests/vitest-projects.test.ts` is satisfied by classifying the file, which is exactly what it asks for), runs in the already-parallel `spawning` project, and gives the same strength because it drives the REAL adapter and the REAL step against a real scratch repo.

## Design
1. `tests/check-step-10-spawn.test.ts` (new) imports the real `defaultGit`/`defaultRunNode` from `scripts/lib/plan-lint-spawn.mjs` and the real `run` of `scripts/check-steps/10-plan-lint.mjs`.
2. Fixture: a scratch repo under `os.tmpdir()` (`mkdtemp`, removed in `afterAll`): a copy of `.plan/`, `.tasks/`, `scripts/` (what `scripts/check-plan.mjs` needs) and `git init` with one commit on branch `main`. The test writes nothing inside the repo tree. A second scratch copy (the "broken" one) differs by one task file whose front matter is invalid, so `check-plan` exits 1 there and 0 in the good copy (derive the break from the loader's own validation, not from a hand-picked string that the checker may later accept).
3. Cases, each against the real code:
   - **exit status**: `defaultRunNode(["scripts/check-plan.mjs"], good)` returns 0 and on `broken` returns 1 (the real status, not `?? 1`); the step `run({ root: broken })` returns non-zero and `run({ root: good })` returns 0.
   - **cwd**: `defaultRunNode(["-e", "process.exit(process.cwd() === <good> ? 0 : 3)"], good)` returns 0 (compare real paths); `defaultGit(["rev-parse", "--show-toplevel"], good)` is the scratch path, not the repo's.
   - **stderr**: run a small child driver (`node -e` importing the adapter by absolute URL) that calls `defaultRunNode` for a script that writes a marker to stderr and exits 0; the driver's captured stderr contains the marker. (The adapter's `stdio` is `inherit`; this test reads it through the driver's pipe.)
   - **wrong root**: the step run with the process cwd on the good copy and `root: broken` must fail, and with the cwd on `broken` and `root: good` must pass, so a wrapper that passes `process.cwd()` or a fixed path fails one of the two.
   - **wrapper calls `runPlanLint`**: the step `run({ root: broken })` returns non-zero and logs the `plan-lint:` line, which a wrapper that only keeps the comment cannot do.
4. `vitest.config.ts`: add `"tests/check-step-10-spawn.test.ts"` to `SPAWNING_TESTS`, kept sorted. Nothing else in that file changes (timeouts stay as T-TRK-06 set them).

## Read first
- `scripts/lib/plan-lint-spawn.mjs`, `scripts/lib/plan-lint-run.mjs`, `scripts/check-steps/10-plan-lint.mjs`, `tests/check-step-10-plan-lint.test.ts` (its mkdtemp copy helper to reuse or mirror), `tests/vitest-projects.test.ts` rule (d), `vitest.config.ts` (`SPAWNING_TESTS`, `TIMEOUTS`), the T-TRK-13 handoff log (reviewer survivors).

## Deliverables
1. `tests/check-step-10-spawn.test.ts` per Design 1 to 3.
2. The one-line `SPAWNING_TESTS` addition.

## Mutation proof (record KILLED/SURVIVED; mutate a copy or restore after each)
- (a) adapter drops `cwd` -> KILLED by the cwd case.
- (b) adapter returns 0 whatever the status -> KILLED by the exit-status cases (`broken` must be non-zero).
- (c) adapter `stdio` ignores stderr -> KILLED by the stderr case.
- (d) the step passes `process.cwd()` or a wrong root -> KILLED by the wrong-root pair.
- (e) the wrapper never calls `runPlanLint` but keeps the doc comment (`return 0`) -> KILLED by the broken-root case.
- (f) the adapter swallows a spawn error (`result.error`) and returns 1 or 0 -> KILLED, or recorded as out of reach with the reason.
- `git status --short scripts tests vitest.config.ts` shows only the touched files after restoring.

## Acceptance criteria
- [ ] `npx vitest run --project spawning tests/check-step-10-spawn.test.ts tests/vitest-projects.test.ts` exits 0 (rule (d) holds with the new classification); record the count.
- [ ] `git diff main --stat` lists only the two `touches` files and this task file; the test leaves nothing in the repo tree (`git status --short` clean after the run).
- [ ] (a) to (e) recorded KILLED, none SURVIVED.
- [ ] `pnpm check` exits 0 in the worktree (the diff touches `vitest.config.ts` and `tests/**`, so the full run is required, PROTOCOL §7).
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- No `pkill`; nothing under `../qadi`. Never run the step against the primary checkout's `.git`.
- The scratch repo must not inherit `TSL_CHECK_TRACKERS` from the environment; set it explicitly in the child env.
- Keep the test fast: copy only what `scripts/check-plan.mjs` loads; do not copy `node_modules` (link or omit as the existing e2e helper does).
- Do not edit `plan-lint-run.mjs` (process-free, T-TRK-13) and do not move the adapter again.

## Out of scope
- Any change to which branches get the strict form (T-TRK-11); making spawning step tests generally easier (T-TRK-02 territory).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-TRK-14-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.
