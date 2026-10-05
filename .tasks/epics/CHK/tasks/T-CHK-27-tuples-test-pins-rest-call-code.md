---
id: T-CHK-27
title: "Repair the translate tuples test that still pins TSL-E217 for a call of a rest signature (main is red)"
phase: CHK
lane: translate
status: done
owner: impl-T-CHK-27
claimed_at: 2026-10-05T17:05:10Z
size: S
priority: critical-path
depends_on: [T-CHK-21]
human_gate: null
touches:
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/array-index-callbacks.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.27]
fulfils: []
relates: [T-CHK-21, T-CHK-24, T-CHK-25]
---

# T-CHK-27 — the tuples test pins the pre-T-CHK-21 code for a call of a rest signature

> **Filed 2026-10-05 under PROTOCOL §6.5 as an urgent hotfix** (`[filer-constraint]`): `pnpm vitest run packages/translate/test/tuples.test.ts` fails on clean `main` (5c26a178 and later), so `pnpm check` is red beyond the three known failures. Found by the T-FLOW-06 closer. It is a test-only repair (a soundness-neutral hotfix); `critical-path` here only expresses "pick first, main is red".

## Goal
`packages/translate/test/tuples.test.ts` passes on `main`: the `callRestTuple` row expects the code the front end now emits, and asserts the refusal message names the rest signature, without weakening any other row.

## Why
T-CHK-21 refuses a call whose resolved signature has a rest parameter (`refuseArrayRestCall`, `TSL-E230`, in `lowerCall`) before the call of a refused declaration is reported as `TSL-E217`. The fixture `packages/translate/test/fixtures/tuples/refused.ts` `callRestTuple` calls `restTuple(1, "x")` (a tuple-typed rest parameter), so its code moved from `TSL-E217` to `TSL-E230` while the row at `tuples.test.ts:370` still expects `TSL-E217`. T-CHK-21 was merged on the cheap gate, which did not run the translate suite.

## Findings addressed
- C09.27: closed (row updated, message pinned, other pins searched).

## Decision
- D-09 (the front end refuses by kind what it cannot model): the new code is the correct one; the test follows the behaviour, the behaviour is not changed.

## Read first
- `.tasks/epics/CHK/tasks/T-CHK-21-array-rest-parameters-consistent-with-call-sites.md` handoff log.
- `packages/front/src/lower/context.ts#refuseArrayRestCall`, `packages/front/src/lower/expr.ts#lowerCall`.

## Deliverables
- `packages/translate/test/tuples.test.ts`: `callRestTuple` expects `TSL-E230` and its row text says it is the call of a rest signature; the front-row assertions also check the refusal message names the rest signature (a `message` field on front rows, used only where given).
- A repo-wide search (`rg callRestTuple`, `rg TSL-E217`, rest) for any other test, fixture or doc that pins `TSL-E217` for a call of a rest signature; fix each.

## Acceptance criteria
- [x] `pnpm vitest run packages/translate/test/tuples.test.ts` passes.
- [x] Mutation: the row changed back to `TSL-E217`, and T-CHK-21's call-site guard reverted, each fail the test.
- [x] translate and front vitest suites in full, typecheck:packages, check-front-hygiene, `node scripts/check-plan.mjs`, every `scripts/gen-*.mjs --check`, and one full `pnpm check` (exit 0 with exactly the three KNOWN-FAILURE lines).

## Pitfalls
- Do not delete the row or relax it to "any refusal code".

## Out of scope
- Any change to `packages/front/src`; rest-parameter support (T-CHK-25).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T18:00Z · impl-T-CHK-27 · claimed → review
- Did: `packages/translate/test/tuples.test.ts`: row `callRestTuple` now expects `TSL-E230` and the front rows gained an optional `message`, checked against the located `program.diagnostics` (`call of \`restTuple\`, whose signature has a rest parameter`); `extract()` also returns `diagnostics`. `packages/translate/test/array-index-callbacks.test.ts`: `restParams` expects `TSL-E230` (was `TSL-E101`). Why E230 is right: T-CHK-21 refuses a call whose resolved signature has a rest parameter (`refuseArrayRestCall`, `lowerCall`) and every rest lambda/declaration (`refuseArrayRestParameter`, `lowerLambda`/`module.ts`) at the point it is lowered, before the call of a refused declaration becomes `TSL-E217` (tuples) or the callback reaches the library row that gave `TSL-E101` (array-index-callbacks). Both assertions keep their strength (a specific code per row, plus a message pin for the tuples row). Searched the repo for other pins (`rg callRestTuple`, `TSL-E217`, rest fixtures): none; the full suites found no other rest-related failure.
- Acceptance: `pnpm vitest run packages/translate/test/tuples.test.ts` exit 0 (16 passed); `pnpm vitest run packages/translate/test/array-index-callbacks.test.ts` exit 0; `pnpm typecheck:packages` exit 0; whole-repo vitest (`--dir` does not filter): only the 3 known evaluate-decision failures, plus load-induced oracle/drt-gate/replay-inputs timeouts that passed alone (replay-inputs exit 0 at load 33).
- Tree: cf92125022ed7ad6616ab1595b4af1b40aa0e7c1 (7d16ac94); base faef513f.
- Baseline-only: no.
- Probes: 5 mutants, all killed: (1) `lowerCall` call-site guard disabled: tuples row fails (`expected ['TSL-E217'] to include 'TSL-E230'`); (2) message pin changed: fails; (3) row reverted to E217: fails; (4) `lowerLambda` rest refusal disabled: array-index-callbacks `restParams` fails; (5) `restParams` expectation reverted to E101: fails. Survivors: none.
- Regenerated artifacts: unchanged (test-only).
- Flakes: oracle.test.ts, drt-gate.test.ts, smt replay-inputs timed out at load 130-165; replay-inputs passed alone at load 33.
- Evidence: commit on branch tsl/T-CHK-27-tuples-test-rest-call-code.
- Deviations: (1) filed and claimed in ONE commit (231a2fed): filing as `todo` fails V10 against the in-flight `.plan` T-P2-57 glob `packages/translate/test/**`; an active task is exempt, so file+claim was the only urgent route (V9 warning remains). (2) touches amended (plan commit faef513f) for array-index-callbacks.test.ts; T-PIPE-07 now `depends_on` T-CHK-27 (V8). (3) T-CHK-27 filed `critical-path` for ordering only.
- Open: none new.
- Next: reviewer merges; T-FLOW-06 and T-RUN-03 should rebase onto it.

### 2026-10-05T20:30Z · reviewer-T-CHK-27 · review → done
- Verdict: APPROVED, merged ff-only. Reviewed 7d16ac94 (tree cf92125022ed7ad6616ab1595b4af1b40aa0e7c1) on main faef513f (no rebase needed, main unmoved).
- Diff: test-only (2 test files + this task file); nothing under packages/*/src changed. No assertion weakened: every row keeps a specific code, the optional `message` check runs (filters located `program.diagnostics` of refused.ts by code and message substring; mutation of the pin is killed).
- Why E230: T-CHK-21 refuses a call whose resolved signature has a rest parameter (`refuseArrayRestCall`, lowerCall) and any rest lambda/declaration (`refuseArrayRestParameter`, lowerLambda/module.ts) before the E217 closure or the library row (E101) is reached. No other test/fixture/doc pins E217/E101 for a rest signature (block-lambda `mapRest` E217 is a callback user of a refused declaration, correct and green; features/spec/docs clean).
- Acceptance (reviewer): fresh main worktree: tuples + array-index-callbacks exit 1, exactly 2 failures (E217 and E101 pins); branch exit 0, 19 passed. `pnpm vitest run packages/translate packages/front` exit 0 (120 files, 4784 tests). `pnpm check` exit 0 on the final tree (load 36 at start), 3 evaluate-decision KNOWN-FAILURE lines. `node scripts/check-plan.mjs` exit 0 (only active-overlap warnings, stale trackers regenerated at merge).
- Mutations: 5 killed, 0 survivors (row to E217; message pin broken; restParams to E101; lowerCall rest guard off; lowerLambda rest refusal off).
- Plan commits: 231a2fed (file+claim together, V10 vs T-P2-57 glob; V9 warning only) and faef513f (touches amendment, T-PIPE-07 depends_on T-CHK-27 per V8, T-PIPE-07 touches that file) are legitimate.
- Baseline-only: no. Gaps (not filed): none.
