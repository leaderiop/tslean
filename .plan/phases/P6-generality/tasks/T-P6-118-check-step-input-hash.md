---
id: T-P6-118
title: "A slow check-step whose inputs did not change since a green run is not repeated"
phase: P6
lane: process
status: done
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
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

### 2026-12-24T05:05Z · wf138-rev-T-P6-118 · review → in-progress (changes requested)
- Did: §9 steps 1 to 4. No rebase needed (`main` is 3416710ca, the base). Full check not run: §9 step 5 is for an approval. When approved, this task merges solo (§7 exception (a), `scripts/**`).
- **Findings** (1 to 3 block):
  - [x] **1. A green record of step 71 hides a red run: `EL_PARSER` is read and not hashed.** `scripts/tsl-census.mjs` imports `src/extract.ts`, and `src/parseTree.ts:211` reads `process.env.EL_PARSER`; neither `ENVIRONMENT` nor the step's `values` has it. Reproduced: after a green record, `openRecord` gives the same hash and `reused` with `EL_PARSER` unset and `=go`; `EL_PARSER=go TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 1 ("qadi.json is stale", legacy comparison). The red run also dropped the good record, as both have one hash. Under `=go` the step runs `tools/tsgoparse/tsgoparse` too, which is not declared: the simplest fix is that `inputs` of 71 throws when `EL_PARSER` is set (it runs, nothing is recorded). Add a test for it, and one that finds the next case: every `process.env.X` read in the declared code of a step is matched by `ENVIRONMENT` or is on a short list with a reason (`HOME` and `PATH` are answered by the tool, …).
  - [x] **2. An input can be deleted from a step's declaration and no test fails.** The import test sees code only. Survivors, each a one-line deletion: 71 `archive`, `installed`, qadi's `effect`, `COMMITTED`; 80 the pin, `lean/TsLeanCorpus`, `tools: ["lean"]`; 88 `fixtures/generality`; 90 `proof/TsLeanProofs`; `lean/TsLean` in `TSLEAN_FILES` (51). This is the pitfall of the task ("an input left out hides a failure"), and the handoff's "no survivor left" does not name it. Add one table: per step, the data paths, tools and values it must cover, checked against its `inputs`.
  - [x] **3. Two behaviours of the library and runner have no test.** (a) `run-check.mjs`: `if (status === 0) record.settle(…)` survives, so nothing shows that a red `--step` or `TSL_CHECK_FRESH=1` run drops the earlier green record (README: "A red run drops the record of the same inputs"); only the unit test of `settle(false)` exists. (b) `step-record.mjs`: hashing an existing `optional` path as `present`, without its content, survives; the test covers only its appearance.
  - [x] 4. Small, same edit: the `REUSED` lines in the `STEP-SUMMARY` can be removed unseen (the regex also matches the line printed at the step); `TSL_LAKE` can be added to `SCHEDULING` unseen (add it to the variable rows).
- Acceptance:
  - `npx vitest run tests/step-record.test.ts` → exit 0, 87 passed
  - Faults: one appended line in an input of 51, 80 (three inputs), 81, 88 and 90 (two inputs), each: reused → not reused → restored → reused. Checked on the lookup only, the steps were not rerun on the faults. 71: see finding 1.
  - Each of the six run with `--step` → exit 0: 71 125 s, 80 39 s, 81 50 s, 88 113 s, 90 95 s, 51 508 s (load 32 to 55). The gain is real.
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-118` → exit 0; tracker diff empty
  - `TSL_CHECK_PROFILE=ci pnpm check` → not run
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-lean-seam` → exit 0; `npx vitest run tests/vitest-projects.test.ts tests/run-check.test.ts tests/run-check-known-failures.test.ts` → exit 0, 65 passed
- File inputs, checked apart from the implementer's trace: `inotifywait` on every directory of the worktree (`.lake`, `.tmp` left out) during each step. Every file opened is declared, or is loaded by the runner and the other step modules, or is the run's own temporary file. It does not see lookups of absent files, or files outside the worktree. Only step 51 leaves new files in `.lake`.
- Probes: 25 hand-applied, 7 killed, 18 survived: 10 in finding 2, 2 in finding 3, 2 in finding 4; 4 accepted as equivalent or unreachable (the step name in the checksum, already in the hash; `GITHUB_ACTIONS` compared with `"true"`, since `recordDirectory` answers first; the executable bit of the owner only; the summary guard for a run with no timed step).
- Regenerated artifacts: unchanged. Flakes: none.
- Deviations: 1 (late `touches` amendment) accepted, `main` had it before the first commit; 2 (two full checks) accepted, the first was the implementer's own fault edit; 3 (step 89 left out, T-P6-123) accepted, T-P6-03b holds the file; 4 (ptrace instead of strace) accepted, confirmed by the check above.
- Next: the record of step 71 was dropped by the probe of finding 1; the next green run writes it again. A changed `step-record.mjs` invalidates all records anyway.

### 2026-12-24T05:28Z · wf138-impl-T-P6-118 · in-progress → review
- Did (the four findings of the review above):
  - **1.** `inputs` of step 71 throws when `EL_PARSER` is set: the step runs, nothing is recorded, and a red run under it no longer drops the good record. New test per step: every variable that its declared code reads (`env.X`, `env["X"]`, `env[CONSTANT]`) changes the hash, is refused by the step, or is on the list `ANSWERED` with a reason (`HOME`, `PATH`). A read whose name the test cannot resolve fails it.
  - **2.** One table, `REQUIRED` in `tests/step-record.test.ts`: per step the paths, the optional paths, the tools and the values it must cover, checked against its `inputs`. For step 71 the test makes a small qadi checkout, so this part also runs where there is no `../qadi`; a second test changes the exported content and where qadi's `effect` leads.
  - **3.** (a) A red `--step` run and a red `TSL_CHECK_FRESH=1` run drop the earlier green record: tested through the real runner. (b) The content of an existing optional file: tested.
  - **4.** The `REUSED` line is checked at the step and in the `STEP-SUMMARY` separately. `TSL_LAKE` has its own test (another Lean with the same version text), because the shared rows would make the tool unknown.
  - `scripts/check-steps/README.md`: what to do with a variable outside the list, and to add a new step to the table.
- Acceptance:
  - `npx vitest run tests/step-record.test.ts tests/vitest-projects.test.ts tests/run-check.test.ts tests/run-check-known-failures.test.ts` → exit 0, 173 passed (108 in `step-record.test.ts`)
  - Finding 1 on the real step: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0, 101 s; then `openRecord` answers `reused` with `EL_PARSER` unset, and `reused: null`, note "EL_PARSER is set" with `EL_PARSER=go`
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-118` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → not run on this tree, deferred to §9 step 5 (Deviations)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-lean-seam.mjs` → exit 0. No `packages/*` file in the diff.
- Tree: code at 9fcffa69c (tree 56ca837bb); base 3416710ca
- Baseline-only: not applicable, no full check on this tree
- Probes: 119 hand-applied by a script, 118 killed, 1 survivor:
  - each entry of `files`, `optional` and `tools` of the six steps, and each entry of the shared lists in `step-record.mjs`, deleted one at a time → "declares every path, tool and value it must cover", or "what the declared code imports is declared"
  - 71: `effect`, `archive`, `installed` left out, an empty archive hash, `installed` without `packages/core` → the table, or "the census step states the exported content of qadi …"
  - 71: the `EL_PARSER` refusal removed, or only for `go` → "the census step throws … when EL_PARSER is set"
  - `TSL_` or `QADI` taken out of `ENVIRONMENT` → "every variable its declared code reads …"
  - `if (status === 0) record.settle(…)` → "a red run with … drops the green record"; `REUSED` line removed at the step, or in the summary → "the full check reuses a green step …"; optional file recorded as present → "the content of an optional file that exists"; `TSL_LAKE` in `SCHEDULING` → "the variable TSL_LAKE …"
  - Survivor, equivalent: `archive` replaced by the commit id. The id already determines the exported bytes.
- Regenerated artifacts: unchanged. No §8.1 hub held.
- Flakes: none (1-minute load 28 to 43 during these runs)
- Evidence: this entry; commit 9fcffa69c
- Deviations:
  - No full check on this tree, although the diff touches `scripts/**` (§7 exception (a)): the two that §7 allows were used in the first round. Since then the code changed by one refusal in step 71 and by comments. This task merges solo, so the reviewer's §9 step 5 run is the full gate.
- Open:
  - The variable test reads the code of this repository only. Installed packages and the native TypeScript compiler are covered by `ENVIRONMENT` as far as its prefixes go.
- Next: review. `step-record.mjs` changed, so the earlier records are void: the next full check runs the steps, except 71, which is recorded for this tree.

### 2026-12-24T09:02Z · wf138-rev-T-P6-118 · review → done (approved, `train: solo`)
- Did: §9 steps 1 to 5 on the new diff. The four findings of the first review are closed. Rebased onto `main` c83906287 (T-P6-116 had merged; no conflict). Merged solo: §7 exception (a), `scripts/**`.
- Acceptance:
  - `npx vitest run tests/step-record.test.ts tests/vitest-projects.test.ts tests/run-check.test.ts tests/run-check-known-failures.test.ts` → exit 0, 173 passed
  - Faults, this time with the real steps run on them. For each step: record reused → fault → not reused, and `--step` exits 1 → restored → reused:
    - 80: `"Neq"` → `"Nex"` in `lean/TsLeanCorpus/Apps/PredicateTree.lean`
    - 81: another `"exit"` in `broken-proof.scenario.json`
    - 90: a false `example` in `proof/TsLeanProofs/DecisionFold.lean`
    - 88: an `eval` in `std-semver` `less_than.ts`
    - 71: `"TSL-E121"` → `"TSL-E122"` in `packages/front/src/types/classes.ts`
    - 51: a false `example` in `lean/TsLean/Tests/Array.lean`
    - A first fault for 71, the same edit in `lower/module.ts`, was not reused either, but the step exits 0 on it: qadi does not reach that code.
  - Finding 1 on the real step 71: reused with `EL_PARSER` unset; `reused: null`, "EL_PARSER is set" with `go` and with the empty string
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-118` → exit 0; tracker diff empty
  - `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` on the rebased tree 8c33db7d0 → exit 1 in vitest only: 18,505 tests, the 3 known `evaluate-decision.differential` failures and 5 load flakes (below). Every other step ok: 51, 80, 81, 88 and 90 ran (138 s, 28 s, 96 s, 161 s, 74 s); 71 was reused from the implementer's record, so I ran it myself: `--step 71-census-freshness` → exit 0, 180 s. The acceptance line is ticked on the §7 meaning of green.
- Cheap gates on the rebased tree: `pnpm typecheck:packages`, `check-front-hygiene`, `check-lean-seam` → exit 0
- Baseline-only: yes, with the 5 load flakes recorded here
- Probes: 39 hand-applied, 39 killed: the survivors of the first review again (findings 1 to 4), and new ones in the `EL_PARSER` refusal, the qadi values, the declarations of all six steps, `settle`, the summary, and the list `ANSWERED` of the test. In the first run the mutant "88 without `fixtures/generality`" was reported by an unrelated test at load 67; alone again, the table test kills it.
- Regenerated artifacts: none listed, unchanged. No §8.1 hub held.
- Flakes, in the full check (1-minute load 23.6 at its start, 30 to 38 when sampled during vitest); each file alone → exit 0 (load 26 to 34). None imports a file of this diff:
  - 30 s timeouts: `tests/stryker-coverage-copy.test.ts` "the parent receives the coverage …"; `packages/front/test/instance-id-schema.test.ts` "the extracted program decodes …"; `packages/front/test/origin.test.ts` "discovers and combines second area modules …"; `packages/front/test/overload-implementations.test.ts` "the advice for an inferred result holds …"
  - `packages/drt/test/tsrunner.test.ts` "a worker killed from outside while a call runs …": 5 s call timeout first
  - Outside the full check, one run of `tests/step-record.test.ts` at a load near 139 had timeouts too (each test there hashes the whole Node binary). In the full check the file passed, 108 tests in 91 s.
- Deviation (no full check on the implementer's last tree) accepted: §7 allows two, and this review ran the gate.
