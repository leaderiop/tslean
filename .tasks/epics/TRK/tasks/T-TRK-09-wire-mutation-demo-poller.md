---
id: T-TRK-09
title: "Wire the whole-demo poller (scripts/check-mutation-demo-copy.mjs) into pnpm check as check-step 87 with a DoD row, and refresh the stale .reports/pilot/mutation-demo.json"
phase: TRK
lane: process
status: done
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
- [x] Step 87 (or the next free number) passes on the fixed demo and exits 1 on the unfixed one (M1), recorded.
- [x] `node spec/scripts/check-dod-table.mjs` and `node scripts/check-steps/11-dod-table.mjs` exit 0; the DoD row, revision entry and CCR are in the claim/implementation commits.
- [x] Added gate seconds measured and recorded (Deliverable 4).
- [x] `.reports/pilot/mutation-demo.json` contains `fixtureSha256`, produced by the generator; `git diff` of it shows only that field and run-time fields.
- [x] `pnpm check` exits 0 in the worktree (never in the primary checkout).
- [x] `node scripts/check-plan.mjs` exits 0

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

### 2026-12-21T21:53Z · wf121-impl-T-TRK-09 (continues wf120-impl-T-TRK-09) · in-progress → review
- Did: check-step `87-mutation-demo-copy.mjs` (re-exports `title`/`run` of the poller), DoD merge-gate 55 with EL-PROC-02 revision 1.121, `spec/README.md` revision 1.356 (CCR-EL-352), the poller's "not a `pnpm check` step" comment replaced, `.reports/pilot/mutation-demo.json` regenerated. The choice (step, not a spawning vitest test) and the number 87 are confirmed as filed.
- Acceptance:
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 87-mutation-demo-copy` → exit 0, 1165 reads, 0 mutated; exit 1 on the old demo (M1)
  - `node spec/scripts/check-dod-table.mjs` → exit 0 (50 rows, 38 modules); `11-dod-table` → ok in the full check
  - Cost: `node scripts/check-mutation-demo-copy.mjs` alone 2.41 / 2.40 / 2.42 s wall (1-minute load 4.03); `STEP 87-mutation-demo-copy 2507` in the full `pnpm check`. About 2.5 s added, under the 60 s bound
  - `node scripts/pilot-evidence-pack.mjs` → exit 0, 256/256 theorems, 6/6 criteria; `rg -c fixtureSha256` → 1; before = after = `sha256sum fixtures/apps/permission-key.ts` = 12a06215…ad72a. The diff is that field plus run-time fields: `generatedAt`, vitest tails (paths, times), and the random `el-check-XXXX/` prefix that is gone from the diagnostics. Compared with `jq` after removing those: identical
  - `pnpm check` (§7 exception (a), `scripts/**`) → exit 0, 17592 passed, 3 known failures, ratchet OK. Box left unticked: deferred to §9 step 5
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-registries`, `check-links`, `check-ccr`, `check-plan`, `check-plan --touches-diff T-TRK-09` → exit 0
  - `npx vitest run tests/test-tree-purity.test.ts tests/check-plan.test.ts` → 255 passed. No package is touched, so there is no package suite
- Tree: full check ran on ff851e6e2 (tree 60b86e39330f5b707ff5c7218ff882df44fa8be5), then rebased onto 66b233ecc (plan-only commits)
- Baseline-only: yes (the 3 `evaluate-decision.differential` tests)
- Probes:
  - M1 (pre-T-TRK-08 `scripts/mutation-demo.mjs`) → step exits 1 directly (721 of 1203 reads mutated) and through `run-check --step` (713 of 1226): KILLED
  - M1b (extra: in-place edit that is restored and still writes a valid report) → exit 1, 815 of 1470 reads; the read comparison is the only check that fires: KILLED
  - M2 (step file dropped) → `check-dod-table` exit 1, "names step module … which does not exist": KILLED
  - M3 (row 55 deleted) → `check-dod-table` exit 1, "has no DoD merge-gate row": KILLED
  - M4 (comparison blinded) → against M1 the step still exits 1, but ONLY because the old demo ignores `MUTATION_DEMO_OUT` (missing report); the mutated-read message is gone. Against M1b it exits 0. So M4 is detected by the hand run on M1b, and SURVIVES `pnpm check`: no committed test covers the poller's own comparison
  - Every mutation restored; `git status --short` empty
- Regenerated artifacts: none of the D-11 class
- Flakes: none
- Evidence: `.reports/pilot/mutation-demo.json`
- Deviations:
  1. The task's M1 source `b64c951c^` already holds the fix (b64c951c is the tracker commit); used `471c911c7^`, the parent of the T-TRK-08 implementation.
  2. `MUTATION-DEMO.md` is unchanged: no script writes it (`pilot-evidence-pack.mjs` only links to it), so it cannot be regenerated, and its "Generated by" header is inaccurate. Not hand-edited.
  3. The other `.reports/pilot` outputs of the pack run were discarded, as Deliverable 5 says. They are stale against the current generator (`pack-summary.json`, `EVIDENCE.md`, the E043 sub-census, INV-PILOT-010 onward).
  4. The pack runs `pnpm check` itself, so two full checks ran in this worktree in this session (both exit 0).
- Open: M4's survival, for the reviewer to accept or file; the comment in `tests/test-tree-purity.test.ts:27` still calls the poller "run by hand" (outside `touches`).
- Next: solo review (§7 exception (a)).

### 2026-12-21T23:38Z · wf121-rev-T-TRK-09 (reviewer) · review → done
- Did: reviewed against Deliverables, Pitfalls and D-01; verdict **approved**, merged solo (`train: solo`, §7 exception (a): the diff touches `scripts/**`). No tracker edit on the branch; no path outside `touches`.
- Acceptance (re-run by the reviewer):
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 87-mutation-demo-copy` → exit 0, 1240 reads, 0 mutated, `STEP` 2552 ms; exit 1 on the old demo (M1 below)
  - `node scripts/check-mutation-demo-copy.mjs` ×3 → exit 0, 2.55 / 2.64 / 2.58 s wall (1-minute load 8 to 9); 2813 ms in the full check; under the 60 s bound
  - `node spec/scripts/check-dod-table.mjs`, step `11-dod-table` → exit 0 (50 rows, 38 modules)
  - `rg -c fixtureSha256 .reports/pilot/mutation-demo.json` → 1; before = after = `sha256sum fixtures/apps/permission-key.ts` = 12a06215…ad72a. Against main's file with `jq`, after removing `generatedAt`, the vitest tails, the new field and the random `el-check-XXXX/` prefix: identical
  - `check-registries`, `check-links`, `check-ccr`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-TRK-09`, `pnpm typecheck:packages` → exit 0
  - full gate, once: `pnpm check` → exit 1, baseline-only plus one load flake: vitest 17591 passed, 4 failed of 17595 (the 3 known failures and the flake below); every other step ok. Run on 51b2ede08 (tree d485ab094) over main 66b233ecc. The "exits 0" box is ticked on this reading (§7 "green", §11 rule 10), not on a literal exit 0
  - `main` moved during the run (train wf121-train-1: T-P5-19, T-P6-55). Rebased; the append-only conflict in `spec/README.md` was resolved by keeping all rows and renumbering this task's revision 1.356 → 1.358. Re-run on the rebased tree (§9 step 3): the cheap gates above, steps 50, 71 (both), 72, 73, 74, 75, 87, 88 → ok; `npx vitest run packages/front packages/translate packages/tsir` plus `tests/{test-tree-purity,check-plan,vitest-projects,run-check}.test.ts` → exit 0, 14774 passed in 436 files. Later main commits up to the merge base are plan-only
- Tree: 9ab9207bb30ac3fa75d5673d4d749b3510a5db5d before this entry; base f915dada2
- Baseline-only: yes, apart from the flake below
- Probes (reviewer's own script; all restored, `git status --short` empty):
  - M1 pre-T-TRK-08 demo (`471c911c7^`) → exit 1, 787 of 1355 reads mutated: KILLED
  - R1 in-place edit, restored, valid report → exit 1, 724 of 1317 reads, the read comparison alone fires: KILLED
  - R3 report without the sha256; R4 seam leaves its scratch directory; R5 demo exits 3; R6 step module without `run` → exit 1 each: KILLED
  - M2 step file dropped; M3 row 55 dropped; R7 row 55 names another module → step 11 exits 1: KILLED
  - M4 blinded comparison: with M1 exit 1, only through the missing report; with R1 exit 0; alone exit 0: SURVIVES `pnpm check`
- Regenerated artifacts: none of the D-11 class (R4 not applicable)
- Flakes: `packages/cli/test/drt-gate.test.ts` "a request that never answers is div? (outside); …": the verdict was `fail`. The case gives every oracle request a 300 ms budget, and the 1-minute load was 27 to 73 in the readings around the vitest phase. Re-run alone once: passed, load 27.16 at the start, 26.01 at the end. The diff touches nothing it reads
- Evidence: `.reports/pilot/mutation-demo.json`
- Deviations:
  1. M1 source `471c911c7^`: accepted (`git log -- scripts/mutation-demo.mjs` confirms 471c911c7 is the fix).
  2. `MUTATION-DEMO.md` not regenerated: accepted; `pilot-evidence-pack.mjs` only names its path and no script writes it.
  3. Other pack outputs discarded: accepted, as Deliverable 5 says.
  4. Two implementer full checks: accepted; the pack runs one itself.
  5. M4 survives the gate: accepted. The comparison is T-TRK-08's and this diff does not change it; a miss needs two regressions at once (poller blinded and demo back in place). It is a test gap, not an equivalent mutant.
- Open (not filed): no committed test covers the poller's own comparison (M4); `tests/test-tree-purity.test.ts:27` still says the poller is "run by hand"; the `MUTATION-DEMO.md` header says a script generates it.
- Next: T10 is closed by this merge.
