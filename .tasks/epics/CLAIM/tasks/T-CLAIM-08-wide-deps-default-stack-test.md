---
id: T-CLAIM-08
title: "Pin theoremBoundaries against a spread of a 300,000-element deps list with a default-stack child test"
phase: CLAIM
lane: evidence
status: done
owner: impl-T-CLAIM-08
claimed_at: 2026-10-06T08:02Z
size: S
priority: normal
depends_on: [T-CLAIM-06]
human_gate: null
touches:
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/support/wide-child.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: null
decision: [D-08, D-11]
findings: [C08.10]
fulfils: []
relates: [T-CLAIM-EXIT, T-CLAIM-03, T-CLAIM-05]
---

# T-CLAIM-08 — Pin theoremBoundaries against a spread of a 300,000-element deps list with a default-stack child test

> **Filed 2026-10-06** from the CLAIM exit report (`.tasks/reports/CLAIM-exit.md`, residual R2, branch `tsl/T-CLAIM-EXIT-claim-exit`). T-CLAIM-EXIT was in review when this was filed, so it was not amended: the CLAIM epic closes only when this task is `done` (see the epic README, "Known limits").

## Goal
A child process on node's default stack sends a 300,000-element `declarations[].deps` through `combineClaims` and neither throws nor crashes, and restoring `stack.push(...(deps.get(id) ?? []))` at `packages/cli/src/claims.ts:218` makes exactly that test fail.

## Why
The shipped code (`pushAll`) is correct, but the pin is missing: the restored spread survives all 16 child tests (T-CLAIM-05 round-4 review, CLAIM exit R2). A test-only task: no `claims.ts` edit.

## Findings addressed
- C08.10: closed in full by this task.

## Decision
- D-08: Decision 9 (the report is total on any width; F6 of T-CLAIM-05).
- D-11: no regenerated artifact is touched.

## Read first
- `packages/cli/test/report.test.ts:480-620` (F6 group, `wide-child.ts` use at `:568`), `packages/cli/test/support/wide-child.ts`.
- `packages/cli/src/claims.ts:200-230` (`theoremBoundaries`).

## Deliverables
- `packages/cli/test/support/wide-child.ts`: a wide `declarations[].deps` position (a declaration whose `deps` has 300,000 entries, existing and ghost ids).
- `packages/cli/test/report.test.ts`: one default-stack child case calling `combineClaims` (and `claimInvariants`) on it, asserting no `RangeError` and a located result.

## Instructions
1. Add the wide-deps world to the child helper, run in a child with the default stack (no `--stack-size`).
2. Mutation: restore the `push(...)` spread at `claims.ts:218` in a scratch copy, never in a shared tree; the new test must fail with `RangeError`, the existing 16 stay green.
3. Record the mutation and result in the handoff.

## Tests replaced (deleted / moved)
- **New at the interface:** the wide-deps child case in `report.test.ts`.
- **Deleted (waste once the interface tests exist):** none.
- **Kept unchanged (regression guards):** every existing `claims.test.ts` and `report.test.ts` case, the 16 default-stack child tests, `scripts/check-report-claims.mjs` on the corpus.

## Acceptance criteria
- [x] `pnpm vitest run packages/cli/test/report.test.ts` exits 0 (run inside the complete `pnpm vitest run packages/cli`, exit 0) (confirm rule (d) of `tests/vitest-projects.test.ts`: the file already spawns).
- [x] The restored-spread mutation is killed by the new test only.
- [x] Mutation test: each new test is killed by the mutation it names (report killed/survivors).
- [x] Gate: no scripts/**, vitest config or package.json is touched, so the cheap gate suffices; when the full `pnpm check` runs, expect exactly the 3 KNOWN-FAILURE lines of the evaluate-decision differential.
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- The test must not write inside the repo tree (purity tests); use a temp dir under `TMPDIR`.
- Keep 300,000: a smaller list does not overflow the default stack.

## Out of scope
- Any change to `claims.ts` (the code is correct).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-06T10:10Z · impl-T-CLAIM-08 · claimed → review
- Did: `packages/cli/test/support/wide-child.ts` gains `wideDeps()` (300,000 ids: `v:a.ts#g`, `v:b.ts#h` and 299,998 ghost ids no row has) and two default-stack cases: `verify.declarations.deps` (row `v:a.ts#f`, about which `thm_f` is, gets the wide `deps`; `combineClaims` must locate the row with its theorem and `deps.length === 300000`) and `claims.declarations.deps` (the same on the combined document, through `claimInvariants` and `checkClaims`; the case throws unless both return no violation, because `claimInvariants` turns a thrown RangeError into an internal-error violation and would otherwise only change a count). `packages/cli/test/report.test.ts`: the two names are added to the list of the existing default-stack child test (a plain `node` child, no `--stack-size`, vitest's larger stack hides spread overflow). The two sites are the two callers of `theoremBoundaries` (claims.ts:1116 in `combineClaims`, claims.ts:1527 in `claimInvariants`). No `claims.ts` edit (out of scope), no writes in the repo tree.
- Audit of other untrusted-length call spreads: `rg --hidden` for call-argument spreads (`f(...x)`, `push(...`, `apply(`, `fromCharCode`, `concat(`) over `packages/cli/src/claims.ts`, `packages/cli/src/commands/report.ts` and `scripts/check-report-claims.mjs`: only `spawnSync(..., ...args)` (check-report-claims.mjs:136, fixed-size argv) and array/object literal spreads (not call arguments, not stack-bound). None uncovered; no further child case needed. `report.ts` is under `commands/`.
- Acceptance: `pnpm vitest run packages/cli` exit 0 (includes report.test.ts, 2 new child tests); `npx tsc -p packages/tsconfig.json` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (1 pre-existing overlap warning T-BLT-08/T-P2-59); `spec/scripts` check-registries, check-links, check-ccr (210/210), check-dod-table exit 0; `gen-corpus-lean`, `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` exit 0 each. Full `pnpm check`: see the final line.
- Tree: see `git rev-parse HEAD^{tree}` of the branch HEAD; base 3c7ad9bf (claim commit on main).
- Baseline-only: no
- Probes: restored `stack.push(...(deps.get(id) ?? []))` at claims.ts:218 in this worktree (restored byte-identical from a scratch copy; claims.ts is not in the diff). `pnpm vitest run packages/cli/test/report.test.ts -t "default-stack child"` on the mutated file: exit 1, exactly 2 failed (`verify.declarations.deps`: child RangeError; `claims.declarations.deps`: claimInvariants:1527 catches the RangeError into an internal-error violation and the case throws on it), 16 passed (the existing 16 child tests stay green). Both new tests killed, survivors none.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: branch tsl/T-CLAIM-08-wide-deps-test
- Deviations: none (two cases rather than one: both callers of theoremBoundaries are pinned; the task asked for `combineClaims` and `claimInvariants`).
- Open: none
- Next: reviewer re-run the mutation; `ls ../qadi` untouched (census not run, nothing written under ../qadi).
- Final gate: full `pnpm check` on the committed tree (HEAD before this line): exit 0, `run-check: all steps passed`, exactly 3 KNOWN-FAILURE test lines (evaluate-decision differential; a 4th grep hit is the control test name), step 90 ok; load 4.8 at start, 4.5 at end, no other run-check in `ps`.

### 2026-10-06T10:40Z · reviewer · review -> done (approved)
- Verified: diff is test-only (wide-child.ts `wideDeps()` + 2 cases, 2 names in report.test.ts list, task file); no claims.ts edit; children are plain `node --experimental-strip-types` with no --stack-size; nothing written in the repo tree.
- Mutations (own, in the review worktree, restored via git checkout): `pushAll(stack, deps.get(id) ?? [])` -> `stack.push(...(deps.get(id) ?? []))` at claims.ts:218: exit 1, exactly the 2 new tests failed (RangeError; second via claimInvariants:1527 caller of the shared function), 16 existing child tests passed. Survivors: none. The 1527 caller shares `theoremBoundaries`, so one restored spread kills both callers; the claims case isolates it because only claimInvariants sees the wide deps.
- Audit of call spreads (rg --hidden) in claims.ts, commands/report.ts, check-report-claims.mjs: only fixed-argv `spawnSync(..., ...args)` (check-report-claims.mjs:136) and object/array-literal spreads; pushAll/min helpers already in place. Imports: tsir canonical.ts has only object spreads; walk.ts:62 `out.push(...)` spreads TSIR expression children (not reachable from claims documents). None uncovered.
- Runtime: the 2 new children ~0.4 s each (300k), far below the 120 s timeout.
- Re-run green: `pnpm vitest run packages/cli` 22 files/710 tests exit 0; typecheck:packages, check-front-hygiene, check-plan, spec registries/links/ccr/dod-table, five gen-*.mjs --check all exit 0. Main had not moved (3c7ad9bf); implementer's full `pnpm check` exit 0 stands for a test-only diff.
- baseline-only: no
