---
id: T-PS-23
title: "specs-wiring SIGKILL test races the spec directory's owner.json under load (reads an empty file): wait for the owner file, not the directory"
phase: PS
lane: smt
status: done
owner: wf9-impl-T-PS-23
claimed_at: 2026-11-30T04:35:07Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/specs-wiring.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-PS-23 — SIGKILL spec-directory test race

> **Status:** `done` · **Size:** S · **Lane:** smt · **Priority:** normal
> **Found by:** the T-P2-56 reviewer (2026-09-30), `pnpm check` at load average ≈ 95–140.

## Goal

`packages/front/test/specs-wiring.test.ts` "SIGKILL cannot be caught: the next extraction of the root sweeps the dead owner's directory" is deterministic under load.

## Why (observed)

`interruptedExtraction` kills the child as soon as a `.ts-lean-specs-*` directory appears; the pass creates the directory, then writes `owner.json`. Killed between the two, the test reads an empty or missing `owner.json`: `SyntaxError: Unexpected end of JSON input` at `specs-wiring.test.ts:250`. It failed once in a full `pnpm check` on the T-P2-56 branch (which does not touch specs) and passed 3/3 when re-run alone, and in two earlier full runs.

## Instructions

1. For the SIGKILL case, wait until `owner.json` exists with complete content (or have the pass write it atomically — a temp file renamed into place — so the test's reading is always of a complete file, which also makes the production sweep robust against the same window).
2. Never raise the test's timeout to hide it.

## Acceptance criteria

- [x] the test passes 20/20 in a loop under concurrent load
- [x] `pnpm check` exits 0 (baseline-only; see the handoff)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T05:01Z · wf9-impl-T-PS-23 · claimed → in-progress → review
- **Finding: the race this task describes is already gone on `main`. It was fixed at the root by T-PS-22, so no code change is needed.** T-PS-23 was filed in c45dd5da (T-P2-56 review, 2026-09-30 20:16). The run that failed was on a T-P2-56 tree from before T-PS-18/T-PS-22 merged. The T-PS-22 reviewer approved at 20:25, and the merge includes f208f047 / 80a8b362. On that older tree, `specs-wiring.test.ts:250` still read `owner.json`. On `main` today:
  - `packages/front/src/specs.ts:957` creates the directory with a single `mkdtempSync` whose name records the owner: `.ts-lean-specs-<sha256 host tag>-<pid>-<thread>-XXXXXX`. No `owner.json` is written. It survives only as `LEGACY_OWNER_FILE`, which the sweep reads for earlier-layout directories.
  - The SIGKILL test (`specs-wiring.test.ts:298`) reads no file in the leftover directory. It asserts that the name records the killed child's pid, then that the next extraction sweeps the directory. So the "reads an empty or missing owner.json" window cannot be reached.
  - The window itself (a kill just after the directory is created, before anything is written in it) is pinned deterministically by the T-PS-22 test "SIGKILL the instant the spec directory is created …" (`specs-wiring.test.ts:312`).
  - Instruction 1 offered "wait for owner.json" or "write it atomically". Both are moot, because the product no longer has an owner file to wait for or rename. T-PS-22 chose the stronger fix of no ownerless window at any instant, so waiting in the test would add nothing. Instruction 2 is respected: no timeout was touched.
- **Deviation (for the reviewer):** this branch has **no code diff**. Its only change is this task file. The Goal ("the test is deterministic under load") holds on `main`, as the acceptance below shows. If the reviewer prefers, this can be closed as `dropped` (a duplicate of T-PS-22) instead of `done`. That is the reviewer's call and does not change `main`'s code either way.
- Acceptance:
  - [x] 20/20: `pnpm vitest run packages/front/test/specs-wiring.test.ts` in a loop of 20 → **20/20 passed, 25/25 tests each**. It ran while the other agents' checks loaded the machine: 1-minute load 9.9–18.6, 5-minute load 15.3–20.9. I ran no second heavy command of my own (§14).
  - [x] `pnpm check` (detached, in this worktree) → exit 1, **baseline-only: yes**. Ratchet: 11704 tests, 3 KNOWN-FAILURE `evaluate-decision.differential`, plus 1 unexpected failure: `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored: the adapter escalates to SIGKILL)". That failure was the fake-lake load flake: its `lean --version` printed `""`, so the result was "toolchain is not the pinned version" instead of the timeout. Re-run alone per §11.10 → **22/22 passed**. loadavg was `30.53 25.87 21.90` during the run and `12.78 18.44 20.22` at the re-run. `specs-wiring.test.ts` passed in the full run: 25 tests.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 531 tasks valid (1 warning: stale tracker, expected on a branch). This task has no generators to `--check`, and `spec/` is unchanged, so no CCR is needed.
- `git diff --stat main...HEAD` → only this task file. No tracker edits on the branch.
- Open: none.

### 2026-11-30T06:50Z · wf9-rev-T-PS-23 · review → done
- Reviewer: wf9-rev-T-PS-23. I did not use the implementer's log; I reproduced each claim.
- §9.1 diff: `git diff --stat main...HEAD` lists only this task file, so nothing changed outside `touches`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. `spec/` is unchanged and no CCR is needed.
- **The deviation is accepted, and the task closes as `done`, not `dropped`.** The duplicate claim holds. `git merge-base --is-ancestor f208f047 c45dd5da` is true: T-PS-22's fix is already in the commit that filed this task. At c45dd5da, `specs.ts` creates the directory with one `mkdtempSync` whose name records the owner (host tag, pid, thread). On today's `main`, `createSpecDir` (`packages/front/src/specs.ts:955`) writes no file. `owner.json` survives only as `LEGACY_OWNER_FILE` for the legacy sweep. The SIGKILL test (`specs-wiring.test.ts:298`) reads no file in the leftover directory. So the failing read at the old `:250` cannot happen, and neither instruction 1 option has anything left to act on. The Goal (the test is deterministic under load) holds, and both acceptance boxes are re-verified below. That makes this `done`: "acceptance re-verified by the reviewer" (§4). `dropped` means "won't be done", which does not fit.
- §9.2 acceptance, re-run by me:
  - `pnpm vitest run packages/front/test/specs-wiring.test.ts` in a 20-run loop → **20/20 exit 0, 25/25 tests each**. The 1-minute load at run start ranged from 5.15 to 27.72, from other agents.
  - `pnpm check` (full, once, detached, on the branch rebased onto `main` 749e7e02) → exit 1, **baseline-only: yes**. Ratchet: 11726 tests, 3 KNOWN-FAILURE `evaluate-decision.differential`, 1 unexpected failure. That failure was `packages/cli/test/oracle-build.test.ts` "an abort signal stops an asynchronous build …", which hit the 60 s test timeout at load ≈ 80 (`79.35 55.64 37.14` mid-run). Every other check step was `ok`, and `specs-wiring.test.ts` passed in the run (25 tests).
  - §11.10 re-run of `oracle-build.test.ts` alone. The first run: the abort test passed, but "processProgramOracleAsync (SIGTERM ignored …)" failed with the known fake-lake flake (`lake env lean --version` reported `""`), at load `31.59 43.10 50.14`. The second run of the file: **22/22 passed**. `-t 'SIGTERM ignored'` alone passed (load `30.21 41.29 49.23` → `29.31 39.87 48.47`). This is the known load flake listed for this run, and this branch has no code diff that could cause it.
- §9.3 mutations of the product guard the Goal rests on (each reverted with `git checkout -- packages/front/src/specs.ts`), each running `specs-wiring.test.ts`:
  - M1: restore the ownerless window (`mkdtempSync(join(root, SPEC_DIR_PREFIX))`, then write `owner.json`) → killed: 2 failed (the SIGKILL test at :298 and the T-PS-22 kill-at-create test at :312).
  - M2: `ownerGone` never judges a foreign pid dead → killed: 4 failed (:298, :312 and both sweep tests).
  - M3: the name records `ppid` instead of `pid` → killed: 2 failed (:298, :312).
  - Survivors: 0.
- §9.4 cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`. `node scripts/check-plan.mjs` → exit 0, 531 tasks valid (1 warning, the stale tracker expected on a branch).
- R4: `touches` lists no regenerated artifact, so no generator was re-run.
- Rebase: onto `main` 749e7e02. The commits since the implementer's base are T-CHK-39, T-P4-13 and plan claims only. My full run above was on the rebased tree.
- Open: none.

### 2026-11-30T07:00Z · wf9-rev-T-PS-23 · done (main moved: T-P5-03c, T-P3-07)
- `--ff-only` failed: `main` moved to 9044b497. T-P5-03c touched `packages/drt` (`effect.ts`, `tsrunner.ts`, `effect.test.ts`). T-P3-07 added `packages/front/test/ownership-corpus.test.ts` and `fixtures/ownership/**`. I rebased onto 9044b497. The branch diff is still only this task file (`git diff --name-only main HEAD -- packages fixtures scripts` → 0 files). So the rebased tree's code is byte-identical to `main` HEAD, which each of those tasks' reviewers gated, and the new commits can affect nothing this task changed. I did not repeat the full run. §9's "same package" clause names the task's package, and this task changes no file in any package. Affected gates re-run instead:
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`
  - `node scripts/check-plan.mjs` → exit 0, 531 valid. 2 warnings: the stale tracker expected on a branch, and a V9 active overlap between T-P2-33 and T-P4-14, which is not this task.
  - `pnpm vitest run packages/front/test/specs-wiring.test.ts packages/front/test/ownership-corpus.test.ts packages/drt/test/effect.test.ts` → exit 0, 3 files, 178 passed (load `40.60 40.80 47.95`)
