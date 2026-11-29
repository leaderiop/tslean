---
id: T-TRK-36
title: "The oracle late-answer verdict (T-TRK-03) does not race a 20 s wall clock: sumUpTo(+Inf) answers a model failure after about 16 s of CPU, so the test fails on an idle machine and passes only when the machine is slow"
phase: TRK
lane: translate
status: done
owner: wf3-impl-T-TRK-36
claimed_at: "2026-11-29T13:27:03Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/oracle.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T36]
fulfils: []
relates: [T-TRK-03, T-P0-52, T-P4-02]
---

# T-TRK-36 — The oracle late-answer verdict is not a wall-clock race

> **Filed 2026-11-29 under PROTOCOL §6 step 5** by the plan-hygiene agent (`[wf2-hygiene]`) from a diagnosis on `main` @ 51e200c2 in a detached worktree. **Checked first:** no open `.tasks` or `.plan` task touches `packages/translate/test/oracle.test.ts` (V8/V10: no edge needed); T-TRK-03 (done) introduced the verdict and is not reopened. T-TRK-EXIT depends on this task.

## Goal
`packages/translate/test/oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)" gives the same verdict on an idle machine and on a loaded one: it fails on a late **value** answer (a disagreement) and never on how fast the machine computes a request whose model outcome is a classified failure.

## Why
The test fails on `main` (51e200c2) when `oracle.test.ts` runs on its own:
`the oracle answered a request that Node diverged on, after the first 5000 ms: {"fn":"v:packages/translate/test/fixtures/oracle/input.ts#sumUpTo","args":["+Inf"]} -> {"fail":"unsafeNumber"}`.

Diagnosis (evidence below):
- `sumUpTo(+Inf)` (`packages/translate/test/fixtures/oracle/input.ts:59`, `for (let i = 0; i < n; i++) s += i`) diverges in Node (`i++` stops changing at 2^53), but **not** in the model: the Lean model stops with `{"fail":"unsafeNumber"}` once `s` leaves the safe integers, after about 1.34e8 iterations (`k(k-1)/2 > 2^53`). That is a terminating computation, not a divergence.
- The compiled probe (`.lake/build/bin/probe`, built by the test's `beforeAll`) answers that request after **16.3 s and 16.1 s wall, 16.2 s and 16.0 s user** when run directly (`echo '{"fn":"v:packages/translate/test/fixtures/oracle/input.ts#sumUpTo","args":["+Inf"]}' | ./.lake/build/bin/probe`, load average 20 to 22 on 32 cores). The time is CPU-bound (user ≈ wall).
- The T-P0-52 case of the same file sends that request with `expectTimeout` (Node timed out); `askBudgeted` gives up after `FIRST_BUDGET_MS = 5000`, keeps the busy process watched until `RETRY_BUDGET_MS = 20000`, and `settleDivergent` fails on **any** line the watched process prints. 16 s < 20 s, so on any machine that gives the probe a core the answer lands inside the window and the test fails. It passes only when the probe is slowed past 20 s wall (a loaded full `pnpm check`), which is why it was green when T-TRK-03 was reviewed (the high-load period) and once in a full check since: the test's pass condition is inverted with respect to load.
- **Not a regression, not this machine's environment.** No commit since T-TRK-03 (eefa7c09, 2026-10-11) changed the fixture, the oracle runtime or the test's budgets (`git log` of `packages/translate/test/oracle.test.ts`, `packages/translate/test/fixtures/oracle`, `lean/TsLean/`, `lean-toolchain`: last relevant changes 2026-10-10 to 10-12, none to loop or number semantics); `lean-toolchain` is `leanprover/lean4:4.34.0` since 2026-09-23 and the freshly installed elan toolchain is that same release (`lean --version`: 4.34.0, commit 293d5d0c), so the re-install and the copied `.lake` cannot change the probe's speed. The model's answer is the correct, classified outcome (`outside:fail:unsafeNumber`, never a wrong value); only the test's premise ("a Node-divergent request never answers within 20 s") is false for this request.
- Reproduced: `pnpm vitest run packages/translate/test/oracle.test.ts` alone in a detached worktree of `main`, twice (1 failed, 12 passed each time; the verdict test 14.2 s and 14.1 s; load average 7.3 at start, 17 to 21 during), plus the two direct probe timings above.

## Findings addressed
- T36 (new): closed in full.

## Decision
- D-01: a bound is on a hang, never a way to hide a wrong result, and no assertion reads the clock to decide correctness. A late `ok`/`throw` answer to a Node-divergent request is still a disagreement and must still fail.

## Read first
- `packages/translate/test/oracle.test.ts`: `FIRST_BUDGET_MS`/`RETRY_BUDGET_MS` (:41-42), `Watched`/`settleDivergent` (:63-83), `Oracle.askBudgeted` (:132-160), the T-P0-52 case (:659-692, the `sumUpTo` `+Inf` input), the verdict test (:695-697).
- `packages/translate/test/fixtures/oracle/input.ts:59` (`sumUpTo`).
- T-TRK-03's task file and handoff (why a Node-divergent request keeps the 20 s window).

## Deliverables
1. `packages/translate/test/oracle.test.ts` only. One of (the implementer picks and justifies it in the handoff):
   - (a) `settleDivergent` classifies the late line: a `fail` outcome (the model's own classified failure, the `outside:fail:*` verdicts T-P0-52 already accepts) is recorded and logged, not a disagreement; an `ok` or `throw` line stays a failure. Optionally assert the late `fail` reason for `sumUpTo(+Inf)` is `unsafeNumber`, so a different late failure is visible.
   - (b) the T-P0-52 case asks `sumUpTo(+Inf)` (and any other input whose model run terminates in a classified failure after `FIRST_BUDGET_MS`) with a budget long enough to receive the answer and asserts `{"fail":"unsafeNumber"}` against Node's timeout as an `outside:fail` verdict, so it never enters `watched`.
   Neither raises `RETRY_BUDGET_MS` to dodge the race: a larger window only moves the inversion.

## Instructions
1. Reproduce on `main` in a worktree: run the file alone 2 times; time the probe directly as in *Why*.
2. Implement (a) or (b). Do not change the fixture or the Lean runtime.
3. Mutation: make the probe answer a late `{"ok": ...}` for a watched request (e.g. temporarily send a request that answers a value after 6 s as `expectTimeout`) and show the verdict test still fails; restore.

## Tests replaced (deleted / moved)
- **New at the interface:** none; the existing verdict test is made load-independent.
- **Deleted:** none.
- **Kept unchanged (regression guards):** every other case of `oracle.test.ts`.

## Acceptance criteria
- [x] `pnpm vitest run packages/translate/test/oracle.test.ts` alone → exit 0, three runs, load average recorded.
- [x] The same file inside a full `pnpm check` → no failure of this file.
- [x] A late `ok`/`throw` answer to a Node-divergent request still fails the verdict test (mutation recorded in the handoff).
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- Raising `RETRY_BUDGET_MS` above the probe's 16 s makes the test slower and still fails on a fast machine for the same reason; it is not a fix.
- The 16 s is CPU time of a native probe: under load it grows, which is exactly why the test passed in loaded runs.

## Out of scope
- The 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline, T3).
- Making the model reach `unsafeNumber` faster (Lean runtime).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T14:05Z · wf3-impl-T-TRK-36 · in-progress → review
- Did: option (a) of Deliverable 1, in `packages/translate/test/oracle.test.ts` only. `settleDivergent` parses each late line with the file's own `leanOutcome`; a late line is accepted only when it is a `fail` AND the request is listed in the new `LATE_FAILS` map with that exact reason (today one row: `sumUpTo(+Inf)` -> `unsafeNumber`). Accepted lines are logged (`T-TRK-36 late classified failures (accepted): ...`); everything else (a late `ok`, a late `throw`, an unlisted request's `fail`, a listed request's other reason, an unparseable line, which makes `JSON.parse` throw) still fails the verdict test. Budgets (`FIRST_BUDGET_MS`/`RETRY_BUDGET_MS`), the fixture and the Lean runtime are unchanged; the test title is kept (other task files cite it).
- Why (a) over (b): (b) would make the T-P0-52 loop wait ~16 s+ (load-dependent) for `sumUpTo(+Inf)` on the main oracle, adding wall time and a new load-sensitive budget to that case; (a) keeps the request watched in parallel and makes both outcomes ("no answer by 20 s" under load, "`unsafeNumber`" on an idle machine) pass, while the explicit reason list makes a different late failure visible (the optional assertion of the Deliverable).
- Reproduce on main (Instructions 1), worktree at c3c096a7 before the change: `pnpm vitest run packages/translate/test/oracle.test.ts` alone, twice -> exit 1 both, 1 failed / 12 passed, `... sumUpTo","args":["+Inf"]} -> {"fail":"unsafeNumber"}` (verdict test 14.3 s; loadavg 3.96 -> 7.30, then 7.07). Direct probe timing (binary copied from the test's build): `echo '{"fn":"...#sumUpTo","args":["+Inf"]}' | probe` -> `{"fail":"unsafeNumber"}`, 16.53 s wall, 16.41 s user (loadavg 12.88).
- Acceptance:
  - `pnpm vitest run packages/translate/test/oracle.test.ts` alone, three runs -> exit 0, 13 passed each (loadavg at start/end: 7.41/12.88, 14.88/12.33, 14.80/19.14)
  - full `pnpm check` in the worktree (detached; loadavg 18-22) -> oracle.test.ts: all passed, and the verdict test logged `T-TRK-36 late classified failures (accepted): {"fn":"v:packages/translate/test/fixtures/oracle/input.ts#sumUpTo","args":["+Inf"]} -> {"fail":"unsafeNumber"}` (the accepted path ran). Totals: 4 failed / 10446 passed; 3 = the KNOWN-FAILURE `evaluate-decision.differential` tests, 1 = `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored: the adapter escalates to SIGKILL)" (timing; not in this diff) -> re-run alone: `pnpm vitest run packages/cli/test/oracle-build.test.ts` -> exit 0, 20 passed (loadavg 17.95 -> 16.92). baseline-only: yes (after the §11.10 re-run of the one load flake); the reviewer's §9 run decides.
  - mutation (Instructions 3), one run, then `git checkout --` of the file: (i) in the verdict test, `askBudgeted({ fn: key("sumUpTo"), args: [{ int: "60000000" }] }, true)` (a request that answers a VALUE after ~7 s, sent as Node-divergent), (ii) `LATE_FAILS` reason `unsafeNumber` -> `nonIntegral` -> exit 1, verdict test fails with `... sumUpTo","args":["+Inf"]} -> {"fail":"unsafeNumber"}; ... sumUpTo","args":[{"int":"60000000"}]} -> {"ok":{"int":"1799999970000000"}}`: both mutants killed. A late `throw` takes the same rejecting branch as `ok` (anything not a listed `fail`).
  - `node scripts/check-plan.mjs` -> exit 0 (`521 tasks valid`; 2 warnings: the trackers are stale on the branch by design)
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> `front hygiene: ok`
  - no generator output can change (test file only); `git diff --stat main...HEAD` -> `packages/translate/test/oracle.test.ts` and this task file only; no tracker edits on the branch.
- Open: none. Note for the reviewer: `cp -a .lake ./.lake` into a fresh worktree that already has a tracked `.lake/` creates `.lake/.lake` (removed here, untracked); copy with `cp -a --reflink=auto <primary>/.lake/. ./.lake/` instead.

### 2026-11-29T15:40Z · wf3-rev-T-TRK-36 · review → done
- Reviewed (§9) from the task worktree, independently of the implementer's log. Diff vs Deliverables: option (a), `packages/translate/test/oracle.test.ts` only; budgets, fixture and Lean runtime unchanged (Pitfalls respected; `RETRY_BUDGET_MS` still 20000). A late `ok`/`throw` or an unlisted/other-reason `fail` is still rejected (D-01). §7: `git diff --stat main...HEAD` -> the test file and this task file only; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` -> empty. No deviation; the choice of (a) over (b) is justified (no new load-sensitive wait in T-P0-52). Note: an unparseable late line fails via `JSON.parse`'s SyntaxError rather than the disagreement message; still a failure, acceptable.
- Acceptance re-run:
  - `pnpm vitest run packages/translate/test/oracle.test.ts` alone, three runs -> exit 0, 13 passed each (loadavg start/end 17.02/14.55, 14.55/16.24, 16.24/17.78). Under this load the probe did not answer within 20 s, so the accepted path was exercised separately (P1/P2 below) and in the full run.
  - full `pnpm check` on the rebased tree (onto main 45e7b294; detached) -> exit 0, `run-check: all steps passed`; Tests 3 failed / 10447 passed, the 3 = KNOWN-FAILURE `evaluate-decision.differential`; `oracle.test.ts` 13 passed, and the verdict test logged `T-TRK-36 late classified failures (accepted): ...sumUpTo","args":["+Inf"]} -> {"fail":"unsafeNumber"}` (the accepted path ran). **baseline-only: yes.**
  - `node scripts/check-plan.mjs` -> exit 0 (521 tasks valid; 2 stale-tracker warnings, by design on a branch).
- Mutations (reviewer's own, each run with `-t 'T-P0-52|T-TRK-03'`, file restored by `git checkout --` after each; P1 base widens `RETRY_BUDGET_MS` to 60000 so the late `unsafeNumber` always lands):
  - P1 widened window, implementation as is -> exit 0 (late `fail:unsafeNumber` accepted; the fix's purpose on an idle machine).
  - P2 = P1 + filter replaced by `return false` (main's behaviour) -> exit 1 with `...sumUpTo","args":["+Inf"]} -> {"fail":"unsafeNumber"}`: killed (proves the late answer arrived in P1).
  - P3 = P1 + `sumUpTo({int:"60000000"})` sent as Node-divergent AND listed in `LATE_FAILS` -> exit 1, `... -> {"ok":{"int":"1799999970000000"}}` rejected while `+Inf` accepted: a late value fails even for a listed request. Killed.
  - P5 = P1 + `LATE_FAILS` key changed to `["-Inf"]` -> exit 1 (unlisted request's late `fail` rejected). Killed.
  - Equivalent: dropping `outcome.k === "fail" &&` (a non-`fail` outcome has no `reason`, so the reason comparison already rejects it). Survivors: none.
- Cheap gates: `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> `front hygiene: ok`; no generator output can change (test file only; R4 n/a, no regenerated artifact listed).
- Outcome: approved; merged with `--ff-only` by the reviewer from the primary checkout.
- Re-checks after rebase (§9 "if main moved"): main moved twice after the first full run. (1) Onto 6c6a849a (T-CLAIM-10 merged, touches `packages/translate`, the same package): full `pnpm check` re-run on that tree -> exit 0, `run-check: all steps passed`, Tests 3 failed / 10455 passed, the 3 = KNOWN-FAILURE `evaluate-decision.differential`; `oracle.test.ts` 13 passed with the accepted `unsafeNumber` log line; baseline-only: yes. (2) Onto 8ded1f5f (T-BLT-26 merged, `packages/tsir` only): `pnpm typecheck:packages` -> exit 0; `pnpm vitest run packages/tsir` -> 25 files, 1787 passed; `pnpm vitest run packages/translate/test/oracle.test.ts` -> 13 passed; `node scripts/check-plan.mjs` -> exit 0 (loadavg 9.58).
- (3) Onto 6a266c88 (T-CHK-29 merged, `packages/front` only): `pnpm typecheck:packages` -> exit 0; `pnpm vitest run packages/front` -> 84 files, 5702 passed; `node scripts/check-front-hygiene.mjs` -> ok; `node scripts/check-plan.mjs` -> exit 0 (loadavg 22.67).
