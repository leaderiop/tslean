---
id: T-TRK-35
title: "The report F6 default-stack child programs fail on a CLAIMS_INTERNAL violation (a swallowed RangeError), pin their expected violations, and the spawn hang detector gets killSignal in the node typings and more headroom"
phase: TRK
lane: evidence
status: done
owner: wf4-impl-T-TRK-35
claimed_at: 2026-11-29T17:47:57Z
size: S
priority: normal
depends_on: [T-TRK-34, T-CLAIM-09, T-CLAIM-10]
human_gate: null
touches:
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/support/wide-child.ts"
  - "packages/cli/src/node-cli.d.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T35]
fulfils: []
relates: [T-TRK-34, T-TRK-25, T-CLAIM-08, T-CLAIM-09, T-CLAIM-10, T-PIPE-10]
---

# T-TRK-35 — Default-stack child programs that see a swallowed stack overflow

> **Filed 2026-10-08 under PROTOCOL §6 step 5** from the T-TRK-34 reviewer report (merged `b0678cf1`; handoff in `T-TRK-34-report-default-stack-children-load-tolerant.md`, 'Open' 1, 2 and 3) (`[claude-gapfiller]`). **Checked first:** T-TRK-34 is done and left exactly these three items open; no other TRK task touches `report.test.ts`, `support/wide-child.ts` or `node-cli.d.ts`; T-CLAIM-08 (done) created `wide-child.ts`'s `deps` cases and is not reopened. **Open tasks touching these files (V8):** `packages/cli/test/report.test.ts` is in the `touches` of T-CLAIM-09 and T-CLAIM-10 (both `todo`); no open `.tasks` or `.plan` task touches `packages/cli/test/support/wide-child.ts` or `packages/cli/src/node-cli.d.ts` (the `.plan` tasks and T-PIPE-10 that cite `node-cli.d.ts` are all `done`). **Direction of the edge:** this task depends on T-CLAIM-09 and T-CLAIM-10, not the other way. T-CLAIM-09 and T-CLAIM-10 already depend on T-TRK-34, so the new edges close no cycle (neither depends on this task); and the mutants this task must kill live in `packages/cli/src/claims.ts`, which T-CLAIM-09 edits, so the guard is written against the final shape of `claimsViolations` and of the `wide-child.ts` positions T-CLAIM-09 and T-CLAIM-10 may add. T-TRK-EXIT depends on this task.

## Goal
Each of the 10 `default-stack child (<name>)` cases of `packages/cli/test/report.test.ts` F6 fails when a call spread (`out.push(...w)`, `Math.max(0, ...xs)`) is reintroduced anywhere in `claimsViolations` or `declarationShapeViolations`, not only the six that happen to see the `RangeError` text; the spawn option names are type-checked; and the spawn hang detector has more than 1.6x headroom over the slowest case ever seen.

## Why
T-TRK-34's reviewer ran 19 mutations; 16 were killed and 3 survived, all pre-existing (M09 also survives against main's unmodified `report.test.ts`):
- M09: a spread of `theoremBindingViolations(...)` inside `claimsViolations` (cases `verify.theorems.about`);
- M13: a spread of `moduleCoverageViolations(...)` inside `claimsViolations` (case `verify.modules.valid`);
- M14: `Math.max(0, ...d.theorems.map(...))` in `declarationShapeViolations` (cases `claims.theorems` and `claims.declarations.theorems.strings`; the mutated line was shown executed, the child printed `CAUGHT RangeError: Maximum call stack size exceeded`).

Cause: `claimInvariants` (`packages/cli/src/claims.ts`, the `tsl-claims/0` branch) wraps `claimsViolations` in `try/catch` and returns `[`${CLAIMS_INTERNAL}: ${e.message}`]` (`CLAIMS_INTERNAL` is exported, about :1581), so a stack overflow inside it is NOT a thrown `RangeError` but one extra violation. The four child programs `claims.theorems`, `claims.declarations.theorems.strings`, `verify.theorems.about` and `verify.modules.valid` in `wide-child.ts` only count violations (`checkClaims(d).length`, `claimInvariants(d).length`, `d.verdictReasons.length + checkClaims(plain(d)).length`), so one more violation is invisible, and the report.test.ts assertion on the child is `^ok \d+`.

Items 2 and 3 are the T-TRK-34 reviewer's 'Open' 3 and 2: `killSignal` is not declared in `packages/cli/src/node-cli.d.ts`'s `spawnSync` options, so `report.test.ts` passes it through a `KILL_ON_HANG` spread that hides it from the excess-property check (a typo'd option name such as `killSignall` is not caught); and `SPAWN_HANG_MS = 300_000` was 1.6x the slowest case seen (`verify.theorems.about` 183.9 s at a 1-minute load of 280 to 316 with 70 loaders on top of other agents), so the next heavier load turns the hang detector into a flake. The reviewer's reproduction that matters: a child spawned with `{timeout}` and no `killSignal` never returns when the child ignores SIGTERM, so `killSignal: "SIGKILL"` must stay on every spawn.

## Findings addressed
- T35 (new): closed in full (items 1, 2 and 3).

## Decision
- D-01: a bound is on a hang, never a way to hide a wrong result (T-TRK-02's pitfall, restated by T-TRK-22, T-TRK-24, T-TRK-25 and T-TRK-34). The internal-error marker is a wrong result and fails the case; no assertion reads the clock. No new decision.
- The 300,000-element workload, `WIDE`, `WIDE_N` and the expected located messages stay: a default-stack node process overflows a call spread at about 120,000 elements (T-TRK-34's pitfall).

## Read first
- `packages/cli/test/support/wide-child.ts` (all 10 cases; the `checkClaims` / `claimInvariants` calls), `packages/cli/src/claims.ts` (`CLAIMS_INTERNAL`, `claimInvariants`, `claimsViolations`, `declarationShapeViolations`, `theoremBindingViolations`, `moduleCoverageViolations`), `scripts/check-report-claims.mjs` (`checkClaims`).
- `packages/cli/test/report.test.ts` F6 group (`HANG_MS`, `SPAWN_HANG_MS`, `KILL_ON_HANG`, the `mutators`, gate and `wide-child` loops), `packages/cli/src/node-cli.d.ts` (`spawnSync` options), `vitest.config.ts` (`TIMEOUTS`; check that a per-test timeout above 1,800 s is not clamped).
- The T-TRK-34 handoff 'Open' 1 to 3 and its mutation list (M01 to M19, the saved-copy method).

## Deliverables
1. `packages/cli/test/support/wide-child.ts`:
   - import `CLAIMS_INTERNAL` from `../../src/claims.ts`;
   - add one helper, used by every case that judges a document (`claims.theorems`, `claims.declarations.theorems.strings`, `verify.theorems.about`, `verify.modules.valid`, and also `verify.declarations.deps`, `claims.declarations.deps`, so no position can regress to a counting-only program): `const noInternal = (violations: readonly string[], label: string): readonly string[]` that throws `new Error(`${label}: ${CLAIMS_INTERNAL} ...`)` when any violation `startsWith(CLAIMS_INTERNAL)`, naming the first one (the swallowed error message carries `Maximum call stack size exceeded`); the child then exits non-zero with the message in stderr, and `report.test.ts` already asserts `/RangeError|Maximum call stack/` absent from stderr and status 0;
   - for the four cases (and the others where the value is known), assert the exact expected violation count or set instead of returning `.length` for `report.test.ts` to match with `^ok \d+`: measure the value on the unmodified tree first (the 300,000 shaped theorem rows give one binding violation each, the 300,000 uncovered modules one coverage violation each, the string rows one shape violation each, `claims.theorems` its documented shape violations, subject to the array caps in `claims.ts`), then pin it as a throw in the child (`if (n !== EXPECTED) throw new Error(...)`) or as the printed `ok <n>` matched exactly by `report.test.ts`; where the count depends on a cap or on `world()`, assert the stable predicate instead (every violation is located at the position, none starts with `CLAIMS_INTERNAL`, count `> 0`), and say which in the handoff.
2. `packages/cli/test/report.test.ts` F6:
   - the two `the gate (path mode)` cases and the `claimInvariants` probe of the six `mutators` cases also fail on a `CLAIMS_INTERNAL` violation in the child's output (`expect(r.stderr).not.toContain(CLAIMS_INTERNAL)` / the probe prints whether any violation starts with the marker), because the gate and `claimInvariants` return the swallowed error as an ordinary violation there too (import `CLAIMS_INTERNAL` from `../src/claims.ts`);
   - `KILL_ON_HANG` and its spread are deleted: every F6 `spawnSync` passes `killSignal: "SIGKILL"` directly (typed through item 3); `rg -n "KILL_ON_HANG" packages` prints nothing;
   - `SPAWN_HANG_MS` rises from 300_000 to 900_000 (4.9x the slowest seen) with the comment updated to cite the 183.9 s figure; per-test timeouts of the default-stack cases are derived, not guessed: a single-spawn case gets `SPAWN_HANG_MS + 60_000`, a two-spawn case (the `mutators` loop: claimInvariants probe plus CLI) gets `2 * SPAWN_HANG_MS + 60_000`, both named constants next to `HANG_MS`, so the vitest timer can never speak before a spawn timeout (the vitest timeout cannot interrupt `spawnSync`; the spawn timeout is the detector). `HANG_MS` (600_000) stays for the in-process cases. If `vitest.config.ts` clamps the per-test timeout, stop and amend under PROTOCOL §6.3 rather than lower the numbers.
3. `packages/cli/src/node-cli.d.ts` (PROTOCOL §6.3 amendment, listed in `touches`): add `readonly killSignal?: string` to the `options` of `spawnSync` in `declare module "node:child_process"`. Only that line; no other declaration changes. (V8 allows it: no open task touches the file.)

## Interface
```ts
// node-cli.d.ts, spawnSync options gain one optional field:
options: { readonly cwd?: string; readonly encoding: "utf8"; readonly maxBuffer?: number; readonly timeout?: number; readonly killSignal?: string }
// wide-child.ts: a violation that starts with CLAIMS_INTERNAL is a failure of the case, never a count.
```
Test-only apart from the one-line typing; no `packages/cli/src/claims.ts` change, no `scripts/` change, no `vitest.config.ts` change.

## Instructions
1. Measure the unmodified tree: run each of the 10 child cases (`node --experimental-strip-types packages/cli/test/support/wide-child.ts <name>`) and record the printed count and, for the four cases, the violation texts (first three) to pin item 1's expectations.
2. Apply Deliverables 1 to 3. After each, run `pnpm vitest run packages/cli/test/report.test.ts` once at the machine's own load; `pnpm typecheck:packages` after Deliverable 3 (the typing must accept `killSignal` and reject `killSignall`: show a temporary typo failing `tsc`, revert it).
3. **Mutations (each from a saved copy, each restored by `cp`; `git diff packages/cli/src scripts` empty at the end; confirm the mutated line is executed, as T-TRK-34 did, before calling a survivor).** Re-create the three survivors on the then-current `claims.ts` and run them against the unmodified report test too: **M09** `out.push(...theoremBindingViolations(...))` in `claimsViolations`; **M13** `out.push(...moduleCoverageViolations(...))` in `claimsViolations`; **M14** `Math.max(0, ...d.theorems.map(...))` in `declarationShapeViolations`. Each must now fail its named cases (`verify.theorems.about`; `verify.modules.valid`; `claims.theorems` and `claims.declarations.theorems.strings`) with the `CLAIMS_INTERNAL` message in the child's stderr. Then re-run the original families, all of which must stay killed: (a) a reintroduced spread or recursive walk in `claimInvariants` (the six `claimInvariants, combineClaims and the CLI on ...` cases); (b) the gate: `checkClaims` in `scripts/check-report-claims.mjs` with `push(...rows)` over `declarations` or `modules` (the two `the gate (path mode)` cases); (c) at least three other `wide-child.ts` positions, one each in `judgeSpec` (`Math.min(...depths)`), the dependency ids (`stack.push(...deps)` in `theoremBoundaries`) and the smt/drt rows (`Math.max(0, ...drt functions)`), plus `pushAll` with `target.push(...items)` (T-TRK-34 M01). Add one new mutation: a bare `throw new Error("x")` inside `claimsViolations` on the wide path (the swallowed-error route without a stack overflow) must also fail the four cases.
4. **Hang detector still works.** With `SPAWN_HANG_MS` temporarily 5_000 and `for (;;);` as the first statement of `wide-child.ts` (reverted afterwards), one `default-stack child (<name>)` case fails within about 5 s with the `timed out` message and does not hang the run; show the text. Restore both.
5. **Load run:** the file, 3 of 3 exit 0 under 70 `nice -n 19 node -e 'for(;;);'` loaders started and killed by PID (recorded under `.tmp/`, `kill <pid>`, never by pattern); re-run M09 once under that load and show it still fails.

## Tests replaced (deleted / moved)
- **New:** none (the 10 + 2 + 6 cases are edited in place; the new lines are inside them and in the child program). **Deleted:** the `KILL_ON_HANG` constant. **Kept unchanged:** every other case of the file, `WIDE`, `WIDE_N`, the expected located messages, and every functional assertion.

## Acceptance criteria
- [x] `pnpm vitest run packages/cli/test/report.test.ts` exit 0, 3 of 3 under 70 `nice -n 19` loaders (pids recorded, the 1-minute load at the start of each run, 0 alive afterwards by `kill -0`) and once at the machine's own load (cite `uptime`).
- [x] Mutations M09, M13 and M14 fail the named cases at idle (cite case names and the `CLAIMS_INTERNAL` stderr text) and M09 once under load; the original families (a), (b), (c) and `pushAll` stay killed; the bare-`throw` mutation fails the four cases; the hang-detector mutation of Instruction 4 fails with the timeout message; `git diff packages/cli/src scripts` is empty after each revert, apart from the one `node-cli.d.ts` line at the end.
- [x] `rg -n "KILL_ON_HANG" packages` prints nothing; `rg -n "killSignal" packages/cli/src/node-cli.d.ts packages/cli/test/report.test.ts` lists the typing and every F6 `spawnSync`; a temporary `killSignall` typo is rejected by `pnpm typecheck:packages` (shown, then reverted).
- [x] `rg -n "Date.now|performance.now|toBeLessThan\(" packages/cli/test/report.test.ts` shows no assertion that reads the clock (the `cli.stderr.length` bound is not a time); `rg -n "SPAWN_HANG_MS" packages/cli/test/report.test.ts` shows 900_000, and each per-test timeout of the default-stack cases is `SPAWN_HANG_MS` times its number of spawns plus 60_000.
- [x] `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `pnpm vitest run tests/vitest-projects.test.ts` exit 0 (`report.test.ts` stays in `SPAWNING_TESTS`); `node scripts/check-plan.mjs` exit 0; `git diff main...HEAD --stat` lists `packages/cli/test/report.test.ts`, `packages/cli/test/support/wide-child.ts`, `packages/cli/src/node-cli.d.ts` and this task file only.

## Pitfalls
- The marker is a prefix: `v.startsWith(CLAIMS_INTERNAL)`, the message after it is the swallowed error's `message` and is not stable.
- Pin counts only after measuring them on the unmodified tree, and only the ones that do not depend on a cap that T-CLAIM-09 or T-CLAIM-10 may move; re-measure after the rebase onto the merged T-CLAIM-09/10.
- A mutation applied to a line the child never reaches survives for the wrong reason (T-TRK-25 b3): confirm the line is executed before calling a survivor.
- `spawnSync` blocks the vitest worker: the vitest timeout cannot kill a hung child, only the spawn `timeout` with `killSignal: "SIGKILL"` can (a child that ignores SIGTERM never returns otherwise). A two-spawn case needs the per-test timeout above the sum of both spawn timeouts.
- Do not shrink `WIDE` / `WIDE_N` (overflow at about 120,000 elements), do not kill by pattern.

## Out of scope
- Any `src` or `scripts` change (the mutations are never committed); the wide-VALID-rows pin (C08.14, T-CLAIM-09); the in-process F6 cases and `HANG_MS` (T-TRK-25); the `TIMEOUTS` table.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T19:05Z · wf4-impl-T-TRK-35 · in-progress → review
- Did: `wide-child.ts` imports `CLAIMS_INTERNAL`. It adds `noInternal(violations, label)`, which throws `<label>: claims: internal error ... (a swallowed error is a failure of the case, never a count): <first marker violation>`, plus `expectCount` and `everyElementLocated`. `noInternal` wraps every violation or reason list of all 11 cases (11 now: T-CLAIM-09 added `smt.bench.entries`). Pins were measured on the unmodified tree (Instruction 1, load 4.15): `claims.theorems` checkClaims 2,400,000 = exactly 8 x N, all located at `declarations[<at>].theorems[`, PINNED exactly. `claims.declarations.theorems.strings` claimInvariants 300,000 = N, each `declarations[1].theorems[i]: not a theorem record`, PINNED exactly. `verify.modules.valid`: the `modules: m<7 digits>.ts is referred to by no declaration ...` coverage violations PINNED at exactly N; the rest (900,018 reasons, 1,200,033 checkClaims) depends on `world()` and is only `noInternal`. `verify.theorems.about`: STABLE PREDICATE. Every one of the N theorem indices has a violation located at `declarations[k].theorems[i]`. The per-theorem count (2 in claimInvariants: boundaries model-fault + assumed a:1) depends on `world()`, and the verdictReasons stop at `theorems[99999]` (a cap), so no exact count. `verify.declarations.deps`: verdictReasons PINNED at 0. `claims.declarations.deps` was already 0 and is now marker-named. `verify.theorems` (300005), `smt.functions.bounded` (2), `smt.bench.entries` (600008) and `drt.functions.strings` (0) use `noInternal` only; their counts include `world()` reasons. `report.test.ts` F6: imports `CLAIMS_INTERNAL`. The `mutators` probe prints `<n> internal|clean` and must be `clean`. The two gate cases and the wide-child loop assert `stderr` does not contain `CLAIMS_INTERNAL`. `KILL_ON_HANG` is deleted and all 4 spawn sites pass `killSignal: "SIGKILL"` directly. `SPAWN_HANG_MS` is 900_000 (comment cites 183.9 s, 4.9x). `ONE_SPAWN_MS = SPAWN_HANG_MS + 60_000` (gate, wide-child) and `TWO_SPAWNS_MS = 2 * SPAWN_HANG_MS + 60_000` (mutators) sit next to `HANG_MS`, which stays for the in-process cases. `vitest.config.ts` sets only the project-default `testTimeout` 30_000 and does not clamp a per-test timeout. `node-cli.d.ts` gains only `readonly killSignal?: string`.
- Acceptance:
  - Machine's own load (`uptime` load 11.53): `pnpm vitest run packages/cli/test/report.test.ts` exit 0, 67 passed, 80 s.
  - Under 70 `nice -n 19 node -e 'for(;;);'` loaders (pids in `.tmp/spin.pids`, `kill <pid>` each, 0 alive afterwards by `kill -0`): 3 of 3 exit 0, 67 passed, 130 s / 120 s / 117 s; 1-minute load at start 70.13 / 89.32 / 89.24.
  - Mutations, idle (load 16 to 21; saved copies under `.tmp/mut/saved`, restored by `cp`; `git diff packages/cli/src scripts packages/cli/test` 0 lines after each):
    - M09 `out.push(...theoremBindingViolations(...))` in `claimsViolations`: KILLED, `default-stack child (verify.theorems.about)`. Child stderr: `verify.theorems.about checkClaims: claims: internal error while re-judging the document (a swallowed error is a failure of the case, never a count): claims: internal error while re-judging the document: Maximum call stack size exceeded`. This shows the line executes. Against main's `report.test.ts` and `wide-child.ts` the same mutation SURVIVES (1 passed).
    - M13 `out.push(...moduleCoverageViolations(...))`: KILLED, `(verify.modules.valid)`, same stderr text. It survives against main's tests.
    - M14, re-created as an inserted `Math.max(0, ...d.theorems.map(...))` in the `else` branch of `declarationShapeViolations` (main has no such line): KILLED, `(claims.theorems)` and `(claims.declarations.theorems.strings)`, `... Maximum call stack size exceeded`. It survives against main's tests (2 passed).
    - M09 under the 70 loaders (load 87.08): KILLED, same text.
    - Bare-throw mutation `throw new Error("x")` in `claimsViolations` when a declaration has more than 100,000 theorems or `modules` more than 100,000: KILLED, 4 of 4 named cases (`<name>: the child saw a swallowed error: expected ... not to contain 'claims: internal error ...'`; the child message ends in `: x`).
    - (a) a spread at the `claimInvariants` entry over `declarations`, `declarations[0].theorems` and `project.modules`: 6 of 6 `claimInvariants, combineClaims and the CLI on ...` fail.
    - (b) `sink.push(...w)` over `doc.declarations` and `doc.modules` in the gate `checkClaims`: 2 of 2 `the gate (path mode)` fail.
    - (c1) `Math.min(...depths)` in `judgeSpec`: `(judgeSpec.bounded)` fails.
    - (c2) `stack.push(...(deps.get(id) ?? []))` in `theoremBoundaries`: `(verify.declarations.deps)` fails.
    - (c3) `Math.max(0, ...arr(ddoc.functions).map(...))` in `combineClaims`: `(drt.functions.strings)` fails.
    - `pushAll` body `target.push(...items)`: 15 of 19 default-stack cases fail. T-TRK-34 had 12 of 18; `claims.theorems` and `...strings` now die too. The 4 that pass (verify.theorems, smt.functions.bounded, judgeSpec.bounded, drt.functions.strings) do not go through `pushAll`; c1 and c3 cover two of them.
  - Hang detector (`SPAWN_HANG_MS = 5_000`, `for (;;);` first line of `wide-child.ts`, both restored): `(judgeSpec.bounded)` fails in 5.7 s with `AssertionError: judgeSpec.bounded child timed out: expected Error: spawnSync /home/yopu/.nvm/versions… { …(5) } to be undefined`. The run did not hang.
  - `rg -n "KILL_ON_HANG" packages` exit 1, no output. `rg -n "killSignal" packages/cli/src/node-cli.d.ts packages/cli/test/report.test.ts` lists d.ts:53 and report.test.ts:655, 662, 677, 686 (every F6 `spawnSync`) plus the comment at 581.
  - Temporary `killSignall` at report.test.ts:655: `pnpm typecheck:packages` exit 1, `report.test.ts(655,179): error TS2769: No overload matches this call`. Reverted by `cp`.
  - `rg -n "Date.now|performance.now|toBeLessThan\(" packages/cli/test/report.test.ts`: only `:667 expect(cli.stderr.length).toBeLessThan(5000)` (not a time). `rg -n "SPAWN_HANG_MS"` shows `900_000`, `ONE_SPAWN_MS = SPAWN_HANG_MS + 60_000` (3 single-spawn loops) and `TWO_SPAWNS_MS = 2 * SPAWN_HANG_MS + 60_000` (the two-spawn `mutators` loop).
  - `pnpm typecheck:packages` exit 0. `node scripts/check-front-hygiene.mjs` exit 0 (`front hygiene: ok`). `pnpm vitest run tests/vitest-projects.test.ts` exit 0 (7 passed). `node scripts/check-plan.mjs` exit 0 (524 tasks valid; the 2 stale-tracker warnings are the branch-by-design ones).
  - `git diff main...HEAD --stat`: `packages/cli/src/node-cli.d.ts` (1 line), `packages/cli/test/report.test.ts`, `packages/cli/test/support/wide-child.ts` and this task file only. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing.
- Full `pnpm check` not run: the diff touches none of the §7 triggers. Generator `--check` not run: no generator input changed (two test files and one ambient typing line). Baseline-only: not applicable (cheap gate).
- Deviations, for the reviewer:
  1. 11 child cases, not 10 (T-CLAIM-09's `smt.bench.entries` is included).
  2. Beyond Deliverable 2, the wide-child loop also asserts `stderr` does not contain `CLAIMS_INTERNAL`. This gives the bare-throw mutation a named message; the `status 0` assertion would fail anyway.
  3. The `mutators` probe judges a `tsl-report/1` verify document, which never reaches the `tsl-claims/0` branch of `claimInvariants`. Its `clean` assertion is the guard the task asks for, but no mutation can turn it red today.
  4. M14 has no line in today's `claims.ts`, so it was re-created as an inserted `Math.max` spread in the theorem branch of `declarationShapeViolations`.
- Evidence: worktree `.tmp/mut/*.log` (each mutation), `.tmp/load.log`, `.tmp/load-run{1,2,3}.log`, `.tmp/idle-run.log` (not committed).
- Open: none. Next: review; after a rebase onto a moved main, re-measure the pinned counts if a commit touched `claims.ts` shape checks.

### 2026-11-29T19:50Z · wf4-rev-T-TRK-35 · review → done
- Reviewed (§9, from the worktree; implementer's log not trusted). Diff vs `main` (413e729d, the branch base, so no rebase was needed): `node-cli.d.ts` (the one `killSignal` line), `report.test.ts`, `support/wide-child.ts` and this task file only; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. No `src`/`scripts`/`vitest.config.ts` change; Out of scope respected. No regenerated artifact listed, so R4 does not apply.
- Deviations judged against reproduced evidence: (1) 11 cases: correct, `smt.bench.entries` is on main and is covered. (2) the extra `not.toContain(CLAIMS_INTERNAL)` in the wide-child loop: accepted, harmless and gives a named message. (3) the `mutators` probe is inert today: confirmed, `f.verify` is a `tsl-report/1` document and never reaches the `tsl-claims/0` branch; it is what Deliverable 2 asks for. (4) M14 re-created as an inserted spread: accepted; my R3 (below) covers the same route on the real `declarationShapeViolations` call. (5) four counts not pinned: accepted under Deliverable 1's world()-dependent rule. (6) untracked `.lake/.lake/`: not committed. Nit (no change requested): `noInternal` on `combineClaims(...).verdictReasons` is inert, because `combineClaims` only calls `claimInvariants` on its non-`tsl-claims/0` inputs and prefixes each with `<name> input: `.
- Acceptance re-run:
  - unmodified counts (`node --experimental-strip-types packages/cli/test/support/wide-child.ts <case>`, all exit 0): claims.theorems 2400000, ...strings 300000, verify.theorems 300005, verify.theorems.about 3000009, verify.modules.valid 2100051, smt.functions.bounded 2, smt.bench.entries 600008, judgeSpec.bounded 1, drt.functions.strings 0, verify.declarations.deps 1, claims.declarations.deps 1.
  - `pnpm vitest run packages/cli/test/report.test.ts` at own load (`uptime` 21.75) → exit 0, 67 passed, 68 s.
  - under 70 `nice -n 19 node -e 'for(;;);'` loaders (pids recorded, killed by pid, 0 alive afterwards by `kill -0`): 3 of 3 exit 0, 67 passed, 109/110/125 s, 1-minute load at start 58.60/84.19/85.42; M09 under that load (88.95) → killed with `verify.theorems.about checkClaims: claims: internal error ... Maximum call stack size exceeded`.
  - `rg -n "KILL_ON_HANG" packages` → exit 1, nothing; `rg -n "killSignal"` → d.ts:53 and report.test.ts 655, 662, 677, 686 (every F6 spawnSync); a temporary `killSignall` at :677 → `pnpm typecheck:packages` exit 1, `TS2769`, reverted by cp.
  - `rg -n "Date.now|performance.now|toBeLessThan\("` → only `:667 cli.stderr.length` (not a time); `SPAWN_HANG_MS = 900_000`, `ONE_SPAWN_MS = SPAWN_HANG_MS + 60_000` on the gate and wide-child loops, `TWO_SPAWNS_MS = 2 * SPAWN_HANG_MS + 60_000` on the two-spawn mutators loop; `vitest.config.ts` TIMEOUTS sets only project defaults (no clamp).
  - hang detector (`SPAWN_HANG_MS = 5_000`, `for (;;);` line 1 of wide-child.ts, both restored): `(judgeSpec.bounded)` fails in 5.0 s, `judgeSpec.bounded child timed out`; no orphan child left.
- Independent mutations (saved copies, restored by cp, `git diff packages/cli/src scripts packages/cli/test/support` empty after each): R1 M09 `out.push(...theoremBindingViolations(...))` → KILLED (`verify.theorems.about`, CLAIMS_INTERNAL + Maximum call stack); R2 M13 `out.push(...moduleCoverageViolations(...))` → KILLED (`verify.modules.valid`, same text); R3 `out.push(...declarationShapeViolations(doc.declarations))` in `claimsViolations` → KILLED (`claims.theorems`, `claims.declarations.theorems.strings`, CLAIMS_INTERNAL); R4 coverage loop over `modules.slice(0, 1000)` → KILLED by the pin (`1000 violations, expected 300000`); R5 binding loop skips `ti >= 200000` → KILLED (`200000 of 300000 wide elements have a located violation`); R6 shape check drops `assumed` (7 per row) → KILLED (`2100000 violations, expected 2400000`); R6b a second violation per string row → KILLED (`not a located shape violation`); R7 bare throw at the top of `claimsViolations` on a >100,000 declarations/modules document → both `the gate (path mode)` cases FAIL with `the gate printed a swallowed error`, and SURVIVE (12 passed) with only the new gate assertion removed, so it is that assertion that kills it. Test mutation T1 (`noInternal` neutralised, M09 applied) → still KILLED by `everyElementLocated` (`0 of 300000`): defence in depth. M09 against main's `wide-child.ts` → SURVIVES (`ok 2400010`, exit 0), confirming the new assertions are the killers. Survivors: none.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (524 tasks valid, 2 branch-by-design stale-tracker warnings); `pnpm vitest run tests/vitest-projects.test.ts` exit 0, 7 passed.
- Full `pnpm check` once on the final tree (branch = main + 3 commits): exit 1; vitest 10580 tests, 5 failed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and 2 `packages/cli/test/oracle-build.test.ts` fake-lake cases (`lake env lean --version` reports "" under load, the known flake). Every other step (90) ok. Re-run alone per §11.10 at load 24.45: `pnpm vitest run packages/cli/test/oracle-build.test.ts` exit 0, 22 passed. baseline-only: yes.
- `main` moved after the full run (413e729d → 56b06e27: T-CHK-30, `packages/front` only, plus plan commits). Rebased (clean) and re-ran what those commits can affect (§9, a different package from this task's `packages/cli`): `pnpm typecheck:packages` exit 0; `gen-tsir-goldens.mjs --check` 49 byte-identical; `gen-corpus-lean.mjs --check` 132 byte-identical; `node scripts/check-plan.mjs` exit 0; `pnpm vitest run packages/front/test packages/cli/test/report.test.ts` exit 0, 86 files, 5823 passed (load 24.60).
