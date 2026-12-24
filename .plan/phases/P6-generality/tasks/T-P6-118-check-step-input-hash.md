---
id: T-P6-118
title: "A slow check-step whose inputs did not change since a green run is not repeated"
phase: P6
lane: process
status: review
owner: wf138-impl-T-P6-118
claimed_at: 2026-12-24T02:09Z
size: M
priority: critical-path
depends_on: [T-P6-115]
human_gate: null
touches:
  - "scripts/run-check.mjs"
  - "scripts/lib/step-record.mjs"
  - "scripts/check-steps/README.md"
  - "scripts/check-steps/51-lake-tslean-tests.mjs"
  - "scripts/check-steps/71-census-freshness.mjs"
  - "scripts/check-steps/80-drt-pr.mjs"
  - "scripts/check-steps/81-lean-scenarios.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "scripts/check-steps/90-report-claims.mjs"
  - "tests/step-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-118 — A slow check-step whose inputs did not change since a green run is not repeated

> **Filed 2026-12-23 by the orchestrator** (second batch) after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
In a local full check, a slow deterministic check-step reuses its last green result when every input it reads is unchanged.

## Why
Measured from the agent logs of waves wf132 to wf136 (87 agents, 57.0 agent-hours; each call is counted once, by its main command): full checks 14.2 h, targeted tests 9.4 h, whole package suites 8.9 h, waits for load 6.4 h, other waits 6.8 h, thinking and writing 4.4 h.

The check-steps before vitest of wf136-train-4 took 1,383 s, on a loaded machine. The slowest: 51-lake-tslean-tests 466 s, 90-report-claims 157 s, 71-census-freshness 145 s, 88-census-generality-fresh 144 s, 80-drt-pr 75 s, 81-lean-scenarios 69 s, 89-generality-proofs 59 s. T-P6-98 changes one front-end source file; `lean/` is unchanged.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-TRK-02.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- `scripts/run-check.mjs`, `scripts/check-steps/README.md`, the seven steps above

## Instructions
1. A step opts in by exporting its complete inputs (files, directories, tool versions, environment). A step without the export always runs. Start with the seven steps above, and only where the inputs can be stated completely.
2. Record a green result under the hash of the inputs and of the step itself, outside the worktrees. A red or partial result is never recorded.
3. The run prints `REUSED <step> <hash> <recorded at>` and counts reused steps apart in its summary.
4. GitHub CI, `TSL_CHECK_PROFILE=local` and `TSL_CHECK_FRESH=1` run every step.
5. A step that builds something a later step needs still has to leave it built: check this for 51.

## Acceptance criteria
- [x] `npx vitest run tests/step-record.test.ts` → exit 0: reuse, and a run after a change of each kind of input (source, fixture, script, tool version, environment); no record of a red step
- [x] For each opted-in step, one hand-made fault in an input is still found by the step after a green record; the list is in the handoff
- [x] Wall time of the steps before and after, with the loads, in the handoff
- [x] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- An input left out hides a failure: derive the list from what the step really opens, for example with `strace -f -e trace=openat`.

## Out of scope
- Caching vitest results.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T04:22Z · wf138-impl-T-P6-118 · in-progress → review
- Did:
  - `scripts/lib/step-record.mjs` (new): the hash of a step's inputs, the records, the switch. A step opts in with `export const inputs` (files, directories and globs; optional paths; tools; values), or a function that returns it. Always hashed: the step's module, the library, the Node binary, the time zone, the variables that can reach a step. The hash is of content (and the executable bit), never of a time or a worktree path.
  - Anything unknown (a declared path that is missing, a tool that does not answer, a link to a directory, an unreadable file) → the step runs, nothing is recorded, the run says why. Only an explicit `0` is recorded, and only if the inputs hash the same after the run. A red run drops the record of the same inputs. Records: `${XDG_CACHE_HOME:-~/.cache}/tslean/check-steps`, with a checksum, used for seven days.
  - `run-check.mjs`: `REUSED <step> <hash> <recorded at>` in the full check, counted apart in the summary. GitHub CI, `TSL_CHECK_PROFILE=local` and `TSL_CHECK_FRESH=1` run every step. `--step` always runs what it names, and records it.
  - **Six steps opted in**: 51, 71-census-freshness, 80-drt-pr, 81, 88, 90. **Not 89**: its module is in the touches of T-P6-03b (claimed); filed as T-P6-123 (§6 step 3(c)).
- How the inputs were derived: `strace` is not installed, so a small `ptrace` tracer (open, stat, access, readlink, execve, in every child, the Go compiler included) ran each step; then every path of the repository and of qadi in the traces was compared with the declarations. Left over, on purpose: `.lake/build` (follows from the sources and the compiler), files only the runner or other step modules load, git's own reads in qadi, and lookups of the scenario libraries of step 81 (`lean/ScratchCorpus.lean` …), which do not exist here. Step 71 also hashes the exported bytes of the pinned qadi commit and where qadi's installed packages lead.
- **Step 51 leaves `TsLean.Tests` unbuilt when it is reused**: nothing reads it later. Checked by search, and by the full check below, which started with those build products deleted and had every later step green.
- Acceptance:
  - `npx vitest run tests/step-record.test.ts` → exit 0, 87 passed
  - A fault in an input after a green record; each time: green record reused → fault → the step runs and exits 1 → file restored → reused again:
    - 51: `example : (1 : Nat) = 2 := rfl` in `lean/TsLean/Tests/Result.lean`
    - 71: `"TSL-E213"` → `"TSL-E212"` in `packages/front/src/diagnostics.ts` (repeated after the last change of the step's inputs)
    - 80: `":"` → `";"` in `lean/TsLeanCorpus/Apps/PermissionKey.lean`
    - 81: an `"exit": 0` → `1` in `introspection-failure.scenario.json`
    - 88: the body of `std-semver` `equals.ts` replaced by an `eval`
    - 90: `&& !revoked` dropped in `fixtures/apps/spec-claims.ts`
  - Wall time, one `--step` run before the change (load 16 at the start, 59 at the highest sample, 15 at the end), against the reused steps of the full check:

    | Step | Before | Reused |
    |---|---|---|
    | 51 (its tests not built, as in a new worktree) | 455 s | under 1 s |
    | 71 | 149 s | about 1 s |
    | 80 | 71 s | under 1 s |
    | 81 | 72 s | under 1 s |
    | 88 | 58 s | under 1 s |
    | 90 | 67 s | under 1 s |
    | Sum | 872 s | a few seconds |

    In the full check (load 23.7 at the start) all steps before vitest took 174 s; the task cites 1,383 s for wf136-train-4.
  - `node scripts/check-plan.mjs` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → the line is left to the reviewer (§9 step 5). Mine, required by §7 exception (a): `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → **exit 1**: 91 of the 92 steps that ran ok, 6 reused, vitest red with 18,416 tests, the 3 known `evaluate-decision.differential` failures and 3 timing failures (Flakes).
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-lean-seam.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-118` → exit 0. No `packages/*` file is in the diff, so no package suite; every check-step ran or was reused in the full check.
- Tree: 886d4aeda62c7dd700768fbd3c66d99a95d814bc (c16e1ef4a); base 3416710caa3feb725af119f4c4dd0c719378f503
- Baseline-only: no (3 timing failures besides the baseline, green alone)
- Probes: mutation → killing test, all in `step-record.test.ts`; about 95 hand-applied, no survivor left:
  - hash: directory row, recursion, file content, name, executable bit, link text, link target; step name, step module, library; Node version, platform, architecture, binary; time zone; each variable prefix; variable values; tools; values; optional paths → the row of that name under "a change of one input runs the step"
  - each scheduling variable counted → "does not depend on the time of a file, or on how the check is scheduled"
  - each refusal removed (link to a directory, pipe, unknown field, no files, missing path, unknown, failing or silent tool) → its row under "an unknown input runs the step"
  - records: checksum unchecked, or without hash or time; no age limit, a future time; no sweep, sweep of all; no second hash; red recorded; red keeps the record; write failure thrown → "only a green run …" and "a record is used only as it was written"
  - switch: CI, local, FRESH, a typo, relative XDG → "the switch"
  - runner: `--step` reuses, full check does not, returned value or exit code unchecked, red step goes on, reused step runs too, not counted, silent note or reason → "run-check"
  - declarations: `effect`, `z3-solver`, `@typescript+*`, `tslib`, `async-mutex` or `packages/smt/src` left out → "what the declared code imports is declared"
  - First round survivors: file name, step name, library, Node, time zone (each got a test), and `status === 0 &&` before `returned === 0` (redundant, removed).
- Regenerated artifacts: unchanged. No §8.1 hub held.
- Flakes: (1) `packages/translate/test/expression-chain-depth.test.ts`, "the scrutinee is evaluated once …" and "a test that binds …": "Test timed out in 30000ms"; the file alone → exit 0, 20 passed. (2) `packages/front/test/scale-sweep.test.ts`, "10,000 interfaces …": time ratio 7.12, bound 6; alone → exit 0, 32 passed. 1-minute load 20.4 and 5-minute load 28.8 when the full check had ended (not sampled at the failures); 20.4 and 18.9 at the start of the reruns. T-P6-122 is filed for the second.
- Evidence: this entry; commits on `tsl/T-P6-118-check-step-input-hash`
- Deviations:
  - Two full checks ran. The first stopped red in step 71 because I was applying the fault of step 71 in the same worktree when the queue admitted it. My mistake, not a defect; the second ran on an untouched tree.
  - The step modules were not in `touches`. I first edited them in the worktree, then noticed and amended `touches` on `main` (92a11c409) before any commit on the branch. §6 step 3 asks for the amendment before the edit. The edit of 89 was reverted when the amendment showed that T-P6-03b holds it.
- Open:
  - A hand-edited `.olean` in a worktree is not an input: step 51 reused does not audit it. Steps 75 and 76 still replay the library modules that the corpus and the proofs import, from this worktree.
  - The tests check that declared code imports only declared code; they cannot see a new file that a step starts reading by path. That needs a new trace, or `TSL_CHECK_FRESH=1`; the seven-day limit bounds it.
- Next: review. The records of this branch are in the shared cache already, so the reviewer's full check reuses the six steps unless `TSL_CHECK_FRESH=1` is set.
