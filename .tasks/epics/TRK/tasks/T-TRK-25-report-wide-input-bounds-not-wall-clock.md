---
id: T-TRK-25
title: "The report wide-input tests (F6 seeded sweep and recorded()) prove boundedness by operation count or a same-process ratio, not by absolute wall-clock bounds, and still fail on a quadratic or unbounded walk"
phase: TRK
lane: evidence
status: done
owner: impl-T-TRK-25
claimed_at: 2026-10-07T13:27Z
size: S
priority: normal
depends_on: [T-TRK-06, T-RUN-05]
human_gate: null
touches:
  - "packages/cli/test/report.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T25]
fulfils: []
relates: [T-TRK-22, T-TRK-23, T-TRK-24, T-CLAIM-05, T-CLAIM-08]
---

# T-TRK-25 — Boundedness of the report's wide-input tests without wall-clock bounds

> **Filed 2026-10-07 under PROTOCOL §6.5**, a sibling of T-TRK-22 and T-TRK-24 (other files, same class: a bound on the machine, not on the code). **Checked first:** T-TRK-22 covers only `packages/smt/test/replay-inputs.test.ts`, T-TRK-24 only `packages/drt/test/tsrunner.test.ts`, T-TRK-23 (done) only `probe.test.ts`, T-TRK-06 (done) only the `gherkin` vitest timeouts; no TRK task touches `packages/cli/test/report.test.ts`, so this is a new task, not an amendment. **Open tasks touching that file:** T-CLAIM-09 and T-CLAIM-10 (CLAIM). T-CLAIM-09 gets `depends_on: [T-TRK-25]` in the filing commit (T-CLAIM-10 already depends on T-CLAIM-09, so the three are ordered, V8); T-CLAIM-05 and T-CLAIM-08 (done) are the authors of the tests. `depends_on: [T-RUN-05]` is kept only as an order against the done task; drop it at claim time if `check-plan` is valid without it.

## Goal
`pnpm vitest run packages/cli/test/report.test.ts` passes at a 1-minute load average of 200 or more, and the F6 wide-input tests still fail when the code under test walks a wide document in quadratic time or does not stop at its bound.

## Why
Two assertions in the F6 group compare elapsed wall-clock time against absolute limits:
- `packages/cli/test/report.test.ts:640`, "seeded wide sweep: 150k-300k elements at every array path ...": `expect(Date.now() - t0, ...).toBeLessThan(10_000)` over about 40 wide mutations.
- `packages/cli/test/report.test.ts:648`, "recorded() is bounded: a 1,000,000-key object is named in a short text, quickly ...": `expect(Date.now() - t0).toBeLessThan(500)`.

Observed failing only under machine load, passing alone (56 passed): "40 wide mutations: expected 18156 to be less than 10000", 12.9 s for the same bound, and 756 to 1080 ms against 500 ms, at load 120 to 300. They flake the full `pnpm check` gate and have already blocked or delayed the merges of T-BLT-09, T-OUT-03 and T-RUN-05 (T-RUN-05 handoff, Review and Gaps). The regression they exist to catch is real (C08.8 family: `recorded` walking a 1,000,000-key value instead of stopping at `MAX_RECORDED_CHARS`; the combiner and the gate being quadratic in array width, T-CLAIM-05 R-wide findings), so the fix is to measure the quantity that regresses (work), not the machine.

## Findings addressed
- T25 (new): closed in full (both assertions).

## Decision
- D-01: a bound is on a hang, never a way to hide a wrong result (T-TRK-02's pitfall, restated by T-TRK-22 and T-TRK-24). No new decision.

## Read first
- `packages/cli/test/report.test.ts` F6 group (about :470-660: `kinds`, `set`, `WIDE`, the sweep at :610-640, the `recorded()` test at :643), `packages/cli/src/claims.ts` (`recorded` at :391, `RecordedStop`, `MAX_RECORDED_CHARS`, `MAX_DOCUMENT_ARRAY`, `combineClaims`, `claimInvariants`), `scripts/check-report-claims.mjs` (`checkClaims`).
- T-TRK-22 / T-TRK-24 (event-driven or scaled fixes over window widening); T-RUN-05 handoff, Review and Gaps (the three failure readings).

## Deliverables
- `packages/cli/test/report.test.ts`: remove both absolute `Date.now()` bounds. Replace each with a check that cannot move with machine load, chosen per test from, in order of preference:
  1. an **operation count**: wrap the wide value in a counting `Proxy` (or a counting getter) and assert the number of element or key reads is at most a stated constant (for `recorded` of the 1,000,000-key object: reads bounded by `MAX_RECORDED_CHARS`, not by the key count; for the sweep: reads per wide array bounded by `MAX_DOCUMENT_ARRAY` plus a small constant, or no more than a constant multiple of the width), or
  2. a **same-process ratio**: time the same operation on width N and on 4N (or against a trivial baseline walk of the same value in the same process, taking the median of 3 to 5 runs after one warm-up) and assert the ratio is below a bound well under the quadratic ratio and well above linear noise (state the numbers and why in a comment), or
  3. only if neither fits a case: a bound scaled by a calibration loop run at the start of the test (a fixed amount of busy work timed in the same process, the limit being a stated multiple of it) and never below the old absolute value.
  A bare widening of 10_000 or 500 is not accepted: it moves the flake to a higher load.
- The functional assertions stay as they are (`n > 20`, text length at most `MAX_RECORDED_CHARS` plus the marker, ends with the truncation marker, the unchanged short-value cases, the gate's `...[truncated]` check).
- The handoff lists each assertion changed, the chosen technique and the constants with their justification, and the idle and loaded measurements.

## Interface
Test-only; no `packages/cli/src` and no `scripts/` change (if a counting hook needs a source seam, stop and amend under PROTOCOL §6.3 instead of adding one; a test-only seam is forbidden by the `test-seam` hygiene rule).

## Instructions
1. Run `pnpm vitest run packages/cli/test/report.test.ts` 3 times at idle; record `uptime` and the elapsed time of the two assertions (temporarily log them, do not commit the log).
2. Apply the change; run the file 5 times at idle.
3. **Mutation (must fail the matching test; revert after each):** (a) in `claims.ts` `recorded`, remove the early stop (`put` never throws `RecordedStop`) so the walk covers all 1,000,000 keys; (b) make a combiner or gate pass over a wide array quadratic (for example call `arr.indexOf(x)` or `includes` per element, or re-walk the array per element) at the width the sweep uses. Each mutation must turn the affected test red under the new check, at idle. Cite the failing test names and messages. If a mutation passes, the check is too loose: tighten it.
4. **Load run:** induce load with busy-loop children YOU start (for example `node -e 'for(;;);'`, a few per core, until the 1-minute load average is at least 100 if the machine allows; kill them by pid, never `pkill`, never by pattern) and run the file 3 times; all must pass with the new checks. Re-run the two mutations once under load and show they still fail.

## Tests replaced (deleted / moved)
- **New:** none (the two cases are rewritten in place). **Deleted:** none. **Kept:** every other case of the file and every functional assertion of the two cases, unchanged.

## Acceptance criteria
- [x] `pnpm vitest run packages/cli/test/report.test.ts` exit 0 at idle, 5 of 5 (cite `uptime` and the pass count).
- [x] The same command exits 0, 3 of 3, at a 1-minute load average of at least 100 (cite `uptime` before and after; if the machine cannot reach it, say so and cite the highest reached).
- [x] `rg -n "Date.now\(\) - t0" packages/cli/test/report.test.ts` shows no absolute `toBeLessThan(10_000)` or `toBeLessThan(500)` (a ratio or calibrated bound may remain, justified in a comment).
- [x] Mutation (a) and mutation (b) each exit non-zero on the F6 cases, at idle and under load (cite names).
- [x] `node scripts/check-plan.mjs` exit 0.

## Pitfalls
- A ratio of two timings is itself noisy at very small durations: warm up, take medians, and keep the operation large enough (the 1,000,000-key and 150k to 300k-element sizes) that the baseline is not sub-millisecond.
- A counting `Proxy` around a 1,000,000-key object must not itself allocate per key beyond what the test needs; build the object once and count only traps.
- `report.test.ts` is in `SPAWNING_TESTS` (`vitest.config.ts:46`); do not move it.
- Do not kill by pattern; kill only the pids the test run started.

## Out of scope
- `packages/cli/src/claims.ts` behaviour and `MAX_*` constants, other test files (list any other wall-clock assertion found by `rg -n "toBeLessThan\(" packages/*/test` that failed under load in the handoff and file it), the vitest per-test timeouts.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T16:45Z · impl-T-TRK-25 · claimed → review
- Did: `packages/cli/test/report.test.ts` only (test-only; no `packages/cli/src`, no `scripts/`). Both absolute wall-clock bounds removed (`rg -n "Date.now\(\) - t0"` finds nothing; no `toBeLessThan(10_000)` or `toBeLessThan(500)` remains); no ratio and no calibration used, both cases use technique 1 (operation count).
  1. **Seeded wide sweep** (was `Date.now() - t0 < 10_000` over the 40 mutations). New helper `counting(wide, label)` puts a counting getter on the first, the middle and the last element of each wide array (sweep arrays are 150k-300k elements). A walk of P passes reads each of those P times; a quadratic walk (`indexOf`/`includes`/`find` per element, a re-scan per element) reads one of them about width times. Constant `PASS_BUDGET = 32`: measured maximum over the 40 mutations is 9 passes (claims `declarations`/`verify theorems`, `verify declarations` 9; most are 1-4), so 32 leaves room for new passes and is about 4,700 times under the cheapest quadratic (150,000). The getter throws at the 33rd read, so a quadratic walk fails fast (no minutes-long hang), and after each mutation the test also asserts `max(reads) <= PASS_BUDGET` (needed: `claimInvariants` of a claims document wraps `claimsViolations` in a try/catch that turns a thrown error into a violation, so the throw alone is swallowed there; mutation b3 below proves the post-assertion is what kills it). Liveness guards: more than half of the mutations must have read a sentinel and at least one must have made more than one pass, so a count that never moves cannot pass. Functional assertions unchanged (`not.toThrow()` per mutation, `n > 20`).
  2. **`recorded()` is bounded** (was `Date.now() - t0 < 500`). The 1,000,000-key object gets counting getters at keys 100, 1,000, 10,000, 100,000 and 999,999 (plain data properties elsewhere, so no per-key allocation beyond the original build; a Proxy was rejected because `for...in` over a Proxy calls the `ownKeys` and `getOwnPropertyDescriptor` traps for all 1,000,000 keys whatever the code does). `recorded` stops at `MAX_RECORDED_CHARS = 200` characters and every printed key costs at least 4 of them, so it reads at most 50 values, all among the first 50 keys: assertion `reached` equals `[]` (the first getter is key 100). Title changed from "... quickly ..." to "... by reading a bounded number of its values ...". Functional assertions unchanged (text length <= `MAX_RECORDED_CHARS` + marker, ends with the marker, the 1.5 MB string, the short-value cases, NaN, BigInt, the gate's `...[truncated]` check).
  3. Per-test vitest timeout: the in-process F6 cases (the two above and "the three positions the reviewer found ...", whose work is identical at any load) had the default 30 s timeout, which expired at load 100-200 independently of my change (baseline run 3 below: `the three positions` timed out at 30000 ms at load 174; with 120 s it still timed out once at load 200). Added `HANG_MS = 600_000` (a hang detector, never a bound, D-01) to those three `it`s so the file can pass at load >= 100 as the acceptance requires. See Deviations 1.
- Acceptance:
  - baseline, unmodified file, 3 runs (`pnpm vitest run packages/cli/test/report.test.ts --reporter=verbose`): run 1 load 18.5 exit 1 (recorded() 1216 ms vs 500 ms; sweep 5722 ms); run 2 load 14.5 exit 1 (sweep 16535 ms vs 10000, recorded() 8533 ms vs 500); run 3 load 100 exit 1 (`the three positions` timed out at 30000 ms; sweep 6186 ms, recorded() 1905 ms). The machine was never idle: other agents kept the load between 15 and 230.
  - `pnpm vitest run packages/cli/test/report.test.ts` x5, final file: exit 0, 56 passed (56), 5 of 5. Loads at start: 125.69, 211.14, 119.92, 155.92, 65.10 (run 5: 65.10, ended 33.62); durations 458 s, 118 s, 340 s, 69 s, 59 s. Runs 1-3 were therefore already at 1-minute load 120-211 from other agents; runs 4-5 at 65 and 33. No run at a load under 30 was possible (other agents' processes).
  - Under induced load: 60 `node -e 'for(;;);'` children I started (pids in `.tmp/spin.pids`, killed by pid with `kill <pid>`, 0 alive afterwards, no pkill), 12 cores: `pnpm vitest run packages/cli/test/report.test.ts` x3 exit 0, 56 passed (56) each. Loads before/after: 112.20 -> 215.03; 215.03 -> 230.29; 230.29 -> 169.66 (durations 305 s, 340 s, 345 s). Highest 1-minute load seen 230.29.
  - `rg -n "Date.now\(\) - t0" packages/cli/test/report.test.ts` -> exit 1, no match.
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` -> exit 0 (454 tasks valid). Generators `--check` not run: the diff is one test file and cannot change any generator input.
- Tree: 3f3629b266182096e2ba4d20eeaca20e38dfe07a (code commit da71eb4d5a0c64cb4266012859f3f782d07faaab); base main bc15773b (claim commit).
- Baseline-only: not applicable (cheap gate; the diff touches no `scripts/**`, `vitest.config.*`, `package.json`, lockfile, lakefile, lean-toolchain or `schema.ts`, so the full `pnpm check` was not run).
- Probes (each mutation applied to `packages/cli/src/claims.ts`, run with `-t "seeded wide sweep|recorded\(\) is bounded"`, reverted by `cp` of the saved original; `git diff packages/cli/src` empty at the end):
  - (a) `put` never throws `RecordedStop` (walk covers all 1,000,000 keys): KILLED at idle and under load (load 170-185) by "F6 ... > recorded() is bounded: ...": `AssertionError: keys past the 100th that recorded() read: expected [ 100, 1000, 10000, 100000, 999999 ] to deeply equal []`.
  - (b1) `if (rows.indexOf(row) < 0)` per row in `declarationViolations` (verify declarations): KILLED at idle and under load by "F6 ... > seeded wide sweep ...": `RangeError: verify declarations: element 0 of 195345 read more than 32 times`; the test fails in about 1 s (fail-fast).
  - (b2) `arr(smt.functions).includes(r)` per row in `combineClaims` (`smtRows`): KILLED at idle (not re-run under load) by the sweep: `RangeError: smt functions: element 0 of 250959 read more than 32 times`.
  - (b3) `declarations.indexOf(d)` per row in `declarationShapeViolations` (claims document through `gate.checkClaims`): KILLED at idle and under load by the sweep: `AssertionError: claims declarations: passes over 273273 elements: expected 33 to be less than or equal to 32` (the throw is swallowed by the try/catch in `claimInvariants`, the post-assertion catches it).
  - Survivors: a first attempt of (b3) at `claimsViolations` line 1449 survived because that loop is never reached: a wide array of invalid rows returns at `declarationShapeViolations` first (`if (out.length > 0) return out`), so the mutation was unreachable by any input the sweep builds, not a loose check; it was moved to the reachable loop and killed. Known blind spot, by design of technique 1: a quadratic walk over a copy the code first makes of the wide array (`.filter(...)` then `indexOf` on the copy) reads the source once and is not seen; the sweep also cannot make wide arrays of valid rows, and the gate's `verdictReasons` loop is not walked for a clean (`pass`) document. A ratio or CPU-time layer was tried and rejected: at the sizes where it terminates for a quadratic mutation (50k) the linear baseline is a few ms and CPU time varied 2x between identical runs at load 140.
- Regenerated artifacts: unchanged (none touched).
- Flakes: none from the new checks. The known flake `tests/test-tree-purity.test.ts` was not run. Vitest 30 s per-test timeout of `the three positions ...` expired in the baseline at load 174 (see Did 3).
- Evidence: commit da71eb4d on `tsl/T-TRK-25-report-wide-input-bounds`; run logs in the worktree `.tmp/` (not committed).
- Deviations: (1) added an explicit `HANG_MS = 600_000` per-test timeout to three F6 `it`s, one of which ("the three positions ...") is not one of the two rewritten cases; needed because the default 30 s expired at load 100-200 with no code change, the task's acceptance (pass at load >= 100) cannot hold otherwise, and the task's out-of-scope clause concerns the vitest config timeouts (T-TRK-06), not a per-test argument; reviewer to accept or reject. (2) "idle" runs were not at a quiet machine (loads 33-211, see above). (3) Title of the `recorded()` case edited (dropped "quickly"). (4) Mutation b2 not repeated under load (a, b1, b3 were).
- Open: other wall-clock assertions: `rg -n "toBeLessThan\(" packages/cli/test/report.test.ts` shows only `cli.stderr.length` (not a time). Other packages' wall-clock assertions are covered by T-TRK-22 and T-TRK-24; I did not scan `packages/*/test` beyond that. Other F6 cases in this file (the 10 `default-stack child` cases, 120 s timeouts and child processes) did not fail in any final run, but they are spawning tests with the same load exposure; if one flakes at load 200+, file a task to give it the same hang timeout.
- Next: T-CLAIM-09 may now edit `report.test.ts` (depends_on T-TRK-25). New wide-array tests in this file should reuse `counting(...)` (inside the F6 describe) rather than a clock.

### 2026-10-07T17:10Z · rev-T-TRK-25 · review → done
- Did: independent review of `packages/cli/test/report.test.ts` (test-only diff, 58 insertions, 11 deletions) against Deliverables, Out of scope and Pitfalls; rebased onto main d777a68e (main's 16 new commits touch nothing under packages/cli or the claims gate; rebased code commit 50cc1d28, handoff commit b31cd062); mutations of my own; cheap gate; merged. No change requested. No file other than this task file and the two trackers was touched by the reviewer.
- Acceptance (rebased tree, run by the reviewer):
  - `rg -n "Date.now\(\) - t0" packages/cli/test/report.test.ts` exit 1 (no match).
  - `pnpm vitest run packages/cli/test/report.test.ts` x5 exit 0, 56 passed (56) each; 1-minute load at start 126, 125, 63, 36, 22 (166, 42, 41, 42, 41 s). 
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (only the two stale-tracker warnings, regenerated below); `pnpm vitest run packages/cli/test/report.test.ts tests/vitest-projects.test.ts` exit 0, 2 files, 63 passed. Full `pnpm check` not run: the diff touches no `scripts/**`, `vitest.config.*`, `package.json`, lockfile, lakefile, lean-toolchain or `schema.ts` (brief, §7).
- Tree: see the merge commit; code commit 50cc1d28 on main d777a68e.
- Baseline-only: no.
- Probes (mutations of `packages/cli/src/claims.ts` from a saved copy, run with `-t "seeded wide sweep|recorded\(\) is bounded"`, restored after each, `git diff packages/cli/src` empty at the end):
  - M1 remove the early stop in `recorded` (`put` never throws `RecordedStop`, walk covers 1,000,000 keys): KILLED at idle, "recorded() is bounded": `keys past the 100th that recorded() read: expected [ 100, 1000, 10000, 100000, 999999 ] to deeply equal []`.
  - M1b stronger variant: keep the output identical to the correct one (flag set past the bound, the walk continues, the stop thrown at the end), so only the read count can see it: KILLED at idle and at load 92-104 by the same assertion (the functional assertions alone would pass).
  - M2 `rows.indexOf(row)` per row in `declarationViolations`: KILLED at idle in 3 s, `RangeError: verify declarations: element 0 of 195345 read more than 32 times`.
  - M3 `arr(smt.functions).includes(r)` per row in `combineClaims` (the implementer's b2, not repeated by them under load): KILLED at idle and at load 92 (24 spinners started by pid, killed by pid, none alive), `RangeError: smt functions: element 0 of 250959 read more than 32 times`.
  - M4 `declarations.indexOf(d)` per row in `declarationShapeViolations`: KILLED at idle by the post-assertion (`claims declarations: passes over 273273 elements: expected 33 to be less than or equal to 32`; the throw is swallowed by `claimInvariants`' try/catch, so the post-assertion is load-bearing).
  - M5 a quadratic walk over a COPY of the wide array (`const copy = rows.slice(); rows.forEach(... copy.indexOf(row))` in `declarationViolations`): SURVIVES (whole file 56 passed, the sweep 12.0 s, "the three positions" 12.8 s). Known gap, judged below.
  - Test-side: made `counting` a no-op: the sweep fails on `40 wide mutations, 0 walked: expected 0 to be greater than 20`, so the liveness guards cannot pass vacuously (a code path that never reads the wide array also fails `walked > n / 2`, and `mostPasses > 1` needs a real multi-pass).
- Regenerated artifacts: unchanged (none).
- Flakes: none. `tests/test-tree-purity.test.ts` not run.
- Evidence: `.tmp/rvmut-*.log`, `.tmp/rv-run*.log` in the worktree (not committed), removed with it.
- Deviations (judged): (1) `HANG_MS = 600_000` on three F6 cases, ACCEPTED: the out-of-scope clause reads "the vitest per-test timeouts" next to T-TRK-06's gherkin timeouts, i.e. the config or the policy of those tests; a per-test hang detector on cases whose work is load-independent is D-01's own rule (a bound is on a hang, never a wrong result), the task's acceptance (pass at load >= 100) cannot hold with the default 30 s (the implementer's baseline run 3 timed out at 30000 ms with no code change), and the assertions themselves carry no time. Cost: a quadratic walk that the counters cannot see (M5) is no longer caught by the 30 s default either; see Open. (2) `recorded()` title edit ("quickly" dropped), ACCEPTED: the title described the removed check. (3) Mutation b2 not repeated under load, ACCEPTED: the reviewer ran it (M3) at load 92. (4) "idle" runs were at load 22-211 (other agents), ACCEPTED: the file passes at every load seen.
- Open: (1) Coverage gap, not introduced here but now unmasked: a quadratic walk that is NOT over the wide array object itself (over a `.filter`/`.map`/`.slice` copy, or over rows derived from it) reads the source once and is invisible to the count. The old absolute bound caught M5 at idle (12 s > 10 s) only by luck of the machine speed; and the sweep cannot build wide arrays of VALID rows (invalid rows are refused at the first shape check, so the combiner's per-row loops on valid rows, e.g. `smtRows`, `rowsOf`, `verdictReasons`, are never exercised wide). Acceptable for this task (the task asked for operation counts, and the realistic regressions M1-M4 and the T-CLAIM-05 R-wide family are all killed); a follow-up is RECOMMENDED, to be filed on main by a filer: a wide-valid-rows F6 case whose rows are objects with counting getters on the properties the loops read (`module`, `fn`, `id`) on the first, middle and last row; a copy-walk comparing rows by property then reads one row's property about width times and is killed by the same PASS_BUDGET; T-CLAIM-09 (next editor of this file, depends_on this task) is the natural owner, to avoid a second task on the same file. (2) The default-stack child cases of F6 (10 spawning cases, 120 s timeouts) did not flake in any run seen; file only if one does.
- Next: T-CLAIM-09 may edit `report.test.ts`; reuse `counting(...)`, never a clock.
