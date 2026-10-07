---
id: T-TRK-34
title: "The report F6 default-stack child cases carry a hang detector (spawn timeout, no assertion carries time) instead of 120 s per-test timeouts, and still fail on a naive recursive implementation"
phase: TRK
lane: evidence
status: review
owner: impl-T-TRK-34
claimed_at: 2026-10-07T21:52Z
size: S
priority: normal
depends_on: [T-TRK-25]
human_gate: null
touches:
  - "packages/cli/test/report.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T34]
fulfils: []
relates: [T-TRK-25, T-TRK-22, T-TRK-24, T-TRK-33, T-TRK-31, T-CLAIM-05, T-CLAIM-08, T-CLAIM-09, T-CLAIM-10]
---

# T-TRK-34 — Load-tolerant default-stack child cases of the report F6 group

> **Filed 2026-10-07 under PROTOCOL §6 step 5** from the T-TRK-25 handoff ("Open" 2: the default-stack child cases "file only if one does") and four later full-check runs in which one did (`[claude-gapfiller]`). **Checked first:** T-TRK-25 (done) replaced the two wall-clock assertions of F6 and gave `HANG_MS = 600_000` to the three in-process cases only; T-TRK-22, T-TRK-24 and T-TRK-33 cover other files; no TRK task touches `packages/cli/test/report.test.ts`, so this is a new task, not an amendment. **Open tasks touching that file (V8):** T-CLAIM-09 and T-CLAIM-10 (CLAIM). T-CLAIM-09 and T-CLAIM-10 each gain `depends_on: [T-TRK-34]` in the filing commit (check-plan V8 wants a direct edge on each; T-CLAIM-10 already depends on T-CLAIM-09); T-CLAIM-07 and T-CLAIM-EXIT only run the file or keep its cases and do not edit it. T-TRK-EXIT depends on this task. `packages/cli/test/support/wide-child.ts` is not in `touches` and stays as it is (the cases that spawn it are changed, not the child).
>
> **Second item of the same request, not filed:** the wording "`spec/README.md` is the only spec file written" (T-TRK-31's reviewer, 'Open': a README-only CCR can never pass `check-ccr`) was searched for under `.tasks`, `.plan`, `spec/process` and `docs`. It is **not** in `.tasks/templates/TASK.md`, `.tasks/README.md` or `.plan/PROTOCOL.md`: the only occurrence is the last sentence of decision 6 of the already-merged `T-TRK-31` task file. The documents that matter already say the right thing (`.plan/PROTOCOL.md` §8, CCR row: "`check-ccr` also requires a **citation outside `spec/README.md`** ... cite the CCR in the Change History of at least one other spec doc you touch"). So no template or doc task is filed; this note and `T-TRK-31` in `relates` are the record. A filer of the next process-script task that reserves a CCR should list a second spec document (a Change History entry) in `touches`.

## Goal
`pnpm vitest run packages/cli/test/report.test.ts` passes at a 1-minute load average of 190 or more, because none of the F6 child-process cases fails on elapsed time, and each of them still fails when a code path under test is made recursive (a call spread, a recursive walk) so that a 300,000-element input overflows node's default stack.

## Why
`packages/cli/test/report.test.ts` has 18 F6 cases that spawn a child `node` with the default stack (6 `default-stack child: claimInvariants, combineClaims and the CLI on ...` at about :562, 2 `default-stack child: the gate (path mode) ...` at about :588, 10 `default-stack child (<name>) ...` at about :598), each with a per-test timeout of `120_000`. The timeout is an assertion about the machine: the work is the same at any load (a 300,000-element document is built, written, parsed and walked, up to twice per case), but it runs 15 to 30 times slower at a 1-minute load of 200. Observed failures with no code change, passing alone: T-TRK-31 reviewer full check (hit 120 s and 150 s at load 90 to 190; the file passes alone in 127 s at load 94), T-SRC-05 fix run (135 s), T-BLT-09 and T-SRC-04 runs. They flake the full `pnpm check` gate. T-TRK-25 named the risk ("file a task to give it the same hang timeout") and left it.

Two facts shape the fix:
1. The cases call `spawnSync`, which blocks the vitest worker, so the vitest per-test timeout cannot interrupt a hung child: it only marks the test failed after the child returned (a test that took 135 s fails with a 120 s timeout even though everything passed). The only real hang detector for these cases is the `timeout` option of `spawnSync`, which kills the child.
2. The stack-depth property is a property of the child's input size (a call spread overflows at about 120,000 elements in a default-stack node process), not of the clock. Shrinking the workload would not remove the exposure (the cost is dominated by building, serialising and parsing the document, linear in the size) and would shrink the margin over the overflow threshold; the size 300,000 stays.

## Findings addressed
- T34 (new): closed in full (all 18 cases).

## Decision
- D-01: a bound is on a hang, never a way to hide a wrong result (T-TRK-02's pitfall, restated by T-TRK-22, T-TRK-24 and T-TRK-25). No new decision.
- **Hang detector, not workload shrink.** The child cases keep the 300,000 elements and every functional assertion. The hang detector is `spawnSync(..., { timeout: SPAWN_HANG_MS, killSignal: "SIGKILL" })` on every spawn, plus a per-test vitest timeout that covers the sum of the spawns of the case. Neither carries any assertion about elapsed time.

## Read first
- `packages/cli/test/report.test.ts` F6 group (the `HANG_MS` comment at about :503, the `mutators` loop at about :558, the gate loop at about :586, the `wide-child` loop at about :597), `packages/cli/test/support/wide-child.ts` (the 10 named cases; `WIDE_N`, default 300,000), `packages/cli/src/claims.ts` (`claimInvariants`, `combineClaims`, `judgeSpec`, `MAX_DOCUMENT_ARRAY`), `scripts/check-report-claims.mjs` (`checkClaims`).
- The T-TRK-25 handoff ('Open' 2, deviation 1, M5) and `vitest.config.ts` `TIMEOUTS` (the `spawning` project default 30 s; not edited).

## Deliverables
- `packages/cli/test/report.test.ts` only:
  1. In the F6 describe, next to `HANG_MS` (600_000, the per-test hang detector T-TRK-25 added), add `const SPAWN_HANG_MS = 300_000` with a comment: a child is killed after this long (a hang, never a bound: the work is load-independent and runs 15 to 30 times slower at load 200), no assertion reads the clock, and a killed child fails the case with a message naming the timeout.
  2. Every `spawnSync` of the 18 child cases takes `timeout: SPAWN_HANG_MS, killSignal: "SIGKILL"`; after each spawn the case asserts `expect(r.error, "<name> child timed out").toBeUndefined()` before the existing stderr, status and stdout assertions (a killed child has `error.code === "ETIMEDOUT"` and `status === null`; without the explicit assertion the failure would read as a bare `null` to `0`).
  3. The three `120_000` per-test timeouts (`}, 120_000)` at the three loops) become `HANG_MS`; a case with two spawns (the `mutators` loop) therefore cannot be failed by the vitest timer before its own spawn timeout fires.
  4. Every functional assertion, the sizes (`WIDE`, `WIDE_N`), the child programs and the expected messages (`is an array of 300000 elements, more than 50000`, `RangeError|Maximum call stack`) are unchanged.
- The handoff lists each case changed, `SPAWN_HANG_MS` and `HANG_MS` with the reason, the per-case durations idle and loaded, and the mutation results.

## Interface
Test-only; no `packages/cli/src`, no `scripts/`, no `packages/cli/test/support/**`, no `vitest.config.ts` change (a child-side seam, a different timeout table entry or a new support file is out of scope: stop and amend under PROTOCOL §6.3 instead).

## Instructions
1. **Reproduce.** Run `pnpm vitest run packages/cli/test/report.test.ts --reporter=verbose` three times under 70 own `nice -n 19 node -e 'for(;;);'` loaders (started by PID, recorded in a file under `.tmp/`, killed by `kill <pid>`, never `pkill`, never by pattern, `kill -0` fails for each afterwards). Record the 1-minute load at the start of each run, the per-case durations, and which default-stack child cases fail with `Test timed out in 120000ms` on the unchanged tree. If none fails at that load, raise the loaders until one does or record the highest load reached.
2. Apply Deliverables 1 to 4. After each of 2 and 3, run the file once at the machine's own load.
3. **Mutations (each must turn the named cases red; revert with `cp` from a saved copy after each and show `git diff packages/cli/src scripts` empty at the end).** Recursion is reintroduced at the positions the child cases exercise, with the case at idle:
   - (a) `claimInvariants` in `packages/cli/src/claims.ts`: collect the rows of `declarations` with a spread (`out.push(...violationsOfRows)` over a 300,000-element array) or a recursive walk of the array: must fail the `claimInvariants, combineClaims and the CLI on <name>` cases of that position with a `RangeError` / `Maximum call stack` stderr or a non-zero child status;
   - (b) the gate: `checkClaims` in `scripts/check-report-claims.mjs` made to `push(...rows)` over `declarations` or `modules`: must fail the two `the gate (path mode) ...` cases;
   - (c) at least three of the 10 `default-stack child (<name>)` positions (one in `judgeSpec`, one in the smt or drt rows, one in the dependency ids), each with a spread over the wide array: each must fail its own case.
   Each mutation is applied to a saved copy and restored; none may be committed.
4. **Hang-detector mutation.** With `SPAWN_HANG_MS` temporarily lowered to 5_000 and `for (;;);` added as the first statement of `wide-child.ts` (reverted afterwards), one `default-stack child (<name>)` case fails with the `timed out` message from the new assertion within about 5 s and does not hang the run. Show the failure text. Restore both.
5. **Load run:** the file, 3 of 3, exit 0 under 70 `nice -n 19` loaders (started and killed by PID); re-run one mutation of each of (a), (b), (c) once under that load and show they still fail.

## Tests replaced (deleted / moved)
- **New:** none (the 18 cases are edited in place; the added `expect(r.error ...)` lines are inside them). **Deleted:** none. **Kept unchanged:** every other case of the file, and every functional assertion, size and child program of the 18.

## Acceptance criteria
- [ ] `pnpm vitest run packages/cli/test/report.test.ts` exit 0, 3 of 3 under 70 `nice -n 19` loaders started and killed by PID (record the pids, the 1-minute load at the start of each run, and that 0 are alive afterwards), and once at the machine's own load (cite `uptime`).
- [ ] `rg -n "120_000" packages/cli/test/report.test.ts` prints nothing; `rg -n "spawnSync" packages/cli/test/report.test.ts` shows `timeout: SPAWN_HANG_MS` on every child spawn of the F6 group (list each).
- [ ] `rg -n "Date.now|performance.now|toBeLessThan\(" packages/cli/test/report.test.ts` shows no assertion that reads the clock (the `cli.stderr.length` bound is not a time).
- [ ] Mutations 3(a), 3(b) and the three of 3(c) each fail the matching cases at idle, and one of each family fails under load (cite the failing case names and messages); the hang-detector mutation of Instruction 4 fails with the timeout message; `git diff packages/cli/src scripts packages/cli/test/support` is empty after each revert.
- [ ] `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `pnpm vitest run tests/vitest-projects.test.ts` exit 0 (`report.test.ts` stays in `SPAWNING_TESTS`); `node scripts/check-plan.mjs` exit 0; `git diff main...HEAD --stat` lists `packages/cli/test/report.test.ts` and this task file only.

## Pitfalls
- `spawnSync` blocks the vitest worker: the vitest per-test timeout cannot kill a hung child, it can only fail the test after the fact. Do not rely on `HANG_MS` as the detector; the spawn `timeout` is the detector. A case with two spawns needs `HANG_MS` above the sum of its spawn timeouts, or the vitest timer reports the failure first and hides the child's own message.
- A killed child (`SIGKILL`) leaves `status === null` and `signal === "SIGKILL"` and `error.code === "ETIMEDOUT"`; assert `r.error` first, or the failure text is a bare `null` against `0`.
- Do not lower the sizes (`WIDE`, `WIDE_N`) to make the cases faster: a default-stack node process overflows a call spread at about 120,000 elements, and the mutations in Instruction 3 only die above that.
- The file takes tens of minutes at load 200; run the three loaded runs back to back and keep the loaders for the whole of them, not per run.
- A mutation that is applied to a path the child never reaches (an early-return before it, as in T-TRK-25's first b3 attempt) survives for the wrong reason: confirm the mutated line is executed (the child's stderr or a temporary `console.error`) before calling it a survivor.
- Do not kill by pattern; kill only the PIDs the run started.

## Out of scope
- Shrinking the child workload, changing `wide-child.ts`, the `TIMEOUTS` table or the F6 in-process cases (T-TRK-25, done); the wide-VALID-rows pin (C08.14, T-CLAIM-09); any `src` change; the wording of process-task templates (not a template defect, see the filing note).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T00:45Z · impl-T-TRK-34 · claimed → review
- Did: `packages/cli/test/report.test.ts` only (test-only; no `packages/cli/src`, `scripts/` or `packages/cli/test/support` change; `git diff packages/cli/src scripts packages/cli/test/support` is empty). In the F6 describe, next to `HANG_MS` (600_000, the per-test hang detector of T-TRK-25), added `SPAWN_HANG_MS = 300_000` with a comment (a child is killed after this long: a hang, never a bound, the work is load-independent and runs 15 to 30 times slower at load 200; no assertion reads the clock; `spawnSync` blocks the worker so the spawn timeout, not the vitest timer, is the detector) and `KILL_ON_HANG = { killSignal: "SIGKILL" } as const`. All 18 child cases changed:
  - `claimInvariants, combineClaims and the CLI on <declarations|theorems|modules> ... (kind 0|3)` (6 cases, 2 spawns each): both `spawnSync` take `timeout: SPAWN_HANG_MS, ...KILL_ON_HANG`; `expect(r.error, "<name> claimInvariants child timed out").toBeUndefined()` and `expect(cli.error, "<name> CLI child timed out").toBeUndefined()` precede the existing stderr/status/stdout assertions; per-test timeout `120_000` -> `HANG_MS`.
  - `the gate (path mode) on a claims document with 300,000 declarations|modules` (2 cases): same spawn options, `expect(r.error, "<field> gate child timed out")`, `120_000` -> `HANG_MS`.
  - `default-stack child (<name>)` (10 cases: claims.theorems, claims.declarations.theorems.strings, verify.theorems, verify.theorems.about, verify.modules.valid, smt.functions.bounded, judgeSpec.bounded, drt.functions.strings, verify.declarations.deps, claims.declarations.deps): same spawn options, `expect(r.error, "<name> child timed out")`, `120_000` -> `HANG_MS`.
  - Sizes (`WIDE`, `WIDE_N`), child programs and expected messages unchanged; no case added or deleted. `120_000` no longer occurs in the file.
  - Why `HANG_MS` and `SPAWN_HANG_MS`: `HANG_MS` (600 s) only marks a case failed after the fact (`spawnSync` blocks the worker); `SPAWN_HANG_MS` (300 s) kills a hung child (`error.code === "ETIMEDOUT"`, `status === null`, `signal === "SIGKILL"`, checked with a plain node snippet) and the case fails with the child's name and "timed out". 300 s is about 3 times the slowest case seen under load 230 (119 s) and well above the typical cost of a case (3 to 15 s in every run; only `verify.theorems.about` and `verify.modules.valid` took 30 to 119 s).
  - Why `KILL_ON_HANG` (spread) and not an inline `killSignal`: `packages/cli/src/node-cli.d.ts` types `spawnSync` options as `{cwd, encoding, maxBuffer, timeout}` and `pnpm typecheck:packages` failed with TS2769 on an inline `killSignal` (4 errors). `src` is out of scope, so the option is spread from a const (spread members are not excess-property checked); the runtime passes it through (verified by the hang-detector mutation, which fails with the timed-out message, and the node snippet).
- Acceptance (all run in `../tsl-T-TRK-34`, `TMPDIR=$PWD/.tmp`):
  - Reproduction on the unchanged file under 70 `nice -n 19 node -e 'for(;;);'` loaders (pids in `.tmp/spin.pids`, killed by `kill <pid>`, 0 alive afterwards): 1 run, exit 0, 56 passed, 483 s, 1-minute load 75.6 at start and 230.8 at end (highest seen 230.8). No `Test timed out in 120000ms` this time; slowest child case `verify.theorems.about` 101,094 ms (the 120 s limit was 19 s away; the flake is a coin-flip at this load, it did not fire in this one run). Only one baseline run was made (about 8 min each at this load, and the mutations needed the time); the three baseline failures named by the filing (T-TRK-31 reviewer, T-SRC-05, T-BLT-09/T-SRC-04 full checks) are cited from the filing.
  - `pnpm vitest run packages/cli/test/report.test.ts --reporter=verbose` x3 on the first version (inline `killSignal`) under 70 loaders: exit 0 x3, 56 passed each; load at start 220.29 / 167.77 / 186.82; 411 s / 447 s / 399 s; slowest child case 88.5 / 79.5 / 79.8 s.
  - Same x3 on the FINAL file (spread form), loaders restarted (70 new pids, killed by pid, 0 alive): exit 0 x3, 56 passed each; load at start 225.87 / 124.36 / 172.06; 473 s / 503 s / 696 s; slowest child case 94.1 / 97.2 / 119.0 s (`verify.theorems.about`; 119,019 ms would have been 1 s under the old 120 s limit).
  - Machine's own load (no loaders of mine; other agents' load 122 to 273): `pnpm vitest run packages/cli/test/report.test.ts` exit 0, 56 passed, 222 s (load 122.13 at start, 179.62 at end; first version); `pnpm vitest run packages/cli/test/report.test.ts tests/vitest-projects.test.ts` exit 0, 2 files, 63 passed, 304 s (load 273.63 at start, 214.65 at end; final file).
  - `rg -n "120_000" packages/cli/test/report.test.ts` exit 1 (no match). `rg -n "spawnSync" ...`: the import and the four spawn sites (lines 580, 585, 600, 608 of the final file), each with `timeout: SPAWN_HANG_MS, ...KILL_ON_HANG`. `rg -n "Date.now|performance.now|toBeLessThan\(" ...`: only `expect(cli.stderr.length).toBeLessThan(5000)` (not a time).
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (468 tasks valid); `pnpm vitest run tests/vitest-projects.test.ts` exit 0 (7 passed, `report.test.ts` stays in `SPAWNING_TESTS`). `git diff main...HEAD --stat`: `packages/cli/test/report.test.ts` and this task file only. Full `pnpm check` not run: the diff touches no `scripts/**`, `vitest.config.*`, `package.json`, lockfile, lakefile, lean-toolchain or `schema.ts` (brief). Generators `--check` not run: one test file cannot change a generator input.
- Tree: 2fb237db554f92c6a8ccc74ad9e225d79cdec06c (code commit f96cde63cad04c298c23e31201b4a8b797f158d4); base main 785737b2 (claim commit).
- Baseline-only: not applicable (cheap gate).
- Probes (mutations from saved copies, run with `-t <case filter>`, restored by `cp`; `git diff packages/cli/src scripts packages/cli/test/support` empty after every revert and at the end; each mutated line was executed, the child stderr shows `RangeError: Maximum call stack size exceeded`). Idle = none of my loaders (the machine itself was at load 160 to 215).
  - (a) `claimInvariants` entry: `sink.push(...w)` over `doc.declarations`, `doc.declarations[0].theorems` and `doc.project.modules`. Idle: KILLED, 6 of 6 `claimInvariants, combineClaims and the CLI on <declarations|theorems|modules> ... (kind 0|3)` fail (`AssertionError: declarations claimInvariants: expected '...' not to match /RangeError/`, same for theorems and modules). Under load (70 loaders): KILLED 6 of 6, same messages.
  - (b) gate `checkClaims` in `scripts/check-report-claims.mjs`: `violations.push(...w)` over `doc.declarations` and `doc.modules`. Idle: KILLED, both `the gate (path mode) ... 300,000 declarations|modules` (`AssertionError: declarations: expected '...' not to match /RangeError|Maximum call stack/`). Under load: KILLED 2 of 2.
  - (c1) `judgeSpec`: `minOf(depths)` -> `Math.min(...depths)`: KILLED idle and under load, `default-stack child (judgeSpec.bounded)` (`expected '...' not to match /RangeError|Maximum call stack/`).
  - (c2) `combineClaims` smt rows: `sink.push(...arr(smt.functions))`: KILLED idle, `default-stack child (smt.functions.bounded)`.
  - (c3) `combineClaims` deps: `o.push(...strs(v.deps))` in the declaration row: KILLED idle and under load, `default-stack child (verify.declarations.deps)`.
  - (c4) `claimsViolations` deps: `o.push(...strs(d.deps))` before `depsOf.set`: KILLED idle, `default-stack child (claims.declarations.deps)` (the stderr carries the RangeError; the assertion message is the same).
  - Hang detector: `SPAWN_HANG_MS = 5_000` and `for (;;);` added to `wide-child.ts`, case `default-stack child (judgeSpec.bounded)`: FAILED in 8 s (first version) and 16 s (final file) wall time with `AssertionError: judgeSpec.bounded child timed out: expected Error: spawnSync /Users/.../node ETIMEDOUT ... to be undefined`; the run did not hang. Both files restored (`SPAWN_HANG_MS = 300_000`, `wide-child.ts` identical to main).
  - Survivors: none. The (c2) and (c4) positions were not re-run under load (a, b, c1, c3 were: one of each family, as asked).
- Regenerated artifacts: unchanged (none touched).
- Flakes: none from this change. `tests/test-tree-purity.test.ts` not run.
- Evidence: commit f96cde63 on `tsl/T-TRK-34-report-default-stack-children`; run logs in the worktree `.tmp/` (not committed).
- Deviations: (1) `...KILL_ON_HANG` spread instead of an inline `killSignal: "SIGKILL"` (the `node-cli.d.ts` typing rejects it, see Did; `src` is out of scope; reviewer to accept, or amend to allow `killSignal` in that d.ts under PROTOCOL §6.3). (2) Reproduction on the unchanged tree: 1 run, not 3, and it did not fail (see Acceptance). (3) `mutators` cases have two spawns of up to 300 s against `HANG_MS` 600 s (the brief says use the existing `HANG_MS`): the sum is not strictly below the vitest timeout, but a timed-out first spawn fails the case before the second spawn starts, and only a first spawn that finishes just under 300 s followed by a second that hangs could let the vitest timer report first (the case would still fail, with the vitest timeout message instead of the child's); noted, not changed. (4) The 3-of-3 loaded run was done on both the first version and the final file.
- Open: none. T-CLAIM-09 and T-CLAIM-10 (which depend on this task) edit the same file: a new child case should take `timeout: SPAWN_HANG_MS, ...KILL_ON_HANG`, assert `r.error` first and use `HANG_MS`, never a number. `verify.theorems.about` is the slowest child case (79 to 119 s at load 120 to 270 in the loaded runs): if a later task needs more margin than 300 s, lower its `WIDE_N` consumer cost in `wide-child.ts` there (out of scope here).
- Next: nothing blocks the reviewer; merge from the primary checkout under the §5 lock, regenerate both trackers, remove the worktree `../tsl-T-TRK-34`.
