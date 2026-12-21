---
id: T-TRK-09
title: "Wire the whole-demo poller (scripts/check-mutation-demo-copy.mjs) into pnpm check as check-step 87 with a DoD row, and refresh the stale .reports/pilot/mutation-demo.json"
phase: TRK
lane: process
status: in-progress
owner: wf120-impl-T-TRK-09
claimed_at: 2026-12-21T19:57:15Z
size: S
priority: normal
depends_on: [T-TRK-08, T-PIPE-07, T-RUN-07]
human_gate: null
touches:
  - "scripts/check-steps/87-mutation-demo-copy.mjs"
  - "scripts/check-mutation-demo-copy.mjs"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
  - ".reports/pilot/mutation-demo.json"
  - ".reports/pilot/MUTATION-DEMO.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-352
decision: [D-01]
findings: [T10]
fulfils: []
relates: [T-TRK-08, T-TRK-04, T-TRK-07, T-PIPE-07, T-RUN-07]
---

# T-TRK-09 — Wire the whole-demo poller into the gate

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-08 handoff (`[claude-filer11]`). T-TRK-08 (`done`, b64c951c) is not edited.
>
> **Checked first, per §6.5:** no open task covers it. `rg -ln "check-mutation-demo-copy|mutation-demo" .tasks/epics/*/tasks .plan/phases/*/tasks`: only T-TRK-08 (done) and the P0/M0 history. T-PIPE-07 (`85-extract-callers`) and T-RUN-07 (`86-drt-mutation-fresh`) are the open tasks that also add a check step, a DoD row and (T-PIPE-07) a `vitest.config.ts` edit, so they are the V8 overlaps.

## Goal
`scripts/check-mutation-demo-copy.mjs` runs in `pnpm check`, so a regression of `scripts/mutation-demo.mjs` to an in-place edit of `fixtures/apps/permission-key.ts` fails the gate and not only a hand run. The committed `.reports/pilot/mutation-demo.json` carries the `fixtureSha256` field T-TRK-08 added.

## Why
- T-TRK-08 closed T9 with the static tripwire and the dynamic seam snapshot in `tests/test-tree-purity.test.ts` (in the gate), plus a hand-run whole-demo poller (2 ms poll of the fixture while `scripts/mutation-demo.mjs` runs; exit 1 on any mutated read: 0 of 2019 on the fixed demo, 813 of 1529 on main's old in-place demo). The poller is the only check that runs the real demo end to end (real gate, real differential test); it is not wired in, so nothing fails if the seam is bypassed in a way the static regex misses.
- It was not wired in T-TRK-08 because both ways need a change that was unordered against open tasks (V8): a check step needs a DoD merge-gate row (`spec/process/definitions-of-done.md`, a `spec/` change, so a CCR reserved in a claim commit; step 11 `11-dod-table` fails a step with no row), and a spawning vitest test needs a `SPAWNING_TESTS` edit in `vitest.config.ts` (rule (d) of `tests/vitest-projects.test.ts`).
- **Staleness (finding part 2).** T-TRK-08 added `fixtureSha256` to the demo's report, but the committed `.reports/pilot/mutation-demo.json` still lacks it (`rg -c fixtureSha256` gives 0) until `scripts/pilot-evidence-pack.mjs` is next run. T-TRK-08 discarded its regenerated outputs by design. `.reports/pilot/MUTATION-DEMO.md` was edited by hand in T-TRK-08 (text only) and should be regenerated with it.

## Findings addressed
- **T10** (new, `.tasks/FINDINGS.md`): the whole-demo poller is outside the gate and the committed pilot report is stale against the demo that produces it.

## Decision
- **D-01**, same rule as T-TRK-04/07/08: demos write only under the temp root, and the pin is in the gate.

## Choice: check step, not a spawning vitest test
Reasoned from the conventions, to be confirmed in the handoff:
1. **Convention.** `scripts/check-steps/README.md`: "Add one idempotent `NN-<slug>.mjs` module for each new `pnpm check` gate"; a DoD row is the documented companion (rows 36 to 39 are the DRT-PR, Lean-seam, scenarios and translate-imports steps, each added with a CCR). T-PIPE-07 (`85-extract-callers`) and T-RUN-07 (`86-drt-mutation-fresh`) both chose step + DoD row. The poller already has the step shape (`export const title`, `export async function run()`).
2. **A vitest test is worse here.** The poller spawns the demo, which spawns the Lean gate and a vitest run: a nested vitest inside the `spawning` project, inside the heavy slot's TMPDIR, multiplies the hazards T-TRK-02/06 bounded. A step runs in the heavy phase after the Lean builds, one at a time, with `STEP <name> <ms>` timing, and needs no `vitest.config.ts` edit (so no overlap with T-PIPE-07's `SPAWNING_TESTS` change).
3. **Numbering.** 84 is taken, T-PIPE-07 reserves 85 and T-RUN-07 86: use 87 (band 80 to 89: DRT/SMT checks). If either is merged first, re-check `ls scripts/check-steps` at claim and take the next free number.

## Read first
- `scripts/check-mutation-demo-copy.mjs` (whole), `scripts/mutation-demo.mjs`, `scripts/lib/permission-key-copy.mjs`.
- `scripts/check-steps/README.md` ("Run order and timing"), `scripts/check-steps/82-lean-seam.mjs` and `84-translate-imports.mjs` (a recent step + its DoD row), `scripts/check-steps/11-dod-table.mjs`, `spec/process/definitions-of-done.md` (merge-gate table; header "Change History" convention), `spec/README.md` (CCR list).
- T-PIPE-07 and T-RUN-07 task files (their step, DoD row and CCR reservation; read their handoffs if claimed).
- `scripts/pilot-evidence-pack.mjs` (how it writes `.reports/pilot/mutation-demo.json` and `MUTATION-DEMO.md`).

## Deliverables
1. `scripts/check-steps/87-mutation-demo-copy.mjs`: a thin module that re-exports `title` and `run` from the poller (or moves the logic in and leaves the hand-run entry as a re-export); idempotent, writes no tracked file (report to a temp dir, as the poller already does), no `pkill`, no use of `../qadi` beyond what the demo already reads.
2. DoD merge-gate row (next free number; append-only) naming the step, with the "Change History" entry and revision bump the table's convention requires. **CCR:** reserve the next free `CCR-EL-NNN` in the claim commit (highest at filing: CCR-EL-197 in `spec/README.md`, CCR-EL-198/199 appear in `.tasks/epics/CHK` and `RUN` task files; take max over `spec/README.md`, `.plan/` and `.tasks/` plus one, and set `ccr:`). `node spec/scripts/check-dod-table.mjs` must pass.
3. Remove the "NOT a `pnpm check` step" comment from the poller; keep it runnable by hand.
4. **Cost.** Measure at claim, on a quiet worktree and with a quiet machine: `node scripts/check-mutation-demo-copy.mjs` wall time alone, and its `STEP 87-mutation-demo-copy <ms>` line in a full `pnpm check` (heavy phase); record seconds added to the gate in the handoff and in the DoD row. If it exceeds 60 s, record the number and the owner's decision before merging; do not silently accept.
5. **Staleness.** Regenerate `.reports/pilot/mutation-demo.json` and `MUTATION-DEMO.md` with `node scripts/pilot-evidence-pack.mjs` ONLY (never hand-edit); commit only those two files from its output (discard the other `.reports/pilot` rewrites unless they changed for a reason the handoff states); assert `rg -c fixtureSha256 .reports/pilot/mutation-demo.json` is 1 or more and that the recorded hash equals the sha256 of `fixtures/apps/permission-key.ts`. If a generator-staleness gate exists by claim time (T-RUN-07 style), use it.

## Mutation proof (record KILLED/SURVIVED)
- (M1) Revert `scripts/mutation-demo.mjs` and `scripts/lib/permission-key-copy.mjs` to main's pre-T-TRK-08 in-place demo (`git show b64c951c^:scripts/mutation-demo.mjs`): `node scripts/check-steps/87-mutation-demo-copy.mjs` exits 1 with a nonzero mutated-read count (T-TRK-08 measured 813 of 1529) -> KILLED. Run it through `scripts/run-check.mjs` step selection too, not only directly.
- (M2) Drop the step file: `check-dod-table` (step 11) fails on the DoD row naming a missing step -> KILLED.
- (M3) Delete the DoD row: step 11 fails on the step with no row -> KILLED.
- (M4) Make the poller's mutated-read comparison always pass (compare to the mutated hash) -> KILLED by the M1 fixture run.
- Restore every mutation before commit; `git status --short scripts spec fixtures` empty after.

## Acceptance criteria
- [ ] Step 87 (or the next free number) passes on the fixed demo and exits 1 on the unfixed one (M1), recorded.
- [ ] `node spec/scripts/check-dod-table.mjs` and `node scripts/check-steps/11-dod-table.mjs` exit 0; the DoD row, revision entry and CCR are in the claim/implementation commits.
- [ ] Added gate seconds measured and recorded (Deliverable 4).
- [ ] `.reports/pilot/mutation-demo.json` contains `fixtureSha256`, produced by the generator; `git diff` of it shows only that field and run-time fields.
- [ ] `pnpm check` exits 0 in the worktree (never in the primary checkout).
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **One heavy process at a time** (PROTOCOL 14): the step starts the demo, which runs the Lean gate; never run it beside another agent's `pnpm check` in the same worktree.
- **Do not reintroduce a spawning vitest test** for this; it would need the `SPAWNING_TESTS` edit this task avoids.
- **Regenerated outputs.** Only the generator writes the pilot report; the T-TRK-08 reviewer's rule is that a hand edit is a defect.
- **Ordering.** Rebase after T-PIPE-07 and T-RUN-07: all three append to the DoD table and the step directory; re-check the step number and the row number after the rebase.

## Out of scope
- The static tripwire and the dynamic seam snapshot (T-TRK-08, done). `vitest.config.ts` (deliberately untouched).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
