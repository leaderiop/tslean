---
id: T-TRK-11
title: "Check-step 10 passes --check-trackers on main, so PROTOCOL's 'gate: check-step 10' for stale trackers is true"
phase: TRK
lane: process
status: done
owner: claude-impl-TRK11
claimed_at: 2026-10-05T03:26Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/check-steps/10-plan-lint.mjs"
  - "tests/check-step-10-plan-lint.test.ts"
  - "scripts/lib/plan-lint-trackers.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T12]
fulfils: []
relates: [T-TRK-01, T-TRK-12, T-TRK-10]
---

# T-TRK-11 — Check-step 10 passes `--check-trackers` on `main`

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-01 review (`[claude-filer13]`). T-TRK-01 (`done`) is not edited.
>
> **Checked first, per §6.5:** `rg -n "check-trackers" .tasks/epics/*/tasks .plan/phases/*/tasks` finds only T-TRK-01 (done) and this task's relatives. No open task touches `scripts/check-steps/10-plan-lint.mjs` (`rg -ln "10-plan-lint|plan-lint" .tasks/epics/*/tasks .plan/phases/*/tasks`). T-P7-02 lists `scripts/check-steps/**` but is a `.plan` task and not claimed; this task changes one file, which it names exactly.

## Goal
`pnpm check` run on `main` fails when `.plan/TRACKER.md` or `.tasks/TRACKER.md` is stale. On a task branch it still only warns.

## Why
- `.plan/PROTOCOL.md` §2 (line 20) and §8 (lines 159 to 160) say the trackers' gate is "check-step 10 (`--check-trackers` on `main`)". Today `scripts/check-steps/10-plan-lint.mjs` runs `node scripts/check-plan.mjs` with no flag, so a stale tracker is a warning in every `pnpm check`, on `main` too. The claim is true only when a reviewer remembers to run the flag by hand. The "every third merge" full run on `main` (PROTOCOL §9.4) would pass with a stale tracker.
- The default must stay a warning on a branch: PROTOCOL §6.2 flips the task's status on the branch and §5 forbids editing a tracker there, so a branch is stale by design. Making the flag unconditional would turn every task branch red (T-TRK-01 Pitfalls; TRK README risk table).

## Findings addressed
- **T12** (new, `.tasks/FINDINGS.md`): check-step 10 never runs `--check-trackers`, so a stale tracker on `main` fails no gate.

## Decision
- **D-01**: V-rules and the tracker sections; PROTOCOL wins over D-01 on the warning-by-default point (TRK README risk table). This task keeps that and adds the `main` case.

## Design
A pure function `trackerFlags({ branch, env })` exported from `10-plan-lint.mjs`, returning `["--check-trackers"]` or `[]`:
1. `TSL_CHECK_TRACKERS=1` -> flag on; `TSL_CHECK_TRACKERS=0` -> flag off (explicit override, for a reviewer who wants either form).
2. Otherwise on iff the current branch is exactly `main`: `git rev-parse --abbrev-ref HEAD` equals `main`. A detached HEAD (`HEAD`), a `tsl/*` branch, a failed `git` call and any other name give off (fail open to the branch behaviour, never to a spurious red on a branch).
3. `run()` passes the flags to `scripts/check-plan.mjs`, and prints one line `plan-lint: trackers must be fresh (branch main)` or `plan-lint: trackers advisory (branch <name>)` so the log shows which form ran.

## Read first
- `.plan/PROTOCOL.md` §2 (line 20), §5, §8 (the generated-views table), §9.4; `.tasks/README.md` "Tracking"; `scripts/check-plan.mjs` (`--check-trackers`, the stale-tracker warning and error paths); `scripts/check-steps/10-plan-lint.mjs`; `scripts/check-steps/README.md`; an existing step test for the shape (`ls tests | rg check-step`).

## Deliverables
1. The change to `scripts/check-steps/10-plan-lint.mjs` per Design (no change to `check-plan.mjs`: its flag already exists).
2. `tests/check-step-10-plan-lint.test.ts`, injected-dependency style (no real `git` for the pure cases): `trackerFlags` truth table (main, `tsl/x`, `HEAD`, empty/throwing git, env `1`, env `0`, env `1` on a branch, env unset); plus one end-to-end case in a temp git repo or a temp copy with a deliberately stale tracker: on a repo whose branch is `main` step 10's `run()` returns 1 (stale `.tasks/TRACKER.md`), the same tree on branch `tsl/x` returns 0 with the warning. Temp dirs under the OS temp root only (T-TRK-04/07 purity pins).
3. If the file is not already classified, `tests/vitest-projects.test.ts` rule (d): the end-to-end case spawns a process, so place it in the right project (read the rule at claim; prefer an in-process `run()` call with an injected spawn so no `SPAWNING_TESTS` edit and no `vitest.config.ts` touch is needed; if an edit is unavoidable, file a PROTOCOL §10 amendment and add `vitest.config.ts` to `touches` with its V8 edges before implementing).

## Mutation proof (record KILLED/SURVIVED)
- (M1) `trackerFlags` always returns `[]` (the pre-task behaviour) -> the main case fails -> KILLED.
- (M2) Always returns `["--check-trackers"]` -> the `tsl/x` and detached-HEAD cases fail -> KILLED.
- (M3) Branch compared with `startsWith("main")` or `includes` -> a `mainline` / `tsl/main-x` case fails -> KILLED (include both names in the table).
- (M4) Env override inverted, or env ignored -> KILLED by the env cases.
- (M5) `run()` computes the flags but does not pass them to the spawn -> KILLED by the end-to-end case.
- Restore each mutation; `git status --short scripts tests` shows only the two touched files.

## Acceptance criteria
- [ ] On `main` with `.tasks/TRACKER.md` made stale (any byte), `node scripts/check-steps/10-plan-lint.mjs` (via its runner) exits 1 and names `.tasks/TRACKER.md`; after `node scripts/check-plan.mjs --write` it exits 0. Record both exit codes.
- [ ] On a `tsl/*` branch the same stale tracker gives exit 0 with the warning (branches stay green).
- [ ] `TSL_CHECK_TRACKERS=1|0` overrides in both directions (tested).
- [ ] `tests/check-step-10-plan-lint.test.ts` passes; M1 to M5 recorded KILLED.
- [ ] `pnpm check` exits 0 in the worktree (step 10 shows the branch form there), and the reviewer runs step 10 once on the rebased-onto-`main` result with `TSL_CHECK_TRACKERS=1`.
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **A branch must never go red on a stale tracker.** The default for anything but exactly `main` is the advisory form.
- **The primary checkout is on `main` while an agent is mid plan-commit.** An agent that runs `pnpm check` there before `--write` sees a failure: correct, and the message must tell them to run `node scripts/check-plan.mjs --write`. Do not suppress it.
- Do not read the branch name from an env var that CI or an agent could set wrongly; use `git rev-parse` plus the explicit `TSL_CHECK_TRACKERS` override only.
- Worktrees: `git rev-parse --abbrev-ref HEAD` in a worktree reports the worktree's branch, which is what is wanted.
- No `pkill`; nothing under `../qadi`.

## Out of scope
- `scripts/check-plan.mjs` (T-BLT-09 and T-TRK-10 own edits to it). PROTOCOL / README wording (T-TRK-12, which depends on this task).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T03:33Z · claude-impl-TRK11 · in-progress → blocked
- Did: scripts/check-steps/10-plan-lint.mjs exports trackerFlags({branch, env}), currentBranch(git) and run({root, env, git, runNode}); run() logs the form and passes the flags to check-plan. tests/check-step-10-plan-lint.test.ts: 18-row truth table, currentBranch, run() flag pass-through, e2e on a mkdtemp copy of .plan/.tasks/spec README (stale .tasks/TRACKER.md: main exit 1 naming the file, then 0 after --write; tsl/x exit 0 with warning; env overrides both ways). No repo-tree writes.
- Acceptance: `npx vitest run --project unit tests/check-step-10-plan-lint.test.ts` exit 0, 26 passed. `pnpm check` NOT run: blocked, see Open.
- Tree: see commit; base e4dd735f.
- Baseline-only: no
- Probes: M1 KILLED (6 fail), M2 KILLED (11), M3 startsWith KILLED (1), M3 includes KILLED (2), M4 inverted KILLED (7), M4 env ignored KILLED (6), M5 KILLED (4). Survivors: none. Restored.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: n/a
- Deviations: none
- Open: BLOCKED (PROTOCOL §10). The test imports the step module, which uses the child-process API, so rule (d) of tests/vitest-projects.test.ts fails until the test is in SPAWNING_TESTS (vitest.config.ts). Listing vitest.config.ts in touches gives V8 errors against T-FLOW-05 (active) and T-PIPE-07 (unordered overlap, check-plan exit 1). Hiding the spawner from the textual scan was rejected as evasion. Needs a plan decision: order T-TRK-11 against T-FLOW-05/T-PIPE-07, or classify SPAWNING_TESTS as append-only (new superseding decision), or accept a different structure.
- Next: once resolved, add "tests/check-step-10-plan-lint.test.ts" to SPAWNING_TESTS, add vitest.config.ts to touches, run node scripts/check-plan.mjs and the full pnpm check, set status review.

### 2026-10-05T03:45Z · claude-impl-TRK11 · blocked → review
- Did: restructured per coordinator decision (option 3). Pure logic (trackerFlags, currentBranch, trackerLogLine) moved to scripts/lib/plan-lint-trackers.mjs (added to touches; no vitest.config.ts edit, no SPAWNING_TESTS edit). scripts/check-steps/10-plan-lint.mjs is the thin step doing the real process spawning. The test imports only the lib plus check-plan's main(argv, root) on an os.tmpdir() copy; the step's pass-through is pinned by source-text assertions.
- Acceptance: `npx vitest run --project unit tests/check-step-10-plan-lint.test.ts tests/vitest-projects.test.ts` exit 0 (31 passed); `node scripts/check-plan.mjs` exit 0 (only the by-design stale-tracker warnings on a branch); `node scripts/check-lean-seam.mjs` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `pnpm typecheck:packages` exit 0; `pnpm check` exit 0, exactly 3 KNOWN-FAILURE lines (evaluate-decision differential), step 10 printed "plan-lint: trackers advisory (branch tsl/...)". Real step 10 run on the branch with stale trackers: exit 0 (warnings); with TSL_CHECK_TRACKERS=1: exit 1 naming both trackers.
- Tree: see commit; base e4dd735f (main had not advanced).
- Baseline-only: no
- Probes: M1 KILLED (5), M2 KILLED (9), M3 startsWith KILLED (1), M3 includes KILLED (2), M4 inverted KILLED (6), M4 env ignored KILLED (5), M5 flags not passed KILLED (1, source-text check); survivors none.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: n/a
- Deviations: 1. M5 is killed by a source-text pin, not behaviourally (the step cannot be imported without the process API); the real behaviour runs inside pnpm check. Accepted by coordinator.
- Open: none. Reviewer: run step 10 once on the rebased result with TSL_CHECK_TRACKERS=1; on main after merge the form is "must be fresh".
- Next: T-TRK-12 may now cite the gate as true.

### 2026-10-05T03:58Z · claude-reviewer-TRK11 · review → done
- Did: reviewed the diff against Deliverables, Out of scope and Pitfalls (no edit to check-plan.mjs, vitest.config.ts or PROTOCOL; the lib is process-free; the step is thin). Added one truth-table row (`master` is not guarded) to tests/check-step-10-plan-lint.test.ts to kill a surviving mutant. Drove the real step 10 in a local clone in 8 states.
- Acceptance: real step 10 on a clone with a one-byte-stale tracker: branch `main` exit 1 naming `.tasks/TRACKER.md`, after `--write` exit 0; `tsl/x` exit 0 with the warning; `tsl/x` + TSL_CHECK_TRACKERS=1 exit 1; `main` + =0 exit 0; `main` + =true falls through, exit 1; detached HEAD exit 0 (label "branch HEAD"); git absent from PATH exit 0 (label "unknown branch"); a linked worktree reports its own branch. `npx vitest run --project unit tests/check-step-10-plan-lint.test.ts tests/vitest-projects.test.ts` exit 0 (32 passed); `node scripts/check-plan.mjs` exit 0; check-lean-seam exit 0; check-front-hygiene exit 0; `pnpm typecheck:packages` exit 0.
- Tree: see commit; base e4dd735f (main unchanged).
- Baseline-only: no
- Probes: 15 mutants, 13 KILLED at first run: M1, M2, M3 startsWith, M3 includes, M4 inverted 1, M4 inverted 0, M4 env ignored, M5 (source-text pin), case-insensitive name, no trim, git failure maps to "main", empty name not undefined. Survivor 1: `master` also guarded (killed by the added row). Survivors accepted, inherent in the source-text pin: P1 (second unflagged run after the pinned text) and P2 (pinned text kept, `flags.splice(0)` empties the flags). The step cannot be imported in the unit project (rule (d)).
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: n/a
- Deviations: 1 (M5 by source-text pin) accepted by coordinator and reviewer.
- Open: gaps to file, none blocks this task. G1: a sentinel or reviewer checking main HEAD from a detached worktree gets the advisory form, so it must export TSL_CHECK_TRACKERS=1. G2: PROTOCOL 5/8 require --write only for claim and merge; filer plan-only commits on main that skip it leave main stale and the next full check on main fails (correct, but say it in the filer instructions). G3: the pin cannot catch P1/P2; a behavioural test needs a lib-level runPlanLint({git, runNode}) with the process import isolated.
- Next: after merge `--check-trackers` on main must exit 0 (merge flow runs --write, commits both trackers).
