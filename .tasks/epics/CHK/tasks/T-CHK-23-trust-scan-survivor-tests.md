---
id: T-CHK-23
title: "Pin the trust scan's unknown-node behaviour: an any below a panicked node is recorded; the outcome-holder refusal is reached or removed"
phase: CHK
lane: front
status: done
owner: impl-T-CHK-23
claimed_at: 2026-10-11T05:48:12Z
size: S
priority: normal
depends_on: [T-CHK-20, T-CHK-12, T-PIPE-07, T-OUT-05, T-FLOW-11, T-CHK-16]
human_gate: null
touches:
  - "packages/front/test/empty-tuple.test.ts"
  - "packages/front/test/fixtures/empty-tuple/**"
  - "packages/front/src/extract.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.23]
fulfils: []
relates: [T-CHK-20]
---

# T-CHK-23 — kill the two T-CHK-20 mutation survivors

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-CHK-20 handoff, "Gaps to file" (a) and (b) (`[claude-filer21]`). T-CHK-20 is `done`.

## Goal
Both mutants the T-CHK-20 reviewer found surviving are killed by a named test, or the code they mutate is deleted as provably unreachable.

## Why
- **(a)** M4: not walking the children of an unknown (panicked) node in `scanAnyTypedValues` (`packages/front/src/trust.ts`) survives: no test asserts an `any` below an unanswered node is still recorded. Dropping the walk would silently lose an `any` assumption.
- **(b)** M6: dropping the extracted-outcome holders loop in `refuseUnanswered` (`packages/front/src/extract.ts`) survives. T-CHK-20 found no reachable input (shapes and types never panic; a class or shape holding a panicking value is already refused by the lowering).

## Findings addressed
- **C09.23** (new): the two survivors.

## Decision
- D-09 (the checker adapter contains a panic and refuses the one declaration). No new decision.

## Read first
- T-CHK-20's handoff (Did, Reproduction, Mutations), `packages/front/src/trust.ts` `scanAnyTypedValues`/`anyAssumptions`, `packages/front/src/extract.ts` `refuseUnanswered`, `packages/front/test/empty-tuple.test.ts` and `fixtures/empty-tuple/{return,body,scan-only}`.

## Deliverables
- **(a)** A fixture and test in `empty-tuple.test.ts`: an `any`-typed value whose span lies inside a node whose type query panics (the empty-tuple literal, e.g. an `any` argument or property inside the expression that holds the `[]`), asserting the `any` is still recorded as an assumption (id and span) alongside the unknown, and that the declaration is refused with TSL-E241. The mutation "do not walk children of an unknown node" must fail it.
- **(b)** Try to reach the extracted-outcome holder branch of `refuseUnanswered` with a real-TS fixture (a top-level outcome-holding declaration whose span contains an unknown but whose lowering does not refuse). If reached: a test killing the "drop the loop" mutant. If provably unreachable (argument recorded in a comment at the call site and in the handoff: which holder kinds exist, why each is refused earlier), delete the branch in `extract.ts` and leave the other holder loops and their tests untouched.

## Interface
Tests and fixtures; `extract.ts` changes only if (b) removes the dead branch.

## Instructions
1. Reproduce both survivors on a scratch copy (record that the T-CHK-20 tests pass under them).
2. Write the tests, or delete the branch; re-run both mutants: each must fail a named test (for deletion, the mutant no longer exists: say so).
3. Run the front tests that touch trust (`empty-tuple`, `effects-trust`) and the cheap gate.

## Tests replaced (deleted / moved)
- **New at the interface:** the (a) test and fixture; the (b) test if reachable. **Deleted:** none. **Kept unchanged:** the T-CHK-20 tests.

## Acceptance criteria
- [x] (a) mutation killed by a named test — `pnpm vitest run packages/front/test/empty-tuple.test.ts` passes; handoff table.
- [x] (b) killed, or the branch deleted with the unreachability argument — same command plus `pnpm vitest run packages/front/test/effects-trust.test.ts`.
- [x] Cheap gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs` exit 0.

## Pitfalls
- The lower-panic scan lists (BARE/UNREACHED) must stay consistent if a read moves.
- Do not weaken the T-CHK-20 behaviour (the whole program survives; the one declaration is refused).

## Out of scope
- T-TRK-16 (census cache write under `../qadi`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-12T03:20Z · impl-T-CHK-23 · in-progress → review
- **Branch** `tsl/T-CHK-23-trust-scan-survivor-tests`, rebased onto `main`; worktree `../tsl-T-CHK-23`. The first session committed the tests (`785bf180`) and left the handoff unwritten; this one re-ran the mutants and logged them.
- **Did:** `empty-tuple.test.ts` gains `extractFaulted` (a checker panic injected at the trust scan's first native read) and two tests with fixtures `empty-tuple/scan-any` and `scan-class`. (a) `scan-any`: the `any` spans recorded with no panic are exactly the ones recorded when a node's type query panics (the walk goes below the unknown), and the declaration is refused `TSL-E241`; the sibling `ok` stays extracted. (b) Reached, not deleted: every outcome of a statement carries the statement's span, so a class's extracted type outcome (`Held`) is held by an unknown that is the class statement itself, which no function or constant span contains; only the outcome-holders loop of `refuseUnanswered` refuses it. `extract.ts` is unchanged.
- **Acceptance:** `pnpm vitest run packages/front/test/empty-tuple.test.ts packages/front/test/effects-trust.test.ts` exit 0 (102 tests); cheap gate below.
- **Probes (2 mutants, both killed):** M4 (`return` after recording an unknown, so its children are not walked) fails `scan-any`; M6 (drop the extracted-outcome holders loop) fails `scan-class`. Survivors: none.
- **Regenerated artifacts:** unchanged (tests and fixtures only). Baseline-only: no.
- **Deviations:** none. **Open:** none. **Next:** reviewer.

### 2026-10-12T04:10Z · rev-T-CHK-23 (same session as the implementer, at the owner's instruction to run the whole pipeline) · review → done
- **Verdict: approved, with one reviewer fix.** No tracker edit on the branch (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing). Rebased onto `main` `e27727a6` (0 behind).
- **Diff read against Deliverables / Out of scope:** tests and fixtures only; `extract.ts` and `trust.ts` untouched. The `scan-any` fixture's `any` is `catch (e: any)` inside the first top-level statement, which is exactly the node the injected panic hits, so "the walk goes below an unknown" is what the test measures; `scan-class` shows the holder loop is reachable (a class statement's span is held by no function or constant).
- **Re-ran every acceptance command:** `empty-tuple` + `effects-trust` 102 tests exit 0; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` (518 tasks valid) exit 0.
- **Probes:** M4 and M6 re-run by the reviewer, both killed (the implementer's table is above).
- **Reviewer fix (outside the filed scope, §6.3, `touches` amended):** the first full `pnpm check` on this tree failed one test unrelated to the diff: `packages/cli/test/lean-toolchain.test.ts` "elaborate replaces the private temp directory…" counted `tsl-lean-*` directories in the `tmpdir()` that every spawning test process shares, so any concurrently elaborating Lean test made the count differ (the same failure hit T-CHK-25's two full runs; it passes alone). The test now runs the call under a `TMPDIR` of its own (restored in `finally`), so the only `tsl-lean-*` that can appear is this call's; it still fails when the toolchain stops removing its private directory (mutation: the `rmSync` of `toolchain.ts` removed, killed by name).
- **Regenerated artifacts:** unchanged (no generator input moved). **Open:** none. **Next:** merged.

### 2026-10-12T05:30Z · rev-T-CHK-23 · done (final gates)
- **Full `pnpm check` on the final tree (after the `TMPDIR` fix and its typecheck fix):** 10293 tests; the only failures are the 3 KNOWN-FAILURE evaluate-decision lines and 4 tests of `packages/cli/test/oracle-build.test.ts` (T-RUN-09's hung-lake probes: the fake `lake` writes its `pids` file after the test's fixed wait, `ENOENT … /pids`). **Flake record:** `oracle-build.test.ts` "the oracle build is bounded …" (3 tests) and "a lake that exits on SIGTERM leaves no child behind …"; the file passes alone (20/20, run on this tree right after); load average 110 at the time (another project's `rustc` builds saturated the machine; the vitest step took 1251 s instead of the usual ~6 min). No code of this task is involved. The earlier `lean-toolchain` failure no longer occurs (fixed above). Cheap gate: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` exit 0.
