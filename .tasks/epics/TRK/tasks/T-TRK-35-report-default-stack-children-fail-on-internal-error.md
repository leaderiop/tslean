---
id: T-TRK-35
title: "The report F6 default-stack child programs fail on a CLAIMS_INTERNAL violation (a swallowed RangeError), pin their expected violations, and the spawn hang detector gets killSignal in the node typings and more headroom"
phase: TRK
lane: evidence
status: in-progress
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
- [ ] `pnpm vitest run packages/cli/test/report.test.ts` exit 0, 3 of 3 under 70 `nice -n 19` loaders (pids recorded, the 1-minute load at the start of each run, 0 alive afterwards by `kill -0`) and once at the machine's own load (cite `uptime`).
- [ ] Mutations M09, M13 and M14 fail the named cases at idle (cite case names and the `CLAIMS_INTERNAL` stderr text) and M09 once under load; the original families (a), (b), (c) and `pushAll` stay killed; the bare-`throw` mutation fails the four cases; the hang-detector mutation of Instruction 4 fails with the timeout message; `git diff packages/cli/src scripts` is empty after each revert, apart from the one `node-cli.d.ts` line at the end.
- [ ] `rg -n "KILL_ON_HANG" packages` prints nothing; `rg -n "killSignal" packages/cli/src/node-cli.d.ts packages/cli/test/report.test.ts` lists the typing and every F6 `spawnSync`; a temporary `killSignall` typo is rejected by `pnpm typecheck:packages` (shown, then reverted).
- [ ] `rg -n "Date.now|performance.now|toBeLessThan\(" packages/cli/test/report.test.ts` shows no assertion that reads the clock (the `cli.stderr.length` bound is not a time); `rg -n "SPAWN_HANG_MS" packages/cli/test/report.test.ts` shows 900_000, and each per-test timeout of the default-stack cases is `SPAWN_HANG_MS` times its number of spawns plus 60_000.
- [ ] `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `pnpm vitest run tests/vitest-projects.test.ts` exit 0 (`report.test.ts` stays in `SPAWNING_TESTS`); `node scripts/check-plan.mjs` exit 0; `git diff main...HEAD --stat` lists `packages/cli/test/report.test.ts`, `packages/cli/test/support/wide-child.ts`, `packages/cli/src/node-cli.d.ts` and this task file only.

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
