---
id: T-PS-23
title: "specs-wiring SIGKILL test races the spec directory's owner.json under load (reads an empty file): wait for the owner file, not the directory"
phase: PS
lane: smt
status: review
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

> **Status:** `review` · **Size:** S · **Lane:** smt · **Priority:** normal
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
